"use client";

import { useEffect, useState } from "react";

export function WorkspaceTabs<T extends string>({ id, label, items, value, onChange, adaptive = false }: {
  id: string;
  label: string;
  items: readonly { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  adaptive?: boolean;
}) {
  const [vertical, setVertical] = useState(false);
  useEffect(() => {
    if (!adaptive) return;
    const query = window.matchMedia("(min-width: 1180px)");
    const update = () => setVertical(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [adaptive]);
  const forwardKey = vertical ? "ArrowDown" : "ArrowRight";
  const backwardKey = vertical ? "ArrowUp" : "ArrowLeft";
  return <div className={`workspace-tabs${adaptive ? " workspace-section-tabs" : ""}`} role="tablist"
    aria-label={label} aria-orientation={vertical ? "vertical" : "horizontal"}>
    {items.map((item, index) => <button key={item.id} type="button" role="tab"
      id={`${id}-tab-${item.id}`} aria-controls={`${id}-panel-${item.id}`}
      aria-selected={value === item.id} tabIndex={value === item.id ? 0 : -1}
      onClick={() => onChange(item.id)} onKeyDown={(event) => {
        const next = event.key === forwardKey ? (index + 1) % items.length
          : event.key === backwardKey ? (index + items.length - 1) % items.length
          : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : undefined;
        if (next === undefined) return;
        event.preventDefault();
        onChange(items[next].id);
        document.getElementById(`${id}-tab-${items[next].id}`)?.focus();
      }}>{item.label}</button>)}
  </div>;
}
