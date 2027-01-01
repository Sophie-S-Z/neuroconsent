# NeuroConsent

NeuroConsent checks a neurotech product, a privacy policy or a research dataset against the US state laws that regulate neural data. Every result quotes the statute text and links to its source.

**Open the app: https://sophie-s-z.github.io/neuroconsent/**

> **This is not legal advice.** The statute text was checked against official sources on December 30, 2026. Laws change, and your facts matter. Ask a privacy lawyer before you rely on a result.

## What it does

| Tool | Who it is for | What you get |
| --- | --- | --- |
| Check a product | Consumer neurotech and BCI teams | A per-state table: applies, not in force yet, check with counsel, or does not apply. Each row gives the reasons, your duties and the statute text. Copy it as a Markdown report. |
| Review a policy | Privacy and product teams | Ten checks that the laws ask a policy to cover, such as consent before collection. Each check shows the sentence it matched, so you can judge it. |
| Validate a dataset | Dataset maintainers | A `neural-consent.yaml` file that records what participants agreed to, a validator, and a GitHub Action that runs it on every push. |
| Read the laws | Anyone | The definition and the main rule of each law, quoted, with the effective date and enforcer. |

A timeline at the top sets the date for the product check, the dataset validator and the law list. The policy review does not depend on the date. Move it forward to see what changes when the Delaware law starts in 2027 and the Vermont law starts in 2028.

The app runs in your browser. Nothing you type or paste leaves the page.

## Laws covered

| State | Law | Effective | Consent model | Neural data covers |
| --- | --- | --- | --- | --- |
| Colorado | Colorado Privacy Act, HB24-1058 | 2024-08-07 | Opt-in, when used to identify a person | Central and peripheral |
| California | CCPA, SB 1223 | 2025-01-01 | Right to limit use | Central and peripheral, not inferred data |
| Montana | Genetic Information Privacy Act, SB 163 | 2025-10-01 | Express consent, for entities that handle genetic data | Central and peripheral, not inferred data |
| Connecticut | Connecticut Data Privacy Act, SB 1295 | 2026-07-01 | Opt-in, at any volume | Central only |
| Delaware | Personal Data Privacy Act, HB 380 | 2027-01-01 | Opt-in | Central only |
| California | Labor Code §§ 1580–1583, AB 1883 | 2027-01-01 | AI workplace tools may not collect employee neural data | Central and peripheral |
| Vermont | Data Privacy and Online Surveillance Act, S.71 | 2028-01-01 | Opt-in | Central only |

The federal MIND Act (S. 2925) is a study bill with no duties for companies. The Read the laws tab lists bills in other states that did not pass.

The AB 1883 quotes come from LegiScan's copy of the chaptered text, because the official California site blocks automated reads. The app marks them as unchecked.

## neural-consent.yaml

Put this file next to your dataset. Editors that use the YAML language server give completion from the JSON Schema in [`schema/neural-consent.schema.json`](schema/neural-consent.schema.json).

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/Sophie-S-Z/neuroconsent/main/schema/neural-consent.schema.json
neuroconsent: 1
dataset:
  name: Resting-state EEG from consumer headbands
  url: https://example.org/datasets/resting-eeg
  contact: privacy@example.org
signals: [eeg]                     # eeg, meg, ecog, intracortical, emg, peripheral-nerve, other-central, other-peripheral
participants:
  count: 412
  residence: [CA, CO, CT, other]   # CA, CO, CT, DE, MT, VT, other
  collected: { start: 2025-09-01, end: 2026-11-30 }
identifiability: pseudonymized     # identifiable, pseudonymized, deidentified
research:                          # optional: IRB or FDA human subjects research
  irb: "2025-114"
  institution: Example University
consent:
  type: opt-in                     # opt-in, opt-out, none
  form: https://example.org/datasets/resting-eeg/consent.pdf
  covers: [collection, research, redistribution]   # also commercial-use, third-party-transfer, sale, storage-outside-us
  withdrawal: privacy@example.org
sharing:
  license: CC-BY-NC-4.0
  sale: false
  third_parties: false
  storage_outside_us: false
```

The validator checks the schema first. Then it checks the file against each law for the states in `residence`:

- An opt-in state requires `consent.type: opt-in`. A sale requires `sale` in `consent.covers`.
- Connecticut, Delaware and Montana require a `consent.withdrawal` contact.
- Research and de-identified data are exempt in every state except Montana. California drops its research exemption when the data is sold.
- Colorado and Montana issues are warnings, because they depend on facts the file does not record.
- A law that is not in force yet gives a note.

The laws regulate processing, and keeping or sharing a dataset is processing. A dataset collected before a law started is still checked against it.

## GitHub Action

```yaml
name: NeuroConsent
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: Sophie-S-Z/neuroconsent@main
        with:
          path: neural-consent.yaml   # one or more paths, separated by spaces or new lines
```

The action fails on errors, marks each problem on its line in the pull request, and writes a table to the job summary.

## Command line

```sh
npx --yes github:Sophie-S-Z/neuroconsent path/to/neural-consent.yaml
```

With no path, it reads `neural-consent.yaml`. It exits with 1 when a file has an error or cannot be read, and with 2 on an unknown option.

## How the checks work

The product check is a rule engine in [`src/product.ts`](src/product.ts). Each state has its own rules for thresholds, exemptions and the kind of signal its definition covers. When a result depends on a fact the questions do not ask, the status is "Check with counsel" and the reason says why.

The policy review in [`src/policy.ts`](src/policy.ts) uses pattern matching. It does not understand the policy. It can miss unusual wording, and it can match a sentence that does not mean what the pattern expects. That is why it shows every sentence it matched.

All statute text is in [`src/laws.ts`](src/laws.ts). The research notes in [`research/`](research/) record where each quote was read and what was uncertain. A test fails if a quote in `src/laws.ts` does not match the notes.

## Development

```sh
npm install
npm run dev        # the app at http://localhost:5173
npm run check      # Biome lint and format, TypeScript, Vitest
npm run build      # the static site in site/
npm run smoke      # every tab in Chromium: console errors, overflow at 390 px, axe (after build)
npm run build:cli  # the action bundle in dist/cli.cjs (commit it)
npm run schema     # schema/neural-consent.schema.json (commit it)
```

CI fails when the committed bundle or schema is out of date.

To update a law, edit `src/laws.ts` and the notes in `research/`, change `CHECKED`, and run the tests.

## Open questions for counsel

A privacy lawyer has not reviewed these rules yet. These need an answer first:

- HIPAA covered entities. Colorado, California and Delaware exempt protected health information only. The tool says "Check with counsel" in Colorado and California but "Applies" in Delaware for the same facts. Connecticut and Vermont exempt covered entities as a whole, and the tool says "Does not apply". Montana exempts PHI only with separate consent, and the tool does not ask about it.
- The California research exemption "while you do not sell it". Which subsection says this, and does sharing also end it?
- Connecticut exemptions for nonprofits and universities after PA 25-113 and PA 26-64.

## License

The code is under the [PolyForm Noncommercial License 1.0.0](LICENSE). You may use, change and share it for research, teaching and other noncommercial purposes. Commercial use needs written permission from the author. The IBM Plex fonts keep their SIL Open Font License. Quoted statute text is public law.
