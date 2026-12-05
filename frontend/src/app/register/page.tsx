import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { safeNext, loginUrl } from "@/lib/navigation";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const next = safeNext((await searchParams).next);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Card title="Create your account" description="Book flights and hotels, plan itineraries and share your trips.">
        <RegisterForm next={next} />
      </Card>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={loginUrl(next)} className="font-medium text-brand hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
