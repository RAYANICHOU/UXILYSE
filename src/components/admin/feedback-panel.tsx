import { Star } from "lucide-react";
import { useEffect, useState } from "react";
import { getAdminFeedback, type AdminFeedbackData } from "@/lib/admin-stats";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

/** Avis des utilisateurs : note moyenne, répartition et derniers commentaires. */
export function FeedbackPanel({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<AdminFeedbackData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getAdminFeedback()
      .then((next) => {
        if (active) setData(next);
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Impossible de charger les avis.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const max = Math.max(1, ...(data?.distribution ?? [0]));
  const comments = data?.recent.filter((item) => item.comment) ?? [];

  return (
    <section className="rounded-3xl border border-line/70 bg-surface p-4 shadow-border sm:p-6">
      <h3 className="font-semibold">Avis des utilisateurs</h3>
      {error ? <p className="mt-2 text-sm text-critical">{error}</p> : null}
      {!data ? (
        !error ? (
          <p className="mt-2 text-sm text-muted">Chargement…</p>
        ) : null
      ) : data.total === 0 ? (
        <p className="mt-2 text-sm text-muted">Aucun avis pour l’instant.</p>
      ) : (
        <>
          <div className="mt-4 grid gap-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
            <div>
              <p className="flex items-baseline gap-1.5 text-3xl font-semibold tabular-nums text-ink">
                {data.average?.toString().replace(".", ",")}
                <span className="text-sm font-normal text-muted">/ 5</span>
              </p>
              <p className="text-caption text-muted">{data.total} avis</p>
            </div>
            <ul className="grid gap-1.5" aria-label="Répartition des notes">
              {[5, 4, 3, 2, 1].map((rating) => {
                const count = data.distribution[rating - 1] ?? 0;
                return (
                  <li key={rating} className="flex items-center gap-2 text-caption text-muted">
                    <span className="flex w-8 items-center gap-0.5 tabular-nums">
                      {rating}
                      <Star className="size-3 fill-[#f5b301] text-[#f5b301]" aria-hidden="true" />
                    </span>
                    <span
                      className="h-2 flex-1 overflow-hidden rounded-full bg-wash"
                      aria-hidden="true"
                    >
                      <span
                        className="block h-full rounded-full bg-accent"
                        style={{ width: `${(count / max) * 100}%` }}
                      />
                    </span>
                    <span className="w-6 text-right tabular-nums">{count}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          {comments.length > 0 ? (
            <ul className="mt-5 divide-y divide-line">
              {comments.map((item) => (
                <li key={item.id} className="py-3">
                  <p className="flex flex-wrap items-center gap-x-2 text-caption text-muted">
                    <span className="font-medium tabular-nums text-ink">{item.rating}/5</span>
                    <span>{item.kind === "global" ? "Avis global" : "Rapport"}</span>
                    {item.author ? <span>· {item.author}</span> : null}
                    {item.url ? (
                      <span className="break-all">· {item.url.replace(/^https?:\/\//, "")}</span>
                    ) : null}
                    <span>· {dateFormatter.format(new Date(item.createdAt))}</span>
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink">{item.comment}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
