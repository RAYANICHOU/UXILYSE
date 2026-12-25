/**
 * Bouton d'envoi réduit à une icône ronde, pensé pour se loger à droite d'un champ.
 * Il reste dans le DOM (la touche Entrée continue d'envoyer le formulaire) mais n'apparaît,
 * en fondu, que lorsque `visible` est vrai, c'est-à-dire quand l'utilisateur a commencé à écrire.
 */
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function SubmitIconButton({
  label,
  visible,
  loading = false,
  floating = true,
  icon: Icon = ArrowRight,
  className,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** Nom accessible du bouton, aussi affiché en infobulle. */
  label: string;
  visible: boolean;
  loading?: boolean;
  /** `true` : posé dans le champ, à droite. `false` : bouton autonome (par exemple avec des captures). */
  floating?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <button
      type="submit"
      aria-label={label}
      title={label}
      aria-hidden={visible ? undefined : true}
      tabIndex={visible ? undefined : -1}
      disabled={loading}
      aria-busy={loading || undefined}
      className={cn(
        "group/btn grid shrink-0 place-items-center rounded-full bg-ink text-bg transition-[opacity,scale,background-color] duration-200 ease-out select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
        floating ? "absolute right-1 top-1/2 z-20 size-10 -translate-y-1/2" : "size-12",
        visible
          ? "scale-100 opacity-100 active:scale-90 [@media(hover:hover)]:hover:opacity-90"
          : "pointer-events-none scale-50 opacity-0",
        className,
      )}
      {...props}
    >
      {loading ? (
        <span className="btn-spinner" aria-hidden="true" />
      ) : (
        <Icon
          className="size-[18px] transition-transform duration-200 [@media(hover:hover)]:group-hover/btn:translate-x-0.5"
          strokeWidth={1.9}
          aria-hidden="true"
        />
      )}
    </button>
  );
}
