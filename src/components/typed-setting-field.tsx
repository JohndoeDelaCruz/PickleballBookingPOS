"use client";

import { useId, useState, type ReactNode, type Ref } from "react";
import {
  formatSettingTime,
  parseSettingHour,
  parseSettingNumber,
} from "@/lib/settings-input";

export function TypedSettingField({
  label,
  name,
  ariaLabel,
  value,
  kind = "money",
  min,
  max,
  optional = false,
  hint,
  error,
  placeholder,
  action,
  inputRef,
  disabled = false,
  onDraftChange,
  onChange,
}: {
  label: string;
  name?: string;
  ariaLabel?: string;
  value: number | null;
  kind?: "money" | "integer" | "hour";
  min: number;
  max: number;
  optional?: boolean;
  hint?: string;
  error?: string;
  placeholder?: string;
  action?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  disabled?: boolean;
  onDraftChange?: (error?: string) => void;
  onChange: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState(() =>
    kind === "hour"
      ? formatSettingTime(value)
      : value === null
        ? ""
        : String(value),
  );
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  function parse(text: string) {
    return kind === "hour"
      ? parseSettingHour(text, { min, max, optional })
      : parseSettingNumber(text, {
          min,
          max,
          optional,
          integer: kind === "integer",
        });
  }
  const input = (
    <input
      id={inputId}
      name={name}
      aria-label={ariaLabel}
      ref={inputRef}
      type={kind === "hour" ? "time" : "text"}
      step={kind === "hour" ? 3600 : undefined}
      inputMode={
        kind === "hour" ? undefined : kind === "integer" ? "numeric" : "decimal"
      }
      value={draft}
      disabled={disabled}
      required={!optional}
      maxLength={kind === "hour" ? undefined : 14}
      placeholder={kind === "hour" ? undefined : placeholder}
      aria-describedby={[hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined}
      aria-invalid={error ? true : undefined}
      autoComplete="off"
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        const result = parse(text);
        onDraftChange?.(result.error);
        event.currentTarget.setCustomValidity(result.error ?? "");
        if (result.error === undefined) onChange(result.value);
      }}
      onBlur={(event) =>
        event.currentTarget.setCustomValidity(parse(draft).error ?? "")
      }
    />
  );
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      {action ? (
        <div className="field-control-row">
          {input}
          {action}
        </div>
      ) : (
        input
      )}
      {hint && <small id={hintId}>{hint}</small>}
      {error && <small id={errorId} className="settings-field-error" role="alert">{error}</small>}
    </div>
  );
}
