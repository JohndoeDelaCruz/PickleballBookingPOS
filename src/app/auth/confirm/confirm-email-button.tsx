"use client";

import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";

export function ConfirmEmailButton() {
  const { pending } = useFormStatus();

  return (
    <>
      <button className="button button-lime" type="submit" disabled={pending}>
        {pending ? "Confirming…" : "Confirm and continue"}
        {pending ? <LoaderCircle size={18} className="motion-safe:animate-spin" aria-hidden="true" /> : <ArrowUpRight size={18} aria-hidden="true" />}
      </button>
      <span className="sr-only" role="status">{pending ? "Confirming your email…" : ""}</span>
    </>
  );
}
