import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { calendarAttendance, holidayFor, holidaySource, holidayCatalogForYear } from "./holidays";
import { emptyData } from "./storage";
import { planMonth } from "./planner";
import { statistics } from "./statistics";
import { validDate } from "./dates";
import { HolidaysPage } from "../pages/HolidaysPage";
import { AttendanceEditor } from "../components/AttendanceEditor";
import { CalendarPage } from "../pages/CalendarPage";

// Isolate behavior tests from changes India Post publishes between refreshes.
vi.mock("../data/india-holidays.json", () => ({
  default: {
    source: {
      url: "https://www.indiapost.gov.in/holidays-list",
      circle: "Tamilnadu Circle",
    },
    catalogs: [
      {
        year: 2026,
        verifiedOn: "2026-12-31",
        holidays: [
          { date: "2026-01-26", name: "REPUBLIC DAY", type: "CH" },
          { date: "2026-11-08", name: "DIWALI (DEEPAVALI)", type: "CH" },
          { date: "2026-11-08", name: "Naraka Chaturdasi", type: "RH" },
        ],
      },
      {
        year: 2027,
        verifiedOn: "2027-01-01",
        holidays: [
          { date: "2027-01-01", name: "New year's Day", type: "RH" },
          { date: "2027-01-22", name: "Thai Poosam", type: "RH" },
        ],
      },
    ],
  },
}));

const year2027 = holidayCatalogForYear(2027)!;
const year2026 = holidayCatalogForYear(2026)!;
const newYear = "2027-01-01";

describe("India Post Tamil Nadu holidays", () => {
  it("looks up holidays by exact year and preserves their published category", () => {
    expect(holidaySource).toEqual({
      url: "https://www.indiapost.gov.in/holidays-list",
      circle: "Tamilnadu Circle",
    });
    expect(year2027.holidays.every(({ date }) => validDate(date) && date.startsWith("2027-"))).toBe(true);
    expect(holidayFor("2027-01-22")).toEqual({
      date: "2027-01-22",
      name: "Thai Poosam",
      type: "RH",
    });
    expect(holidayFor("2026-01-26")).toMatchObject({ name: "REPUBLIC DAY", type: "CH" });
    expect(holidayFor("1900-01-26")).toBeUndefined();
  });

  it("adds holidays without modifying personal attendance", () => {
    const data = emptyData();
    const original = JSON.stringify(data);
    expect(calendarAttendance(data)[newYear]).toMatchObject({
      status: "Holiday",
      notes: "New year's Day · Tamil Nadu postal circle",
    });
    expect(JSON.stringify(data)).toBe(original);
  });

  it("preserves personal attendance and restores the official holiday after clearing", () => {
    const data = emptyData();
    const holidays = statistics(data, "2027-01", newYear).Holiday;
    data.attendance[newYear] = {
      status: "WFO",
      phase: "completed",
      notes: "Worked during the holiday",
      updatedAt: "2027-01-01T12:00:00Z",
    };
    expect(calendarAttendance(data)[newYear]).toBe(data.attendance[newYear]);
    expect(statistics(data, "2027-01", newYear)).toMatchObject({ WFO: 1, Holiday: holidays - 1 });

    delete data.attendance[newYear];
    expect(calendarAttendance(data)[newYear].status).toBe("Holiday");
  });

  it("counts coinciding and manually marked holidays once per date", () => {
    const data = emptyData();
    const date = "2026-11-08";
    expect(holidayFor(date)?.name).toBe("DIWALI (DEEPAVALI) / Naraka Chaturdasi");
    const dates = new Set(year2026.holidays.filter(({ date }) => date.startsWith("2026-11")).map(({ date }) => date));
    expect(statistics(data, "2026-11", "2027-01-01").Holiday).toBe(dates.size);
    data.attendance[date] = {
      status: "Holiday",
      phase: "completed",
      notes: "Custom note",
      updatedAt: "2026-11-08T12:00:00Z",
    };
    expect(statistics(data, "2026-11", "2027-01-01").Holiday).toBe(dates.size);
  });

  it.each(["2026-01", "2026-11", "2027-01"])(
    "excludes listed holidays from %s suggestions",
    (month) => {
      const data = emptyData();
      data.settings.workingDays = [0, 1, 2, 3, 4, 5, 6];
      data.settings.maxPerWeek = 7;
      data.settings.preferredDays = [];
      data.settings.avoidConsecutive = false;
      data.settings.monthlyTarget = 31;
      const plan = planMonth(data, month, "2026-01-01");
      expect(plan.recommendations.length).toBeGreaterThan(0);
      expect(plan.recommendations.every((row) => !holidayFor(row.date))).toBe(true);
    },
  );

  it("does not offer WFH rescheduling on a listed holiday", () => {
    const data = emptyData();
    data.settings.protectWFH = false;
    data.attendance[newYear] = {
      status: "WFH",
      phase: "planned",
      notes: "Home",
      updatedAt: "2026-12-15T12:00:00Z",
    };
    expect(planMonth(data, "2027-01", newYear).reschedulable).not.toContain(newYear);
  });

  it("renders the current year, a single official source, and calendar shortcuts", async () => {
    const viewDate = vi.fn();
    const user = userEvent.setup();
    render(<HolidaysPage today={newYear} viewDate={viewDate} />);
    expect(screen.getByRole("heading", { name: "Tamil Nadu Holidays - 2027" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "India Post · Tamilnadu Circle" })).toHaveAttribute("href", holidaySource.url);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getAllByText("Restricted holiday").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "View Thai Poosam in calendar" }));
    expect(viewDate).toHaveBeenCalledWith("2027-01-22");
  });

  it("shows the source category and holiday name in the calendar", () => {
    render(
      <CalendarPage
        openTrains={vi.fn()}
        data={emptyData()}
        month="2027-01"
        today={newYear}
        selected={null}
        setMonth={vi.fn()}
        edit={vi.fn()}
        exportData={vi.fn()}
        importData={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", {
      name: /January 22, 2027, Restricted holiday, Thai Poosam/,
    })).toBeInTheDocument();
  });

  it("links to India Post from the holiday detail without offering to delete a built-in date", () => {
    render(<AttendanceEditor date={newYear} today={newYear} onSave={vi.fn()} onClose={vi.fn()} />);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("New year's Day")).toBeInTheDocument();
    expect(dialog.getByRole("link", { name: "India Post" })).toHaveAttribute("href", holidaySource.url);
    expect(dialog.queryByRole("button", { name: "Clear status" })).not.toBeInTheDocument();
  });

  it("labels a historical fallback when the current year's calendar is unavailable", () => {
    render(<HolidaysPage today={newYear} catalog={year2026} viewDate={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("2027 India Post Tamil Nadu list is still awaiting verification");
    expect(screen.getByRole("status")).toHaveTextContent("The dates below are for 2026");
  });
});
