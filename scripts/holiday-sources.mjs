export const indiaPost = {
  url: "https://www.indiapost.gov.in/holidays-list",
  circle: "Tamilnadu Circle",
};

const months = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const weekdays = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];

export const holidayHeading = (year) => `${indiaPost.circle} Holidays - ${year}`;
export const holidayTable = (year) => `${indiaPost.circle} holidays ${year}`;
export const indiaDate = (instant) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(instant);

function postalDate(text, year) {
  const match = /^(\d{1,2})-([a-z]+)-(\d{4})$/i.exec(text);
  if (!match || Number(match[3]) !== year)
    throw new Error(`Invalid India Post date for ${year}: ${text}`);

  const month = months.indexOf(match[2].toLowerCase()) + 1;
  const date = `${year}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!month || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date)
    throw new Error(`Invalid India Post date for ${year}: ${text}`);
  return { date, weekday: weekdays[parsed.getUTCDay()] };
}

export function buildCatalog(year, table, verifiedOn) {
  if (table.heading !== holidayHeading(year) || table.label !== holidayTable(year))
    throw new Error(`Expected India Post's ${holidayHeading(year)} table.`);
  const { headers, rows } = table;
  if (headers.join("|") !== "HOLIDAY NAME|DATE|DAY|TYPE|OFFICE" ||
      rows.length === 0 || rows.length > 366 || rows.length !== table.count)
    throw new Error("India Post holiday table is empty, incomplete, or has a different layout.");

  const unique = new Map();
  for (const row of rows) {
    if (row.length !== headers.length)
      throw new Error("Incomplete India Post holiday row.");
    const [name, publishedDate, publishedWeekday, type, office] = row;
    const { date, weekday } = postalDate(publishedDate, year);
    if (!name || name.length > 200 || weekday !== publishedWeekday ||
        !["RH", "CH"].includes(type) || !office)
      throw new Error(`Invalid India Post holiday entry for ${date}: ${name}`);
    // A holiday may appear twice for different offices within the circle.
    // Keep distinct observances on the same date.
    unique.set(JSON.stringify([date, name, type]), { date, name, type });
  }
  const holidays = [...unique.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name) || a.type.localeCompare(b.type),
  );
  return { year, verifiedOn, holidays };
}

export function mergeCatalog(document, catalog) {
  if (document.schemaVersion !== 2 ||
      document.source?.url !== indiaPost.url ||
      document.source?.circle !== indiaPost.circle ||
      !Array.isArray(document.catalogs))
    throw new Error("Expected a Tamilnadu Circle catalog file.");

  const previous = document.catalogs.find((entry) => entry.year === catalog.year);
  if (previous && JSON.stringify(previous.holidays) === JSON.stringify(catalog.holidays))
    return document;

  return {
    ...document,
    catalogs: [
      ...document.catalogs.filter((entry) => entry.year !== catalog.year),
      catalog,
    ].sort((a, b) => a.year - b.year),
  };
}
