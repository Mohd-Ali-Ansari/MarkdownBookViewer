import React, { useState } from "react";
import { PageConfig, PageSizeName } from "../../types/book";

interface PageSetupModalProps {
  config: PageConfig;
  onSave: (next: PageConfig) => void;
  onClose: () => void;
}

const PAGE_SIZES: Array<{ value: PageSizeName; label: string }> = [
  { value: "A4", label: "A4 (210 × 297 mm)" },
  { value: "Letter", label: "Letter (215.9 × 279.4 mm)" },
  { value: "Legal", label: "Legal (215.9 × 355.6 mm)" },
  { value: "A5", label: "A5 (148 × 210 mm)" },
  { value: "B5", label: "B5 (176 × 250 mm)" },
];

export const PageSetupModal: React.FC<PageSetupModalProps> = ({ config, onSave, onClose }) => {
  const [pg, setPg] = useState<PageConfig>({ ...config });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>📄 Book Page Size & Margins</span>
          <button className="tool-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label className="form-field">
              Page Size
              <select
                className="form-select"
                value={pg.pageSize}
                onChange={(e) => setPg({ ...pg, pageSize: e.target.value as PageSizeName })}
              >
                {PAGE_SIZES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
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

          <div className="form-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
            <label className="form-field">
              Top (mm)
              <input
                type="number"
                min={0}
                max={80}
                className="form-input"
                value={pg.marginTop}
                onChange={(e) => setPg({ ...pg, marginTop: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="form-field">
              Bottom (mm)
              <input
                type="number"
                min={0}
                max={80}
                className="form-input"
                value={pg.marginBottom}
                onChange={(e) => setPg({ ...pg, marginBottom: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="form-field">
              Left (mm)
              <input
                type="number"
                min={0}
                max={80}
                className="form-input"
                value={pg.marginLeft}
                onChange={(e) => setPg({ ...pg, marginLeft: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="form-field">
              Right (mm)
              <input
                type="number"
                min={0}
                max={80}
                className="form-input"
                value={pg.marginRight}
                onChange={(e) => setPg({ ...pg, marginRight: Number(e.target.value) || 0 })}
              />
            </label>
          </div>
          <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label className="form-field">
              Font Size (px)
              <input
                type="number"
                min={9}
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
        </div>
        <div className="modal-footer">
          <button className="tool-btn" onClick={onClose}>Cancel</button>
          <button
            className="tool-btn tool-btn-primary"
            onClick={() => {
              onSave(pg);
              onClose();
            }}
          >
            Apply Page Layout
          </button>
        </div>
      </div>
    </div>
  );
};
