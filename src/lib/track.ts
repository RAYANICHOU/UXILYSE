/**
 * Envoi des événements de mesure depuis le navigateur.
 * Respecte « Ne pas me suivre » et n'échoue jamais : à appeler sans await.
 */
import type { EventName, EventProps } from "@/lib/analytics-events";
import { trackEvent } from "@/lib/analytics";

const SESSION_KEY = "uxilyse.sid";
let memorySession: string | null = null;

function sessionId(): string {
  if (memorySession) return memorySession;
  try {
    const existing = window.localStorage.getItem(SESSION_KEY);
    if (existing && existing.length >= 8) return (memorySession = existing);
    const created = crypto.randomUUID();
    window.localStorage.setItem(SESSION_KEY, created);
    return (memorySession = created);
  } catch {
    return (memorySession = crypto.randomUUID());
  }
}

export function track(name: EventName, props?: EventProps) {
  if (typeof window === "undefined") return;
  if (navigator.doNotTrack === "1") return;
  void trackEvent({ data: { sessionId: sessionId(), name, props } }).catch(() => {});
}
