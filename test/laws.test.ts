import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LAWS } from "../src/laws.ts";

// Each quote in src/laws.ts must appear in the research notes, which record the source read.
const norm = (s: string) =>
  s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
const research = norm(
  ["laws.json", "exemptions.json"]
    .map((f) => JSON.stringify(JSON.parse(readFileSync(`research/${f}`, "utf8")), null, 0))
    .join(" ")
    .replace(/\\"/g, '"'),
);

describe("laws", () => {
  it("has unique ids", () => {
    expect(new Set(LAWS.map((l) => l.id)).size).toBe(LAWS.length);
  });

  it("Colorado quotes the consent rule as SB25-276 amended it", () => {
    const co = LAWS.find((l) => l.id === "CO");
    expect(co?.rule.quote).toContain("shall not process OR SELL");
  });

  for (const law of LAWS)
    for (const cite of [law.definition, law.rule, law.consentDefinition].filter(
      (c) => c !== undefined,
    ))
      it(`${law.id} ${cite.section} quote matches the research notes`, () => {
        for (const part of cite.quote.split("[...]")) expect(research).toContain(norm(part));
      });
});
