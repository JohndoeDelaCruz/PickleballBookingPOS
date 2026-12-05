"use client";

import { useState } from "react";
import { GripVertical, Plus, X } from "lucide-react";
import type { StackPlayer } from "@/lib/paddle-stack";
import { Modal } from "./modal";
import styles from "./paddle-stack.module.css";

const playerDragType = "application/x-paddle-stack-player";
const lineupSize = 4;

export function PickStackPlayers({ court, waiting, available, error, busy, closing, onClose, onStart }: {
  court: string;
  waiting: StackPlayer[];
  available: boolean;
  error: string;
  busy: boolean;
  closing: boolean;
  onClose: () => void;
  onStart: (players: string[]) => Promise<void>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const waitingById = new Map(waiting.map((player) => [player.id, player]));
  const lineup = selected.flatMap((id) => waitingById.get(id) ?? []);
  const lineupIds = new Set(lineup.map((player) => player.id));
  const disabled = busy || closing || !available;
  const canAdd = !disabled && lineup.length < lineupSize;

  function addPlayer(id: string) {
    if (canAdd && waitingById.has(id) && !lineupIds.has(id)) {
      setSelected([...lineupIds, id]);
    }
  }

  return (
    <Modal title={`Pick players for ${court}`} className={styles.lineupModal}
      closing={closing} onClose={() => !busy && onClose()}>
      <p className={styles.muted}>Drag or tap four waiting players to choose who plays. Paddle Stack will pair the teams.</p>
      <div className={styles.lineupColumns}>
        <section aria-label="Waiting players" className={styles.lineupGroup}>
          <h3>Waiting players</h3>
          <ul className={styles.lineupList}>
            {waiting.filter((player) => !lineupIds.has(player.id)).map((player) => (
              <li key={player.id}>
                <button className={styles.lineupPlayer} type="button" draggable={canAdd} disabled={!canAdd}
                  aria-label={`Add ${player.name} to lineup`}
                  onDragStart={(event) => {
                    event.dataTransfer.setData(playerDragType, player.id);
                    event.dataTransfer.effectAllowed = "move";
                    setDragging(true);
                  }}
                  onDragEnd={() => setDragging(false)} onClick={() => addPlayer(player.id)}>
                  <GripVertical size={16} aria-hidden="true" />
                  <span>{player.name}</span>
                  <Plus size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {waiting.length === lineup.length && <p className={styles.muted}>No other players are waiting.</p>}
        </section>
        <section aria-label="Selected lineup" className={styles.lineupDrop} data-dragging={dragging || undefined}
          onDragOver={(event) => {
            if (!canAdd || !event.dataTransfer.types.includes(playerDragType)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addPlayer(event.dataTransfer.getData(playerDragType));
          }}>
          <h3>Lineup <span aria-live="polite">{lineup.length} / {lineupSize}</span></h3>
          <ol className={styles.lineupList}>
            {lineup.map((player) => (
              <li key={player.id}>
                <button className={styles.lineupPlayer} type="button" disabled={busy || closing}
                  aria-label={`Remove ${player.name} from lineup`}
                  onClick={() => setSelected((current) => current.filter((id) => id !== player.id))}>
                  <span>{player.name}</span><X size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
          {!lineup.length && <p className={styles.muted}>Drop players here</p>}
        </section>
      </div>
      {lineup.length < selected.length && !busy && !closing && (
        <p className="notice" role="status">A selected player is no longer waiting. Review the lineup.</p>
      )}
      {!available && !busy && !closing && (
        <p className="notice" role="status">This court isn’t ready to start a game. Check the court and session.</p>
      )}
      {error && !closing && <p className="error-message" role="alert">{error}</p>}
      <div className={styles.lineupActions}>
        <button type="button" className="button button-small" disabled={busy || closing} onClick={onClose}>Cancel</button>
        <button type="button" className="button button-dark button-small" disabled={disabled || lineup.length !== lineupSize}
          onClick={() => void onStart([...lineupIds])}>{busy ? "Starting…" : "Start game"}</button>
      </div>
    </Modal>
  );
}
