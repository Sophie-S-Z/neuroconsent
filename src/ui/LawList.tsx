import { CHECKED, FEDERAL, LAWS, NOT_ENACTED } from "../laws.ts";
import { formatDate } from "../product.ts";
import { Quote } from "./Quote.tsx";

export function LawList({ asOf }: { asOf: string }) {
  const laws = [...LAWS].sort((a, b) => a.effective.localeCompare(b.effective));
  return (
    <div className="laws-page">
      <p className="lede">
        {LAWS.length} enacted laws in {new Set(LAWS.map((l) => l.state)).size} states name neural
        data. Each entry quotes the statute and links to the official text. The text was checked on{" "}
        {formatDate(CHECKED)}.
      </p>

      {laws.map((law) => (
        <article key={law.id} className="law" id={`law-${law.id}`}>
          <header>
            <h2>
              {law.stateName}: {law.name}
            </h2>
            <span className={`status status-${law.effective <= asOf ? "applies" : "future"}`}>
              {law.effective <= asOf ? "In force" : "Not in force yet"}
            </span>
          </header>
          <dl className="facts">
            <div>
              <dt>Bill</dt>
              <dd>{law.bill}</dd>
            </div>
            <div>
              <dt>Effective</dt>
              <dd>{formatDate(law.effective)}</dd>
            </div>
            <div>
              <dt>Model</dt>
              <dd>{law.model}</dd>
            </div>
            <div>
              <dt>Covers</dt>
              <dd>
                {law.covers === "central only"
                  ? "Central nervous system"
                  : "Central and peripheral nervous system"}
                {law.excludesInferred && ", not data inferred from nonneural signals"}
              </dd>
            </div>
          </dl>
          <p>{law.summary}</p>
          <div className="quotes">
            <div>
              <h3>Definition</h3>
              <Quote cite={law.definition} />
            </div>
            <div>
              <h3>Rule</h3>
              <Quote cite={law.rule} />
            </div>
            {law.consentDefinition && (
              <div>
                <h3>What is not consent</h3>
                <Quote cite={law.consentDefinition} />
              </div>
            )}
          </div>
          <p className="meta">Enforcement: {law.enforcement}</p>
          {law.note && <p className={law.verified ? "meta" : "caution"}>{law.note}</p>}
        </article>
      ))}

      <article className="law">
        <header>
          <h2>Federal: {FEDERAL.name}</h2>
          <span className="status status-no">Study bill</span>
        </header>
        <p>
          {FEDERAL.status}{" "}
          <a href={FEDERAL.url} target="_blank" rel="noreferrer">
            Bill text
          </a>
        </p>
      </article>

      <section className="law">
        <h2>Bills that did not pass</h2>
        <ul className="plain">
          {NOT_ENACTED.map((b) => (
            <li key={b.name}>
              <a href={b.url} target="_blank" rel="noreferrer">
                {b.name}
              </a>
              . {b.status}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
