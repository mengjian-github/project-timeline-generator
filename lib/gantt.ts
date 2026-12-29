// Pure scheduling engine for the Gantt timeline. Dates are local calendar days
// stored as YYYY-MM-DD and handled as UTC day numbers so DST never shifts a day.

export type Task = {
  id: string;
  name: string;
  owner: string;
  start: string;
  end: string;
  progress: number;
  milestone: boolean;
  dependsOn: string | null;
};

export type Scale = "day" | "week" | "month";

export type NewTaskInput = {
  name: string;
  owner: string;
  start: string;
  end: string;
  progress: number;
  milestone: boolean;
  dependsOnName: string;
};

const DAY_MS = 86_400_000;

export function parseDate(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value || "").trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return Math.round(dt.getTime() / DAY_MS);
}

export function dayToISO(n: number): string {
  const dt = new Date(n * DAY_MS);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${String(y).padStart(4, "0")}-${m}-${d}`;
}

export function todayNumber(): number {
  const now = new Date();
  return Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);
}

/** Inclusive calendar-day count: 2028-02-28 to 2028-03-01 (leap year) is 3 days. */
export function inclusiveDays(start: string, end: string): number | null {
  const a = parseDate(start);
  const b = parseDate(end);
  if (a === null || b === null) return null;
  return b - a + 1;
}

export function formatDuration(days: number, locale: "en" | "zh" = "en"): string {
  if (locale === "zh") return days === 1 ? "1 天" : `${days} 天`;
  return days === 1 ? "1 day" : `${days} days`;
}

export function shiftISO(value: string, deltaDays: number): string {
  const n = parseDate(value);
  if (n === null) return value;
  return dayToISO(n + deltaDays);
}

export type Range = { start: number; end: number };

export function chartRange(tasks: Task[]): Range {
  const today = todayNumber();
  if (!tasks.length) return { start: today - 3, end: today + 10 };
  let start = Infinity;
  let end = -Infinity;
  for (const t of tasks) {
    const a = parseDate(t.start);
    const b = parseDate(t.end);
    if (a === null || b === null) continue;
    start = Math.min(start, a);
    end = Math.max(end, b);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { start: today - 3, end: today + 10 };
  // Always keep today in view, with a little air on both ends.
  start = Math.min(start, today) - 2;
  end = Math.max(end, today) + 3;
  return { start, end };
}

/** Find a dependency cycle that adding `predId -> taskId` would close. Returns the chain of ids or null. */
export function findCycle(tasks: Task[], taskId: string, predId: string): string[] | null {
  if (taskId === predId) return [taskId, taskId];
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const chain: string[] = [taskId];
  let cursor: string | null = predId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === taskId) return [taskId, ...chain.slice(1).reverse(), taskId].reverse();
    if (seen.has(cursor)) return null;
    seen.add(cursor);
    chain.push(cursor);
    cursor = byId.get(cursor)?.dependsOn ?? null;
  }
  return null;
}

export type AddResult =
  | { ok: true; tasks: Task[]; task: Task; shifted: boolean }
  | { ok: false; error: "missing_name" | "bad_start" | "bad_end" | "reversed" | "bad_progress" | "missing_predecessor" | "cycle" | "duplicate" };

/**
 * Validate and apply the task form. Finish-to-start: when a predecessor is given
 * and this task starts on or before the predecessor's last day, the start is
 * moved to the day after the predecessor ends (duration kept). Cycles refuse the add.
 */
export function addTask(tasks: Task[], input: NewTaskInput, newId: () => string): AddResult {
  const name = input.name.trim();
  const startNum = parseDate(input.start);
  const endNum = parseDate(input.end);
  if (!name) return { ok: false, error: "missing_name" };
  if (tasks.some((t) => t.name.trim().toLowerCase() === name.toLowerCase())) return { ok: false, error: "duplicate" };
  if (startNum === null) return { ok: false, error: "bad_start" };
  if (endNum === null) return { ok: false, error: "bad_end" };
  if (endNum < startNum) return { ok: false, error: "reversed" };
  let progress = Math.round(input.progress);
  if (!Number.isFinite(progress)) return { ok: false, error: "bad_progress" };
  progress = Math.max(0, Math.min(100, progress));

  let pred: Task | null = null;
  const predName = input.dependsOnName.trim();
  if (predName) {
    pred = tasks.find((t) => t.name.trim().toLowerCase() === predName.toLowerCase()) ?? null;
    if (!pred) return { ok: false, error: "missing_predecessor" };
  }

  let s = startNum;
  let e = endNum;
  let shifted = false;
  if (pred) {
    const predEnd = parseDate(pred.end);
    if (predEnd !== null && s <= predEnd) {
      const span = input.milestone ? 0 : e - s;
      s = predEnd + 1;
      e = s + span;
      shifted = true;
    }
  }

  const task: Task = {
    id: newId(),
    name,
    owner: input.owner.trim(),
    start: dayToISO(s),
    end: dayToISO(e),
    progress: input.milestone ? 0 : progress,
    milestone: input.milestone,
    dependsOn: pred ? pred.id : null,
  };
  return { ok: true, tasks: [...tasks, task], task, shifted };
}

/** Update one task; date changes keep end >= start. */
export function updateTask(tasks: Task[], id: string, patch: Partial<Task>): Task[] {
  return tasks.map((t) => {
    if (t.id !== id) return t;
    const next: Task = { ...t, ...patch };
    const a = parseDate(next.start);
    const b = parseDate(next.end);
    if (a !== null && b !== null && b < a) {
      if (patch.start !== undefined) next.end = next.start;
      else next.start = next.end;
    }
    if (next.milestone) next.end = next.start;
    next.progress = Math.max(0, Math.min(100, Math.round(next.progress)));
    return next;
  });
}

export function removeTask(tasks: Task[], id: string): Task[] {
  return tasks.filter((t) => t.id !== id).map((t) => (t.dependsOn === id ? { ...t, dependsOn: null } : t));
}

export function taskName(tasks: Task[], id: string | null): string {
  if (!id) return "";
  return tasks.find((t) => t.id === id)?.name ?? "";
}

export function sampleProductLaunch(today = todayNumber()): Task[] {
  const d = (offset: number) => dayToISO(today + offset);
  const mk = (id: string, name: string, owner: string, s: number, e: number, progress: number, dependsOn: string | null = null, milestone = false): Task => ({
    id, name, owner, start: d(s), end: d(milestone ? s : e), progress, milestone, dependsOn,
  });
  return [
    mk("t1", "Kickoff & scope", "Maya", -8, -3, 100),
    mk("t2", "Design review", "Jordan", -2, 2, 70, "t1"),
    mk("t3", "Build beta", "Sam", 3, 13, 35, "t2"),
    mk("t4", "Docs & training", "Lee", 6, 19, 10),
    mk("t5", "QA pass", "Priya", 11, 19, 0, "t3"),
    mk("t6", "Beta rollout", "Sam", 21, 26, 0, "t5"),
    mk("t7", "Launch", "Maya", 28, 28, 0, "t6", true),
  ];
}

export function sampleRoadmap(today = todayNumber()): Task[] {
  const d = (offset: number) => dayToISO(today + offset);
  const mk = (id: string, name: string, owner: string, s: number, e: number, progress: number, dependsOn: string | null = null, milestone = false): Task => ({
    id, name, owner, start: d(s), end: d(milestone ? s : e), progress, milestone, dependsOn,
  });
  return [
    mk("r1", "Discovery interviews", "Ana", 2, 9, 80),
    mk("r2", "Pricing model", "Theo", 5, 12, 45),
    mk("r3", "Site refresh", "Nia", 10, 25, 20, "r1"),
    mk("r4", "Launch campaign", "Omar", 24, 33, 0, "r2"),
    mk("r5", "Public release", "Ana", 36, 36, 0, "r3", true),
  ];
}

export function scheduleSummary(tasks: Task[]): { count: number; milestones: number; spanDays: number; averageProgress: number } {
  if (!tasks.length) return { count: 0, milestones: 0, spanDays: 0, averageProgress: 0 };
  const r = chartRange(tasks);
  let progressSum = 0;
  let measured = 0;
  for (const t of tasks) {
    if (t.milestone) continue;
    progressSum += t.progress;
    measured += 1;
  }
  return {
    count: tasks.length,
    milestones: tasks.filter((t) => t.milestone).length,
    spanDays: r.end - r.start + 1,
    averageProgress: measured ? Math.round(progressSum / measured) : 0,
  };
}

// ---------- CSV ----------

function csvCell(value: string): string {
  let v = value;
  // Guard against spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  if (/[",\n\r]/.test(v)) v = `"${v.replace(/"/g, '""')}"`;
  return v;
}

export function tasksToCsv(tasks: Task[], locale: "en" | "zh" = "en"): string {
  const header = locale === "zh"
    ? ["任务", "负责人", "开始日期", "结束日期", "天数", "进度", "里程碑", "前置任务"]
    : ["Task", "Owner", "Start date", "End date", "Days", "Progress", "Milestone", "Depends on"];
  const lines = [header.map(csvCell).join(",")];
  for (const t of tasks) {
    const days = inclusiveDays(t.start, t.end) ?? 0;
    lines.push([
      t.name,
      t.owner,
      t.start,
      t.end,
      String(days),
      `${t.progress}%`,
      t.milestone ? "yes" : "no",
      taskName(tasks, t.dependsOn),
    ].map(csvCell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

// ---------- PDF (a small, valid PDF 1.4 writer: vector bars + schedule table) ----------

function pdfText(s: string): string {
  const ascii = s.replace(/[^\x20-\x7e]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  return `(${ascii})`;
}

function pdfColor(hex: string, op: "rg" | "RG"): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} ${op}`;
}

export function tasksToPdf(tasks: Task[], options: { title?: string; locale?: "en" | "zh" } = {}): Uint8Array {
  const locale = options.locale ?? "en";
  const W = 842;
  const H = 595;
  const margin = 36;
  const range = chartRange(tasks);
  const totalDays = Math.max(1, range.end - range.start + 1);
  const ops: string[] = [];

  ops.push(pdfColor("#10243e", "rg"));
  ops.push(`BT /F1 18 Tf ${margin} ${H - margin - 12} Td ${pdfText(options.title ?? (locale === "zh" ? "项目时间线" : "Project timeline"))} Tj ET`);

  const meta = locale === "zh"
    ? `${tasks.length} 项任务 · ${dayToISO(range.start)} 至 ${dayToISO(range.end)}`
    : `${tasks.length} tasks · ${dayToISO(range.start)} to ${dayToISO(range.end)}`;
  ops.push(`BT /F1 10 Tf ${margin} ${H - margin - 28} Td ${pdfText(meta)} Tj ET`);

  const nameW = 190;
  const tableX = margin;
  const chartX = margin + nameW + 12;
  const chartW = W - chartX - margin;
  const top = H - margin - 48;
  const rowH = tasks.length ? Math.min(26, Math.max(16, (top - margin - 10) / tasks.length)) : 22;
  const barH = Math.max(8, rowH - 10);
  const pxPerDay = chartW / totalDays;

  ops.push(pdfColor("#e59a23", "RG"));
  ops.push("0.6 w");
  const today = todayNumber();
  const todayX = chartX + (today - range.start) * pxPerDay;
  ops.push(`${todayX.toFixed(1)} ${margin} m ${todayX.toFixed(1)} ${top + 10} l S`);

  tasks.forEach((t, i) => {
    const y = top - (i + 1) * rowH;
    ops.push(pdfColor("#10243e", "rg"));
    ops.push(`BT /F1 9 Tf ${tableX} ${y + 6} Td ${pdfText(`${t.name}${t.owner ? ` — ${t.owner}` : ""}`)} Tj ET`);
    const days = inclusiveDays(t.start, t.end) ?? 0;
    const label = t.milestone
      ? (locale === "zh" ? "里程碑" : "milestone")
      : `${t.start} → ${t.end} · ${formatDuration(days, locale)} · ${t.progress}%`;
    ops.push(pdfColor("#4a5c75", "rg"));
    ops.push(`BT /F1 7.5 Tf ${tableX} ${y - 1} Td ${pdfText(label)} Tj ET`);
    const a = parseDate(t.start);
    const b = parseDate(t.end);
    if (a === null || b === null) return;
    const x = chartX + (a - range.start) * pxPerDay;
    if (t.milestone) {
      const cx = x;
      const cy = y + rowH / 2 - 4;
      const s = 5;
      ops.push(pdfColor("#e59a23", "rg"));
      ops.push(`${cx} ${cy + s} m ${cx + s} ${cy} l ${cx} ${cy - s} l ${cx - s} ${cy} l f`);
    } else {
      const w = Math.max(2, (b - a + 1) * pxPerDay);
      ops.push(pdfColor("#c6d2e1", "rg"));
      ops.push(`${x.toFixed(1)} ${(y + rowH / 2 - 4 - barH / 2).toFixed(1)} ${w.toFixed(1)} ${barH.toFixed(1)} re f`);
      const done = (w * t.progress) / 100;
      if (done > 0) {
        ops.push(pdfColor("#2f6db5", "rg"));
        ops.push(`${x.toFixed(1)} ${(y + rowH / 2 - 4 - barH / 2).toFixed(1)} ${done.toFixed(1)} ${barH.toFixed(1)} re f`);
      }
    }
  });

  const content = ops.join("\n");
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
