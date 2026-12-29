"use client";

import { useMemo, useRef, useState } from "react";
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
  progress: "0",
  milestone: "no",
  dependsOn: "",
};

const ROW_H = 46;

type Strings = Record<string, string>;

export function GanttEditor({ strings, lang = "en" }: { strings: Strings; lang?: string }) {
  const t = (k: string) => strings[k] ?? k;
  const locale: "en" | "zh" = lang === "zh" ? "zh" : "en";

  const [tasks, setTasks] = useState<Task[]>([]);
  const [scale, setScale] = useState<Scale>("week");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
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
  const pxPerDay = scale === "day" ? 36 : scale === "week" ? 14 : 6;
  const chartW = Math.max(240, totalDays * pxPerDay + 2);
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
    setTasks(res.tasks);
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
    setTasks(sample);
    setError("");
    setNote(t("gantt_loaded_sample"));
    setForm(EMPTY_FORM);
  }

  function clearAll() {
    setTasks([]);
    setError("");
    setNote("");
    setForm(EMPTY_FORM);
  }

  function onRemove(id: string) {
    setTasks((prev) => removeTask(prev, id));
  }

  function shiftTask(id: string, delta: number) {
    if (!delta) return;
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
      shiftTask(d.id, delta);
    }
  }
  function onBarUp(e: React.PointerEvent<SVGGElement>) {
    try {
      (e.currentTarget as SVGGElement).releasePointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
    dragRef.current = null;
  }

  const ticks: { x: number; label: string }[] = [];
  if (tasks.length) {
    const maxTicks = Math.max(2, Math.floor(chartW / 64));
    if (scale === "day") {
      const step = Math.ceil(totalDays / maxTicks);
      for (let i = 0; i < totalDays; i += step) {
        ticks.push({ x: i * pxPerDay + pxPerDay / 2, label: dayToISO(range.start + i).slice(5) });
      }
    } else if (scale === "week") {
      const step = Math.max(7, Math.ceil(totalDays / maxTicks / 7) * 7);
      const first = range.start + ((7 - ((range.start % 7) + 7) % 7) % 7);
      for (let day = first; day <= range.end; day += step) {
        ticks.push({ x: (day - range.start + 0.5) * pxPerDay, label: dayToISO(day).slice(5) });
      }
    } else {
      let day = range.start;
      let guard = 0;
      while (day <= range.end && guard++ < 400) {
        const iso = dayToISO(day);
        if (iso.endsWith("-01") || day === range.start) {
          ticks.push({ x: (day - range.start + 0.5) * pxPerDay, label: iso.slice(0, 7) });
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
      data-tool-output=""
    >
      <div className="pt-gantt-top">
        <div className="pt-gantt-examples">
          <button type="button" className="pt-quiet" onClick={() => loadSample("launch")} data-tool-action="try-product-launch-sample">
            {t("gantt_example_launch")}
          </button>
          <button type="button" className="pt-quiet" onClick={() => loadSample("roadmap")} data-tool-action="try-roadmap-sample">
            {t("gantt_example_roadmap")}
          </button>
          <button type="button" className="pt-quiet" onClick={clearAll} data-tool-action="clear-timeline">
            {t("gantt_clear")}
          </button>
        </div>
        <div className="pt-seg" role="group" aria-label={t("gantt_scale")}>
          {(["day", "week", "month"] as Scale[]).map((s) => (
            <button
              key={s}
              type="button"
              data-tool-input="scale"
              data-scale={s}
              aria-pressed={scale === s ? "true" : "false"}
              className="pt-seg-btn"
              onClick={() => setScale(s)}
            >
              {s === "day" ? t("gantt_day") : s === "week" ? t("gantt_week") : t("gantt_month")}
            </button>
          ))}
        </div>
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

      <div className="pt-gantt-output">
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
          <div className="pt-workbench">
            <ul className="pt-rows" aria-label={t("gantt_rows_aria")}>
              {tasks.map((task) => {
                const days = inclusiveDays(task.start, task.end) ?? 0;
                const pred = tasks.find((x) => x.id === task.dependsOn);
                return (
                  <li key={task.id} className="pt-row" data-task-row="" style={{ height: ROW_H }}>
                    <div className="pt-row-main">
                      <span className="pt-row-name">
                        {task.milestone ? <span className="pt-diamond" aria-hidden="true" /> : null}
                        {task.name}
                      </span>
                      <span className="pt-row-meta">
                        {task.owner ? <span>{task.owner}</span> : null}
                        <span>
                          {task.start} → {task.end}
                        </span>
                        <span className="pt-days" data-task-days="">
                          {formatDuration(days, locale)}
                        </span>
                        {task.milestone ? <span>{t("gantt_milestone")}</span> : <span>{task.progress}%</span>}
                        {pred ? (
                          <span>
                            {t("gantt_after")} {pred.name}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pt-row-remove"
                      data-tool-action="remove-task"
                      aria-label={`${t("gantt_remove")} ${task.name}`}
                      onClick={() => onRemove(task.id)}
                    >
                      {t("gantt_remove")}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="pt-chart-scroll">
              <svg
                className="pt-chart"
                width={chartW}
                height={chartH + 26}
                viewBox={`0 0 ${chartW} ${chartH + 26}`}
                role="img"
                aria-label={t("gantt_chart_aria")}
              >
                <rect x="0" y="0" width={chartW} height={chartH + 26} fill="#0e213b" />
                {ticks.map((tick, i) => (
                  <text key={i} x={tick.x} y={16} textAnchor="middle" fontSize="12" fill="#9fb4cf">
                    {tick.label}
                  </text>
                ))}
                {tasks.map((task, i) => (
                  <line
                    key={`g-${task.id}`}
                    x1="0"
                    x2={chartW}
                    y1={26 + i * ROW_H + ROW_H / 2}
                    y2={26 + i * ROW_H + ROW_H / 2}
                    stroke="#1b3355"
                    strokeWidth="1"
                  />
                ))}
                {tasks.map((task, i) => {
                  const a = parseDate(task.start);
                  const b = parseDate(task.end);
                  if (a === null || b === null) return null;
                  const x = dayOffset(task.start) * pxPerDay + 1;
                  const w = Math.max(6, (b - a + 1) * pxPerDay - 2);
                  const cy = 26 + i * ROW_H + ROW_H / 2;
                  if (task.milestone) {
                    const s = 8;
                    return (
                      <g
                        key={task.id}
                        data-milestone=""
                        tabIndex={0}
                        role="button"
                        aria-label={`${t("gantt_bar_aria")}: ${task.name}`}
                        style={{ cursor: "grab" }}
                        onPointerDown={(e) => onBarDown(e, task)}
                        onPointerMove={onBarMove}
                        onPointerUp={onBarUp}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowLeft") {
                            e.preventDefault();
                            shiftTask(task.id, -1);
                          }
                          if (e.key === "ArrowRight") {
                            e.preventDefault();
                            shiftTask(task.id, 1);
                          }
                        }}
                      >
                        <rect x={x + s - 6} y={cy - 14} width={28} height={28} fill="transparent" />
                        <path
                          d={`M ${x + s} ${cy - s} L ${x + s + s} ${cy} L ${x + s} ${cy + s} L ${x + s - s} ${cy} Z`}
                          fill="#e59a23"
                        />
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
                      onPointerDown={(e) => onBarDown(e, task)}
                      onPointerMove={onBarMove}
                      onPointerUp={onBarUp}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowLeft") {
                          e.preventDefault();
                          shiftTask(task.id, -1);
                        }
                        if (e.key === "ArrowRight") {
                          e.preventDefault();
                          shiftTask(task.id, 1);
                        }
                      }}
                    >
                      <rect x={x} y={cy - 10} width={w} height={20} rx={4} fill="#cfe0f5" />
                      {doneW > 0 ? <rect x={x} y={cy - 10} width={doneW} height={20} rx={4} fill="#5b9bd8" /> : null}
                    </g>
                  );
                })}
                {today >= range.start && today <= range.end ? (
                  <line
                    data-today-line=""
                    x1={(today - range.start + 0.5) * pxPerDay}
                    x2={(today - range.start + 0.5) * pxPerDay}
                    y1="20"
                    y2={chartH + 26}
                    stroke="#ff7a45"
                    strokeWidth="2"
                  />
                ) : null}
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
        </div>
      </div>
    </div>
  );
}
