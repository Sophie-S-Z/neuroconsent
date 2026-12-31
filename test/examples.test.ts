import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXAMPLE, validate } from "../src/manifest.ts";
import { WORKFLOW } from "../src/ui/DatasetCheck.tsx";

const readme = readFileSync("README.md", "utf8");
const yamlBlocks = [...readme.matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1] ?? "");
const stripComments = (s: string) => s.replace(/\s+# .*$/gm, "").trim();

// The same example appears in the app, examples/ and the README. These tests keep them in step.
describe("example copies", () => {
  it("the app example is examples/neural-consent.yaml", () => {
    expect(EXAMPLE).toBe(readFileSync("examples/neural-consent.yaml", "utf8"));
  });

  it("the README manifest passes the validator", () => {
    const { manifest, issues } = validate(yamlBlocks[0] ?? "", "2026-12-31");
    expect(manifest).toBeDefined();
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("the README workflow is the one the app offers", () => {
    expect(stripComments(yamlBlocks[1] ?? "")).toBe(WORKFLOW);
  });
});
