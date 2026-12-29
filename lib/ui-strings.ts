export type UiStrings = Record<string, string>;

const EN: UiStrings = {
  gantt_task: "Task name",
  gantt_task_ph: "e.g. Beta rollout",
  gantt_owner: "Owner",
  gantt_owner_ph: "Owner name",
  gantt_start: "Start date",
  gantt_start_ph: "YYYY-MM-DD",
  gantt_end: "End date",
  gantt_end_ph: "YYYY-MM-DD",
  gantt_progress: "Progress",
  gantt_milestone: "Milestone",
  gantt_depends: "Depends on",
  gantt_depends_ph: "Predecessor name or task-1",
  gantt_yes: "Yes",
  gantt_no: "No",
  gantt_add: "Add task",
  gantt_add_waiting: "Enter task, start and end dates",
  gantt_example_launch: "Try the product launch example",
  gantt_example_roadmap: "Try the roadmap example",
  gantt_clear: "Clear timeline",
  gantt_scale: "Timeline scale",
  gantt_day: "Day",
  gantt_week: "Week",
  gantt_month: "Month",
  gantt_export_csv: "Export CSV",
  gantt_export_pdf: "Export PDF",
  gantt_export_png: "Export PNG",
  gantt_exported: "Export downloaded.",
  gantt_err_export: "Could not create that export. Try again.",
  gantt_err_empty_export: "Add at least one task before exporting.",
  gantt_err_missing: "Enter a task name, start date and end date to add a task.",
  gantt_err_missing_name: "Enter a task name.",
  gantt_err_bad_start: "Enter a valid start date as YYYY-MM-DD.",
  gantt_err_bad_end: "Enter a valid end date as YYYY-MM-DD.",
  gantt_err_reversed: "End date must be on or after the start date",
  gantt_err_progress: "Progress must be a number from 0 to 100.",
  gantt_err_missing_pred: "That predecessor task is not in the timeline yet. Check its name or task number.",
  gantt_err_cycle: "This would create a circular dependency: a task cannot depend on itself or on a task that follows from it.",
  gantt_err_duplicate: "A task with that name is already in the timeline. Give it a distinct name.",
  gantt_loaded_sample: "Sample timeline loaded. Add a task or drag a bar to edit it.",
  gantt_cleared: "Timeline cleared.",
  gantt_shifted: "{name} moved to {start} – {end}.",
  gantt_shift_title: "Preview schedule shift",
  gantt_shift_apply: "Apply shift",
  gantt_shift_cancel: "Cancel",
  gantt_stale: "Out of date — export again",
  gantt_remove: "Remove",
  gantt_after: "After",
  gantt_days_unit: "days",
  gantt_day_unit: "day",
  gantt_task_one: "task",
  gantt_tasks: "tasks",
  gantt_milestone_one: "milestone",
  gantt_milestones: "milestones",
  gantt_avg_progress: "average progress",
  gantt_empty: "Your timeline is empty. Add a task above or try the product launch example.",
  gantt_pdf_title: "Project Timeline",
  gantt_rows_aria: "Timeline task rows",
  gantt_chart_aria: "Gantt timeline chart",
  gantt_bar_aria: "Move task bar",
  gantt_today: "Today",
  gantt_selected_title: "Selected task",
  gantt_update: "Update task",
  gantt_close: "Close",
  contact_name: "Your name",
  contact_email: "Email address for our reply",
  contact_message: "Message",
  contact_send: "Send message",
  contact_sending: "Sending…",
  contact_sent: "Your message has been stored. We will reply to the email address you gave.",
  contact_failed: "We could not store your message. Please try again.",
  contact_rate_limited: "Too many messages in a short time. Please wait a few minutes and try again.",
};

export function uiStringsFor(language = "en"): UiStrings {
  void language;
  return { ...EN };
}

export function formatNumber(value: number, _language = "en"): string {
  return Number.isFinite(value) ? String(value) : "0";
}

export function formatPrice(amount: number, currency = "USD"): string {
  return `${currency === "USD" ? "$" : ""}${amount.toFixed(2)}`;
}
