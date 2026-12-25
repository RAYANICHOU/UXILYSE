import { useEffect, useRef, type CSSProperties } from "react";

export type Step = { step: string; title: string; body: string };

/** Position d'une carte selon la progression `t` (0 = première, n-1 = dernière). */
function cardVars(index: number, t: number): CSSProperties {
  const r = index - t;
  const passed = r < 0;
  const y = passed ? r * 56 : r * 16;
  const scale = passed ? 1 : 1 - r * 0.06;
  const opacity = passed ? Math.max(0, 1 + r * 1.5) : Math.max(0.4, 1 - r * 0.18);
  return {
    "--y": `${y.toFixed(1)}px`,
    "--s": scale.toFixed(3),
    "--o": opacity.toFixed(3),
    "--z": String(100 - index),
  } as CSSProperties;
}

const smooth = (f: number) => f * f * (3 - 2 * f);

/**
 * Sur mobile : les cartes sont empilées, la première au premier plan ; au défilement
 * elle s'efface vers le haut et la suivante passe devant. Sur écran large : 3 colonnes.
 * L'effet est désactivé avec « réduire les animations ».
 */
export function StepsStack({ items }: { items: readonly Step[] }) {
  const outer = useRef<HTMLDivElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px) and (prefers-reduced-motion: no-preference)");
    let frame = 0;

    const update = () => {
      frame = 0;
      const o = outer.current;
      const s = sticky.current;
      const l = list.current;
      if (!o || !s || !l || !mq.matches) return;
      const top = parseFloat(getComputedStyle(s).top) || 0;
      const travel = o.offsetHeight - s.offsetHeight;
      const p = travel > 0 ? (top - o.getBoundingClientRect().top) / travel : 0;
      const u = Math.min(1, Math.max(0, p)) * (items.length - 1);
      const k = Math.min(items.length - 2, Math.floor(u));
      const t = k + smooth(u - k);
      Array.from(l.children).forEach((child, i) => {
        const vars = cardVars(i, t) as Record<string, string>;
        for (const name of Object.keys(vars)) {
          (child as HTMLElement).style.setProperty(name, vars[name]);
        }
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    mq.addEventListener("change", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mq.removeEventListener("change", schedule);
    };
  }, [items.length]);

  return (
    <div ref={outer} className="steps-stack">
      <div ref={sticky} className="steps-stack-sticky">
        <div ref={list} className="steps-stack-list text-center">
          {items.map((item, i) => (
            <div key={item.step} className="landing-glass-step" style={cardVars(i, 0)}>
              <p className="mx-auto grid size-9 place-items-center rounded-full bg-wash text-caption font-medium tabular-nums text-muted">
                {item.step}
              </p>
              <h3 className="mt-4 text-title font-medium tracking-tight text-ink">{item.title}</h3>
              <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
