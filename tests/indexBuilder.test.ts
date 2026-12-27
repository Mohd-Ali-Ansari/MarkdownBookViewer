import { describe, expect, it } from "vitest";
import { buildBookIndex, extractHeadingsFromMarkdown } from "../src/utils/indexBuilder";

describe("indexBuilder", () => {
  it("ignores headings inside fenced code blocks", () => {
    const md = [
      "# Real Title",
      "```python",
      "# Python comment should be ignored",
      "## Also ignored",
      "```",
      "## Real Section",
    ].join("\n");

    const headings = extractHeadingsFromMarkdown(md);
    expect(headings.map((h) => h.text)).toEqual(["Real Title", "Real Section"]);
  });

  it("filters by minLevel and maxLevel and generates decimal numbering", () => {
    const chapters = [
      { relPath: "01_intro.md", title: "Introduction", content: "# Overview\n## Goals\n### Deep Detail" },
      { relPath: "02_arch.md", title: "Architecture", content: "# Design\n## Storage" },
    ];

    const toc = buildBookIndex(chapters, {
      enabled: true,
      title: "TOC",
      minLevel: 1,
      maxLevel: 2,
      includeChapters: true,
      numberingStyle: "decimal",
    });

    expect(toc.map((e) => `${e.label} ${e.text} (p.${e.pageNumber})`)).toEqual([
      "1. Introduction (p.3)",
      "1.1. Overview (p.3)",
      "1.1.1. Goals (p.3)",
      "2. Architecture (p.4)",
      "2.1. Design (p.4)",
      "2.1.1. Storage (p.4)",
    ]);
    expect(toc.some((e) => e.text === "Deep Detail")).toBe(false);
  });
});
