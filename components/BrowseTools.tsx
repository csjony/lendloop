"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, type Category } from "@/convex/lib/constants";
import { errorMessage } from "./errors";

export default function BrowseTools() {
  const [category, setCategory] = useState<Category | "">("");
  const tools = useQuery(api.tools.browse, category ? { category } : {});

  return (
    <section>
      <div className="row">
        <h2>All tools</h2>
        <label>
          Category{" "}
          <select value={category} onChange={(e) => setCategory(e.target.value as Category | "")}>
            <option value="">All</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>

      {tools === undefined ? (
        <p className="muted">Loading…</p>
      ) : tools.length === 0 ? (
        <p className="muted">No tools in this category yet.</p>
      ) : (
        <ul className="grid">
          {tools.map((tool) => (
            <li key={tool._id} className="card">
              <div className="row">
                <strong>{tool.name}</strong>
                <span className={tool.available ? "pill ok" : "pill busy"}>
                  {tool.available ? "Available" : "On loan"}
                </span>
              </div>
              <span className="muted">
                {tool.category} · {tool.condition} · lent by {tool.ownerFirstName}
                {tool.ownerTrusted && <span className="pill trusted">Trusted Lender</span>}
              </span>
              <p>{tool.description}</p>
              {!tool.isMine && <RequestForm toolId={tool._id} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RequestForm({ toolId }: { toolId: Id<"tools"> }) {
  const request = useMutation(api.loans.request);
  const [open, setOpen] = useState(false);
  const [startDate, setStart] = useState("");
  const [endDate, setEnd] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  if (!open) {
    return (
      <>
        <button
          onClick={() => {
            setMessage(null);
            setOpen(true);
          }}
          className="secondary"
        >
          Request to borrow
        </button>
        {/* Shown after the form closes, so the borrower sees that the request went through. */}
        {message && <p className="notice">{message}</p>}
      </>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await request({ toolId, startDate, endDate });
      setMessage("Request sent. You'll see it under My requests.");
      setOpen(false);
    } catch (err) {
      setMessage(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="inline-form">
      <label>
        From <input type="date" required value={startDate} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label>
        To <input type="date" required value={endDate} onChange={(e) => setEnd(e.target.value)} />
      </label>
      <button className="primary">Send request</button>
      <button type="button" className="secondary" onClick={() => setOpen(false)}>
        Cancel
      </button>
      {message && <p className="notice">{message}</p>}
    </form>
  );
}
