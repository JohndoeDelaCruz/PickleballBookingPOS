"use client";

import { useState, useTransition, type FormEvent } from "react";
import { posCommand } from "@/app/(workspace)/staff/actions";
import { peso } from "@/lib/pos";
import { Modal } from "./modal";
import { useToast } from "./toast";

export function MembershipCancellationDialog({ saleId, receiptNumber, memberName, planName, paidCents, paymentMethod,
  closing, onClose, onCancelled }: {
  saleId: string;
  receiptNumber: string;
  memberName: string;
  planName: string;
  paidCents: number;
  paymentMethod: "cash" | "gcash";
  closing: boolean;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const showToast = useToast();
  const [noPayment, setNoPayment] = useState(false);
  const [method, setMethod] = useState(paymentMethod);
  const [reason, setReason] = useState("");
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const disabled = pending || closing;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !verified || reason.trim().length < 3) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await posCommand(noPayment
          ? { op: "void_membership_sale", id: saleId, reason, verified }
          : { op: "refund", id: saleId, method, reason, restock: false, verified });
        if ("error" in result) {
          setError(result.error);
          return;
        }
        showToast(noPayment ? "Membership cancelled. The payment entry was reversed." : "Membership cancelled and refund recorded.");
        onCancelled();
      } catch {
        setError("Connection interrupted. Check Transactions for the reversal before trying again.");
      }
    });
  }

  return <Modal title="Cancel membership sale" closing={closing} onClose={() => !disabled && onClose()}>
    <form className="form-stack" onSubmit={submit} aria-busy={pending}>
      <dl className="membership-payment-details">
        <div><dt>Member</dt><dd>{memberName}</dd></div>
        <div><dt>Plan</dt><dd>{planName}</dd></div>
        <div><dt>Receipt</dt><dd>{receiptNumber}</dd></div>
        <div><dt>{noPayment ? "Amount to reverse" : "Full refund"}</dt><dd><strong>{peso(paidCents)}</strong></dd></div>
      </dl>
      <p className="small-print">
        Cancelling ends the membership and keeps the receipt in Transactions.
      </p>
      <label className="field">
        <span>Payment outcome</span>
        <select value={noPayment ? "void" : "refund"} disabled={disabled} onChange={(event) => {
          setNoPayment(event.target.value === "void");
          setVerified(false);
          setError("");
        }}>
          <option value="refund">Payment returned to customer</option>
          <option value="void">No payment collected</option>
        </select>
      </label>
      {(!noPayment || paymentMethod === "gcash") && <p className="small-print">
        {noPayment ? "An open register shift is required to record this GCash correction."
          : "Return the full payment before recording the refund from an open register shift."}
      </p>}
      {!noPayment && <label className="field">
        <span>Refund method</span>
        <select value={method} disabled={disabled} onChange={(event) => {
          setMethod(event.target.value === "gcash" ? "gcash" : "cash");
          setVerified(false);
        }}>
          <option value="cash">Cash</option>
          <option value="gcash">GCash</option>
        </select>
      </label>}
      <label className="field">
        <span>Reason</span>
        <input required minLength={3} maxLength={200} value={reason} disabled={disabled}
          onChange={(event) => setReason(event.target.value)} placeholder="For example, wrong account selected" />
      </label>
      <label className="toggle-field">
        <input type="checkbox" required checked={verified} disabled={disabled} onChange={(event) => setVerified(event.target.checked)} />
        <span>{noPayment ? "I confirm that no payment was collected for this sale." : "I returned the full payment to the customer."}</span>
      </label>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="membership-plan-actions">
        <button type="submit" className="button button-dark" disabled={disabled || reason.trim().length < 3 || !verified}>
          {pending ? "Cancelling…" : noPayment ? "Cancel sale and reverse entry" : "Cancel sale and record refund"}
        </button>
        <button type="button" className="button button-outline" disabled={disabled} onClick={onClose}>Keep membership</button>
      </div>
    </form>
  </Modal>;
}
