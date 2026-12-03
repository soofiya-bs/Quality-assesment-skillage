import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { SignInForm } from "@/components/admin/SignInForm";
import { getAdmin } from "@/lib/server/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in · Skillage Feedback" };

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  return (
    <main className="login">
      <section className="login-hero">
        <Logo />
        <p className="eyebrow login-eyebrow">Collect, read and analyse, all live</p>
        <h1>Feedback Quality Record</h1>
        <ul className="login-points">
          <li>Collect</li>
          <li>Review</li>
          <li>Analyse</li>
        </ul>
      </section>
      <SignInForm />
    </main>
  );
}
