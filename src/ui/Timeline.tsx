import { LAWS } from "../laws.ts";
import { formatDate, today } from "../product.ts";

const START = Date.UTC(2024, 0, 1);
const END = Date.UTC(2028, 11, 31);
const DAY = 86_400_000;
const YEARS = [2024, 2025, 2026, 2027, 2028];

const MAX = (END - START) / DAY;

const toDays = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - START) / DAY);
const toIso = (days: number) => new Date(START + days * DAY).toISOString().slice(0, 10);
const pct = (iso: string) => `${(toDays(iso) / MAX) * 100}%`;
const inRange = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) && toDays(iso) >= 0 && toDays(iso) <= MAX;

// One pin per effective date, so laws that start on the same day share a pin.
const PINS = [...new Set(LAWS.map((l) => l.effective))].sort().map((date) => {
  const laws = LAWS.filter((l) => l.effective === date);
  return {
    date,
    label: laws.map((l) => (l.id === "CA-EMP" ? "CA jobs" : l.id)).join(", "),
    title: `${laws.map((l) => `${l.stateName} ${l.bill}`).join("; ")}: ${formatDate(date)}`,
  };
});

export function Timeline({ asOf, onChange }: { asOf: string; onChange: (iso: string) => void }) {
  const now = today();
  const inForce = LAWS.filter((l) => l.effective <= asOf).length;

  return (
    <section className="timeline" aria-labelledby="timeline-title">
      <div className="wrap">
        <div className="timeline-head">
          <h1 id="timeline-title">
            {inForce} of {LAWS.length} neural data laws are in force on{" "}
            <label className="date-field">
              <span className="visually-hidden">Date to check</span>
              <input
                type="date"
                value={asOf}
                min={toIso(0)}
                max={toIso(MAX)}
                onChange={(e) => inRange(e.target.value) && onChange(e.target.value)}
              />
            </label>
          </h1>
          {asOf !== now && (
            <button type="button" className="link-button" onClick={() => onChange(now)}>
              Back to today
            </button>
          )}
        </div>

        <div className="track">
          <div className="track-fill" style={{ width: pct(asOf) }} />
          {YEARS.map((y) => (
            <span key={y} className="year" style={{ left: pct(`${y}-01-01`) }}>
              {y}
            </span>
          ))}
          <span className="today" style={{ left: pct(now) }} title={`Today, ${formatDate(now)}`} />
          {PINS.map((pin, i) => (
            <span
              key={pin.date}
              className={`pin${pin.date <= asOf ? " on" : ""}${i % 2 ? " low" : ""}`}
              style={{ left: pct(pin.date) }}
              title={pin.title}
            >
              {pin.label}
            </span>
          ))}
          <input
            className="scrubber"
            type="range"
            min={0}
            max={MAX}
            value={toDays(asOf)}
            aria-label="Date to check"
            aria-valuetext={formatDate(asOf)}
            onChange={(e) => onChange(toIso(Number(e.target.value)))}
          />
        </div>
      </div>
    </section>
  );
}
