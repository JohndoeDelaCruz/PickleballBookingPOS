"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check, CheckCircle2, Copy, Pencil, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { saveSchedule } from "@/app/actions";
import { addDays, formatDate, formatHour, localDate, money } from "@/lib/booking";
import {
  introductoryBlocks,
  legacySchedule,
  scheduleConfigSchema,
  weekDays,
  type ScheduleBlock,
  type ScheduleConfig,
  type ScheduleOverride,
} from "@/lib/schedule";
import { dayLabel, schedulePreview } from "@/lib/schedule-preview";
import s from "./schedule-editor.module.css";
import type { VenueSettings } from "@/lib/types";
import { TypedSettingField } from "./typed-setting-field";
import { useToast } from "./toast";
import { TablePagination, useTablePage } from "./table-pagination";

const kindName = { court: "Private booking", open_play: "Open play" };
const timeRange = (block: ScheduleBlock) => formatHour(block.start) + " – " + formatHour(block.end);

function Hours({ end = false, value, onChange, index }: {
  end?: boolean; value: number; onChange: (hour: number) => void; index: number;
}) {
  const label = end ? "End time" : "Start time";
  return <label>{label}
    <select aria-label={label + ", block " + (index + 1)} value={value} onChange={e => onChange(Number(e.target.value))}>
      {Array.from({ length: 24 }, (_, i) => {
        const hour = end ? i + 1 : i;
        return <option key={hour} value={hour}>{formatHour(hour)}{hour === 24 && " (next day)"}</option>;
      })}
    </select>
  </label>;
}

export function ScheduleEditor({ initial }: { initial: VenueSettings }) {
  const router = useRouter();
  const [saved, setSaved] = useState<ScheduleConfig | null>(
    initial.schedule_config ?? null,
  );
  const [config, setConfig] = useState<ScheduleConfig>(() =>
    structuredClone(initial.schedule_config ?? legacySchedule(initial)),
  );
  const [active, setActive] = useState("weekly");
  const [error, setError] = useState("");
  const showToast = useToast();
  const [pending, startTransition] = useTransition();
  const ready = "schedule_config" in initial;
  const period = config.overrides.find((p) => p.id === active);
  const blocks = period?.blocks ?? config.weekly;
  const blockPages = useTablePage(blocks.length, active);
  const [editing, setEditing] = useState<string | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  const { groups, overlaps } = schedulePreview(blocks, period);
  const firstHour = blocks.some(block => block.start < 6) ? 0 : 6;
  const dirty =
    JSON.stringify(config) !== JSON.stringify(saved ?? legacySchedule(initial));
  // TypedSettingField keeps incomplete numeric input locally. Validate it before unmounting.
  function canLeave() {
    const invalid = editor.current?.querySelector<HTMLInputElement>("input:invalid");
    if (invalid) invalid.reportValidity();
    return !invalid;
  }
  function switchPeriod(id: string) {
    if (!canLeave()) return;
    setEditing(null);
    setActive(id);
    setError("");
  }
  function edit(id: string | null, jump = false) {
    if (!canLeave()) return;
    setEditing(id);
    if (id && jump) {
      const index = blocks.findIndex(b => b.id === id);
      if (index >= 0) blockPages.onPageChange(Math.floor(index / blockPages.pageSize) + 1);
      requestAnimationFrame(() => {
        editor.current?.focus({ preventScroll: true });
        editor.current?.scrollIntoView({ block: "nearest" });
      });
    }
  }
  function change(next: ScheduleConfig) {
    setConfig(next);
    setError("");
  }
  function updateBlocks(next: ScheduleBlock[]) {
    change(
      period
        ? {
            ...config,
            overrides: config.overrides.map((p) =>
              p.id === active ? { ...p, blocks: next } : p,
            ),
          }
        : { ...config, weekly: next },
    );
  }
  function updateBlock(id: string, patch: Partial<ScheduleBlock>) {
    updateBlocks(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }
  function updatePeriod(patch: Partial<ScheduleOverride>) {
    change({
      ...config,
      overrides: config.overrides.map((p) =>
        p.id === active ? { ...p, ...patch } : p,
      ),
    });
  }
  const today = localDate();
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() || 7) - 1));
  const introId = `intro-${monday}`;
  function addPeriod(intro = false) {
    if (!canLeave()) return;
    setEditing(null);
    setError("");
    const id = intro ? introId : crypto.randomUUID();
    if (config.overrides.some((p) => p.id === id)) {
      setActive(id);
      return;
    }
    if (config.overrides.length >= 30) return;
    change({
      ...config,
      overrides: [
        ...config.overrides,
        {
          id,
          name: intro ? "Introductory week" : "Temporary schedule",
          start_date: intro ? monday : today,
          end_date: intro ? addDays(monday, 6) : today,
          blocks: intro ? introductoryBlocks() : structuredClone(config.weekly),
        },
      ],
    });
    setActive(id);
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const parsed = scheduleConfigSchema.safeParse(config);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const target = issue.path[0] === "weekly" ? "weekly"
        : issue.path[0] === "overrides" && typeof issue.path[1] === "number"
          ? config.overrides[issue.path[1]]?.id : active;
      if (target && target !== active) switchPeriod(target);
      setError(issue.message);
      return;
    }
    startTransition(async () => {
      try {
        const result = await saveSchedule(parsed.data, saved);
        if (result.error) setError(result.error);
        else {
          setEditing(null);
          setConfig(parsed.data);
          setSaved(structuredClone(parsed.data));
          showToast("Schedule saved. New reservations use the updated time blocks. Existing reservation prices stay the same.");
          router.refresh();
        }
      } catch {
        setError("The schedule could not be saved. Please try again.");
      }
    });
  }
  function addBlock() {
    if (!canLeave()) return;
    const id = crypto.randomUUID();
    const latest = Math.max(0, ...blocks.map(b => b.end));
    const start = latest > 0 && latest < 24 ? latest : 6;
    updateBlocks([...blocks, {
      id, days: [1, 2, 3, 4, 5, 6, 7], start, end: Math.min(start + 2, 24),
      kind: "court", rate: initial.hourly_rate ?? 100, capacity: initial.private_court_capacity,
    }]);
    blockPages.onPageChange(Math.floor(blocks.length / blockPages.pageSize) + 1);
    edit(id, true);
  }
  const invalid = blocks.find(b => !b.days.length || b.end <= b.start);
  const issue = invalid ? (!invalid.days.length ? "Select at least one day." : "End time must be after start time.")
    : overlaps.size ? "Time blocks overlap. Adjust their days or hours before saving." : "";
  return (
    <form className={s.board} onSubmit={submit}>
      <div className={s.heading}>
        <h2>Booking schedule</h2>
        <span className={s.status} data-dirty={dirty} role="status">
          {dirty ? "Unsaved changes" : <><CheckCircle2 size={15} aria-hidden="true" />{saved ? "Saved" : "Current schedule"}</>}
        </span>
      </div>
      {!ready && <p className="notice">The schedule database update is required before saving. Your current booking schedule continues to run.</p>}
      <fieldset disabled={pending}>
        <div className={s.tools}>
          <select aria-label="Edit schedule" value={active} onChange={e => switchPeriod(e.target.value)}>
            <option value="weekly">Regular weekly schedule</option>
            {config.overrides.map(p => <option key={p.id} value={p.id}>
              {p.name} · {p.start_date} – {p.end_date}
            </option>)}
          </select>
          <button type="button" className="console-button" disabled={config.overrides.length >= 30} onClick={() => addPeriod()}>
            <CalendarPlus size={16} aria-hidden="true" />Temporary override
          </button>
          <button type="button" className={s.template} onClick={() => addPeriod(true)}
            disabled={config.overrides.length >= 30 && !config.overrides.some(p => p.id === introId)}>
            <Copy size={15} aria-hidden="true" />Intro week template
          </button>
        </div>
        {period && <div className={s.period}>
          <div className={s.dates}>
            <label>Temporary schedule name
              <input value={period.name} onChange={e => updatePeriod({ name: e.target.value })} required maxLength={100} />
            </label>
            <label>First date
              <input type="date" value={period.start_date} min="2000-01-01" max="2100-12-31"
                required onChange={e => updatePeriod({ start_date: e.target.value })} />
            </label>
            <label>Last date
              <input type="date" value={period.end_date} min={period.start_date || "2000-01-01"} max="2100-12-31"
                required onChange={e => updatePeriod({ end_date: e.target.value })} />
            </label>
          </div>
          <div className={s.between}>
            <p>{period.start_date && period.end_date && period.end_date >= period.start_date
              ? "Replaces the weekly schedule for these dates. Regular hours resume " + formatDate(addDays(period.end_date, 1)) + "."
              : "Choose a valid date range."}</p>
            <button type="button" className={s.remove} onClick={() => {
              change({ ...config, overrides: config.overrides.filter(p => p.id !== active) });
              setActive("weekly");
              setEditing(null);
            }}><Trash2 size={15} aria-hidden="true" />Remove override</button>
          </div>
        </div>}

        {blocks.length > 0 && <section className={s.preview} aria-label="Schedule preview">
          <div className={s.legend}>
            <span data-kind="court">Private booking</span><span data-kind="open_play">Open play</span><span>Closed</span>
          </div>
          <div className={s.trackRow} aria-hidden="true">
            <div />
            <div className={s.axis}>
              {[0, 6, 12, 18, 24].filter(hour => hour >= firstHour).map(hour =>
                <span key={hour} style={{ left: ((hour - firstHour) / (24 - firstHour)) * 100 + "%" }}>{formatHour(hour).replace(":00", "")}</span>)}
            </div>
          </div>
          {groups.map(group => <div key={group.days[0]} className={s.trackRow}>
            <span>{dayLabel(group.days)}</span>
            <div className={s.track} style={{ gridTemplateColumns: "repeat(" + (24 - firstHour) + ", minmax(0, 1fr))" }}>
              {group.blocks.map(block => {
                const label = [dayLabel(group.days), kindName[block.kind], timeRange(block), money(block.rate)].join(" · ");
                return <button key={block.id} type="button" data-kind={block.kind} data-selected={block.id === editing}
                  aria-label={"Edit " + label} title={label} style={{ gridColumn: (block.start - firstHour + 1) + " / span " + (block.end - block.start) }}
                  onClick={() => edit(block.id, true)}>
                  <span>{money(block.rate)}</span>
                </button>;
              })}
            </div>
          </div>)}
        </section>}

        <div className={s.sectionTitle}>
          <h3>Time blocks</h3>
          <button type="button" className="console-button" disabled={blocks.length >= 100} onClick={addBlock}>
            <Plus size={16} aria-hidden="true" />Add time block
          </button>
        </div>
        {issue && <p role="alert" className={s.warning}>{issue}</p>}
        <div className={s.list} id="schedule-block-table" tabIndex={-1}>
          {blocks.slice(blockPages.start, blockPages.end).map((block, offset) => {
            const index = blockPages.start + offset;
            const isCourt = block.kind === "court";
            const expanded = block.id === editing;
            const conflict = overlaps.has(block.id) || invalid?.id === block.id;
            return <div className={s.entry} key={block.id} data-expanded={expanded} data-conflict={conflict}>
              <div className={s.row}>
                <div className={s.kind} data-kind={block.kind}>
                  <strong>{kindName[block.kind]}</strong>
                  <small>{dayLabel(block.days)}</small>
                </div>
                <div className={s.time}>
                  <strong>{timeRange(block)}</strong>
                  <small>{block.capacity === null ? "No player limit" : block.capacity + (block.capacity === 1 ? " player" : " players") + (isCourt ? " per court" : " across courts")}</small>
                </div>
                <div className={s.price}>
                  <strong>{money(block.rate)}</strong>
                  <small>{isCourt ? "per court / hour" : "per person / session"}</small>
                </div>
                <button type="button" className={"console-button " + s.edit} aria-expanded={expanded}
                  aria-label={(expanded ? "Done editing" : "Edit") + " time block " + (index + 1)}
                  onClick={() => edit(expanded ? null : block.id, !expanded)}>
                  {expanded ? <Check size={15} aria-hidden="true" /> : <Pencil size={15} aria-hidden="true" />}
                  {expanded ? "Done" : "Edit"}
                </button>
              </div>
              {expanded && <div className={s.editor} tabIndex={-1} ref={editor}>
                <div className={s.between}>
                  <div className={s.days} role="group" aria-label={"Days for block " + (index + 1)}>
                    {weekDays.map((day, i) => <label key={day}>
                      <input type="checkbox" checked={block.days.includes(i + 1)} aria-label={day + ", block " + (index + 1)}
                        onChange={e => updateBlock(block.id, { days: e.target.checked
                          ? [...block.days, i + 1].sort((a, b) => a - b)
                          : block.days.filter(d => d !== i + 1) })} />
                      <span>{day.slice(0, 3)}</span>
                    </label>)}
                  </div>
                  <button type="button" className={s.remove} aria-label={"Delete time block " + (index + 1)}
                    onClick={() => {
                      updateBlocks(blocks.filter(b => b.id !== block.id));
                      setEditing(null);
                    }}><Trash2 size={15} aria-hidden="true" />Delete block</button>
                </div>
                <div className={s.fields}>
                  <label>Type
                    <select aria-label={"Type, block " + (index + 1)} value={block.kind}
                      onChange={e => updateBlock(block.id, {
                        kind: e.target.value as ScheduleBlock["kind"],
                        capacity: e.target.value === "court" ? initial.private_court_capacity : initial.open_play_capacity,
                      })}>
                      <option value="court">Private booking</option>
                      <option value="open_play">Open play</option>
                    </select>
                  </label>
                  <Hours value={block.start} index={index} onChange={start => updateBlock(block.id, { start })} />
                  <Hours end value={block.end} index={index} onChange={end => updateBlock(block.id, { end })} />
                  <TypedSettingField label="Rate (₱)" ariaLabel={"Rate, block " + (index + 1)} min={0.01} max={100000}
                    value={block.rate} hint={isCourt ? "Per court / hour" : "Per person / session"}
                    onChange={value => value !== null && updateBlock(block.id, { rate: value })} />
                  <TypedSettingField key={block.kind} label="Player limit" ariaLabel={"Player limit, block " + (index + 1)}
                    kind="integer" min={1} max={isCourt ? 100 : 100000} optional={!isCourt} value={block.capacity}
                    hint={isCourt ? "Per court" : "Across active courts"} placeholder="No limit"
                    onChange={capacity => updateBlock(block.id, { capacity })} />
                </div>
              </div>}
            </div>;
          })}
          {!blocks.length && <p className={s.empty}>{period ? "All dates in this override" : "All weekdays"} are closed. Add a time block to open bookings.</p>}
        </div>
        <TablePagination {...blockPages} label="Schedule block pages" anchorId="schedule-block-table"
          onPageChange={page => {
            if (!canLeave()) return;
            setEditing(null);
            blockPages.onPageChange(page);
          }} />
      </fieldset>
      {error && <p className={s.warning} role="alert">{error}</p>}
      <footer className={s.footer}>
        <button type="button" className={s.template} disabled={pending} onClick={() => window.location.reload()}>
          <RotateCcw size={15} aria-hidden="true" />Reload saved schedule
        </button>
        <button className="console-button primary" type="submit" disabled={pending || !ready}>
          <Save size={16} aria-hidden="true" />{pending ? "Saving…" : "Save schedule"}
        </button>
      </footer>
      <p className={s.note}>Saves all blocks and overrides together. Existing reservation prices stay the same.</p>
    </form>
  );
}
