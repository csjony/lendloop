"use client";

import Link from "next/link";
import { SignInButton } from "@clerk/nextjs";
import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import CategoryIcon from "@/components/CategoryIcon";

/** Public page: tagline and a read-only list of tools (name and category only). */
export default function Home() {
  const tools = useQuery(api.tools.listPublic);
  const categories = new Set(tools?.map((t) => t.category));

  return (
    <main className="container">
      <header className="hero">
        <div className="hero-copy">
          <span className="logo-mark" aria-hidden="true">L</span>
          <h1>LendLoop</h1>
          <p className="tagline">Borrow what you need. Lend what you don&apos;t.</p>
          <p className="muted lead">
            Neighbours list the tools they&apos;re happy to lend. Ask for one for a few days, the owner approves, and
            reminders take care of getting it back.
          </p>
          <Unauthenticated>
            <SignInButton mode="modal" forceRedirectUrl="/app">
              <button className="primary big">Sign in to lend or borrow</button>
            </SignInButton>
          </Unauthenticated>
          <Authenticated>
            <Link className="button primary big" href="/app">
              Open LendLoop
            </Link>
          </Authenticated>
        </div>
        <ol className="how">
          <li>
            <b>List</b> a drill, a ladder or a tent you rarely use.
          </li>
          <li>
            <b>Ask</b> to borrow something for the dates you need it.
          </li>
          <li>
            <b>Get reminded</b> when it&apos;s due back, so nobody has to chase.
          </li>
        </ol>
      </header>

      <section>
        <div className="row">
          <h2>Tools in the neighbourhood</h2>
          {tools && tools.length > 0 && (
            <span className="muted">
              {tools.length} tool{tools.length === 1 ? "" : "s"} in {categories.size} categor
              {categories.size === 1 ? "y" : "ies"}
            </span>
          )}
        </div>
        {tools === undefined ? (
          <p className="muted">Loading…</p>
        ) : tools.length === 0 ? (
          <p className="empty">Nothing listed yet. Be the first to lend something.</p>
        ) : (
          <ul className="grid">
            {tools.map((tool) => (
              <li key={tool._id} className="card tool-card compact">
                <CategoryIcon category={tool.category} />
                <div>
                  <strong>{tool.name}</strong>
                  <span className="muted small">{tool.category}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
