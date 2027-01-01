import { describe, expect, it } from "vitest";
import {
  activeHolidayCatalog,
  calendarAttendance,
  holidayCatalogForYear,
  holidayFor,
  holidaySource,
} from "./holidays";
import { emptyData } from "./storage";

describe("published year rollover", () => {
  it("activates the new catalog in January and preserves the previous year's dates", () => {
    expect(holidaySource.circle).toBe("Tamilnadu Circle");
    for (const [today, year] of [["2026-12-31", 2026], ["2027-01-01", 2027]] as const) {
      const catalog = holidayCatalogForYear(year)!;
      expect(activeHolidayCatalog(today)).toBe(catalog);
      expect(catalog.holidays.every(({ date }) => date.startsWith(`${year}-`))).toBe(true);
      const [first] = catalog.holidays;
      expect(calendarAttendance(emptyData())[first.date].status).toBe("Holiday");
    }
  });

  it("does not apply any prior-year holidays to a year without verified data", () => {
    expect(activeHolidayCatalog("2099-01-01").year).toBeLessThan(2099);
    expect(holidayFor("2099-01-01")).toBeUndefined();
    expect(calendarAttendance(emptyData())["2099-01-01"]).toBeUndefined();
  });
});
