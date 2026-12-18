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

  const tabs: [Tab, string][] = [
    ["browse", "All tools"],
    ["listings", "My listings"],
    ["requests", "My requests"],
    ["incoming", "Incoming requests"],
  ];
  if (me.role === "admin") tabs.push(["admin", "Admin"]);

  return (
    <main className="container">
      <header className="topbar">
        <Link href="/" className="brand">
          LendLoop
        </Link>
        <span className="muted">
          Hi {me.firstName}
          {me.trustedLender && <span className="pill trusted">Trusted Lender</span>}
        </span>
        <UserButton />
      </header>

      <nav className="tabs" aria-label="Sections">
        {tabs.map(([id, label]) => (
          <button key={id} className={tab === id ? "tab active" : "tab"} onClick={() => setTab(id)}>
            {label}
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
