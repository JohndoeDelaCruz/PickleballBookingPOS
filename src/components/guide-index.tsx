"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, List } from "lucide-react";
import styles from "./guide.module.css";

type Topic = { id: string; title: string };

export function GuideIndex({ label, sections }: { label: string; sections: Topic[] }) {
  const [active, setActive] = useState(sections[0].id);

  useEffect(() => {
    const targets = sections.map(({ id }) => document.getElementById(id));
    const trackSection = () => {
      const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const current = targets.filter(target => target && target.getBoundingClientRect().top <= top + 36).at(-1);
      const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      // The last few headings can share a scroll position on tall screens.
      const linked = targets.find(target => target && target.id === location.hash.slice(1));
      if (atEnd && linked && linked.getBoundingClientRect().top >= top - 2) {
        setActive(linked.id);
      } else {
        setActive(atEnd ? sections[sections.length - 1].id : current?.id ?? sections[0].id);
      }
    };
    trackSection();
    window.addEventListener("scroll", trackSection, { passive: true });
    window.addEventListener("resize", trackSection);
    window.addEventListener("hashchange", trackSection);
    return () => {
      window.removeEventListener("scroll", trackSection);
      window.removeEventListener("resize", trackSection);
      window.removeEventListener("hashchange", trackSection);
    };
  }, [sections]);

  const links = (
    <div className={styles.links}>
      {sections.map(({ id, title }) => (
        <a href={`#${id}`} key={id} aria-current={active === id ? "location" : undefined}
          onClick={event => {
            const menu = event.currentTarget.closest("details");
            if (menu) menu.open = false;
          }}>
          {title}<ChevronRight size={16} aria-hidden="true" />
        </a>
      ))}
    </div>
  );
  return (
    <nav className={styles.index} aria-label={`${label} sections`}>
      <div className={styles.desktop}>
        <h2>On this page</h2>
        {links}
      </div>
      <details className={styles.mobile}>
        <summary>
          <List size={18} aria-hidden="true" /> Jump to section
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        {links}
      </details>
    </nav>
  );
}
