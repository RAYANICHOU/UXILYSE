/**
 * Page « Mon compte » : inscription, connexion et historique des audits.
 * Si l'historique est vide ou ne s'ouvre pas, voir src/lib/accounts.ts (listMyAudits, getMyAudit).
 */
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowDownRight, ArrowUpRight, ChevronRight, LogOut, Minus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AuthPanel } from "@/components/lumen/auth-panel";
import { Header } from "@/components/lumen/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccountStore } from "@/lib/account-store";
import {
  deleteMyAudit,
  getMyAudit,
  listMyAudits,
  updateMyProfile,
  type AccountAuditItem,
} from "@/lib/accounts";
import { useAuditStore } from "@/lib/audit-store";

export const Route = createFileRoute("/compte")({
  head: () => ({
    meta: [{ title: "Mon compte · Uxilyse" }, { name: "robots", content: "noindex" }],
  }),
  component: AccountPage,
});

function AccountPage() {
  const user = useAccountStore((s) => s.user);
  const loaded = useAccountStore((s) => s.loaded);
  const refresh = useAccountStore((s) => s.refresh);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <Header />
      <main className="mx-auto w-full max-w-2xl px-5 pb-24 pt-4 sm:px-8">
        {!loaded ? (
          <div className="h-64 animate-pulse rounded-2xl bg-wash" aria-hidden="true" />
        ) : user ? (
          <>
            {user.profession ? null : <ProfileCard name={user.name} />}
            <History name={user.name} email={user.email} />
          </>
        ) : (
          <AuthForm />
        )}
      </main>
    </div>
  );
}

function AuthForm() {
  return (
    <section className="lumen-enter">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-subtle">
        Connexion ou inscription
      </p>
      <h1 className="mt-3 text-display font-medium tracking-tight text-ink">
        Retrouvez vos audits
      </h1>
      <p className="mt-4 text-[0.9375rem] leading-relaxed text-muted sm:text-base">
        Vos audits sont conservés dans votre historique, sans limite de 30 jours, et vous suivez
        l’évolution du score d’un même site.
      </p>
      <div className="mt-9 rounded-2xl border border-line/70 bg-surface p-6 shadow-border sm:p-9">
        <AuthPanel returnTo="/compte" />
      </div>
    </section>
  );
}

type SiteTrend = { delta: number | null };

/** Écart de score entre l'audit et le précédent du même site (liste triée du plus récent au plus ancien). */
function trendsById(items: AccountAuditItem[]) {
  const trends = new Map<string, SiteTrend>();
  const lastByKey = new Map<string, number | null>();
  for (const item of [...items].reverse()) {
    const key = item.url ?? `captures-${item.productName ?? item.id}`;
    const previous = lastByKey.get(key);
    trends.set(item.id, {
      delta: previous != null && item.score != null ? item.score - previous : null,
    });
    lastByKey.set(key, item.score);
  }
  return trends;
}

/** Invite à compléter le profil quand la profession manque (anciens comptes, Google, Facebook). */
function ProfileCard({ name }: { name: string }) {
  const setUser = useAccountStore((s) => s.setUser);
  const [fullName, setFullName] = useState(name);
  const [profession, setProfession] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { user } = await updateMyProfile({ data: { name: fullName, profession } });
      setUser(user);
      toast.success("Profil enregistré");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={save}
      className="mb-10 grid gap-4 rounded-2xl border border-line/70 bg-surface p-5 shadow-border sm:grid-cols-2"
    >
      <div className="sm:col-span-2">
        <h2 className="font-medium text-ink">Complétez votre profil</h2>
        <p className="mt-1 text-sm text-muted">
          Votre nom et votre profession nous aident à adapter les audits à votre réalité.
        </p>
      </div>
      <label className="grid gap-2 text-sm font-medium text-ink">
        Nom complet
        <Input
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          autoComplete="name"
          required
          minLength={2}
          maxLength={80}
        />
      </label>
      <label className="grid gap-2 text-sm font-medium text-ink">
        Profession
        <Input
          value={profession}
          onChange={(event) => setProfession(event.target.value)}
          autoComplete="organization-title"
          placeholder="Ex. : designer, étudiant"
          required
          minLength={2}
          maxLength={80}
        />
      </label>
      <div className="sm:col-span-2">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}

function History({ name, email }: { name: string; email: string }) {
  const navigate = useNavigate();
  const openRecord = useAuditStore((s) => s.openRecord);
  const [items, setItems] = useState<AccountAuditItem[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await listMyAudits());
    } catch {
      setItems([]);
      toast.error("Impossible de charger votre historique.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const trends = useMemo(() => trendsById(items ?? []), [items]);

  async function open(id: string) {
    setOpening(id);
    try {
      openRecord(await getMyAudit({ data: { id } }));
      await navigate({ to: "/" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d'ouvrir cet audit.");
      setOpening(null);
    }
  }

  async function remove(id: string) {
    const previous = items;
    setItems((current) => current?.filter((item) => item.id !== id) ?? current);
    try {
      await deleteMyAudit({ data: { id } });
    } catch {
      setItems(previous);
      toast.error("Suppression impossible.");
    }
  }

  async function signOut() {
    if (await useAccountStore.getState().signOut()) toast.success("Vous êtes déconnecté");
    else toast.error("Déconnexion impossible. Réessayez.");
  }

  return (
    <section className="lumen-enter">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-subtle">Mon compte</p>
          <h1 className="mt-3 truncate text-display font-medium tracking-tight text-ink">
            Bonjour {name.split(" ")[0]}
          </h1>
          <p className="mt-2 truncate text-sm text-muted">{email}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void signOut()}
          className="shrink-0 gap-1.5"
        >
          <LogOut className="size-3.5" />
          Se déconnecter
        </Button>
      </div>

      <div className="mt-12 flex items-end justify-between gap-4">
        <h2 className="text-[1.375rem] font-medium leading-snug tracking-tight text-ink">
          Historique des audits
        </h2>
        <Button asChild size="sm">
          <Link to="/">Nouvel audit</Link>
        </Button>
      </div>

      {items === null ? (
        <div className="mt-5 space-y-4" aria-hidden="true">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-20 animate-pulse rounded-xl bg-wash" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-line p-6 text-[0.9375rem] leading-relaxed text-muted">
          Aucun audit enregistré pour l’instant. Lancez une analyse : elle apparaîtra ici
          automatiquement tant que vous êtes connecté.
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-line/70 overflow-hidden rounded-2xl border border-line/70 bg-surface shadow-border">
          {items.map((item, index) => {
            const delta = trends.get(item.id)?.delta ?? null;
            const confirming = confirmingId === item.id;
            return (
              <li
                key={item.id}
                className="rise-in flex items-center"
                style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
              >
                <button
                  type="button"
                  onClick={() => void open(item.id)}
                  disabled={opening === item.id}
                  className="flex min-h-[5.25rem] min-w-0 flex-1 items-center gap-4 py-4 pl-4 pr-2 text-left transition-colors active:bg-wash sm:pl-5 [@media(hover:hover)]:hover:bg-wash/60"
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-wash text-lg font-medium tabular-nums text-ink">
                    {item.score ?? "–"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">
                      {item.productName ?? "Audit"}
                    </span>
                    <span className="block truncate text-caption text-muted">
                      {item.url?.replace(/^https?:\/\//, "").replace(/\/$/, "") ??
                        "Audit sur captures"}
                      {" · "}
                      {new Intl.DateTimeFormat("fr-FR", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      }).format(item.createdAt)}
                    </span>
                    {delta !== null ? (
                      <span
                        className={`mt-1 inline-flex items-center gap-1 text-caption font-medium ${
                          delta > 0 ? "text-praise" : delta < 0 ? "text-critical" : "text-subtle"
                        }`}
                      >
                        {delta > 0 ? (
                          <ArrowUpRight className="size-3.5" />
                        ) : delta < 0 ? (
                          <ArrowDownRight className="size-3.5" />
                        ) : (
                          <Minus className="size-3.5" />
                        )}
                        {delta === 0
                          ? "Score stable"
                          : `${delta > 0 ? "+" : ""}${delta} points depuis le précédent audit`}
                      </span>
                    ) : null}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-1 pr-3 sm:pr-4">
                  {confirming ? (
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        setConfirmingId(null);
                        void remove(item.id);
                      }}
                      onBlur={() => setConfirmingId(null)}
                      className="h-9 rounded-pill bg-critical px-3 text-caption font-medium text-white active:scale-95"
                    >
                      Supprimer
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(item.id)}
                      aria-label={`Supprimer l’audit ${item.productName ?? ""}`}
                      className="grid size-10 place-items-center rounded-full text-subtle transition-colors active:bg-wash [@media(hover:hover)]:hover:bg-wash [@media(hover:hover)]:hover:text-critical"
                    >
                      <Trash2 className="size-[1.125rem]" />
                    </button>
                  )}
                  <ChevronRight className="size-4 text-subtle" aria-hidden="true" />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
