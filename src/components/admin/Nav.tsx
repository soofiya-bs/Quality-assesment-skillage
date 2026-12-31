"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "./api";

const LINKS = [
  { href: "/admin", label: "Batches" },
  { href: "/admin/responses", label: "Responses & analysis" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/ai-demo", label: "AI demo" },
  { href: "/admin/questions", label: "Questions" },
  { href: "/admin/settings", label: "Settings" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="admin-nav">
      {LINKS.map((l) => {
        const active = l.href === "/admin" ? path === "/admin" || path.startsWith("/admin/batches") : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={active ? "active" : ""}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SignOutButton() {
  return (
    <button
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        await api("POST", "/api/auth/logout");
        window.location.href = "/admin/login";
      }}
    >
      Sign out
    </button>
  );
}
