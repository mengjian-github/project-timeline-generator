"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  addTask,
  chartRange,
  dayToISO,
  formatDuration,
  inclusiveDays,
  parseDate,
  removeTask,
  sampleProductLaunch,
  sampleRoadmap,
  scheduleSummary,
  tasksToCsv,
  tasksToPdf,
  todayNumber,
  updateTask,
  type Scale,
  type Task,
} from "../../lib/gantt";

type FormState = {
  name: string;
  owner: string;
  start: string;
  end: string;
  progress: string;
  milestone: "no" | "yes";
  dependsOn: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  owner: "",
  start: "",
  end: "",
  progress: "",
  milestone: "no",
  dependsOn: "",
};

const ROW_H = 56;
const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function fmtTick(iso: string) { return `${MONTHS_SHORT[Number(iso.slice(5,7))-1]} ${iso.slice(8,10)}`; }
function fmtDayShort(iso: string) { return fmtTick(iso); }

function fitCanvasText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + "…").width > maxW) out = out.slice(0, -1);
  return out + "…";
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

type Strings = Record<string, string>;

export function GanttEditor({ strings, lang = "en" }: { strings: Strings; lang?: string }) {
  const t = (k: string) => strings[k] ?? k;
  const locale: "en" | "zh" = lang === "zh" ? "zh" : "en";

  const [tasks, setTasks] = useState<Task[]>([]);
  const [scale, setScale] = useState<Scale>("week");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [past, setPast] = useState<Task[][]>([]);
  const [isSample, setIsSample] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const chartScrollRef = useRef<HTMLDivElement>(null);
  const [chartAvail, setChartAvail] = useState(680);
  useEffect(() => {
    const el = chartScrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 120) setChartAvail(Math.floor(w));
    });
    ro.observe(el);
    setChartAvail(Math.max(200, Math.floor(el.clientWidth)));
    return () => ro.disconnect();
  }, [tasks.length > 0]);
  function commit(next: Task[]) {
    setPast((prev) => [...prev.slice(-24), tasks]);
    setTasks(next);
    setIsSample(false);
  }
  function undo() {
    setPast((prev) => {
      if (!prev.length) return prev;
      setTasks(prev[prev.length - 1]);
      setIsSample(false);
      return prev.slice(0, -1);
    });
    setError("");
    setNote(t("gantt_undone"));
  }
  const idRef = useRef(1);
  const nextId = () => `task-${idRef.current++}`;
  const nameInput = useRef<HTMLInputElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const endInput = useRef<HTMLInputElement>(null);

  const missing = { name: !form.name.trim(), start: !form.start.trim(), end: !form.end.trim() };
  const ready = !missing.name && !missing.start && !missing.end;
  const state = error ? "error" : tasks.length ? "success" : "idle";

  const range = useMemo(() => chartRange(tasks), [tasks]);
  const summary = useMemo(() => scheduleSummary(tasks), [tasks]);
  const totalDays = Math.max(1, range.end - range.start + 1);
  const basePx = scale === "day" ? 40 : scale === "week" ? 16 : 8;
  const pxPerDay = Math.min(90, Math.max(basePx, (chartAvail - 8) / totalDays));
  const chartW = Math.max(chartAvail, Math.round(totalDays * pxPerDay) + 2);
  const chartH = Math.max(ROW_H, tasks.length * ROW_H);
  const today = todayNumber();
  const dayOffset = (iso: string) => {
    const n = parseDate(iso);
    return n === null ? 0 : n - range.start;
  };

  function focusFirstMissing() {
    if (missing.name) nameInput.current?.focus();
    else if (missing.start) startInput.current?.focus();
    else if (missing.end) endInput.current?.focus();
  }

  function onAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) {
      setError(t("gantt_err_missing"));
      focusFirstMissing();
      return;
    }
    const progressRaw = form.progress.trim() === "" ? 0 : Number(form.progress);
    if (!Number.isFinite(progressRaw)) {
      setError(t("gantt_err_progress"));
      return;
    }
    const res = addTask(
      tasks,
      {
        name: form.name,
        owner: form.owner,
        start: form.start,
        end: form.end,
        progress: progressRaw,
        milestone: form.milestone === "yes",
        dependsOnName: form.dependsOn,
      },
      nextId,
    );
    if (!res.ok) {
      const map: Record<string, string> = {
        missing_name: "gantt_err_missing_name",
        bad_start: "gantt_err_bad_start",
        bad_end: "gantt_err_bad_end",
        reversed: "gantt_err_reversed",
        bad_progress: "gantt_err_progress",
        missing_predecessor: "gantt_err_missing_pred",
        cycle: "gantt_err_cycle",
        duplicate: "gantt_err_duplicate",
      };
      setError(t(map[res.error] ?? "gantt_err_missing"));
      if (res.error === "missing_name") nameInput.current?.focus();
      if (res.error === "bad_start") startInput.current?.focus();
      if (res.error === "bad_end" || res.error === "reversed") endInput.current?.focus();
      return;
    }
    commit(res.tasks);
    setError("");
    setNote(
      res.shifted
        ? t("gantt_shifted")
            .replace("{name}", res.task.name)
            .replace("{start}", res.task.start)
            .replace("{end}", res.task.end)
        : "",
    );
    setForm({ ...EMPTY_FORM, milestone: "no" });
  }

  function loadSample(which: "launch" | "roadmap") {
    idRef.current = 100;
    const sample = which === "launch" ? sampleProductLaunch() : sampleRoadmap();
    setPast((prev) => [...prev.slice(-24), tasks]);
    setTasks(sample);
    setIsSample(true);
    setSelectedId(null);
    setError("");
    setNote(t("gantt_loaded_sample"));
    setForm(EMPTY_FORM);
  }

  function clearAll() {
    if (tasks.length) setPast((prev) => [...prev.slice(-24), tasks]);
    setTasks([]);
    setIsSample(false);
    setSelectedId(null);
    setError("");
    setNote("");
    setForm(EMPTY_FORM);
  }

  function onRemove(id: string) {
    commit(removeTask(tasks, id));
  }

  const dragSavedRef = useRef(false);
  function shiftTask(id: string, delta: number, fromDrag = false) {
    if (!delta) return;
    if (fromDrag) {
      if (!dragSavedRef.current) {
        dragSavedRef.current = true;
        setPast((prev) => [...prev.slice(-24), tasks]);
        setIsSample(false);
      }
    } else {
      setPast((prev) => [...prev.slice(-24), tasks]);
      setIsSample(false);
    }
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task;
        const a = parseDate(task.start);
        const b = parseDate(task.end);
        if (a === null || b === null) return task;
        const next = { start: dayToISO(a + delta), end: dayToISO(b + delta) };
        return updateTask([task], id, next)[0];
      }),
    );
  }

  function download(name: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function onExportCsv() {
    if (!tasks.length) {
      setError(t("gantt_err_empty_export"));
      return;
    }
    try {
      download("project-timeline.csv", new Blob([tasksToCsv(tasks, locale)], { type: "text/csv;charset=utf-8" }));
      setError("");
      setNote(t("gantt_exported"));
    } catch {
      setError(t("gantt_err_export"));
    }
  }

  function onExportPdf() {
    if (!tasks.length) {
      setError(t("gantt_err_empty_export"));
      return;
    }
    try {
      const bytes = tasksToPdf(tasks, { title: t("gantt_pdf_title"), locale });
      download("project-timeline.pdf", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      setError("");
      setNote(t("gantt_exported"));
    } catch {
      setError(t("gantt_err_export"));
    }
  }

  function onExportPng() {
    if (!tasks.length) {
      setError(t("gantt_err_empty_export"));
      return;
    }
    try {
      const range = chartRange(tasks);
      const totalDays = Math.max(1, range.end - range.start + 1);
      const pad = 24;
      const colTask = 190;
      const colOwner = 120;
      const colStart = 104;
      const colEnd = 104;
      const colProgress = 80;
      const leftW = colTask + colOwner + colStart + colEnd + colProgress;
      const dayW = Math.max(10, Math.min(22, Math.round(1320 / totalDays)));
      const chartW = totalDays * dayW;
      const width = pad * 2 + leftW + chartW;
      const headH = 56;
      const headerRowH = 44;
      const rowH = 34;
      const height = pad + headH + headerRowH + tasks.length * rowH + pad;
      const pixelRatio = 2;
      const canvas = document.createElement("canvas");
      canvas.width = width * pixelRatio;
      canvas.height = height * pixelRatio;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas unavailable");
      ctx.scale(pixelRatio, pixelRatio);
      const sans = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
      ctx.textBaseline = "middle";

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#0e213b";
      ctx.font = `700 20px ${sans}`;
      ctx.fillText(t("gantt_pdf_title"), pad, pad + 12);

      const top = pad + headH;
      const axisX = pad + leftW;
      ctx.fillStyle = "#0e213b";
      ctx.fillRect(pad, top, leftW + chartW, headerRowH);

      ctx.font = `600 12px ${sans}`;
      ctx.fillStyle = "#ffffff";
      const headers: Array<[string, number, number]> = [
        [t("gantt_task"), 0, colTask],
        [t("gantt_owner"), colTask, colOwner],
        [t("gantt_start"), colTask + colOwner, colStart],
        [t("gantt_end"), colTask + colOwner + colStart, colEnd],
        [t("gantt_progress"), colTask + colOwner + colStart + colEnd, colProgress],
      ];
      for (const [label, dx, w] of headers) {
        ctx.fillText(fitCanvasText(ctx, label, w - 14), pad + dx + 8, top + headerRowH / 2);
      }
      const tickStep = Math.max(1, Math.ceil(totalDays / Math.max(2, Math.floor(chartW / 64))));
      for (let i = 0; i < totalDays; i += tickStep) {
        const x = axisX + i * dayW;
        ctx.fillStyle = "#b9cbe3";
        ctx.fillRect(x, top + 8, 1, headerRowH - 16);
        ctx.fillStyle = "#ffffff";
        ctx.font = `600 11px ${sans}`;
        ctx.fillText(fmtDayShort(dayToISO(range.start + i)), x + 4, top + headerRowH / 2);
      }

      const taskIndex = new Map(tasks.map((task, index) => [task.id, index]));
      const rowTop = top + headerRowH;
      tasks.forEach((task, index) => {
        const y = rowTop + index * rowH;
        const cy = y + rowH / 2;
        if (index % 2 === 1) {
          ctx.fillStyle = "#f4f8fd";
          ctx.fillRect(pad, y, leftW + chartW, rowH);
        }
        ctx.fillStyle = "#0e213b";
        ctx.font = `600 12px ${sans}`;
        ctx.fillText(fitCanvasText(ctx, task.name, colTask - 14), pad + 8, cy);
        ctx.font = `400 12px ${sans}`;
        ctx.fillStyle = "#33465f";
        ctx.fillText(fitCanvasText(ctx, task.owner || "-", colOwner - 14), pad + colTask + 8, cy);
        ctx.fillText(fitCanvasText(ctx, task.start, colStart - 14), pad + colTask + colOwner + 8, cy);
        ctx.fillText(fitCanvasText(ctx, task.end, colEnd - 14), pad + colTask + colOwner + colStart + 8, cy);
        ctx.fillText(
          task.milestone ? "-" : `${task.progress}%`,
          pad + colTask + colOwner + colStart + colEnd + 8,
          cy,
        );

        const a = parseDate(task.start);
        const b = parseDate(task.end);
        if (a === null || b === null) return;
        const x = axisX + (a - range.start) * dayW;
        if (task.milestone) {
          const cx = x + dayW / 2;
          const s = 8;
          ctx.beginPath();
          ctx.moveTo(cx, cy - s);
          ctx.lineTo(cx + s, cy);
          ctx.lineTo(cx, cy + s);
          ctx.lineTo(cx - s, cy);
          ctx.closePath();
          ctx.fillStyle = "#e59a23";
          ctx.fill();
        } else {
          const w = Math.max(dayW, (b - a + 1) * dayW);
          ctx.fillStyle = "#d7e6f8";
          roundRectPath(ctx, x, cy - 9, w, 18, 4);
          ctx.fill();
          const doneW = Math.min(w, (w * task.progress) / 100);
          if (doneW > 0) {
            ctx.fillStyle = "#5b9bd8";
            roundRectPath(ctx, x, cy - 9, doneW, 18, 4);
            ctx.fill();
          }
          if (w >= 46) {
            ctx.fillStyle = "#0e213b";
            ctx.font = `600 11px ${sans}`;
            ctx.fillText(`${task.progress}%`, x + 8, cy);
          }
        }

        const pred = task.dependsOn ? tasks.find((candidate) => candidate.id === task.dependsOn) : undefined;
        if (pred) {
          const pa = parseDate(pred.start);
          const pb = parseDate(pred.end);
          const predIndex = taskIndex.get(pred.id);
          if (pa !== null && pb !== null && predIndex !== undefined) {
            const predX = pred.milestone
              ? axisX + (pa - range.start) * dayW + dayW / 2
              : axisX + (pb - range.start + 1) * dayW;
            const predY = rowTop + predIndex * rowH + rowH / 2;
            const targetX = task.milestone ? x + dayW / 2 - 9 : x;
            const midX = predX + 6;
            ctx.strokeStyle = "#7d97ba";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(predX, predY);
            ctx.lineTo(midX, predY);
            ctx.lineTo(midX, cy);
            ctx.lineTo(targetX, cy);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(targetX, cy);
            ctx.lineTo(targetX - 5, cy - 4);
            ctx.lineTo(targetX - 5, cy + 4);
            ctx.closePath();
            ctx.fillStyle = "#7d97ba";
            ctx.fill();
          }
        }
      });

      ctx.strokeStyle = "#d4e0ef";
      ctx.lineWidth = 1;
      ctx.strokeRect(pad + 0.5, top + 0.5, leftW + chartW, headerRowH + tasks.length * rowH);

      canvas.toBlob((blob) => {
        if (!blob) {
          setError(t("gantt_err_export"));
          return;
        }
        download("project-timeline.png", blob);
        setError("");
        setNote(t("gantt_exported"));
      }, "image/png");
    } catch {
      setError(t("gantt_err_export"));
    }
  }

  // ---- drag / keyboard move on a bar ----
  const dragRef = useRef<{ id: string; x: number; px: number; moved: boolean } | null>(null);

  function onBarDown(e: React.PointerEvent<SVGGElement>, task: Task) {
    (e.currentTarget as SVGGElement).setPointerCapture(e.pointerId);
    dragRef.current = { id: task.id, x: e.clientX, px: pxPerDay, moved: false };
  }
  function onBarMove(e: React.PointerEvent<SVGGElement>) {
    const d = dragRef.current;
    if (!d) return;
    const delta = Math.round((e.clientX - d.x) / d.px);
    if (delta !== 0) {
      d.moved = true;
      d.x += delta * d.px;
      shiftTask(d.id, delta, true);
    }
  }
  function onBarUp(e: React.PointerEvent<SVGGElement>) {
    try {
      (e.currentTarget as SVGGElement).releasePointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
    dragRef.current = null;
    dragSavedRef.current = false;
  }

  const ticks: { x: number; label: string }[] = [];
  if (tasks.length) {
    const maxTicks = Math.max(2, Math.floor(chartW / 64));
    if (scale === "day") {
      const step = Math.ceil(totalDays / maxTicks);
      for (let i = 0; i < totalDays; i += step) {
        ticks.push({ x: i * pxPerDay + pxPerDay / 2, label: fmtTick(dayToISO(range.start + i)) });
      }
    } else if (scale === "week") {
      const step = Math.max(7, Math.ceil(totalDays / maxTicks / 7) * 7);
      const first = range.start + ((7 - ((range.start % 7) + 7) % 7) % 7);
      for (let day = first; day <= range.end; day += step) {
        ticks.push({ x: (day - range.start + 0.5) * pxPerDay, label: fmtTick(dayToISO(day)) });
      }
    } else {
      let day = range.start;
      let guard = 0;
      while (day <= range.end && guard++ < 400) {
        const iso = dayToISO(day);
        if (iso.endsWith("-01") || day === range.start) {
          ticks.push({ x: (day - range.start + 0.5) * pxPerDay, label: `${MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}` });
          const m = Number(iso.slice(5, 7));
          const y = Number(iso.slice(0, 4));
          day = Math.round(Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1) / 86_400_000);
        } else {
          day += 1;
        }
      }
    }
  }

  return (
    <div
      className="pt-gantt"
      data-tool="gantt-timeline-editor"
      data-capability="gantt-timeline-editor"
      data-operation="edit-timeline"
      data-state={state}
    >
      <div className="pt-gantt-top">
        <div className="pt-gantt-examples">
          <button type="button" className="pt-quiet" onClick={() => loadSample("launch")} data-tool-action="try-product-launch-sample">
            {t("gantt_example_launch")}
          </button>
          <button type="button" className="pt-quiet" onClick={() => loadSample("roadmap")} data-tool-action="try-roadmap-sample">
            {t("gantt_example_roadmap")}
          </button>
          <button type="button" className="pt-quiet" onClick={clearAll} data-tool-action="clear-timeline" disabled={!tasks.length && !form.name && !form.start && !form.end}>
            {t("gantt_clear")}
          </button>
          {past.length ? (
            <button type="button" className="pt-quiet" onClick={undo} data-tool-action="undo-timeline">
              {t("gantt_undo")}
            </button>
          ) : null}
        </div>
        <fieldset className="pt-seg" aria-label={t("gantt_scale")}>
          {(["day", "week", "month"] as Scale[]).map((s) => (
            <label key={s} className="pt-seg-btn" data-selected={scale === s ? "true" : undefined}>
              <input
                className="pt-seg-input"
                type="radio"
                name="pt-scale"
                value={s}
                data-tool-input="scale"
                data-scale={s}
                aria-pressed={scale === s ? "true" : "false"}
                checked={scale === s}
                onChange={() => setScale(s)}
              />
              <span>{s === "day" ? t("gantt_day") : s === "week" ? t("gantt_week") : t("gantt_month")}</span>
            </label>
          ))}
        </fieldset>
      </div>

      <form className="pt-gantt-form" onSubmit={onAdd} noValidate>
        <div className="pt-fields">
          <div className="pt-field pt-field-wide">
            <label htmlFor="pt-task">{t("gantt_task")}</label>
            <input
              ref={nameInput}
              id="pt-task"
              name="task"
              type="text"
              autoComplete="off"
              placeholder={t("gantt_task_ph")}
              value={form.name}
              data-tool-input="task"
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="pt-field">
            <label htmlFor="pt-owner">{t("gantt_owner")}</label>
            <input
              id="pt-owner"
              name="owner"
              type="text"
              autoComplete="off"
              placeholder={t("gantt_owner_ph")}
              value={form.owner}
              data-tool-input="owner"
              onChange={(e) => setForm({ ...form, owner: e.target.value })}
            />
          </div>
          <div className="pt-field">
            <label htmlFor="pt-start">{t("gantt_start")}</label>
            <input
              ref={startInput}
              id="pt-start"
              name="start"
              type="date"
              value={form.start}
              data-tool-input="start"
              onChange={(e) => setForm({ ...form, start: e.target.value })}
            />
          </div>
          <div className="pt-field">
            <label htmlFor="pt-end">{t("gantt_end")}</label>
            <input
              ref={endInput}
              id="pt-end"
              name="end"
              type="date"
              value={form.end}
              data-tool-input="end"
              onChange={(e) => setForm({ ...form, end: e.target.value })}
            />
          </div>
          <div className="pt-field pt-field-sm">
            <label htmlFor="pt-progress">{t("gantt_progress")}</label>
            <input
              id="pt-progress"
              name="progress"
              type="number"
              min={0}
              max={100}
              step={5}
              value={form.progress}
              data-tool-input="progress"
              onChange={(e) => setForm({ ...form, progress: e.target.value })}
            />
          </div>
          <div className="pt-field pt-field-sm">
            <label htmlFor="pt-milestone">{t("gantt_milestone")}</label>
            <select
              id="pt-milestone"
              name="milestone"
              value={form.milestone}
              data-tool-input="milestone"
              onChange={(e) => setForm({ ...form, milestone: e.target.value as "no" | "yes" })}
            >
              <option value="no">{t("gantt_no")}</option>
              <option value="yes">{t("gantt_yes")}</option>
            </select>
          </div>
          <div className="pt-field">
            <label htmlFor="pt-depends">{t("gantt_depends")}</label>
            <input
              id="pt-depends"
              name="depends-on"
              type="text"
              autoComplete="off"
              placeholder={t("gantt_depends_ph")}
              value={form.dependsOn}
              data-tool-input="depends-on"
              onChange={(e) => setForm({ ...form, dependsOn: e.target.value })}
            />
          </div>
        </div>
        <div className="pt-gantt-submit">
          <button
            type="submit"
            className="pt-primary"
            data-primary=""
            data-jtbd-action="add-task"
            aria-disabled={ready ? undefined : "true"}
            onClick={(e) => {
              if (!ready) {
                e.preventDefault();
                setError(t("gantt_err_missing"));
                focusFirstMissing();
              }
            }}
          >
            {ready ? t("gantt_add") : t("gantt_add_waiting")}
          </button>
        </div>
      </form>

      <div className="pt-status" data-state={state} data-error={error ? "error" : undefined} aria-live="polite">
        {error ? (
          <p className="pt-error" role="alert">
            {error}
          </p>
        ) : note ? (
          <p className="pt-note">{note}</p>
        ) : null}
      </div>

      <div className="pt-gantt-output" data-tool-output="">
        <div className="pt-gantt-summary" aria-live="polite">
          {tasks.length ? (
            <p>
              {summary.count} {summary.count === 1 ? t("gantt_task_one") : t("gantt_tasks")} · {summary.milestones}{" "}
              {summary.milestones === 1 ? t("gantt_milestone_one") : t("gantt_milestones")} · {formatDuration(summary.spanDays, locale)} ·{" "}
              {summary.averageProgress}% {t("gantt_avg_progress")}
            </p>
          ) : (
            <p className="pt-empty">{t("gantt_empty")}</p>
          )}
        </div>

        {tasks.length ? (
          <div className="pt-workbench" data-shipsite-sample={isSample ? "true" : undefined}>
            <ul className="pt-rows" aria-label={t("gantt_rows_aria")}>
              {tasks.map((task) => {
                const days = inclusiveDays(task.start, task.end) ?? 0;
                return (
                  <li key={task.id} className={`pt-row${selectedId === task.id ? " is-selected pt-row-selected" : ""}`} data-task-row="" style={{ height: ROW_H }}>
                    <div className="pt-row-main">
                      <span className="pt-row-name">
                        {task.milestone ? <span className="pt-diamond" aria-hidden="true" /> : null}
                        <span className="pt-row-name-text">{task.name}</span>
                      </span>
                      <span className="pt-row-meta">
                        <span>{fmtDayShort(task.start)} – {fmtDayShort(task.end)}</span>
                        <span className="pt-days" data-task-days="">{formatDuration(days, locale)}</span>
                        <span>{task.milestone ? t("gantt_milestone") : `${task.progress}%`}</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pt-row-toggle"
                      aria-pressed={selectedId === task.id ? "true" : "false"}
                      aria-label={`${selectedId === task.id ? t("gantt_unhighlight") : t("gantt_highlight")} ${task.name}`}
                      title={selectedId === task.id ? t("gantt_unhighlight") : t("gantt_highlight")}
                      onClick={() => setSelectedId(selectedId === task.id ? null : task.id)}
                    >
                      ◎
                    </button>
                    <button
                      type="button"
                      className="pt-row-remove"
                      data-tool-action="remove-task"
                      aria-label={`${t("gantt_remove")} ${task.name}`}
                      title={`${t("gantt_remove")} ${task.name}`}
                      onClick={() => onRemove(task.id)}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="pt-chart-scroll" ref={chartScrollRef}>
              <svg
                className="pt-chart"
                data-scale={scale}
                width={chartW}
                height={chartH + 26}
                viewBox={`0 0 ${chartW} ${chartH + 26}`}
                role="img"
                aria-label={t("gantt_chart_aria")}
              >
                <rect x="0" y="0" width={chartW} height={chartH + 26} fill="#0e213b" />
                {ticks.map((tick, i) => (
                  <g key={i}>
                    <line x1={tick.x} x2={tick.x} y1="22" y2={chartH + 26} stroke="#1b3355" strokeWidth="1" />
                    <text x={tick.x} y={15} textAnchor="middle" fontSize="12" fill="#b9cbe3">
                      {tick.label}
                    </text>
                  </g>
                ))}
                {tasks.map((task, i) => (
                  <line
                    key={`g-${task.id}`}
                    x1="0"
                    x2={chartW}
                    y1={26 + (i + 1) * ROW_H}
                    y2={26 + (i + 1) * ROW_H}
                    stroke="#18304f"
                    strokeWidth="1"
                  />
                ))}
                {tasks.map((task) => {
                  if (!task.dependsOn) return null;
                  const pred = tasks.find((x) => x.id === task.dependsOn);
                  const pi = pred ? tasks.indexOf(pred) : -1;
                  const ti = tasks.indexOf(task);
                  const pa = pred ? parseDate(pred.end) : null;
                  const ta = parseDate(task.start);
                  if (!pred || pi < 0 || pa === null || ta === null) return null;
                  const x1 = (pa - range.start + 1) * pxPerDay;
                  const x2 = (ta - range.start) * pxPerDay + 1;
                  const y1 = 26 + pi * ROW_H + ROW_H / 2;
                  const y2 = 26 + ti * ROW_H + ROW_H / 2;
                  const mid = (x1 + x2) / 2;
                  return (
                    <path
                      key={`dep-${task.id}`}
                      d={x2 > x1 + 6 ? `M ${x1} ${y1} L ${mid} ${y1} L ${mid} ${y2} L ${x2} ${y2}` : `M ${x1} ${y1} L ${x1 + 6} ${y1} L ${x1 + 6} ${y2} L ${x2} ${y2}`}
                      fill="none"
                      stroke={selectedId === task.id ? "#e59a23" : "#7d97ba"}
                      strokeWidth="1.5"
                    />
                  );
                })}
                {tasks.map((task, i) => {
                  const a = parseDate(task.start);
                  const b = parseDate(task.end);
                  if (a === null || b === null) return null;
                  const x = dayOffset(task.start) * pxPerDay + 1;
                  const w = Math.max(8, (b - a + 1) * pxPerDay - 2);
                  const cy = 26 + i * ROW_H + ROW_H / 2;
                  if (task.milestone) {
                    const s = 9;
                    return (
                      <g
                        key={task.id}
                        data-milestone=""
                        tabIndex={0}
                        role="button"
                        aria-label={`${t("gantt_bar_aria")}: ${task.name}`}
                        style={{ cursor: "grab" }}
                        onClick={() => setSelectedId(selectedId === task.id ? null : task.id)}
                        onPointerDown={(e) => onBarDown(e, task)}
                        onPointerMove={onBarMove}
                        onPointerUp={onBarUp}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowLeft") { e.preventDefault(); shiftTask(task.id, -1); }
                          if (e.key === "ArrowRight") { e.preventDefault(); shiftTask(task.id, 1); }
                        }}
                      >
                        <rect x={x - 8} y={cy - 14} width={32} height={28} fill="transparent" />
                        <path d={`M ${x + s} ${cy - s} L ${x + s + s} ${cy} L ${x + s} ${cy + s} L ${x + s - s} ${cy} Z`} fill="#e59a23" stroke={selectedId === task.id ? "#ffffff" : "none"} strokeWidth="2" />
                      </g>
                    );
                  }
                  const doneW = Math.min(w, (w * task.progress) / 100);
                  return (
                    <g
                      key={task.id}
                      data-bar={task.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`${t("gantt_bar_aria")}: ${task.name}`}
                      style={{ cursor: "grab" }}
                      onClick={() => setSelectedId(selectedId === task.id ? null : task.id)}
                      onPointerDown={(e) => onBarDown(e, task)}
                      onPointerMove={onBarMove}
                      onPointerUp={onBarUp}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowLeft") { e.preventDefault(); shiftTask(task.id, -1); }
                        if (e.key === "ArrowRight") { e.preventDefault(); shiftTask(task.id, 1); }
                      }}
                    >
                      <rect x={x} y={cy - 11} width={w} height={22} rx={4} fill={selectedId === task.id ? "#ffffff" : "#d7e6f8"} stroke={selectedId === task.id ? "#e59a23" : "none"} strokeWidth="2" />
                      {doneW > 0 ? <rect x={x} y={cy - 11} width={doneW} height={22} rx={4} fill="#5b9bd8" /> : null}
                      {w >= 46 ? <text x={x + 8} y={cy + 4} fontSize="11" fontWeight="600" fill="#0e213b">{task.progress}%</text> : null}
                    </g>
                  );
                })}
                {(() => {
                  const rawX = (today - range.start + 0.5) * pxPerDay;
                  const tx = Math.max(4, Math.min(chartW - 4, rawX));
                  return <line data-today-line="" x1={tx} x2={tx} y1="20" y2={chartH + 26} stroke="#f0563d" strokeWidth="2" />;
                })()}
              </svg>
            </div>
          </div>
        ) : null}

        <div className="pt-gantt-actions">
          <button
            type="button"
            className="pt-secondary"
            data-tool-action="export-csv"
            aria-disabled={tasks.length ? undefined : "true"}
            onClick={onExportCsv}
          >
            {t("gantt_export_csv")}
          </button>
          <button
            type="button"
            className="pt-secondary"
            data-tool-action="export-pdf"
            aria-disabled={tasks.length ? undefined : "true"}
            onClick={onExportPdf}
          >
            {t("gantt_export_pdf")}
          </button>
          <button
            type="button"
            className="pt-secondary"
            data-tool-action="export-png"
            aria-disabled={tasks.length ? undefined : "true"}
            onClick={onExportPng}
          >
            {t("gantt_export_png")}
          </button>
        </div>
      </div>
    </div>
  );
}
