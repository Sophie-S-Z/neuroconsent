import { describe, expect, it } from "vitest";
import { reviewPolicy, splitSentences } from "../src/policy.ts";

const byId = (text: string) =>
  Object.fromEntries(reviewPolicy(text).results.map((r) => [r.check.id, r]));

describe("policy review", () => {
  it("splits sentences and bullets", () => {
    expect(splitSentences("We collect EEG. We never sell it.\n- You can delete data.")).toEqual([
      "We collect EEG.",
      "We never sell it.",
      "You can delete data.",
    ]);
  });

  it("finds good clauses", () => {
    const r = byId(
      "We ask for your explicit consent before we record EEG data. You can withdraw your consent at any time. We do not sell your personal data.",
    );
    expect(r.names?.status).toBe("met");
    expect(r.consent?.status).toBe("met");
    expect(r.revoke?.status).toBe("met");
    expect(r.sale?.status).toBe("met");
    expect(r.limit?.status).toBe("missing");
  });

  it("flags bundled consent and sale", () => {
    const r = byId(
      "By using the app you agree to this policy. We may sell brainwave data to partners.",
    );
    expect(r.consent?.status).toBe("review");
    expect(r.sale?.status).toBe("review");
    const e = r.sale?.evidence[0];
    expect(e ? e.text.slice(...e.match) : "").toBe("may sell");
  });

  it("asks for review when consent is not tied to neural data", () => {
    expect(byId("We obtain your consent before marketing emails.").consent?.status).toBe("review");
  });
});

describe("policy review wording", () => {
  it("handles common variants", () => {
    const r = byId(
      "Withdrawal of consent is possible in Settings. We don’t sell personal data. We never process your EEG data without your consent.",
    );
    expect(r.revoke?.status).toBe("met");
    expect(r.sale?.status).toBe("met");
    expect(r.consent?.status).toBe("met");
  });

  it("does not count neural networks as neural data", () => {
    expect(byId("We train neural networks on usage logs.").names?.status).toBe("missing");
  });

  it("keeps e.g. inside a sentence", () => {
    expect(splitSentences("We record signals (e.g. EEG) during use. Then we stop.")).toHaveLength(
      2,
    );
  });

  it("flags a sale even when the sentence has a later negation", () => {
    expect(byId("We will sell your data without asking.").sale?.status).toBe("review");
  });
});
