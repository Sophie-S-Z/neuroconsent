import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXAMPLE } from "../src/manifest.ts";

// Runs the committed bundle, which is what the action and npx run.
const run = (args: string[], env: Record<string, string> = {}) =>
  spawnSync(process.execPath, ["dist/cli.cjs", ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, ...env },
  });

const dir = mkdtempSync(join(tmpdir(), "neuroconsent-"));
const bad = join(dir, "a,b.yaml");
writeFileSync(
  bad,
  EXAMPLE.replace("[CA, CO, CT, other]", "[CT]").replace("type: opt-in", "type: opt-out"),
);

describe("cli", () => {
  it("passes the example", () => {
    const r = run(["examples/neural-consent.yaml"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("examples/neural-consent.yaml: passed");
  });

  it("prints usage for --help", () => {
    const r = run(["--help"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^Usage: neuroconsent/);
  });

  it("rejects unknown options", () => {
    const r = run(["--version"]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("Unknown option: --version");
    expect(r.stderr).toContain("Usage: neuroconsent");
  });

  it("says when a path is not a file", () => {
    const r = run([dir]);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`${dir}: not a file`);
  });

  it("fails on a missing file", () => {
    const r = run(["nope.yaml"]);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("nope.yaml: no such file");
  });

  it("writes escaped annotations and a step summary in GitHub Actions", () => {
    const summary = join(dir, "summary.md");
    writeFileSync(summary, "");
    const r = run([bad, "nope.yaml"], { GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: summary });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`::error file=${bad.replace(",", "%2C")},line=`);
    expect(r.stdout).toContain("::error title=NeuroConsent::nope.yaml: no such file");
    const md = readFileSync(summary, "utf8");
    expect(md).toContain(`### ${bad}: 1 error`);
    expect(md).toContain("| error |");
    expect(md).toContain("### nope.yaml: no such file");
  });
});
