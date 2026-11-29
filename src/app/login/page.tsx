import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/client/AuthForms";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "admin" ? "/admin" : "/rooms");
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <h1 className="text-5xl">Log in</h1>
      <p className="mt-2 mb-8 text-muted">Use the email you registered with. Staff accounts are set up by the Facilities Office.</p>
      <div className="panel p-6">
        <LoginForm next={typeof next === "string" ? next.slice(0, 200) : undefined} />
      </div>
    </div>
  );
}
