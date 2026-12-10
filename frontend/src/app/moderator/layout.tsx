import type { ReactNode } from "react";
import { ModeratorNav } from "@/components/moderator/nav";
import { requireUser } from "@/lib/server/session";

/** Every moderator page: role-checked on the server, with the dashboard tabs (ACC-04, GEN-13). */
export default async function ModeratorLayout({ children }: { children: ReactNode }) {
  const user = await requireUser({ roles: ["moderator"] });
  const provider = user.moderatorProviderType;
  return (
    <div>
      {provider && <ModeratorNav provider={provider} />}
      {children}
    </div>
  );
}
