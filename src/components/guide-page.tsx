import type { ReactNode } from "react";
import { ArrowUp, type LucideIcon } from "lucide-react";
import { GuideIndex } from "./guide-index";
import booking from "./booking-layout.module.css";
import layout from "./player-page.module.css";
import styles from "./guide.module.css";

type GuideSection = {
  id: string;
  title: string;
  icon: LucideIcon;
  content: ReactNode;
};

export function GuidePage({ label, sections, children, footer, resort = false }: {
  label: string;
  sections: GuideSection[];
  children: ReactNode;
  footer: ReactNode;
  resort?: boolean;
}) {
  return (
    <main id="main" className={`${layout.page} player-dashboard ${resort ? styles.resort : ""}`}>
      <header className={`${booking.banner} ${styles.banner}`} data-resort={resort || undefined}>
        {children}
      </header>

      <div className={styles.layout}>
        <GuideIndex label={label} sections={sections.map(({ id, title }) => ({ id, title }))} />
        <div className={styles.sheet}>
          {sections.map(({ id, icon: Icon, title, content }) => (
            <section key={id} id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className={styles.section}>
              <h2 id={`${id}-title`}>
                <span><Icon size={21} aria-hidden="true" /></span>
                {title}
              </h2>
              {content}
            </section>
          ))}
        </div>
      </div>

      <div className={styles.signoff}>
        <div>{footer}</div>
        <a href="#main">Back to top <ArrowUp size={16} aria-hidden="true" /></a>
      </div>
    </main>
  );
}
