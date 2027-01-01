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

  it("does not count processing without consent as asking for it", () => {
    expect(byId("We may process your EEG data without your consent.").consent?.status).toBe(
      "missing",
    );
    expect(byId("We never collect EEG data without your consent.").consent?.status).toBe("met");
  });

  it("finds a sale denial that names another verb first", () => {
    expect(byId("We don't share or sell your data.").sale?.status).toBe("met");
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

describe("policy review false matches", () => {
  it("does not read the name Meg as MEG", () => {
    expect(byId("Meg from support will help you.").names?.status).toBe("missing");
    expect(byId("We record MEG signals in the lab.").names?.status).toBe("met");
    expect(byId("We use magnetoencephalography.").names?.status).toBe("met");
  });

  it("needs a disclosure for the insurer check", () => {
    expect(byId("We are not an insurance company.").insurers?.status).toBe("missing");
    expect(
      byId("We never disclose your neural data to insurers or employers without your consent.")
        .insurers?.status,
    ).toBe("met");
  });

  it("needs a request or your data for the delete check", () => {
    expect(byId("We delete server logs after 30 days.").delete?.status).toBe("missing");
    expect(byId("You can ask us to delete your data at any time.").delete?.status).toBe("met");
    expect(byId("We will erase your personal data on request.").delete?.status).toBe("met");
  });

  it("flags sharing with third parties without consent", () => {
    expect(
      byId("We share data with third parties without your consent when the law requires it.")[
        "third-parties"
      ]?.status,
    ).toBe("review");
    expect(
      byId("We never share data with third parties without your consent.")["third-parties"]?.status,
    ).toBe("met");
  });
});
