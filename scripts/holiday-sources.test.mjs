import { describe, expect, it } from "vitest";
import { buildCatalog, indiaDate, indiaPost, mergeCatalog } from "./holiday-sources.mjs";

const officialTable = {
  heading: "Tamilnadu Circle Holidays - 2027",
  label: "Tamilnadu Circle holidays 2027",
  headers: ["HOLIDAY NAME", "DATE", "DAY", "TYPE", "OFFICE"],
  count: 2,
  rows: [
    ["New year's Day", "01-January-2027", "Friday", "RH", "Admin, Operational"],
    ["Makar Sankranti", "14-January-2027", "Thursday", "RH", "Admin, Operational"],
  ],
};

const catalog = () => buildCatalog(2027, officialTable, "2027-01-01");
const document = (catalogs = []) => ({ schemaVersion: 2, source: indiaPost, catalogs });

describe("India Post Tamilnadu Circle holiday refresh", () => {
  it("rolls over at midnight in India and adds a verified new year alongside the previous one", () => {
    expect(indiaDate(new Date("2027-12-31T18:29:59Z"))).toBe("2027-12-31");
    const today = indiaDate(new Date("2027-12-31T18:30:00Z"));
    const year = Number(today.slice(0, 4));
    const next = buildCatalog(year, {
      ...officialTable,
      heading: "Tamilnadu Circle Holidays - 2028",
      label: "Tamilnadu Circle holidays 2028",
      count: 1,
      rows: [["Example holiday", "29-February-2028", "Tuesday", "CH", "Admin"]],
    }, today);
    expect(mergeCatalog(document([catalog()]), next).catalogs).toEqual([
      catalog(), {
        year: 2028,
        verifiedOn: "2028-01-01",
        holidays: [{ date: "2028-02-29", name: "Example holiday", type: "CH" }],
      },
    ]);
  });
  it("retains official dates, names, and category", () => {
    expect(catalog().holidays).toEqual([
      { date: "2027-01-01", name: "New year's Day", type: "RH" },
      { date: "2027-01-14", name: "Makar Sankranti", type: "RH" },
    ]);
  });

  it.each([
    ["another postal circle", { heading: "Tamilnadu Circle Holidays - 2027", label: "Kerala Circle holidays 2027" }],
    ["another year", { heading: "Tamilnadu Circle Holidays - 2026" }],
    ["an empty table", { rows: [] }],
    ["a partial result", { count: 3 }],
    ["a missing column", { headers: officialTable.headers.slice(0, -1) }],
    ["an incomplete row", { count: 1, rows: [officialTable.rows[0].slice(0, -1)] }],
    ["a wrong year in the rows", { count: 1, rows: [["Test", "01-January-2026", "Thursday", "RH", "Admin"]] }],
    ["an impossible date", { count: 1, rows: [["Test", "29-February-2027", "Monday", "RH", "Admin"]] }],
    ["a wrong weekday", { count: 1, rows: [["Test", "01-January-2027", "Thursday", "RH", "Admin"]] }],
    ["an unexpected category", { count: 1, rows: [["Test", "01-January-2027", "Friday", "Other", "Admin"]] }],
  ])("rejects %s", (_, change) => {
    expect(() => buildCatalog(2027, { ...officialTable, ...change }, "2027-01-01")).toThrow();
  });

  it("deduplicates repeated office rows and keeps distinct observances on the same date", () => {
    const [first, second] = officialTable.rows;
    const table = {
      ...officialTable,
      count: 4,
      rows: [second, first, [...first.slice(0, 4), "Operational"], [
        "Another holiday", "01-January-2027", "Friday", "CH", "Admin",
      ]],
    };
    expect(buildCatalog(2027, table, "2027-01-01").holidays).toEqual([
      { date: "2027-01-01", name: "Another holiday", type: "CH" },
      { date: "2027-01-01", name: "New year's Day", type: "RH" },
      { date: "2027-01-14", name: "Makar Sankranti", type: "RH" },
    ]);
  });

  it("preserves verified years and does not rewrite unchanged dates on a later run", () => {
    const old = { year: 2026, verifiedOn: "2026-12-31", holidays: [] };
    const merged = mergeCatalog(document([old]), catalog());
    expect(merged.catalogs).toEqual([old, catalog()]);
    expect(mergeCatalog(merged, { ...catalog(), verifiedOn: "2027-01-08" })).toBe(merged);
    const edited = { ...catalog(), holidays: catalog().holidays.slice(1) };
    expect(mergeCatalog(merged, edited).catalogs).toEqual([old, edited]);
  });

  it("requires historical catalogs to have the same region and source", () => {
    expect(() => mergeCatalog({ ...document(), source: { ...indiaPost, circle: "Kerala Circle" } }, catalog())).toThrow();
  });
});
