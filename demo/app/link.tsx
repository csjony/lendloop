// Stands in for "next/link" inside the one-page demo.
import type { AnchorHTMLAttributes } from "react";
import { navigate } from "./backend";

export default function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      {...rest}
      href="./"
      onClick={(e) => {
        e.preventDefault();
        navigate(href);
      }}
    />
  );
}
