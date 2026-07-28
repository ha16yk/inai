import { describe, it, expect } from "vitest";
import { en } from "@/lib/i18n/translations/en";
import { ru } from "@/lib/i18n/translations/ru";
import { hy } from "@/lib/i18n/translations/hy";

/**
 * The dictionaries are three parallel object trees with no shared type, so
 * drift between them is invisible to tsc. A missing key does not throw at
 * runtime either — `getNestedValue` returns the dotted key path, so the user
 * sees the literal string "auth.signUp.checkInbox" on the page.
 */

type Dict = Record<string, unknown>;

function flatten(obj: Dict, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === "object" && !Array.isArray(v)
      ? flatten(v as Dict, path)
      : [path];
  });
}

function values(obj: Dict, prefix = ""): [string, unknown][] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === "object" && !Array.isArray(v)
      ? values(v as Dict, path)
      : ([[path, v]] as [string, unknown][]);
  });
}

const enKeys = flatten(en as Dict).sort();
const ruKeys = flatten(ru as Dict).sort();
const hyKeys = flatten(hy as Dict).sort();

describe("i18n dictionary parity", () => {
  it("ru has exactly the same keys as en", () => {
    expect(ruKeys.filter((k) => !enKeys.includes(k))).toEqual([]);
    expect(enKeys.filter((k) => !ruKeys.includes(k))).toEqual([]);
  });

  it("hy has exactly the same keys as en", () => {
    expect(hyKeys.filter((k) => !enKeys.includes(k))).toEqual([]);
    expect(enKeys.filter((k) => !hyKeys.includes(k))).toEqual([]);
  });

  it("no translation value is empty", () => {
    for (const [name, dict] of [["en", en], ["ru", ru], ["hy", hy]] as const) {
      const empty = values(dict as Dict)
        .filter(([, v]) => typeof v === "string" && v.trim() === "")
        .map(([k]) => `${name}:${k}`);
      expect(empty).toEqual([]);
    }
  });

  it("no translation value is just its own key path", () => {
    for (const [name, dict] of [["en", en], ["ru", ru], ["hy", hy]] as const) {
      const echoed = values(dict as Dict)
        .filter(([k, v]) => v === k)
        .map(([k]) => `${name}:${k}`);
      expect(echoed).toEqual([]);
    }
  });
});
