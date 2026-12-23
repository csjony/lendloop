"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, type Category } from "@/convex/lib/constants";
import CategoryIcon, { initials } from "./CategoryIcon";
import { errorMessage } from "./errors";

export default function BrowseTools() {
  const [category, setCategory] = useState<Category | "">("");
  const [search, setSearch] = useState("");
  const [onlyFree, setOnlyFree] = useState(false);
  const tools = useQuery(api.tools.browse, category ? { category } : {});
  const q = search.trim().toLowerCase();
  const shown = tools?.filter(
    (t) => (!q || `${t.name} ${t.description}`.toLowerCase().includes(q)) && (!onlyFree || t.available),
  );

  return (
    <section>
      <div className="toolbar">
        <h2>All tools</h2>
        <input
          type="search"
          className="search"
          placeholder="Search tools"
          aria-label="Search tools"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} /> Available now
        </label>
      </div>
      <div className="chips" role="group" aria-label="Category">
        {(["", ...CATEGORIES] as const).map((c) => (
          <button key={c || "all"} className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c || "All"}
          </button>
        ))}
      </div>

      {shown === undefined ? (
        <p className="muted">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="empty">{tools?.length ? "Nothing matches. Try another word or category." : "No tools in this category yet."}</p>
      ) : (
        <ul className="grid">
          {shown.map((tool) => (
            <li key={tool._id} className="card tool-card">
              <div className="tool-head">
                <CategoryIcon category={tool.category} />
                <div className="tool-title">
                  <strong>{tool.name}</strong>
                  <span className="muted small">
                    {tool.category} · {tool.condition}
                  </span>
                </div>
                <span className={tool.available ? "pill ok" : "pill busy"}>{tool.available ? "Available" : "On loan"}</span>
              </div>
              <p className="desc">{tool.description}</p>
              <div className="owner">
                <span className="avatar small" aria-hidden="true">
                  {initials(tool.ownerFirstName)}
                </span>
                <span className="muted small">lent by {tool.ownerFirstName}</span>
                {tool.ownerTrusted && <span className="pill trusted">Trusted Lender</span>}
                {tool.isMine && <span className="pill">Yours</span>}
              </div>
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
    <form onSubmit={submit} className="inline-form request-form">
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
