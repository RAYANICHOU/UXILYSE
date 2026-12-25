/**
 * État client du parcours d'audit.
 * Il coordonne la phase d'affichage, la requête en cours et l'historique local.
 * Si l'interface reste bloquée sur "analyse", inspecter startAudit, finishAudit
 * et failAudit avant de toucher aux composants visuels.
 */
import { create } from "zustand";
import type { CompressedImage } from "@/lib/compress-image";
import type { AuditRecord, AuditReport, SiteAudit } from "@/lib/audit-types";

const STORAGE_KEY = "uxilyse.recents.v1";
const LEGACY_STORAGE_KEY = "uxify.recents.v1";
const MAX_RECENTS = 8;

export type Phase = "idle" | "analyzing" | "report";

export type EngineMode = "unknown" | "ai";

type AuditState = {
  phase: Phase;
  engineMode: EngineMode;
  url: string;
  images: CompressedImage[];
  recents: AuditRecord[];
  current: AuditRecord | null;
  screenshotUrl: string | null;
  requestId: string | null;
  hydrate: () => void;
  setUrl: (url: string) => void;
  setEngineMode: (mode: EngineMode) => void;
  addImages: (images: CompressedImage[]) => void;
  removeImage: (previewUrl: string) => void;
  clearImages: () => void;
  startAudit: () => string;
  isCurrentRequest: (id: string) => boolean;
  finishAudit: (record: AuditRecord, screenshotUrl: string | null) => void;
  failAudit: () => void;
  openRecent: (id: string) => void;
  openRecord: (record: AuditRecord) => void;
  removeRecent: (id: string) => void;
  reset: () => void;
};

function loadRecents(): AuditRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const current = window.localStorage.getItem(STORAGE_KEY);
    const legacy = current ? null : window.localStorage.getItem(LEGACY_STORAGE_KEY);
    const raw = current ?? legacy;
    if (!raw) return [];
    if (legacy) {
      try {
        window.localStorage.setItem(STORAGE_KEY, legacy);
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {
        // Keep the legacy history available if storage migration is unavailable.
      }
    }
    const parsed = JSON.parse(raw) as AuditRecord[];
    return Array.isArray(parsed)
      ? parsed.filter((record) => record.id !== "sample-linear").slice(0, MAX_RECENTS)
      : [];
  } catch {
    return [];
  }
}

function saveRecents(recents: AuditRecord[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(recents));
  } catch {
    /* quota */
  }
}

export const useAuditStore = create<AuditState>((set, get) => ({
  phase: "idle",
  engineMode: "unknown",
  url: "",
  images: [],
  recents: [],
  current: null,
  screenshotUrl: null,
  requestId: null,
  hydrate: () => set({ recents: loadRecents() }),
  setUrl: (url) => set({ url }),
  setEngineMode: (engineMode) => set({ engineMode }),
  addImages: (images) =>
    set((state) => ({
      images: [...state.images, ...images].slice(0, 4),
    })),
  removeImage: (previewUrl) =>
    set((state) => {
      const target = state.images.find((image) => image.previewUrl === previewUrl);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return { images: state.images.filter((image) => image.previewUrl !== previewUrl) };
    }),
  clearImages: () =>
    set((state) => {
      for (const image of state.images) URL.revokeObjectURL(image.previewUrl);
      return { images: [] };
    }),
  startAudit: () => {
    const requestId = crypto.randomUUID();
    set({
      phase: "analyzing",
      engineMode: "unknown",
      screenshotUrl: null,
      requestId,
    });
    return requestId;
  },
  isCurrentRequest: (id) => get().requestId === id && get().phase === "analyzing",
  finishAudit: (record, screenshotUrl) => {
    const recents = [record, ...get().recents.filter((item) => item.id !== record.id)].slice(
      0,
      MAX_RECENTS,
    );
    saveRecents(recents);
    set({
      phase: "report",
      current: record,
      recents,
      screenshotUrl,
      requestId: null,
    });
  },
  failAudit: () => set({ phase: "idle", requestId: null }),
  openRecent: (id) => {
    const record = get().recents.find((item) => item.id === id);
    if (!record) return;
    set({
      phase: "report",
      current: record,
      screenshotUrl: null,
      requestId: null,
    });
  },
  openRecord: (record) =>
    set({ phase: "report", current: record, screenshotUrl: null, requestId: null }),
  removeRecent: (id) => {
    const recents = get().recents.filter((item) => item.id !== id);
    saveRecents(recents);
    set({ recents });
  },
  reset: () =>
    set((state) => {
      for (const image of state.images) URL.revokeObjectURL(image.previewUrl);
      return {
        phase: "idle",
        engineMode: "unknown",
        url: "",
        images: [],
        current: null,
        screenshotUrl: null,
        requestId: null,
      };
    }),
}));

export function makeRecord(
  report: AuditReport,
  source: {
    url?: string;
    imageCount: number;
    site?: SiteAudit;
    serverId?: string;
  },
): AuditRecord {
  return {
    id: crypto.randomUUID(),
    serverId: source.serverId,
    createdAt: Date.now(),
    url: source.url,
    imageCount: source.imageCount,
    report,
    site: source.site,
  };
}
