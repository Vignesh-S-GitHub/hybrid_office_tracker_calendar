import type { TrackerData } from "../types";
import { indiaToday, shiftDate, type TrainReminder } from "./trains";

export interface CalendarBooking {
  date: string;
  at: number;
  journeyDate: string;
  leg: TrainReminder["leg"];
  officeDates: string[];
  journeyId: string;
  status: TrainReminder["status"];
  route: string;
  nextAt: number | null;
}

export function visitTravelDates(dates: string[], today: string) {
  const outward = shiftDate(dates[0], -1);
  return {
    outward: outward < today ? today : outward,
    returning: dates.at(-1)!,
  };
}

export function calendarTrainBookings(
  data: TrackerData,
  reminders: TrainReminder[],
): CalendarBooking[] {
  return reminders.filter((item) => item.status !== "cancelled").map((item) => ({
    date: indiaToday(item.bookingAt),
    at: item.bookingAt,
    journeyDate: item.journeyDate,
    leg: item.leg,
    officeDates: item.officeDates,
    journeyId: item.id,
    status: item.status === "pending" && !item.officeDates.every(
      (date) => data.attendance[date]?.status === "WFO" &&
        data.attendance[date]?.phase === "planned",
    ) ? "needs_review" : item.status,
    route: `${item.from} → ${item.to}`,
    nextAt: item.nextAt,
  }));
}
