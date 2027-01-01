import { Check } from "lucide-react";
import styles from "./booking-layout.module.css";

export type BookingStep = "selection" | "details" | "review";

export function BookingSteps({ step, onBack, disabled }: {
  step: BookingStep;
  onBack: (target: "selection" | "details") => void;
  disabled?: boolean;
}) {
  const steps = ["selection", "details", "review"] as const;
  const current = steps.indexOf(step);
  return (
    <ol className={styles.steps} aria-label="Booking progress">
      {steps.map((item, index) => {
        const content = <><span>{index < current ? <Check size={15} aria-hidden="true" /> : index + 1}</span>{item}</>;
        return <li key={item} aria-current={item === step ? "step" : undefined}>
          {index < current && item !== "review"
            ? <button type="button" onClick={() => onBack(item)} disabled={disabled}>{content}</button>
            : <div>{content}</div>}
        </li>;
      })}
    </ol>
  );
}
