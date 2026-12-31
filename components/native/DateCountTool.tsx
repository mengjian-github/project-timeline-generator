"use client";

import { useState } from "react";
import { dayToISO, inclusiveDays, parseDate } from "@/lib/gantt";

const EXAMPLE_START = "2027-01-04";
const EXAMPLE_END = "2027-01-06";

function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
}

/**
 * Small calendar-day counter that mirrors the timeline tool's inclusive day
 * count and next-day handover rule, so the guide's worked example can be
 * checked in the page itself.
 */
export function DateCountTool() {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [error, setError] = useState("");

  const startNum = parseDate(start);
  const endNum = parseDate(end);
  const bothEntered = start.trim() !== "" && end.trim() !== "";
  const reversed = bothEntered && startNum !== null && endNum !== null && endNum < startNum;
  const days = bothEntered && !reversed ? inclusiveDays(start, end) : null;
  const handover = days !== null && endNum !== null ? dayToISO(endNum + 1) : null;

  function onPickStart(value: string) {
    setStart(value);
    setError("");
  }
  function onPickEnd(value: string) {
    setEnd(value);
    setError("");
  }
  function useExample() {
    setStart(EXAMPLE_START);
    setEnd(EXAMPLE_END);
    setError("");
  }

  return (
    <div className="pt-gantt pt-datecount" data-tool="date-count">
      <div className="pt-fields pt-datecount-fields">
        <div className="pt-field">
          <label htmlFor="dc-start">Start date</label>
          <input
            id="dc-start"
            name="dc-start"
            type="date"
            value={start}
            data-tool-input="start"
            onChange={(e) => onPickStart(e.target.value)}
          />
        </div>
        <div className="pt-field">
          <label htmlFor="dc-end">End date</label>
          <input
            id="dc-end"
            name="dc-end"
            type="date"
            value={end}
            data-tool-input="end"
            aria-invalid={reversed ? "true" : undefined}
            onChange={(e) => onPickEnd(e.target.value)}
          />
          {reversed ? (
            <p className="pt-error" role="alert">
              End date must be on or after the start date.
            </p>
          ) : null}
        </div>
      </div>

      <div className="pt-gantt-actions">
        <button type="button" className="pt-secondary" data-tool-action="try-example" onClick={useExample}>
          Try 4–6 January 2027 example
        </button>
      </div>

      <div className="pt-gantt-summary pt-datecount-output" aria-live="polite" data-tool-output="">
        {days !== null && handover ? (
          <>
            <p className="pt-datecount-answer">
              {days} {days === 1 ? "day" : "days"}
            </p>
            <p className="pt-datecount-hint">
              Inclusive count: {end} − {start} + 1 = {days} calendar {days === 1 ? "day" : "days"}. A finish-to-start
              successor can start on {longDate(handover)} ({handover}), the day after the end date.
            </p>
          </>
        ) : (
          <p className="pt-empty">
            {reversed
              ? "Fix the end date to see the inclusive day count."
              : bothEntered
                ? "Enter both dates as valid calendar dates."
                : "Enter a start date and an end date to see the inclusive day count and the next-day handover, or press the example button to load 4–6 January 2027."}
          </p>
        )}
      </div>
    </div>
  );
}
