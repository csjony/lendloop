"use client";

import { useState } from "react";

/** Asks once more in place, instead of a browser dialog. */
export default function RemoveButton({ what, onConfirm }: { what: string; onConfirm: () => Promise<unknown> }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button className="danger" onClick={() => setAsking(true)}>
        Remove
      </button>
    );
  }
  return (
    <span className="confirm" role="group" aria-label={`Remove ${what}?`}>
      <button
        className="danger solid"
        autoFocus
        onClick={async () => {
          await onConfirm();
          setAsking(false);
        }}
      >
        Yes, remove
      </button>
      <button className="secondary" onClick={() => setAsking(false)}>
        Keep it
      </button>
    </span>
  );
}
