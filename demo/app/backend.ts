"use client";
// The page's side of the worker: calls, live refresh, and what n8n received.
import { ConvexError } from "convex/values";
import { useSyncExternalStore } from "react";
import { PEOPLE, type PersonId } from "./seed";
import type { AutomationLog } from "./worker";

const worker = new Worker(new URL("worker.js", document.baseURI), { type: "module" });
const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
let nextId = 0;

function store<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((l) => l());
    },
    use: () =>
      useSyncExternalStore(
        (l) => (listeners.add(l), () => void listeners.delete(l)),
        () => value,
      ),
  };
}

const saved = localStorage.getItem("lendloop-demo-person");
export const person = store<PersonId | null>(saved && saved in PEOPLE ? (saved as PersonId) : "ben");
export const path = store<"/" | "/app">("/app");
export const version = store(0);
export const messages = store<AutomationLog[]>([]);
export const failure = store<string | null>(null);

export function navigate(to: string) {
  path.set(to === "/" ? "/" : "/app");
  window.scrollTo(0, 0);
}
export function viewAs(id: PersonId | null) {
  if (id) localStorage.setItem("lendloop-demo-person", id);
  person.set(id);
  navigate(id ? "/app" : "/");
}

worker.onerror = (e) => failure.set(e.message || "The demo backend could not start.");
worker.onmessage = ({ data }) => {
  if (data.failed) return failure.set(data.failed);
  if (data.log) {
    messages.set([data.log, ...messages.get()].slice(0, 20));
    // The write-back lands just after; refresh once it has.
    setTimeout(() => version.set(version.get() + 1), 60);
    return;
  }
  const call = waiting.get(data.id);
  if (!call) return;
  waiting.delete(data.id);
  if ("convexError" in data) call.reject(new ConvexError(data.convexError));
  else if ("error" in data) call.reject(new Error(data.error));
  else call.resolve(data.value);
};

export function call(kind: "query" | "mutation" | "overdue", name = "", args: unknown = {}) {
  return new Promise<unknown>((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, kind, name, args, person: person.get() });
  });
}
