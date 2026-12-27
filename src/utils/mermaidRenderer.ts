import mermaid from "mermaid";

let mermaidCounter = 0;
let initializedTheme: "dark" | "light" | null = null;

const ALLOWED_MERMAID_HTML_TAGS = new Set([
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "code",
  "sub",
  "sup",
  "small",
  "span",
]);

function escapeMermaidLabelText(inner: string, aggressive: boolean): string {
  let out = inner;

  if (aggressive) {
    out = out.replace(/;/g, "#59;");
  }

  out = out
    .replace(/\\"/g, "#quot;")
    .replace(/\\'/g, "'")
    .replace(/"/g, "#quot;")
    .replace(/\\n/g, "<br/>");

  // Escape non-formatting pseudo-HTML tags like <key_i> or <T> so Mermaid renders them as literal text
  out = out.replace(/(?<!<)<(\/?[a-zA-Z_][a-zA-Z0-9_.\s-]{0,30})(\s*\/?)>(?!>)/g, (full, tagBody: string) => {
    const tagName = tagBody.replace(/^\//, "").trim().toLowerCase();
    if (ALLOWED_MERMAID_HTML_TAGS.has(tagName)) {
      return full;
    }
    return `&lt;${tagBody}&gt;`;
  });

  if (aggressive) {
    out = out
      .replace(/\[/g, "#91;")
      .replace(/\]/g, "#93;")
      .replace(/\(/g, "#40;")
      .replace(/\)/g, "#41;")
      .replace(/\{/g, "#123;")
      .replace(/\}/g, "#125;")
      .replace(/\|/g, "#124;");
  }
  return out;
}

/**
 * Automatically repairs common symbol/escaping issues in Mermaid diagrams
 * (e.g. \" quotes, inner double quotes, unescaped <placeholders>, or unquoted special chars).
 */
export function sanitizeMermaidCode(raw: string, aggressive = false): string {
  if (!raw) return raw;
  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

  const isFlowchart = /^\s*(?:flowchart|graph)\b/im.test(normalized);
  const lines = normalized.split("\n");

  const fixedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("%%")) return line;
    if (/^(?:style|classDef|linkStyle|click|direction)\b/i.test(trimmed)) return line;

    let next = line;

    // 1. Sanitize content inside already-quoted node shapes: id["..."], id("..."), id{"..."}, id(["..."]), etc.
    next = next.replace(
      /(\[\[|\(\[|\[\(|\(\(|\{\{|\[|\(|\{|&gt;|>)"((?:(?!"(?:\]\]|\)\]|\]\)|\)\)|\}\}|\]|\)|\})).)*)"(\]\]|\)\]|\]\)|\)\)|\}\}|\]|\)|\})/g,
      (_full, open: string, inner: string, close: string) => {
        return `${open}"${escapeMermaidLabelText(inner, aggressive)}"${close}`;
      }
    );

    if (isFlowchart) {
      // 2. Wrap unquoted node labels containing tricky symbols in quotes
      next = next.replace(
        /(\b[A-Za-z0-9_.-]+)(\[|\{\{|\{)([^"\n\[\]\{\}]+?)(\]|\}\}|\})/g,
        (full, id: string, open: string, inner: string, close: string) => {
          // Skip link styling or class shorthand
          if (/^[:.]/.test(inner.trim())) return full;
          if (!/[():;<>"'&/*+=,#\\]/.test(inner)) return full;
          return `${id}${open}"${escapeMermaidLabelText(inner.trim(), aggressive)}"${close}`;
        }
      );

      // 3. Sanitize edge labels: |...|
      next = next.replace(/\|([^|\n]+)\|/g, (full, inner: string) => {
        const t = inner.trim();
        if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) {
          return `|"${escapeMermaidLabelText(t.slice(1, -1), aggressive)}"|`;
        }
        if (/[():;<>"'&/*+=,#\\]/.test(t)) {
          return `|"${escapeMermaidLabelText(t, aggressive)}"|`;
        }
        return full;
      });
    }

    // 4. Clean up any remaining invalid \" outside matched shapes
    next = next.replace(/\\"/g, "#quot;");

    return next;
  });

  return fixedLines.join("\n");
}

function cleanupOrphanedMermaidSvg(id: string): void {
  const orphan = document.getElementById(id) || document.getElementById(`d${id}`);
  if (orphan && !orphan.closest(".mermaid-block")) {
    orphan.remove();
  }
}

export async function renderMermaidBlocks(
  container: HTMLElement | null,
  themeMode: "dark" | "light" = "dark"
): Promise<void> {
  if (!container) return;
  const blocks = Array.from(container.querySelectorAll(".mermaid-block[data-mermaid]")) as HTMLElement[];
  if (blocks.length === 0) return;

  if (initializedTheme !== themeMode) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "loose",
      theme: themeMode === "dark" ? "dark" : "default",
    });
    initializedTheme = themeMode;
  }

  for (const block of blocks) {
    const code = block.getAttribute("data-mermaid") || "";
    const target = block.querySelector(".mermaid-render") as HTMLElement | null;
    if (!code.trim() || !target) continue;
    if (block.getAttribute("data-rendered") === "true") continue;

    const baseId = `mbv_mermaid_${Date.now()}_${mermaidCounter++}`;
    try {
      const { svg } = await mermaid.render(baseId, code);
      target.innerHTML = svg;
      block.setAttribute("data-rendered", "true");
    } catch (firstErr: any) {
      cleanupOrphanedMermaidSvg(baseId);
      const gentleFixed = sanitizeMermaidCode(code, false);
      const retryId1 = `${baseId}_s1`;
      try {
        const { svg } = await mermaid.render(retryId1, gentleFixed);
        target.innerHTML = svg;
        block.setAttribute("data-rendered", "true");
      } catch {
        cleanupOrphanedMermaidSvg(retryId1);
        const aggressiveFixed = sanitizeMermaidCode(code, true);
        const retryId2 = `${baseId}_s2`;
        try {
          const { svg } = await mermaid.render(retryId2, aggressiveFixed);
          target.innerHTML = svg;
          block.setAttribute("data-rendered", "true");
        } catch (finalErr: any) {
          cleanupOrphanedMermaidSvg(retryId2);
          target.innerHTML = `<pre style="color:#f87171;font-size:12px;text-align:left;white-space:pre-wrap;">Mermaid error: ${
            finalErr?.message || firstErr?.message || "Invalid diagram syntax"
          }</pre>`;
        }
      }
    }
  }
}
