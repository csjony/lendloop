"use client";
/**
 * Stands in for "@clerk/nextjs" in end-to-end builds: a plain name-and-email sign-in, so
 * tests need no Clerk account. Production builds use the real Clerk.
 */
import { cloneElement, isValidElement, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { writeIdentity } from "./identity";

export function ClerkProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAuth() {
  return { isLoaded: true, isSignedIn: false, getToken: async () => null, orgId: null, orgRole: null };
}

export function SignInButton({ children, forceRedirectUrl = "/" }: { children: ReactNode; forceRedirectUrl?: string; mode?: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const trigger = isValidElement(children)
    ? cloneElement(children as ReactElement<{ onClick?: () => void }>, { onClick: () => setOpen(true) })
    : children;

  return (
    <>
      {trigger}
      {open && (
        <form
          role="dialog"
          aria-label="Test sign-in"
          className="stack-form"
          onSubmit={(e) => {
            e.preventDefault();
            writeIdentity({ name, email, subject: email });
            window.location.assign(forceRedirectUrl);
          }}
        >
          <label>
            Name <input required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Email <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="primary">Continue</button>
        </form>
      )}
    </>
  );
}

export function RedirectToSignIn() {
  useEffect(() => {
    window.location.replace("/");
  }, []);
  return null;
}

export function UserButton() {
  return (
    <button
      className="secondary"
      onClick={() => {
        writeIdentity(null);
        window.location.assign("/");
      }}
    >
      Sign out
    </button>
  );
}
