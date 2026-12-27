import { ChevronDown, Download, RefreshCw, Search, Trash2, Users } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  deleteAdminAccount,
  exportAdminAccountsCsv,
  getAdminAccountAudits,
  getAdminAccounts,
  type AdminAccountAudit,
  type AdminAccountItem,
  type AdminAccountsData,
} from "@/lib/admin-insights";

type ConfirmRequest = {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
};

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });
const dateTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
});

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-wash p-4">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{value}</dd>
    </div>
  );
}

const PROVIDER_LABELS: Record<string, string> = { google: "Google", facebook: "Facebook" };

export function AccountsPanel({
  requestConfirm,
}: {
  requestConfirm: (request: ConfirmRequest) => void;
}) {
  const [data, setData] = useState<AdminAccountsData | null>(null);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [audits, setAudits] = useState<Record<string, AdminAccountAudit[] | "loading">>({});
  const requestId = useRef(0);

  async function load(nextSearch = appliedSearch, nextOffset = 0) {
    const current = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const next = await getAdminAccounts({ data: { search: nextSearch, offset: nextOffset } });
      if (current !== requestId.current) return;
      setData(next);
      setAppliedSearch(nextSearch);
      setOpenId(null);
    } catch (loadError) {
      if (current !== requestId.current) return;
      setError(
        loadError instanceof Error ? loadError.message : "Impossible de charger les comptes.",
      );
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    void load("", 0);
    // Chargement initial uniquement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    void load(search.trim(), 0);
  }

  async function toggle(account: AdminAccountItem) {
    if (openId === account.id) {
      setOpenId(null);
      return;
    }
    setOpenId(account.id);
    if (audits[account.id] && audits[account.id] !== "loading") return;
    setAudits((current) => ({ ...current, [account.id]: "loading" }));
    try {
      const list = await getAdminAccountAudits({ data: { id: account.id } });
      setAudits((current) => ({ ...current, [account.id]: list }));
    } catch (auditError) {
      setAudits((current) => ({ ...current, [account.id]: [] }));
      setError(
        auditError instanceof Error ? auditError.message : "Impossible de charger l’historique.",
      );
    }
  }

  function askDelete(account: AdminAccountItem) {
    requestConfirm({
      title: "Supprimer ce compte ?",
      description: `${account.email} sera supprimé définitivement, avec ses sessions et ses ${account.auditCount} audit${account.auditCount > 1 ? "s" : ""} enregistré${account.auditCount > 1 ? "s" : ""}. Cette action est irréversible.`,
      confirmLabel: "Supprimer le compte",
      onConfirm: () => {
        void (async () => {
          try {
            await deleteAdminAccount({ data: { id: account.id } });
            setNotice("Compte supprimé.");
            // Si l'on vient de vider la dernière page, on revient à la précédente.
            const offset = data?.offset ?? 0;
            const emptied = data !== null && data.items.length === 1 && offset > 0;
            await load(appliedSearch, emptied ? offset - data.pageSize : offset);
          } catch (deleteError) {
            setError(
              deleteError instanceof Error ? deleteError.message : "Suppression impossible.",
            );
          }
        })();
      },
    });
  }

  async function exportCsv() {
    setError("");
    try {
      const { csv, count } = await exportAdminAccountsCsv();
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `comptes-uxilyse-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice(`${count} compte${count > 1 ? "s" : ""} exporté${count > 1 ? "s" : ""}.`);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Export impossible.");
    }
  }

  const page = data ? Math.floor(data.offset / data.pageSize) + 1 : 1;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div
      role="tabpanel"
      id="admin-panel"
      aria-labelledby="admin-tab-accounts"
      className="space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-title font-semibold">Comptes</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Les personnes inscrites sur Uxilyse. Les mots de passe ne sont jamais affichés.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void load(appliedSearch, data?.offset ?? 0)}
            disabled={loading}
            aria-label="Actualiser"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void exportCsv()}>
            <Download className="size-4" />
            Exporter en CSV
          </Button>
        </div>
      </div>

      {data ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="Aujourd’hui" value={String(data.signupsToday)} />
          <Metric label="7 jours" value={String(data.signups7d)} />
          <Metric label="30 jours" value={String(data.signups30d)} />
          <Metric label="Ont fait un audit" value={String(data.withAudits)} />
        </dl>
      ) : null}

      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-praise/20 bg-praise/10 p-4 text-sm text-praise"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-xl bg-surface p-4 text-sm text-critical">
          {error}
        </p>
      ) : null}

      <section className="overflow-hidden rounded-3xl border border-line/70 bg-surface shadow-border">
        <form onSubmit={submitSearch} className="flex gap-2 border-b border-line p-4 sm:p-5">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher par e-mail ou nom"
              aria-label="Rechercher un compte"
              className="pl-11"
            />
          </div>
          <Button type="submit" variant="outline" disabled={loading}>
            Rechercher
          </Button>
        </form>

        {!data ? (
          <p role="status" className="p-6 text-sm text-muted">
            {loading ? "Chargement des comptes…" : "Aucune donnée."}
          </p>
        ) : data.items.length === 0 ? (
          <div className="grid place-items-center gap-2 p-10 text-center text-sm text-muted">
            <Users className="size-6" aria-hidden="true" />
            {appliedSearch ? "Aucun compte ne correspond." : "Aucun compte pour l’instant."}
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {data.items.map((account) => {
              const expanded = openId === account.id;
              const list = audits[account.id];
              return (
                <Fragment key={account.id}>
                  <li>
                    <button
                      type="button"
                      onClick={() => void toggle(account)}
                      aria-expanded={expanded}
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:px-6"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{account.email}</p>
                        <p className="mt-0.5 truncate text-caption text-muted">
                          {account.name}
                          {account.profession ? ` · ${account.profession}` : ""} · inscrit le{" "}
                          {dateFormatter.format(new Date(account.createdAt))}
                          {account.provider
                            ? ` · ${PROVIDER_LABELS[account.provider] ?? account.provider}`
                            : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm tabular-nums text-ink">
                        {account.auditCount}
                        <span className="ml-1 text-caption text-muted">
                          audit{account.auditCount > 1 ? "s" : ""}
                        </span>
                      </span>
                      <ChevronDown
                        className={`size-4 shrink-0 text-muted transition-transform ${expanded ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    {expanded ? (
                      <div className="border-t border-line bg-wash/50 px-4 py-4 sm:px-6">
                        {list === "loading" || list === undefined ? (
                          <p role="status" className="text-sm text-muted">
                            Chargement de l’historique…
                          </p>
                        ) : list.length === 0 ? (
                          <p className="text-sm text-muted">Aucun audit enregistré.</p>
                        ) : (
                          <ul className="space-y-2">
                            {list.map((audit) => (
                              <li
                                key={audit.id}
                                className="flex items-baseline justify-between gap-3 text-sm"
                              >
                                <span className="min-w-0 truncate">
                                  {audit.productName ??
                                    audit.url?.replace(/^https?:\/\//, "") ??
                                    "Audit sur captures"}
                                </span>
                                <span className="shrink-0 text-caption text-muted">
                                  {audit.score !== null ? `${audit.score}/100 · ` : ""}
                                  {dateTimeFormatter.format(new Date(audit.createdAt))}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          <a
                            href={`mailto:${account.email}`}
                            className="text-sm font-medium text-accent hover:underline"
                          >
                            Écrire à cette personne
                          </a>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => askDelete(account)}
                            className="text-critical"
                          >
                            <Trash2 className="size-4" />
                            Supprimer le compte
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                </Fragment>
              );
            })}
          </ul>
        )}

        {data && data.total > data.pageSize ? (
          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm sm:px-6">
            <span className="text-muted">
              Page {page} sur {pages} · {data.total} compte{data.total > 1 ? "s" : ""}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading || data.offset === 0}
                onClick={() => void load(appliedSearch, Math.max(0, data.offset - data.pageSize))}
              >
                Précédent
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading || data.offset + data.pageSize >= data.total}
                onClick={() => void load(appliedSearch, data.offset + data.pageSize)}
              >
                Suivant
              </Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
