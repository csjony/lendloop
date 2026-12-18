"use client";

import Link from "next/link";
import { SignInButton } from "@clerk/nextjs";
import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

/** Public page: tagline and a read-only list of tools (name and category only). */
export default function Home() {
  const tools = useQuery(api.tools.listPublic);

  return (
    <main className="container">
      <header className="hero">
        <h1>LendLoop</h1>
        <p className="tagline">Borrow what you need. Lend what you don&apos;t.</p>
        <Unauthenticated>
          <SignInButton mode="modal" forceRedirectUrl="/app">
            <button className="primary">Sign in to lend or borrow</button>
          </SignInButton>
        </Unauthenticated>
        <Authenticated>
          <Link className="button primary" href="/app">
            Open LendLoop
          </Link>
        </Authenticated>
      </header>

      <section>
        <h2>Tools in the neighbourhood</h2>
        {tools === undefined ? (
          <p className="muted">Loading…</p>
        ) : tools.length === 0 ? (
          <p className="muted">Nothing listed yet. Be the first to lend something.</p>
        ) : (
          <ul className="grid">
            {tools.map((tool) => (
              <li key={tool._id} className="card">
                <strong>{tool.name}</strong>
                <span className="pill">{tool.category}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
