import { describe, expect, it } from "vitest";
import { evaluateHeaderFooter } from "../src/utils/headerFooterEval";
import { HeaderFooterConfig } from "../src/types/book";

const baseConfig: HeaderFooterConfig = {
  enabled: true,
  hideOnFirstPage: true,
  differentOddEven: true,
  showDivider: true,
  header: {
    left: "{{book_title}}",
    center: "",
    right: "{{chapter_title}}",
  },
  footer: {
    left: "{{ page % 2 === 0 ? 'Even' : 'Odd' }}",
    center: "",
    right: "Page {{page}} of {{total_pages}}",
  },
  customScript: "",
};

const baseCtx = {
  book_title: "My Book",
  author: "Alice",
  chapter_title: "Ch 1",
  file_name: "01.md",
  page: 1,
  total_pages: 5,
  date: "2026-12-11",
  year: "2026",
  chapter_index: 1,
  total_chapters: 3,
};

describe("headerFooterEval", () => {
  it("hides header/footer on page 1 when hideOnFirstPage is true", () => {
    const res = evaluateHeaderFooter(baseConfig, { ...baseCtx, page: 1 });
    expect(res.hide).toBe(true);
  });

  it("evaluates inline expressions and mirrors odd/even pages", () => {
    const page2 = evaluateHeaderFooter(baseConfig, { ...baseCtx, page: 2 });
    expect(page2.hide).toBe(false);
    // Mirrored on even page: left & right swap
    expect(page2.headerLeft).toBe("Ch 1");
    expect(page2.headerRight).toBe("My Book");
    expect(page2.footerLeft).toBe("Page 2 of 5");
    expect(page2.footerRight).toBe("Even");
  });

  it("executes customScript hook safely", () => {
    const cfg = {
      ...baseConfig,
      customScript: `if (ctx.page === 3) current.headerCenter = "CUSTOM";`,
    };
    const page3 = evaluateHeaderFooter(cfg, { ...baseCtx, page: 3 });
    expect(page3.headerCenter).toBe("CUSTOM");
  });

  it("toggles header and footer independently", () => {
    const headerOnly = evaluateHeaderFooter(
      { ...baseConfig, headerEnabled: true, footerEnabled: false },
      { ...baseCtx, page: 2 }
    );
    expect(headerOnly.hideHeader).toBe(false);
    expect(headerOnly.hideFooter).toBe(true);
    expect(headerOnly.footerLeft).toBe("");
    expect(headerOnly.headerRight).toBe("My Book");
  });
});
