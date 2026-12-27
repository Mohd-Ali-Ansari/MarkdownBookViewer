import React, { useEffect, useMemo } from "react";
import { BookConfig, ChapterData, IndexEntry } from "../../types/book";
import { renderMermaidBlocks } from "../../utils/mermaidRenderer";
import { paginateBook } from "../../utils/paginator";

interface BookReaderProps {
  bookId: string;
  config: BookConfig;
  chapters: ChapterData[];
  indexEntries: IndexEntry[];
  containerRef: React.RefObject<HTMLDivElement>;
}

export const BookReader: React.FC<BookReaderProps> = ({
  bookId,
  config,
  chapters,
  indexEntries,
  containerRef,
}) => {
  const paginated = useMemo(
    () => paginateBook(bookId, config, chapters, indexEntries, true),
    [bookId, config, chapters, indexEntries]
  );

  const { pages, widthMm, heightMm, pageConfig: pg } = paginated;

  useEffect(() => {
    void renderMermaidBlocks(containerRef.current, "light");
  }, [pages, containerRef]);

  const pageStyle: React.CSSProperties = {
    width: `${widthMm}mm`,
    maxWidth: "100%",
    height: `${heightMm}mm`,
    minHeight: `${heightMm}mm`,
    padding: `${pg.marginTop}mm ${pg.marginRight}mm ${pg.marginBottom}mm ${pg.marginLeft}mm`,
    background: "#ffffff",
    color: "#1f2328",
    fontSize: `${pg.fontSize || 13}px`,
    lineHeight: pg.lineHeight || 1.55,
    overflow: "hidden",
  };

  return (
    <div className="book-reader-viewport" ref={containerRef}>
      <div
        style={{
          fontSize: 12,
          color: "var(--text-muted)",
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: 14,
          padding: "4px 12px",
        }}
      >
        {pg.pageSize} {pg.orientation} • Margins: {pg.marginTop}/{pg.marginRight}/{pg.marginBottom}/{pg.marginLeft}mm • Total: {pages.length} page(s)
      </div>

      {pages.map((p) => (
        <div className="book-page" style={pageStyle} key={p.pageNumber}>
          {p.headerHtml && <div dangerouslySetInnerHTML={{ __html: p.headerHtml }} />}
          <div
            className="md-preview-container"
            style={{
              padding: 0,
              overflow: "hidden",
              flex: "1 1 auto",
              minHeight: 0,
              background: "transparent",
              color: "#1f2328",
              fontSize: "inherit",
              lineHeight: "inherit",
            }}
            onClick={(e) => {
              const a = (e.target as HTMLElement).closest("a");
              const href = a?.getAttribute("href");
              if (href && href.startsWith("#")) {
                e.preventDefault();
                const target = containerRef.current?.querySelector(`#${CSS.escape(href.slice(1))}`);
                target?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
            dangerouslySetInnerHTML={{ __html: p.bodyHtml }}
          />
          {p.footerHtml && <div dangerouslySetInnerHTML={{ __html: p.footerHtml }} />}
        </div>
      ))}
    </div>
  );
};
