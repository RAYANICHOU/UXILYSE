import { Sparkles } from "lucide-react";
import { useAuditStore } from "@/lib/audit-store";

export function Analyzing() {
  const url = useAuditStore((s) => s.url);
  const images = useAuditStore((s) => s.images);
  const engineMode = useAuditStore((s) => s.engineMode);

  const host = url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  const preview = images[0]?.previewUrl;

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-lg flex-col items-center justify-center px-5 py-16 text-center">
      {preview ? (
        <img
          src={preview}
          alt=""
          className="lumen-enter mb-10 h-40 w-64 rounded-lg object-cover shadow-border outline outline-1 -outline-offset-1 outline-ink/10"
        />
      ) : (
        <div className="lumen-enter mb-10 w-full max-w-sm rounded-lg bg-surface px-4 py-3 text-left shadow-border">
          <div className="mb-3 flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-wash" />
            <span className="size-2 rounded-full bg-wash" />
            <span className="size-2 rounded-full bg-wash" />
          </div>
          <p className="truncate text-caption text-muted">{host || "Interface"}</p>
          <div className="mt-4 space-y-2">
            <div className="h-2 w-2/3 rounded-full bg-wash" />
            <div className="h-2 w-full rounded-full bg-wash" />
            <div className="h-2 w-5/6 rounded-full bg-wash" />
          </div>
        </div>
      )}

      <p
        className="lumen-shimmer text-xl font-medium tracking-tight"
        role="status"
        aria-atomic="true"
      >
        {images.length > 0 ? "Analyse visuelle de vos captures" : "Analyse du site"}
      </p>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
        {images.length > 0
          ? "Vos captures sont étudiées ensemble. Le délai dépend de la disponibilité du modèle IA."
          : "Le délai dépend de la taille du site et de la disponibilité du modèle IA."}
      </p>
      {engineMode === "ai" ? (
        <span className="mt-5 inline-flex items-center gap-1.5 rounded-pill bg-surface px-3 py-1 text-caption font-medium text-ink shadow-border">
          <Sparkles className="size-3.5 text-subtle" />
          Analyse par IA
        </span>
      ) : null}
    </div>
  );
}
