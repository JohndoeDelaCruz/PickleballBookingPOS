"use client";

import Image from "next/image";
import { useState, useTransition, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, Clock3, Moon, Pencil, Plus, Sun, Users, X } from "lucide-react";
import { saveResortPackage, saveResortSettings } from "@/app/resort/actions";
import { formatHour, money } from "@/lib/booking";
import { resortPackageTime, type IncludedArea, type ResortPackage, type ResortSettings } from "@/lib/resort";
import { isStoredResortPhoto, resortPhotoUrl, type ResortGallery } from "@/lib/resort-gallery";
import { useToast } from "./toast";
import s from "./resort-packages.module.css";

const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const defaultPackage: Omit<ResortPackage, "id" | "revision"> = { name: "", description: "", active: true, weekdays: [1,2,3,4,5,6,7], start_hour: 7, duration: 10, price_cents: 1100000, included_guests: 25, max_guests: 25, extra_guest_cents: 10000, extra_hour_cents: 100000, max_extra_hours: 4, gas_stove_cents: 50000, deposit_percent: 50 };

function NumberField({ name, label, initial, min = 0, max, moneyField = false }: { name: string; label: string; initial: number; min?: number; max?: number; moneyField?: boolean }) {
  return <label className={s.field}>{label}<input name={name} type="number" min={min} max={max} step={moneyField ? ".01" : 1} defaultValue={moneyField ? initial / 100 : initial} required /></label>;
}

function HourField({ name, label, initial }: {
  name: "start_hour" | "evening_start_hour" | "court_open_hour" | "court_close_hour";
  label: string;
  initial: number;
}) {
  // Midnight ends the day for closing times (24) and starts it for other times (0).
  const firstHour = name === "court_close_hour" ? 1 : 0;
  return <label className={s.field}>
    {label}
    <select name={name} defaultValue={initial} required>
      {Array.from({ length: 24 }, (_, index) => {
        const hour = firstHour + index;
        return <option key={hour} value={hour}>{formatHour(hour)}{hour === 24 ? " (next day)" : ""}</option>;
      })}
    </select>
  </label>;
}

function useSave() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const toast = useToast();
  function save(request: () => Promise<{ error?: string }>, message: string, onSaved?: () => void) {
    if (pending) return;
    setError("");
    start(async () => {
      try {
        const result = await request();
        if (result.error) return setError(result.error);
        toast(message);
        onSaved?.();
      } catch {
        setError("Couldn't save changes. Check your connection and try again.");
      }
    });
  }
  return { pending, error, save };
}

function SaveBar({ pending, error, cancel, label = "Save changes" }: {
  pending: boolean; error: string; cancel: () => void; label?: string;
}) {
  return <div className={s.save}>
    {error && <p className={s.error} role="alert">{error}</p>}
    <button className="console-button" type="button" onClick={cancel}>Cancel</button>
    <button className="console-button primary" type="submit">
      {!pending && <Check size={16} aria-hidden="true" />}{pending ? "Saving…" : label}
    </button>
  </div>;
}

function packageValues(data: FormData) {
  const number = (key: string) => Number(data.get(key));
  const cents = (key: string) => Math.round(number(key) * 100);
  return {
    name: String(data.get("name")), description: String(data.get("description")),
    active: data.has("active"), weekdays: data.getAll("weekdays").map(Number),
    start_hour: number("start_hour"), duration: number("duration"),
    price_cents: cents("price"), deposit_percent: number("deposit_percent"),
    included_guests: number("included_guests"), max_guests: number("max_guests"),
    extra_guest_cents: cents("extra_guest"), extra_hour_cents: cents("extra_hour"),
    max_extra_hours: number("max_extra_hours"), gas_stove_cents: cents("gas_stove"),
  };
}

function AreaPicker({ areas, onChange, gallery }: {
  areas: IncludedArea[]; onChange: (areas: IncludedArea[]) => void; gallery: ResortGallery | null;
}) {
  const cover = areas.findIndex(area => area.path);
  function move(index: number, target: number) {
    const ordered = [...areas];
    const [item] = ordered.splice(index, 1);
    ordered.splice(target, 0, item);
    onChange(ordered);
  }
  function edit(index: number, changes: Partial<IncludedArea>) {
    onChange(areas.map((entry, i) => i === index ? { ...entry, ...changes } : entry));
  }
  return <div className={s.areas}>
    <p>Choose photos of the areas guests can use. The first photo is the package cover. <a href="/admin/settings#venue-photos" target="_blank" rel="noreferrer">Manage resort photos</a></p>
    {!gallery && <span role="status">The photo library couldn’t load. Reload to choose photos.</span>}
    <div className={s.gallery}>
      {gallery?.photos.map(({ path, src, category, caption, alt }, index) => {
        const selected = areas.some(area => area.path === path);
        const label = category || caption || alt || `Photo ${index + 1}`;
        return <button type="button" key={path} aria-pressed={selected} aria-label={label}
          disabled={!selected && areas.length >= 24} onClick={() => {
            if (selected) onChange(areas.filter(area => area.path !== path));
            else {
              const areaName = category?.replace(/^THE /, "").toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
              onChange([...areas, { name: areaName || caption.slice(0, 80), path, caption: areaName ? caption : "" }]);
            }
          }}>
          <Image src={src} alt="" fill sizes="110px" unoptimized={isStoredResortPhoto(path)} />
          {selected && <Check size={22} aria-hidden="true" />}
        </button>;
      })}
    </div>
    {areas.map((area, index) => <div className={s.area} key={area.path ?? index}>
      {area.path && <Image src={resortPhotoUrl(area.path)} width={76} height={60} alt="" unoptimized={isStoredResortPhoto(area.path)} />}
      <div className={s.areaText}>
        <label className={s.field}>
          <span className="sr-only">Area {index + 1} name</span>
          <input placeholder="Area name" value={area.name} maxLength={80} required
            onInvalid={event => event.currentTarget.closest("details")?.setAttribute("open", "")}
            onChange={event => edit(index, { name: event.target.value })} />
        </label>
        {area.path && <label className={s.field}>
          <span className="sr-only">Photo {index + 1} description</span>
          <input placeholder="Photo description (optional)" value={area.caption ?? ""} maxLength={160}
            onChange={event => edit(index, { caption: event.target.value })} />
        </label>}
      </div>
      <div className={s.order}>
        {index === cover ? <strong>Cover</strong> : area.path && <button type="button" onClick={() => move(index, 0)}
          aria-label={`Set cover to ${area.name || "photo " + (index + 1)}`}>Set cover</button>}
        <button type="button" className="icon-button" disabled={index === 0}
          aria-label={`Move area ${index + 1} up`} onClick={() => move(index, index - 1)}><ArrowUp size={16} /></button>
        <button type="button" className="icon-button" disabled={index === areas.length - 1}
          aria-label={`Move area ${index + 1} down`} onClick={() => move(index, index + 1)}><ArrowDown size={16} /></button>
        <button type="button" className="icon-button" aria-label={`Remove area ${index + 1}`}
          onClick={() => onChange(areas.filter((_, i) => i !== index))}><X size={17} /></button>
      </div>
    </div>)}
    {areas.length < 24 && <button type="button" className="console-button"
      onClick={() => onChange([...areas, { name: "", path: null }])}><Plus size={16} /> Add area without photo</button>}
  </div>;
}

function PackageEditor({ pkg, close, gallery }: { pkg?: ResortPackage; close: () => void; gallery: ResortGallery | null }) {
  const p = pkg ?? defaultPackage;
  const { pending, error, save } = useSave();
  const [draft, setDraft] = useState(p);
  const [areas, setAreas] = useState(p.included_areas ?? []);
  const [validation, setValidation] = useState("");
  const fee = Math.ceil(draft.price_cents * draft.deposit_percent / 100);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = packageValues(form);
    if (!values.weekdays.length) return setValidation("Choose at least one day of the week.");
    if (values.max_guests < values.included_guests) return setValidation("Maximum guests must cover all included guests.");
    save(() => saveResortPackage({ ...values, id: pkg?.id, revision: pkg?.revision, included_areas: areas, exclusions: form.get("exclusions") }),
      pkg ? "Package updated." : "Package added.", close);
  }
  return <form className={s.editor} aria-label={pkg ? "Edit " + p.name : "New package"}
    onSubmit={submit} onChange={event => {
      setDraft(packageValues(new FormData(event.currentTarget)));
      setValidation("");
    }}>
    <fieldset disabled={pending}>
      <div className={s.grid}>
        <label className={s.field + " " + s.wide}>Package name
          <input name="name" defaultValue={p.name} minLength={2} maxLength={80} required placeholder="Package name" />
        </label>
        <NumberField name="price" label="Package price (₱)" initial={p.price_cents} min={1} moneyField />
        <NumberField name="deposit_percent" label="Reservation fee (%)" initial={p.deposit_percent} min={1} max={100} />
        <HourField name="start_hour" label="Start time" initial={p.start_hour} />
        <NumberField name="duration" label="Duration (hours)" initial={p.duration} min={1} max={24} />
        <NumberField name="included_guests" label="Included guests" initial={p.included_guests} min={1} max={500} />
        <NumberField name="max_guests" label="Maximum guests" initial={p.max_guests} min={1} max={500} />
      </div>
      <div className={s.preview} aria-live="polite">
        <span><Clock3 size={16} aria-hidden="true" />{draft.duration >= 1 && draft.duration <= 24 && Number.isInteger(draft.duration)
          ? resortPackageTime(draft) : "Choose a duration"}</span>
        {draft.price_cents > 0 && draft.deposit_percent > 0 && draft.deposit_percent <= 100 &&
          <span>Base reservation fee <strong>{money(fee / 100)}</strong></span>}
      </div>
      <div className={s.options}>
        <div role="group" aria-label="Available days" className={s.days}>
          {dayLabels.map((day, i) => <label key={day}>
            <input type="checkbox" name="weekdays" value={i + 1} defaultChecked={p.weekdays.includes(i + 1)} />
            <span>{day}</span>
          </label>)}
        </div>
        <label className={s.toggle}>
          <input type="checkbox" role="switch" name="active" defaultChecked={p.active} />
          <span aria-hidden="true" />Available to book
        </label>
      </div>
      <details className={s.extras}>
        <summary>Package photos & included areas <ChevronDown size={17} aria-hidden="true" /></summary>
        <AreaPicker areas={areas} onChange={setAreas} gallery={gallery} />
        <label className={s.field}>Not included (optional)
          <textarea name="exclusions" defaultValue={p.exclusions} rows={2} maxLength={500} placeholder="For example, house and bedrooms" />
        </label>
      </details>
      <details className={s.extras}>
        <summary>Inclusions, extra guests & extensions <ChevronDown size={17} aria-hidden="true" /></summary>
        <div className={s.grid}>
          <label className={s.field + " " + s.full}>Inclusions and description
            <textarea name="description" defaultValue={p.description} rows={2} maxLength={1800} />
          </label>
          <NumberField name="extra_guest" label="Extra guest (₱)" initial={p.extra_guest_cents} moneyField />
          <NumberField name="extra_hour" label="Extra hour (₱)" initial={p.extra_hour_cents} moneyField />
          <NumberField name="max_extra_hours" label="Max extra hours" initial={p.max_extra_hours} max={12} />
          <NumberField name="gas_stove" label="Gas stove rental (₱)" initial={p.gas_stove_cents} moneyField />
        </div>
        <p>Guests above the included count are charged the extra guest rate, up to the maximum.</p>
      </details>
      <SaveBar pending={pending} error={validation || error} cancel={close} label={pkg ? "Save changes" : "Create package"} />
    </fieldset>
  </form>;
}

function PackageRow({ pkg, gallery }: { pkg: ResortPackage; gallery: ResortGallery | null }) {
  const [editing, setEditing] = useState(false);
  const cover = pkg.included_areas?.find(area => area.path)?.path;
  const days = dayLabels.filter((_, i) => pkg.weekdays.includes(i + 1));
  return <article className={s.entry} data-editing={editing || undefined}>
    <div className={s.row}>
      <div className={s.identity}>
        <Image src={cover ? resortPhotoUrl(cover) : "/images/casa-poolside.webp"}
          unoptimized={!!cover && isStoredResortPhoto(cover)}
          alt="" width={96} height={68} className={s.photo} />
        <div><h2>{pkg.name}</h2>
          <span className={s.status} data-active={pkg.active}>{pkg.active ? "Active" : "Inactive"}</span>
        </div>
      </div>
      <div className={s.schedule}>
        <span>{resortPackageTime(pkg)}</span>
        <small>{days.length === 7 ? "Every day" : days.join(", ")} · {pkg.duration} {pkg.duration === 1 ? "hour" : "hours"}</small>
      </div>
      <div className={s.capacity}>
        <span><Users size={15} aria-hidden="true" />{pkg.max_guests} {pkg.max_guests === 1 ? "guest" : "guests"}</span>
        <small>{pkg.included_guests === pkg.max_guests ? "All included" : pkg.included_guests + " included"}</small>
      </div>
      <div className={s.price}>
        <strong>{money(pkg.price_cents / 100)}</strong>
        <small>{pkg.deposit_percent}% reservation fee</small>
      </div>
      <button className={"console-button " + s.edit} type="button" aria-label={(editing ? "Editing " : "Edit ") + pkg.name}
        aria-expanded={editing} disabled={editing} onClick={() => setEditing(true)}>
        <Pencil size={15} aria-hidden="true" />{editing ? "Editing" : "Edit"}
      </button>
    </div>
    {editing && <PackageEditor pkg={pkg} gallery={gallery} close={() => setEditing(false)} />}
  </article>;
}


function GuestRates({ settings, editing, setEditing, busy }: {
  settings: ResortSettings; editing: boolean; setEditing: (value: boolean) => void; busy: boolean;
}) {
  const { pending, save, error } = useSave();
  const { court_open_hour: open, court_close_hour: close, evening_start_hour: evening } = settings;
  const split = Math.max(open, Math.min(evening, close));
  const hours = (from: number, to: number) => from === to ? "Outside court hours" : formatHour(from) + " – " + formatHour(to);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save(() => saveResortSettings({
      revision: settings.revision, booking_enabled: settings.booking_enabled,
      guest_court_day_rate: Number(data.get("day_rate")), guest_court_evening_rate: Number(data.get("evening_rate")),
      evening_start_hour: Number(data.get("evening_start_hour")), court_open_hour: Number(data.get("court_open_hour")),
      court_close_hour: Number(data.get("court_close_hour")),
    }), "Guest court rates saved.", () => setEditing(false));
  }
  return <section className={s.rates} aria-labelledby="guest-rates">
    <div className={s.sectionHead}>
      <h2 id="guest-rates">Guest court rates</h2>
      {!editing && <button type="button" className="console-button" disabled={busy} onClick={() => setEditing(true)}>
        <Pencil size={15} aria-hidden="true" />Edit rates
      </button>}
    </div>
    {editing ? <form className={s.editor} aria-label="Edit guest court rates" onSubmit={submit}>
      <fieldset disabled={pending}>
        <div className={s.ratesGrid}>
          <NumberField name="day_rate" label="Daytime (₱/hour)" initial={Math.round(settings.guest_court_day_rate * 100)} min={1} moneyField />
          <NumberField name="evening_rate" label="Evening (₱/hour)" initial={Math.round(settings.guest_court_evening_rate * 100)} min={1} moneyField />
          <HourField name="court_open_hour" label="Guest court opens" initial={open} />
          <HourField name="evening_start_hour" label="Evening rate starts" initial={evening} />
          <HourField name="court_close_hour" label="Guest court closes" initial={close} />
        </div>
        <SaveBar pending={pending} error={error} cancel={() => setEditing(false)} />
      </fieldset>
    </form> : <div className={s.rateList}>
      <div>
        <span className={s.sun}><Sun size={21} aria-hidden="true" /></span>
        <div>Daytime<small>{hours(open, split)}</small></div>
        <strong>{money(settings.guest_court_day_rate)}<span> / hr</span></strong>
      </div>
      <div>
        <span className={s.moon}><Moon size={20} aria-hidden="true" /></span>
        <div>Evening<small>{hours(split, close)}</small></div>
        <strong>{money(settings.guest_court_evening_rate)}<span> / hr</span></strong>
      </div>
    </div>}
    <details className={s.policy}>
      <summary>How resort stays affect court bookings <ChevronDown size={16} aria-hidden="true" /></summary>
      <p>Public court bookings and open play close for every date a resort stay covers. Confirmed guests can reserve private courts during their stay within the hours shown above.</p>
    </details>
  </section>;
}

export function ResortPackages({ packages, settings, gallery }: {
  packages: ResortPackage[]; settings: ResortSettings; gallery: ResortGallery | null;
}) {
  const [adding, setAdding] = useState(false);
  const [editingRates, setEditingRates] = useState(false);
  const { save, error, pending } = useSave();
  function changeBooking(enabled: boolean) {
    save(() => saveResortSettings({ ...settings, booking_enabled: enabled }),
      enabled ? "Online resort bookings enabled." : "Online resort bookings paused.");
  }
  return <div className={s.manager}>
    <div className={s.tools}>
      <label className={s.toggle}>
        <input type="checkbox" role="switch" checked={settings.booking_enabled} disabled={pending || editingRates}
          onChange={event => changeBooking(event.target.checked)} />
        <span aria-hidden="true" />Online bookings
      </label>
      <button type="button" className="console-button primary" disabled={adding} onClick={() => setAdding(true)}>
        <Plus size={17} aria-hidden="true" />Add package
      </button>
    </div>
    {error && <p className={s.error} role="alert">{error}</p>}
    {!settings.booking_enabled && <p className={s.notice}>Online bookings are paused. Staff can still book active packages.</p>}
    <section className={s.catalog} aria-label="Packages">
      {adding && <div className={s.newPackage}>
        <h2>New package</h2>
        <PackageEditor gallery={gallery} close={() => setAdding(false)} />
      </div>}
      {packages.length > 0 ? <>
        <div className={s.labels} aria-hidden="true">
          <span>Package</span><span>Schedule</span><span>Capacity</span><span>Price</span>
        </div>
        {packages.map(pkg => <PackageRow key={pkg.id + ":" + pkg.revision} pkg={pkg} gallery={gallery} />)}
      </> : !adding && <p className={s.empty}>Add your first package to set its price, hours, and guest capacity.</p>}
    </section>
    <GuestRates settings={settings} editing={editingRates} setEditing={setEditingRates} busy={pending} />
  </div>;
}
