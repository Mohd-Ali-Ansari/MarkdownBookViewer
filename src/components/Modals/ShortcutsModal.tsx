import React from "react";

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    title: "File & Workspace",
    items: [
      ["New Chapter", "Ctrl / Cmd + N"],
      ["Add Book Folder", "Ctrl / Cmd + O"],
      ["Add Multiple Book Folders", "Ctrl / Cmd + Shift + O"],
      ["Save Chapter", "Ctrl / Cmd + S"],
      ["Export Book / Chapter", "Ctrl / Cmd + E"],
    ],
  },
  {
    title: "Search & Navigation",
    items: [
      ["Find & Replace (Current File)", "Ctrl / Cmd + F / H"],
      ["Find in All Book Files", "Ctrl / Cmd + Shift + F"],
      ["Split / Preview / Source / Book View", "Ctrl / Cmd + 1 / 2 / 3 / 4"],
      ["Keyboard Shortcuts Reference", "Ctrl / Cmd + /"],
    ],
  },
  {
    title: "Markdown Editing (OCR_Run)",
    items: [
      ["Undo / Redo", "Ctrl / Cmd + Z / Y"],
      ["Bold / Italic / Underline", "Ctrl / Cmd + B / I / U"],
      ["Indent / Unindent (4 spaces)", "Tab / Shift + Tab"],
      ["Paste Image from Clipboard", "Ctrl / Cmd + V"],
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ width: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>⌨ Keyboard Shortcuts</span>
          <button className="tool-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {SHORTCUT_GROUPS.map((grp) => (
            <div key={grp.title}>
              <h4 style={{ fontSize: 12.5, color: "var(--accent-blue)", marginBottom: 8 }}>{grp.title}</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {grp.items.map(([label, keys]) => (
                  <div
                    key={label}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "6px 10px",
                      background: "var(--bg-card)",
                      borderRadius: 5,
                      fontSize: 12.5,
                    }}
                  >
                    <span>{label}</span>
                    <code style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--text-secondary)" }}>
                      {keys}
                    </code>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="modal-footer">
          <button className="tool-btn tool-btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
};
