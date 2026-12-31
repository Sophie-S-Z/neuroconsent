import { describe, expect, it } from "vitest";
import { type Answers, assess, caRevenueThreshold, EMPTY } from "../src/product.ts";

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
