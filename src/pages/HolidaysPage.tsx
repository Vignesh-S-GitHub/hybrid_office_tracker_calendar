import { format } from "date-fns";
import { ArrowRight } from "lucide-react";
import {
  activeHolidayCatalog,
  holidaySource,
  holidayTypeLabel,
  type HolidayCatalog,
} from "../lib/holidays";
import { localDate } from "../lib/dates";

export function HolidaysPage({
  today,
  viewDate,
  catalog = activeHolidayCatalog(today),
}: {
  today: string;
  viewDate: (date: string) => void;
  catalog?: HolidayCatalog;
}) {
  const { year, holidays, verifiedOn } = catalog;
  return (
    <section
      className="card holidays-card"
      aria-label={`Tamil Nadu Holidays - ${year}`}
    >
      <div className="holiday-page-heading">
        <div>
          <h2 aria-label={`Tamil Nadu Holidays - ${year}`}>Tamil Nadu Holidays</h2>
          <p className="muted small-text">{holidays.length} listed holidays</p>
        </div>
        <span className="pill holiday-year">{year}</span>
      </div>
      {year !== Number(today.slice(0, 4)) && (
        <div className="notice holiday-date-note" role="status">
          The {today.slice(0, 4)} India Post Tamil Nadu list is still awaiting verification.
          The dates below are for {year}.
        </div>
      )}
      <div className="holiday-list" role="region" aria-label="Verified holiday dates" tabIndex={0}>
        {holidays.map((holiday) => (
          <div
            className={`holiday-row ${holiday.date < today ? "past-holiday" : ""}`}
            key={`${holiday.date}-${holiday.name}-${holiday.type}`}
          >
            <div className="holiday-date-tile">
              <strong>{format(localDate(holiday.date), "dd")}</strong>
              <span>{format(localDate(holiday.date), "MMM")}</span>
            </div>
            <div className="holiday-description">
              <h3>{holiday.name}</h3>
              <p>{format(localDate(holiday.date), "EEEE, d MMMM yyyy")}</p>
              <small>{holidayTypeLabel(holiday.type)}</small>
            </div>
            <span className="pill holiday-timing">
              {holiday.date < today
                ? "Past"
                : holiday.date === today
                  ? "Today"
                  : "Upcoming"}
            </span>
            <button
              className="icon-button"
              aria-label={`View ${holiday.name} in calendar`}
              title="View in calendar"
              onClick={() => viewDate(holiday.date)}
            >
              <ArrowRight size={17} />
            </button>
          </div>
        ))}
      </div>
      <p className="holiday-sources-footer">
        <a href={holidaySource.url} target="_blank" rel="noreferrer">
          India Post · {holidaySource.circle}
        </a>
      </p>
      <details className="holiday-details">
        <summary>About these dates</summary>
        <p className="holiday-scope">
          This list follows India Post’s Tamil Nadu postal circle. Restricted
          holidays may depend on your employer’s leave policy.
        </p>
        <p className="holiday-scope">
          These dates appear automatically in your calendar and are excluded from
          Smart WFO suggestions.
        </p>
        <p className="holiday-verified muted small-text">Updated {format(localDate(verifiedOn), "d MMM yyyy")}</p>
      </details>
    </section>
  );
}
