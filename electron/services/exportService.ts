import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BrowserWindow } from "electron";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { ExportRequest } from "../types";
import { resolveSafeBookPath } from "./bookService";

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".svg") return "image/svg+xml";
  return "application/octet-stream";
}

export function embedLocalAssetsInHtml(
  html: string,
  bookRoot: string,
  assetCache?: Map<string, string>
): string {
  return html.replace(/(<img\b[^>]*\bsrc=["'])([^"']+)(["'])/gi, (full, prefix, rawSrc, suffix) => {
    let rel = rawSrc.split("?")[0].split("#")[0];
    const httpAssetMatch = rel.match(/^https?:\/\/127\.0\.0\.1:\d+\/asset\/[^/]+\/(.+)$/i);
    if (httpAssetMatch) {
      rel = decodeURIComponent(httpAssetMatch[1]);
    } else if (rel.startsWith("mbv-asset://")) {
      const idx = rel.indexOf("/", "mbv-asset://".length);
      rel = idx >= 0 ? decodeURIComponent(rel.slice(idx + 1)) : "";
    }
    if (/^(https?:|data:|blob:)/i.test(rel)) return full;
    try {
      const target = resolveSafeBookPath(bookRoot, rel);
      const cached = assetCache?.get(target);
      if (cached) return `${prefix}${cached}${suffix}`;
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return full;
      const b64 = fs.readFileSync(target).toString("base64");
      const mime = getMimeType(target);
      const dataUri = `data:${mime};base64,${b64}`;
      assetCache?.set(target, dataUri);
      return `${prefix}${dataUri}${suffix}`;
    } catch {
      return full;
    }
  });
}

let cachedKatexCssInline: string | null = null;
let cachedKatexCssPlain: string | null = null;
let cachedHljsCss: string | null = null;

function getKatexCss(inlineFonts = false): string {
  if (inlineFonts && cachedKatexCssInline !== null) return cachedKatexCssInline;
  if (!inlineFonts && cachedKatexCssPlain !== null) return cachedKatexCssPlain;
  try {
    const cssPath = require.resolve("katex/dist/katex.min.css");
    const fontsDir = path.join(path.dirname(cssPath), "fonts");
    let css = fs.readFileSync(cssPath, "utf-8");
    if (inlineFonts) {
      // Replace each @font-face src list with a single valid base64 woff2 source
      css = css.replace(
        /src:url\(fonts\/([^)]+\.woff2)\)\s*format\("woff2"\)[^;}]*/g,
        (full, fontName: string) => {
          const fontFile = path.join(fontsDir, path.basename(fontName));
          if (!fs.existsSync(fontFile)) return full;
          const b64 = fs.readFileSync(fontFile).toString("base64");
          return `src:url("data:font/woff2;base64,${b64}") format("woff2")`;
        }
      );
      cachedKatexCssInline = css;
    } else {
      css = css.replace(/url\((fonts\/[^)]+)\)/g, (_full, relFont: string) => {
        const fontFile = path.join(fontsDir, path.basename(relFont));
        return `url("file:///${fontFile.replace(/\\/g, "/")}")`;
      });
      cachedKatexCssPlain = css;
    }
    return css;
  } catch {
    return "";
  }
}

function getHljsLightCss(): string {
  if (cachedHljsCss !== null) return cachedHljsCss;
  try {
    const cssPath = require.resolve("highlight.js/styles/github.min.css");
    cachedHljsCss = fs.readFileSync(cssPath, "utf-8");
    return cachedHljsCss;
  } catch {
    return "";
  }
}

export function buildStandaloneHtmlDocument(
  req: ExportRequest,
  bookRoot: string,
  forPrint = false,
  assetCache?: Map<string, string>
): string {
  const title = req.config.title || "Untitled Book";
  const bodyWithEmbeddedAssets = embedLocalAssetsInHtml(req.renderedHtml, bookRoot, assetCache);
  const katexCss = getKatexCss(true);
  const hljsCss = getHljsLightCss();
  const pg = req.config.pageConfig || {
    pageSize: "A4",
    orientation: "portrait",
    marginTop: 12,
    marginBottom: 12,
    marginLeft: 12,
    marginRight: 12,
    fontSize: 13,
    lineHeight: 1.55,
  };
  const fontSize = pg.fontSize || 13;
  const lineHeight = pg.lineHeight || 1.55;
  const pageDimsMap: Record<string, { w: number; h: number }> = {
    A4: { w: 210, h: 297 },
    Letter: { w: 215.9, h: 279.4 },
    Legal: { w: 215.9, h: 355.6 },
    A5: { w: 148, h: 210 },
    B5: { w: 176, h: 250 },
  };
  const baseDim = pageDimsMap[pg.pageSize] || pageDimsMap.A4;
  const widthMm = pg.orientation === "landscape" ? baseDim.h : baseDim.w;
  const heightMm = pg.orientation === "landscape" ? baseDim.w : baseDim.h;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title.replace(/</g, "&lt;")}</title>
<style>
  @page { size: ${pg.pageSize} ${pg.orientation}; margin: ${forPrint ? "0" : `${pg.marginTop}mm ${pg.marginRight}mm ${pg.marginBottom}mm ${pg.marginLeft}mm`}; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
  }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: ${fontSize}px;
    line-height: ${lineHeight};
    color: #000000;
    background: #ffffff;
    max-width: ${forPrint ? "none" : `${widthMm + 20}mm`};
    margin: ${forPrint ? "0" : "0 auto"};
    padding: ${forPrint ? "0" : "24px"};
  }
  .book-page {
    background: #ffffff;
    color: #000000;
    width: ${widthMm}mm;
    ${forPrint ? `height: ${heightMm - 1.5}mm; overflow: hidden; contain: layout style;` : `min-height: ${heightMm}mm;`}
    padding: ${pg.marginTop}mm ${pg.marginRight}mm ${pg.marginBottom}mm ${pg.marginLeft}mm;
    margin: ${forPrint ? "0" : "0 auto 24px"};
    border: ${forPrint ? "none" : "1px solid #9ca3af"};
    border-radius: ${forPrint ? "0" : "8px"};
    display: flex;
    flex-direction: column;
    break-after: page;
    page-break-after: always;
  }
  .book-page:last-child {
    break-after: auto;
    page-break-after: auto;
  }
  .book-page-content, .md-preview-container {
    flex: 1 1 auto;
    min-height: 0;
    padding: 0;
    overflow: ${forPrint ? "hidden" : "visible"};
    background: transparent;
    color: #000000;
    font-size: inherit;
    line-height: inherit;
  }
  .book-hf-bar {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 8px;
    font-size: 11.5px;
    font-weight: 600;
    color: #000000 !important;
    padding: 4px 0;
    flex-shrink: 0;
    position: relative;
    z-index: 2;
    background: #ffffff;
  }
  .book-hf-bar span { color: #000000 !important; font-weight: 600; }
  .book-hf-bar span:nth-child(2) { text-align: center; }
  .book-hf-bar span:nth-child(3) { text-align: right; }
  .book-hf-header { border-bottom: 1px solid #6b7280; margin-bottom: 12px; }
  .book-hf-footer { border-top: 1px solid #6b7280; margin-top: auto !important; padding-top: 6px; }
  .book-cover { text-align: center; padding: 64px 20px; }
  .book-cover p { text-align: center; }
  .book-cover h1 { font-size: 2.3em; border: none; margin-bottom: 8px; color: #000000; }
  .book-subtitle { color: #111111; font-size: 1.15em; }
  .book-author { color: #002b75; font-weight: 600; margin-top: 14px; }
  .toc-list { list-style: none; padding-left: 0; }
  .toc-item { margin: 5px 0; }
  .toc-item a { color: #000000; text-decoration: none; display: flex; align-items: baseline; }
  .toc-lbl { color: #002b75; font-family: monospace; margin-right: 6px; font-weight: 600; }
  .toc-dots { flex: 1; border-bottom: 1px dotted #4b5563; margin: 0 8px; min-width: 16px; }
  .toc-page-num { font-family: monospace; font-size: 12px; color: #000000; font-weight: 600; flex-shrink: 0; }
  h1, h2, h3, h4, h5, h6 { margin-top: 18px; margin-bottom: 10px; font-weight: 600; color: #000000; text-align: left; }
  h1 { font-size: 1.65em; border-bottom: 1px solid #9ca3af; padding-bottom: 6px; }
  h2 { font-size: 1.35em; border-bottom: 1px solid #9ca3af; padding-bottom: 4px; }
  h3 { font-size: 1.15em; }
  p { margin-top: 0; margin-bottom: 12px; color: #000000; text-align: justify; text-justify: inter-word; -webkit-text-stroke: 0.12px rgba(0, 0, 0, 0.35); }
  strong, b { font-weight: 600; color: #000000; -webkit-text-stroke: 0; }
  a { color: #002b75; }
  ul, ol { margin-top: 0; margin-bottom: 12px; padding-left: 24px; color: #000000; }
  li { margin-bottom: 4px; color: #000000; text-align: justify; text-justify: inter-word; -webkit-text-stroke: 0.12px rgba(0, 0, 0, 0.35); }
  .task-item { list-style: none; margin-left: -18px; }
  hr { border: none; border-top: 1px solid #6b7280; margin: 18px 0; }
  img { max-width: 100%; height: auto; display: block; margin: 12px auto; }
  .diagram-figure, .image-figure, a:has(> img) { display: block; width: fit-content; max-width: 100%; margin: 14px auto; }
  .diagram-figure img { background: #ffffff; padding: 6px; border-radius: 6px; }
  .table-container { margin: 14px 0; overflow-x: hidden; }
  table { border-collapse: collapse; width: 100%; margin: 12px 0; table-layout: fixed; font-size: 13px; color: #000000; }
  th, td { border: 1px solid #6b7280; padding: 7px 10px; text-align: left; overflow-wrap: anywhere; color: #000000; }
  th { background: #f3f4f6; font-weight: 700; }
  blockquote { border-left: 3px solid #002b75; padding-left: 12px; color: #000000; margin: 12px 0; text-align: justify; text-justify: inter-word; -webkit-text-stroke: 0.12px rgba(0, 0, 0, 0.35); }
  code { font-family: "Cascadia Code", "Consolas", monospace; background: #f3f4f6; border: 1px solid #9ca3af; color: #000000; padding: 2px 5px; border-radius: 4px; font-size: 0.88em; white-space: pre-wrap; overflow-wrap: anywhere; }
  .code-block-wrapper { border: 1px solid #6b7280; border-radius: 6px; margin: 14px 0; background: #f8fafc; overflow: hidden; }
  .code-block-header { display: flex; justify-content: space-between; font-size: 11px; color: #000000; font-weight: 600; padding: 4px 10px; background: #e5e7eb; border-bottom: 1px solid #6b7280; font-family: monospace; text-transform: uppercase; }
  .code-copy-btn, .figure-actions, .diagram-edit-btn, .figure-delete-btn { display: none !important; }
  .code-block-body pre { margin: 0; padding: 10px 12px; font-family: "Cascadia Code", "Consolas", monospace; font-size: 12.5px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; color: #000000; }
  .code-block-body pre code { background: transparent; border: none; padding: 0; display: block; color: #000000; }
  .code-line { display: flex; align-items: flex-start; width: 100%; }
  .code-ln { width: 38px; flex-shrink: 0; text-align: right; padding-right: 10px; margin-right: 10px; border-right: 1px solid #9ca3af; color: #111111; user-select: none; }
  .code-lc { flex: 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; color: #000000; }
  mark { background: #fff8c5; color: #000000; padding: 1px 3px; border-radius: 3px; }
  .math-block { margin: 8px 0; padding: 6px 10px; text-align: center; overflow: ${forPrint ? "visible" : "auto"}; color: #000000; }
  .math-block .katex-display { margin: 0 !important; }
  .math-block .katex { font-size: 1.05em; color: #000000; }
  .mermaid-block { margin: 8px auto; padding: 4px; text-align: center; overflow: ${forPrint ? "hidden" : "auto"}; max-width: 100%; color: #000000; }
  .mermaid-block svg { max-width: 100% !important; height: auto !important; display: block; margin: 0 auto; }
  .mermaid-block svg text, .mermaid-block svg tspan, .mermaid-block .nodeLabel, .mermaid-block .edgeLabel, .mermaid-block .label, .mermaid-block .cluster-label text, .mermaid-block .messageText, .mermaid-block .noteText, .mermaid-block .loopText { fill: #000000 !important; color: #000000 !important; }
  .media-deferred-tag { display: inline-block; font-size: 10.5px; font-weight: 600; color: #000000; background: #f3f4f6; border: 1px solid #6b7280; border-radius: 4px; padding: 2px 8px; margin-bottom: 6px; }
  .math-inline { padding: 0 2px; display: inline-block; white-space: nowrap; color: #000000; }
  .katex, .katex *, .katex-display, .katex-display > .katex { word-break: normal !important; overflow-wrap: normal !important; color: #000000; }
  .katex-display, .katex-display > .katex { white-space: nowrap; }
</style>
<style>${hljsCss}</style>
<style>${katexCss}</style>
<style>
  /* Ensure syntax-highlighted tokens (comments, meta, etc.) and math print crisp dark */
  .hljs { background: transparent !important; color: #000000 !important; }
  .hljs-comment, .hljs-quote, .hljs-meta { color: #1f2937 !important; }
</style>
</head>
<body>
${bodyWithEmbeddedAssets}
</body>
</html>`;
}

async function renderPdfOnWindow(
  win: BrowserWindow,
  req: ExportRequest,
  bookRoot: string,
  assetCache?: Map<string, string>
): Promise<Buffer> {
  const html = buildStandaloneHtmlDocument(req, bookRoot, true, assetCache);
  const tmpHtml = path.join(os.tmpdir(), `mbv_print_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.html`);
  fs.writeFileSync(tmpHtml, html, "utf-8");

  const mermaidCfg = req.config.mermaidConfig || {
    minHeightPx: 110,
    buckets: [
      { maxNodes: 9, maxCompressionPercent: 50 },
      { maxNodes: 25, maxCompressionPercent: 35 },
      { maxNodes: null, maxCompressionPercent: 35 },
    ],
  };

  try {
    await win.loadFile(tmpHtml);
    await win.webContents.executeJavaScript(`
      (async () => {
        const mermaidCfg = ${JSON.stringify(mermaidCfg)};
        await document.fonts.ready;
        await Promise.all(
          Array.from(document.images).map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise((resolve) => {
                  img.addEventListener("load", resolve, { once: true });
                  img.addEventListener("error", resolve, { once: true });
                })
          )
        );

        const pagesContainer = document.body;
        let splitOccurred = false;
        let idx = 0;

        const createContinuationPage = (sourcePage) => {
          const nextPage = document.createElement("div");
          nextPage.className = sourcePage.className;
          const header = sourcePage.querySelector(".book-hf-header");
          if (header) nextPage.appendChild(header.cloneNode(true));
          const nextContent = document.createElement("div");
          const srcContent = sourcePage.querySelector(".book-page-content, .md-preview-container");
          nextContent.className = srcContent ? srcContent.className : "book-page-content md-preview-container";
          nextPage.appendChild(nextContent);
          const footer = sourcePage.querySelector(".book-hf-footer");
          if (footer) nextPage.appendChild(footer.cloneNode(true));
          sourcePage.parentNode.insertBefore(nextPage, sourcePage.nextSibling);
          return { nextPage, nextContent };
        };

        const hasVisibleContent = (el) => {
          if (!el) return false;
          if ((el.textContent || "").trim().length > 0) return true;
          return Boolean(el.querySelector("img, svg, canvas, hr, table, pre, .code-block-wrapper, .mermaid-block, .math-block"));
        };

        const getUsedHeight = (content) => {
          const children = Array.from(content.children).filter((c) => hasVisibleContent(c));
          if (children.length === 0) return 0;
          const contentTop = content.getBoundingClientRect().top;
          const last = children[children.length - 1];
          const lastRect = last.getBoundingClientRect();
          const mb = parseFloat(window.getComputedStyle(last).marginBottom) || 0;
          return Math.max(0, lastRect.bottom + mb - contentTop);
        };

        const isMediaBlock = (el) => {
          if (!el || !el.classList) return false;
          return (
            el.classList.contains("mermaid-block") ||
            el.classList.contains("diagram-figure") ||
            el.classList.contains("image-figure")
          );
        };

        const markDeferredMedia = (el) => {
          if (!el || el.querySelector(".media-deferred-tag")) return;
          const tag = document.createElement("div");
          tag.className = "media-deferred-tag";
          const qLabel = (el.dataset && el.dataset.questionLabel) || "";
          tag.textContent = qLabel ? qLabel + " (from previous page)" : "Continued from previous page";
          el.insertBefore(tag, el.firstChild);
        };

        // Tag each diagram/image with its owning question number/heading before pages are re-packed
        let activeQuestionLabel = "";
        pagesContainer.querySelectorAll(".book-page").forEach((pgEl) => {
          if (pgEl.querySelector(".book-cover, .toc-list")) return;
          const content = pgEl.querySelector(".book-page-content, .md-preview-container");
          if (!content) return;
          Array.from(content.children).forEach((el) => {
            if (el.id && el.id.indexOf("chapter-") === 0) {
              activeQuestionLabel = "";
              return;
            }
            const tagName = el.tagName || "";
            const txt = (el.textContent || "").trim();
            if (/^H[1-6]$/.test(tagName) && txt) {
              const qMatch = txt.match(/^(?:Question|Q)\\s*\\.?\\s*(\\d+)/i) || txt.match(/^(\\d{1,4})\\s*[.):-]/);
              if (qMatch) {
                activeQuestionLabel = "Question " + qMatch[1];
              } else if (!/^(?:answer|follow-?ups?|solution|explanation|notes?|summary)\\b/i.test(txt)) {
                activeQuestionLabel = txt.length > 48 ? txt.slice(0, 45) + "..." : txt;
              }
            } else if (tagName === "P" && txt) {
              const pMatch = txt.match(/^(?:Question|Q)\\s*\\.?\\s*(\\d+)\\b/i) || txt.match(/^(\\d{1,4})\\.\\s+[A-Z]/);
              if (pMatch) {
                activeQuestionLabel = "Question " + pMatch[1];
              }
            }
            if (isMediaBlock(el) && activeQuestionLabel) {
              el.dataset.questionLabel = activeQuestionLabel;
            }
          });
        });

        const setMediaMaxHeight = (el, maxH) => {
          el.querySelectorAll("svg, img").forEach((m) => {
            m.style.maxWidth = "100%";
            m.style.maxHeight = maxH + "px";
            m.style.width = "auto";
            m.style.height = "auto";
          });
        };

        const getNaturalHeight = (m) => {
          const stored = parseFloat(m.dataset.naturalHeight || "0");
          if (stored > 0) return stored;
          return m.getBoundingClientRect().height;
        };

        const countMermaidNodes = (svg) => {
          if (!svg) return 0;
          const cached = parseInt(svg.dataset.nodeCount || "0", 10);
          if (cached > 0) return cached;
          let n = svg.querySelectorAll("g.node").length;
          if (n === 0) {
            n = svg.querySelectorAll("g.nodes > g, g.statediagram-state, g.classGroup, g.entityBox, g.mindmap-node, rect.task, .pieCircle").length;
          }
          if (n === 0) {
            const actors = svg.querySelectorAll("g.actor").length;
            if (actors > 0) n = Math.ceil(actors / 2);
          }
          if (n > 0) svg.dataset.nodeCount = String(n);
          return n;
        };

        const getMaxCompressionPercent = (nodeCount) => {
          const buckets = Array.isArray(mermaidCfg.buckets) && mermaidCfg.buckets.length > 0
            ? mermaidCfg.buckets
            : [{ maxNodes: 9, maxCompressionPercent: 50 }, { maxNodes: 25, maxCompressionPercent: 35 }, { maxNodes: null, maxCompressionPercent: 35 }];
          const bounded = buckets
            .filter((b) => typeof b.maxNodes === "number" && Number.isFinite(b.maxNodes))
            .sort((a, b) => a.maxNodes - b.maxNodes);
          for (const b of bounded) {
            if (nodeCount <= b.maxNodes) return Math.max(0, Math.min(85, Number(b.maxCompressionPercent) || 0));
          }
          const fallback = buckets.find((b) => b.maxNodes === null || b.maxNodes === undefined);
          if (fallback) return Math.max(0, Math.min(85, Number(fallback.maxCompressionPercent) || 0));
          return 35;
        };

        const getMinAllowedHeight = (m, pageMaxH) => {
          const nat = getNaturalHeight(m);
          if (nat <= 0) return 160;
          const minFloor = Math.max(80, Number(mermaidCfg.minHeightPx) || 110);
          const isMermaidSvg = m.tagName && m.tagName.toLowerCase() === "svg" && Boolean(m.closest(".mermaid-block"));
          const maxCompPct = isMermaidSvg ? getMaxCompressionPercent(countMermaidNodes(m)) : 35;
          const minScale = (100 - maxCompPct) / 100;
          return Math.min(pageMaxH, Math.max(minFloor, Math.round(nat * minScale)));
        };

        const tryCompressMediaToFit = (content) => {
          const pageMaxH = Math.max(160, content.clientHeight - 32);
          for (let attempt = 0; attempt < 5; attempt++) {
            if (content.scrollHeight <= content.clientHeight + 1) return true;
            const overflow = content.scrollHeight - content.clientHeight;
            let tallest = null;
            let tallestH = 0;
            let tallestMinH = 0;
            content.querySelectorAll(".mermaid-block svg, .diagram-figure img, .image-figure img").forEach((m) => {
              const h = m.getBoundingClientRect().height;
              const minH = getMinAllowedHeight(m, pageMaxH);
              if (h > minH + 2 && h > tallestH) {
                tallest = m;
                tallestH = h;
                tallestMinH = minH;
              }
            });
            if (!tallest) return false;
            const nextH = Math.max(tallestMinH, Math.floor(tallestH - overflow - 6));
            tallest.style.maxHeight = nextH + "px";
            tallest.style.width = "auto";
            tallest.style.height = "auto";
          }
          return content.scrollHeight <= content.clientHeight + 1;
        };

        // Record natural heights and ensure oversized Mermaid SVGs / images fit within one page (max 35% compression)
        pagesContainer.querySelectorAll(".book-page").forEach((pgEl) => {
          const content = pgEl.querySelector(".book-page-content, .md-preview-container");
          if (!content || !content.querySelector(".mermaid-block, img")) return;
          const maxMediaH = Math.max(160, content.clientHeight - 32);
          const visibleChildrenCount = Array.from(content.children).filter((c) => hasVisibleContent(c)).length;
          content.querySelectorAll(".mermaid-block svg").forEach((svg) => {
            if (!svg.getAttribute("viewBox")) {
              const w = parseFloat(svg.getAttribute("width") || "0") || svg.getBoundingClientRect().width;
              const h = parseFloat(svg.getAttribute("height") || "0") || svg.getBoundingClientRect().height;
              if (w > 0 && h > 0) svg.setAttribute("viewBox", "0 0 " + w + " " + h);
            }
            const natH = svg.getBoundingClientRect().height;
            if (natH > 0) svg.dataset.naturalHeight = String(Math.round(natH));
            const minAllowedH = getMinAllowedHeight(svg, maxMediaH);
            const targetH = visibleChildrenCount > 1
              ? Math.max(minAllowedH, Math.min(maxMediaH, Math.round(content.clientHeight * 0.65)))
              : maxMediaH;
            svg.style.maxWidth = "100%";
            svg.style.maxHeight = targetH + "px";
            svg.style.width = "auto";
            svg.style.height = "auto";
          });
          content.querySelectorAll("img").forEach((img) => {
            const natH = img.getBoundingClientRect().height;
            if (natH > 0) img.dataset.naturalHeight = String(Math.round(natH));
            img.style.maxWidth = "100%";
            img.style.maxHeight = maxMediaH + "px";
            img.style.width = "auto";
            img.style.height = "auto";
          });
        });

        // Prevent overflow:hidden from clipping content & eliminate large blank gaps before diagrams
        while (idx < pagesContainer.querySelectorAll(".book-page").length) {
          const allPages = pagesContainer.querySelectorAll(".book-page");
          const page = allPages[idx];
          const content = page.querySelector(".book-page-content, .md-preview-container");
          if (!content) {
            idx++;
            continue;
          }

          if (content.scrollHeight > content.clientHeight + 1) {
            if (!tryCompressMediaToFit(content)) {
              const moved = [];
              while (content.children.length > 1 && content.scrollHeight > content.clientHeight + 1) {
                const visibleCount = Array.from(content.children).filter((c) => hasVisibleContent(c)).length;
                const last = content.lastElementChild;
                if (!last) break;
                if (visibleCount <= 1 && hasVisibleContent(last)) break;
                content.removeChild(last);
                moved.unshift(last);
              }

              // If a single large block (UL/OL, code-block-wrapper, table, blockquote) still overflows, split its inner items
              if (moved.length === 0 && content.children.length === 1 && content.scrollHeight > content.clientHeight + 1) {
                const onlyChild = content.firstElementChild;
                if (onlyChild) {
                  if ((onlyChild.tagName === "UL" || onlyChild.tagName === "OL") && onlyChild.children.length > 1) {
                    const movedItems = [];
                    while (onlyChild.children.length > 1 && content.scrollHeight > content.clientHeight + 1) {
                      const lastLi = onlyChild.lastElementChild;
                      if (!lastLi) break;
                      onlyChild.removeChild(lastLi);
                      movedItems.unshift(lastLi);
                    }
                    if (movedItems.length > 0) {
                      const clonedList = onlyChild.cloneNode(false);
                      for (const li of movedItems) clonedList.appendChild(li);
                      moved.push(clonedList);
                    }
                  } else if (onlyChild.classList.contains("code-block-wrapper")) {
                    const codeEl = onlyChild.querySelector(".code-block-body pre code");
                    if (codeEl && codeEl.children.length > 1) {
                      const movedLines = [];
                      while (codeEl.children.length > 1 && content.scrollHeight > content.clientHeight + 1) {
                        const lastLine = codeEl.lastElementChild;
                        if (!lastLine) break;
                        codeEl.removeChild(lastLine);
                        movedLines.unshift(lastLine);
                      }
                      if (movedLines.length > 0) {
                        const clonedWrapper = onlyChild.cloneNode(true);
                        const clonedCode = clonedWrapper.querySelector(".code-block-body pre code");
                        if (clonedCode) {
                          clonedCode.innerHTML = "";
                          for (const ln of movedLines) clonedCode.appendChild(ln);
                        }
                        moved.push(clonedWrapper);
                      }
                    }
                  } else if (onlyChild.classList.contains("table-container") || onlyChild.tagName === "TABLE") {
                    const tbody = onlyChild.tagName === "TABLE" ? onlyChild.querySelector("tbody") : onlyChild.querySelector("table tbody");
                    if (tbody && tbody.children.length > 1) {
                      const movedRows = [];
                      while (tbody.children.length > 1 && content.scrollHeight > content.clientHeight + 1) {
                        const lastRow = tbody.lastElementChild;
                        if (!lastRow) break;
                        tbody.removeChild(lastRow);
                        movedRows.unshift(lastRow);
                      }
                      if (movedRows.length > 0) {
                        const clonedTableWrap = onlyChild.cloneNode(true);
                        const clonedTbody = clonedTableWrap.tagName === "TABLE" ? clonedTableWrap.querySelector("tbody") : clonedTableWrap.querySelector("table tbody");
                        if (clonedTbody) {
                          clonedTbody.innerHTML = "";
                          for (const tr of movedRows) clonedTbody.appendChild(tr);
                        }
                        moved.push(clonedTableWrap);
                      }
                    }
                  } else if (onlyChild.tagName === "BLOCKQUOTE" && onlyChild.children.length > 1) {
                    const movedChildren = [];
                    while (onlyChild.children.length > 1 && content.scrollHeight > content.clientHeight + 1) {
                      const lastEl = onlyChild.lastElementChild;
                      if (!lastEl) break;
                      onlyChild.removeChild(lastEl);
                      movedChildren.unshift(lastEl);
                    }
                    if (movedChildren.length > 0) {
                      const clonedBq = onlyChild.cloneNode(false);
                      for (const el of movedChildren) clonedBq.appendChild(el);
                      moved.push(clonedBq);
                    }
                  }
                }
              }

              // If the first pushed-off item is a diagram/image and blank space remains, pull following text up first
              if (moved.length > 1 && isMediaBlock(moved[0]) && content.clientHeight - getUsedHeight(content) > 44) {
                const remainingMoved = [moved[0]];
                let pulledTextAhead = false;
                for (let mIdx = 1; mIdx < moved.length; mIdx++) {
                  const candidate = moved[mIdx];
                  if (isMediaBlock(candidate)) {
                    remainingMoved.push(...moved.slice(mIdx));
                    break;
                  }
                  content.appendChild(candidate);
                  if (content.scrollHeight > content.clientHeight + 1) {
                    content.removeChild(candidate);
                    if ((candidate.tagName === "UL" || candidate.tagName === "OL") && candidate.children.length > 1) {
                      const partialList = candidate.cloneNode(false);
                      content.appendChild(partialList);
                      let pulledAny = false;
                      while (candidate.children.length > 0) {
                        const firstLi = candidate.firstElementChild;
                        if (!firstLi) break;
                        partialList.appendChild(firstLi);
                        if (content.scrollHeight > content.clientHeight + 1) {
                          partialList.removeChild(firstLi);
                          candidate.insertBefore(firstLi, candidate.firstChild);
                          break;
                        }
                        pulledAny = true;
                      }
                      if (!pulledAny) {
                        content.removeChild(partialList);
                      } else {
                        pulledTextAhead = true;
                      }
                    }
                    remainingMoved.push(...moved.slice(mIdx));
                    break;
                  }
                  pulledTextAhead = true;
                }
                if (pulledTextAhead) markDeferredMedia(moved[0]);
                moved.length = 0;
                moved.push(...remainingMoved);
              }

              if (moved.length > 0) {
                splitOccurred = true;
                const { nextContent } = createContinuationPage(page);
                for (const node of moved) {
                  nextContent.appendChild(node);
                }
              }
            }
          }

          const isHardBoundaryPage = (pgEl) => {
            if (!pgEl || !pgEl.classList || !pgEl.classList.contains("book-page")) return true;
            if (pgEl.querySelector(".book-cover, .toc-list")) return true;
            if (pgEl.querySelector('[id^="chapter-"], [data-manual-break="true"]')) return true;
            return false;
          };

          // Fill any blank space on non-cover/non-TOC pages from subsequent same-chapter pages
          if (!page.querySelector(".book-cover, .toc-list") && content.clientHeight - getUsedHeight(content) > 44) {
            let scanPage = page.nextElementSibling;
            let stopPulling = false;
            let deferredMediaToMark = null;
            let pulledAfterDeferred = false;

            while (scanPage && !stopPulling && !isHardBoundaryPage(scanPage) && content.clientHeight - getUsedHeight(content) > 44) {
              const scanContent = scanPage.querySelector(".book-page-content, .md-preview-container");
              if (!scanContent) break;

              const candidates = Array.from(scanContent.children);
              for (const candidate of candidates) {
                if (!hasVisibleContent(candidate)) continue;

                if (isMediaBlock(candidate)) {
                  if (deferredMediaToMark) {
                    stopPulling = true;
                    break;
                  }
                  const curRemaining = content.clientHeight - getUsedHeight(content);
                  const avail = curRemaining - 16;
                  const pageMaxH = Math.max(160, content.clientHeight - 32);
                  const mediaEl = candidate.querySelector("svg, img");
                  const minRequiredH = mediaEl ? getMinAllowedHeight(mediaEl, pageMaxH) : 160;
                  let fitted = false;
                  if (avail >= minRequiredH) {
                    const anchorRef = candidate.nextSibling;
                    const prevStyles = Array.from(candidate.querySelectorAll("svg, img")).map((m) => ({
                      el: m,
                      maxHeight: m.style.maxHeight,
                    }));
                    content.appendChild(candidate);
                    setMediaMaxHeight(candidate, avail);
                    if (content.scrollHeight <= content.clientHeight + 1) {
                      fitted = true;
                      splitOccurred = true;
                    } else {
                      scanContent.insertBefore(candidate, anchorRef);
                      prevStyles.forEach((s) => { s.el.style.maxHeight = s.maxHeight; });
                    }
                  }
                  if (!fitted) {
                    // Couldn't fit within <=35% compression: defer this media and keep scanning for text after it
                    deferredMediaToMark = candidate;
                  }
                  continue;
                }

                const ref = candidate.nextSibling;
                content.appendChild(candidate);
                if (content.scrollHeight > content.clientHeight + 1) {
                  scanContent.insertBefore(candidate, ref);

                  // Try pulling leading items from a list or code block to fill remaining space
                  if ((candidate.tagName === "UL" || candidate.tagName === "OL") && candidate.children.length > 1) {
                    const partialList = candidate.cloneNode(false);
                    content.appendChild(partialList);
                    let pulledAny = false;
                    while (candidate.children.length > 0) {
                      const firstLi = candidate.firstElementChild;
                      if (!firstLi) break;
                      partialList.appendChild(firstLi);
                      if (content.scrollHeight > content.clientHeight + 1) {
                        partialList.removeChild(firstLi);
                        candidate.insertBefore(firstLi, candidate.firstChild);
                        break;
                      }
                      pulledAny = true;
                    }
                    if (!pulledAny) {
                      content.removeChild(partialList);
                    } else {
                      splitOccurred = true;
                      if (deferredMediaToMark) pulledAfterDeferred = true;
                    }
                  } else if (candidate.classList.contains("code-block-wrapper")) {
                    const srcCode = candidate.querySelector(".code-block-body pre code");
                    if (srcCode && srcCode.children.length > 1) {
                      const partialWrap = candidate.cloneNode(true);
                      const partialCode = partialWrap.querySelector(".code-block-body pre code");
                      if (partialCode) {
                        partialCode.innerHTML = "";
                        content.appendChild(partialWrap);
                        let pulledLines = false;
                        while (srcCode.children.length > 0) {
                          const firstLine = srcCode.firstElementChild;
                          if (!firstLine) break;
                          partialCode.appendChild(firstLine);
                          if (content.scrollHeight > content.clientHeight + 1) {
                            partialCode.removeChild(firstLine);
                            srcCode.insertBefore(firstLine, srcCode.firstChild);
                            break;
                          }
                          pulledLines = true;
                        }
                        if (!pulledLines) {
                          content.removeChild(partialWrap);
                        } else {
                          splitOccurred = true;
                          if (deferredMediaToMark) pulledAfterDeferred = true;
                        }
                      }
                    }
                  }

                  stopPulling = true;
                  break;
                }

                // Avoid leaving an orphaned heading alone at the very bottom of a page
                if (/^H[1-6]$/.test(candidate.tagName)) {
                  const nextAfterHeading = candidates.slice(candidates.indexOf(candidate) + 1).find((c) => hasVisibleContent(c));
                  if (nextAfterHeading && !isMediaBlock(nextAfterHeading)) {
                    const hRef = nextAfterHeading.nextSibling;
                    content.appendChild(nextAfterHeading);
                    const nextFits = content.scrollHeight <= content.clientHeight + 1;
                    scanContent.insertBefore(nextAfterHeading, hRef);
                    if (!nextFits) {
                      scanContent.insertBefore(candidate, ref);
                      stopPulling = true;
                      break;
                    }
                  }
                }

                splitOccurred = true;
                if (deferredMediaToMark) pulledAfterDeferred = true;
              }
              scanPage = scanPage.nextElementSibling;
            }

            if (deferredMediaToMark && pulledAfterDeferred) {
              markDeferredMedia(deferredMediaToMark);
            }
          }

          idx++;
        }

        // Remove any blank pages (e.g. empty chapter anchor or empty pagebreak slice)
        let removedBlank = false;
        const allRenderedPages = Array.from(pagesContainer.querySelectorAll(".book-page"));
        if (allRenderedPages.length > 1) {
          allRenderedPages.forEach((pgEl) => {
            const content = pgEl.querySelector(".book-page-content, .md-preview-container");
            if (content && !hasVisibleContent(content)) {
              const nextPg = pgEl.nextElementSibling;
              const nextContent = nextPg && nextPg.classList.contains("book-page")
                ? nextPg.querySelector(".book-page-content, .md-preview-container")
                : null;
              if (nextContent) {
                Array.from(content.children).forEach((anchorEl) => {
                  nextContent.insertBefore(anchorEl, nextContent.firstChild);
                });
              }
              pgEl.remove();
              removedBlank = true;
            }
          });
        }

        if (splitOccurred || removedBlank) {
          const finalPages = Array.from(pagesContainer.querySelectorAll(".book-page"));
          const total = finalPages.length;
          finalPages.forEach((pgEl, pIdx) => {
            const num = pIdx + 1;
            pgEl.querySelectorAll(".book-hf-header span, .book-hf-footer span").forEach((span) => {
              const txt = span.textContent || "";
              if (/Page\\s+\\d+\\s+of\\s+\\d+/i.test(txt)) {
                span.textContent = txt.replace(/Page\\s+\\d+\\s+of\\s+\\d+/gi, "Page " + num + " of " + total);
              } else if (/^\\s*\\d+\\s*\\/\\s*\\d+\\s*$/.test(txt)) {
                span.textContent = num + " / " + total;
              }
            });
          });
        }
      })();
    `);
    const pg = req.config.pageConfig;
    const pdfBuffer = await win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      pageSize: (pg?.pageSize as any) || "A4",
      landscape: pg?.orientation === "landscape",
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    return pdfBuffer;
  } finally {
    try {
      fs.unlinkSync(tmpHtml);
    } catch {
      // ignore
    }
  }
}

export async function exportPdfWithElectron(req: ExportRequest, bookRoot: string): Promise<Buffer> {
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
    },
  });
  try {
    return await renderPdfOnWindow(win, req, bookRoot, new Map<string, string>());
  } finally {
    win.destroy();
  }
}

export async function exportPdfBatchWithElectron(
  reqs: ExportRequest[],
  bookRoot: string,
  onChapterPdf: (index: number, pdfBuffer: Buffer) => void
): Promise<void> {
  if (reqs.length === 0) return;
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
    },
  });
  const assetCache = new Map<string, string>();
  try {
    for (let i = 0; i < reqs.length; i++) {
      const buf = await renderPdfOnWindow(win, reqs[i], bookRoot, assetCache);
      onChapterPdf(i, buf);
    }
  } finally {
    win.destroy();
  }
}

function parseInlineRuns(text: string): TextRun[] {
  const runs: TextRun[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|_[^_]+_|`[^`]+`|<mark>.*?<\/mark>|<u>.*?<\/u>)/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      runs.push(new TextRun(text.slice(lastIdx, match.index)));
    }
    const tok = match[0];
    if ((tok.startsWith("**") && tok.endsWith("**")) || (tok.startsWith("__") && tok.endsWith("__"))) {
      runs.push(new TextRun({ text: tok.slice(2, -2), bold: true }));
    } else if (tok.startsWith("~~") && tok.endsWith("~~")) {
      runs.push(new TextRun({ text: tok.slice(2, -2), strike: true }));
    } else if ((tok.startsWith("*") && tok.endsWith("*")) || (tok.startsWith("_") && tok.endsWith("_"))) {
      runs.push(new TextRun({ text: tok.slice(1, -1), italics: true }));
    } else if (tok.startsWith("`") && tok.endsWith("`")) {
      runs.push(new TextRun({ text: tok.slice(1, -1), font: "Consolas", size: 19 }));
    } else if (/^<mark>/i.test(tok)) {
      runs.push(new TextRun({ text: tok.replace(/<\/?mark>/gi, ""), highlight: "yellow" }));
    } else if (/^<u>/i.test(tok)) {
      runs.push(new TextRun({ text: tok.replace(/<\/?u>/gi, ""), underline: {} }));
    } else {
      runs.push(new TextRun(tok));
    }
    lastIdx = match.index + tok.length;
  }

  if (lastIdx < text.length) {
    runs.push(new TextRun(text.slice(lastIdx)));
  }
  return runs.length > 0 ? runs : [new TextRun("")];
}

function resolveDocxImage(bookRoot: string, rawSrc: string): { data: Buffer; type: "png" | "jpg" | "gif" } | null {
  let rel = rawSrc;
  if (rel.startsWith("mbv-asset://")) {
    const idx = rel.indexOf("/", "mbv-asset://".length);
    rel = idx >= 0 ? decodeURIComponent(rel.slice(idx + 1)) : "";
  }
  try {
    let target = resolveSafeBookPath(bookRoot, rel);
    if (target.toLowerCase().endsWith(".svg")) {
      const pngSidecar = target.slice(0, -4) + ".png";
      if (fs.existsSync(pngSidecar)) {
        target = pngSidecar;
      } else {
        return null;
      }
    }
    if (!fs.existsSync(target)) return null;
    const ext = path.extname(target).toLowerCase();
    const type = ext === ".jpg" || ext === ".jpeg" ? "jpg" : ext === ".gif" ? "gif" : "png";
    return { data: fs.readFileSync(target), type };
  } catch {
    return null;
  }
}

function buildDocxHeaderFooterParagraph(template: string, bookTitle: string, chapterTitle: string): Paragraph {
  const parts = (template || "").split(/(\{\{\s*(?:page|total_pages)\s*\}\})/g);
  const children: any[] = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const part of parts) {
    const m = part.match(/^\{\{\s*(page|total_pages)\s*\}\}$/);
    if (m) {
      children.push(
        new TextRun({
          children: [m[1] === "page" ? PageNumber.CURRENT : PageNumber.TOTAL_PAGES],
          size: 18,
          color: "6E7781",
        })
      );
    } else if (part) {
      const text = part
        .replace(/\{\{\s*book_title\s*\}\}/g, bookTitle)
        .replace(/\{\{\s*chapter_title\s*\}\}/g, chapterTitle)
        .replace(/\{\{\s*date\s*\}\}/g, today)
        .replace(/\{\{\s*year\s*\}\}/g, today.slice(0, 4));
      children.push(new TextRun({ text, size: 18, color: "6E7781" }));
    }
  }
  return new Paragraph({ children, alignment: AlignmentType.CENTER });
}

export async function exportDocxBuffer(req: ExportRequest, bookRoot: string): Promise<Buffer> {
  const title = req.config.title || "Untitled Book";
  const showLineNos = req.config.codeConfig?.showLineNumbers ?? true;
  const startLine = req.config.codeConfig?.startLine ?? 1;
  const hf = req.config.headerFooter;
  const children: Array<Paragraph | Table> = [];

  // Cover Page
  children.push(
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { before: 1200, after: 200 },
    })
  );
  if (req.config.subtitle) {
    children.push(
      new Paragraph({
        text: req.config.subtitle,
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
      })
    );
  }
  if (req.config.author) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: `By ${req.config.author}`, bold: true })],
        alignment: AlignmentType.CENTER,
      })
    );
  }
  children.push(new Paragraph({ children: [new PageBreak()] }));

  // Index / TOC
  if (req.config.indexConfig?.enabled && req.indexEntries.length > 0) {
    children.push(
      new Paragraph({
        text: req.config.indexConfig.title || "Table of Contents",
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 200 },
      })
    );
    for (const entry of req.indexEntries) {
      children.push(
        new Paragraph({
          indent: { left: entry.depth * 320 },
          spacing: { after: 80 },
          tabStops: [{ type: "right", position: 9000, leader: "dot" }],
          children: [
            ...(entry.label ? [new TextRun({ text: `${entry.label} `, bold: true })] : []),
            new TextRun({ text: entry.text, bold: entry.kind === "chapter" }),
            ...(entry.pageNumber !== undefined
              ? [new TextRun({ text: `\t${entry.pageNumber}`, color: "57606A" })]
              : []),
          ],
        })
      );
    }
    children.push(new Paragraph({ children: [new PageBreak()] }));
  }

  // Chapters
  const headingMap: Record<number, any> = {
    1: HeadingLevel.HEADING_1,
    2: HeadingLevel.HEADING_2,
    3: HeadingLevel.HEADING_3,
    4: HeadingLevel.HEADING_4,
    5: HeadingLevel.HEADING_5,
    6: HeadingLevel.HEADING_6,
  };

  req.chapters.forEach((ch, chIdx) => {
    if (chIdx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
    const lines = ch.content.replace(/\r\n/g, "\n").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Fenced Code Block
      const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)/);
      if (fenceMatch) {
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].startsWith("```")) {
          codeLines.push(lines[i]);
          i++;
        }
        if (showLineNos) {
          const rows = codeLines.map((cl, idx) => {
            return new TableRow({
              children: [
                new TableCell({
                  width: { size: 700, type: WidthType.DXA },
                  shading: { type: ShadingType.CLEAR, fill: "EEF1F4" },
                  borders: {
                    top: { style: BorderStyle.NONE },
                    bottom: { style: BorderStyle.NONE },
                    left: { style: BorderStyle.NONE },
                    right: { style: BorderStyle.SINGLE, size: 4, color: "D0D7DE" },
                  },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [new TextRun({ text: String(startLine + idx), font: "Consolas", size: 18, color: "8C959F" })],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 8600, type: WidthType.DXA },
                  shading: { type: ShadingType.CLEAR, fill: "F6F8FA" },
                  borders: {
                    top: { style: BorderStyle.NONE },
                    bottom: { style: BorderStyle.NONE },
                    left: { style: BorderStyle.NONE },
                    right: { style: BorderStyle.NONE },
                  },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: cl || " ", font: "Consolas", size: 19 })],
                    }),
                  ],
                }),
              ],
            });
          });
          if (rows.length > 0) {
            children.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));
          }
        } else {
          children.push(
            new Paragraph({
              shading: { type: ShadingType.CLEAR, fill: "F6F8FA" },
              spacing: { before: 120, after: 120 },
              children: [new TextRun({ text: codeLines.join("\n"), font: "Consolas", size: 19 })],
            })
          );
        }
        continue;
      }

      // Headings
      const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
      if (hMatch) {
        const lvl = hMatch[1].length;
        children.push(
          new Paragraph({
            heading: headingMap[lvl] ?? HeadingLevel.HEADING_1,
            children: parseInlineRuns(hMatch[2].trim()),
            spacing: { before: 220, after: 100 },
          })
        );
        continue;
      }

      // Image
      const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch) {
        const imgAsset = resolveDocxImage(bookRoot, imgMatch[2]);
        if (imgAsset) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: imgAsset.data,
                  transformation: { width: 480, height: 320 },
                  type: imgAsset.type,
                }),
              ],
              spacing: { before: 120, after: 120 },
            })
          );
        } else {
          children.push(new Paragraph({ text: `[Image: ${imgMatch[1] || imgMatch[2]}]` }));
        }
        continue;
      }

      // Table
      if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
        const tableRows: string[][] = [];
        while (i < lines.length && lines[i].trim().startsWith("|") && lines[i].trim().endsWith("|")) {
          const rowLine = lines[i].trim();
          if (!/^\|[\s-:|]+\|$/.test(rowLine)) {
            tableRows.push(
              rowLine
                .slice(1, -1)
                .split("|")
                .map((c) => c.trim())
            );
          }
          i++;
        }
        i--;
        if (tableRows.length > 0) {
          const docxRows = tableRows.map(
            (r, rIdx) =>
              new TableRow({
                children: r.map(
                  (cellText) =>
                    new TableCell({
                      shading: rIdx === 0 ? { type: ShadingType.CLEAR, fill: "F6F8FA" } : undefined,
                      children: [new Paragraph({ children: parseInlineRuns(cellText) })],
                    })
                ),
              })
          );
          children.push(new Table({ rows: docxRows, width: { size: 100, type: WidthType.PERCENTAGE } }));
        }
        continue;
      }

      // Blockquote
      if (line.startsWith(">")) {
        children.push(
          new Paragraph({
            indent: { left: 420 },
            children: parseInlineRuns(line.replace(/^>\s?/, "")),
          })
        );
        continue;
      }

      // Bullet / Task / Ordered list
      const ulMatch = line.match(/^\s*[-*+]\s+(.*)$/);
      if (ulMatch) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            children: parseInlineRuns(ulMatch[1]),
          })
        );
        continue;
      }
      const olMatch = line.match(/^\s*(\d+)\.\s+(.*)$/);
      if (olMatch) {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            children: [new TextRun({ text: `${olMatch[1]}. `, bold: true }), ...parseInlineRuns(olMatch[2])],
          })
        );
        continue;
      }

      if (line.trim() === "") continue;

      children.push(
        new Paragraph({
          children: parseInlineRuns(line),
          spacing: { after: 100 },
        })
      );
    }
  });

  const firstChapterTitle = req.chapters[0]?.title || "";
  const hdrTemplate = [hf?.header?.left, hf?.header?.center, hf?.header?.right].filter(Boolean).join("   |   ");
  const ftrTemplate = [hf?.footer?.left, hf?.footer?.center, hf?.footer?.right].filter(Boolean).join("   |   ");

  const doc = new Document({
    sections: [
      {
        properties: {
          titlePage: Boolean(hf?.hideOnFirstPage),
        },
        headers: hf?.enabled && (hf?.headerEnabled ?? true) && hdrTemplate
          ? { default: new Header({ children: [buildDocxHeaderFooterParagraph(hdrTemplate, title, firstChapterTitle)] }) }
          : undefined,
        footers: hf?.enabled && (hf?.footerEnabled ?? true) && ftrTemplate
          ? { default: new Footer({ children: [buildDocxHeaderFooterParagraph(ftrTemplate, title, firstChapterTitle)] }) }
          : undefined,
        children,
      },
    ],
  });

  return await Packer.toBuffer(doc);
}
