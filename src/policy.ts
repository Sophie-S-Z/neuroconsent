import type { LawId } from "./laws.ts";

// Pattern matching, not legal analysis. Every result points to the sentences it matched,
// so a person can judge each one.

const NEURAL =
  /\b(neural(?!\s+net)|neuro-?data|neurotechnology|brain(wave)?s?|brain[- ]computer|bci|eeg|electroencephalo\w*|magnetoencephalo\w*|meg(?=\s+(data|signals?|recordings?|scans?|sensors?|devices?|headsets?|imaging))|emg|electromyo\w*|nervous system|neurofeedback)\b/i;
const SENSITIVE = /\bsensitive (personal )?(data|information)\b/i;
const NEGATION = /\b(not|never|no|don['’]t|won['’]t)\b/i;

export type CheckStatus = "met" | "review" | "missing";

interface Check {
  id: string;
  title: string;
  laws: LawId[];
  /** A sentence that matches shows the policy covers this. */
  find: RegExp;
  /** A sentence that matches needs a human look. */
  flag?: { pattern: RegExp; why: string; skipNegated?: boolean };
  /** A matching sentence must also match this. */
  require?: RegExp;
  /** Only count matches that also name neural or sensitive data. */
  scoped?: boolean;
  missing: string;
}

const OPT_IN: LawId[] = ["CO", "CT", "DE", "VT", "MT"];

export const CHECKS: Check[] = [
  {
    id: "names",
    title: "Names neural data",
    laws: ["CO", "CA", "MT", "CT", "DE", "VT"],
    find: NEURAL,
    missing:
      "The policy never names neural, brain or EEG data. A reader cannot tell that you collect it.",
  },
  {
    id: "consent",
    title: "Asks for consent before it collects neural data",
    laws: OPT_IN,
    // "Without consent" counts only after a negation: "we never share it without your consent".
    find: /\b(consent|opt[- ]in|permission)\b.*\b(before|prior|first|explicit|express|affirmative|ask|request|obtain)\b|\b(before|prior|first|explicit|express|affirmative|ask|request|obtain)\b.*\b(consent|opt[- ]in|permission)\b|\b(not|never|no|don['’]t|won['’]t)\b.*\bwithout\b.*\b(consent|opt[- ]in|permission)\b/i,
    scoped: true,
    flag: {
      pattern:
        /\bby (using|accessing|continuing|downloading|creating)\b|\byou (agree|consent) to (this|our|the) (privacy )?(policy|terms)\b/i,
      why: "Acceptance of general terms is not consent under the Colorado, Connecticut, Delaware and Vermont definitions.",
    },
    missing:
      "No sentence asks for consent to neural or sensitive data. The opt-in laws need consent before you process it.",
  },
  {
    id: "revoke",
    title: "Lets people withdraw consent",
    laws: ["CT", "DE", "MT"],
    find: /\b(withdraw\w*|revok\w*|revocation of|take back)\b.{0,40}\bconsent\b|\bconsent\b.{0,40}\b(withdraw\w*|revok\w*)/i,
    missing: "No sentence says how to withdraw consent.",
  },
  {
    id: "sale",
    title: "Says whether it sells neural data",
    laws: ["CO", "CA", "MT", "CT", "DE", "VT"],
    find: /\b(do not|don['’]t|never|will not|won['’]t|does not|doesn['’]t)\s+(\w+\s+(or|and)\s+)?(sell|rent)\b|\b(have|has) (not|never) (sold|rented)\b/i,
    flag: {
      pattern: /\b(we|may|will|can)\s+(sell|rent)\b/i,
      why: "The policy may say you sell data. A sale of neural data needs consent in the opt-in states.",
      skipNegated: true,
    },
    missing: "The policy does not say whether you sell personal data.",
  },
  {
    id: "limit",
    title: "Offers the right to limit use of sensitive data",
    laws: ["CA"],
    find: /limit the use of my sensitive|right to limit|limit (the )?(use|disclosure)( (and|or) disclosure)? of (your )?sensitive/i,
    missing:
      "No “Limit the Use of My Sensitive Personal Information” right. California requires notice of it.",
  },
  {
    id: "delete",
    title: "Explains how to delete data",
    laws: ["CO", "CA", "MT", "VT"],
    // "We delete server logs" is a retention note, not a deletion right.
    find: /\b(request\w*|ask\w*|right to|you (can|may))\b.{0,60}\b(delet\w*|eras\w*)|\b(delet\w*|eras\w*)\b.{0,40}\b(your|my) (personal |neural )?(data|information)\b/i,
    missing: "No sentence explains how to delete data.",
  },
  {
    id: "access",
    title: "Explains how to get a copy of data",
    laws: ["CO", "CA", "MT", "VT"],
    find: /\b(right to (access|know)|request access|access (to )?(your|the) (personal )?(data|information)|(a )?copy of (your|the) (personal )?(data|information)|download your data)\b/i,
    missing: "No sentence explains how to access or download data.",
  },
  {
    id: "third-parties",
    title: "Explains sharing with third parties",
    laws: ["MT"],
    find: /\b(share|disclose|transfer|provide|sell)\w*\b.*\bthird[- ]part(y|ies)\b|\bthird[- ]part(y|ies)\b.*\b(share|disclose|transfer|receive)\w*/i,
    flag: {
      pattern:
        /\b(share|disclose|transfer|provide|sell)\w*\b.*\bthird[- ]part(y|ies)\b.*\bwithout\b/i,
      why: "The policy may say you share data without consent. Montana needs separate consent for each transfer.",
      skipNegated: true,
    },
    missing:
      "No sentence explains sharing with third parties. Montana needs separate consent for each transfer.",
  },
  {
    id: "insurers",
    title: "Limits disclosure to insurers and employers",
    laws: ["MT"],
    find: /\b(disclos|shar|sell|sold|transfer|provid|giv)\w*\b.*\b(insur\w*|employers?)\b|\b(insur\w*|employers?)\b.*\b(disclos|shar|sell|sold|transfer|provid|receiv)\w*/i,
    require: /\b(not|never|without|consent)\b/i,
    missing:
      "No sentence covers insurers or employers. Montana bars disclosure to them without consent.",
  },
  {
    id: "abroad",
    title: "Says where data is stored",
    laws: ["MT"],
    find: /\b(outside (of )?the (united states|u\.?s\.?)|international(ly)? transfer\w*|transfer\w* .{0,40}(countr\w*|abroad)|(stored|hosted|located) in the (united states|u\.?s\.?|eu|european))/i,
    missing:
      "No sentence says where data is stored. Montana needs consent to store neural data outside the United States.",
  },
];

export interface Evidence {
  text: string;
  /** [start, end) of the match inside text. */
  match: [number, number];
}

interface CheckResult {
  check: Check;
  status: CheckStatus;
  evidence: Evidence[];
  note?: string;
}

export interface Review {
  sentences: number;
  results: CheckResult[];
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(
      /\n\s*\n|\n(?=\s*[-•*\d]+[.)]?\s)|(?<!\b(?:e\.g|i\.e|etc|Inc|Ltd|Co|U\.S|vs|No)\.)(?<=[.!?;:])\s+(?=[A-Z“"(•\-*\d])/,
    )
    .map((s) =>
      s
        .replace(/\s+/g, " ")
        .replace(/^[-•*]\s*/, "")
        .trim(),
    )
    .filter((s) => s.length > 2);
}

const evidence = (text: string, pattern: RegExp): Evidence | null => {
  const m = pattern.exec(text);
  return m ? { text, match: [m.index, m.index + m[0].length] } : null;
};

const uniq = (list: Evidence[]) =>
  list.filter((e, i) => list.findIndex((x) => x.text === e.text) === i);

export function reviewPolicy(text: string): Review {
  const sentences = splitSentences(text);
  const results = CHECKS.map((check): CheckResult => {
    const { flag, require } = check;
    const pool = sentences.filter(
      (s) =>
        (!check.scoped || NEURAL.test(s) || SENSITIVE.test(s)) && (!require || require.test(s)),
    );
    const found = uniq(pool.flatMap((s) => evidence(s, check.find) ?? []));
    const flags = (scoped: boolean) =>
      flag
        ? uniq(
            sentences.flatMap((s) => {
              if (scoped && !NEURAL.test(s) && !SENSITIVE.test(s)) return [];
              const e = evidence(s, flag.pattern);
              // "We do not sell" is not a sale: look for a negation just before the match.
              const before = e ? s.slice(Math.max(0, e.match[0] - 20), e.match[0]) : "";
              return e && !(flag.skipNegated && NEGATION.test(before)) ? e : [];
            }),
          )
        : [];
    const review = (evidence: Evidence[], note: string): CheckResult => ({
      check,
      status: "review",
      evidence: evidence.slice(0, 3),
      note,
    });

    const flagged = flags(Boolean(check.scoped));
    if (flag && flagged.length) return review(uniq([...flagged, ...found]), flag.why);
    if (found.length) return { check, status: "met", evidence: found.slice(0, 3) };
    if (check.scoped) {
      const loose = flags(false);
      if (flag && loose.length) return review(loose, flag.why);
      const generic = uniq(sentences.flatMap((s) => evidence(s, check.find) ?? []));
      if (generic.length)
        return review(
          generic,
          "Consent language exists, but no sentence ties it to neural or sensitive data.",
        );
    }
    return { check, status: "missing", evidence: [], note: check.missing };
  });
  return { sentences: sentences.length, results };
}
