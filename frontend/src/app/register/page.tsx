import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { safeNext, loginUrl } from "@/lib/navigation";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const next = safeNext((await searchParams).next);
  return (
    <AuthShell eyebrow="Join TripPlanner" title="Create your account" quote="Every great trip begins with a single, well-planned step.">
      <RegisterForm next={next} />
      <p className="text-sm text-muted">
        Already have an account?{" "}
        <Link href={loginUrl(next)} className="font-medium text-accent-ink underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
