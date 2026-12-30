import type { Cite } from "../laws.ts";

export function Quote({ cite }: { cite: Cite }) {
  return (
    <figure className="quote">
      <blockquote cite={cite.url}>{cite.quote}</blockquote>
      <figcaption>
        <a href={cite.url} target="_blank" rel="noreferrer">
          {cite.section}
        </a>
      </figcaption>
    </figure>
  );
}
