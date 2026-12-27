import { HeaderFooterConfig } from "../types/book";

export interface HeaderFooterContext {
  book_title: string;
  author: string;
  chapter_title: string;
  file_name: string;
  page: number;
  total_pages: number;
  date: string;
  year: string;
  chapter_index: number;
  total_chapters: number;
}

export interface EvaluatedHeaderFooter {
  hide: boolean;
  hideHeader: boolean;
  hideFooter: boolean;
  headerLeft: string;
  headerCenter: string;
  headerRight: string;
  footerLeft: string;
  footerCenter: string;
  footerRight: string;
  error?: string;
}

function evalTemplateString(template: string, ctx: HeaderFooterContext): string {
  if (!template) return "";
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_m, exprRaw) => {
    const expr = exprRaw.trim();
    if (expr in ctx) {
      return String((ctx as any)[expr]);
    }
    try {
      const fn = new Function(
        "ctx",
        "book_title",
        "author",
        "chapter_title",
        "file_name",
        "page",
        "total_pages",
        "date",
        "year",
        "chapter_index",
        "total_chapters",
        `return (${expr});`
      );
      const val = fn(
        ctx,
        ctx.book_title,
        ctx.author,
        ctx.chapter_title,
        ctx.file_name,
        ctx.page,
        ctx.total_pages,
        ctx.date,
        ctx.year,
        ctx.chapter_index,
        ctx.total_chapters
      );
      return val === undefined || val === null ? "" : String(val);
    } catch {
      return "";
    }
  });
}

export function evaluateHeaderFooter(
  cfg: HeaderFooterConfig,
  ctx: HeaderFooterContext
): EvaluatedHeaderFooter {
  const headerOn = cfg.enabled && (cfg.headerEnabled ?? true);
  const footerOn = cfg.enabled && (cfg.footerEnabled ?? true);
  const hideFirst = cfg.hideOnFirstPage && ctx.page === 1;

  if ((!headerOn && !footerOn) || hideFirst) {
    return {
      hide: true,
      hideHeader: true,
      hideFooter: true,
      headerLeft: "",
      headerCenter: "",
      headerRight: "",
      footerLeft: "",
      footerCenter: "",
      footerRight: "",
    };
  }

  let result: EvaluatedHeaderFooter = {
    hide: false,
    hideHeader: !headerOn,
    hideFooter: !footerOn,
    headerLeft: headerOn ? evalTemplateString(cfg.header.left, ctx) : "",
    headerCenter: headerOn ? evalTemplateString(cfg.header.center, ctx) : "",
    headerRight: headerOn ? evalTemplateString(cfg.header.right, ctx) : "",
    footerLeft: footerOn ? evalTemplateString(cfg.footer.left, ctx) : "",
    footerCenter: footerOn ? evalTemplateString(cfg.footer.center, ctx) : "",
    footerRight: footerOn ? evalTemplateString(cfg.footer.right, ctx) : "",
  };

  if (cfg.differentOddEven && ctx.page % 2 === 0) {
    [result.headerLeft, result.headerRight] = [result.headerRight, result.headerLeft];
    [result.footerLeft, result.footerRight] = [result.footerRight, result.footerLeft];
  }

  if (cfg.customScript && cfg.customScript.trim()) {
    try {
      const hookFn = new Function("ctx", "current", `${cfg.customScript}\nreturn current;`);
      const out = hookFn(ctx, { ...result });
      if (out && typeof out === "object") {
        result = { ...result, ...out };
      }
    } catch (err: any) {
      result.error = err?.message || "Custom script error";
    }
  }

  return result;
}
