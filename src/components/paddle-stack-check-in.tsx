"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ChevronRight, LoaderCircle, Search, UserPlus, X } from "lucide-react";
import { z } from "zod";
import { stackError, stackSkillLabels, type StackBoard, type StackSkill } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import styles from "./paddle-stack.module.css";

const accountSchema = z.object({
  id: z.uuid(),
  full_name: z.string().nullable(),
  email: z.string(),
  skill_level: z.enum(Object.keys(stackSkillLabels) as StackSkill[]).nullable(),
  checked_in: z.boolean(),
  return_queue_number: z.string().nullable(),
});

type Account = z.infer<typeof accountSchema>;
type AccountLookup = { query: string; session: string } &
  ({ matches: Account[]; error?: never } | { error: string; matches?: never });

export type StackCheckIn =
  | { account: Account }
  | { name: string; id: string; skill: StackSkill | "" };

export function SkillOptions() {
  return <>
    <option value="">Unrated</option>
    {Object.entries(stackSkillLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
  </>;
}

export function PaddleStackCheckIn({ board, disabled, onCheckIn }: {
  board: StackBoard;
  disabled: boolean;
  onCheckIn: (player: StackCheckIn) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<"account" | "guest">("account");
  const [query, setQuery] = useState("");
  const [lookup, setLookup] = useState<AccountLookup | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [composing, setComposing] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [name, setName] = useState("");
  const [skill, setSkill] = useState<StackSkill | "">("");
  const searchInput = useRef<HTMLInputElement>(null);
  const addToQueue = useRef<HTMLButtonElement>(null);
  const searchId = useId();
  const guestId = useRef<string | null>(null);
  const full = board.capacity !== null && board.checked_in >= board.capacity;
  const locked = disabled || full;
  const term = query.trim();
  const session = board.id;
  const canSearch = mode === "account" && !account && !locked && !composing && term.length >= 2;
  const currentLookup = canSearch && lookup?.query === term && lookup.session === session ? lookup : null;
  const matches = currentLookup?.matches;
  const searching = canSearch && !currentLookup;

  useEffect(() => {
    if (account) addToQueue.current?.focus({ preventScroll: true });
  }, [account]);

  useEffect(() => {
    if (!canSearch) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { data, error } = await createClient().rpc("paddle_stack_find_accounts", {
          p_session: session, p_query: term,
        }).abortSignal(controller.signal);
        if (error) throw error;
        if (!controller.signal.aborted) {
          setLookup({ query: term, session, matches: z.array(accountSchema).parse(data) });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLookup({ query: term, session, error: stackError(error, "Player accounts couldn’t be loaded.") });
        }
      }
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [canSearch, searchAttempt, session, term]);

  function updateQuery(value: string) {
    setQuery(value);
    if (value.trim() !== term) setLookup(null);
  }

  const canSubmit = mode === "account" ? Boolean(account) : name.trim().length >= 2;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || !canSubmit) return;
    if (mode === "account") {
      if (account && await onCheckIn({ account })) {
        setAccount(null);
        setQuery("");
        setLookup(null);
      }
      return;
    }
    guestId.current ??= crypto.randomUUID();
    if (await onCheckIn({ name: name.trim(), id: guestId.current, skill })) {
      setName("");
      setSkill("");
      guestId.current = null;
    }
  }

  return (
    <form onSubmit={submit} className={`panel ${styles.panel} ${styles.checkIn}`} aria-labelledby="stack-check-in">
      <div className={styles.checkInHeader}>
        <div>
          <h2 id="stack-check-in">Check in a player</h2>
          <p className={styles.muted}>{board.checked_in}{board.capacity !== null ? ` / ${board.capacity}` : ""} checked in{full ? " · Session full" : ""}</p>
        </div>
        <div className={styles.checkInModes} role="group" aria-label="Check-in type">
          <button type="button" aria-pressed={mode === "account"} disabled={locked} onClick={() => setMode("account")}>
            Registered player
          </button>
          <button type="button" aria-pressed={mode === "guest"} disabled={locked} onClick={() => {
            setMode("guest");
            setComposing(false);
            setLookup(null);
          }}>Guest</button>
        </div>
      </div>

      {mode === "account" ? (
        <>
          {account ? (
            <div className={styles.checkInAccount}>
              <div>
                <strong>{account.full_name || "Player"}</strong>
                <span>{account.email} · {account.skill_level ? stackSkillLabels[account.skill_level] : "Unrated"}</span>
              </div>
              <button type="button" className="button button-small" disabled={locked} onClick={() => {
                setAccount(null);
                setLookup(null);
              }}>Change</button>
            </div>
          ) : (
            <div className={styles.checkInSearch}>
              <label htmlFor={searchId}>Find a player account</label>
              <div className={styles.checkInSearchField}>
                <Search className={styles.checkInSearchIcon} size={18} aria-hidden="true" />
                <input ref={searchInput} id={searchId} type="search" placeholder="Name or full email address"
                  maxLength={254} value={query} disabled={locked} autoComplete="off" spellCheck={false}
                  aria-controls={matches?.length ? `${searchId}-results` : undefined}
                  onChange={(event) => updateQuery(event.target.value)}
                  onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
                  }} />
                <div className={styles.checkInSearchActions}>
                  {searching && <LoaderCircle className={styles.checkInSearchSpinner} size={16} aria-hidden="true" />}
                  {query && <button type="button" disabled={locked} aria-label="Clear player search" onClick={() => {
                    updateQuery("");
                    searchInput.current?.focus();
                  }}><X size={14} aria-hidden="true" /></button>}
                </div>
              </div>
            </div>
          )}
          {currentLookup?.error && <div className={styles.checkInSearchError}>
            <p className="error-message" role="alert">{currentLookup.error}</p>
            <button type="button" className="button button-small" onClick={() => {
              setLookup(null);
              setSearchAttempt((attempt) => attempt + 1);
              searchInput.current?.focus();
            }}>Try again</button>
          </div>}
          <p className={matches?.length === 0 ? styles.checkInNoResults : "sr-only"} role="status">
            {searching ? "Searching for player accounts…" : matches?.length === 0 ? "No confirmed player accounts found."
              : matches?.length ? `${matches.length} matching ${matches.length === 1 ? "account" : "accounts"}` : ""}
          </p>
          {matches && matches.length > 0 && (
            <ul className={styles.checkInResults} id={`${searchId}-results`} aria-label="Matching player accounts">
              {matches.map((match) => (
                <li key={match.id}>
                  <button type="button" className={styles.checkInResult} disabled={locked || match.checked_in}
                    onClick={() => setAccount(match)}>
                    <span className={styles.checkInResultIdentity}>
                      <strong>{match.full_name || "Player"}</strong>
                      <span>{match.email}</span>
                    </span>
                    {match.checked_in ? <small>Already checked in</small> : <ChevronRight size={16} aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className={styles.checkInGuest}>
          <label className="field">
            <span>Display name</span>
            <input placeholder="First name or nickname" value={name} maxLength={40} minLength={2} required
              disabled={locked} onChange={(event) => {
                setName(event.target.value);
                guestId.current = null;
              }} />
          </label>
          {board.next_players && <label className="field">
            <span>Skill level</span>
            <select value={skill} disabled={locked} onChange={(event) => {
              setSkill(event.target.value as StackSkill | "");
              guestId.current = null;
            }}>
              <SkillOptions />
            </select>
          </label>}
        </div>
      )}

      {(mode === "guest" || account) && (
        <button ref={addToQueue} type="submit" className={`button button-dark ${styles.checkInSubmit}`} disabled={locked || !canSubmit}>
          <UserPlus size={17} aria-hidden="true" /> Add to queue
        </button>
      )}
    </form>
  );
}
