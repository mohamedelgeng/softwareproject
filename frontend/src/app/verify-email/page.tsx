import type { Metadata } from "next";
import Link from "next/link";
import { RefreshSignedInUser } from "@/components/auth/verify-email-banner";
import { buttonClass } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/card";
import { backendFetch } from "@/lib/server/session";

export const metadata: Metadata = { title: "Confirm your email" };

/** ACC-02: the page the emailed verification link opens. Dynamic SSR: it confirms the token. */
export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const { token } = await searchParams;
  const result = typeof token === "string" && token ? await backendFetch<{ status: string }>(`/auth/verify-email?token=${encodeURIComponent(token)}`) : null;

  if (result?.ok)
    return (
      <>
        <RefreshSignedInUser />
        <StatusMessage
          eyebrow="Email confirmed"
          title="You're all set"
          description="Thanks for confirming your email address. Flights and stays are open for booking."
          actions={
            <>
              <Link href="/flights" className={buttonClass("primary")}>
                Find a flight
              </Link>
              <Link href="/hotels" className={buttonClass("secondary")}>
                Find a stay
              </Link>
            </>
          }
        />
      </>
    );

  return (
    <StatusMessage
      eyebrow="Email confirmation"
      title="This link doesn't work any more"
      description={result && !result.ok ? (result.messages[0] ?? "The link is invalid or expired.") : "The link is incomplete."}
      actions={
        <Link href="/account" className={buttonClass("primary")}>
          Send a new link from your account
        </Link>
      }
    />
  );
}
