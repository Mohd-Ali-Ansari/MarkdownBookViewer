import React from "react";
import { FormatAction } from "../../utils/formattingActions";

interface FormattingRibbonProps {
  showLineNumbers: boolean;
  onFormat: (action: FormatAction) => void;
  onInsertImage: () => void;
  onOpenExcalidraw: () => void;
  onToggleLineNumbers: () => void;
}

export const FormattingRibbon: React.FC<FormattingRibbonProps> = ({
  showLineNumbers,
  onFormat,
  onInsertImage,
  onOpenExcalidraw,
  onToggleLineNumbers,
}) => {
  return (
    <div className="pane-formatting-bar">
      <div className="fmt-group">
        <button className="fmt-btn" title="Bold (Ctrl+B)" onClick={() => onFormat("bold")}><strong>B</strong></button>
        <button className="fmt-btn" title="Italic (Ctrl+I)" onClick={() => onFormat("italic")}><em>I</em></button>
        <button className="fmt-btn" title="Underline (Ctrl+U)" onClick={() => onFormat("underline")}><u>U</u></button>
        <button className="fmt-btn" title="Strikethrough" onClick={() => onFormat("strikethrough")}><s>S</s></button>
        <button className="fmt-btn" title="Inline Code" onClick={() => onFormat("code")}><code>&lt;&gt;</code></button>
        <button className="fmt-btn" title="Highlight (<mark>)" onClick={() => onFormat("mark")}>🖍 Mark</button>
        <button className="fmt-btn" title="Superscript" onClick={() => onFormat("sup")}>X<sup>2</sup></button>
        <button className="fmt-btn" title="Subscript" onClick={() => onFormat("sub")}>X<sub>2</sub></button>
      </div>

      <div className="fmt-divider" />

      <div className="fmt-group">
        <button className="fmt-btn" onClick={() => onFormat("h1")}>H1</button>
        <button className="fmt-btn" onClick={() => onFormat("h2")}>H2</button>
        <button className="fmt-btn" onClick={() => onFormat("h3")}>H3</button>
        <button className="fmt-btn" onClick={() => onFormat("h4")}>H4</button>
      </div>

      <div className="fmt-divider" />

      <div className="fmt-group">
        <button className="fmt-btn" onClick={() => onFormat("list")}>• List</button>
        <button className="fmt-btn" onClick={() => onFormat("numlist")}>1. List</button>
        <button className="fmt-btn" onClick={() => onFormat("tasklist")}>☑ Task</button>
        <button className="fmt-btn" onClick={() => onFormat("quote")}>❝ Quote</button>
        <button className="fmt-btn" onClick={() => onFormat("codeblock")}>{"{ }"} Block</button>
        <button className="fmt-btn" onClick={() => onFormat("hr")}>― Line</button>
        <button className="fmt-btn" title="Insert Page Break (<!-- pagebreak -->)" onClick={() => onFormat("pagebreak")}>⏎ Page Break</button>
      </div>

      <div className="fmt-divider" />

      <div className="fmt-group">
        <button className="fmt-btn" onClick={() => onFormat("link")}>🔗 Link</button>
        <button className="fmt-btn" onClick={() => onFormat("table")}>⊞ Table</button>
        <button className="fmt-btn" onClick={() => onFormat("addrow")}>＋ Row</button>
      </div>

      <div className="fmt-divider" />

      <div className="fmt-group">
        <button className="fmt-btn" title="Insert Image File" onClick={onInsertImage}>🖼 Image</button>
        <button className="fmt-btn" title="Create Excalidraw Diagram" onClick={onOpenExcalidraw}>🎨 Diagram</button>
        <button
          className={`fmt-btn ${showLineNumbers ? "active" : ""}`}
          title="Toggle Code Block Line Numbers"
          onClick={onToggleLineNumbers}
        >
          # Code Lines
        </button>
      </div>

      <div className="fmt-divider" />

      <div className="fmt-group">
        <button className="fmt-btn" title="Join Broken Lines" onClick={() => onFormat("joinlines")}>⤶ Join</button>
        <button className="fmt-btn" title="Cycle Case" onClick={() => onFormat("case")}>aA Case</button>
        <button className="fmt-btn" title="Clear Formatting" onClick={() => onFormat("clear")}>🧹 Clear</button>
      </div>
    </div>
  );
};
