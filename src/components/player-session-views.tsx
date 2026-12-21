"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { WorkspaceTabs } from "./workspace-tabs";
import styles from "./player-session.module.css";

export function PlayerSessionViews<T extends string>({ id, label, initialView, views, onViewChange }: {
  id: string;
  label: string;
  initialView: T;
  views: readonly { id: T; label: string; content: ReactNode }[];
  onViewChange?: (view: T) => void;
}) {
  const [selected, setSelected] = useState(initialView);
  const selectedIndex = views.findIndex(({ id }) => id === selected);
  function select(view: T) {
    setSelected(view);
    onViewChange?.(view);
  }
  return (
    <>
      <div className={styles.views} style={{
        "--view-count": views.length, "--view-index": selectedIndex,
      } as CSSProperties}>
        <WorkspaceTabs id={id} label={label} items={views} value={selected} onChange={select} />
      </div>
      {views.map(({ id: view, content }) => (
        <div key={view} className={styles.viewPanel} role="tabpanel" tabIndex={0}
          id={`${id}-panel-${view}`} aria-labelledby={`${id}-tab-${view}`} hidden={view !== selected}>
          {content}
        </div>
      ))}
    </>
  );
}
