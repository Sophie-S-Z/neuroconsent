import { z } from "zod";
import { LAWS, type Law, STATES, type StateCode } from "./laws.ts";

export type Signal = "central" | "peripheral" | "inferred";
export type Org =
  "company" | "nonprofit" | "public-university" | "private-university" | "hipaa" | "government";
export type SaleShare = "none" | "under-20" | "20-to-50" | "50-plus";

export interface Answers {
  /** Residents per state whose personal data you process in a year. */
  residents: Partial<Record<StateCode, number>>;
  signals: Signal[];
  org: Org;
  /** All neural data comes from IRB or FDA human subjects research. */
  research: boolean;
  deidentified: boolean;
  identifies: boolean;
  infers: boolean;
  sells: boolean;
  saleShare: SaleShare;
  /** Annual gross revenue in the preceding calendar year, in US dollars. */
  revenue: number;
  genetic: boolean;
  employeeMonitoring: boolean;
}

export const EMPTY: Answers = {
  residents: {},
  signals: ["central"],
  org: "company",
  research: false,
  deidentified: false,
  identifies: false,
  infers: true,
  sells: false,
  saleShare: "none",
  revenue: 0,
  genetic: false,
  employeeMonitoring: false,
};

const AnswersSchema: z.ZodType<Answers> = z.object({
  residents: z.partialRecord(
    z.enum(STATES.map((s) => s.code) as [StateCode, ...StateCode[]]),
    z.number().int().nonnegative(),
  ),
  signals: z.array(z.enum(["central", "peripheral", "inferred"])),
  org: z.enum([
    "company",
    "nonprofit",
    "public-university",
    "private-university",
    "hipaa",
    "government",
  ]),
  research: z.boolean(),
  deidentified: z.boolean(),
  identifies: z.boolean(),
  infers: z.boolean(),
  sells: z.boolean(),
  saleShare: z.enum(["none", "under-20", "20-to-50", "50-plus"]),
  revenue: z.number().nonnegative(),
  genetic: z.boolean(),
  employeeMonitoring: z.boolean(),
});

/** Saved answers, or EMPTY when they are missing or do not fit the current shape. */
export function parseAnswers(raw: string | null): Answers {
  try {
    const parsed = AnswersSchema.safeParse({ ...EMPTY, ...JSON.parse(raw ?? "{}") });
    return parsed.success ? parsed.data : EMPTY;
  } catch {
    return EMPTY;
  }
}

export type Status = "applies" | "check" | "no" | "future";

export interface Finding {
  law: Law;
  status: Status;
  reasons: string[];
}

/** Data-level HIPAA exemption (CO, CA, DE). The research notes mark which states use which. */
const PHI =
  "Protected health information that a HIPAA covered entity holds is exempt. Neural data you hold outside HIPAA is not.";
/** Entity-level HIPAA exemption (CT, VT). */
const hipaaEntity = (state: string) => `${state} exempts HIPAA covered entities as a whole.`;

/**
 * Cal. Civ. Code § 1798.140(d)(1)(A) revenue threshold, as the CPPA adjusts it under
 * § 1798.199.95(d). Source: cppa.ca.gov/regulations/cpi_adjustment.html, checked 2026-12-31.
 */
const CA_REVENUE = [
  { from: "2025-01-01", usd: 26_625_000 },
  { from: "2027-01-01", usd: 28_488_750 },
];

export const caRevenueThreshold = (asOf: string): number =>
  CA_REVENUE.findLast((t) => asOf >= t.from)?.usd ?? 25_000_000;

export const formatUsd = (usd: number) => `$${usd.toLocaleString("en-US")}`;

const neuralSignals = (law: Law, a: Answers): Signal[] =>
  a.signals.filter((s) => s === "central" || (s === "peripheral" && law.covers !== "central only"));

/** One plain sentence per reason. The first reason that settles the status ends the list. */
function judge(
  law: Law,
  a: Answers,
  asOf: string,
): { status: Exclude<Status, "future">; reasons: string[] } {
  const n = law.id === "CA-EMP" ? 1 : (a.residents[law.state] ?? 0);
  const has = neuralSignals(law, a);
  const no = (reason: string) => ({ status: "no" as const, reasons: [reason] });
  const check = (...reasons: string[]) => ({ status: "check" as const, reasons });
  const sellsData = a.sells || a.saleShare !== "none";

  if (law.id === "CA-EMP") {
    if (!a.employeeMonitoring)
      return no("You do not use AI monitoring tools on California employees.");
    if (has.length === 0) return no("Your signals are not neural data under this law.");
    return {
      status: "applies",
      reasons: [
        "You use an AI workplace surveillance tool on California employees, and the law bans it from collecting neural data. A safety use is the main exception.",
      ],
    };
  }

  if (n === 0) return no(`You entered no ${law.stateName} residents.`);
  if (has.length === 0) {
    const why =
      law.covers === "central only"
        ? "This law covers only central nervous system data, and you collect none."
        : "Data inferred from nonneural signals is not neural data here.";
    return no(why);
  }

  const reasons: string[] = [];
  switch (law.id) {
    case "CO": {
      if (a.deidentified) return no("De-identified data is not personal data in Colorado.");
      if (a.research) return no("Data from human subjects research under 45 CFR 46 is exempt.");
      const big = n >= 100_000 || (sellsData && n >= 25_000);
      if (!big)
        return no(
          "You are under the threshold: 100,000 Colorado consumers a year, or 25,000 if you earn money from selling personal data.",
        );
      if (a.org === "public-university" || a.org === "government")
        return check(
          "Colorado exempts data that its public universities and governments keep for noncommercial uses that the law allows.",
        );
      if (a.org === "hipaa") return check(PHI);
      if (!a.identifies)
        return check(
          "Colorado treats neural data as sensitive only when it is used to identify a person. You said you do not use it that way.",
          "The general Colorado Privacy Act can still apply to it as personal data.",
        );
      reasons.push("You use neural data to identify people, so it is sensitive data.");
      reasons.push(`${n.toLocaleString("en-US")} Colorado residents meets the volume threshold.`);
      break;
    }
    case "CA": {
      if (a.org === "hipaa") return check(PHI);
      if (a.org !== "company") return no("The CCPA covers for-profit businesses only.");
      if (a.deidentified) return no("De-identified information is not personal information.");
      if (a.research && !sellsData)
        return no(
          "Information from Common Rule or FDA research is exempt while you do not sell it.",
        );
      const minRevenue = caRevenueThreshold(asOf);
      if (!(a.revenue > minRevenue) && !(sellsData && n >= 100_000) && a.saleShare !== "50-plus")
        return no(
          `You are under every threshold: ${formatUsd(minRevenue)} in revenue last year, 100,000 consumers whose data you buy, sell or share, or half your revenue from selling data.`,
        );
      if (!a.infers)
        return check(
          "The right to limit does not apply to sensitive data you do not use to infer characteristics. Your other CCPA duties still apply.",
        );
      reasons.push(
        "You are a covered business, and neural data is sensitive personal information.",
      );
      break;
    }
    case "MT": {
      if (!a.genetic)
        return check(
          "Montana's duties apply only to an entity that offers genetic testing or handles genetic data. A neurotech-only company falls outside the text. SB 23, proposed for 2027, would change that.",
        );
      if (a.org === "government")
        return check("Montana exempts uses by a government agency, but only for those uses.");
      reasons.push(
        "You handle genetic data, so you are an entity under the law. It has no volume threshold.",
      );
      if (a.research || a.deidentified)
        reasons.push(
          "Montana's research and de-identified exemptions cover genetic data only, not neural data.",
        );
      break;
    }
    case "CT": {
      if (a.org === "hipaa") return no(hipaaEntity("Connecticut"));
      if (["nonprofit", "public-university", "private-university"].includes(a.org))
        return no("Your type of organization is exempt from the Connecticut Data Privacy Act.");
      if (a.org === "government")
        return check(
          "Connecticut exempts its own state and local bodies. Other governments are not named.",
        );
      if (a.deidentified) return no("De-identified data is not personal data in Connecticut.");
      if (a.research) return no("Data from human subjects research is exempt.");
      reasons.push(
        "Connecticut covers anyone who processes any sensitive data of its residents. Neural data is sensitive data.",
      );
      break;
    }
    case "DE": {
      if (a.org === "government")
        return check(
          "Delaware exempts its own state bodies, but not universities. Other governments are not named.",
        );
      if (a.deidentified) return no("De-identified data is not personal data in Delaware.");
      if (a.research) return no("Data from human subjects research is exempt.");
      if (a.org === "hipaa") reasons.push(PHI);
      const big =
        n >= 10_000 || (n >= 5_000 && (a.saleShare === "20-to-50" || a.saleShare === "50-plus"));
      if (!big)
        return no(
          "You are under the threshold: 10,000 Delaware consumers, or 5,000 if over 20% of revenue comes from selling personal data. Third parties that buy personal data from a controller are covered at any volume.",
        );
      reasons.push(`${n.toLocaleString("en-US")} Delaware residents meets the volume threshold.`);
      break;
    }
    case "VT": {
      if (a.org === "government")
        return no("Vermont exempts federal, state, tribal and local governments.");
      if (a.org === "hipaa")
        return no(
          `${hipaaEntity("Vermont")} A hybrid entity is exempt only for its health care components.`,
        );
      if (a.deidentified) return no("De-identified data is not personal data in Vermont.");
      if (a.research) return no("Data from human subjects research is exempt.");
      if (n < 3_000)
        return no("You are under the threshold: sensitive data of 3,000 Vermont consumers a year.");
      reasons.push(
        `Sensitive data of ${n.toLocaleString("en-US")} Vermont residents meets the 3,000 threshold.`,
      );
      break;
    }
  }
  if (a.sells && law.model === "Opt-in consent")
    reasons.push("You sell neural data. The sale needs consent too.");
  return { status: "applies", reasons };
}

export function assess(a: Answers, asOf: string): Finding[] {
  return LAWS.map((law) => {
    const { status, reasons } = judge(law, a, asOf);
    if (asOf < law.effective && status !== "no")
      return {
        law,
        status: "future" as const,
        reasons: [`Starts ${formatDate(law.effective)}.`, ...reasons],
      };
    return { law, status, reasons };
  });
}

/** The results heading: what applies, then the statuses that still need a look. */
export function headline(findings: Finding[]): string {
  const n = (s: Status) => findings.filter((f) => f.status === s).length;
  const applies = n("applies");
  return [
    applies === 0
      ? "No neural data law applies"
      : `${applies} ${applies === 1 ? "law applies" : "laws apply"}`,
    n("check") && `${n("check")} to check with counsel`,
    n("future") && `${n("future")} not in force yet`,
  ]
    .filter(Boolean)
    .join(", ");
}

export const ORDER: Record<Status, number> = { applies: 0, future: 1, check: 2, no: 3 };

/** The local calendar date as YYYY-MM-DD. */
export const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
