/* global process, console, URL */
import { readFile, writeFile, rename, rm, appendFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { chromium } from "playwright";
import {
  buildCatalog,
  holidayHeading,
  holidayTable,
  indiaDate,
  indiaPost,
  mergeCatalog,
} from "./holiday-sources.mjs";

const dataPath = fileURLToPath(new URL("../src/data/india-holidays.json", import.meta.url));
const { values } = parseArgs({
  options: {
    year: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});
const today = indiaDate(new Date());
const year = Number(values.year || today.slice(0, 4));
if (!Number.isInteger(year) || year < 2026 || year > 9998)
  throw new Error("Year must be an integer from 2026 to 9998.");

async function browseOfficialTable() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale: "en-IN", timezoneId: "Asia/Kolkata" });
    page.setDefaultTimeout(30_000);
    // The holiday table needs the site's scripts, not its images or fonts.
    await page.route("**/*", (route) =>
      ["image", "font", "media"].includes(route.request().resourceType())
        ? route.abort()
        : route.continue(),
    );
    const response = await page.goto(indiaPost.url, { waitUntil: "domcontentloaded" });
    if (!response?.ok() || new URL(page.url()).origin !== new URL(indiaPost.url).origin)
      throw new Error(`India Post holiday page returned HTTP ${response?.status() ?? "unknown"} or redirected away.`);

    const main = page.getByRole("main");
    const yearControl = main.getByRole("combobox").filter({ hasText: /^\d{4}$/ });
    if ((await yearControl.innerText()).trim() !== String(year)) {
      await yearControl.click();
      const yearOptions = main.getByRole("option");
      await yearOptions.first().waitFor();
      const option = yearOptions.filter({ hasText: new RegExp(`^${year}$`) });
      if (!(await option.count())) {
        const available = await yearOptions.allTextContents();
        if (!available.every((text) => /^\d{4}$/.test(text.trim())))
          throw new Error("India Post's year selector has changed.");
        return undefined;
      }
      await option.click();
      await main.getByRole("heading", { name: new RegExp(` Holidays - ${year}$`) }).waitFor();
    }
    await page.getByRole("button", { name: indiaPost.circle, exact: true }).click();
    const heading = page.getByRole("heading", { name: holidayHeading(year), exact: true });
    const table = main.locator(`table[aria-label="${holidayTable(year)}"]`);
    await heading.waitFor();
    await table.locator('td[data-column-key="date"]').filter({
      hasText: new RegExp(`-${year}$`),
    }).first().waitFor({ state: "attached" });

    return {
      heading: (await heading.innerText()).trim(),
      count: Number.parseInt(await main.getByText(/^\d+ holidays? found$/i).innerText(), 10),
      ...await table.evaluate((element) => ({
        label: element.getAttribute("aria-label"),
        headers: Array.from(element.tHead.rows[0].cells, (cell) => cell.textContent.trim()),
        rows: Array.from(element.tBodies[0].rows, (row) =>
          Array.from(row.cells, (cell) => cell.textContent.replace(/\s+/g, " ").trim()),
        ),
      })),
    };
  } finally {
    await browser.close();
  }
}

async function readOfficialTable() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await browseOfficialTable();
    } catch (error) {
      if (attempt === 3) throw error;
      console.warn(`India Post browser attempt ${attempt} failed. Retrying: ${error.message}`);
      await setTimeout(attempt * 5000);
    }
  }
}

async function report(status, message, changed = false) {
  console.log(message);
  if (process.env.GITHUB_OUTPUT)
    await appendFile(process.env.GITHUB_OUTPUT, `changed=${changed}\nyear=${year}\nstatus=${status}\n`);
  if (process.env.GITHUB_STEP_SUMMARY)
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      `## Tamil Nadu holiday refresh for ${year}\n\n${message}\n\n[India Post's Tamilnadu Circle list](${indiaPost.url})\n`,
    );
}

try {
  const table = await readOfficialTable();
  if (!table) {
    await report("not-published", `India Post does not list ${year} yet. The refresh will retry on its next scheduled run.`);
  } else {
    const document = JSON.parse(await readFile(dataPath, "utf8"));
    const catalog = buildCatalog(year, table, today);
    const updated = mergeCatalog(document, catalog);
    const changed = updated !== document;
    const dryRun = values["dry-run"];
    if (!dryRun && changed) {
      const temporary = `${dataPath}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, `${JSON.stringify(updated, null, 2)}\n`, { flag: "wx" });
        await rename(temporary, dataPath);
      } finally {
        await rm(temporary, { force: true });
      }
    }
    const result = changed ? (dryRun ? "An update is available." : "Catalog updated.") : "Catalog is up to date.";
    await report(
      dryRun ? "dry-run" : "verified",
      `Verified ${catalog.holidays.length} India Post Tamilnadu Circle holidays for ${year}. ${result}`,
      changed && !dryRun,
    );
  }
} catch (error) {
  await report("failed", "India Post's Tamilnadu Circle holiday list could not be verified. The catalog was not updated.");
  throw error;
}
