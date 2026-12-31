// Opens each tab of the built site at phone and desktop width, in light and dark mode.
// Fails on console errors, sideways scrolling or serious axe issues. Run `npm run build` first.
import axe from "axe-core";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { port: 4174, strictPort: true } });
const url = "http://localhost:4174/";
const browser = await chromium.launch();
const problems: string[] = [];

for (const colorScheme of ["light", "dark"] as const)
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    for (const tab of ["product", "policy", "dataset", "laws"]) {
      await page.goto(`${url}#${tab}`);
      await page.locator("main").waitFor();
      const where = `${tab} ${width}px ${colorScheme}`;
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      if (scrollWidth > width) problems.push(`${where}: page is ${scrollWidth}px wide`);
      await page.addScriptTag({ content: axe.source });
      const serious: string[] = await page.evaluate(async () => {
        // Runs in the page, where `axe` is the global the script tag added.
        const { violations } = await axe.run({
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        });
        return violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => v.id);
      });
      for (const id of serious) problems.push(`${where}: axe ${id}`);
      for (const e of errors.splice(0)) problems.push(`${where}: console ${e}`);
    }
    await page.close();
  }

await browser.close();
await new Promise((done) => server.httpServer.close(done));
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Smoke test passed: 4 tabs, 2 widths, 2 color schemes.");
