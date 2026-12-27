/**
 * Converts editable HTML inside the rich preview container back to clean Markdown.
 * Ported from OCR_Run/static/app.js and extended to preserve relative assets/ links
 * and strip rendered code-block headers/line-number gutters.
 */
export function domToMarkdown(rootNode: HTMLElement): string {
  function extractCodeText(wrapperOrPre: Element): string {
    const codeLines = wrapperOrPre.querySelectorAll(".code-lc");
    if (codeLines.length > 0) {
      return Array.from(codeLines)
        .map((el) => el.textContent ?? "")
        .join("\n")
        .trimEnd();
    }
    const codeEl = wrapperOrPre.querySelector("code");
    return (codeEl?.textContent ?? wrapperOrPre.textContent ?? "").trimEnd();
  }

  function parseTableToMarkdown(table: Element): string {
    const rows: string[][] = [];
    const trs = table.querySelectorAll("tr");
    if (trs.length === 0) return "";
    let colCount = 0;
    trs.forEach((tr) => {
      const cells: string[] = [];
      tr.querySelectorAll("th, td").forEach((c) => {
        cells.push((c.textContent ?? "").trim().replace(/\|/g, "\\|"));
      });
      if (cells.length > colCount) colCount = cells.length;
      rows.push(cells);
    });
    if (rows.length === 0) return "";
    rows.forEach((r) => {
      while (r.length < colCount) r.push("");
    });
    let md = `\n\n| ${rows[0].join(" | ")} |\n`;
    md += `| ${Array(colCount).fill("---").join(" | ")} |\n`;
    for (let i = 1; i < rows.length; i++) {
      md += `| ${rows[i].join(" | ")} |\n`;
    }
    return md + "\n";
  }

  function processNode(node: Node): string {
    if (!node) return "";
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (el.classList.contains("math-block")) {
      const latex = el.getAttribute("data-latex") || "";
      return `\n\n$$\n${latex}\n$$\n\n`;
    }
    if (el.classList.contains("math-inline")) {
      const latex = el.getAttribute("data-latex") || "";
      return `$${latex}$`;
    }
    if (el.classList.contains("page-break-marker") || el.getAttribute("data-pagebreak") === "true") {
      return "\n\n<!-- pagebreak -->\n\n";
    }
    if (el.classList.contains("mermaid-block")) {
      const src = el.getAttribute("data-mermaid") || "";
      return `\n\n\`\`\`mermaid\n${src}\n\`\`\`\n\n`;
    }
    if (el.classList.contains("code-block-wrapper")) {
      const lang = el.dataset.lang || "";
      const code = extractCodeText(el);
      return `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
    }
    if (el.classList.contains("diagram-figure") || el.classList.contains("image-figure")) {
      const img = el.querySelector("img");
      if (img) return processNode(img);
      return "";
    }
    if (
      el.classList.contains("code-block-header") ||
      el.classList.contains("figure-actions") ||
      el.classList.contains("diagram-edit-btn") ||
      el.classList.contains("figure-delete-btn") ||
      el.classList.contains("code-ln")
    ) {
      return "";
    }

    let inner = "";
    for (const child of Array.from(el.childNodes)) {
      inner += processNode(child);
    }

    switch (tag) {
      case "h1": return `\n\n# ${inner.trim()}\n\n`;
      case "h2": return `\n\n## ${inner.trim()}\n\n`;
      case "h3": return `\n\n### ${inner.trim()}\n\n`;
      case "h4": return `\n\n#### ${inner.trim()}\n\n`;
      case "h5": return `\n\n##### ${inner.trim()}\n\n`;
      case "h6": return `\n\n###### ${inner.trim()}\n\n`;
      case "p":
        if (el.classList.contains("preview-placeholder")) return "";
        return `\n\n${inner.trim()}\n\n`;
      case "strong":
      case "b":
        return `**${inner}**`;
      case "em":
      case "i":
        return `*${inner}*`;
      case "del":
      case "s":
        return `~~${inner}~~`;
      case "u":
        return `<u>${inner}</u>`;
      case "mark":
        return `<mark>${inner}</mark>`;
      case "sup":
        return `<sup>${inner}</sup>`;
      case "sub":
        return `<sub>${inner}</sub>`;
      case "code":
        if (el.parentElement?.tagName.toLowerCase() === "pre") return inner;
        return `\`${inner}\``;
      case "pre": {
        const codeNode = el.querySelector("code");
        let lang = "";
        if (codeNode?.className) {
          const m = codeNode.className.match(/language-([a-zA-Z0-9_-]+)/);
          if (m) lang = m[1];
        }
        return `\n\n\`\`\`${lang}\n${extractCodeText(el)}\n\`\`\`\n\n`;
      }
      case "blockquote": {
        const bqLines = inner.trim().split("\n").map((l) => `> ${l}`).join("\n");
        return `\n\n${bqLines}\n\n`;
      }
      case "ul": {
        let ulContent = "";
        for (const li of Array.from(el.children)) {
          if (li.tagName.toLowerCase() === "li") {
            const cb = li.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
            if (cb) {
              const checked = cb.checked ? "[x]" : "[ ]";
              const clone = li.cloneNode(true) as HTMLElement;
              clone.querySelector('input[type="checkbox"]')?.remove();
              ulContent += `- ${checked} ${(clone.textContent ?? "").trim()}\n`;
            } else {
              ulContent += `- ${processNode(li).trim()}\n`;
            }
          }
        }
        return `\n\n${ulContent}\n`;
      }
      case "ol": {
        let olContent = "";
        let idx = 1;
        for (const li of Array.from(el.children)) {
          if (li.tagName.toLowerCase() === "li") {
            olContent += `${idx++}. ${processNode(li).trim()}\n`;
          }
        }
        return `\n\n${olContent}\n`;
      }
      case "li":
        return inner.trim();
      case "table":
        return parseTableToMarkdown(el);
      case "hr":
        return "\n\n---\n\n";
      case "br":
        return "\n";
      case "a": {
        const href = el.getAttribute("href") || "";
        return `[${inner}](${href})`;
      }
      case "img": {
        const relSrc = el.getAttribute("data-rel-src");
        let src = relSrc || el.getAttribute("src") || "";
        const httpAssetMatch = src.match(/^https?:\/\/127\.0\.0\.1:\d+\/asset\/[^/]+\/(.+?)(?:\?.*)?$/i);
        if (httpAssetMatch) {
          src = decodeURIComponent(httpAssetMatch[1]);
        } else if (src.startsWith("mbv-asset://")) {
          const idx = src.indexOf("/", "mbv-asset://".length);
          src = idx >= 0 ? decodeURIComponent(src.slice(idx + 1).split("?")[0]) : src;
        }
        const alt = el.getAttribute("alt") || "";
        return `![${alt}](${src})`;
      }
      case "div":
        if (el.classList.contains("empty-state")) return "";
        if (el.classList.contains("table-container")) return inner;
        return `\n${inner}\n`;
      default:
        return inner;
    }
  }

  const result = processNode(rootNode);
  return result.replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
