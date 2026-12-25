import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type Step = { step: string; title: string; body: string };

/**
 * Sur mobile : carrousel qui s'aimante carte par carte, la suivante dépasse légèrement
 * et des points indiquent la position. Sur écran large : trois colonnes.
 */
export function StepsStack({ items }: { items: readonly Step[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  function cards() {
    return Array.from(track.current?.children ?? []) as HTMLElement[];
  }

  function onScroll() {
    const el = track.current;
    const first = cards()[0];
    if (!el || !first) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const index = Math.round(el.scrollLeft / (first.offsetWidth + gap));
    setActive(Math.min(items.length - 1, Math.max(0, index)));
  }

  function goTo(index: number) {
    const card = cards()[index];
    if (card) card.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }

  return (
    <div>
      <div
        ref={track}
        onScroll={onScroll}
        className="steps-track -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-5 pb-1 [scroll-padding-inline:1.25rem] sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0"
      >
        {items.map((item) => (
          <div
            key={item.step}
            className="landing-glass-step w-[82%] shrink-0 snap-start text-center sm:w-auto"
          >
            <p className="mx-auto grid size-9 place-items-center rounded-full bg-wash text-caption font-medium tabular-nums text-muted">
              {item.step}
            </p>
            <h3 className="mt-4 text-title font-medium tracking-tight text-ink">{item.title}</h3>
            <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">{item.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-center gap-1 sm:hidden">
        {items.map((item, i) => (
          <button
            key={item.step}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`Étape ${item.step} : ${item.title}`}
            aria-current={i === active}
            className="grid size-6 place-items-center"
          >
            <span
              className={cn(
                "h-1.5 rounded-full transition-[width,background-color] duration-300",
                i === active ? "w-5 bg-ink" : "w-1.5 bg-line",
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
