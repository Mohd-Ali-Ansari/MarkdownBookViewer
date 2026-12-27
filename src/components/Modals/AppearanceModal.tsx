import React, { useState } from "react";
import { ThemeName, UiPreferences } from "../../types/book";

interface AppearanceModalProps {
  theme: ThemeName;
  prefs: UiPreferences;
  onApply: (theme: ThemeName, prefs: UiPreferences) => void;
  onClose: () => void;
}

const THEMES: Array<{ value: ThemeName; label: string; desc: string }> = [
  { value: "dark", label: "Fluent Dark", desc: "OCR_Run Windows 11 dark theme" },
  { value: "light", label: "Fluent Light", desc: "Clean daylight workspace" },
  { value: "high-contrast", label: "High Contrast Dark", desc: "Pure black + bright accents for maximum legibility" },
  { value: "high-contrast-light", label: "High Contrast Light", desc: "Pure white + deep black text & crisp borders" },
  { value: "sepia", label: "Sepia Paper", desc: "Warm low-glare reading theme" },
];

export const AppearanceModal: React.FC<AppearanceModalProps> = ({
  theme,
  prefs,
  onApply,
  onClose,
}) => {
  const [selectedTheme, setSelectedTheme] = useState<ThemeName>(theme);
  const [ui, setUi] = useState<UiPreferences>({ ...prefs });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ width: 560 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>🎨 UI & Theme Customization</span>
          <button className="tool-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {THEMES.map((t) => (
              <button
                key={t.value}
                className={`tool-btn ${selectedTheme === t.value ? "active" : ""}`}
                style={{
                  flexDirection: "column",
                  alignItems: "flex-start",
                  padding: "10px 12px",
                  border: "1px solid var(--border-color)",
                  textAlign: "left",
                }}
                onClick={() => setSelectedTheme(t.value)}
              >
                <strong style={{ fontSize: 13 }}>{t.label}</strong>
                <span style={{ fontSize: 11, opacity: 0.75, whiteSpace: "normal" }}>{t.desc}</span>
              </button>
            ))}
          </div>

          <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label className="form-field">
              Editor Font Size (px)
              <input
                type="number"
                min={10}
                max={26}
                step={0.5}
                className="form-input"
                value={ui.editorFontSize}
                onChange={(e) => setUi({ ...ui, editorFontSize: Number(e.target.value) || 13.5 })}
              />
            </label>
            <label className="form-field">
              Preview Font Size (px)
              <input
                type="number"
                min={11}
                max={28}
                step={0.5}
                className="form-input"
                value={ui.previewFontSize}
                onChange={(e) => setUi({ ...ui, previewFontSize: Number(e.target.value) || 14.5 })}
              />
            </label>
            <label className="form-field">
              Line Height
              <input
                type="number"
                min={1.2}
                max={2.4}
                step={0.05}
                className="form-input"
                value={ui.lineHeight}
                onChange={(e) => setUi({ ...ui, lineHeight: Number(e.target.value) || 1.65 })}
              />
            </label>
            <label className="form-field">
              Preview Font Family
              <select
                className="form-select"
                value={ui.fontFamily}
                onChange={(e) => setUi({ ...ui, fontFamily: e.target.value as UiPreferences["fontFamily"] })}
              >
                <option value="system">System Sans-Serif</option>
                <option value="serif">Book Serif (Georgia)</option>
                <option value="mono">Monospace</option>
              </select>
            </label>
          </div>
        </div>
        <div className="modal-footer">
          <button className="tool-btn" onClick={onClose}>Cancel</button>
          <button
            className="tool-btn tool-btn-primary"
            onClick={() => {
              onApply(selectedTheme, ui);
              onClose();
            }}
          >
            Apply Appearance
          </button>
        </div>
      </div>
    </div>
  );
};
