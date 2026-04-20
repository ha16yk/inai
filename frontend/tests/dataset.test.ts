/**
 * Dataset-driven tests.
 * Each DATASET entry is an independent test.
 * If a test fails, adjust the scoring matrix in scoring.service.ts — not this file.
 */

import { describe, it, expect } from "vitest";
import { scoreAndRank } from "../lib/services/scoring.service";
import { DATASET } from "./dataset";

describe("Labeled training dataset", () => {
  for (const example of DATASET) {
    it(`[${example.id}] ${example.description}`, () => {
      const results = scoreAndRank(example.input);
      const slugs   = results.map((r) => r.slug);

      if (example.expected.top1) {
        expect(slugs[0], `Expected "${example.expected.top1}" as #1 but got "${slugs[0]}"`).toBe(example.expected.top1);
      }

      if (example.expected.top3_contains) {
        for (const slug of example.expected.top3_contains) {
          expect(slugs.slice(0, 3), `Expected "${slug}" in top-3 but got [${slugs.slice(0, 3).join(", ")}]`).toContain(slug);
        }
      }

      if (example.expected.top3_excludes) {
        for (const slug of example.expected.top3_excludes) {
          expect(slugs.slice(0, 3), `"${slug}" should NOT be in top-3`).not.toContain(slug);
        }
      }
    });
  }
});
