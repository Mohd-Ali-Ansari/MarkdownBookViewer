import { describe, expect, it } from "vitest";
import { getEffectivePageDimsMm } from "../src/utils/paginator";

describe("paginator", () => {
  it("computes physical paper dimensions in mm for portrait and landscape", () => {
    expect(
      getEffectivePageDimsMm({
        pageSize: "A4",
        orientation: "portrait",
        marginTop: 20,
        marginBottom: 20,
        marginLeft: 18,
        marginRight: 18,
      })
    ).toEqual({ widthMm: 210, heightMm: 297 });

    expect(
      getEffectivePageDimsMm({
        pageSize: "Letter",
        orientation: "landscape",
        marginTop: 20,
        marginBottom: 20,
        marginLeft: 18,
        marginRight: 18,
      })
    ).toEqual({ widthMm: 279.4, heightMm: 215.9 });
  });
});
