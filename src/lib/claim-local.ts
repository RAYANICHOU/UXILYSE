import { claimAudits } from "@/lib/accounts";
import { useAuditStore } from "@/lib/audit-store";

/** Rattache à ce compte les audits récents faits sur cet appareil avant la connexion. */
export async function claimLocalAudits() {
  const ids = useAuditStore
    .getState()
    .recents.map((record) => record.serverId)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) return;
  try {
    await claimAudits({ data: { ids } });
  } catch {
    // Les audits expirés ou déjà enregistrés sont simplement ignorés.
  }
}
