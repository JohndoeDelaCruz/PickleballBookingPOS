"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, Check, Clock3 } from "lucide-react";
import { money } from "@/lib/booking";
import type { VenueSettings } from "@/lib/types";
import { Modal } from "./modal";
import { useToast } from "./toast";
import styles from "./booking-detail.module.css";

export function useHoldRemaining(expiresAt: string | null) {
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    if (!expiresAt) return;
    const deadline = Date.parse(expiresAt);
    const tick = () => setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);
  return expiresAt ? remaining : null;
}

type Result = Promise<{ error?: string }>;

export function ReservationPayment({
  venue, amount, remaining, instructions, cancelTitle, cancelMessage, onPayment, onCancel,
}: {
  venue: VenueSettings;
  amount: number;
  remaining: number | null;
  instructions: string;
  cancelTitle: string;
  cancelMessage: string;
  onPayment: (reference: string) => Result;
  onCancel: () => Result;
}) {
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [downloadError, setDownloadError] = useState(false);
  const router = useRouter();
  const showToast = useToast();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      const result = await onPayment(reference);
      if (result.error) setError(result.error);
      else {
        showToast("Payment reference submitted for review.");
        router.refresh();
      }
    });
  }
  function cancel() {
    setError("");
    startTransition(async () => {
      const result = await onCancel();
      if (result.error) setError(result.error);
      else {
        setCancelOpen(false);
        showToast("Reservation cancelled.");
        router.refresh();
      }
    });
  }
  async function downloadQr() {
    try {
      const response = await fetch(venue.gcash_qr_url);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      const extensions: Record<string, string> = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
      };
      if (!extensions[blob.type]) throw new Error("Unsupported QR image");
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `gcash-qr.${extensions[blob.type]}`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError(true);
    }
  }

  return (
    <>
      <section id="gcash-payment" className={styles.card} aria-labelledby="gcash-payment-title">
        <div className={styles.payHeading}>
          <div>
            <h2 id="gcash-payment-title">Pay with GCash</h2>
            <strong>{money(amount)}</strong>
          </div>
          {remaining !== null && (
            <div className={styles.timer} role="timer" aria-label="Time left to pay">
              <Clock3 size={16} aria-hidden="true" />
              {String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}
            </div>
          )}
        </div>
        <div className={styles.payment}>
          <p>
            Send exactly <strong>{money(amount)}</strong> and submit your reference before the hold expires.
            {instructions}
          </p>
          {venue.gcash_qr_url ? (
            <div className={styles.qr}>
              <img src={venue.gcash_qr_url} alt="Venue GCash payment QR" />
              <button type="button" onClick={downloadQr}>
                <ArrowDownToLine size={16} aria-hidden="true" /> Save QR image
              </button>
              {downloadError && (
                <p role="status">
                  Couldn’t download the QR.{" "}
                  <a href={venue.gcash_qr_url} target="_blank" rel="noreferrer">Open QR image</a> to save it.
                </p>
              )}
            </div>
          ) : (
            <div className="notice notice-warning">
              GCash QR is currently unavailable. Please contact the venue before paying.
            </div>
          )}
          <div className={styles.account}>
            <strong>{venue.gcash_name}</strong>
            {venue.gcash_number && <span>{venue.gcash_number}</span>}
          </div>
          <form onSubmit={submit}>
            <label htmlFor="gcash-reference">GCash reference number</label>
            <input
              id="gcash-reference"
              autoComplete="off"
              required
              minLength={6}
              maxLength={40}
              placeholder="From your GCash transaction"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
            {error && !cancelOpen && <div className="error-message" role="alert">{error}</div>}
            <button className={styles.primary} disabled={pending}>
              {pending && !cancelOpen ? "Submitting…" : "Submit payment reference"}
              <Check size={17} aria-hidden="true" />
            </button>
            <p>Staff will confirm your booking after verifying payment. Never share your GCash PIN or OTP.</p>
          </form>
          <button
            className={styles.cancel}
            disabled={pending}
            onClick={() => { setError(""); setCancelOpen(true); }}
          >
            Cancel unpaid reservation
          </button>
        </div>
      </section>
      {cancelOpen && (
        <Modal
          title={cancelTitle}
          onClose={() => { if (!pending) { setCancelOpen(false); setError(""); } }}
          className={styles.dialog}
        >
          <p>{cancelMessage}</p>
          {error && <div className="error-message" role="alert">{error}</div>}
          <div className={styles.choices}>
            <button disabled={pending} onClick={() => { setCancelOpen(false); setError(""); }}>Keep reservation</button>
            <button disabled={pending} onClick={cancel}>{pending ? "Cancelling…" : "Yes, cancel"}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
