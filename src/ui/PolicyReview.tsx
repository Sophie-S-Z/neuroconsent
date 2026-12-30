import { useDeferredValue, useMemo, useState } from "react";
import { lawById } from "../laws.ts";
import { CHECKS, type CheckStatus, type Evidence, reviewPolicy } from "../policy.ts";

const SAMPLE = `Privacy Policy for the Example Focus Headband

We collect EEG signals from the headband sensors to measure focus and calm.
By using the app you agree to this policy and to the collection of your brainwave data.
We may share de-identified data with research partners and other third parties.
We do not sell your personal information.
You can delete your account and your recordings at any time from Settings.
Our servers are located in the United States.
Contact privacy@example.com with questions.`;

const LABEL: Record<CheckStatus, string> = {
  met: "Found",
  review: "Needs a look",
  missing: "Not found",
};

function Sentence({ e }: { e: Evidence }) {
  const [start, end] = e.match;
  return (
    <q className="evidence">
      {e.text.slice(0, start)}
      <mark>{e.text.slice(start, end)}</mark>
      {e.text.slice(end)}
    </q>
  );
}

export function PolicyReview() {
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const review = useMemo(() => (deferred.trim() ? reviewPolicy(deferred) : null), [deferred]);
  const count = (status: CheckStatus) =>
    review?.results.filter((r) => r.status === status).length ?? 0;

  return (
    <div className="split">
      <div className="questions">
        <div className="field-group">
          <label className="field" htmlFor="policy">
            Privacy policy text
          </label>
          <p className="hint">
            Paste the full policy. The review matches sentences against what each law asks for, and
            shows every sentence it matched.
          </p>
          <textarea
            id="policy"
            className="policy-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste a privacy policy here"
            spellCheck={false}
          />
        </div>
        <div className="row">
          <button type="button" className="link-button" onClick={() => setText(SAMPLE)}>
            Try a sample policy
          </button>
          {text && (
            <button type="button" className="link-button" onClick={() => setText("")}>
              Clear
            </button>
          )}
        </div>
      </div>

      <section className="results" aria-labelledby="policy-title">
        <p className="visually-hidden" aria-live="polite">
          {review &&
            `${count("met")} found, ${count("review")} to look at, ${count("missing")} not found`}
        </p>
        {!review ? (
          <div className="empty">
            <h2 id="policy-title">Paste a policy to review it</h2>
            <p>
              NeuroConsent looks for {CHECKS.length} things that state neural data laws ask a policy
              to cover, such as consent before collection and a way to withdraw it. Pattern matching
              can miss unusual wording, so read each match.
            </p>
          </div>
        ) : (
          <>
            <div className="results-head">
              <h2 id="policy-title">
                {count("met")} found, {count("review")} to look at, {count("missing")} not found
              </h2>
              <span className="muted">{review.sentences} sentences read</span>
            </div>
            <ol className="findings">
              {review.results.map((r) => (
                <li key={r.check.id} className={`finding is-${r.status}`}>
                  <div className="check-row">
                    <span className="finding-law">{r.check.title}</span>
                    <span className={`status status-${r.status}`}>{LABEL[r.status]}</span>
                    <span className="laws">
                      {r.check.laws.map((id) => lawById(id).stateName).join(", ")}
                    </span>
                  </div>
                  {r.note && <p className="finding-why">{r.note}</p>}
                  {r.evidence.map((e) => (
                    <Sentence key={e.text} e={e} />
                  ))}
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </div>
  );
}
