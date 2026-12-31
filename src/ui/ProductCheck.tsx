import { useEffect, useMemo, useState } from "react";
import { CHECKED, STATES, type StateCode } from "../laws.ts";
import {
  type Answers,
  assess,
  caRevenueThreshold,
  EMPTY,
  type Finding,
  formatDate,
  formatUsd,
  ORDER,
  type Org,
  type SaleShare,
  type Signal,
  type Status,
} from "../product.ts";
import { Quote } from "./Quote.tsx";

const STORE = "neuroconsent.answers.v1";

const SIGNALS: { id: Signal; label: string; hint: string }[] = [
  { id: "central", label: "Brain signals", hint: "EEG, MEG, ECoG, implanted electrodes" },
  { id: "peripheral", label: "Nerve and muscle signals", hint: "EMG, peripheral nerve recordings" },
  { id: "inferred", label: "Body signals only", hint: "Heart rate, eye movement, pupil size" },
];

const ORGS: { id: Org; label: string }[] = [
  { id: "company", label: "For-profit company" },
  { id: "nonprofit", label: "Nonprofit" },
  { id: "public-university", label: "Public university" },
  { id: "private-university", label: "Private university" },
  { id: "hipaa", label: "HIPAA covered entity" },
  { id: "government", label: "Government agency" },
];

type Flag = { [K in keyof Answers]: Answers[K] extends boolean ? K : never }[keyof Answers];

const FLAGS: { id: Flag; label: string }[] = [
  { id: "identifies", label: "We use neural data to identify or log in people" },
  { id: "infers", label: "We use neural data to infer traits, like mood, focus or health" },
  { id: "sells", label: "We sell neural data" },
  { id: "deidentified", label: "All neural data is de-identified" },
  { id: "research", label: "All neural data comes from IRB-approved research" },
  { id: "genetic", label: "We offer genetic tests or handle genetic data" },
  { id: "employeeMonitoring", label: "We use AI tools to monitor employees in California" },
];

const SALE_SHARES: { id: SaleShare; label: string }[] = [
  { id: "none", label: "None" },
  { id: "under-20", label: "Under 20%" },
  { id: "20-to-50", label: "20% to 50%" },
  { id: "50-plus", label: "50% or more" },
];

export const STATUS_LABEL: Record<Status, string> = {
  applies: "Applies",
  future: "Not in force yet",
  check: "Check with counsel",
  no: "Does not apply",
};

function load(): Answers {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(STORE) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

function toMarkdown(findings: Finding[], a: Answers, asOf: string): string {
  const residents = STATES.filter((s) => a.residents[s.code])
    .map((s) => `${s.name} ${a.residents[s.code]?.toLocaleString("en-US")}`)
    .join(", ");
  const facts = FLAGS.filter((f) => a[f.id]).map((f) => `- ${f.label}`);
  const sections = findings.map((f) => {
    const head = `## ${f.law.stateName}: ${f.law.name} (${f.law.bill})\n\n**${STATUS_LABEL[f.status]}.** ${f.reasons.join(" ")}`;
    if (f.status === "no") return head;
    const duties = f.law.duties.map((d) => `- ${d.text} (${d.section})`).join("\n");
    return `${head}\n\n${duties}\n\n> ${f.law.rule.quote}\n>\n> ${f.law.rule.section}, ${f.law.rule.url}`;
  });
  return [
    `# NeuroConsent report for ${formatDate(asOf)}`,
    `Not legal advice. Statute text checked ${formatDate(CHECKED)}.`,
    `**Residents per year:** ${residents || "none entered"}\n\n**Signals:** ${a.signals.join(", ") || "none"}. **Organization:** ${ORGS.find((o) => o.id === a.org)?.label}. **Revenue last year:** ${formatUsd(a.revenue)}.\n\n${facts.join("\n")}`,
    ...sections,
  ].join("\n\n");
}

export function ProductCheck({ asOf }: { asOf: string }) {
  const [a, setA] = useState<Answers>(load);
  const [copied, setCopied] = useState<"" | "Copied" | "Copy failed">("");
  useEffect(() => localStorage.setItem(STORE, JSON.stringify(a)), [a]);

  const findings = useMemo(
    () => assess(a, asOf).sort((x, y) => ORDER[x.status] - ORDER[y.status]),
    [a, asOf],
  );
  const counts = findings.filter((f) => f.status === "applies").length;
  const set = <K extends keyof Answers>(key: K, value: Answers[K]) =>
    setA((prev) => ({ ...prev, [key]: value }));
  const setResidents = (code: StateCode, n: number | undefined) =>
    setA((prev) => {
      const residents = { ...prev.residents };
      if (n === undefined) delete residents[code];
      else residents[code] = n;
      return { ...prev, residents };
    });
  const toggleSignal = (s: Signal) =>
    set("signals", a.signals.includes(s) ? a.signals.filter((x) => x !== s) : [...a.signals, s]);

  const copy = async () => {
    const ok = await Promise.resolve()
      .then(() => navigator.clipboard.writeText(toMarkdown(findings, a, asOf)))
      .then(
        () => true,
        () => false,
      );
    setCopied(ok ? "Copied" : "Copy failed");
    setTimeout(() => setCopied(""), 2000);
  };

  return (
    <div className="split">
      <form className="questions" onSubmit={(e) => e.preventDefault()}>
        <fieldset>
          <legend>Where do your users live?</legend>
          <p className="hint">Enter how many residents of each state you have data on in a year.</p>
          {STATES.map((s) => {
            const n = a.residents[s.code];
            return (
              <div className="resident-row" key={s.code}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={n !== undefined}
                    onChange={(e) => setResidents(s.code, e.target.checked ? 1000 : undefined)}
                  />
                  {s.name}
                </label>
                {n !== undefined && (
                  <input
                    className="count"
                    type="number"
                    min={0}
                    step={100}
                    inputMode="numeric"
                    aria-label={`${s.name} residents per year`}
                    value={n || ""}
                    onChange={(e) =>
                      setResidents(s.code, Math.max(0, Math.round(Number(e.target.value)) || 0))
                    }
                  />
                )}
              </div>
            );
          })}
        </fieldset>

        <fieldset>
          <legend>What do you record?</legend>
          {SIGNALS.map((s) => (
            <label className="check" key={s.id}>
              <input
                type="checkbox"
                checked={a.signals.includes(s.id)}
                onChange={() => toggleSignal(s.id)}
              />
              <span>
                {s.label}
                <small>{s.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>

        <fieldset>
          <legend>Who are you?</legend>
          <label className="field">
            Type of organization
            <select value={a.org} onChange={(e) => set("org", e.target.value as Org)}>
              {ORGS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Annual gross revenue last year (USD)
            <input
              className="count"
              type="number"
              min={0}
              step={1_000_000}
              inputMode="numeric"
              value={a.revenue || ""}
              aria-describedby="revenue-hint"
              onChange={(e) => set("revenue", Math.max(0, Math.round(Number(e.target.value)) || 0))}
            />
          </label>
          <p className="hint" id="revenue-hint">
            The California threshold on this date is {formatUsd(caRevenueThreshold(asOf))}.
          </p>
          <label className="field">
            Revenue from selling personal data
            <select
              value={a.saleShare}
              onChange={(e) => set("saleShare", e.target.value as SaleShare)}
            >
              {SALE_SHARES.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </fieldset>

        <fieldset>
          <legend>What is true for you?</legend>
          {FLAGS.map((f) => (
            <label className="check" key={f.id}>
              <input
                type="checkbox"
                checked={a[f.id]}
                onChange={(e) => set(f.id, e.target.checked)}
              />
              {f.label}
            </label>
          ))}
        </fieldset>

        <button type="button" className="link-button" onClick={() => setA(EMPTY)}>
          Clear answers
        </button>
      </form>

      <section className="results" aria-labelledby="results-title">
        <div className="results-head">
          <h2 id="results-title" aria-live="polite">
            {counts === 0
              ? "No neural data law applies yet"
              : `${counts} ${counts === 1 ? "law applies" : "laws apply"}`}
          </h2>
          <button type="button" className="button" onClick={copy}>
            {copied || "Copy report"}
          </button>
        </div>
        <ol className="findings">
          {findings.map((f) => (
            <FindingRow key={f.law.id} f={f} />
          ))}
        </ol>
      </section>
    </div>
  );
}

function FindingRow({ f }: { f: Finding }) {
  const { law } = f;
  return (
    <li className={`finding is-${f.status}`}>
      <details>
        <summary>
          <span className="finding-state">{law.stateName}</span>
          <span className="finding-law">
            {law.name} <span className="muted">{law.bill}</span>
          </span>
          <span className={`status status-${f.status}`}>{STATUS_LABEL[f.status]}</span>
          <span className="finding-why">{f.reasons[0]}</span>
        </summary>
        <div className="finding-body">
          {f.reasons.length > 1 && (
            <ul className="reasons">
              {f.reasons.slice(1).map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {f.status !== "no" && (
            <>
              <h3>What it asks of you</h3>
              <ul className="duties">
                {law.duties.map((d) => (
                  <li key={d.text}>
                    {d.text} <span className="muted">{d.section}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3>The rule</h3>
          <Quote cite={law.rule} />
          <h3>What counts as neural data</h3>
          <Quote cite={law.definition} />
          <p className="meta">
            {law.model}. Effective {formatDate(law.effective)}. Enforcement: {law.enforcement}
          </p>
          {!law.verified && <p className="caution">{law.note}</p>}
        </div>
      </details>
    </li>
  );
}
