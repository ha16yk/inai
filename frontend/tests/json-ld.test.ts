import { describe, it, expect } from "vitest";
import { serializeJsonLd } from "@/lib/seo/json-ld";

/**
 * The solutions catalogue is admin-editable and rendered into an inline
 * <script> under a CSP that still allows 'unsafe-inline'. Plain
 * JSON.stringify does not escape `<`, so a crafted title would close the tag
 * and execute. These tests fail against plain JSON.stringify.
 */

const LINE_SEP = "\u2028";
const PARA_SEP = "\u2029";

describe("serializeJsonLd", () => {
  it("cannot close its own script tag", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<script>");
    expect(out).toContain("\\u003c");
  });

  it("escapes every angle bracket, not just the closing tag", () => {
    const out = serializeJsonLd({ name: "<img src=x onerror=alert(1)>" });
    expect(out).not.toMatch(/[<>]/);
  });

  it("escapes the JS line terminators that are legal inside JSON", () => {
    const out = serializeJsonLd({ name: `a${LINE_SEP}b${PARA_SEP}c` });
    expect(out.includes(LINE_SEP)).toBe(false);
    expect(out.includes(PARA_SEP)).toBe(false);
    expect(out).toContain("\\u2028");
    expect(out).toContain("\\u2029");
  });

  it("still round-trips to the original data", () => {
    const data = { name: "Sales & <Pipeline>", n: 3, list: ["a", "b"] };
    expect(JSON.parse(serializeJsonLd(data))).toEqual(data);
  });
});
