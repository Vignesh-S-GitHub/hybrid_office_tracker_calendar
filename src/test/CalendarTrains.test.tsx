import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { CalendarPage } from "../pages/CalendarPage";
import { emptyData } from "../lib/storage";
import { TrackerStore } from "../lib/sync";
import { bookingAt, type TrainReminder } from "../lib/trains";
import { useCalendarTrains } from "../hooks/useCalendarTrains";

const dataWithVisit = () => {
  const data = emptyData();
  for (const date of ["2026-12-10", "2026-12-11"])
    data.attendance[date] = {
      status: "WFO",
      phase: "planned",
      notes: "",
      updatedAt: "2026-10-19T10:00:00Z",
    };
  return data;
};
const input = {
  from: "Chennai",
  to: "Bengaluru",
  journeyDate: "2026-12-09",
  leg: "outward" as const,
  advanceDays: 45,
  originOffset: 1,
  bookingTime: "09:00",
  followup: true,
  officeDates: ["2026-12-10", "2026-12-11"],
};
const reminder: TrainReminder = {
  ...input,
  id: "saved-journey",
  revision: 1,
  status: "pending",
  bookingAt: bookingAt(input),
  nextAt: Date.parse("2026-10-24T03:25:00Z"),
  lastSent: null,
  deliveryError: null,
};
function CalendarFixture({
  account,
  userId = null,
  month = "2026-10",
  openTrains = vi.fn(),
  edit = vi.fn(),
}: {
  account: TrackerStore;
  userId?: string | null;
  month?: string;
  openTrains?: (date?: string, id?: string) => void;
  edit?: (date: string) => void;
}) {
  const [current, setMonth] = useState(month);
  const saved = useCalendarTrains(account, userId);
  return (
    <CalendarPage
      data={dataWithVisit()}
      month={current}
      today="2026-10-19"
      selected={null}
      saved={saved}
      openTrains={openTrains}
      setMonth={setMonth}
      edit={edit}
    />
  );
}
describe("Calendar to train reminders", () => {
  it("keeps unsaved travel estimates off the calendar and still lets guests mark attendance", async () => {
    const account = new TrackerStore();
    const request = vi.spyOn(account, "request");
    const edit = vi.fn();
    render(<CalendarFixture account={account} edit={edit} />);
    await userEvent.setup().click(screen.getByRole("button", { name: /October 10, 2026,/ }));
    expect(edit).toHaveBeenCalledWith("2026-10-10");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });
  it("shows the actual journey date in its travel month and keeps attendance available", async () => {
    const account = new TrackerStore();
    vi.spyOn(account, "request").mockImplementation(async (path: string) =>
      path === "/api/telegram/status"
        ? { configured: true, connected: true, blocked: false }
        : { reminders: [reminder] },
    );
    const edit = vi.fn();
    render(<CalendarFixture account={account} userId="one" month="2026-12" edit={edit} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /December 9, 2026,.*Train journey/ }));
    expect(within(screen.getByRole("dialog")).getByText("Chennai → Bengaluru")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Mark attendance" }));
    expect(edit).toHaveBeenCalledWith("2026-12-09");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("shows the actual saved booking date and links to the existing reminder", async () => {
    const account = new TrackerStore(),
      request = vi.fn(async (path: string) =>
        path === "/api/telegram/status"
          ? { configured: true, connected: true, blocked: false }
          : { reminders: [reminder] },
      ),
      openTrains = vi.fn();
    vi.spyOn(account, "request").mockImplementation(request);
    render(
      <CalendarFixture
        account={account}
        userId="one"
        openTrains={openTrains}
      />,
    );
    await userEvent.setup().click(
      await screen.findByRole("button", {
        name: /October 24, 2026,.*Train booking/,
      }),
    );
    expect(
      within(screen.getByRole("dialog")).getByText(/Reminder ·.*08:55/),
    ).toBeVisible();
    await userEvent.setup().click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "View journey",
      }),
    );
    expect(openTrains).toHaveBeenCalledWith("2026-12-10", "saved-journey");
    expect(request).toHaveBeenCalledWith("/api/train-reminders");
  });
  it("keeps attendance usable if saved journeys cannot load", async () => {
    const account = new TrackerStore();
    const failed = vi.spyOn(account, "request").mockRejectedValue(new Error("offline"));
    const edit = vi.fn();
    render(<CalendarFixture account={account} userId="one" edit={edit} />);
    await waitFor(() => expect(failed).toHaveBeenCalledWith("/api/train-reminders"));
    await userEvent.setup().click(screen.getByRole("button", { name: /October 10, 2026,/ }));
    expect(edit).toHaveBeenCalledWith("2026-10-10");
    expect(screen.queryByRole("button", { name: /Train booking estimate/ })).not.toBeInTheDocument();
  });
  it("offers Telegram connection instead of claiming a paused notification will arrive", async () => {
    const account = new TrackerStore(),
      openTrains = vi.fn();
    const request = vi.fn(async (path: string) =>
      path === "/api/telegram/status"
        ? { configured: true, connected: false, blocked: false }
        : { reminders: [reminder] },
    );
    vi.spyOn(account, "request").mockImplementation(request);
    render(
      <CalendarFixture
        account={account}
        userId="one"
        openTrains={openTrains}
      />,
    );
    await userEvent.setup().click(await screen.findByRole("button", {
      name: /October 24, 2026,.*Train booking/,
    }));
    await userEvent
      .setup()
      .click(
        await screen.findByRole("button", {
          name: "Connect Telegram for reminders",
        }),
      );
    expect(openTrains).toHaveBeenCalledWith();
    expect(screen.queryByText(/Reminder ·.*08:55/)).not.toBeInTheDocument();
  });
  it("retains saved booking dates if only Telegram status fails", async () => {
    const account = new TrackerStore();
    const request = vi.fn((path: string) =>
      path === "/api/telegram/status"
        ? Promise.reject(new Error("status unavailable"))
        : Promise.resolve({ reminders: [reminder] }),
    );
    vi.spyOn(account, "request").mockImplementation(request);
    render(<CalendarFixture account={account} userId="one" />);
    await userEvent.setup().click(await screen.findByRole("button", { name: /October 24, 2026,.*Train booking/ }));
    expect(
      screen.queryByText(/Saved train reminders are unavailable/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Check Telegram connection in Trains."),
    ).toBeVisible();
  });
  it("discards a delayed response after an account switch", async () => {
    const account = new TrackerStore();
    let finishFirst: (value: { reminders: TrainReminder[] }) => void = () => {};
    const first = new Promise<{ reminders: TrainReminder[] }>((resolve) => {
      finishFirst = resolve;
    });
    const request = vi
      .fn()
      .mockReturnValueOnce(first)
      .mockResolvedValue({ reminders: [] });
    vi.spyOn(account, "request").mockImplementation(request);
    const hook = renderHook(({ owner }) => useCalendarTrains(account, owner), {
      initialProps: { owner: "one" },
    });
    hook.rerender({ owner: "two" });
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    await act(async () => {
      finishFirst({ reminders: [reminder] });
      await first;
    });
    expect(hook.result.current.reminders).toEqual([]);
    expect(request).toHaveBeenCalledTimes(4);
  });
});
