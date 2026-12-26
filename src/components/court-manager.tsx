"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, History, Plus, Save, Trash2 } from "lucide-react";
import { deleteCourt, getCourtHistory, saveCourt } from "@/app/actions";
import { activeCourts, historyFilters, historyPageSize, type Court, type CourtHistoryPage, type HistoryFilter } from "@/lib/courts";
import { formatDate, formatHour } from "@/lib/booking";
import { bookingStatusLabel } from "@/lib/types";
import styles from "./court-history.module.css";
import { Modal } from "./modal";
import { useToast } from "./toast";
import { useAnimatedModal } from "./use-animated-modal";

export function CourtManager({ initial, ready, onChange }: {
  initial: Court[]; ready: boolean; onChange: (courts: Court[]) => void;
}) {
  const [courts, setCourts] = useState(initial);
  const currentCourts = useRef(initial);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const showToast = useToast();
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting, deleteClosing] = useAnimatedModal<Court>();
  const router = useRouter();
  useEffect(() => { currentCourts.current = initial; setCourts(initial); }, [initial]);
  function saved(court: Court) {
    const next = currentCourts.current.some((c) => c.id === court.id)
      ? currentCourts.current.map((c) => c.id === court.id ? court : c) : [...currentCourts.current, court];
    currentCourts.current = next;
    setCourts(next);
    onChange(next);
    showToast(`${court.name} saved.`);
    router.refresh();
  }
  function deleted(court: Court) {
    const next = currentCourts.current.filter((c) => c.id !== court.id);
    currentCourts.current = next;
    setCourts(next);
    onChange(next);
    showToast(`${court.name} deleted.`);
    router.refresh();
  }
  return (
    <section id="venue-courts" className="console-panel settings-card">
      <header className="settings-card-heading">
        <span className="settings-card-icon"><CalendarDays size={20} /></span>
        <div><h2>Courts</h2></div>
        <span className="subtle-pill court-count">{activeCourts(courts).length} active · {courts.length} total</span>
      </header>
      <div className="settings-card-body">
        {!ready && <div className="notice notice-warning" role="status">Court management is awaiting setup. Your existing courts remain available; court changes are disabled for now.</div>}
        <div className="court-manager-list">
          {courts.map((court) => <CourtRow key={`${court.id}:${court.revision}`} court={court} ready={ready} onSaved={saved} onDelete={() => setDeleting(court)} />)}
        </div>
        {!courts.length && <p className="small-print">No courts yet. Add your first court to get started.</p>}
        <form className="court-add-form" onSubmit={(event) => {
          event.preventDefault(); setError("");
          startTransition(async () => {
            const result = await saveCourt({ id: null, revision: null, name, active: true });
            if (result.error) setError(result.error);
            else if (result.court) { saved(result.court); setName(""); }
          });
        }}>
          <label className="field"><span>New court name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60}
              placeholder={`Court ${Math.max(0, ...courts.map((c) => c.id)) + 1}`} disabled={!ready || pending || courts.length >= 100} />
          </label>
          <button className="console-button primary" disabled={!ready || pending || courts.length >= 100}>
            <Plus size={16} />{pending ? "Adding…" : "Add court"}
          </button>
        </form>
        {error && <div className="error-message" role="alert">{error}</div>}
        <details className="workspace-disclosure">
          <summary>About deactivating and deleting courts</summary>
          <p className="small-print">Inactive courts keep their booking history. Resolve upcoming bookings, blocks, and shared open-play reservations before deactivating. Only courts without booking or block records can be deleted. Adding courts does not change open-play player limits.</p>
        </details>
      </div>
      {deleting && (
        <DeleteCourtModal court={deleting} closing={deleteClosing} onClose={() => setDeleting(null)}
          onDeleted={() => { deleted(deleting); setDeleting(null); }} />
      )}
    </section>
  );
}

function CourtRow({ court, ready, onSaved, onDelete }: {
  court: Court; ready: boolean; onSaved: (court: Court) => void; onDelete: () => void;
}) {
  const [name, setName] = useState(court.name);
  const [active, setActive] = useState(court.active);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const changed = name.trim() !== court.name || active !== court.active;
  return <form className="court-manager-row" onSubmit={(event) => {
    event.preventDefault(); setError("");
    startTransition(async () => {
      const result = await saveCourt({ id: court.id, revision: court.revision, name, active });
      if (result.error) setError(result.error);
      else if (result.court) onSaved(result.court);
    });
  }}>
    <label className="field"><span>Court #{court.id}</span>
      <input aria-label={`Name for court ${court.id}`} value={name} maxLength={60} required
        onChange={(e) => setName(e.target.value)} disabled={!ready || pending} />
    </label>
    <label className="court-active-toggle"><input type="checkbox" checked={active}
      aria-label={`Active court ${court.id}`} onChange={(e) => setActive(e.target.checked)} disabled={!ready || pending} />Active</label>
    <div className="court-row-actions">
      <button className="console-button" aria-label={`Save court ${court.id}`} disabled={!ready || pending || !changed}>
        <Save size={15} />{pending ? "Saving…" : "Save"}
      </button>
      <button type="button" className="console-button court-delete-button" aria-label={`Delete court ${court.id}`}
        disabled={!ready || pending} onClick={onDelete}>
        <Trash2 size={15} />Delete
      </button>
    </div>
    {error && <div className="error-message court-row-error" role="alert">{error}</div>}
  </form>;
}

const filterLabels = {
  all: "All records", upcoming: "Upcoming", cancelled: "Cancelled", expired: "Expired", blocked: "Court blocks",
};

function DeleteCourtModal({ court, closing, onClose, onDeleted }: {
  court: Court; closing: boolean; onClose: () => void; onDeleted: () => void;
}) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [history, setHistory] = useState<{ filter: HistoryFilter; page: number; data: CourtHistoryPage | null } | null>(null);
  const [loading, load] = useTransition();
  const historyButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const showingHistory = history !== null;
  useEffect(() => {
    if (showingHistory) backButton.current?.focus();
  }, [showingHistory]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [history]);
  function viewHistory(filter: HistoryFilter = "all", page = 1) {
    load(async () => {
      try {
        const data = await getCourtHistory({ id: court.id, filter, page });
        setHistory({ filter, page, data });
      } catch {
        setHistory({ filter, page, data: null });
      }
    });
  }
  const counts = history?.data?.counts;
  const bookings = counts ? counts.all - counts.blocked : 0;
  const pages = counts && history ? Math.ceil(counts[history.filter] / historyPageSize) : 0;
  return <Modal title={history ? "Court history" : "Delete court?"} closing={closing} onClose={() => !pending && onClose()}
    className={history ? styles.dialog : undefined}>
    {history ? <div className={styles.history} aria-busy={loading}>
      <div className={styles.heading}>
        <button className="console-button" type="button" ref={backButton} disabled={loading} onClick={() => {
          setHistory(null);
          requestAnimationFrame(() => historyButton.current?.focus());
        }}><ArrowLeft size={16} aria-hidden="true" />Back</button>
        <strong>{court.name}</strong>
      </div>
      {!counts || !history.data ? <div className={styles.feedback}>
        <p role="alert">Couldn’t load court history. Check your connection and manager access.</p>
        <button className="console-button" type="button" disabled={loading}
          onClick={() => viewHistory(history.filter, history.page)}>Try again</button>
      </div> : counts.all === 0 ? <p role="status">No bookings or blocks are linked to this court.</p> : <>
        <div className={styles.summary}>
          <strong>{bookings} {bookings === 1 ? "booking" : "bookings"} · {counts.blocked} {counts.blocked === 1 ? "block" : "blocks"}</strong>
          <p>Even cancelled and expired bookings prevent deletion. Deactivate the court to keep its history.</p>
        </div>
        <div className={styles.controls}>
          <select aria-label="Filter court history" value={history.filter} disabled={loading}
            onChange={e => viewHistory(e.target.value as HistoryFilter)}>
            {historyFilters.map(filter => <option key={filter} value={filter}>{filterLabels[filter]} ({counts[filter]})</option>)}
          </select>
          <span role="status">{loading ? "Loading…" : pages > 0 ? `Page ${history.page} of ${pages}` : "No matches"}</span>
        </div>
        {history.data.entries.length ? <ul className={styles.records} ref={list} aria-label="Court records" tabIndex={0}>
          {history.data.entries.map(row => <li key={row.id}>
            <div>
              <strong>{row.customer_name || (row.status === "blocked" ? "Court block" : "Guest")}</strong>
              <span data-status={row.status}>{bookingStatusLabel(row)}</span>
            </div>
            <div>
              <p>{formatDate(row.booking_date, { month: "short", day: "numeric", year: "numeric" })} · {formatHour(row.start_hour)} – {formatHour(row.start_hour + row.duration)}</p>
              <small>{row.reference}</small>
            </div>
          </li>)}
        </ul> : <p>No matching records for this court.</p>}
        {pages > 1 && <nav className={styles.controls} aria-label="Court history pages">
          <button type="button" className="console-button" disabled={loading || history.page <= 1}
            onClick={() => viewHistory(history.filter, history.page - 1)}>Previous</button>
          <button type="button" className="console-button" disabled={loading || history.page >= pages}
            onClick={() => viewHistory(history.filter, history.page + 1)}>Next</button>
        </nav>}
      </>}
    </div> : <>
      <p>Delete <strong>{court.name}</strong> (Court #{court.id})? This permanently removes the court. Courts with booking or block history must be deactivated instead.</p>
      {error && <div className="error-message" role="alert">{error}</div>}
      <div className="court-delete-actions">
        <button type="button" className={"console-button " + styles.view} ref={historyButton}
          disabled={pending || loading} onClick={() => viewHistory()}>
          <History size={16} aria-hidden="true" />{loading ? "Loading…" : "View history"}
        </button>
        <button type="button" className="console-button" disabled={pending} onClick={onClose}>Cancel</button>
        <button type="button" className="console-button court-delete-button" disabled={pending || loading} onClick={() => {
          setError("");
          startTransition(async () => {
            const result = await deleteCourt({ id: court.id, revision: court.revision });
            if (result.error) setError(result.error);
            else if (result.deletedId === court.id) onDeleted();
          });
        }}><Trash2 size={15} />{pending ? "Deleting…" : "Delete court"}</button>
      </div>
    </>}
  </Modal>;
}
