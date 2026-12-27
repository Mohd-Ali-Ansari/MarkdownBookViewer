import React, { useEffect, useState } from "react";
import { Excalidraw, exportToBlob, exportToSvg, serializeAsJSON } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types/types";
import { ThemeName } from "../../types/book";

interface ExcalidrawModalProps {
  bookId: string;
  editSvgRelPath: string | null;
  theme: ThemeName;
  onSaveDiagram: (svgRelPath: string, isNew: boolean) => void;
  onClose: () => void;
}

export const ExcalidrawModal: React.FC<ExcalidrawModalProps> = ({
  bookId,
  editSvgRelPath,
  theme,
  onSaveDiagram,
  onClose,
}) => {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [initialData, setInitialData] = useState<any>(null);
  const [loading, setLoading] = useState(Boolean(editSvgRelPath));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  useEffect(() => {
    if (!editSvgRelPath) {
      setInitialData(null);
      setLoading(false);
      return;
    }
    const scenePath = editSvgRelPath.replace(/\.svg$/i, ".excalidraw");
    window.mbvApi
      .readAssetText(bookId, scenePath)
      .then((jsonStr) => {
        setInitialData(JSON.parse(jsonStr));
      })
      .catch(() => {
        setInitialData(null);
      })
      .finally(() => setLoading(false));
  }, [bookId, editSvgRelPath]);

  const handleSave = async () => {
    if (!api) return;
    setSaving(true);
    try {
      const elements = api.getSceneElements();
      const appState = api.getAppState();
      const files = api.getFiles();

      const stem = editSvgRelPath
        ? editSvgRelPath.replace(/^assets\//, "").replace(/\.svg$/i, "")
        : `diag_${Date.now()}`;
      const overwrite = Boolean(editSvgRelPath);

      const sceneJson = serializeAsJSON(elements, appState, files, "local");
      await window.mbvApi.saveAsset(
        bookId,
        `${stem}.excalidraw`,
        new TextEncoder().encode(sceneJson),
        overwrite
      );

      const svgEl = await exportToSvg({
        elements,
        appState: {
          ...appState,
          exportWithDarkMode: false,
          exportBackground: true,
          viewBackgroundColor: "#ffffff",
        },
        files,
      });
      const svgString = new XMLSerializer().serializeToString(svgEl);
      const svgRes = await window.mbvApi.saveAsset(
        bookId,
        `${stem}.svg`,
        new TextEncoder().encode(svgString),
        overwrite
      );

      // Also save a PNG sidecar for DOCX export compatibility
      const pngBlob = await exportToBlob({
        elements,
        appState: {
          ...appState,
          exportWithDarkMode: false,
          exportBackground: true,
          viewBackgroundColor: "#ffffff",
        },
        files,
        mimeType: "image/png",
      });
      if (pngBlob) {
        const pngBuf = new Uint8Array(await pngBlob.arrayBuffer());
        await window.mbvApi.saveAsset(bookId, `${stem}.png`, pngBuf, overwrite);
      }

      onSaveDiagram(svgRes.relPath, !editSvgRelPath);
      onClose();
    } catch (err: any) {
      alert(`Failed to save diagram: ${err?.message || err}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel modal-fullscreen" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>🎨 Excalidraw Diagram Editor {editSvgRelPath ? `— ${editSvgRelPath}` : ""}</span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="tool-btn" onClick={onClose} disabled={saving}>Cancel</button>
            <button className="tool-btn tool-btn-primary" onClick={handleSave} disabled={saving || loading}>
              {saving ? "Saving..." : "Save & Insert Diagram"}
            </button>
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 0, width: "100%", height: "100%", position: "relative" }}>
          {loading ? (
            <div className="empty-state">Loading diagram...</div>
          ) : (
            <div style={{ width: "100%", height: "100%" }}>
              <Excalidraw
                excalidrawAPI={(a) => setApi(a)}
                initialData={initialData || undefined}
                theme={theme === "light" || theme === "high-contrast-light" || theme === "sepia" ? "light" : "dark"}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
