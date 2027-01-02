"use client";

import { UserButton } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import AdminPanel from "./AdminPanel";
import BrowseTools from "./BrowseTools";
import { IncomingRequests, MyRequests } from "./Requests";
import MyListings from "./MyListings";

type Tab = "browse" | "listings" | "requests" | "incoming" | "admin";

export default function Dashboard() {
  const storeUser = useMutation(api.users.store);
  const me = useQuery(api.users.me);
  // These need this person's row, so they wait until users.store has made it.
  const incoming = useQuery(api.loans.incoming, me ? {} : "skip");
  const mine = useQuery(api.loans.myRequests, me ? {} : "skip");
  const [tab, setTab] = useState<Tab>("browse");

  // Create or refresh this person's row on first load after sign-in.
  useEffect(() => {
    void storeUser();
  }, [storeUser]);

  if (!me) {
    return (
      <main className="container">
        <p className="muted">Setting up your account…</p>
      </main>
    );
  }

  const waiting = incoming?.filter((l) => l.status === "pending").length ?? 0;
  const active = mine?.filter((l) => l.status === "pending" || l.status === "approved").length ?? 0;
  const tabs: [Tab, string, number][] = [
    ["browse", "All tools", 0],
    ["listings", "My listings", 0],
    ["requests", "My requests", active],
    ["incoming", "Incoming requests", waiting],
  ];
  if (me.role === "admin") tabs.push(["admin", "Admin", 0]);

  return (
    <main className="container">
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="logo-mark small" aria-hidden="true">L</span>
          LendLoop
        </Link>
        <span className="hello">
          <span className="muted">Hi {me.firstName}</span>
          {me.trustedLender && <span className="pill trusted">Trusted Lender</span>}
          <UserButton />
        </span>
      </header>

      <h1 className="sr-only">LendLoop</h1>

      <nav className="tabs" aria-label="Sections">
        {tabs.map(([id, label, count]) => (
          <button key={id} className={tab === id ? "tab active" : "tab"} onClick={() => setTab(id)}>
            {label}
            {count > 0 && <span className="count">{count}</span>}
          </button>
        ))}
      </nav>

      {tab === "browse" && <BrowseTools />}
      {tab === "listings" && <MyListings />}
      {tab === "requests" && <MyRequests />}
      {tab === "incoming" && <IncomingRequests />}
      {tab === "admin" && me.role === "admin" && <AdminPanel />}
    </main>
  );
}
