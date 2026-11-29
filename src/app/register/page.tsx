import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { RegisterForm } from "@/components/client/AuthForms";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/rooms");
  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:py-16">
      <h1 className="text-5xl">Create your account</h1>
      <p className="mt-2 mb-8 text-muted">Students, clubs and faculty can request rooms. Every request is reviewed by the Facilities Office.</p>
      <div className="panel p-6">
        <RegisterForm />
      </div>
    </div>
  );
}
