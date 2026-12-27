import React, { useState } from "react";
import { BookConfig, NumberingStyle } from "../../types/book";

interface IndexDesignerProps {
  config: BookConfig;
  onSave: (partial: Partial<BookConfig>) => void;
  onClose: () => void;
}

export const IndexDesigner: React.FC<IndexDesignerProps> = ({ config, onSave, onClose }) => {
  const [title, setTitle] = useState(config.title);
  const [subtitle, setSubtitle] = useState(config.subtitle);
  const [author, setAuthor] = useState(config.author);
  const [idxCfg, setIdxCfg] = useState({ ...config.indexConfig });

  const handleApply = () => {
    onSave({
      title,
      subtitle,
      author,
      indexConfig: {
        ...idxCfg,
        maxLevel: Math.max(idxCfg.minLevel, idxCfg.maxLevel),
      },
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>📑 Book Metadata & Index Designer</span>
          <button className="tool-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="form-grid">
            <label className="form-field">
              Book Title
              <input className="form-input" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="form-field">
              Subtitle
              <input className="form-input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </label>
            <label className="form-field">
              Author
              <input className="form-input" value={author} onChange={(e) => setAuthor(e.target.value)} />
            </label>
          </div>

          <hr style={{ borderColor: "var(--border-subtle)" }} />

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={idxCfg.enabled}
              onChange={(e) => setIdxCfg({ ...idxCfg, enabled: e.target.checked })}
            />
            Include Index / Table of Contents section
          </label>

          <div className="form-grid">
            <label className="form-field">
              Index Heading Title
              <input
                className="form-input"
                value={idxCfg.title}
                onChange={(e) => setIdxCfg({ ...idxCfg, title: e.target.value })}
              />
            </label>

            <label className="form-field">
              Min Heading Level (H{idxCfg.minLevel})
              <select
                className="form-select"
                value={idxCfg.minLevel}
                onChange={(e) => {
                  const minLevel = Number(e.target.value);
                  setIdxCfg({ ...idxCfg, minLevel, maxLevel: Math.max(minLevel, idxCfg.maxLevel) });
                }}
              >
                {[1, 2, 3, 4, 5, 6].map((l) => (
                  <option key={l} value={l}>H{l}</option>
                ))}
              </select>
            </label>

            <label className="form-field">
              Max Heading Level (H{idxCfg.maxLevel})
              <select
                className="form-select"
                value={idxCfg.maxLevel}
                onChange={(e) => setIdxCfg({ ...idxCfg, maxLevel: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 5, 6]
                  .filter((l) => l >= idxCfg.minLevel)
                  .map((l) => (
                    <option key={l} value={l}>H{l}</option>
                  ))}
              </select>
            </label>
          </div>

          <div className="form-grid">
            <label className="form-field">
              Numbering Style
              <select
                className="form-select"
                value={idxCfg.numberingStyle}
                onChange={(e) => setIdxCfg({ ...idxCfg, numberingStyle: e.target.value as NumberingStyle })}
              >
                <option value="decimal">Decimal (1., 1.1., 1.1.1.)</option>
                <option value="roman">Roman Chapters (I., II., 1.)</option>
                <option value="bullet">Bullets (•)</option>
                <option value="none">None (Clean)</option>
              </select>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, paddingTop: 18 }}>
              <input
                type="checkbox"
                checked={idxCfg.includeChapters}
                onChange={(e) => setIdxCfg({ ...idxCfg, includeChapters: e.target.checked })}
              />
              Include chapter filenames/titles as top-level entries
            </label>
          </div>
        </div>
        <div className="modal-footer">
          <button className="tool-btn" onClick={onClose}>Cancel</button>
          <button className="tool-btn tool-btn-primary" onClick={handleApply}>Save Index Settings</button>
        </div>
      </div>
    </div>
  );
};
