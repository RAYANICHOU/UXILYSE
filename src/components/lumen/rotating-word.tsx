/**
 * Mot qui change dans le titre de l'accueil : un seul tour, puis il se fixe.
 * Chaque mot glisse verticalement dans une zone masquée, avec un léger flou ;
 * le conteneur prend la largeur du mot affiché (suivie en continu, y compris au chargement
 * de la police), et rien n'est jamais rogné horizontalement : la ligne reste centrée.
 * Le tour s'arrête dès que la personne agit (focus) ou si elle limite les animations.
 */
import { useEffect, useRef, useState } from "react";

const WORDS = ["site web.", "application.", "plateforme."] as const;
const LAST = WORDS.length - 1;
const START_DELAY_MS = 1600;
const STEP_MS = 2000;

export function RotatingWord() {
  const [index, setIndex] = useState(0);
  const [armed, setArmed] = useState(false);
  const [widths, setWidths] = useState<number[]>([]);
  const refs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const nodes = refs.current.filter((node): node is HTMLSpanElement => node !== null);
    const measure = () => setWidths(refs.current.map((node) => node?.offsetWidth ?? 0));
    measure();
    const observer = new ResizeObserver(measure);
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIndex(LAST);
      return;
    }
    const timers: number[] = [];
    const stop = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.length = 0;
    };
    const settle = () => {
      stop();
      setArmed(true);
      setIndex(LAST);
    };
    for (let step = 1; step <= LAST; step += 1) {
      timers.push(
        window.setTimeout(
          () => {
            setArmed(true);
            setIndex(step);
          },
          START_DELAY_MS + (step - 1) * STEP_MS,
        ),
      );
    }
    document.addEventListener("focusin", settle, { once: true });
    return () => {
      stop();
      document.removeEventListener("focusin", settle);
    };
  }, []);

  return (
    <span className="sm:flex sm:justify-center">
      <span
        className="rotating-word"
        data-armed={armed}
        style={widths[index] ? { width: widths[index] } : undefined}
      >
        {WORDS.map((word, position) => (
          <span
            key={word}
            ref={(node) => {
              refs.current[position] = node;
            }}
            aria-hidden={position === LAST ? undefined : true}
            data-state={position === index ? "active" : position < index ? "past" : "next"}
            className="rotating-word-item"
          >
            {word}
          </span>
        ))}
      </span>
    </span>
  );
}
