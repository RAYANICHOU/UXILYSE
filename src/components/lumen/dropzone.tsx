import { ArrowLeft, ImagePlus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { compressImage, isImageFile } from "@/lib/compress-image";
import { useAuditStore } from "@/lib/audit-store";
import { cn } from "@/lib/utils";

export function Dropzone() {
  const images = useAuditStore((s) => s.images);
  const addImages = useAuditStore((s) => s.addImages);
  const removeImage = useAuditStore((s) => s.removeImage);
  const clearImages = useAuditStore((s) => s.clearImages);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pageDrag, setPageDrag] = useState(false);
  const dragDepth = useRef(0);
  const empty = images.length === 0;

  const ingest = useCallback(
    async (files: File[]) => {
      const remaining = 4 - useAuditStore.getState().images.length;
      if (remaining <= 0) {
        toast.error("Quatre captures suffisent.");
        return;
      }
      const picked = files.filter(isImageFile).slice(0, remaining);
      if (!picked.length) {
        toast.error("Ajoutez une image PNG, JPG ou WebP.");
        return;
      }
      setBusy(true);
      try {
        const compressed = await Promise.all(picked.map(compressImage));
        addImages(compressed);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Import impossible.");
      } finally {
        setBusy(false);
      }
    },
    [addImages],
  );

  // Un fichier glissé au-dessus de la page fait apparaître le cadre ; le déposer n'importe où l'ajoute.
  useEffect(() => {
    if (!empty) return;
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepth.current += 1;
      setPageDrag(true);
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setPageDrag(false);
    };
    const onOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setPageDrag(false);
      setDragging(false);
      void ingest(Array.from(event.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [empty, ingest]);

  return (
    <div className="w-full">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const list = event.target.files ? Array.from(event.target.files) : [];
          void ingest(list);
          event.target.value = "";
        }}
      />

      {images.length > 0 ? (
        <div className="grid justify-items-center gap-3">
          <ul className="flex flex-wrap justify-center gap-3">
            {images.map((image) => (
              <li key={image.previewUrl} className="pop-in relative">
                <img
                  src={image.previewUrl}
                  alt={image.name}
                  className="h-24 w-36 rounded-md object-cover outline outline-1 -outline-offset-1 outline-ink/10"
                />
                <button
                  type="button"
                  onClick={() => removeImage(image.previewUrl)}
                  className="absolute -right-1.5 -top-1.5 grid size-11 place-items-center"
                  aria-label={`Retirer ${image.name}`}
                >
                  <span className="grid size-7 place-items-center rounded-full bg-ink text-bg shadow-soft">
                    <X className="size-3.5" strokeWidth={2} />
                  </span>
                </button>
              </li>
            ))}
            {images.length < 4 ? (
              <li>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="grid h-24 w-36 place-items-center rounded-md bg-surface text-muted shadow-border transition-opacity duration-150 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <ImagePlus className="size-5" strokeWidth={1.6} />
                  <span className="sr-only">Ajouter une capture</span>
                </button>
              </li>
            ) : null}
          </ul>
          <button
            type="button"
            onClick={clearImages}
            className="inline-flex min-h-11 items-center gap-2 rounded-pill px-4 text-sm text-muted transition-colors hover:bg-wash hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft className="size-4" strokeWidth={1.8} />
            Supprimer les captures et revenir au lien
          </button>
        </div>
      ) : (
        <div className="grid justify-items-center gap-3.5">
          <div
            aria-hidden="true"
            className="flex w-full max-w-60 items-center gap-3 text-caption text-subtle"
          >
            <span className="h-px flex-1 bg-linear-to-r from-transparent to-line" />
            ou
            <span className="h-px flex-1 bg-linear-to-l from-transparent to-line" />
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragEnter={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            disabled={busy}
            className={cn(
              "group inline-flex h-10 items-center justify-center gap-2 rounded-pill border border-dashed bg-surface/30 px-4 text-[13px] tracking-[-0.005em] text-ink/85 shadow-[inset_0_1px_0_color-mix(in_oklab,white_6%,transparent)] backdrop-blur-md transition-[background-color,border-color,color,transform] duration-300 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              dragging
                ? "border-accent/70 bg-accent/10 text-accent"
                : pageDrag
                  ? "border-accent/45"
                  : "border-line hover:border-accent/40 hover:bg-surface/55 hover:text-ink",
            )}
          >
            <ImagePlus
              className="size-[15px] text-accent transition-transform duration-300 ease-out group-hover:-translate-y-px group-hover:scale-110 group-hover:-rotate-6 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
              strokeWidth={1.6}
            />
            {busy ? "Préparation…" : "Ajouter des captures d’écran"}
          </button>
        </div>
      )}
    </div>
  );
}
