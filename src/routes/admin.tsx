import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronLeft, ChevronRight, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getAdminDashboard,
  getAdminSettings,
  getAdminStatus,
  loginAdmin,
  logoutAdmin,
  updateAdminCredentials,
  type AdminAuditItem,
  type AdminDashboardData,
  type AdminMessageItem,
} from "@/lib/admin";

export const Route = createFileRoute("/admin")({ component: AdminPage });

type AdminStatus = { configured: boolean; authenticated: boolean };
type AdminItem = AdminAuditItem | AdminMessageItem;
type AdminSection = "audits" | "messages" | "settings";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDate(value: string) {
  return dateFormatter.format(new Date(value));
}

function AdminPage() {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [section, setSection] = useState<AdminSection>("audits");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState("admin");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [offset, setOffset] = useState(0);
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [selected, setSelected] = useState<AdminItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadDashboard(
    nextSection: "audits" | "messages" = section === "settings" ? "audits" : section,
    nextOffset = offset,
  ) {
    setLoading(true);
    setError("");
    try {
      const data = await getAdminDashboard({ data: { section: nextSection, offset: nextOffset } });
      setDashboard(data);
      setSection(nextSection);
      setOffset(nextOffset);
      setSelected(null);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Impossible de charger les données.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    getAdminStatus()
      .then((result) => {
        if (!active) return;
        setStatus(result);
        if (result.authenticated) {
          void getAdminSettings()
            .then((settings) => {
              if (active) {
                setUsername(settings.username);
                setNewUsername(settings.username);
              }
            })
            .catch((settingsError: unknown) => {
              if (active) {
                setError(
                  settingsError instanceof Error
                    ? settingsError.message
                    : "Impossible de charger les paramètres.",
                );
              }
            });
          void getAdminDashboard({ data: { section: "audits", offset: 0 } })
            .then((data) => {
              if (active) setDashboard(data);
            })
            .catch((loadError: unknown) => {
              if (active) {
                setError(
                  loadError instanceof Error
                    ? loadError.message
                    : "Impossible de charger les données.",
                );
              }
            });
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Impossible de vérifier l'accès administrateur.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await loginAdmin({ data: { username, password } });
      setPassword("");
      setUsername(result.username);
      setNewUsername(result.username);
      setStatus({ configured: true, authenticated: true });
      await loadDashboard("audits", 0);
      setSection("audits");
      setCurrentPassword("");
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Connexion impossible.");
    } finally {
      setLoading(false);
    }
  }

  async function saveCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("La confirmation du nouveau mot de passe ne correspond pas.");
      return;
    }

    setLoading(true);
    try {
      const result = await updateAdminCredentials({
        data: { currentPassword, username: newUsername, newPassword },
      });
      setUsername(result.username);
      setNewUsername(result.username);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setError("");
      setSection("settings");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Impossible d’enregistrer les changements.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    setLoading(true);
    setError("");
    try {
      await logoutAdmin();
      setDashboard(null);
      setSelected(null);
      setStatus((current) => (current ? { ...current, authenticated: false } : current));
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "Déconnexion impossible.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh bg-bg px-5 pb-16 text-ink sm:px-8">
      <header className="mx-auto flex max-w-6xl items-center justify-between border-b border-line py-5">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-ink"
        >
          <ArrowLeft className="size-4" />
          Retour au site
        </Link>
        {status?.authenticated ? (
          <Button variant="ghost" size="sm" onClick={() => void signOut()} disabled={loading}>
            <LogOut className="size-4" />
            Déconnexion
          </Button>
        ) : null}
      </header>

      <section className="mx-auto max-w-6xl pt-10 sm:pt-14">
        <div className="mb-8 flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full bg-surface text-accent shadow-border">
            <ShieldCheck className="size-5" />
          </span>
          <div>
            <p className="text-caption font-medium uppercase tracking-[0.16em] text-muted">
              Espace sécurisé
            </p>
            <h1 className="text-display font-semibold tracking-tight">Administration</h1>
          </div>
        </div>

        {status === null ? (
          <p className="rounded-2xl bg-surface p-6 text-sm text-muted shadow-border">
            Vérification de l’accès…
          </p>
        ) : !status.configured ? (
          <div className="max-w-2xl rounded-2xl bg-surface p-6 shadow-border sm:p-8">
            <h2 className="text-title font-semibold">Accès non configuré</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Ajoutez <code>ADMIN_PASSWORD</code> (16 caractères minimum) et{" "}
              <code>ADMIN_SESSION_SECRET</code> (32 caractères minimum) aux variables
              d’environnement du serveur, puis redémarrez l’application.
            </p>
            {error ? <p className="mt-4 text-sm text-critical">{error}</p> : null}
          </div>
        ) : !status.authenticated ? (
          <form
            onSubmit={submitLogin}
            className="max-w-md rounded-2xl bg-surface p-6 shadow-border sm:p-8"
          >
            <h2 className="text-title font-semibold">Connexion administrateur</h2>
            <label htmlFor="admin-username" className="mt-6 block text-sm font-medium">
              Nom d’utilisateur
            </label>
            <Input
              id="admin-username"
              autoComplete="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="mt-2"
            />
            <label htmlFor="admin-password" className="mt-4 block text-sm font-medium">
              Mot de passe
            </label>
            <Input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2"
            />
            {error ? (
              <p role="alert" className="mt-3 text-sm text-critical">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={loading} className="mt-5 w-full">
              {loading ? "Connexion…" : "Se connecter"}
            </Button>
          </form>
        ) : (
          <>
            <div className="mb-7 grid gap-3 sm:grid-cols-3">
              <StatCard label="Audits conservés (90 jours)" value={dashboard?.counts.audits} />
              <StatCard label="Audits réussis" value={dashboard?.counts.successfulAudits} />
              <StatCard label="Messages reçus" value={dashboard?.counts.messages} />
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2" role="tablist" aria-label="Données administratives">
                <Button
                  type="button"
                  variant={section === "audits" ? "default" : "outline"}
                  onClick={() => void loadDashboard("audits", 0)}
                  disabled={loading}
                >
                  Audits
                </Button>
                <Button
                  type="button"
                  variant={section === "messages" ? "default" : "outline"}
                  onClick={() => void loadDashboard("messages", 0)}
                  disabled={loading}
                >
                  Messages
                </Button>
                <Button
                  type="button"
                  variant={section === "settings" ? "default" : "outline"}
                  onClick={() => {
                    setError("");
                    setNewUsername(username);
                    setSection("settings");
                  }}
                  disabled={loading}
                >
                  Paramètres
                </Button>
              </div>
              {section !== "settings" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void loadDashboard()}
                  disabled={loading}
                >
                  <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
                  Actualiser
                </Button>
              ) : null}
            </div>

            {error ? (
              <p role="alert" className="mb-4 rounded-xl bg-surface p-4 text-sm text-critical">
                {error}
              </p>
            ) : null}

            {section === "settings" ? (
              <form
                onSubmit={saveCredentials}
                className="max-w-xl rounded-2xl bg-surface p-6 shadow-border sm:p-8"
              >
                <h2 className="text-title font-semibold">Identifiants administrateur</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Le mot de passe est stocké sous forme hachée. Le nouveau mot de passe doit
                  contenir au moins 12 caractères (16 en production).
                </p>
                <label htmlFor="current-admin-password" className="mt-6 block text-sm font-medium">
                  Mot de passe actuel
                </label>
                <Input
                  id="current-admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="mt-2"
                />
                <label htmlFor="new-admin-username" className="mt-4 block text-sm font-medium">
                  Nouveau nom d’utilisateur
                </label>
                <Input
                  id="new-admin-username"
                  autoComplete="username"
                  minLength={3}
                  maxLength={80}
                  required
                  value={newUsername}
                  onChange={(event) => setNewUsername(event.target.value)}
                  className="mt-2"
                />
                <label htmlFor="new-admin-password" className="mt-4 block text-sm font-medium">
                  Nouveau mot de passe
                </label>
                <Input
                  id="new-admin-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="mt-2"
                />
                <label htmlFor="confirm-admin-password" className="mt-4 block text-sm font-medium">
                  Confirmer le nouveau mot de passe
                </label>
                <Input
                  id="confirm-admin-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="mt-2"
                />
                {error ? (
                  <p role="alert" className="mt-4 text-sm text-critical">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" disabled={loading} className="mt-5">
                  {loading ? "Enregistrement…" : "Enregistrer les identifiants"}
                </Button>
              </form>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)]">
                <div className="min-h-72 overflow-hidden rounded-2xl bg-surface shadow-border">
                  <div className="border-b border-line px-5 py-4">
                    <h2 className="font-semibold">
                      {section === "audits" ? "Requêtes d’audit" : "Messages reçus"}
                    </h2>
                    <p className="mt-1 text-caption text-muted">
                      {section === "audits"
                        ? "Les captures ne sont pas conservées."
                        : "Demandes de contact et messages aux designers."}
                    </p>
                  </div>
                  <AdminList
                    section={section}
                    items={dashboard?.items ?? []}
                    selectedId={selected?.id ?? null}
                    onSelect={setSelected}
                  />
                  <div className="flex items-center justify-between border-t border-line px-4 py-3">
                    <span className="text-caption text-muted">
                      {dashboard?.items.length
                        ? `${offset + 1}–${offset + dashboard.items.length}`
                        : "Aucun résultat"}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Page précédente"
                        disabled={loading || offset === 0}
                        onClick={() => void loadDashboard(section, Math.max(0, offset - 50))}
                      >
                        <ChevronLeft className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Page suivante"
                        disabled={loading || (dashboard?.items.length ?? 0) < 50}
                        onClick={() => void loadDashboard(section, offset + 50)}
                      >
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  </div>
                </div>
                <AdminDetails item={selected} />
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}

function StatCard({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="rounded-2xl bg-surface p-5 shadow-border">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight">{value ?? "—"}</p>
    </div>
  );
}

function AdminList({
  section,
  items,
  selectedId,
  onSelect,
}: {
  section: "audits" | "messages";
  items: AdminItem[];
  selectedId: string | null;
  onSelect: (item: AdminItem) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="px-5 py-12 text-center text-sm text-muted">
        {section === "audits" ? "Aucun audit enregistré." : "Aucun message enregistré."}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-line">
      {items.map((item) => {
        const isMessage = "source" in item;
        const title = isMessage
          ? item.name || (item.designerId ? `Message pour ${item.designerId}` : item.email)
          : item.productName || item.url || "Audit par captures";
        const subtitle = isMessage
          ? `${item.email ?? "E-mail non renseigné"} · ${item.source === "contact" ? "Contact" : "Designer"}`
          : `${item.status === "succeeded" ? "Terminé" : item.status === "pending" ? "En cours" : "Échec"} · ${
              item.url ? "URL" : `${item.imageCount} capture${item.imageCount > 1 ? "s" : ""}`
            }`;

        return (
          <li key={`${isMessage ? "message" : "audit"}-${item.id}`}>
            <button
              type="button"
              onClick={() => onSelect(item)}
              aria-current={selectedId === item.id ? "true" : undefined}
              className={`w-full px-5 py-4 text-left transition-colors hover:bg-wash/50 ${
                selectedId === item.id ? "bg-wash/50" : ""
              }`}
            >
              <span className="block truncate text-sm font-medium">{title}</span>
              <span className="mt-1 block truncate text-caption text-muted">{subtitle}</span>
              <span className="mt-1 block text-caption text-subtle">
                {formatDate(item.createdAt)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function AdminDetails({ item }: { item: AdminItem | null }) {
  if (!item) {
    return (
      <div className="grid min-h-72 place-items-center rounded-2xl bg-surface p-6 text-center text-sm text-muted shadow-border">
        Sélectionnez une ligne pour consulter les détails.
      </div>
    );
  }

  if ("source" in item) {
    return (
      <article className="self-start rounded-2xl bg-surface p-5 shadow-border sm:p-6">
        <p className="text-caption uppercase tracking-wide text-muted">
          {item.source === "contact" ? "Demande de contact" : "Message à un designer"}
        </p>
        <h2 className="mt-2 break-words text-title font-semibold">
          {item.name || item.designerId || item.email}
        </h2>
        {item.email ? (
          <a
            className="mt-2 inline-block break-all text-sm text-accent"
            href={`mailto:${item.email}`}
          >
            {item.email}
          </a>
        ) : (
          <p className="mt-2 text-sm text-muted">E-mail non renseigné</p>
        )}
        <p className="mt-4 text-caption text-muted">{formatDate(item.createdAt)}</p>
        {item.designerId ? (
          <p className="mt-3 text-sm text-muted">Designer : {item.designerId}</p>
        ) : null}
        <p className="mt-5 whitespace-pre-wrap break-words text-sm leading-relaxed">
          {item.message}
        </p>
      </article>
    );
  }

  return (
    <article className="self-start rounded-2xl bg-surface p-5 shadow-border sm:p-6">
      <p className="text-caption uppercase tracking-wide text-muted">Détail de l’audit</p>
      <h2 className="mt-2 break-words text-title font-semibold">
        {item.productName || item.url || "Audit par captures"}
      </h2>
      <p className="mt-2 text-sm text-muted">{formatDate(item.createdAt)}</p>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-caption text-muted">Statut</dt>
          <dd className="mt-1">{item.status}</dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Score</dt>
          <dd className="mt-1">{item.score ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Durée</dt>
          <dd className="mt-1">
            {item.durationMs === null ? "—" : `${(item.durationMs / 1000).toFixed(1)} s`}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Captures envoyées</dt>
          <dd className="mt-1">{item.imageCount}</dd>
        </div>
      </dl>
      {item.url ? (
        <a
          className="mt-4 block break-all text-sm text-accent"
          href={item.url}
          target="_blank"
          rel="noreferrer"
        >
          {item.url}
        </a>
      ) : null}
      {item.errorMessage ? (
        <p className="mt-4 rounded-xl bg-wash p-3 text-sm text-critical">
          {item.errorKind ? `${item.errorKind} · ` : ""}
          {item.errorMessage}
        </p>
      ) : null}
      {item.report ? (
        <>
          <p className="mt-5 text-sm leading-relaxed text-muted">{item.report.summary}</p>
          <details className="mt-4 rounded-xl bg-wash p-3">
            <summary className="cursor-pointer text-sm font-medium">
              Voir le rapport complet
            </summary>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed">
              {JSON.stringify({ report: item.report, site: item.site }, null, 2)}
            </pre>
          </details>
        </>
      ) : null}
    </article>
  );
}
