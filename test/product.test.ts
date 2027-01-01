import { describe, expect, it } from "vitest";
import {
  type Answers,
  assess,
  caRevenueThreshold,
  EMPTY,
  headline,
  parseAnswers,
} from "../src/product.ts";

const status = (a: Partial<Answers>, asOf = "2026-12-30") =>
  Object.fromEntries(assess({ ...EMPTY, ...a }, asOf).map((f) => [f.law.id, f.status]));

describe("assess", () => {
  it("finds nothing without residents", () => {
    expect(Object.values(status({}))).toEqual(Array(7).fill("no"));
  });

  it("Connecticut applies to a small EEG startup", () => {
    expect(status({ residents: { CT: 40 } }).CT).toBe("applies");
  });

  it("Connecticut skips peripheral-only data", () => {
    expect(status({ residents: { CT: 40 }, signals: ["peripheral"] }).CT).toBe("no");
  });

  it("Connecticut exempts nonprofits", () => {
    expect(status({ residents: { CT: 40 }, org: "nonprofit" }).CT).toBe("no");
  });

  it("Delaware and Vermont are future laws today", () => {
    const s = status({ residents: { DE: 20_000, VT: 5_000 } });
    expect([s.DE, s.VT]).toEqual(["future", "future"]);
    const later = status({ residents: { DE: 20_000, VT: 5_000 } }, "2028-01-01");
    expect([later.DE, later.VT]).toEqual(["applies", "applies"]);
  });

  it("Delaware threshold drops to 5,000 with sale revenue over 20%", () => {
    expect(status({ residents: { DE: 6_000 } }, "2027-06-01").DE).toBe("no");
    expect(status({ residents: { DE: 6_000 }, saleShare: "20-to-50" }, "2027-06-01").DE).toBe(
      "applies",
    );
  });

  it("Colorado needs identification use", () => {
    expect(status({ residents: { CO: 200_000 } }).CO).toBe("check");
    expect(status({ residents: { CO: 200_000 }, identifies: true }).CO).toBe("applies");
    expect(status({ residents: { CO: 20_000 }, identifies: true }).CO).toBe("no");
  });

  it("California needs a covered business", () => {
    expect(status({ residents: { CA: 500 } }).CA).toBe("no");
    expect(status({ residents: { CA: 500 }, revenue: 30_000_000 }).CA).toBe("applies");
    expect(status({ residents: { CA: 500 }, revenue: 30_000_000, signals: ["inferred"] }).CA).toBe(
      "no",
    );
  });

  it("California revenue threshold follows the CPPA inflation adjustment", () => {
    const a = { residents: { CA: 500 }, revenue: 27_000_000 };
    expect(status(a, "2026-12-31").CA).toBe("applies");
    expect(status(a, "2027-01-02").CA).toBe("no");
    expect(caRevenueThreshold("2024-12-31")).toBe(25_000_000);
    expect(caRevenueThreshold("2026-12-31")).toBe(26_625_000);
    expect(caRevenueThreshold("2027-01-01")).toBe(28_488_750);
  });

  it("Montana reaches only genetic data entities, without a research exemption", () => {
    expect(status({ residents: { MT: 10 } }).MT).toBe("check");
    expect(status({ residents: { MT: 10 }, genetic: true, research: true }).MT).toBe("applies");
  });

  it("California employer ban starts in 2027", () => {
    expect(status({ employeeMonitoring: true })["CA-EMP"]).toBe("future");
    expect(status({ employeeMonitoring: true }, "2027-01-01")["CA-EMP"]).toBe("applies");
  });
});

describe("headline", () => {
  const head = (a: Partial<Answers>, asOf = "2026-12-30") =>
    headline(assess({ ...EMPTY, ...a }, asOf));

  it("counts every status that is not a plain no", () => {
    expect(head({})).toBe("No neural data law applies");
    expect(head({ residents: { CT: 10 } })).toBe("1 law applies");
    expect(head({ residents: { CO: 200_000, CT: 10, DE: 20_000 } })).toBe(
      "1 law applies, 1 to check with counsel, 1 not in force yet",
    );
    expect(head({ residents: { CO: 200_000 } })).toBe(
      "No neural data law applies, 1 to check with counsel",
    );
  });
});

describe("HIPAA covered entities", () => {
  const residents = { CO: 200_000, CA: 200_000, CT: 200_000, DE: 200_000, VT: 200_000 };
  const findings = assess(
    { ...EMPTY, residents, org: "hipaa", identifies: true, revenue: 30_000_000 },
    "2028-06-01",
  );
  const reasons = (id: string) => findings.find((f) => f.law.id === id)?.reasons ?? [];

  it("uses one sentence for each kind of exemption", () => {
    const phi = reasons("CO")[0];
    expect(phi).toMatch(/^Protected health information/);
    expect(reasons("CA")[0]).toBe(phi);
    expect(reasons("DE")).toContain(phi);
    expect(reasons("CT")[0]).toBe("Connecticut exempts HIPAA covered entities as a whole.");
    expect(reasons("VT")[0]).toMatch(/^Vermont exempts HIPAA covered entities as a whole\./);
  });

  it("keeps the current statuses until counsel reviews them", () => {
    const s = Object.fromEntries(findings.map((f) => [f.law.id, f.status]));
    expect(s).toMatchObject({ CO: "check", CA: "check", CT: "no", DE: "applies", VT: "no" });
  });
});

describe("parseAnswers", () => {
  it("falls back to empty answers on corrupt or wrong data", () => {
    for (const raw of [
      null,
      "",
      "{",
      "[]",
      '{"residents":null}',
      '{"signals":"eeg"}',
      '{"org":"x"}',
    ])
      expect(parseAnswers(raw)).toEqual(EMPTY);
  });

  it("keeps valid answers and fills in fields added later", () => {
    const a = parseAnswers('{"residents":{"CT":40},"revenueOver25m":true}');
    expect(a).toEqual({ ...EMPTY, residents: { CT: 40 } });
  });
});
