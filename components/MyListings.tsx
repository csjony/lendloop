"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { CATEGORIES, CONDITIONS, type Category, type Condition } from "@/convex/lib/constants";
import { CategoryArt } from "./CategoryIcon";
import RemoveButton from "./RemoveButton";
import { errorMessage } from "./errors";

type Fields = { name: string; category: Category; condition: Condition; description: string };
const EMPTY: Fields = { name: "", category: "Hand tools", condition: "Good", description: "" };

export default function MyListings() {
  const tools = useQuery(api.tools.myListings);
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<Doc<"tools"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    }
  }

  return (
    <section className="listings">
      <div className="listings-form">
        <h2>{editing ? `Edit ${editing.name}` : "List a tool"}</h2>
        <ToolForm
          key={editing?._id ?? "new"}
          initial={editing ?? EMPTY}
          submitLabel={editing ? "Save changes" : "List tool"}
          onCancel={editing ? () => setEditing(null) : undefined}
          onSubmit={(fields) =>
            run(() => (editing ? update({ toolId: editing._id, ...fields }) : create(fields))).then((ok) => {
              if (ok) setEditing(null);
              return ok;
            })
          }
        />
        {error && <p className="error">{error}</p>}
      </div>

      <div>
        <h2>My listings</h2>
        {tools === undefined ? (
          <p className="muted">Loading…</p>
        ) : tools.length === 0 ? (
          <p className="empty">You haven&apos;t listed anything yet.</p>
        ) : (
          <ul className="grid">
            {tools.map((tool) => (
              <li key={tool._id} className="card tool-card">
                <CategoryArt category={tool.category} />
                <span className={tool.available ? "pill on-art ok" : "pill on-art busy"}>
                  {tool.available ? "Available" : "On loan"}
                </span>
                <div className="tool-title">
                  <strong>{tool.name}</strong>
                  <span className="muted small">
                    {tool.category} · {tool.condition}
                  </span>
                </div>
                <p className="desc">{tool.description}</p>
                <div className="actions card-foot">
                  <button
                    className="secondary"
                    onClick={() => {
                      setEditing(tool);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Edit
                  </button>
                  <RemoveButton what={tool.name} onConfirm={() => run(() => remove({ toolId: tool._id }))} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function ToolForm(props: {
  initial: Fields;
  submitLabel: string;
  onSubmit: (fields: Fields) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [fields, setFields] = useState<Fields>({
    name: props.initial.name,
    category: props.initial.category,
    condition: props.initial.condition,
    description: props.initial.description,
  });
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setFields((f) => ({ ...f, [key]: value }));

  return (
    <form
      className="stack-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await props.onSubmit(fields)) setFields(EMPTY);
      }}
    >
      <label>
        Name
        <input required maxLength={80} value={fields.name} onChange={(e) => set("name", e.target.value)} />
      </label>
      <label>
        Category
        <select value={fields.category} onChange={(e) => set("category", e.target.value as Category)}>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Condition
        <select value={fields.condition} onChange={(e) => set("condition", e.target.value as Condition)}>
          {CONDITIONS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Short description
        <textarea
          required
          maxLength={500}
          rows={3}
          value={fields.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </label>
      <div className="actions">
        <button className="primary">{props.submitLabel}</button>
        {props.onCancel && (
          <button type="button" className="secondary" onClick={props.onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
