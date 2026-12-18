"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "./errors";
import { LoanCard } from "./Requests";

/** Shown only to admins. Every action here is checked again by requireAdmin on the server. */
export default function AdminPanel() {
  const loans = useQuery(api.admin.allLoans);
  const people = useQuery(api.admin.lenders);
  const tools = useQuery(api.tools.browse, {});
  const removeListing = useMutation(api.admin.removeListing);
  const setTrusted = useMutation(api.admin.setTrustedLender);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <section>
      {error && <p className="error">{error}</p>}

      <h2>People</h2>
      <ul className="list">
        {people?.map((p) => (
          <li key={p._id} className="row">
            <span>
              {p.firstName} {p.role === "admin" && <span className="pill">Admin</span>}
            </span>
            <label>
              <input
                type="checkbox"
                checked={p.trustedLender}
                onChange={(e) => run(() => setTrusted({ userId: p._id, trusted: e.target.checked }))}
              />{" "}
              Trusted Lender
            </label>
          </li>
        ))}
      </ul>

      <h2>All listings</h2>
      <ul className="list">
        {tools?.map((t) => (
          <li key={t._id} className="row">
            <span>
              {t.name} <span className="muted">({t.ownerFirstName})</span>
            </span>
            <button
              className="danger"
              onClick={() => {
                if (confirm(`Remove ${t.name}?`)) void run(() => removeListing({ toolId: t._id }));
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      <h2>All loans</h2>
      {loans === undefined ? (
        <p className="muted">Loading…</p>
      ) : (
        <ul className="grid">
          {loans.map((loan) => (
            <LoanCard key={loan._id} loan={loan} />
          ))}
        </ul>
      )}
    </section>
  );
}
