import { ChapterData, IndexConfig, IndexEntry } from "../types/book";

function toRoman(num: number): string {
  const val = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
  const syb = ["M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"];
  let res = "";
  let n = num;
  for (let i = 0; i < val.length && n > 0; i++) {
    while (n >= val[i]) {
      res += syb[i];
      n -= val[i];
    }
  }
  return res || "I";
}

function slugify(text: string): string {
  const s = text.toLowerCase().replace(/[^\w\s-]/g, "").trim();
  return s.replace(/[-\s]+/g, "-") || "section";
}

export interface ExtractedHeading {
  level: number;
  text: string;
  line: number;
  anchor: string;
}

export function extractHeadingsFromMarkdown(content: string): ExtractedHeading[] {
  const headings: ExtractedHeading[] = [];
  const lines = content.split(/\r?\n/);
  let inFence = false;
  let fenceChar = "";
  const slugCounts: Record<string, number> = {};

  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].trim();
    if (stripped.startsWith("```") || stripped.startsWith("~~~")) {
      const ch = stripped.slice(0, 3);
      if (!inFence) {
        inFence = true;
        fenceChar = ch;
      } else if (ch === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      continue;
    }
    if (inFence) continue;

    const m = stripped.match(/^(#{1,6})\s+(.+?)(?:\s+#+)?$/);
    if (m) {
      const level = m[1].length;
      const text = m[2].trim();
      const base = slugify(text);
      const count = (slugCounts[base] || 0) + 1;
      slugCounts[base] = count;
      headings.push({
        level,
        text,
        line: i + 1,
        anchor: count === 1 ? base : `${base}-${count}`,
      });
    }
  }
  return headings;
}

export function buildBookIndex(
  chapters: Array<Pick<ChapterData, "relPath" | "title" | "content">>,
  indexConfig: IndexConfig
): IndexEntry[] {
  if (!indexConfig.enabled) return [];

  const minLevel = Math.max(1, Math.min(6, indexConfig.minLevel));
  const maxLevel = Math.max(minLevel, Math.min(6, indexConfig.maxLevel));
  const includeChapters = Boolean(indexConfig.includeChapters);
  const style = indexConfig.numberingStyle;

  const entries: IndexEntry[] = [];
  const counters = [0, 0, 0, 0, 0, 0, 0];

  const nextLabel = (depth: number): string => {
    const d = Math.max(0, Math.min(6, depth));
    counters[d] += 1;
    for (let k = d + 1; k < counters.length; k++) counters[k] = 0;

    if (style === "none") return "";
    if (style === "bullet") return "•";
    if (style === "roman") return d === 0 ? `${toRoman(counters[0])}.` : `${counters[d]}.`;
    const active = counters.slice(0, d + 1).filter((n) => n > 0);
    return active.length > 0 ? `${active.join(".")}.` : "";
  };

  // Page 1 = Cover, Page 2 = TOC (when enabled), Chapters start on Page 3
  const chapterStartPage = 3;

  chapters.forEach((ch, chIdx) => {
    const chTitle = ch.title || ch.relPath;
    const pageNumber = chapterStartPage + chIdx;
    if (includeChapters) {
      entries.push({
        kind: "chapter",
        level: 0,
        depth: 0,
        label: nextLabel(0),
        text: chTitle,
        chapterRelPath: ch.relPath,
        anchor: `chapter-${chIdx}`,
        pageNumber,
      });
    }

    const headings = extractHeadingsFromMarkdown(ch.content);
    for (const h of headings) {
      if (h.level < minLevel || h.level > maxLevel) continue;
      const relDepth = h.level - minLevel + (includeChapters ? 1 : 0);
      entries.push({
        kind: "heading",
        level: h.level,
        depth: relDepth,
        label: nextLabel(relDepth),
        text: h.text,
        chapterRelPath: ch.relPath,
        anchor: `ch${chIdx}-${h.anchor}`,
        line: h.line,
        pageNumber,
      });
    }
  });

  return entries;
}
