import React, { useEffect, useState } from "react";
import { HeaderFooterConfig } from "../../types/book";
import { evaluateHeaderFooter } from "../../utils/headerFooterEval";

interface HeaderFooterModalProps {
  bookTitle: string;
  config: HeaderFooterConfig;
  onSave: (next: HeaderFooterConfig) => void;
  onClose: () => void;
}

const VARIABLES = [
  "{{book_title}}",
  "{{chapter_title}}",
  "{{author}}",
  "{{page}}",
  "{{total_pages}}",
  "{{date}}",
  "{{year}}",
  "{{chapter_index}}",
  "{{ page % 2 === 0 ? book_title : chapter_title }}",
];

export const HeaderFooterModal: React.FC<HeaderFooterModalProps> = ({
  bookTitle,
  config,
  onSave,
  onClose,
}) => {
  const [hf, setHf] = useState<HeaderFooterConfig>(() => ({
    ...structuredClone(config),
    headerEnabled: config.headerEnabled ?? true,
    footerEnabled: config.footerEnabled ?? true,
  }));
  const [previewPage, setPreviewPage] = useState(2);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const previewEval = evaluateHeaderFooter(hf, {
    book_title: bookTitle || "Sample Book",
    author: "Author",
    chapter_title: "Chapter 1: Getting Started",
    file_name: "01_intro.md",
    page: previewPage,
    total_pages: 10,
    date: new Date().toISOString().slice(0, 10),
    year: new Date().toISOString().slice(0, 4),
    chapter_index: 1,
    total_chapters: 5,
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ width: 760 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>🧩 Programmable Header & Footer</span>
          <button className="tool-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={hf.enabled && (hf.headerEnabled ?? true)}
                onChange={(e) => {
                  const headerEnabled = e.target.checked;
                  const footerEnabled = hf.footerEnabled ?? true;
                  setHf({ ...hf, headerEnabled, enabled: headerEnabled || footerEnabled });
                }}
              />
              Enable Header
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={hf.enabled && (hf.footerEnabled ?? true)}
                onChange={(e) => {
                  const footerEnabled = e.target.checked;
                  const headerEnabled = hf.headerEnabled ?? true;
                  setHf({ ...hf, footerEnabled, enabled: headerEnabled || footerEnabled });
                }}
              />
              Enable Footer
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={hf.hideOnFirstPage}
                onChange={(e) => setHf({ ...hf, hideOnFirstPage: e.target.checked })}
              />
              Hide on Page 1 (Cover)
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={hf.differentOddEven}
                onChange={(e) => setHf({ ...hf, differentOddEven: e.target.checked })}
              />
              Mirror Odd / Even Pages
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={hf.showDivider}
                onChange={(e) => setHf({ ...hf, showDivider: e.target.checked })}
              />
              Show Divider Line
            </label>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <span style={{ fontSize: 11.5, color: "var(--text-muted)", alignSelf: "center" }}>Variables:</span>
            {VARIABLES.map((v) => (
              <code
                key={v}
                style={{
                  fontSize: 11,
                  padding: "2px 6px",
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 4,
                  cursor: "pointer",
                }}
                title="Click to copy template token"
                onClick={() => navigator.clipboard.writeText(v)}
              >
                {v}
              </code>
            ))}
          </div>

          <div className="form-grid">
            <label className="form-field">
              Header Left
              <input
                className="form-input"
                value={hf.header.left}
                onChange={(e) => setHf({ ...hf, header: { ...hf.header, left: e.target.value } })}
              />
            </label>
            <label className="form-field">
              Header Center
              <input
                className="form-input"
                value={hf.header.center}
                onChange={(e) => setHf({ ...hf, header: { ...hf.header, center: e.target.value } })}
              />
            </label>
            <label className="form-field">
              Header Right
              <input
                className="form-input"
                value={hf.header.right}
                onChange={(e) => setHf({ ...hf, header: { ...hf.header, right: e.target.value } })}
              />
            </label>
          </div>

          <div className="form-grid">
            <label className="form-field">
              Footer Left
              <input
                className="form-input"
                value={hf.footer.left}
                onChange={(e) => setHf({ ...hf, footer: { ...hf.footer, left: e.target.value } })}
              />
            </label>
            <label className="form-field">
              Footer Center
              <input
                className="form-input"
                value={hf.footer.center}
                onChange={(e) => setHf({ ...hf, footer: { ...hf.footer, center: e.target.value } })}
              />
            </label>
            <label className="form-field">
              Footer Right
              <input
                className="form-input"
                value={hf.footer.right}
                onChange={(e) => setHf({ ...hf, footer: { ...hf.footer, right: e.target.value } })}
              />
            </label>
          </div>

          <label className="form-field">
            Programmable JavaScript Hook (Optional — receives <code>ctx</code> and <code>current</code>)
            <textarea
              className="form-textarea"
              placeholder={`// Example:\n// if (ctx.page % 2 === 0) current.headerLeft = ctx.book_title;`}
              value={hf.customScript}
              onChange={(e) => setHf({ ...hf, customScript: e.target.value })}
            />
          </label>

          {/* Live Preview */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 6, padding: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Live Preview (Page {previewPage} of 10)</span>
              <div style={{ display: "flex", gap: 6 }}>
                {[1, 2, 3].map((p) => (
                  <button
                    key={p}
                    className={`find-btn ${previewPage === p ? "tool-btn-primary" : ""}`}
                    onClick={() => setPreviewPage(p)}
                  >
                    Page {p}
                  </button>
                ))}
              </div>
            </div>
            {previewEval.error && (
              <div style={{ color: "#ff6b6b", fontSize: 12, marginBottom: 6 }}>Script Error: {previewEval.error}</div>
            )}
            {previewEval.hide ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>(Hidden on this page)</div>
            ) : (
              <>
                <div className="book-hf-bar book-hf-header with-divider">
                  <span>{previewEval.headerLeft}</span>
                  <span>{previewEval.headerCenter}</span>
                  <span>{previewEval.headerRight}</span>
                </div>
                <div style={{ padding: "8px 0", fontSize: 11.5, color: "var(--text-muted)", textAlign: "center" }}>
                  ... Page Content ...
                </div>
                <div className="book-hf-bar book-hf-footer with-divider">
                  <span>{previewEval.footerLeft}</span>
                  <span>{previewEval.footerCenter}</span>
                  <span>{previewEval.footerRight}</span>
                </div>
              </>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button className="tool-btn" onClick={onClose}>Cancel</button>
          <button
            className="tool-btn tool-btn-primary"
            onClick={() => {
              onSave(hf);
              onClose();
            }}
          >
            Save Header & Footer
          </button>
        </div>
      </div>
    </div>
  );
};
