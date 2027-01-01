import { format } from "date-fns";
import { localDate } from "../lib/dates";
import { trainTime } from "../lib/trains";
import type { CalendarBooking } from "../lib/calendarTrains";

export function CalendarBookingRows({
  bookings,
  openTrains,
  connected,
}: {
  bookings: CalendarBooking[];
  openTrains: (officeDate?: string, journeyId?: string) => void;
  connected: boolean | null;
}) {
  const labels = {
    pending: "Unbooked",
    booked: "Booked",
    needs_review: "Review dates",
    cancelled: "Cancelled",
  };

  return (
    <div className="calendar-booking-rows">
      {bookings.map((item) => (
        <article className="calendar-booking-row" key={item.journeyId}>
          <div className="split">
            <strong>{item.route}</strong>
            <span className={`train-status train-status-${item.status}`}>{labels[item.status]}</span>
          </div>
          <p className="calendar-booking-time">
            {item.leg === "outward" ? "Outward" : "Return"} · {format(localDate(item.journeyDate), "d MMM yyyy")}
          </p>
          <p className="calendar-booking-time">Booking · {trainTime(item.at)}</p>
          {item.status === "pending" && item.nextAt != null && (
            connected ? (
              <p className="calendar-train-help">Reminder · {trainTime(item.nextAt)}</p>
            ) : connected === false ? (
              <button className="text-button" onClick={() => openTrains()}>
                Connect Telegram for reminders
              </button>
            ) : (
              <p className="calendar-train-help">Check Telegram connection in Trains.</p>
            )
          )}
          <button className="button small" onClick={() => openTrains(item.officeDates[0], item.journeyId)}>
            View journey
          </button>
        </article>
      ))}
    </div>
  );
}
