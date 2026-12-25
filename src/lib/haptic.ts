/** Petite vibration de confirmation sur les téléphones qui la gèrent (ignorée ailleurs et en « moins de mouvement »). */
export function haptic(duration = 10) {
  try {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate(duration);
  } catch {
    // Vibration indisponible : sans importance.
  }
}
