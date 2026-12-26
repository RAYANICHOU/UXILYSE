import { RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CAUSES, type AuditCause } from "@/lib/audit-diagnostics";
import { getAdminSpend, setAdminBudget, type AdminSpendData } from "@/lib/admin-insights";

const usd = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const usdPrecise = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

const ERROR_KIND_LABELS: Record<string, string> = {
  input: "Saisie invalide",
  unreachable: "Site injoignable",
  unavailable: "Moteur indisponible",
  auth_required: "Compte requis",
  timeout: "Délai dépassé",
  server: "Erreur serveur",
};

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-wash p-4">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{value}</dd>
      {hint ? <p className="mt-0.5 text-caption text-muted">{hint}</p> : null}
    </div>
  );
}

/** Dépenses OpenRouter, budget mensuel et santé du moteur d'audit. */
export function SpendPanel() {
  const [data, setData] = useState<AdminSpendData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [budgetInput, setBudgetInput] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const next = await getAdminSpend();
      setData(next);
      setBudgetInput(next.budgetUsd === null ? "" : String(next.budgetUsd));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Impossible de charger les dépenses.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveBudget(event: FormEvent) {
    event.preventDefault();
    const trimmed = budgetInput.trim().replace(",", ".");
    const value = trimmed === "" ? null : Number(trimmed);
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      setError("Indiquez un montant en dollars, par exemple 20.");
      return;
    }
    setSavingBudget(true);
    setError("");
    try {
      const result = await setAdminBudget({ data: { usd: value } });
      setData((current) => (current ? { ...current, budgetUsd: result.budgetUsd } : current));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Budget non enregistré.");
    } finally {
      setSavingBudget(false);
    }
  }

  if (!data) {
    return (
      <div role="status" className="rounded-2xl bg-surface p-6 text-sm text-muted">
        {error || (loading ? "Chargement des dépenses…" : "Aucune donnée.")}
      </div>
    );
  }

  const monthly = data.usage?.monthly ?? 0;
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const projected = data.live && now.getDate() > 0 ? (monthly / now.getDate()) * daysInMonth : null;
  const costPerAudit =
    data.live && data.audits.month > 0 && monthly > 0 ? monthly / data.audits.month : null;
  const budgetShare =
    data.budgetUsd && data.budgetUsd > 0 ? Math.round((monthly / data.budgetUsd) * 100) : null;
  const over = budgetShare !== null && budgetShare >= 100;
  const warn = budgetShare !== null && budgetShare >= 80;
  const projectedOver =
    projected !== null &&
    data.budgetUsd !== null &&
    data.budgetUsd > 0 &&
    projected > data.budgetUsd;
  const finished = data.health.succeeded + data.health.failed;
  const successRate = finished > 0 ? Math.round((data.health.succeeded / finished) * 100) : null;
  const conversion =
    data.health.succeeded > 0 ? Math.round((data.signups30d / data.health.succeeded) * 100) : null;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-line/70 bg-surface p-4 shadow-border sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-title font-semibold">Dépenses OpenRouter</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Lues en direct auprès d’OpenRouter pour la clé du site. Les audits échoués peuvent
              aussi coûter.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Actualiser les dépenses"
            className="shrink-0"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {error ? (
          <p role="alert" className="mt-3 text-sm text-critical">
            {error}
          </p>
        ) : null}

        {!data.live ? (
          <p className="mt-4 rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
            {data.error ?? "Consommation indisponible."}
          </p>
        ) : (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="Aujourd’hui" value={usd.format(data.usage?.daily ?? 0)} />
              <Metric label="7 jours" value={usd.format(data.usage?.weekly ?? 0)} />
              <Metric label="Ce mois" value={usd.format(monthly)} />
              <Metric label="Depuis toujours" value={usd.format(data.usage?.total ?? 0)} />
            </dl>

            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Metric
                label="Coût par audit réussi"
                value={costPerAudit === null ? "—" : usdPrecise.format(costPerAudit)}
                hint={`${data.audits.month} audit${data.audits.month > 1 ? "s" : ""} ce mois`}
              />
              <Metric
                label="Projection fin de mois"
                value={projected === null ? "—" : usd.format(projected)}
                hint="au rythme actuel"
              />
              {data.keyLimit !== null ? (
                <Metric
                  label="Plafond de la clé"
                  value={usd.format(data.keyLimit)}
                  hint={
                    data.keyLimitRemaining !== null
                      ? `${usd.format(data.keyLimitRemaining)} restants`
                      : undefined
                  }
                />
              ) : null}
            </dl>
          </>
        )}

        <form onSubmit={saveBudget} className="mt-5 border-t border-line pt-4">
          <label htmlFor="monthly-budget" className="block text-sm font-medium">
            Budget mensuel (en dollars)
          </label>
          <div className="mt-2 flex gap-2">
            <Input
              id="monthly-budget"
              inputMode="decimal"
              value={budgetInput}
              onChange={(event) => setBudgetInput(event.target.value)}
              placeholder="Ex. 35"
              className="max-w-40"
            />
            <Button type="submit" variant="outline" disabled={savingBudget}>
              {savingBudget ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
          {data.live && budgetShare !== null ? (
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted">
                  {usd.format(monthly)} sur {usd.format(data.budgetUsd ?? 0)}
                </span>
                <span className={`font-medium tabular-nums ${over ? "text-critical" : "text-ink"}`}>
                  {budgetShare} %
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Part du budget mensuel consommée"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(budgetShare, 100)}
                className="mt-2 h-2 overflow-hidden rounded-full bg-wash"
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${
                    warn ? "bg-critical" : "bg-accent"
                  }`}
                  style={{ width: `${Math.min(budgetShare, 100)}%` }}
                />
              </div>
              {over ? (
                <p role="status" className="mt-2 text-sm text-critical">
                  Le budget du mois est dépassé.
                </p>
              ) : projectedOver ? (
                <p role="status" className="mt-2 text-sm text-critical">
                  Au rythme actuel, le budget sera dépassé avant la fin du mois.
                </p>
              ) : null}
            </div>
          ) : null}
        </form>
      </section>

      <section className="rounded-3xl border border-line/70 bg-surface p-4 shadow-border sm:p-6">
        <h3 className="font-semibold">Santé du moteur d’audit</h3>
        <p className="mt-1 text-sm text-muted">{data.health.days} derniers jours.</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric
            label="Taux de réussite"
            value={successRate === null ? "—" : `${successRate} %`}
            hint={`${data.health.succeeded} réussis · ${data.health.failed} échoués`}
          />
          <Metric
            label="Durée moyenne"
            value={data.health.avgSeconds === null ? "—" : `${data.health.avgSeconds} s`}
          />
          <Metric
            label="9 audits sur 10 en moins de"
            value={data.health.p90Seconds === null ? "—" : `${data.health.p90Seconds} s`}
          />
          <Metric
            label="Comptes créés"
            value={String(data.signups30d)}
            hint={conversion === null ? undefined : `${conversion} % des audits réussis`}
          />
        </dl>
        {data.health.failuresByKind.length > 0 ? (
          <ul className="mt-4 divide-y divide-line">
            {data.health.failuresByKind.map((row) => (
              <li key={row.kind} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-muted">
                  {CAUSES[row.kind as AuditCause]?.label ?? ERROR_KIND_LABELS[row.kind] ?? row.kind}
                </span>
                <span className="font-medium tabular-nums text-ink">{row.count}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted">Aucun échec sur la période.</p>
        )}
      </section>
    </div>
  );
}
