"use client";

import { Search } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES, type Category } from "@/convex/lib/constants";
import { today } from "@/convex/lib/dates";
import { CategoryArt, dayLabel, initials } from "./CategoryIcon";
import { errorMessage } from "./errors";

/** The local calendar date `days` from now, as YYYY-MM-DD. */
const inDays = (days: number) => today(Date.now() + days * 86_400_000);

export default function BrowseTools() {
  const [category, setCategory] = useState<Category | "">("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [onlyFree, setOnlyFree] = useState(false);
  const datesWrong = from !== "" && to !== "" && to < from;
  const tools = useQuery(api.tools.browse, {
    ...(category && { category }),
    ...(!datesWrong && from && { from }),
    ...(!datesWrong && to && { to }),
  });
  const q = search.trim().toLowerCase();
  const shown = tools?.filter(
    (t) => (!q || `${t.name} ${t.category} ${t.description}`.toLowerCase().includes(q)) && (!onlyFree || t.available),
  );
  const filtering = q !== "" || category !== "" || from !== "" || to !== "" || onlyFree;

  return (
    <section>
      <h2 className="sr-only">All tools</h2>
      <div className="searchbar">
        <label className="what">
          <span>What</span>
          <input
            type="search"
            placeholder="Drill, tent, ladder…"
            aria-label="Search tools"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          <span>First day</span>
          <input type="date" aria-label="Needed from" min={inDays(0)} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span>Last day</span>
          <input type="date" aria-label="Needed until" min={from || inDays(0)} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <Search className="searchbar-icon" size={20} aria-hidden="true" />
      </div>
      {datesWrong && <p className="error">The last day is before the first day.</p>}

      <div className="filters">
        <div className="chips" role="group" aria-label="Category">
          {(["", ...CATEGORIES] as const).map((c) => (
            <button key={c || "all"} className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
              {c || "All"}
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />{" "}
          {from || to ? "Free on those days" : "Available now"}
        </label>
      </div>

      {shown === undefined ? (
        <div className="grid" role="status" aria-label="Loading tools">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="card skeleton" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="empty">
          <p>{tools?.length ? "Nothing matches. Try another word, category or day." : "No tools in this category yet."}</p>
          {filtering && (
            <button
              className="secondary"
              onClick={() => {
                setSearch("");
                setCategory("");
                setFrom("");
                setTo("");
                setOnlyFree(false);
              }}
            >
              Show everything
            </button>
          )}
        </div>
      ) : (
        <ul className="grid">
          {shown.map((tool) => (
            <li key={tool._id} className="card tool-card">
              <CategoryArt category={tool.category} />
              <span className={tool.available ? "pill on-art ok" : "pill on-art busy"}>
                {tool.available ? "Available" : tool.dueBack ? `On loan until ${dayLabel(tool.dueBack)}` : "On loan, late back"}
              </span>
              <div className="tool-title">
                <strong>{tool.name}</strong>
                <span className="muted small">
                  {tool.category} · {tool.condition}
                </span>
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
              {!tool.isMine && <RequestForm toolId={tool._id} from={datesWrong ? "" : from} to={datesWrong ? "" : to} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Starts from the dates in the search bar, or tomorrow for three days. */
function RequestForm({ toolId, from, to }: { toolId: Id<"tools">; from: string; to: string }) {
  const request = useMutation(api.loans.request);
  const [open, setOpen] = useState(false);
  const [startDate, setStart] = useState("");
  const [endDate, setEnd] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  if (!open) {
    return (
      <div className="card-foot">
        {/* Shown after the form closes, so the borrower sees that the request went through. */}
        {message ? (
          <p className="notice">{message}</p>
        ) : (
          <button
            onClick={() => {
              const start = from || to || inDays(1);
              setStart(start);
              setEnd(to || (from ? from : inDays(3)));
              setOpen(true);
            }}
            className="secondary wide"
          >
            Request to borrow
          </button>
        )}
      </div>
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
    <form onSubmit={submit} className="request-form card-foot">
      <label>
        From <input type="date" required value={startDate} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label>
        To <input type="date" required value={endDate} onChange={(e) => setEnd(e.target.value)} />
      </label>
      <button className="primary">Send request</button>
      <button
        type="button"
        className="secondary"
        onClick={() => {
          setMessage(null);
          setOpen(false);
        }}
      >
        Cancel
      </button>
      {message && <p className="notice bad">{message}</p>}
    </form>
  );
}
