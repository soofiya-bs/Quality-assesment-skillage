import Link from "next/link";
import { Logo } from "@/components/Logo";
import { NavLinks, SignOutButton } from "@/components/admin/Nav";
import { requireAdmin } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="admin">
      <header className="admin-top">
        <Link href="/admin" className="admin-brand">
          <Logo size="sm" />
        </Link>
        <NavLinks />
        <div className="admin-user">
          <span className="muted">{admin.email}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="admin-main">{children}</main>
    </div>
  );
}
