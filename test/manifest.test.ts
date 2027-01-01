import { describe, expect, it } from "vitest";
import { EXAMPLE, validate } from "../src/manifest.ts";

const levels = (text: string, asOf = "2026-12-30") =>
  validate(text, asOf).issues.map((i) => `${i.level}:${i.law ?? ""}:${i.path}`);

describe("manifest", () => {
  it("accepts the example", () => {
    const { manifest, issues } = validate(EXAMPLE, "2026-12-30");
    expect(manifest).toBeDefined();
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("reports schema errors with line numbers", () => {
    const { issues } = validate(EXAMPLE.replace("count: 412", "count: -1"), "2026-12-30");
    expect(issues[0]).toMatchObject({ level: "error", path: "participants.count", line: 9 });
  });

  it("reports an unresolved alias instead of throwing", () => {
    const { issues } = validate("a: *x", "2026-12-30");
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: "error", path: "" });
  });

  it("reports YAML syntax errors", () => {
    expect(validate("a: [", "2026-12-30").issues[0]?.level).toBe("error");
  });

  it("needs opt-in consent in Connecticut", () => {
    const text = EXAMPLE.replace("type: opt-in", "type: opt-out");
    expect(levels(text)).toContain("error:CT:consent.type");
  });

  it("needs sale consent", () => {
    const text = EXAMPLE.replace("sale: false", "sale: true");
    expect(levels(text)).toContain("error:CT:consent.covers");
  });

  it("exempts research data outside Montana", () => {
    const text = `${EXAMPLE.replace("type: opt-in", "type: none")}research: { irb: "2025-114", institution: Example University }\n`;
    const out = levels(text);
    expect(out).not.toContain("error:CT:consent.type");
    expect(out).toContain("info:CT:research");
  });
});

describe("manifest dates", () => {
  it("notes future laws without errors", () => {
    const text = EXAMPLE.replace("[CA, CO, CT, other]", "[VT, DE]")
      .replace("type: opt-in", "type: opt-out")
      .replace("end: 2026-11-30", "end: 2028-06-30");
    const out = levels(text);
    expect(out.filter((i) => i.startsWith("error"))).toEqual([]);
    expect(levels(text, "2028-07-01")).toContain("error:VT:consent.type");
  });

  it("checks old datasets that are still shared", () => {
    const text = EXAMPLE.replace(
      "start: 2025-09-01, end: 2026-11-30",
      "start: 2023-01-01, end: 2023-06-30",
    ).replace("type: opt-in", "type: none");
    expect(levels(text)).toContain("error:CT:consent.type");
  });

  it("drops California's research exemption when data is sold", () => {
    const text = `${EXAMPLE.replace("sale: false", "sale: true")}research: { irb: "1", institution: X }\n`;
    expect(levels(text)).not.toContain("info:CA:research");
  });

  it("gives YAML syntax errors a line", () => {
    expect(validate("a: 1\nb: [\n", "2026-12-30").issues[0]?.line).toBeGreaterThan(0);
  });

  it("names unknown fields", () => {
    const { issues } = validate(`${EXAMPLE}extra: 1\n`, "2026-12-30");
    expect(issues[0]?.message).toBe("Unknown field: extra.");
    expect(issues[0]?.line).toBe(21);
  });
});
