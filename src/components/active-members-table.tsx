"use client";

import { formatDate } from "@/lib/booking";
import { membershipSectionHref, membershipSections, membershipReviewPageSize,
  type ActiveMembershipRow, type MembershipApplicationFocus, type MembershipPages } from "@/lib/membership-applications";
import { TablePagination } from "./table-pagination";
import { MembershipCancellationDialog } from "./membership-cancellation-dialog";
import { useAnimatedModal } from "./use-animated-modal";

export function ActiveMembersTable({ rows, count, pages, application }: {
  rows: ActiveMembershipRow[]; count: number; pages: MembershipPages; application?: MembershipApplicationFocus;
}) {
  const [selected, setSelected, closing] = useAnimatedModal<ActiveMembershipRow>();
  const sale = selected?.cancellable_sale;
  const showActions = rows.some((row) => row.cancellable_sale);
  return <>
    {rows.length === 0 ? <p className="panel-empty-note">There are no active members yet.</p> : <>
      <TablePagination count={count} page={pages.active} pageSize={membershipReviewPageSize} label="Active member pages"
        href={(next) => membershipSectionHref("active", { pages: { ...pages, active: next }, application })} />
      <div className="console-table-wrap" role="region" aria-labelledby={`${membershipSections.active.id}-heading`} tabIndex={0}>
        <table className="console-table">
          <thead><tr><th scope="col">Member</th><th scope="col">Plan</th><th scope="col">Starts on</th><th scope="col">Expires on</th>
            {showActions && <th scope="col">Action</th>}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <td><strong>{row.full_name || row.email || "Member"}</strong>{row.full_name && row.email && <small>{row.email}</small>}</td>
            <td>{row.plan_name}</td>
            <td data-label="Starts on">{formatDate(row.starts_on)}</td>
            <td data-label="Expires on">{formatDate(row.expires_on)}</td>
            {showActions && <td>{row.cancellable_sale && (
              <button type="button" className="console-button small" aria-haspopup="dialog"
                aria-label={`Cancel membership sale for ${row.full_name || row.email || "member"}`}
                onClick={() => setSelected(row)}>Cancel sale</button>
            )}</td>}
          </tr>)}</tbody>
        </table>
      </div>
    </>}
    {selected && sale && (
      <MembershipCancellationDialog key={sale.id} saleId={sale.id} receiptNumber={sale.receipt_number}
        memberName={selected.full_name || selected.email || "Member"} planName={selected.plan_name}
        paidCents={sale.paid_cents} paymentMethod={sale.payment_method} closing={closing}
        onClose={() => setSelected(null)} onCancelled={() => setSelected(null)} />
    )}
  </>;
}
