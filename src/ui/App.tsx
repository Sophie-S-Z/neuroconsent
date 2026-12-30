import { useEffect, useState } from "react";
import { CHECKED } from "../laws.ts";
import { formatDate, today } from "../product.ts";
import { DatasetCheck } from "./DatasetCheck.tsx";
import { LawList } from "./LawList.tsx";
import { PolicyReview } from "./PolicyReview.tsx";
import { ProductCheck } from "./ProductCheck.tsx";
import { Timeline } from "./Timeline.tsx";

const TABS = [
  { id: "product", label: "Check a product" },
  { id: "policy", label: "Review a policy" },
  { id: "dataset", label: "Validate a dataset" },
  { id: "laws", label: "Read the laws" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const tabFromHash = (): Tab =>
  TABS.find((t) => `#${t.id}` === window.location.hash)?.id ?? "product";

export function App() {
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const [asOf, setAsOf] = useState(() => today());

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <>
      <header className="masthead">
        <div className="wrap masthead-row">
          <a className="wordmark" href="#product">
            <svg viewBox="0 0 32 32" aria-hidden="true">
              <path d="M3 17h6l3.5-8 5 15 3.5-7H29" />
            </svg>
            NeuroConsent
          </a>
          <nav aria-label="Tools">
            {TABS.map((t) => (
              <a key={t.id} href={`#${t.id}`} aria-current={tab === t.id ? "page" : undefined}>
                {t.label}
              </a>
            ))}
          </nav>
          <a className="source-link" href="https://github.com/Sophie-S-Z/neuroconsent">
            Source
          </a>
        </div>
      </header>

      <Timeline asOf={asOf} onChange={setAsOf} />

      <main className="wrap">
        {tab === "product" && <ProductCheck asOf={asOf} />}
        {tab === "policy" && <PolicyReview />}
        {tab === "dataset" && <DatasetCheck asOf={asOf} />}
        {tab === "laws" && <LawList asOf={asOf} />}
      </main>

      <footer className="wrap footer">
        <p>
          <strong>This is not legal advice.</strong> NeuroConsent quotes statute text that was
          checked against official sources on {formatDate(CHECKED)}. Laws change, and your facts
          matter. Ask a privacy lawyer before you rely on a result.
        </p>
        <p>Everything runs in your browser. Nothing you type or paste leaves this page.</p>
      </footer>
    </>
  );
}
