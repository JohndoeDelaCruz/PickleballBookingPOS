"use client";

import { useState, useTransition, type FormEvent } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import styles from "@/app/membership/membership.module.css";
import { membershipApplicationAction } from "@/app/membership/apply/actions";
import { money } from "@/lib/booking";
import type { MembershipPlanId, MembershipPlan } from "@/lib/membership";
import { membershipTerms, type MembershipApplication } from "@/lib/membership-applications";
import { Modal } from "./modal";
import { useToast } from "./toast";

export function MembershipApplicationForm({ plans, selected, application, paymentsReady }: {
  plans: MembershipPlan[];
  selected: MembershipPlanId;
  application: MembershipApplication | null;
  paymentsReady: boolean;
}) {
  const showToast = useToast();
  const [planId, setPlanId] = useState(selected);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [pending, startTransition] = useTransition();
  const plan = plans.find(({ id }) => id === planId);
  const revision = plan?.revision;
  const canStart = paymentsReady && plan && revision != null && plan.details.price_cents > 0;

  function run(input: unknown, confirmation?: string) {
    if (pending) return;
    setError("");
    startTransition(async () => {
      const result = await membershipApplicationAction(input);
      if ("error" in result) setError(result.error);
      else {
        setReference("");
        setConfirmCancel(false);
        if (confirmation) showToast(confirmation);
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (application) run({ action: "submit", id: application.id, reference }, "Payment reference submitted for review.");
    else if (canStart) run({ action: "start", plan: planId, revision });
  }

  const selection = application ?? plan?.details;
  const term = membershipTerms[application?.plan_id ?? planId];
  return <section aria-labelledby="membership-payment-heading">
    <form className={styles.checkout} onSubmit={submit}>
      {application ? (
        <div className={styles.sheet}>
          <h2 id="membership-payment-heading">Pay with GCash</h2>
          <dl className={styles.rows}>
            <div><dt>Account name</dt><dd>{application.gcash_name}</dd></div>
            {application.gcash_number && <div><dt>GCash number</dt><dd>{application.gcash_number}</dd></div>}
          </dl>
          {application.gcash_qr_url && (
            <a className={styles.qr} href={application.gcash_qr_url} target="_blank" rel="noreferrer" aria-label="Open GCash QR image">
              <img src={application.gcash_qr_url} alt="Venue GCash payment QR" />
              <span>Open QR image <ArrowUpRight size={15} aria-hidden="true" /></span>
            </a>
          )}
        </div>
      ) : (
        <div className={styles.sheet}>
          <h2 id="membership-payment-heading">Choose a plan</h2>
          <div className={styles.choices} role="radiogroup" aria-labelledby="membership-payment-heading">
            {plans.map(({ id, details }) => (
              <label key={id}>
                <input type="radio" name="plan" value={id} checked={planId === id} disabled={pending}
                  onChange={() => { setPlanId(id); setError(""); }} />
                <span><strong>{details.plan_name}</strong>{membershipTerms[id]}</span>
                <strong>{money(details.price_cents / 100)}</strong>
              </label>
            ))}
          </div>
        </div>
      )}
      <div className={styles.sheet}>
        <h2>{application ? "Confirm payment" : "Plan summary"}</h2>
        {selection && (
          <dl className={styles.rows} aria-live="polite" aria-atomic="true">
            <div><dt>Plan</dt><dd>{selection.plan_name}</dd></div>
            <div><dt>Term from activation</dt><dd>{term}</dd></div>
            <div className={styles.total}><dt>Amount due</dt><dd>{money(selection.price_cents / 100)}</dd></div>
          </dl>
        )}
        {application ? <>
          <p>Send the exact amount in GCash, then enter the reference from your transaction receipt.</p>
          <label className={styles.reference}>
            GCash reference number
            <input required minLength={6} maxLength={40} autoComplete="off" value={reference} disabled={pending}
              onChange={(event) => setReference(event.target.value)} />
          </label>
        </> : canStart ? (
          <p>Staff will activate your membership after verifying your GCash payment.</p>
        ) : <p className="notice notice-warning">Online payment is unavailable for this plan. Contact the venue to apply.</p>}
        {error && !confirmCancel && <p className="error-message" role="alert">{error}</p>}
        <button className={styles.apply} disabled={pending || (!application && !canStart)}>
          {pending ? "Please wait…" : application ? "Submit payment reference" : "Continue to GCash"}
          {!pending && <ArrowRight size={17} aria-hidden="true" />}
        </button>
        {application && <button type="button" className={styles.cancel} disabled={pending}
          onClick={() => { setError(""); setConfirmCancel(true); }}>Cancel unpaid application</button>}
      </div>
    </form>
    {confirmCancel && application && <Modal title="Cancel this application?" onClose={() => !pending && setConfirmCancel(false)}>
      <p>Cancel only if you haven’t sent the GCash payment.</p>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className={styles.confirmActions}>
        <button type="button" className="button button-dark" disabled={pending}
          onClick={() => run({ action: "cancel", id: application.id }, "Membership application cancelled.")}>Cancel application</button>
        <button type="button" className="button button-outline" disabled={pending} onClick={() => setConfirmCancel(false)}>Keep application</button>
      </div>
    </Modal>}
  </section>;
}
