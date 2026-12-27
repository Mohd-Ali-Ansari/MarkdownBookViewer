import { describe, expect, it } from "vitest";
import { parseMarkdown } from "../src/utils/markdownParser";

describe("markdownParser KaTeX formulas", () => {
  it("renders multi-line block math with blank lines inside $$...$$", () => {
    const md = `$$

\\min_{\\lambda \\in \\Lambda} f(\\lambda)

$$`;
    const html = parseMarkdown(md);
    expect(html).toContain('class="math-block"');
    expect(html).toContain("katex");
    expect(html).not.toContain("<p>$$</p>");
  });

  it("renders inline math $x^2$ without breaking currency $100", () => {
    const md = "Cost is $100 and formula is $x^2 + y^2$.";
    const html = parseMarkdown(md);
    expect(html).toContain('class="math-inline"');
    expect(html).toContain("$100");
  });

  it("renders multiple inline math expressions on one line without placeholder leakage", () => {
    const md = "Given $a_1$, $b_2$, and $c_3$, we minimize $\\lambda \\in \\Lambda$.";
    const html = parseMarkdown(md);
    expect(html).not.toContain("INLINEMATH");
    expect(html).not.toContain("\uE000");
    expect((html.match(/class="math-inline"/g) || []).length).toBe(4);
  });

  it("renders linked images [![image](images/foo.gif)](https://...) properly", () => {
    const md = "[![image](images/ec59ab99c1f0fa.gif)](https://github.com/fmfn/BayesianOptimization)";
    const html = parseMarkdown(md, { bookId: "bk_123", chapterRelPath: "sub/doc.md" });
    expect(html).toContain('<a href="https://github.com/fmfn/BayesianOptimization"');
    expect(html).toContain('<img src="mbv-asset://bk_123/sub/images/ec59ab99c1f0fa.gif"');
  });

  it("preserves underscores in Diagram and pasted image filenames without italic mangling", () => {
    const md = [
      "![Diagram](assets/diag_1797006810671.svg)",
      "![image](assets/paste_1797006867930.png)",
    ].join("\n");
    const html = parseMarkdown(md, { bookId: "bk_abc123" });
    expect(html).not.toContain("<em>");
    expect(html).toContain('src="mbv-asset://bk_abc123/assets/diag_1797006810671.svg"');
    expect(html).toContain('src="mbv-asset://bk_abc123/assets/paste_1797006867930.png"');
  });

  it("renders ```mermaid fenced blocks as .mermaid-block containers", () => {
    const md = "```mermaid\nflowchart TD\n  A --> B\n```";
    const html = parseMarkdown(md);
    expect(html).toContain('class="mermaid-block"');
    expect(html).toContain('data-mermaid="flowchart TD\n  A --&gt; B"');
  });

  it("parses <!-- pagebreak --> into .page-break-marker", () => {
    const md = "Before\n\n<!-- pagebreak -->\n\nAfter";
    const html = parseMarkdown(md);
    expect(html).toContain('class="page-break-marker"');
    expect(html).toContain('data-pagebreak="true"');
  });

  it("preserves exact data-line numbers after multi-line code, mermaid, and block math", () => {
    const md = [
      "# Title",          // line 1
      "```python",        // line 2
      "a = 1",            // line 3
      "b = 2",            // line 4
      "```",              // line 5
      "$$",               // line 6
      "x = 1",            // line 7
      "$$",               // line 8
      "```mermaid",       // line 9
      "flowchart TD",     // line 10
      "  A --> B",        // line 11
      "```",              // line 12
      "Final paragraph",  // line 13
    ].join("\n");
    const html = parseMarkdown(md);
    expect(html).toContain('data-line="1"');
    expect(html).toContain('class="code-block-wrapper" data-line="2" data-end-line="5"');
    expect(html).toContain('class="code-line" data-line="3"');
    expect(html).toContain('class="math-block" data-line="6" data-end-line="8"');
    expect(html).toContain('class="mermaid-block" data-line="9" data-end-line="12"');
    expect(html).toContain('<p data-line="13">Final paragraph</p>');
  });
});
