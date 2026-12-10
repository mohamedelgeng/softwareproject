import "server-only";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/server/session";

/** The signed-in moderator of the given provider type; others go back to their own dashboard. */
export async function requireProvider(type: "airline" | "hotel") {
  const user = await requireUser({ roles: ["moderator"] });
  if (user.moderatorProviderType !== type || !user.moderatorProviderId) redirect("/moderator");
  return { user, providerId: user.moderatorProviderId };
}
