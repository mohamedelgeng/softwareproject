import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { getCurrencies } from "@/lib/server/reference";
import { requireUser } from "@/lib/server/session";
import { ProfileForm } from "./profile-form";
import { PasswordForm } from "./password-form";
import { DeactivateAccount } from "./deactivate-account";

export const metadata: Metadata = { title: "Your account" };

/** Dynamic SSR: reads the session, so it is rendered per request for the signed-in user. */
export default async function AccountPage() {
  const user = await requireUser();
  const currencies = await getCurrencies().then((items) => (items.length ? { ok: true as const, data: { items } } : { ok: false as const }));

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Account" title="Your account" description={user.email} />
      <div className="space-y-6">
        <Card title="Profile" description="Your name, phone number and the currency used to show itinerary budgets.">
          <ProfileForm user={user} currencies={currencies.ok ? currencies.data.items : [{ code: user.preferredCurrency, name: user.preferredCurrency, symbol: "" }]} />
        </Card>
        <Card title="Password" description="Changing your password signs you out everywhere.">
          <PasswordForm />
        </Card>
        {user.role === "user" && (
          <Card title="Deactivate account" description="You will no longer be able to sign in. Your posts and public itineraries will be hidden.">
            <DeactivateAccount />
          </Card>
        )}
      </div>
    </div>
  );
}
