"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { staffResortAction } from "@/app/resort/actions";
import { money } from "@/lib/booking";
import { resortStatusLabels, resortStayTime, type ResortBooking } from "@/lib/resort";
import { Modal } from "./modal";
import { useAnimatedModal } from "./use-animated-modal";
import { useToast } from "./toast";
import styles from "./resort.module.css";

const resortActions = {
  verify: { title: "Review GCash payment", button: "Confirm payment", feedback: "Payment confirmed.", destructive: false },
  reject: { title: "Reject GCash payment?", button: "Reject payment", feedback: "Payment rejected.", destructive: true },
  cancel: { title: "Cancel resort reservation?", button: "Cancel reservation", feedback: "Reservation cancelled.", destructive: true },
  no_show: { title: "Mark guest as no-show?", button: "Mark no-show", feedback: "Reservation marked no-show.", destructive: true },
  balance: { title: "Record balance payment", button: "Record payment", feedback: "Balance payment recorded.", destructive: false },
} as const;
type ResortAction = keyof typeof resortActions;

export function ResortAdminBooking({ booking: r, manager }: { booking: ResortBooking; manager: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition(), [error, setError] = useState("");
  const [action, setAction, closing] = useAnimatedModal<{ kind: ResortAction; reference: string }>();
  const [method, setMethod] = useState("cash");
  const run = (kind: ResortAction, reference = "") => {
    setError("");
    setAction({ kind, reference });
  };
  const prompt = action && resortActions[action.kind];
  const paymentAction = action?.kind === "verify" || action?.kind === "reject" || action?.kind === "balance";
  function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || pending || closing) return;
    setError("");
    start(async () => {
      try {
        const result = await staffResortAction(r.id, action.kind, action.kind === "balance" ? method : "gcash", action.reference);
        if (result.error) setError(result.error);
        else {
          toast(resortActions[action.kind].feedback);
          setAction(null);
          router.refresh();
        }
      } catch {
        setError("Couldn’t confirm the change. Refresh the reservation and try again.");
      }
    });
  }
  return <article className={`${styles.booking} ${styles.adminBooking}`}><header className={styles.row}>
    <div><h2>{r.customer_name}</h2><p>{r.package_name} · {r.guest_count} guests · {resortStayTime(r)}</p>
      <p className="small-print">{r.reference} · {r.customer_phone}</p></div>
    <span data-status={r.status} className={styles.status}>{resortStatusLabels[r.status]}</span></header>
    <dl className={styles.bookingAmounts}>
      <div><dt>Total</dt><dd>{money(r.total_cents / 100)}</dd></div>
      <div><dt>Paid</dt><dd>{money(r.paid_cents / 100)}</dd></div>
      <div><dt>Balance</dt><dd>{money((r.total_cents-r.paid_cents)/100)}</dd></div>
    </dl>
    {r.payment_reference && r.status === "awaiting_verification" && <p>GCash reference {r.payment_reference} · Verify {money(r.initial_payment_cents/100)}</p>}
    <div className={styles.actions}>
      {manager && r.status === "awaiting_verification" && <button type="button" className="button button-small button-lime" disabled={pending} onClick={() => run("verify")}>Review GCash payment</button>}
      <Link href={`/admin/resort/${r.id}`} className="button button-small button-outline">{r.status === "confirmed" ? "Details & guest courts" : "View reservation"}</Link>
      {manager && ["awaiting_payment","awaiting_verification","confirmed"].includes(r.status) && <details className="booking-more-actions">
        <summary>More actions</summary>
        <div>
          {r.status === "awaiting_verification" && <button type="button" className="console-button small destructive" disabled={pending} onClick={() => run("reject")}>Reject payment</button>}
          <button type="button" className="console-button small destructive" disabled={pending} onClick={() => run("cancel")}>Cancel reservation</button>
          {r.status === "confirmed" && new Date(`${r.start_at}+08:00`).getTime() <= Date.now() && <button type="button" className="console-button small destructive" disabled={pending} onClick={() => run("no_show")}>Mark no-show</button>}
        </div>
      </details>}
    </div>
    {r.status === "confirmed" && r.paid_cents < r.total_cents && <details className={styles.collectBalance}>
      <summary>Collect balance</summary>
      <form className={styles.fields} onSubmit={event => { event.preventDefault(); run("balance", String(new FormData(event.currentTarget).get("reference") ?? "")); }}>
      <label className={styles.field}>Balance payment method<select value={method} onChange={e => setMethod(e.target.value)}><option value="cash">Cash</option><option value="gcash">GCash</option></select></label>
      {method === "gcash" && <label className={styles.field}>GCash reference<input name="reference" required minLength={6} maxLength={40} /></label>}
      <div className={styles.full}><button className="button button-small button-lime" disabled={pending}>Record balance payment</button></div>
      </form>
    </details>}
    {action && prompt && <Modal title={prompt.title} closing={closing} onClose={() => { if (!pending) setAction(null); }}>
      <form className={styles.stack} onSubmit={submitAction}>
        <p><strong>{r.customer_name}</strong> · {r.reference}</p>
        {paymentAction ? <>
          <dl className={styles.bookingAmounts}>
            <div><dt>Amount</dt><dd>{money((action.kind === "balance" ? r.total_cents - r.paid_cents : r.initial_payment_cents) / 100)}</dd></div>
            <div><dt>Payment method</dt><dd>{action.kind === "balance" && method === "cash" ? "Cash" : "GCash"}</dd></div>
            {(action.kind === "balance" ? action.reference : r.payment_reference) && <div><dt>Reference</dt><dd>{action.kind === "balance" ? action.reference : r.payment_reference}</dd></div>}
          </dl>
          <label className="checkbox-label"><input type="checkbox" required />
            {action.kind === "reject" ? "I checked GCash and could not match the payment." : action.kind === "balance" && method === "cash" ? "I received the cash payment." : "I matched the amount and reference in the venue's GCash account."}
          </label>
        </> : <p>This releases the reservation dates. Payments already recorded stay in the transaction history.</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="button" className="console-button" disabled={pending} onClick={() => setAction(null)}>Go back</button>
          <button type="submit" className={`console-button primary${prompt.destructive ? " destructive" : ""}`} disabled={pending || closing}>
            {pending ? "Saving…" : prompt.button}
          </button>
        </div>
      </form>
    </Modal>}
  </article>;
}
