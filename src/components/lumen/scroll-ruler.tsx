/**
 * Règle de défilement : remplace la barre native par une graduation fine
 * le long du bord droit, avec un repère bleu et le pourcentage lu en filigrane.
 * Au survol ou au maintien, les graduations proches du curseur s'agrandissent et s'écartent
 * légèrement (effet de loupe). Un clic ou un glissé sur la règle fait défiler la page.
 * Sur écran tactile : une fine pilule bleue le long du bord droit, visible pendant le défilement
 * puis effacée ; sa hauteur suit la part de page visible et elle ne capte aucun geste.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

const TICK_GAP = 8;
const MAJOR_EVERY = 5;
const LENS_RADIUS = 64;
const LENS_MAX_WIDTH = 26;

const baseWidth = (index: number) => (index % MAJOR_EVERY === 0 ? 12 : 6);

export function ScrollRuler() {
  const [scrollable, setScrollable] = useState(false);
  const [active, setActive] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [count, setCount] = useState(0);
  const rulerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const tickRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dragging = useRef(false);
  const frame = useRef(0);
  const idleTimer = useRef<number | undefined>(undefined);

  const wake = useCallback(() => {
    setActive(true);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => {
      if (!dragging.current) setActive(false);
    }, 1400);
  }, []);

  // Loupe : agrandit et écarte les graduations autour de la position du curseur (null = repos).
  const applyLens = useCallback((clientY: number | null) => {
    const track = trackRef.current;
    if (!track) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const origin = clientY === null ? null : clientY - track.getBoundingClientRect().top;
    tickRefs.current.forEach((tick, index) => {
      if (!tick) return;
      const base = baseWidth(index);
      if (origin === null) {
        tick.style.width = `${base}px`;
        tick.style.transform = "";
        tick.removeAttribute("data-hot");
        return;
      }
      const delta = index * TICK_GAP - origin;
      const closeness = Math.max(0, 1 - Math.abs(delta) / LENS_RADIUS);
      const strength = closeness * closeness;
      if (!reduceMotion) {
        tick.style.width = `${base + strength * (LENS_MAX_WIDTH - base)}px`;
        tick.style.transform = `translateY(${Math.sign(delta) * closeness ** 1.5 * 5}px)`;
      }
      if (strength > 0.45) tick.setAttribute("data-hot", "");
      else tick.removeAttribute("data-hot");
    });
  }, []);

  const scheduleLens = useCallback(
    (clientY: number | null) => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => applyLens(clientY));
    },
    [applyLens],
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("has-scroll-ruler");

    const update = () => {
      const max = root.scrollHeight - window.innerHeight;
      setScrollable(max > 8);
      const track = trackRef.current;
      if (track) setCount(Math.floor(track.clientHeight / TICK_GAP) + 1);
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      const ruler = rulerRef.current;
      ruler?.style.setProperty("--p", String(progress));
      // Hauteur de la pilule tactile : proportion de la page visible (bornée pour rester lisible).
      const share = Math.min(
        1,
        Math.max(0.08, window.innerHeight / Math.max(root.scrollHeight, 1)),
      );
      ruler?.style.setProperty("--h", `${share * 100}%`);
      if (labelRef.current) {
        labelRef.current.textContent = `${String(Math.round(progress * 100)).padStart(3, "0")}%`;
      }
    };
    const onScroll = () => {
      update();
      wake();
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    return () => {
      root.classList.remove("has-scroll-ruler");
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
      observer.disconnect();
      window.clearTimeout(idleTimer.current);
      cancelAnimationFrame(frame.current);
    };
  }, [wake]);

  const seek = (clientY: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: ratio * max });
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = true;
    setPressed(true);
    setActive(true);
    seek(event.clientY);
    scheduleLens(event.clientY);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) seek(event.clientY);
    scheduleLens(event.clientY);
  };

  const onPointerEnd = () => {
    dragging.current = false;
    setPressed(false);
    wake();
  };

  return (
    <div
      ref={rulerRef}
      aria-hidden="true"
      className="scroll-ruler"
      data-active={active}
      data-dragging={pressed}
      data-visible={scrollable}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        if (!dragging.current) scheduleLens(null);
      }}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <div ref={trackRef} className="scroll-ruler-track">
        <div className="scroll-ruler-ticks">
          {Array.from({ length: count }, (_, index) => (
            <span
              key={index}
              ref={(node) => {
                tickRefs.current[index] = node;
              }}
              className="scroll-ruler-tick"
              data-major={index % MAJOR_EVERY === 0 ? "" : undefined}
              style={{ top: index * TICK_GAP, width: baseWidth(index) }}
            />
          ))}
        </div>
        <span className="scroll-ruler-thumb" />
        <div className="scroll-ruler-marker">
          <span ref={labelRef} className="scroll-ruler-label">
            000%
          </span>
          <span className="scroll-ruler-needle" />
        </div>
      </div>
    </div>
  );
}
