import React, { useEffect, useMemo, useRef, useState } from "react";
import html2canvas from "html2canvas";
import JSZip from "jszip";
import { BookConfig, ChapterData, IndexEntry, MermaidExportConfig, PageConfig, PageSizeName } from "../../types/book";
import { renderMermaidBlocks } from "../../utils/mermaidRenderer";
import { paginateBook } from "../../utils/paginator";

interface ExportModalProps {
  bookId: string;
  config: BookConfig;
  chapters: ChapterData[];
  activeChapter: ChapterData | null;
  indexEntries: IndexEntry[];
  onSaveBookConfig?: (partial: Partial<BookConfig>) => Promise<void>;
  onClose: () => void;
}

const PAGE_SIZES: PageSizeName[] = ["A4", "Letter", "Legal", "A5", "B5"];

export const ExportModal: React.FC<ExportModalProps> = ({
  bookId,
  config,
  chapters,
  activeChapter,
  indexEntries,
  onSaveBookConfig,
  onClose,
}) => {
  const [scope, setScope] = useState<"book" | "chapter" | "individual">("book");
  const [pg, setPg] = useState<PageConfig>({
    pageSize: config.pageConfig?.pageSize || "A4",
    orientation: config.pageConfig?.orientation || "portrait",
    marginTop: config.pageConfig?.marginTop ?? 12,
    marginBottom: config.pageConfig?.marginBottom ?? 12,
    marginLeft: config.pageConfig?.marginLeft ?? 12,
    marginRight: config.pageConfig?.marginRight ?? 12,
    fontSize: config.pageConfig?.fontSize ?? 13,
    lineHeight: config.pageConfig?.lineHeight ?? 1.55,
  });
  const [includeCover, setIncludeCover] = useState(true);
  const [includeToc, setIncludeToc] = useState(config.indexConfig.enabled);
  const [showLineNumbers, setShowLineNumbers] = useState(config.codeConfig.showLineNumbers);
  const [showHeader, setShowHeader] = useState(config.headerFooter.enabled && (config.headerFooter.headerEnabled ?? true));
  const [showFooter, setShowFooter] = useState(config.headerFooter.enabled && (config.headerFooter.footerEnabled ?? true));
  const [mermaidCfg, setMermaidCfg] = useState<MermaidExportConfig>(() => ({
    minHeightPx: config.mermaidConfig?.minHeightPx ?? 110,
    buckets:
      config.mermaidConfig?.buckets && config.mermaidConfig.buckets.length > 0
        ? config.mermaidConfig.buckets.map((b) => ({ ...b }))
        : [
            { maxNodes: 9, maxCompressionPercent: 50 },
            { maxNodes: 25, maxCompressionPercent: 35 },
            { maxNodes: null, maxCompressionPercent: 35 },
          ],
  }));
  const [previewZoom, setPreviewZoom] = useState(0.68);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const previewPaneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const previewChapters =
    scope === "chapter" && activeChapter
      ? [activeChapter]
      : scope === "individual"
      ? activeChapter
        ? [activeChapter]
        : chapters.slice(0, 1)
      : chapters;
  const baseName = (scope === "chapter" && activeChapter ? activeChapter.stem : config.title || "book").replace(/\s+/g, "_");

  const effectiveConfig: BookConfig = useMemo(
    () => ({
      ...config,
      pageConfig: pg,
      codeConfig: { ...config.codeConfig, showLineNumbers },
      headerFooter: {
        ...config.headerFooter,
        enabled: showHeader || showFooter,
        headerEnabled: showHeader,
        footerEnabled: showFooter,
      },
      mermaidConfig: mermaidCfg,
    }),
    [config, pg, showLineNumbers, showHeader, showFooter, mermaidCfg]
  );

  const paginated = useMemo(
    () =>
      paginateBook(
        bookId,
        effectiveConfig,
        previewChapters,
        scope === "book" ? indexEntries : [],
        {
          includeCover: scope === "book" && includeCover,
          includeToc: scope === "book" && includeToc,
        }
      ),
    [bookId, effectiveConfig, previewChapters, indexEntries, scope, includeCover, includeToc]
  );

  useEffect(() => {
    void renderMermaidBlocks(previewPaneRef.current, "light");
  }, [paginated]);

  const buildRenderedBookHtml = async () => {
    if (previewPaneRef.current) {
      await renderMermaidBlocks(previewPaneRef.current, "light");
      const renderedPages = Array.from(previewPaneRef.current.querySelectorAll(".book-page"));
      if (renderedPages.length === paginated.pages.length && renderedPages.length > 0) {
        return renderedPages.map((el) => `<div class="book-page">${el.innerHTML}</div>`).join("\n");
      }
    }
    const sandbox = document.createElement("div");
    sandbox.style.position = "fixed";
    sandbox.style.left = "-99999px";
    sandbox.style.top = "0";
    sandbox.style.width = `${paginated.widthMm}mm`;
    sandbox.innerHTML = paginated.pages
      .map(
        (p) =>
          `<div class="book-page">${p.headerHtml}<div class="book-page-content md-preview-container">${p.bodyHtml}</div>${p.footerHtml}</div>`
      )
      .join("\n");
    document.body.appendChild(sandbox);
    try {
      await renderMermaidBlocks(sandbox, "light");
      return sandbox.innerHTML;
    } finally {
      sandbox.remove();
    }
  };

  const handleBackendExport = async (format: "html" | "pdf" | "docx" | "markdown") => {
    setBusy(format);
    setStatusMsg("");
    try {
      if (scope === "individual") {
        const ext = format === "markdown" ? "md" : format;
        const needsMermaidDom = format === "pdf" || format === "html";
        const sandbox = needsMermaidDom ? document.createElement("div") : null;
        if (sandbox) {
          sandbox.style.position = "fixed";
          sandbox.style.left = "-99999px";
          sandbox.style.top = "0";
          sandbox.style.width = `${paginated.widthMm}mm`;
          document.body.appendChild(sandbox);
        }
        try {
          const items = [];
          for (let i = 0; i < chapters.length; i++) {
            const ch = chapters[i];
            if (i % 5 === 0) {
              setStatusMsg(`Preparing chapter ${i + 1}/${chapters.length}: ${ch.name}...`);
              await new Promise((r) => setTimeout(r, 0));
            }
            const chPaginated = paginateBook(bookId, effectiveConfig, [ch], [], {
              includeCover: false,
              includeToc: false,
            });
            let html = chPaginated.pages
              .map(
                (p) =>
                  `<div class="book-page">${p.headerHtml}<div class="book-page-content md-preview-container">${p.bodyHtml}</div>${p.footerHtml}</div>`
              )
              .join("\n");
            if (sandbox && html.includes("mermaid-block")) {
              sandbox.innerHTML = html;
              await renderMermaidBlocks(sandbox, "light");
              html = sandbox.innerHTML;
            }
            const safeStem = ch.relPath.replace(/\.md$/i, "").replace(/[\\/]+/g, "_");
            items.push({
              filename: `${safeStem}.${ext}`,
              renderedHtml: html,
              chapter: ch,
            });
          }
          setStatusMsg(`Writing ${ext.toUpperCase()} export files...`);
          const res = await window.mbvApi.exportIndividualChapters({
            bookId,
            format,
            config: effectiveConfig,
            items,
          });
          setStatusMsg(
            res.saved
              ? `Exported ${res.count} individual ${ext.toUpperCase()} file(s) to ${res.outputDir}`
              : "Export cancelled."
          );
        } finally {
          sandbox?.remove();
        }
      } else {
        const res = await window.mbvApi.exportBook({
          bookId,
          format,
          renderedHtml: await buildRenderedBookHtml(),
          chapters: previewChapters,
          config: effectiveConfig,
          indexEntries: scope === "book" && includeToc ? paginated.updatedIndex : [],
          defaultFilename: `${baseName}.${format === "markdown" ? "md" : format}`,
        });
        setStatusMsg(res.saved ? `Exported to ${res.filePath}` : "Export cancelled.");
      }
    } catch (err: any) {
      setStatusMsg(`Export error: ${err?.message || err}`);
    } finally {
      setBusy(null);
    }
  };

  const handleImageExport = async (mimeType: "image/png" | "image/jpeg") => {
    const ext = mimeType === "image/png" ? "png" : "jpg";
    setBusy(ext);
    setStatusMsg("");

    if (scope === "individual") {
      const outDir = await window.mbvApi.pickExportFolder();
      if (!outDir) {
        setStatusMsg("Export cancelled.");
        setBusy(null);
        return;
      }
      const sandbox = document.createElement("div");
      sandbox.style.position = "fixed";
      sandbox.style.left = "-99999px";
      sandbox.style.top = "0";
      sandbox.style.width = `${paginated.widthMm}mm`;
      sandbox.style.background = "#ffffff";
      sandbox.style.color = "#000000";
      document.body.appendChild(sandbox);

      try {
        let totalSaved = 0;
        for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
          const ch = chapters[cIdx];
          setStatusMsg(`Rendering chapter ${cIdx + 1}/${chapters.length}: ${ch.name}...`);
          const chPaginated = paginateBook(bookId, effectiveConfig, [ch], [], {
            includeCover: false,
            includeToc: false,
          });
          sandbox.innerHTML = chPaginated.pages
            .map(
              (p) =>
                `<div class="book-page">${p.headerHtml}<div class="book-page-content md-preview-container">${p.bodyHtml}</div>${p.footerHtml}</div>`
            )
            .join("\n");
          sandbox.querySelectorAll(".book-page").forEach((el) => {
            const div = el as HTMLElement;
            div.style.width = `${chPaginated.widthMm}mm`;
            div.style.minHeight = `${chPaginated.heightMm}mm`;
            div.style.padding = `${pg.marginTop}mm ${pg.marginRight}mm ${pg.marginBottom}mm ${pg.marginLeft}mm`;
            div.style.fontSize = `${pg.fontSize || 13}px`;
            div.style.lineHeight = String(pg.lineHeight || 1.55);
            div.style.background = "#ffffff";
            div.style.color = "#000000";
            div.style.display = "flex";
            div.style.flexDirection = "column";
          });
          await renderMermaidBlocks(sandbox, "light");
          const pages = Array.from(sandbox.querySelectorAll(".book-page")) as HTMLElement[];
          const safeStem = ch.relPath.replace(/\.md$/i, "").replace(/[\\/]+/g, "_");
          for (let pIdx = 0; pIdx < pages.length; pIdx++) {
            const canvas = await html2canvas(pages[pIdx], { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
            const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), mimeType, 0.95));
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const fname =
              pages.length === 1
                ? `${safeStem}.${ext}`
                : `${safeStem}_p${String(pIdx + 1).padStart(3, "0")}.${ext}`;
            await window.mbvApi.saveBinaryToDir(outDir, fname, bytes);
            totalSaved++;
          }
        }
        setStatusMsg(`Exported ${totalSaved} image file(s) across ${chapters.length} chapters to ${outDir}`);
      } catch (err: any) {
        setStatusMsg(`Image export error: ${err?.message || err}`);
      } finally {
        sandbox.remove();
        setBusy(null);
      }
      return;
    }

    const sandbox = document.createElement("div");
    sandbox.style.position = "fixed";
    sandbox.style.left = "-99999px";
    sandbox.style.top = "0";
    sandbox.style.width = `${paginated.widthMm}mm`;
    sandbox.style.background = "#ffffff";
    sandbox.style.color = "#000000";
    sandbox.innerHTML = await buildRenderedBookHtml();
    sandbox.querySelectorAll(".book-page").forEach((el) => {
      const div = el as HTMLElement;
      div.style.width = `${paginated.widthMm}mm`;
      div.style.minHeight = `${paginated.heightMm}mm`;
      div.style.padding = `${pg.marginTop}mm ${pg.marginRight}mm ${pg.marginBottom}mm ${pg.marginLeft}mm`;
      div.style.fontSize = `${pg.fontSize || 13}px`;
      div.style.lineHeight = String(pg.lineHeight || 1.55);
      div.style.background = "#ffffff";
      div.style.color = "#000000";
      div.style.display = "flex";
      div.style.flexDirection = "column";
    });
    document.body.appendChild(sandbox);

    try {
      const pages = Array.from(sandbox.querySelectorAll(".book-page")) as HTMLElement[];
      if (pages.length === 1) {
        const canvas = await html2canvas(pages[0], { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
        const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), mimeType, 0.95));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const res = await window.mbvApi.saveBinaryFile(`${baseName}.${ext}`, `${ext.toUpperCase()} Image`, [ext], bytes);
        setStatusMsg(res.saved ? `Exported image to ${res.filePath}` : "Export cancelled.");
      } else {
        const zip = new JSZip();
        for (let i = 0; i < pages.length; i++) {
          const canvas = await html2canvas(pages[i], { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
          const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), mimeType, 0.95));
          zip.file(`page_${String(i + 1).padStart(3, "0")}.${ext}`, await blob.arrayBuffer());
        }
        const zipBytes = await zip.generateAsync({ type: "uint8array" });
        const res = await window.mbvApi.saveBinaryFile(`${baseName}_pages.zip`, "ZIP Archive", ["zip"], zipBytes);
        setStatusMsg(res.saved ? `Exported ${pages.length} page images to ${res.filePath}` : "Export cancelled.");
      }
    } catch (err: any) {
      setStatusMsg(`Image export error: ${err?.message || err}`);
    } finally {
      sandbox.remove();
      setBusy(null);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel modal-fullscreen" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>
            📤 Export Preview Studio — {paginated.pages.length} Page(s) ({pg.pageSize} {pg.orientation})
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Preview Zoom:</span>
            {[0.5, 0.68, 0.85, 1.0].map((z) => (
              <button
                key={z}
                className={`tool-btn ${previewZoom === z ? "active" : ""}`}
                onClick={() => setPreviewZoom(z)}
              >
                {Math.round(z * 100)}%
              </button>
            ))}
            <button className="tool-btn" onClick={onClose}>✕ Close</button>
          </div>
        </div>

        <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
          {/* Left Controls Panel */}
          <div
            style={{
              width: 330,
              flexShrink: 0,
              borderRight: "1px solid var(--border-color)",
              background: "var(--bg-surface)",
              padding: 14,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
              Scope
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                <input type="radio" checked={scope === "book"} onChange={() => setScope("book")} />
                Full Book ({chapters.length} chapters)
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                <input type="radio" checked={scope === "chapter"} disabled={!activeChapter} onChange={() => setScope("chapter")} />
                Current Chapter ({activeChapter?.name || "None"})
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                <input type="radio" checked={scope === "individual"} disabled={chapters.length === 0} onChange={() => setScope("individual")} />
                All Chapters Individually ({chapters.length} separate files)
              </label>
              {scope === "individual" && (
                <div style={{ fontSize: 11, color: "var(--text-muted)", paddingLeft: 18 }}>
                  Previewing {previewChapters[0]?.name || "chapter 1"} — exports {chapters.length} separate files to one folder.
                </div>
              )}
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginTop: 4 }}>
              Paper & Orientation
            </div>
            <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <label className="form-field">
                Page Size
                <select
                  className="form-select"
                  value={pg.pageSize}
                  onChange={(e) => setPg({ ...pg, pageSize: e.target.value as PageSizeName })}
                >
                  {PAGE_SIZES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                Orientation
                <select
                  className="form-select"
                  value={pg.orientation}
                  onChange={(e) => setPg({ ...pg, orientation: e.target.value as "portrait" | "landscape" })}
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </label>
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginTop: 4 }}>
              Margins (mm)
            </div>
            <div className="form-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
              <label className="form-field">
                Top
                <input type="number" min={2} max={50} className="form-input" value={pg.marginTop}
                  onChange={(e) => setPg({ ...pg, marginTop: Number(e.target.value) || 0 })} />
              </label>
              <label className="form-field">
                Bottom
                <input type="number" min={2} max={50} className="form-input" value={pg.marginBottom}
                  onChange={(e) => setPg({ ...pg, marginBottom: Number(e.target.value) || 0 })} />
              </label>
              <label className="form-field">
                Left
                <input type="number" min={2} max={50} className="form-input" value={pg.marginLeft}
                  onChange={(e) => setPg({ ...pg, marginLeft: Number(e.target.value) || 0 })} />
              </label>
              <label className="form-field">
                Right
                <input type="number" min={2} max={50} className="form-input" value={pg.marginRight}
                  onChange={(e) => setPg({ ...pg, marginRight: Number(e.target.value) || 0 })} />
              </label>
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginTop: 4 }}>
              Typography
            </div>
            <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <label className="form-field">
                Font Size (px)
                <input
                  type="number"
                  min={8}
                  max={24}
                  step={0.5}
                  className="form-input"
                  value={pg.fontSize ?? 13}
                  onChange={(e) => setPg({ ...pg, fontSize: Number(e.target.value) || 13 })}
                />
              </label>
              <label className="form-field">
                Line Height
                <input
                  type="number"
                  min={1.1}
                  max={2.4}
                  step={0.05}
                  className="form-input"
                  value={pg.lineHeight ?? 1.55}
                  onChange={(e) => setPg({ ...pg, lineHeight: Number(e.target.value) || 1.55 })}
                />
              </label>
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginTop: 4 }}>
              Sections & Options
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input type="checkbox" checked={includeCover} disabled={scope !== "book"} onChange={(e) => setIncludeCover(e.target.checked)} />
              Include Cover Page
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input type="checkbox" checked={includeToc} disabled={scope !== "book"} onChange={(e) => setIncludeToc(e.target.checked)} />
              Include Table of Contents
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input type="checkbox" checked={showLineNumbers} onChange={(e) => setShowLineNumbers(e.target.checked)} />
              Code Block Line Numbers
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input type="checkbox" checked={showHeader} onChange={(e) => setShowHeader(e.target.checked)} />
              Show Header
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input type="checkbox" checked={showFooter} onChange={(e) => setShowFooter(e.target.checked)} />
              Show Footer
            </label>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                Mermaid Compression
              </span>
              <button
                type="button"
                className="tool-btn"
                style={{ padding: "2px 6px", fontSize: 11 }}
                onClick={() =>
                  setMermaidCfg((prev) => ({
                    ...prev,
                    buckets: [
                      { maxNodes: 15, maxCompressionPercent: 40 },
                      ...prev.buckets,
                    ],
                  }))
                }
              >
                + Bucket
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {mermaidCfg.buckets.map((bucket, bIdx) => (
                <div key={bIdx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 6, alignItems: "center" }}>
                  <label className="form-field" style={{ fontSize: 11 }}>
                    Max Nodes
                    <input
                      type="number"
                      min={1}
                      placeholder="Rest"
                      className="form-input"
                      value={bucket.maxNodes ?? ""}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        const nextNodes = val === "" ? null : Math.max(1, Number(val) || 1);
                        setMermaidCfg((prev) => ({
                          ...prev,
                          buckets: prev.buckets.map((b, i) => (i === bIdx ? { ...b, maxNodes: nextNodes } : b)),
                        }));
                      }}
                    />
                  </label>
                  <label className="form-field" style={{ fontSize: 11 }}>
                    Compress %
                    <input
                      type="number"
                      min={0}
                      max={85}
                      className="form-input"
                      value={bucket.maxCompressionPercent}
                      onChange={(e) => {
                        const pct = Math.max(0, Math.min(85, Number(e.target.value) || 0));
                        setMermaidCfg((prev) => ({
                          ...prev,
                          buckets: prev.buckets.map((b, i) =>
                            i === bIdx ? { ...b, maxCompressionPercent: pct } : b
                          ),
                        }));
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="tool-btn"
                    style={{ marginTop: 14, padding: "4px 6px", fontSize: 11 }}
                    disabled={mermaidCfg.buckets.length <= 1}
                    title="Remove bucket"
                    onClick={() =>
                      setMermaidCfg((prev) => ({
                        ...prev,
                        buckets: prev.buckets.filter((_, i) => i !== bIdx),
                      }))
                    }
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            {onSaveBookConfig && (
              <button
                className="tool-btn"
                onClick={async () => {
                  await onSaveBookConfig({
                    pageConfig: pg,
                    codeConfig: { ...config.codeConfig, showLineNumbers },
                    headerFooter: {
                      ...config.headerFooter,
                      enabled: showHeader || showFooter,
                      headerEnabled: showHeader,
                      footerEnabled: showFooter,
                    },
                    mermaidConfig: mermaidCfg,
                  });
                  setStatusMsg("Saved layout settings as Book defaults.");
                }}
              >
                💾 Save as Book Defaults
              </button>
            )}

            <hr style={{ borderColor: "var(--border-subtle)" }} />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button className="tool-btn tool-btn-primary" disabled={Boolean(busy)} onClick={() => handleBackendExport("pdf")}>
                {busy === "pdf" ? "Exporting..." : "📄 Export PDF"}
              </button>
              <button className="tool-btn tool-btn-primary" disabled={Boolean(busy)} onClick={() => handleBackendExport("docx")}>
                {busy === "docx" ? "Exporting..." : "📝 Export DOCX"}
              </button>
              <button className="tool-btn" disabled={Boolean(busy)} onClick={() => handleBackendExport("html")}>
                {busy === "html" ? "Exporting..." : "🌐 Export HTML"}
              </button>
              <button className="tool-btn" disabled={Boolean(busy)} onClick={() => handleImageExport("image/png")}>
                {busy === "png" ? "Rendering..." : "🖼 Export PNG"}
              </button>
              <button className="tool-btn" disabled={Boolean(busy)} onClick={() => handleImageExport("image/jpeg")}>
                {busy === "jpg" ? "Rendering..." : "🖼 Export JPEG"}
              </button>
              <button className="tool-btn" disabled={Boolean(busy)} onClick={() => handleBackendExport("markdown")}>
                {busy === "markdown" ? "Saving..." : "⬇ Combined .md"}
              </button>
            </div>

            {statusMsg && (
              <div style={{ fontSize: 12, padding: 8, borderRadius: 5, background: "var(--bg-card)", border: "1px solid var(--border-color)" }}>
                {statusMsg}
              </div>
            )}
          </div>

          {/* Right Live Paginated Paper Preview */}
          <div
            ref={previewPaneRef}
            style={{
              flex: 1,
              overflowY: "auto",
              background: "#2a2d32",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 20,
            }}
          >
            {paginated.pages.map((p) => (
              <div
                key={p.pageNumber}
                style={{
                  transform: `scale(${previewZoom})`,
                  transformOrigin: "top center",
                  marginBottom: `calc((${paginated.heightMm}mm) * ${previewZoom - 1})`,
                }}
              >
                <div
                  className="book-page"
                  style={{
                    width: `${paginated.widthMm}mm`,
                    height: `${paginated.heightMm}mm`,
                    minHeight: `${paginated.heightMm}mm`,
                    padding: `${pg.marginTop}mm ${pg.marginRight}mm ${pg.marginBottom}mm ${pg.marginLeft}mm`,
                    background: "#ffffff",
                    color: "#000000",
                    fontSize: `${pg.fontSize || 13}px`,
                    lineHeight: pg.lineHeight || 1.55,
                    overflow: "hidden",
                    boxShadow: "0 8px 30px rgba(0,0,0,0.45)",
                  }}
                >
                  {p.headerHtml && <div dangerouslySetInnerHTML={{ __html: p.headerHtml }} />}
                  <div
                    className="book-page-content md-preview-container"
                    style={{
                      padding: 0,
                      overflow: "hidden",
                      flex: "1 1 auto",
                      minHeight: 0,
                      background: "transparent",
                      color: "#000000",
                      fontSize: "inherit",
                      lineHeight: "inherit",
                    }}
                    dangerouslySetInnerHTML={{ __html: p.bodyHtml }}
                  />
                  {p.footerHtml && <div dangerouslySetInnerHTML={{ __html: p.footerHtml }} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
