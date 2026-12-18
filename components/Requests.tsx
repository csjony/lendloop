"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { errorMessage } from "./errors";

export type LoanView = FunctionReturnType<typeof api.loans.myRequests>[number];

const STATUS_LABEL: Record<LoanView["status"], string> = {
  pending: "Waiting for the owner",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
  returned: "Returned",
};

function timeAgo(ms: number): string {
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** The bonus from the brief: what the automations did for this loan, e.g. "Reminder sent 2 days ago". */
function Activity({ items }: { items: LoanView["activity"] }) {
  if (items.length === 0) return null;
  return (
    <ul className="activity">
      {items.map((a, i) => (
        <li key={i} className={a.status === "failed" ? "error" : "muted"}>
          {a.kind === "overdue_reminder" ? "Reminder" : "Notification"}{" "}
          {a.status === "pending" ? "queued" : a.status} {timeAgo(a.at)}
        </li>
      ))}
    </ul>
  );
}

export function LoanCard({ loan, children }: { loan: LoanView; children?: React.ReactNode }) {
  return (
    <li className="card">
      <div className="row">
        <strong>{loan.toolName}</strong>
        <span className={`pill status-${loan.status}`}>
          {loan.overdue ? "Overdue" : STATUS_LABEL[loan.status]}
        </span>
      </div>
      <span className="muted">
        {loan.startDate} to {loan.endDate} · {loan.borrowerFirstName} borrowing from {loan.ownerFirstName}
      </span>
      <Activity items={loan.activity} />
      {children}
    </li>
  );
}

function useAction() {
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return { error, run };
}

export function MyRequests() {
  const loans = useQuery(api.loans.myRequests);
  const cancel = useMutation(api.loans.cancel);
  const { error, run } = useAction();

  return (
    <section>
      <h2>My requests</h2>
      {error && <p className="error">{error}</p>}
      {loans === undefined ? (
        <p className="muted">Loading…</p>
      ) : loans.length === 0 ? (
        <p className="muted">You haven&apos;t asked to borrow anything yet.</p>
      ) : (
        <ul className="grid">
          {loans.map((loan) => (
            <LoanCard key={loan._id} loan={loan}>
              {loan.status === "pending" && (
                <button className="secondary" onClick={() => run(() => cancel({ loanId: loan._id }))}>
                  Withdraw request
                </button>
              )}
            </LoanCard>
          ))}
        </ul>
      )}
    </section>
  );
}

export function IncomingRequests() {
  const loans = useQuery(api.loans.incoming);
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const { error, run } = useAction();

  return (
    <section>
      <h2>Incoming requests</h2>
      {error && <p className="error">{error}</p>}
      {loans === undefined ? (
        <p className="muted">Loading…</p>
      ) : loans.length === 0 ? (
        <p className="muted">Nobody has asked to borrow your tools yet.</p>
      ) : (
        <ul className="grid">
          {loans.map((loan) => (
            <LoanCard key={loan._id} loan={loan}>
              <div className="actions">
                {loan.status === "pending" && (
                  <>
                    <button className="primary" onClick={() => run(() => approve({ loanId: loan._id }))}>
                      Approve
                    </button>
                    <button className="secondary" onClick={() => run(() => decline({ loanId: loan._id }))}>
                      Decline
                    </button>
                  </>
                )}
                {loan.status === "approved" && (
                  <button className="primary" onClick={() => run(() => markReturned({ loanId: loan._id }))}>
                    Mark returned
                  </button>
                )}
              </div>
            </LoanCard>
          ))}
        </ul>
      )}
    </section>
  );
}
