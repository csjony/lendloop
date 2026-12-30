// Stands in for "@clerk/nextjs": signing in is picking one of the four neighbours.
import { useEffect, type ReactElement, type ReactNode } from "react";
import { navigate, viewAs } from "./backend";
import { cloneElement } from "react";

export const ClerkProvider = ({ children }: { children: ReactNode }) => <>{children}</>;
export const useAuth = () => ({ isLoaded: true, isSignedIn: true, getToken: async () => null, orgId: null, orgRole: null });

export function SignInButton({ children }: { children: ReactNode; mode?: string; forceRedirectUrl?: string }) {
  return cloneElement(children as ReactElement<{ onClick?: () => void }>, { onClick: () => viewAs("ben") });
}
export function RedirectToSignIn() {
  useEffect(() => navigate("/"), []);
  return null;
}
export function UserButton() {
  return (
    <button className="secondary" onClick={() => viewAs(null)}>
      Sign out
    </button>
  );
}
