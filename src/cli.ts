#!/usr/bin/env node
import { appendFileSync, readFileSync, statSync } from "node:fs";
import { CHECKED, lawById } from "./laws.ts";
import { type Issue, validate } from "./manifest.ts";
import { today } from "./product.ts";

const USAGE = `Usage: neuroconsent [file ...]

Checks neural-consent.yaml files against US state neural data laws.
With no file, it reads neural-consent.yaml. Exits 1 when a file has an error or
cannot be read, and 2 on an unknown option.
This is not legal advice.`;

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
  console.log(USAGE);
  process.exit(0);
}
const unknown = args.find((a) => a.startsWith("-"));
if (unknown) {
  console.error(`Unknown option: ${unknown}\n\n${USAGE}`);
  process.exit(2);
}

const gha = process.env.GITHUB_ACTIONS === "true";
const files = args.length
  ? args
  : (process.env.INPUT_PATH || "neural-consent.yaml").split(/\s+/).filter(Boolean);
const asOf = today();
const summary: string[] = [];
let failed = false;

const state = (i: Issue) => (i.law ? `${lawById(i.law).stateName}: ` : "");
// GitHub workflow commands need %, CR and LF escaped.
const esc = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escProp = (s: string) => esc(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
const detail = (i: Issue) => `${i.path ? `${i.path}: ` : ""}${i.message}`;
const text = (i: Issue) => `${state(i)}${detail(i)}`;

for (const file of files) {
  let source: string;
  try {
    if (!statSync(file).isFile()) throw new Error("not a file");
    source = readFileSync(file, "utf8");
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    const reason = code === "ENOENT" ? "no such file" : (e as Error).message;
    const message = `${file}: ${reason}`;
    console.log(gha ? `::error title=NeuroConsent::${esc(message)}` : message);
    summary.push(`### ${message}`, "");
    failed = true;
    continue;
  }
  const { issues } = validate(source, asOf);
  const errors = issues.filter((i) => i.level === "error").length;
  failed ||= errors > 0;

  for (const i of issues) {
    const where = `${file}${i.line ? `:${i.line}` : ""}`;
    if (gha) {
      const kind = i.level === "info" ? "notice" : i.level;
      console.log(
        `::${kind} file=${escProp(file)},line=${i.line ?? 1},title=NeuroConsent::${esc(text(i))}`,
      );
    } else {
      console.log(`${where}  ${i.level.padEnd(7)} ${text(i)}`);
    }
  }
  const verdict = errors ? `${errors} error${errors === 1 ? "" : "s"}` : "passed";
  console.log(`${file}: ${verdict}, checked against laws in force on ${asOf}.`);
  summary.push(
    `### ${file}: ${verdict}`,
    "",
    ...(issues.length
      ? ["| Level | Line | Law | Message |", "| --- | --- | --- | --- |"].concat(
          issues.map(
            (i) =>
              `| ${i.level} | ${i.line ?? ""} | ${i.law ? lawById(i.law).stateName : ""} | ${detail(i).replace(/\|/g, "\\|")} |`,
          ),
        )
      : ["No issues."]),
    "",
  );
}

if (gha && process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## NeuroConsent\n\n${summary.join("\n")}\nNot legal advice. Laws as checked on ${CHECKED}.\n`,
  );
process.exit(failed ? 1 : 0);
