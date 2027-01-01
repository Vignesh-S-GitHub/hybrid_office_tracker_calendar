import { useState } from "react";
import { format, isWeekend } from "date-fns";
import { CalendarClock, Clock3, Plus, TrainFront } from "lucide-react";
import { calendarTrainBookings } from "../lib/calendarTrains";
import { guestTrainSnapshot, type TrainSnapshot } from "../hooks/useCalendarTrains";
import { CalendarBookingRows } from "../components/CalendarTrainBooking";
import { Modal, MonthControls, StatCards, TargetProgress } from "../components/ui";
import type { TrackerData } from "../types";
import { calendarDays, dateKey, localDate } from "../lib/dates";
import { statistics } from "../lib/statistics";
import { statusInfo, statuses } from "../lib/status";
import { calendarAttendance, holidayFor, holidayTypeLabel } from "../lib/holidays";

export function CalendarPage({
  data,
  month,
  today,
  selected,
  setMonth,
  edit,
  saved = guestTrainSnapshot,
  openTrains,
}: {
  data: TrackerData;
  month: string;
  today: string;
  setMonth: (month: string) => void;
  selected: string | null;
  edit: (date: string) => void;
  saved?: TrainSnapshot;
  openTrains: (officeDate?: string, journeyId?: string) => void;
}) {
  const bookings = calendarTrainBookings(data, saved.reminders);
  const [trainDate, setTrainDate] = useState<string | null>(null);
  const dateBookings = trainDate
    ? bookings.filter((item) => item.date === trainDate || item.journeyDate === trainDate)
    : [];
  const stats = statistics(data, month, today);
  const monthName = format(localDate(month), "MMMM yyyy");
  const attendance = calendarAttendance(data);
  const days = calendarDays(month, data.settings.weekStartsOn).filter(
    (day) => data.settings.showWeekends || !isWeekend(day),
  );
  const weekdays = data.settings.weekStartsOn === 0
    ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const visibleWeekdays = weekdays.filter(
    (day) => data.settings.showWeekends || (day !== "Sun" && day !== "Sat"),
  );
  const visibleDates = new Set(days.map(dateKey));
  const bookingDates = new Set(bookings.map((item) => item.date));
  const journeyDates = new Set(bookings.map((item) => item.journeyDate));
  return (
    <div className="calendar-layout">
      <section className="card calendar-card" aria-label="Attendance calendar">
        <MonthControls month={month} onChange={setMonth} today={today} />
        <div
          key={month}
          className="calendar-grid"
          style={{ gridTemplateColumns: `repeat(${visibleWeekdays.length}, minmax(0, 1fr))` }}
        >
          {visibleWeekdays.map((day) => (
            <div className="weekday" key={day}>{day}</div>
          ))}
          {days.map((day) => {
            const date = dateKey(day);
            const record = attendance[date];
            const holiday = holidayFor(date);
            const bookingDay = bookingDates.has(date);
            const journeyDay = journeyDates.has(date);
            const planned = record?.phase === "planned";
            const status = record && statusInfo[record.status];
            const statusLabel = record?.status === "Holiday" && holiday
              ? holidayTypeLabel(holiday.type)
              : status?.label ?? "No entry";
            const label = [
              format(day, "MMMM d, yyyy"),
              statusLabel + (planned ? ", planned" : ""),
              holiday?.name,
              bookingDay && "Train booking",
              journeyDay && "Train journey",
            ].filter(Boolean).join(", ");
            const className = [
              "calendar-cell", !date.startsWith(month) && "outside",
              isWeekend(day) && "weekend", status?.className, planned && "planned",
              date === today && "today", date === selected && "selected",
              (bookingDay || journeyDay) && "has-train",
            ].filter(Boolean).join(" ");
            return (
              <button
                key={date}
                aria-label={label}
                aria-current={date === today ? "date" : undefined}
                title={record?.notes || label}
                className={className}
                onClick={() => bookingDay || journeyDay ? setTrainDate(date) : edit(date)}
              >
                <span className="day-number">
                  <span className="calendar-date-label">{format(day, "d")}</span>
                </span>
                <span className="date-indicators" aria-hidden="true">
                  {status && <status.Icon className={`attendance-key ${status.className}`} />}
                  {planned && <Clock3 />}
                  {bookingDay && <CalendarClock />}
                  {journeyDay && <TrainFront />}
                </span>
                {record && (
                  <span className="cell-caption">
                    {holiday && !data.attendance[date] ? holiday.name : record.status}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="legend" aria-label="Calendar key">
          {statuses.map((status) => {
            const { Icon, className } = statusInfo[status];
            return <span key={status}><Icon className={`attendance-key ${className}`} aria-hidden="true" />{status}</span>;
          })}
          {[...visibleDates].some((date) => attendance[date]?.phase === "planned") && (
            <span><Clock3 aria-hidden="true" /> Planned</span>
          )}
          {[...bookingDates].some((date) => visibleDates.has(date)) && (
            <span><CalendarClock aria-hidden="true" /> Booking opens</span>
          )}
          {[...journeyDates].some((date) => visibleDates.has(date)) && (
            <span><TrainFront aria-hidden="true" /> Train journey</span>
          )}
        </div>
      </section>
      <aside className="card summary-card" aria-labelledby="month-summary">
        <h2 id="month-summary">{monthName} summary</h2>
        <StatCards stats={stats} />
        <TargetProgress stats={stats} />
        {stats.plannedWFH > 0 && <p className="small-text muted">{stats.plannedWFH} planned WFH</p>}
        <button
          className="button primary full mark-button"
          onClick={() => edit(today.startsWith(month) ? today : `${month}-01`)}
        >
          <Plus size={18} aria-hidden="true" /> Mark a day
        </button>
      </aside>
      {trainDate && (
        <Modal
          title={`Train dates · ${format(localDate(trainDate), "d MMM yyyy")}`}
          onClose={() => setTrainDate(null)}
        >
          <CalendarBookingRows bookings={dateBookings} connected={saved.connected} openTrains={openTrains} />
          {dateBookings.length === 0 && <p>No saved journeys for this date.</p>}
          <button className="button full" onClick={() => { edit(trainDate); setTrainDate(null); }}>
            Mark attendance
          </button>
        </Modal>
      )}
    </div>
  );
}
