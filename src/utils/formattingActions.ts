export type FormatAction =
  | "bold"
  | "italic"
  | "underline"
  | "strikethrough"
  | "code"
  | "mark"
  | "sup"
  | "sub"
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "list"
  | "numlist"
  | "tasklist"
  | "quote"
  | "codeblock"
  | "hr"
  | "pagebreak"
  | "link"
  | "table"
  | "addrow"
  | "joinlines"
  | "case"
  | "clear";

export interface TextareaEditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

function getLineBounds(text: string, start: number, end: number) {
  const lineStart = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
  let lineEnd = text.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = text.length;
  return { lineStart, lineEnd };
}

function wrapSnippet(text: string, start: number, end: number, prefix: string, suffix: string, fallback: string): TextareaEditResult {
  const selected = text.slice(start, end) || fallback;
  const replacement = prefix + selected + suffix;
  return {
    value: text.slice(0, start) + replacement + text.slice(end),
    selectionStart: start + prefix.length,
    selectionEnd: start + prefix.length + selected.length,
  };
}

export function applyTextareaFormat(
  text: string,
  start: number,
  end: number,
  action: FormatAction,
  linkUrl?: string
): TextareaEditResult | null {
  switch (action) {
    case "bold": return wrapSnippet(text, start, end, "**", "**", "bold text");
    case "italic": return wrapSnippet(text, start, end, "*", "*", "italic text");
    case "underline": return wrapSnippet(text, start, end, "<u>", "</u>", "underlined text");
    case "strikethrough": return wrapSnippet(text, start, end, "~~", "~~", "strikethrough text");
    case "code": return wrapSnippet(text, start, end, "`", "`", "code");
    case "mark": return wrapSnippet(text, start, end, "<mark>", "</mark>", "highlighted text");
    case "sup": return wrapSnippet(text, start, end, "<sup>", "</sup>", "super");
    case "sub": return wrapSnippet(text, start, end, "<sub>", "</sub>", "sub");
    case "hr": return wrapSnippet(text, start, end, "\n\n---\n\n", "", "");
    case "pagebreak": return wrapSnippet(text, start, end, "\n\n<!-- pagebreak -->\n\n", "", "");
    case "table":
      return wrapSnippet(
        text,
        start,
        end,
        "\n| Column 1 | Column 2 | Column 3 |\n| :--- | :--- | :--- |\n| Data 1 | Data 2 | Data 3 |\n",
        "",
        ""
      );
    case "codeblock": {
      const selected = text.slice(start, end) || "code here";
      const replacement = `\n\`\`\`text\n${selected}\n\`\`\`\n`;
      return {
        value: text.slice(0, start) + replacement + text.slice(end),
        selectionStart: start + 9,
        selectionEnd: start + 9 + selected.length,
      };
    }
    case "link": {
      if (!linkUrl) return null;
      const selected = text.slice(start, end) || "Link text";
      const replacement = `[${selected}](${linkUrl})`;
      return {
        value: text.slice(0, start) + replacement + text.slice(end),
        selectionStart: start + 1,
        selectionEnd: start + 1 + selected.length,
      };
    }
    case "h1":
    case "h2":
    case "h3":
    case "h4": {
      const level = Number(action.slice(1));
      const { lineStart, lineEnd } = getLineBounds(text, start, end);
      const prefix = "#".repeat(level) + " ";
      const modified = text
        .slice(lineStart, lineEnd)
        .split("\n")
        .map((line) => {
          const stripped = line.replace(/^#{1,6}\s*/, "");
          return line.startsWith(prefix) ? stripped : prefix + stripped;
        })
        .join("\n");
      return {
        value: text.slice(0, lineStart) + modified + text.slice(lineEnd),
        selectionStart: lineStart,
        selectionEnd: lineStart + modified.length,
      };
    }
    case "list": {
      if (!text) return { value: "- ", selectionStart: 2, selectionEnd: 2 };
      const { lineStart, lineEnd } = getLineBounds(text, start, end);
      const lines = text.slice(lineStart, lineEnd).split("\n");
      const listRe = /^(\s*)[-*+]\s+(.*)$/;
      const nonEmpty = lines.filter((l) => l.trim().length > 0);
      const allLists = nonEmpty.length > 0 && nonEmpty.every((l) => listRe.test(l));
      const mod = lines
        .map((line) => {
          if (allLists) {
            const m = line.match(listRe);
            return m ? m[1] + m[2] : line;
          }
          if (listRe.test(line)) return line;
          if (!line.trim()) return lines.length === 1 ? "- " : line;
          const indent = line.match(/^(\s*)/)?.[1] ?? "";
          return `${indent}- ${line.slice(indent.length)}`;
        })
        .join("\n");
      return { value: text.slice(0, lineStart) + mod + text.slice(lineEnd), selectionStart: lineStart, selectionEnd: lineStart + mod.length };
    }
    case "numlist": {
      if (!text) return { value: "1. ", selectionStart: 3, selectionEnd: 3 };
      const { lineStart, lineEnd } = getLineBounds(text, start, end);
      const lines = text.slice(lineStart, lineEnd).split("\n");
      const numRe = /^(\s*)\d+\.\s+(.*)$/;
      const nonEmpty = lines.filter((l) => l.trim().length > 0);
      const allNum = nonEmpty.length > 0 && nonEmpty.every((l) => numRe.test(l));
      let counter = 1;
      const mod = lines
        .map((line) => {
          if (allNum) {
            const m = line.match(numRe);
            return m ? m[1] + m[2] : line;
          }
          if (!line.trim()) return lines.length === 1 ? "1. " : line;
          const indent = line.match(/^(\s*)/)?.[1] ?? "";
          const content = line.slice(indent.length).replace(/^([*+-]|\d+\.)\s+(\[[ x]\]\s+)?/, "");
          return `${indent}${counter++}. ${content}`;
        })
        .join("\n");
      return { value: text.slice(0, lineStart) + mod + text.slice(lineEnd), selectionStart: lineStart, selectionEnd: lineStart + mod.length };
    }
    case "tasklist": {
      if (!text) return { value: "- [ ] ", selectionStart: 6, selectionEnd: 6 };
      const { lineStart, lineEnd } = getLineBounds(text, start, end);
      const lines = text.slice(lineStart, lineEnd).split("\n");
      const taskRe = /^(\s*)[-*+]\s+\[[ x]\]\s+(.*)$/;
      const nonEmpty = lines.filter((l) => l.trim().length > 0);
      const allTasks = nonEmpty.length > 0 && nonEmpty.every((l) => taskRe.test(l));
      const mod = lines
        .map((line) => {
          if (allTasks) {
            const m = line.match(taskRe);
            return m ? m[1] + m[2] : line;
          }
          if (!line.trim()) return lines.length === 1 ? "- [ ] " : line;
          const indent = line.match(/^(\s*)/)?.[1] ?? "";
          const content = line.slice(indent.length).replace(/^([*+-]|\d+\.)\s+(\[[ x]\]\s+)?/, "");
          return `${indent}- [ ] ${content}`;
        })
        .join("\n");
      return { value: text.slice(0, lineStart) + mod + text.slice(lineEnd), selectionStart: lineStart, selectionEnd: lineStart + mod.length };
    }
    case "quote": {
      const { lineStart, lineEnd } = getLineBounds(text, start, end);
      const lines = text.slice(lineStart, lineEnd).split("\n");
      const bqRe = /^>\s?(.*)$/;
      const nonEmpty = lines.filter((l) => l.trim().length > 0);
      const allQuotes = nonEmpty.length > 0 && nonEmpty.every((l) => bqRe.test(l));
      const mod = lines
        .map((line) => (allQuotes ? line.replace(bqRe, "$1") : `> ${line}`))
        .join("\n");
      return { value: text.slice(0, lineStart) + mod + text.slice(lineEnd), selectionStart: lineStart, selectionEnd: lineStart + mod.length };
    }
    case "addrow": {
      const { lineStart, lineEnd } = getLineBounds(text, start, end);
      const currLine = text.slice(lineStart, lineEnd);
      let cols = 3;
      if (currLine.includes("|")) {
        const parts = currLine.split("|").filter((_p, i, a) => i > 0 && i < a.length - 1);
        if (parts.length > 0) cols = parts.length;
      }
      const row = `| ${Array.from({ length: cols }, (_, i) => `Data ${i + 1}`).join(" | ")} |\n`;
      const pos = lineEnd === text.length ? text.length : lineEnd + 1;
      return { value: text.slice(0, pos) + row + text.slice(pos), selectionStart: pos, selectionEnd: pos + row.length - 1 };
    }
    case "joinlines": {
      let bStart = start;
      let bEnd = end;
      if (start === end) {
        const prevPara = text.lastIndexOf("\n\n", start - 1);
        bStart = prevPara === -1 ? 0 : prevPara + 2;
        const nextPara = text.indexOf("\n\n", end);
        bEnd = nextPara === -1 ? text.length : nextPara;
      }
      const joined = text
        .slice(bStart, bEnd)
        .split(/\n{2,}/)
        .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean).join(" "))
        .join("\n\n");
      return { value: text.slice(0, bStart) + joined + text.slice(bEnd), selectionStart: bStart, selectionEnd: bStart + joined.length };
    }
    case "case": {
      let s = start;
      let e = end;
      if (s === e) {
        while (s > 0 && /\w/.test(text.charAt(s - 1))) s--;
        while (e < text.length && /\w/.test(text.charAt(e))) e++;
        if (s === e) return null;
      }
      const sel = text.slice(s, e);
      const next =
        sel === sel.toUpperCase()
          ? sel.toLowerCase()
          : sel === sel.toLowerCase()
          ? sel.replace(/\b\w+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          : sel.toUpperCase();
      return { value: text.slice(0, s) + next + text.slice(e), selectionStart: s, selectionEnd: s + next.length };
    }
    case "clear": {
      if (start === end) return null;
      const cleaned = text
        .slice(start, end)
        .replace(/(\*\*|__)(.*?)\1/g, "$2")
        .replace(/(\*|_)(.*?)\1/g, "$2")
        .replace(/~~(.*?)~~/g, "$1")
        .replace(/==(.*?)==/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/<mark>(.*?)<\/mark>/gi, "$1")
        .replace(/<u>(.*?)<\/u>/gi, "$1")
        .replace(/<sup>(.*?)<\/sup>/gi, "$1")
        .replace(/<sub>(.*?)<\/sub>/gi, "$1")
        .replace(/^#{1,6}\s+/gm, "")
        .replace(/^>\s+/gm, "")
        .replace(/^(\s*)[-*+]\s+(\[[ x]\]\s+)?/gm, "$1")
        .replace(/^(\s*)\d+\.\s+/gm, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
      return { value: text.slice(0, start) + cleaned + text.slice(end), selectionStart: start, selectionEnd: start + cleaned.length };
    }
  }
}

export function applyTextareaTab(text: string, start: number, end: number, isShift: boolean): TextareaEditResult {
  const tab = "    ";
  const isMulti = text.slice(start, end).includes("\n");
  if (isMulti) {
    const { lineStart, lineEnd } = getLineBounds(text, start, end);
    const mod = text
      .slice(lineStart, lineEnd)
      .split("\n")
      .map((line) => {
        if (!isShift) return tab + line;
        if (line.startsWith(tab)) return line.slice(tab.length);
        if (line.startsWith("\t")) return line.slice(1);
        return line.replace(/^ {1,3}/, "");
      })
      .join("\n");
    return { value: text.slice(0, lineStart) + mod + text.slice(lineEnd), selectionStart: lineStart, selectionEnd: lineStart + mod.length };
  }
  if (isShift) {
    const lineStart = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
    if (text.slice(lineStart, lineStart + tab.length) === tab) {
      return {
        value: text.slice(0, lineStart) + text.slice(lineStart + tab.length),
        selectionStart: Math.max(lineStart, start - tab.length),
        selectionEnd: Math.max(lineStart, end - tab.length),
      };
    }
    return { value: text, selectionStart: start, selectionEnd: end };
  }
  return {
    value: text.slice(0, start) + tab + text.slice(end),
    selectionStart: start + tab.length,
    selectionEnd: start + tab.length,
  };
}
