import { describe, expect, it } from "vitest";
import { sanitizeMermaidCode } from "../src/utils/mermaidRenderer";

describe("sanitizeMermaidCode", () => {
  it("escapes escaped quotes and placeholder angle brackets while preserving <br/>", () => {
    const src = [
      "flowchart TD",
      '  A["Step 1<br/>Emit \'\\"<key_i>\\"\': char-by-char"]',
    ].join("\n");
    const fixed = sanitizeMermaidCode(src, false);
    expect(fixed).toContain("<br/>");
    expect(fixed).toContain("#quot;");
    expect(fixed).toContain("&lt;key_i&gt;");
    expect(fixed).not.toContain('\\"');
  });

  it("wraps unquoted flowchart node labels with special symbols", () => {
    const src = [
      "flowchart LR",
      "  A[Compute f(x): a/b] -->|check (1)| B{x > 0?}",
    ].join("\n");
    const fixed = sanitizeMermaidCode(src, false);
    expect(fixed).toContain('A["Compute f(x): a/b"]');
    expect(fixed).toContain('|"check (1)"|');
    expect(fixed).toContain('B{"x &gt; 0?"}'.replace("&gt;", ">"));
  });

  it("escapes inner brackets/parentheses in aggressive mode", () => {
    const src = [
      "flowchart TD",
      '  A["Array arr[0] = (a + b)"]',
    ].join("\n");
    const fixed = sanitizeMermaidCode(src, true);
    expect(fixed).toContain("A[\"Array arr#91;0#93; = #40;a + b#41;\"]");
  });
});
