import { useDeferredValue, useMemo, useState } from "react";
import { lawById } from "../laws.ts";
import { EXAMPLE, type Level, validate } from "../manifest.ts";

export const WORKFLOW = `name: NeuroConsent
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: Sophie-S-Z/neuroconsent@main
        with:
          path: neural-consent.yaml`;

const LEVEL: Record<Level, string> = { error: "Error", warning: "Warning", info: "Note" };
const RANK: Record<Level, number> = { error: 0, warning: 1, info: 2 };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/yaml" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DatasetCheck({ asOf }: { asOf: string }) {
  const [text, setText] = useState(EXAMPLE);
  const [copied, setCopied] = useState<"" | "Copied" | "Copy failed">("");
  const deferred = useDeferredValue(text);
  const { issues } = useMemo(() => validate(deferred, asOf), [deferred, asOf]);
  const count = (level: Level) => issues.filter((i) => i.level === level).length;
  const errors = count("error");
  const sorted = [...issues].sort((x, y) => RANK[x.level] - RANK[y.level]);

  const copyWorkflow = async () => {
    const ok = await Promise.resolve()
      .then(() => navigator.clipboard.writeText(WORKFLOW))
      .then(
        () => true,
        () => false,
      );
    setCopied(ok ? "Copied" : "Copy failed");
    setTimeout(() => setCopied(""), 2000);
  };

  return (
    <div className="split even">
      <div className="questions">
        <div className="field-group">
          <label className="field" htmlFor="manifest">
            neural-consent.yaml
          </label>
          <p className="hint">
            Put this file next to your dataset. It records what participants agreed to, so people
            who reuse the data can check it.
          </p>
          <textarea
            id="manifest"
            className="code-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
        </div>
        <div className="row">
          <button type="button" className="link-button" onClick={() => setText(EXAMPLE)}>
            Load the example
          </button>
          <button
            type="button"
            className="link-button"
            onClick={() => download("neural-consent.yaml", text)}
          >
            Download this file
          </button>
        </div>
      </div>

      <section className="results" aria-labelledby="dataset-title">
        <div className="results-head">
          <h2 id="dataset-title" aria-live="polite">
            {errors ? plural(errors, "error") : "No errors"}
          </h2>
          <span className="muted">
            {plural(count("warning"), "warning")}, {plural(count("info"), "note")}
          </span>
        </div>
        <ol className="findings">
          {sorted.map((i) => (
            <li key={`${i.path}${i.law}${i.message}`} className={`finding is-${i.level}`}>
              <div className="check-row">
                <span className="finding-law">
                  {i.law ? lawById(i.law).stateName : "File"}
                  {i.line && <span className="muted"> line {i.line}</span>}
                </span>
                <span className={`status status-${i.level}`}>{LEVEL[i.level]}</span>
                {i.path && <code className="laws">{i.path}</code>}
              </div>
              <p className="finding-why">{i.message}</p>
            </li>
          ))}
        </ol>

        <div className="workflow">
          <h3>Check it on every push</h3>
          <p>
            Add this workflow to <code>.github/workflows/neuroconsent.yml</code>. It fails the build
            on errors and marks each problem on its line.
          </p>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users must be able to scroll it (axe scrollable-region-focusable) */}
          <pre tabIndex={0}>
            <code>{WORKFLOW}</code>
          </pre>
          <button type="button" className="button" onClick={copyWorkflow}>
            {copied || "Copy workflow"}
          </button>
        </div>
      </section>
    </div>
  );
}
