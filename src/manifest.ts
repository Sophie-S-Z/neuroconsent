import { isMap, isSeq, LineCounter, parseDocument } from "yaml";
import { z } from "zod";
import { LAWS, type LawId, STATES, type StateCode } from "./laws.ts";

const STATE_CODES = STATES.map((s) => s.code) as [StateCode, ...StateCode[]];

const date = z.iso.date();

export const Manifest = z
  .strictObject({
    neuroconsent: z.literal(1).describe("Spec version. Always 1."),
    dataset: z.strictObject({
      name: z.string().min(1),
      url: z.url().optional(),
      contact: z.string().min(3).describe("Email or URL for privacy requests."),
    }),
    signals: z
      .array(
        z.enum([
          "eeg",
          "meg",
          "ecog",
          "intracortical",
          "emg",
          "peripheral-nerve",
          "other-central",
          "other-peripheral",
        ]),
      )
      .min(1)
      .describe("Nervous system signals in the dataset."),
    participants: z.strictObject({
      count: z.int().positive(),
      residence: z
        .array(z.union([z.enum(STATE_CODES), z.literal("other")]))
        .min(1)
        .describe(
          "Where participants lived at collection. Use state codes, and 'other' for anywhere else.",
        ),
      collected: z.strictObject({ start: date, end: date }),
    }),
    identifiability: z
      .enum(["identifiable", "pseudonymized", "deidentified"])
      .describe("deidentified means you also meet the state de-identification duties."),
    research: z
      .strictObject({
        irb: z.string().min(1).describe("IRB or ethics protocol number."),
        institution: z.string().min(1),
      })
      .optional()
      .describe("Set when collection was human subjects research under 45 CFR 46 or 21 CFR 50/56."),
    consent: z.strictObject({
      type: z.enum(["opt-in", "opt-out", "none"]),
      form: z.url().optional().describe("Link to the consent form participants saw."),
      covers: z
        .array(
          z.enum([
            "collection",
            "research",
            "commercial-use",
            "redistribution",
            "third-party-transfer",
            "sale",
            "storage-outside-us",
          ]),
        )
        .default([]),
      withdrawal: z.string().min(3).optional().describe("Email or URL to withdraw consent."),
    }),
    sharing: z
      .strictObject({
        license: z.string().optional(),
        sale: z.boolean().default(false),
        third_parties: z.boolean().default(false),
        storage_outside_us: z.boolean().default(false),
      })
      .prefault({}),
  })
  .superRefine((m, ctx) => {
    if (m.participants.collected.end < m.participants.collected.start)
      ctx.addIssue({
        code: "custom",
        path: ["participants", "collected", "end"],
        message: "The end date is before the start date.",
      });
  });

export type Manifest = z.infer<typeof Manifest>;

export type Level = "error" | "warning" | "info";

export interface Issue {
  level: Level;
  path: string;
  message: string;
  law?: LawId;
  line?: number;
}

const CENTRAL = new Set(["eeg", "meg", "ecog", "intracortical", "other-central"]);

/** Checks a parsed manifest against the laws in force on `asOf`. */
function checkLaws(m: Manifest, asOf: string): Issue[] {
  const issues: Issue[] = [];
  const add = (level: Level, path: string, message: string, law?: LawId) =>
    issues.push({ level, path, message, law });
  const central = m.signals.some((s) => CENTRAL.has(s));
  const covers = new Set(m.consent.covers);
  const optIn = m.consent.type === "opt-in";
  const { start, end } = m.participants.collected;

  for (const law of LAWS) {
    if (law.id === "CA-EMP" || !m.participants.residence.includes(law.state)) continue;
    if (law.covers === "central only" && !central) continue;
    const id = law.id;

    if (asOf < law.effective) {
      add(
        "info",
        "participants.collected",
        `Takes effect ${law.effective}. Holding, using or sharing this data after that date must follow it.`,
        id,
      );
      continue;
    }
    // California's research exemption holds only while the data is not sold or shared.
    const researchExempt = m.research !== undefined && !(id === "CA" && m.sharing.sale);
    if (id !== "MT" && (m.identifiability === "deidentified" || researchExempt)) {
      const what = researchExempt ? "human subjects research data" : "de-identified data";
      add("info", researchExempt ? "research" : "identifiability", `Exempts ${what}.`, id);
      continue;
    }
    // These laws regulate processing, and keeping or sharing a dataset is processing.
    if (end < law.effective)
      add(
        "info",
        "participants.collected",
        `Took effect ${law.effective}, after this collection ended. Keeping, using or sharing the data now must still follow it.`,
        id,
      );
    else if (start < law.effective)
      add(
        "info",
        "participants.collected",
        `Took effect ${law.effective}, during this collection.`,
        id,
      );

    if (id === "CA") {
      if (!optIn)
        add(
          "warning",
          "consent.type",
          "Gives participants a right to limit the use of their neural data. Keep a way to honor it.",
          id,
        );
      continue;
    }
    // Montana binds only entities that handle genetic data, and Colorado treats neural data as
    // sensitive only when it is used to identify a person. The manifest records neither fact.
    const level: Level = id === "MT" || id === "CO" ? "warning" : "error";
    const when =
      id === "MT"
        ? " This applies if you also handle genetic data."
        : id === "CO"
          ? " This applies when neural data is used to identify a person."
          : "";
    if (!optIn)
      add(
        level,
        "consent.type",
        `Requires opt-in consent before processing neural data.${when}`,
        id,
      );
    if (m.sharing.sale && !covers.has("sale"))
      add(
        level,
        "consent.covers",
        `Requires consent to sell neural data. Add 'sale' to consent.covers.${when}`,
        id,
      );
    if (optIn && !m.consent.withdrawal && (id === "CT" || id === "DE" || id === "MT"))
      add(level, "consent.withdrawal", `Requires a way to withdraw consent.${when}`, id);
    if (id === "MT" && m.sharing.third_parties && !covers.has("third-party-transfer"))
      add(
        level,
        "consent.covers",
        `Needs separate express consent for each transfer to a third party.${when}`,
        id,
      );
    if (id === "MT" && m.sharing.storage_outside_us && !covers.has("storage-outside-us"))
      add(
        level,
        "consent.covers",
        `Needs consent to store data outside the United States.${when}`,
        id,
      );
  }
  if (!m.consent.form && m.consent.type !== "none")
    add(
      "warning",
      "consent.form",
      "Link the consent form so dataset users can read what participants agreed to.",
    );
  return issues;
}

/** Parses YAML text, validates it and checks it against the laws. */
export function validate(text: string, asOf: string): { manifest?: Manifest; issues: Issue[] } {
  const lines = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lines, prettyErrors: false });
  const lineOf = (path: string): number | undefined => {
    let node: unknown = doc.contents;
    let line: number | undefined;
    for (const key of path.split(".").filter(Boolean)) {
      if (isMap(node)) node = node.get(key, true);
      else if (isSeq(node)) node = node.get(Number(key), true);
      else break;
      const range = (node as { range?: [number] } | undefined)?.range;
      if (range) line = lines.linePos(range[0]).line;
    }
    return line;
  };

  if (doc.errors.length)
    return {
      issues: doc.errors.map((e) => ({
        level: "error",
        path: "",
        message: e.message.split("\n")[0] ?? "Invalid YAML.",
        line: e.linePos?.[0]?.line ?? lines.linePos(e.pos[0]).line,
      })),
    };

  let data: unknown;
  try {
    data = doc.toJS();
  } catch (e) {
    // An unresolved alias or an alias bomb throws here, not in doc.errors.
    return { issues: [{ level: "error", path: "", message: (e as Error).message, line: 1 }] };
  }
  const parsed = Manifest.safeParse(data);
  if (!parsed.success)
    return {
      issues: parsed.error.issues.map((i) => {
        const path = i.path.join(".");
        const message =
          i.code === "unrecognized_keys" ? `Unknown field: ${i.keys.join(", ")}.` : i.message;
        const at =
          i.code === "unrecognized_keys" ? [path, i.keys[0]].filter(Boolean).join(".") : path;
        return { level: "error", path, message, line: lineOf(at) };
      }),
    };
  const issues = checkLaws(parsed.data, asOf).map((i) => ({ ...i, line: lineOf(i.path) }));
  return { manifest: parsed.data, issues };
}

export const EXAMPLE = `# yaml-language-server: $schema=https://raw.githubusercontent.com/Sophie-S-Z/neuroconsent/main/schema/neural-consent.schema.json
neuroconsent: 1
dataset:
  name: Resting-state EEG from consumer headbands
  url: https://example.org/datasets/resting-eeg
  contact: privacy@example.org
signals: [eeg]
participants:
  count: 412
  residence: [CA, CO, CT, other]
  collected: { start: 2025-09-01, end: 2026-11-30 }
identifiability: pseudonymized
consent:
  type: opt-in
  form: https://example.org/datasets/resting-eeg/consent.pdf
  covers: [collection, research, redistribution]
  withdrawal: privacy@example.org
sharing:
  license: CC-BY-NC-4.0
  sale: false
`;
