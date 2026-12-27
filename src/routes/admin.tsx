import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  Database,
  Download,
  ExternalLink,
  FileSearch,
  Inbox,
  Layers,
  ListChecks,
  LogOut,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AccountsPanel } from "@/components/admin/accounts-panel";
import { FeedbackPanel } from "@/components/admin/feedback-panel";
import { SpendPanel } from "@/components/admin/spend-panel";
import { CAUSES, resolveCause } from "@/lib/audit-diagnostics";
import { haptic } from "@/lib/haptic";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  scoreKeysOf,
  SCORE_LABELS,
  SEVERITY_LABELS,
  type FindingSeverity,
} from "@/lib/audit-types";
import {
  getAdminDashboard,
  getAdminFunnel,
  getAdminSettings,
  getAdminStatus,
  deleteAdminAudits,
  deleteAdminAuditGroup,
  getAdminAuditGroups,
  resetAdminKpis,
  getAdminMessageReplies,
  loginAdmin,
  logoutAdmin,
  replyToAdminMessage,
  setAdminMessageRead,
  updateAdminCredentials,
  updateAdminLead,
  updateAdminWorkspaceSettings,
  type AdminAuditItem,
  type AdminDashboardData,
  type AdminFunnelData,
  type AdminMessageItem,
  type AdminReplyItem,
  type AdminSalesStatus,
  type AdminSettingsData,
} from "@/lib/admin";
import { AUDIT_RETENTION_DAYS } from "@/lib/admin-audit-maintenance";
import { clearAdminStats, deleteAdminLead, deleteAdminMessage } from "@/lib/admin-stats";
import { NOINDEX_META } from "@/lib/seo";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Administration · Uxilyse" }, ...NOINDEX_META] }),
  component: AdminPage,
});

type AdminStatus = { configured: boolean; authenticated: boolean };
type AdminItem = AdminAuditItem | AdminMessageItem;
type AdminSection = "audits" | "messages" | "accounts" | "stats" | "settings";
type AuditGroup = "failed" | "succeeded" | "older7" | "filtered";
type ConfirmRequest = {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
};

const AUDIT_GROUP_LABELS: Record<AuditGroup, string> = {
  failed: "Audits échoués",
  succeeded: "Audits réussis",
  older7: "Plus de 7 jours",
  filtered: "Tous les résultats du filtre",
};

const SECTION_TITLES: Record<AdminSection, string> = {
  audits: "Audits",
  messages: "Messages",
  accounts: "Comptes",
  stats: "Statistiques",
  settings: "Réglages",
};

/** Sections qui ne sont pas une liste paginée (pas de filtres ni d'actualisation). */
function isPanelSection(section: AdminSection) {
  return section === "settings" || section === "stats" || section === "accounts";
}
type AuditStatusFilter = "all" | AdminAuditItem["status"];
type MessageSourceFilter = "all" | AdminMessageItem["source"];
type DashboardFilters = {
  search: string;
  auditStatus: AuditStatusFilter;
  messageSource: MessageSourceFilter;
  salesStatus: "all" | AdminSalesStatus;
};

const EMPTY_FILTERS: DashboardFilters = {
  search: "",
  auditStatus: "all",
  messageSource: "all",
  salesStatus: "all",
};

const AUDIT_STATUS_OPTIONS = [
  { value: "all", label: "Tous statuts" },
  { value: "pending", label: "En cours" },
  { value: "succeeded", label: "Terminés" },
  { value: "failed", label: "En échec" },
] as const;

const MESSAGE_SOURCE_OPTIONS = [
  { value: "all", label: "Tous types" },
  { value: "contact", label: "Contacts" },
  { value: "designer", label: "Designers" },
] as const;

const SALES_STATUS_OPTIONS: { value: "all" | AdminSalesStatus; label: string }[] = [
  { value: "all", label: "Toutes étapes" },
  { value: "new", label: "À traiter" },
  { value: "contacted", label: "Contacté" },
  { value: "qualified", label: "Qualifié" },
  { value: "won", label: "Gagné" },
  { value: "lost", label: "Perdu" },
];

const SALES_STATUS_LABELS: Record<AdminSalesStatus, string> = {
  new: "À traiter",
  contacted: "Contacté",
  qualified: "Qualifié",
  won: "Gagné",
  lost: "Perdu",
};

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
});
function formatDate(value: string) {
  return dateFormatter.format(new Date(value));
}

function isAuditStatusFilter(value: string): value is AuditStatusFilter {
  return AUDIT_STATUS_OPTIONS.some((option) => option.value === value);
}

function isMessageSourceFilter(value: string): value is MessageSourceFilter {
  return MESSAGE_SOURCE_OPTIONS.some((option) => option.value === value);
}

function isSalesStatusFilter(value: string): value is "all" | AdminSalesStatus {
  return SALES_STATUS_OPTIONS.some((option) => option.value === value);
}

function AdminPage() {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [adminSettings, setAdminSettings] = useState<AdminSettingsData | null>(null);
  const [funnel, setFunnel] = useState<AdminFunnelData | null>(null);
  const [funnelDays, setFunnelDays] = useState<7 | 30 | 90>(30);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [section, setSection] = useState<AdminSection>("messages");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState("admin");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [search, setSearch] = useState("");
  const [auditStatus, setAuditStatus] = useState<AuditStatusFilter>("all");
  const [messageSource, setMessageSource] = useState<MessageSourceFilter>("all");
  const [salesStatus, setSalesStatus] = useState<"all" | AdminSalesStatus>("all");
  const [filters, setFilters] = useState<DashboardFilters>(EMPTY_FILTERS);
  const [offset, setOffset] = useState(0);
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [selected, setSelected] = useState<AdminItem | null>(null);
  const [selectedAuditIds, setSelectedAuditIds] = useState<string[]>([]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [groupSelection, setGroupSelection] = useState<{
    group: AuditGroup;
    label: string;
    count: number;
  } | null>(null);
  const [groupCounts, setGroupCounts] = useState<Record<AuditGroup, number> | null>(null);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Sur mobile le détail s'ouvre en plein écran : on bloque le défilement de la page
  // derrière et Échap ferme le panneau.
  useEffect(() => {
    if (!selected) return;
    const isMobile = window.matchMedia("(max-width: 1023px)").matches;
    const previousOverflow = document.body.style.overflow;
    if (isMobile) document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && window.matchMedia("(max-width: 1023px)").matches) {
        setSelected(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selected]);

  async function loadDashboard(
    nextSection: "audits" | "messages" = isPanelSection(section)
      ? "audits"
      : (section as "audits" | "messages"),
    nextOffset = offset,
    nextFilters = filters,
  ) {
    setLoading(true);
    setError("");
    setNotice("");
    setSelectedAuditIds([]);
    try {
      const data = await getAdminDashboard({
        data: { section: nextSection, offset: nextOffset, ...nextFilters },
      });
      setDashboard(data);
      setSection(nextSection);
      setOffset(nextOffset);
      setFilters(nextFilters);
      setSelected(null);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Impossible de charger les données.",
      );
    } finally {
      setLoading(false);
    }
  }

  function applyFilters(
    nextSearch = search,
    nextAuditStatus = auditStatus,
    nextMessageSource = messageSource,
    nextSalesStatus = salesStatus,
  ) {
    const nextFilters: DashboardFilters = {
      search: nextSearch.trim(),
      auditStatus: nextAuditStatus,
      messageSource: nextMessageSource,
      salesStatus: nextSalesStatus,
    };
    setFilters(nextFilters);
    void loadDashboard(
      isPanelSection(section) ? "audits" : (section as "audits" | "messages"),
      0,
      nextFilters,
    );
  }

  function exitSelection() {
    setSelectionMode(false);
    setSelectedAuditIds([]);
    setGroupSelection(null);
    setGroupMenuOpen(false);
  }

  async function toggleGroupMenu() {
    if (groupMenuOpen) {
      setGroupMenuOpen(false);
      return;
    }
    setGroupMenuOpen(true);
    try {
      setGroupCounts(
        await getAdminAuditGroups({
          data: { search: filters.search, auditStatus: filters.auditStatus },
        }),
      );
    } catch (groupError) {
      setGroupMenuOpen(false);
      setError(
        groupError instanceof Error ? groupError.message : "Impossible de charger les groupes.",
      );
    }
  }

  function pickGroup(group: AuditGroup) {
    const count = groupCounts?.[group] ?? 0;
    if (count === 0) return;
    setSelectedAuditIds([]);
    setGroupSelection({ group, label: AUDIT_GROUP_LABELS[group], count });
    setGroupMenuOpen(false);
  }

  async function refreshAfterDelete(message: string) {
    exitSelection();
    setSelected(null);
    setOffset(0);
    setNotice(message);
    try {
      setDashboard(await getAdminDashboard({ data: { section: "audits", offset: 0, ...filters } }));
    } catch (refreshError) {
      setError(
        `Suppression effectuée, mais impossible d’actualiser la liste : ${
          refreshError instanceof Error ? refreshError.message : "erreur inconnue"
        }`,
      );
    }
  }

  async function deleteGroup() {
    if (!groupSelection) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const { deletedCount } = await deleteAdminAuditGroup({
        data: {
          group: groupSelection.group,
          search: filters.search,
          auditStatus: filters.auditStatus,
        },
      });
      await refreshAfterDelete(
        deletedCount
          ? `${deletedCount} audit${deletedCount === 1 ? "" : "s"} supprimé${deletedCount === 1 ? "" : "s"}.`
          : "Ce groupe était déjà vide.",
      );
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Impossible de supprimer ce groupe.",
      );
    } finally {
      setLoading(false);
    }
  }

  function requestDelete() {
    if (groupSelection) {
      const { count, label } = groupSelection;
      setConfirmRequest({
        title: `Supprimer ${count} audit${count === 1 ? "" : "s"} ?`,
        description: `Groupe « ${label} ». Les audits seront effacés définitivement, sans possibilité de les récupérer.`,
        confirmLabel: `Supprimer ${count}`,
        onConfirm: () => void deleteGroup(),
      });
      return;
    }
    const count = selectedAuditIds.length;
    if (count === 0) return;
    setConfirmRequest({
      title: `Supprimer ${count} audit${count === 1 ? "" : "s"} ?`,
      description: "Seuls les audits cochés seront supprimés. Cette action est irréversible.",
      confirmLabel: `Supprimer ${count}`,
      onConfirm: () => void deleteSelectedAudits(),
    });
  }

  async function updateKpiBaseline(reset: boolean) {
    setLoading(true);
    setError("");
    try {
      await resetAdminKpis({ data: { reset } });
      setDashboard(
        await getAdminDashboard({
          data: {
            section: dashboard?.section ?? "audits",
            offset: dashboard?.offset ?? 0,
            ...filters,
          },
        }),
      );
      setNotice(
        reset
          ? "Compteurs remis à zéro. Vos audits sont conservés."
          : "Compteurs rétablis sur toute la période.",
      );
    } catch (resetError) {
      setError(
        resetError instanceof Error ? resetError.message : "Impossible de modifier les compteurs.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadFunnel(days: 7 | 30 | 90 = funnelDays) {
    setLoading(true);
    try {
      setFunnel(await getAdminFunnel({ data: { days } }));
      setFunnelDays(days);
    } catch (funnelError) {
      setError(
        funnelError instanceof Error
          ? funnelError.message
          : "Impossible de charger les statistiques.",
      );
    } finally {
      setLoading(false);
    }
  }

  function requestClearStats(scope: "funnel" | "leads" | "all") {
    const copy = {
      funnel: {
        title: "Effacer les mesures de l’entonnoir ?",
        description:
          "Les visiteurs, étapes et clics mesurés jusqu’ici sont supprimés définitivement. Les audits, comptes et messages ne sont pas touchés.",
        confirmLabel: "Effacer les mesures",
      },
      leads: {
        title: "Supprimer tous les contacts de rapport ?",
        description:
          "Les adresses e-mail des personnes qui ont reçu leur rapport sont supprimées définitivement.",
        confirmLabel: "Supprimer les contacts",
      },
      all: {
        title: "Tout effacer dans les statistiques ?",
        description:
          "Mesures de l’entonnoir, contacts de rapport, avis et compteurs d’audits repartent de zéro. Les audits eux-mêmes, les comptes et les messages sont conservés. Action irréversible.",
        confirmLabel: "Tout effacer",
      },
    }[scope];
    setConfirmRequest({
      ...copy,
      onConfirm: () => {
        void (async () => {
          setLoading(true);
          setError("");
          setNotice("");
          try {
            const result = await clearAdminStats({ data: { scope } });
            setFunnel(await getAdminFunnel({ data: { days: funnelDays } }));
            if (result.kpiResetAt) {
              setDashboard((current) =>
                current ? { ...current, kpiResetAt: result.kpiResetAt } : current,
              );
            }
            setNotice(
              scope === "leads"
                ? `${result.leads} contact${result.leads === 1 ? "" : "s"} supprimé${result.leads === 1 ? "" : "s"}.`
                : `Statistiques effacées (${result.events} mesure${result.events === 1 ? "" : "s"}${scope === "all" ? `, ${result.leads} contact${result.leads === 1 ? "" : "s"}` : ""}).`,
            );
          } catch (clearError) {
            setError(
              clearError instanceof Error
                ? clearError.message
                : "Impossible d’effacer les statistiques.",
            );
          } finally {
            setLoading(false);
          }
        })();
      },
    });
  }

  function requestDeleteLead(id: string, email: string) {
    setConfirmRequest({
      title: "Supprimer ce contact ?",
      description: `${email} sera supprimé définitivement de la liste.`,
      confirmLabel: "Supprimer",
      onConfirm: () => {
        void (async () => {
          setError("");
          try {
            await deleteAdminLead({ data: { id } });
            setFunnel(await getAdminFunnel({ data: { days: funnelDays } }));
            setNotice("Contact supprimé.");
          } catch (leadError) {
            setError(
              leadError instanceof Error
                ? leadError.message
                : "Impossible de supprimer ce contact.",
            );
          }
        })();
      },
    });
  }

  function requestDeleteMessage(item: AdminMessageItem) {
    setConfirmRequest({
      title: "Supprimer ce message ?",
      description: `Le message de ${item.name || item.email || "cette personne"} et ses réponses enregistrées seront supprimés définitivement.`,
      confirmLabel: "Supprimer",
      onConfirm: () => {
        void (async () => {
          setError("");
          try {
            const result = await deleteAdminMessage({ data: { id: item.id, source: item.source } });
            setSelected(null);
            setDashboard((current) => {
              if (!current || current.section !== "messages") return current;
              return {
                ...current,
                items: (current.items as AdminMessageItem[]).filter(
                  (candidate) => candidate.id !== item.id,
                ),
                totalItems: Math.max(0, current.totalItems - result.deleted),
                counts: {
                  ...current.counts,
                  messages: Math.max(0, current.counts.messages - result.deleted),
                  unreadMessages: result.unreadMessages,
                },
              };
            });
            setNotice("Message supprimé.");
          } catch (messageError) {
            setError(
              messageError instanceof Error
                ? messageError.message
                : "Impossible de supprimer ce message.",
            );
          }
        })();
      },
    });
  }

  function openSection(nextSection: AdminSection) {
    setError("");
    setNotice("");
    exitSelection();
    if (nextSection === "settings") {
      setNewUsername(username);
      setSection(nextSection);
      return;
    }
    if (nextSection === "accounts") {
      setSection(nextSection);
      return;
    }
    if (nextSection === "stats") {
      setSection(nextSection);
      void loadFunnel();
      return;
    }
    void loadDashboard(nextSection, 0, filters);
  }

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const result = await getAdminStatus();
        if (!active) return;
        setStatus(result);
        if (result.authenticated) {
          const [settings, data] = await Promise.all([
            getAdminSettings(),
            getAdminDashboard({ data: { section: "messages", offset: 0, ...EMPTY_FILTERS } }),
          ]);
          if (!active) return;
          setAdminSettings(settings);
          setUsername(settings.username);
          setNewUsername(settings.username);
          setDashboard(data);
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Impossible de charger l’administration.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void initialize();
    return () => {
      active = false;
    };
  }, []);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await loginAdmin({ data: { username, password } });
      setPassword("");
      setUsername(result.username);
      setNewUsername(result.username);
      setStatus({ configured: true, authenticated: true });
      setAdminSettings(await getAdminSettings());
      await loadDashboard("messages", 0, EMPTY_FILTERS);
      setSection("messages");
      setCurrentPassword("");
      setSearch("");
      setAuditStatus("all");
      setMessageSource("all");
      setSalesStatus("all");
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Connexion impossible.");
    } finally {
      setLoading(false);
    }
  }

  async function saveCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (newPassword !== confirmPassword) {
      setError("La confirmation du nouveau mot de passe ne correspond pas.");
      return;
    }

    setLoading(true);
    try {
      const result = await updateAdminCredentials({
        data: { currentPassword, username: newUsername, newPassword },
      });
      setUsername(result.username);
      setNewUsername(result.username);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setError("");
      setNotice("Les identifiants administrateur ont été mis à jour.");
      setSection("settings");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Impossible d’enregistrer les changements.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function updateContactAvailability(enabled: boolean) {
    if (
      !enabled &&
      !window.confirm(
        "Mettre le formulaire de contact en pause ? Les visiteurs ne pourront plus envoyer de demande.",
      )
    ) {
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await updateAdminWorkspaceSettings({
        data: { contactFormEnabled: enabled },
      });
      setAdminSettings((current) =>
        current ? { ...current, contactFormEnabled: result.contactFormEnabled } : current,
      );
      setNotice(
        result.contactFormEnabled
          ? "Le formulaire de contact est de nouveau disponible."
          : "Le formulaire de contact est en pause.",
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Impossible de modifier la disponibilité du formulaire.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function changeMessageRead(item: AdminMessageItem, read: boolean) {
    try {
      const result = await setAdminMessageRead({
        data: { id: item.id, source: item.source, read },
      });
      setDashboard((current) => {
        if (!current) return current;
        const items =
          current.section === "messages"
            ? current.items
                .filter((candidate): candidate is AdminMessageItem => "source" in candidate)
                .map((candidate) =>
                  candidate.id === item.id ? { ...candidate, read: result.read } : candidate,
                )
            : current.items;
        return {
          ...current,
          items,
          counts: { ...current.counts, unreadMessages: result.unreadMessages },
        };
      });
      setSelected((current) =>
        current && "source" in current && current.id === item.id
          ? { ...current, read: result.read }
          : current,
      );
    } catch (readError) {
      setError(
        readError instanceof Error ? readError.message : "Impossible de mettre à jour le message.",
      );
    }
  }

  function selectItem(item: AdminItem) {
    setSelected(item);
    // Ouvrir un message le marque comme lu : le compteur « non lus » diminue.
    if ("source" in item && !item.read) void changeMessageRead(item, true);
  }

  async function saveLead(
    item: AdminMessageItem,
    salesStatus: AdminSalesStatus,
    salesNote: string,
  ) {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await updateAdminLead({
        data: { id: item.id, source: item.source, salesStatus, salesNote },
      });
      const updatedItem = { ...item, ...result };
      setSelected(updatedItem);
      setDashboard((current) => {
        if (!current || current.section !== "messages") return current;
        const messages = current.items.filter(
          (candidate): candidate is AdminMessageItem => "source" in candidate,
        );
        return {
          ...current,
          items: messages.map((candidate) => (candidate.id === item.id ? updatedItem : candidate)),
        };
      });
      setNotice("Suivi commercial enregistré.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Enregistrement impossible.");
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await logoutAdmin();
      setDashboard(null);
      setSelected(null);
      setSelectedAuditIds([]);
      setUsername("");
      setPassword("");
      setStatus((current) => (current ? { ...current, authenticated: false } : current));
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "Déconnexion impossible.");
    } finally {
      setLoading(false);
    }
  }

  async function deleteSelectedAudits() {
    const ids = [...selectedAuditIds];
    if (ids.length === 0) return;

    setLoading(true);
    setError("");
    setNotice("");
    try {
      const { deletedIds } = await deleteAdminAudits({ data: { ids } });
      exitSelection();
      setSelected(null);
      setOffset(0);
      setNotice(
        deletedIds.length
          ? `${deletedIds.length} audit${deletedIds.length === 1 ? "" : "s"} supprimé${deletedIds.length === 1 ? "" : "s"}.`
          : "Aucun audit sélectionné n’existe encore.",
      );
      try {
        const data = await getAdminDashboard({
          data: { section: "audits", offset: 0, ...filters },
        });
        setDashboard(data);
      } catch (refreshError) {
        setError(
          `Suppression effectuée, mais impossible d’actualiser la liste : ${
            refreshError instanceof Error ? refreshError.message : "erreur inconnue"
          }`,
        );
      }
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Impossible de supprimer les audits sélectionnés.",
      );
    } finally {
      setLoading(false);
    }
  }

  const visibleItems = dashboard?.section === section ? dashboard.items : [];
  const totalItems = dashboard?.section === section ? dashboard.totalItems : 0;
  const pageSize = dashboard?.pageSize ?? 50;
  const visibleAuditIds =
    section === "audits"
      ? visibleItems
          .filter((item): item is AdminAuditItem => !("source" in item))
          .map((item) => item.id)
      : [];
  const allVisibleAuditsSelected =
    visibleAuditIds.length > 0 && visibleAuditIds.every((id) => selectedAuditIds.includes(id));
  const hasActiveFilters =
    filters.search !== "" ||
    (section === "audits" && filters.auditStatus !== "all") ||
    (section === "messages" && (filters.messageSource !== "all" || filters.salesStatus !== "all"));
  const completedAuditCount =
    (dashboard?.counts.successfulAudits ?? 0) + (dashboard?.counts.failedAudits ?? 0);
  const successRate =
    completedAuditCount > 0
      ? `${Math.round(((dashboard?.counts.successfulAudits ?? 0) / completedAuditCount) * 100)} %`
      : undefined;

  return (
    <main className="min-h-dvh bg-bg px-4 pb-32 text-ink sm:px-8 sm:pb-16">
      <header className="sticky top-0 z-30 -mx-4 flex items-center justify-between border-b border-line bg-bg/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl sm:static sm:mx-auto sm:max-w-7xl sm:bg-transparent sm:px-0 sm:py-4 sm:backdrop-blur-none">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-ink"
        >
          <ArrowLeft className="size-4" />
          Retour au site
        </Link>
        <div className="flex items-center gap-1 sm:gap-3">
          {status?.authenticated && !isPanelSection(section) ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="sm:hidden"
              aria-label="Actualiser"
              onClick={() => void loadDashboard(section, offset, filters)}
              disabled={loading}
            >
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          ) : null}
          <ThemeToggle />
          {status?.authenticated ? (
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden items-center gap-2 sm:flex">
                <span className="grid size-9 place-items-center rounded-full bg-wash text-sm font-semibold text-accent">
                  {username.slice(0, 1).toUpperCase()}
                </span>
                <div className="max-w-40">
                  <p className="text-caption text-subtle">Connecté en tant que</p>
                  <p className="truncate text-sm font-medium">{username}</p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void signOut()}
                disabled={loading}
                aria-label="Se déconnecter"
              >
                <LogOut className="size-4" />
                <span className="hidden sm:inline">Déconnexion</span>
              </Button>
            </div>
          ) : null}
        </div>
      </header>

      <section className="mx-auto max-w-7xl pt-5 sm:pt-12">
        {status?.authenticated ? (
          <div className="mb-5 flex flex-col gap-5 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-2 hidden items-center gap-2 text-caption font-medium uppercase tracking-[0.16em] text-muted sm:inline-flex">
                <ShieldCheck className="size-4 text-accent" />
                ESPACE UXILYSE · ADMINISTRATION
              </p>
              <h1 className="text-display font-semibold tracking-tight">
                <span className="sm:hidden">{SECTION_TITLES[section]}</span>
                <span className="hidden sm:inline">Console Uxilyse</span>
              </h1>
              <p className="mt-2 hidden max-w-2xl text-sm leading-relaxed text-muted sm:block">
                Suivez vos prospects, organisez les prochaines actions et gérez votre espace.
              </p>
            </div>
          </div>
        ) : null}

        {status === null ? (
          <div
            className="flex items-center gap-3 rounded-2xl bg-surface p-6 text-sm text-muted shadow-border"
            role="status"
            aria-live="polite"
          >
            <RefreshCw className="size-4 animate-spin text-accent" />
            {error || "Vérification de l’accès administrateur…"}
          </div>
        ) : !status.configured ? (
          <div className="max-w-2xl rounded-3xl border border-line/70 bg-surface p-6 shadow-border sm:p-8">
            <div className="mb-4 grid size-11 place-items-center rounded-2xl bg-wash text-accent">
              <ShieldCheck className="size-5" />
            </div>
            <h2 className="text-title font-semibold">Accès non configuré</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Configurez <code>ADMIN_PASSWORD</code> et <code>ADMIN_SESSION_SECRET</code> dans les
              variables du serveur, puis redéployez l’application.
            </p>
            <p className="mt-4 rounded-xl bg-wash p-4 text-sm leading-relaxed text-muted">
              Gardez ces valeurs confidentielles et configurez-les uniquement côté serveur, dans les
              variables d’environnement de Vercel.
            </p>
            {error ? (
              <p role="alert" className="mt-4 text-sm text-critical">
                {error}
              </p>
            ) : null}
          </div>
        ) : !status.authenticated ? (
          <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-md items-center justify-center py-8">
            <form
              onSubmit={submitLogin}
              className="w-full rounded-3xl border border-line/70 bg-surface p-6 shadow-border sm:p-8"
            >
              <div className="mb-7">
                <span className="mb-5 grid size-11 place-items-center rounded-2xl bg-wash text-accent">
                  <ShieldCheck className="size-5" />
                </span>
                <p className="text-caption font-medium uppercase tracking-[0.14em] text-muted">
                  Espace sécurisé
                </p>
                <h1 className="mt-2 text-title font-semibold tracking-tight">
                  Connexion administrateur
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Identifiez-vous pour accéder à votre espace.
                </p>
              </div>
              <label htmlFor="admin-username" className="block text-sm font-medium">
                Identifiant
              </label>
              <Input
                id="admin-username"
                autoComplete="username"
                maxLength={80}
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="mt-2"
              />
              <label htmlFor="admin-password" className="mt-5 block text-sm font-medium">
                Mot de passe
              </label>
              <Input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                maxLength={256}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2"
              />
              {error ? (
                <p
                  role="alert"
                  className="mt-3 rounded-xl bg-critical/10 px-3 py-2 text-sm text-critical"
                >
                  {error}
                </p>
              ) : null}
              <Button type="submit" disabled={loading} className="mt-6 w-full">
                {loading ? <RefreshCw className="size-4 animate-spin" /> : null}
                {loading ? "Connexion…" : "Se connecter"}
              </Button>
            </form>
          </div>
        ) : (
          <>
            {section === "audits" || section === "messages" ? (
              <>
                <div className="mb-3 flex items-center justify-between gap-3 text-caption text-muted">
                  <span className="min-w-0 truncate">
                    {dashboard?.kpiResetAt
                      ? `Compteurs remis à zéro le ${formatDate(dashboard.kpiResetAt)}`
                      : `Compteurs sur ${AUDIT_RETENTION_DAYS} jours`}
                  </span>
                  <button
                    type="button"
                    disabled={loading || !dashboard}
                    onClick={() => void updateKpiBaseline(!dashboard?.kpiResetAt)}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-pill px-3 font-medium text-muted transition-colors active:scale-95 disabled:opacity-40 [@media(hover:hover)]:hover:bg-wash [@media(hover:hover)]:hover:text-ink"
                  >
                    {dashboard?.kpiResetAt ? (
                      <Undo2 className="size-3.5" aria-hidden="true" />
                    ) : (
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                    )}
                    {dashboard?.kpiResetAt ? "Rétablir" : "Remettre à zéro"}
                  </button>
                </div>
                <div className="-mx-4 mb-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:mb-7 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-6 [&::-webkit-scrollbar]:hidden">
                  <StatCard
                    label={
                      dashboard?.kpiResetAt
                        ? "Audits · depuis la remise à zéro"
                        : `Audits · ${AUDIT_RETENTION_DAYS} j`
                    }
                    value={dashboard?.counts.audits}
                    icon={Activity}
                  />
                  <StatCard
                    label="Réussis"
                    value={dashboard?.counts.successfulAudits}
                    icon={CheckCircle2}
                    tone="positive"
                  />
                  <StatCard
                    label="En cours"
                    value={dashboard?.counts.pendingAudits}
                    icon={Clock3}
                    tone="warning"
                  />
                  <StatCard
                    label="En échec"
                    value={dashboard?.counts.failedAudits}
                    icon={CircleAlert}
                    tone="critical"
                  />
                  <StatCard
                    label="Messages non lus"
                    value={dashboard?.counts.unreadMessages}
                    icon={Mail}
                    tone={dashboard && dashboard.counts.unreadMessages > 0 ? "warning" : "neutral"}
                  />
                  <StatCard
                    label="Taux de réussite"
                    value={successRate}
                    icon={Activity}
                    tone="positive"
                  />
                </div>
              </>
            ) : null}

            <div className="mb-5 hidden items-center justify-between gap-2 sm:flex sm:gap-3">
              <div
                className="-mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden [&>button]:shrink-0"
                role="tablist"
                aria-label="Sections d’administration"
              >
                <Button
                  type="button"
                  role="tab"
                  id="admin-tab-audits"
                  aria-controls="admin-panel"
                  aria-selected={section === "audits"}
                  variant={section === "audits" ? "default" : "outline"}
                  onClick={() => openSection("audits")}
                  disabled={loading}
                >
                  <FileSearch className="size-4" />
                  Audits
                </Button>
                <Button
                  type="button"
                  role="tab"
                  id="admin-tab-messages"
                  aria-controls="admin-panel"
                  aria-selected={section === "messages"}
                  variant={section === "messages" ? "default" : "outline"}
                  onClick={() => openSection("messages")}
                  disabled={loading}
                >
                  <Inbox className="size-4" />
                  Messages
                  {dashboard && dashboard.counts.unreadMessages > 0 ? (
                    <span
                      className={`grid min-w-5 place-items-center rounded-full px-1.5 text-[0.6875rem] font-semibold leading-5 ${
                        section === "messages" ? "bg-bg/20 text-bg" : "bg-accent text-bg"
                      }`}
                      aria-label={`${dashboard.counts.unreadMessages} non lu${dashboard.counts.unreadMessages > 1 ? "s" : ""}`}
                    >
                      {dashboard.counts.unreadMessages}
                    </span>
                  ) : null}
                </Button>
                <Button
                  type="button"
                  role="tab"
                  id="admin-tab-accounts"
                  aria-controls="admin-panel"
                  aria-selected={section === "accounts"}
                  variant={section === "accounts" ? "default" : "outline"}
                  onClick={() => openSection("accounts")}
                  disabled={loading}
                >
                  <Users className="size-4" />
                  Comptes
                </Button>
                <Button
                  type="button"
                  role="tab"
                  id="admin-tab-stats"
                  aria-controls="admin-panel"
                  aria-selected={section === "stats"}
                  variant={section === "stats" ? "default" : "outline"}
                  onClick={() => openSection("stats")}
                  disabled={loading}
                >
                  <BarChart3 className="size-4" />
                  Statistiques
                </Button>
                <Button
                  type="button"
                  role="tab"
                  id="admin-tab-settings"
                  aria-controls="admin-panel"
                  aria-selected={section === "settings"}
                  variant={section === "settings" ? "default" : "outline"}
                  onClick={() => openSection("settings")}
                  disabled={loading}
                >
                  <ShieldCheck className="size-4" />
                  Réglages
                </Button>
              </div>
              {!isPanelSection(section) ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void loadDashboard(section, offset, filters)}
                  disabled={loading}
                  aria-label="Actualiser"
                  className="shrink-0 max-sm:size-11 max-sm:rounded-full max-sm:px-0"
                >
                  <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
                  <span className="hidden sm:inline">Actualiser</span>
                </Button>
              ) : null}
            </div>

            {notice ? (
              <p
                role="status"
                aria-live="polite"
                className="mb-4 rounded-xl border border-praise/20 bg-praise/10 p-4 text-sm text-praise"
              >
                {notice}
              </p>
            ) : null}

            {error ? (
              <p role="alert" className="mb-4 rounded-xl bg-surface p-4 text-sm text-critical">
                {error}
              </p>
            ) : null}

            {section === "settings" ? (
              <div
                role="tabpanel"
                id="admin-panel"
                aria-labelledby="admin-tab-settings"
                className="space-y-5"
              >
                <div className="mb-1">
                  <h2 className="text-title font-semibold">Réglages de l’espace</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    Gérez les accès, la disponibilité des demandes et le fonctionnement d’Uxilyse.
                  </p>
                </div>

                {adminSettings ? (
                  <div className="grid max-w-3xl items-start gap-5">
                    <details className="group rounded-3xl border border-line/70 bg-surface shadow-border">
                      <summary className="flex cursor-pointer list-none items-start gap-3 rounded-3xl p-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:p-8 [&::-webkit-details-marker]:hidden">
                        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-wash text-accent">
                          <ShieldCheck className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-title font-semibold">Compte et sécurité</h3>
                          <p className="mt-1 text-sm leading-relaxed text-muted">
                            Le changement des identifiants révoque les autres sessions ouvertes.
                          </p>
                        </div>
                        <ChevronDown
                          className="mt-1 size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
                          aria-hidden="true"
                        />
                      </summary>
                      <form onSubmit={saveCredentials} className="border-t border-line p-6 sm:p-8">
                        <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                          <label
                            htmlFor="current-admin-password"
                            className="block text-sm font-medium"
                          >
                            Mot de passe actuel
                            <Input
                              id="current-admin-password"
                              type="password"
                              autoComplete="current-password"
                              maxLength={256}
                              required
                              value={currentPassword}
                              onChange={(event) => setCurrentPassword(event.target.value)}
                              className="mt-2"
                            />
                          </label>
                          <label htmlFor="new-admin-username" className="block text-sm font-medium">
                            Nom d’utilisateur
                            <Input
                              id="new-admin-username"
                              autoComplete="username"
                              minLength={3}
                              maxLength={80}
                              required
                              value={newUsername}
                              onChange={(event) => setNewUsername(event.target.value)}
                              className="mt-2"
                            />
                          </label>
                          <label htmlFor="new-admin-password" className="block text-sm font-medium">
                            Nouveau mot de passe
                            <Input
                              id="new-admin-password"
                              type="password"
                              autoComplete="new-password"
                              maxLength={256}
                              required
                              value={newPassword}
                              onChange={(event) => setNewPassword(event.target.value)}
                              className="mt-2"
                            />
                          </label>
                          <label
                            htmlFor="confirm-admin-password"
                            className="block text-sm font-medium"
                          >
                            Confirmer le nouveau mot de passe
                            <Input
                              id="confirm-admin-password"
                              type="password"
                              autoComplete="new-password"
                              maxLength={256}
                              required
                              value={confirmPassword}
                              onChange={(event) => setConfirmPassword(event.target.value)}
                              className="mt-2"
                            />
                          </label>
                        </div>
                        <p className="mt-5 rounded-2xl bg-wash/70 p-4 text-sm leading-relaxed text-muted">
                          Le mot de passe est haché avec scrypt et n’est jamais consultable.
                        </p>
                        <div className="mt-6 flex flex-wrap items-center gap-3">
                          <Button type="submit" disabled={loading}>
                            {loading ? (
                              <RefreshCw className="size-4 animate-spin" />
                            ) : (
                              <ShieldCheck className="size-4" />
                            )}
                            {loading ? "Enregistrement…" : "Mettre à jour les accès"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={loading}
                            onClick={() => {
                              setError("");
                              setNotice("");
                              setNewUsername(username);
                              setCurrentPassword("");
                              setNewPassword("");
                              setConfirmPassword("");
                            }}
                          >
                            Annuler
                          </Button>
                        </div>
                      </form>
                    </details>

                    <div className="space-y-5">
                      <section className="rounded-3xl border border-line/70 bg-surface p-6 shadow-border">
                        <div className="flex items-start gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-wash text-accent">
                            <Inbox className="size-5" aria-hidden="true" />
                          </span>
                          <div>
                            <h3 className="font-semibold">Demandes de contact</h3>
                            <p className="mt-1 text-sm leading-relaxed text-muted">
                              Les demandes sont stockées dans l’espace admin. Aucun e-mail
                              automatique n’est envoyé.
                            </p>
                          </div>
                        </div>
                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                          <span
                            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-caption font-medium ${
                              adminSettings.contactFormEnabled
                                ? "bg-praise/10 text-praise"
                                : "bg-major/10 text-major"
                            }`}
                          >
                            <span className="size-1.5 rounded-full bg-current" />
                            {adminSettings.contactFormEnabled ? "Réception active" : "En pause"}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={loading}
                            onClick={() =>
                              void updateContactAvailability(!adminSettings.contactFormEnabled)
                            }
                          >
                            {adminSettings.contactFormEnabled
                              ? "Mettre en pause"
                              : "Réactiver le formulaire"}
                          </Button>
                        </div>
                      </section>

                      <details className="group rounded-3xl border border-line/70 bg-surface shadow-border">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
                          <div>
                            <h3 className="font-semibold">Fonctionnement</h3>
                            <p className="mt-1 text-sm text-muted">
                              Services, stockage et conservation des données
                            </p>
                          </div>
                          <ChevronDown
                            className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <div className="border-t border-line px-6 py-5">
                          <div className="divide-y divide-line">
                            <SettingStatus
                              icon={Mail}
                              label="Envoi d’e-mails"
                              value={
                                adminSettings.emailConfigured
                                  ? "Resend configuré"
                                  : "Non configuré · réponses enregistrées seulement"
                              }
                              positive={adminSettings.emailConfigured}
                            />
                            <SettingStatus
                              icon={Bot}
                              label="Moteur d’audit"
                              value={
                                adminSettings.openRouterConfigured
                                  ? "Clé OpenRouter détectée"
                                  : "Clé OpenRouter manquante"
                              }
                              positive={adminSettings.openRouterConfigured}
                            />
                            <SettingStatus
                              icon={Database}
                              label="Stockage"
                              value={
                                adminSettings.databaseSource === "neon"
                                  ? "PostgreSQL · Neon"
                                  : "PGlite · local"
                              }
                              positive={adminSettings.databaseSource === "neon"}
                            />
                            <SettingStatus
                              icon={Clock3}
                              label="Conservation des audits"
                              value={`${adminSettings.auditRetentionDays} jours · purge automatique`}
                            />
                            <SettingStatus
                              icon={ShieldCheck}
                              label="Session admin"
                              value={`${adminSettings.sessionDurationHours} h · cookie sécurisé`}
                              positive
                            />
                          </div>
                          {adminSettings.databaseSource === "pglite" ? (
                            <p className="mt-4 rounded-xl bg-major/10 p-3 text-caption leading-relaxed text-major">
                              Le stockage local n’est pas persistant en production serverless.
                              Configurez PostgreSQL dans Vercel pour conserver les données.
                            </p>
                          ) : null}
                        </div>
                      </details>

                      <details className="group rounded-3xl border border-major/20 bg-major/5">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
                          <h3 className="text-sm font-semibold">
                            Protection contre les tentatives
                          </h3>
                          <ChevronDown
                            className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <p className="border-t border-major/20 px-5 py-4 text-sm leading-relaxed text-muted">
                          En production, ajoutez une règle de limitation des connexions dans le
                          pare-feu Vercel. Cette protection est gérée par la plateforme.
                        </p>
                      </details>
                    </div>
                  </div>
                ) : (
                  <div role="status" className="rounded-2xl bg-surface p-6 text-sm text-muted">
                    Chargement des réglages de l’espace…
                  </div>
                )}
              </div>
            ) : section === "accounts" ? (
              <AccountsPanel requestConfirm={setConfirmRequest} />
            ) : section === "stats" ? (
              <StatsPanel
                data={funnel}
                loading={loading}
                days={funnelDays}
                onDaysChange={(days) => void loadFunnel(days)}
                onClear={requestClearStats}
                onDeleteLead={requestDeleteLead}
              />
            ) : (
              <section
                role="tabpanel"
                id="admin-panel"
                aria-labelledby={section === "audits" ? "admin-tab-audits" : "admin-tab-messages"}
                className="overflow-hidden rounded-3xl border border-line/70 bg-surface shadow-border"
              >
                <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:py-5">
                  <div>
                    <h2 className="text-title font-semibold">
                      {section === "audits" ? "Audits" : "Messages"}
                    </h2>
                    <p className="mt-1 hidden max-w-2xl text-sm leading-relaxed text-muted sm:block">
                      {section === "audits"
                        ? `Les audits sont conservés ${AUDIT_RETENTION_DAYS} jours. Sélectionnez un ou plusieurs résultats pour les supprimer.`
                        : "Lisez les messages reçus, notez vos échanges et faites avancer chaque opportunité."}
                    </p>
                  </div>
                  <span
                    className={`w-fit items-center gap-2 rounded-full bg-wash px-3 py-1.5 text-caption font-medium text-muted sm:inline-flex ${section === "audits" ? "hidden" : "inline-flex"}`}
                  >
                    <span className="size-1.5 rounded-full bg-accent" />
                    {totalItems} résultat{totalItems === 1 ? "" : "s"}
                  </span>
                </div>

                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    applyFilters();
                  }}
                  className="flex flex-col gap-3 border-b border-line bg-wash/20 p-4 sm:px-6"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative w-full min-w-0 sm:w-auto sm:flex-1">
                      <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                      <Input
                        aria-label={
                          section === "audits"
                            ? "Rechercher dans les audits"
                            : "Rechercher dans les messages"
                        }
                        placeholder={
                          section === "audits"
                            ? "Produit, URL ou erreur…"
                            : "Nom, e-mail ou message…"
                        }
                        maxLength={120}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        type="search"
                        enterKeyHint="search"
                        className="pl-11"
                      />
                    </div>
                    {section === "audits" ? (
                      <>
                        <select
                          aria-label="Filtrer les audits par statut"
                          value={auditStatus}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            if (!isAuditStatusFilter(value)) return;
                            setAuditStatus(value);
                            applyFilters(search, value, messageSource);
                          }}
                          className="h-12 min-w-0 flex-1 rounded-pill border border-line bg-surface px-3 text-base text-ink shadow-border outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-52 sm:flex-none sm:text-sm"
                        >
                          {AUDIT_STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="submit"
                          variant="outline"
                          disabled={loading}
                          className="hidden sm:inline-flex"
                        >
                          <SlidersHorizontal className="size-4" />
                          Filtrer
                        </Button>
                      </>
                    ) : (
                      <>
                        <select
                          aria-label="Filtrer les messages par type"
                          value={messageSource}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            if (!isMessageSourceFilter(value)) return;
                            setMessageSource(value);
                            applyFilters(search, auditStatus, value);
                          }}
                          className="h-12 min-w-0 flex-1 rounded-pill border border-line bg-surface px-3 text-base text-ink shadow-border outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-auto sm:flex-none sm:text-sm"
                        >
                          {MESSAGE_SOURCE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Filtrer les messages par étape commerciale"
                          value={salesStatus}
                          onChange={(event) => {
                            const value = event.currentTarget.value;
                            if (!isSalesStatusFilter(value)) return;
                            setSalesStatus(value);
                            applyFilters(search, auditStatus, messageSource, value);
                          }}
                          className="h-12 min-w-0 flex-1 rounded-pill border border-line bg-surface px-3 text-base text-ink shadow-border outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-auto sm:flex-none sm:text-sm"
                        >
                          {SALES_STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="submit"
                          variant="outline"
                          disabled={loading}
                          className="hidden sm:inline-flex"
                        >
                          <SlidersHorizontal className="size-4" />
                          Filtrer
                        </Button>
                      </>
                    )}
                  </div>

                  {hasActiveFilters || search.trim() !== "" ? (
                    <div>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={loading}
                        onClick={() => {
                          setSearch("");
                          setAuditStatus("all");
                          setMessageSource("all");
                          setSalesStatus("all");
                          applyFilters("", "all", "all", "all");
                        }}
                      >
                        Effacer
                      </Button>
                    </div>
                  ) : null}
                </form>

                <div
                  className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(18rem,0.95fr)]"
                  aria-busy={loading}
                >
                  <div className="min-w-0 border-b border-line lg:border-b-0 lg:border-r">
                    {section === "audits" ? (
                      <div className="flex min-h-14 items-center justify-between gap-3 border-b border-line bg-wash/20 px-4 py-2 sm:px-5">
                        {selectionMode ? (
                          <>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={
                                allVisibleAuditsSelected
                                  ? true
                                  : selectedAuditIds.length > 0
                                    ? "mixed"
                                    : false
                              }
                              disabled={loading || visibleAuditIds.length === 0}
                              onClick={() => {
                                setGroupSelection(null);
                                setSelectedAuditIds((current) =>
                                  allVisibleAuditsSelected
                                    ? current.filter((id) => !visibleAuditIds.includes(id))
                                    : [...new Set([...current, ...visibleAuditIds])],
                                );
                              }}
                              className="flex min-h-11 min-w-0 items-center gap-3 rounded-pill pr-3 text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                            >
                              <SelectMark
                                state={
                                  allVisibleAuditsSelected
                                    ? true
                                    : selectedAuditIds.length > 0
                                      ? "mixed"
                                      : false
                                }
                              />
                              <span className="truncate">
                                {groupSelection
                                  ? `${groupSelection.count} dans « ${groupSelection.label} »`
                                  : selectedAuditIds.length
                                    ? `${selectedAuditIds.length} sélectionné${selectedAuditIds.length === 1 ? "" : "s"}`
                                    : "Tout sélectionner"}
                              </span>
                            </button>
                            <div className="relative flex items-center gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                aria-haspopup="menu"
                                aria-expanded={groupMenuOpen}
                                disabled={loading}
                                onClick={() => void toggleGroupMenu()}
                              >
                                <Layers className="size-4" />
                                Groupes
                                <ChevronDown
                                  className={`size-3.5 transition-transform ${groupMenuOpen ? "rotate-180" : ""}`}
                                />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={exitSelection}
                              >
                                Terminé
                              </Button>
                              {groupMenuOpen ? (
                                <>
                                  <button
                                    type="button"
                                    aria-label="Fermer le menu"
                                    tabIndex={-1}
                                    className="fixed inset-0 z-10 cursor-default"
                                    onClick={() => setGroupMenuOpen(false)}
                                  />
                                  <div
                                    role="menu"
                                    className="pop-in absolute right-0 top-full z-20 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-[var(--shadow-soft)]"
                                  >
                                    <p className="px-3 pb-1 pt-2 text-caption text-subtle">
                                      Sélectionner un groupe
                                    </p>
                                    {(Object.keys(AUDIT_GROUP_LABELS) as AuditGroup[]).map(
                                      (group) => {
                                        const count = groupCounts?.[group];
                                        return (
                                          <button
                                            key={group}
                                            type="button"
                                            role="menuitem"
                                            disabled={!count}
                                            onClick={() => pickGroup(group)}
                                            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm text-ink transition-colors disabled:opacity-40 [@media(hover:hover)]:hover:bg-wash"
                                          >
                                            <span className="truncate">
                                              {AUDIT_GROUP_LABELS[group]}
                                            </span>
                                            <span className="shrink-0 tabular-nums text-muted">
                                              {count ?? "…"}
                                            </span>
                                          </button>
                                        );
                                      },
                                    )}
                                  </div>
                                </>
                              ) : null}
                            </div>
                          </>
                        ) : (
                          <>
                            <p className="text-sm text-muted">
                              {totalItems} audit{totalItems === 1 ? "" : "s"}
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={loading || visibleAuditIds.length === 0}
                              onClick={() => setSelectionMode(true)}
                            >
                              <ListChecks className="size-4" />
                              Sélectionner
                            </Button>
                          </>
                        )}
                      </div>
                    ) : null}

                    <AdminList
                      section={section}
                      items={visibleItems}
                      selectedId={selected?.id ?? null}
                      onSelect={selectItem}
                      selectedAuditIds={selectedAuditIds}
                      selectionMode={selectionMode}
                      onLongPress={(id) => {
                        setSelectionMode(true);
                        setGroupSelection(null);
                        setSelectedAuditIds([id]);
                      }}
                      onToggleAudit={(id, checked) => {
                        setGroupSelection(null);
                        setSelectedAuditIds((current) =>
                          checked
                            ? [...current, id]
                            : current.filter((selectedId) => selectedId !== id),
                        );
                      }}
                      loading={loading}
                      hasFilters={hasActiveFilters || search.trim() !== ""}
                    />
                  </div>
                  <div
                    className={
                      selected
                        ? "sheet-in fixed inset-0 z-50 min-w-0 overflow-y-auto overscroll-contain bg-surface pb-[env(safe-area-inset-bottom)] lg:static lg:z-auto lg:overflow-visible lg:pb-0"
                        : "hidden min-w-0 lg:block"
                    }
                  >
                    {selected ? (
                      <div className="sticky top-0 z-10 flex items-center border-b border-line bg-surface/95 px-2 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelected(null)}
                        >
                          <ChevronLeft className="size-4" />
                          Retour à la liste
                        </Button>
                      </div>
                    ) : null}
                    <div key={selected?.id ?? "none"} className="rise-in">
                      <AdminDetails
                        item={selected}
                        onSaveLead={saveLead}
                        onToggleRead={changeMessageRead}
                        onDelete={requestDeleteMessage}
                        onUnreadChange={(unreadMessages) =>
                          setDashboard((current) =>
                            current
                              ? { ...current, counts: { ...current.counts, unreadMessages } }
                              : current,
                          )
                        }
                        loading={loading}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <span className="text-caption text-muted" aria-live="polite">
                    {totalItems > 0
                      ? `${offset + 1}–${Math.min(offset + visibleItems.length, totalItems)} sur ${totalItems}`
                      : hasActiveFilters || search.trim() !== ""
                        ? "Aucun résultat pour ces filtres"
                        : "Aucun enregistrement"}
                  </span>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="text-caption text-subtle">
                      Page {Math.floor(offset / pageSize) + 1} sur{" "}
                      {Math.max(1, Math.ceil(totalItems / pageSize))}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Page précédente"
                        disabled={loading || offset === 0}
                        onClick={() =>
                          void loadDashboard(section, Math.max(0, offset - pageSize), filters)
                        }
                      >
                        <ChevronLeft className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Page suivante"
                        disabled={loading || offset + pageSize >= totalItems}
                        onClick={() => void loadDashboard(section, offset + pageSize, filters)}
                      >
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </section>

      {status?.authenticated && selectionMode && (selectedAuditIds.length > 0 || groupSelection) ? (
        <div
          role="region"
          aria-label="Actions sur la sélection"
          className="rise-in fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-pill bg-ink py-2 pl-5 pr-2 text-bg shadow-[var(--shadow-soft)] sm:bottom-6"
        >
          <span className="min-w-0 truncate text-sm font-medium tabular-nums">
            {groupSelection
              ? `${groupSelection.count} · ${groupSelection.label}`
              : `${selectedAuditIds.length} sélectionné${selectedAuditIds.length === 1 ? "" : "s"}`}
          </span>
          <Button
            type="button"
            size="sm"
            disabled={loading}
            onClick={requestDelete}
            className="bg-critical text-white"
          >
            <Trash2 className="size-4" />
            Supprimer
          </Button>
        </div>
      ) : null}

      <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />

      {status?.authenticated ? (
        <nav
          aria-label="Navigation de l’administration"
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 sm:hidden"
        >
          <ul className="mx-auto flex max-w-md items-stretch justify-between gap-1 rounded-[1.75rem] border border-line bg-surface/95 p-1.5 shadow-[0_8px_32px_-8px_rgba(0,0,0,0.35)] backdrop-blur-xl">
            {(
              [
                { id: "audits", label: "Audits", icon: FileSearch },
                { id: "messages", label: "Messages", icon: Inbox },
                { id: "accounts", label: "Comptes", icon: Users },
                { id: "stats", label: "Stats", icon: BarChart3 },
                { id: "settings", label: "Réglages", icon: ShieldCheck },
              ] as const
            ).map(({ id, label, icon: NavIcon }) => {
              const active = section === id;
              const badge =
                id === "messages" && dashboard && dashboard.counts.unreadMessages > 0
                  ? dashboard.counts.unreadMessages
                  : 0;
              return (
                <li key={id} className="min-w-0 flex-1">
                  <button
                    type="button"
                    aria-current={active ? "page" : undefined}
                    disabled={loading}
                    onClick={() => {
                      haptic();
                      openSection(id);
                    }}
                    className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-[1.25rem] text-[0.6875rem] leading-none transition-[background-color,color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-95 ${
                      active
                        ? "bg-accent/15 font-semibold text-accent"
                        : "font-medium text-ink/70 [@media(hover:hover)]:hover:text-ink"
                    }`}
                  >
                    <span className="relative grid place-items-center">
                      <NavIcon
                        className={`size-[22px] transition-transform duration-200 ${active ? "scale-105" : ""}`}
                        strokeWidth={active ? 2.25 : 1.75}
                        aria-hidden="true"
                      />
                      {badge ? (
                        <span
                          className="absolute -right-2.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[0.625rem] font-semibold leading-4 text-bg"
                          aria-label={`${badge} non lu${badge > 1 ? "s" : ""}`}
                        >
                          {badge}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1">{label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </main>
  );
}

function ConfirmDialog({
  request,
  onClose,
}: {
  request: ConfirmRequest | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!request) return;
    dialogRef.current?.querySelector("button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [request, onClose]);

  if (!request) return null;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-desc"
        onClick={(event) => event.stopPropagation()}
        className="pop-in w-full max-w-sm rounded-3xl bg-bg p-6 shadow-[var(--shadow-soft)]"
      >
        <span className="grid size-11 place-items-center rounded-full bg-critical/10 text-critical">
          <Trash2 className="size-5" aria-hidden="true" />
        </span>
        <h2 id="confirm-title" className="mt-4 text-title font-medium tracking-tight text-ink">
          {request.title}
        </h2>
        <p id="confirm-desc" className="mt-2 text-sm leading-relaxed text-muted">
          {request.description}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button
            type="button"
            className="bg-critical text-white"
            onClick={() => {
              onClose();
              request.onConfirm();
            }}
          >
            {request.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: number | string | undefined;
  icon: LucideIcon;
  tone?: "neutral" | "positive" | "warning" | "critical";
}) {
  const toneClass = {
    neutral: "bg-accent/10 text-accent",
    positive: "bg-praise/10 text-praise",
    warning: "bg-major/10 text-major",
    critical: "bg-critical/10 text-critical",
  }[tone];

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-line/70 bg-surface p-3.5 shadow-border max-sm:min-w-[9.75rem] max-sm:shrink-0 max-sm:snap-start sm:p-5">
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-xl sm:size-10 ${toneClass}`}
      >
        <Icon className="size-[18px] sm:size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
          {typeof value === "number"
            ? new Intl.NumberFormat("fr-FR").format(value)
            : (value ?? "—")}
        </p>
        <p className="line-clamp-2 text-caption leading-tight text-muted">{label}</p>
      </div>
    </div>
  );
}

function SettingStatus({
  icon: Icon,
  label,
  value,
  positive = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  positive?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-center gap-3">
        <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />
        <span className="truncate text-sm text-muted">{label}</span>
      </div>
      <span className={`shrink-0 text-right text-sm font-medium ${positive ? "text-praise" : ""}`}>
        {value}
      </span>
    </div>
  );
}

const AUDIT_STATUS_LABELS: Record<AdminAuditItem["status"], string> = {
  pending: "En cours",
  succeeded: "Terminé",
  failed: "En échec",
};

const AUDIT_STATUS_CLASSES: Record<AdminAuditItem["status"], string> = {
  pending: "bg-major/10 text-major",
  succeeded: "bg-praise/10 text-praise",
  failed: "bg-critical/10 text-critical",
};

function SelectMark({ state }: { state: boolean | "mixed" }) {
  return (
    <span
      aria-hidden="true"
      className={`grid size-6 shrink-0 place-items-center rounded-full border-2 transition-[background-color,border-color] duration-150 ${
        state ? "border-accent bg-accent text-bg" : "border-line bg-surface"
      }`}
    >
      {state === "mixed" ? (
        <span className="h-0.5 w-2.5 rounded-full bg-current" />
      ) : state ? (
        <Check className="pop-in size-3.5" strokeWidth={3} />
      ) : null}
    </span>
  );
}

function AuditStatusBadge({ status }: { status: AdminAuditItem["status"] }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-caption font-medium ${AUDIT_STATUS_CLASSES[status]}`}
    >
      {AUDIT_STATUS_LABELS[status]}
    </span>
  );
}

function AdminList({
  section,
  items,
  selectedId,
  onSelect,
  selectedAuditIds,
  selectionMode,
  onLongPress,
  onToggleAudit,
  loading,
  hasFilters,
}: {
  section: "audits" | "messages";
  items: AdminItem[];
  selectedId: string | null;
  onSelect: (item: AdminItem) => void;
  selectedAuditIds: string[];
  selectionMode: boolean;
  onLongPress: (id: string) => void;
  onToggleAudit: (id: string, checked: boolean) => void;
  loading: boolean;
  hasFilters: boolean;
}) {
  const pressTimer = useRef<number | undefined>(undefined);
  const longPressed = useRef(false);

  function startPress(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (event.pointerType === "mouse" || selectionMode) return;
    longPressed.current = false;
    window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => {
      longPressed.current = true;
      navigator.vibrate?.(12);
      onLongPress(id);
    }, 450);
  }

  function cancelPress() {
    window.clearTimeout(pressTimer.current);
  }

  if (loading && items.length === 0) {
    return (
      <div className="space-y-4 p-5" role="status" aria-label="Chargement des résultats">
        {[0, 1, 2, 3].map((row) => (
          <div
            key={row}
            className="animate-pulse space-y-2 border-b border-line pb-4 last:border-0"
          >
            <div className="h-4 w-2/3 rounded-full bg-wash" />
            <div className="h-3 w-1/2 rounded-full bg-wash" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="grid min-h-72 place-items-center px-6 py-12 text-center">
        <div>
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-wash text-muted">
            {hasFilters ? (
              <Search className="size-5" aria-hidden="true" />
            ) : section === "audits" ? (
              <FileSearch className="size-5" aria-hidden="true" />
            ) : (
              <Mail className="size-5" aria-hidden="true" />
            )}
          </span>
          <p className="mt-4 text-sm font-medium">
            {hasFilters
              ? "Aucun résultat pour ces filtres"
              : section === "audits"
                ? "Aucun audit enregistré"
                : "Aucun prospect pour le moment"}
          </p>
          <p className="mt-1 max-w-xs text-caption leading-relaxed text-muted">
            {hasFilters
              ? "Essayez un autre terme ou retirez certains filtres."
              : "Les nouveaux enregistrements apparaîtront ici."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-line">
      {items.map((item) => {
        const isMessage = "source" in item;
        const title = isMessage
          ? item.name ||
            (item.designerId ? "Message à un designer" : item.email) ||
            "Message sans nom"
          : item.productName || item.url || "Audit par captures";
        const subtitle = isMessage
          ? `${item.email ?? "E-mail non renseigné"} · ${item.source === "contact" ? "Contact" : "Designer"}`
          : `${item.url ? "Audit par URL" : `${item.imageCount} capture${item.imageCount === 1 ? "" : "s"}`}${item.score !== null ? ` · ${item.score}/100` : ""}`;
        const isSelected = selectedId === item.id;
        const isAuditSelected = !isMessage && selectedAuditIds.includes(item.id);

        return (
          <li key={`${isMessage ? "message" : "audit"}-${item.id}`}>
            <button
              type="button"
              aria-pressed={!isMessage && selectionMode ? isAuditSelected : isSelected}
              onPointerDown={isMessage ? undefined : (event) => startPress(event, item.id)}
              onPointerUp={cancelPress}
              onPointerLeave={cancelPress}
              onPointerCancel={cancelPress}
              onPointerMove={cancelPress}
              onContextMenu={isMessage ? undefined : (event) => event.preventDefault()}
              onClick={() => {
                if (longPressed.current) {
                  longPressed.current = false;
                  return;
                }
                if (!isMessage && selectionMode) {
                  onToggleAudit(item.id, !isAuditSelected);
                  return;
                }
                onSelect(item);
              }}
              className={`relative flex w-full items-stretch text-left transition-colors hover:bg-wash/50 active:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [-webkit-touch-callout:none] max-lg:select-none ${
                isAuditSelected
                  ? "bg-accent/10"
                  : isSelected && !selectionMode
                    ? "bg-wash/60 before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-r-full before:bg-accent"
                    : ""
              }`}
            >
              {!isMessage ? (
                <span
                  aria-hidden="true"
                  className={`flex shrink-0 items-center overflow-hidden transition-[width,opacity,padding] duration-200 ease-out ${
                    selectionMode ? "w-11 pl-4 opacity-100 sm:w-12 sm:pl-5" : "w-0 opacity-0"
                  }`}
                >
                  <SelectMark state={isAuditSelected} />
                </span>
              ) : null}
              <span className="min-w-0 flex-1 px-4 py-4 sm:px-5">
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      {isMessage && !item.read ? (
                        <span
                          className="size-2 shrink-0 rounded-full bg-accent"
                          role="img"
                          aria-label="Non lu"
                        />
                      ) : null}
                      <span
                        className={`block truncate text-sm ${isMessage && !item.read ? "font-bold" : "font-semibold"}`}
                      >
                        {title}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-caption text-muted">{subtitle}</span>
                  </span>
                  {isMessage ? (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-wash px-2.5 py-1 text-caption text-muted">
                      {SALES_STATUS_LABELS[item.salesStatus]}
                    </span>
                  ) : (
                    <AuditStatusBadge status={item.status} />
                  )}
                </span>
                {isMessage && item.message ? (
                  <span className="mt-3 block line-clamp-2 text-sm leading-relaxed text-muted">
                    {item.message}
                  </span>
                ) : null}
                <span className="mt-3 block text-caption text-subtle">
                  {formatDate(item.createdAt)}
                </span>
              </span>
              {!selectionMode ? (
                <ChevronRight
                  className="mr-3 size-4 shrink-0 self-center text-subtle lg:hidden"
                  aria-hidden="true"
                />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const FINDING_SEVERITY_CLASSES: Record<FindingSeverity, string> = {
  critical: "bg-critical/10 text-critical",
  major: "bg-major/10 text-major",
  minor: "bg-wash text-muted",
  praise: "bg-praise/10 text-praise",
};

/** Cause technique d'un audit échoué : où regarder et quoi vérifier (réservé à l'administration). */
function AuditFailureCause({ item }: { item: AdminAuditItem }) {
  const cause = resolveCause(item.errorCause, item.errorKind);
  const info = CAUSES[cause];
  const technical =
    item.errorKind === "unavailable" || item.errorKind === "server" || item.errorKind === "timeout";
  return (
    <div role="alert" className="mt-5 rounded-2xl border border-critical/20 bg-critical/10 p-4">
      <p className="text-sm font-semibold text-critical">
        {technical ? info.label : "Échec de l’audit"}
      </p>
      {technical ? <p className="mt-1 text-caption text-critical/80">Où : {info.where}</p> : null}
      <p className="mt-2 break-words text-sm leading-relaxed text-critical">{item.errorMessage}</p>
      {technical && item.errorDetail ? (
        <p className="mt-2 break-words rounded-xl bg-bg/60 p-3 font-mono text-caption leading-relaxed text-ink">
          {item.errorDetail}
        </p>
      ) : null}
      {technical ? (
        <div className="mt-3">
          <p className="text-caption font-semibold uppercase tracking-[0.1em] text-critical/80">
            À vérifier
          </p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-ink">
            {info.checks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

function AdminDetails({
  item,
  onSaveLead,
  onToggleRead,
  onDelete,
  onUnreadChange,
  loading,
}: {
  item: AdminItem | null;
  onToggleRead: (item: AdminMessageItem, read: boolean) => Promise<void>;
  onDelete: (item: AdminMessageItem) => void;
  onUnreadChange: (unreadMessages: number) => void;
  onSaveLead: (
    item: AdminMessageItem,
    salesStatus: AdminSalesStatus,
    salesNote: string,
  ) => Promise<void>;
  loading: boolean;
}) {
  const [salesStatus, setSalesStatus] = useState<AdminSalesStatus>("new");
  const [salesNote, setSalesNote] = useState("");

  useEffect(() => {
    if (!item || !("source" in item)) return;
    setSalesStatus(item.salesStatus);
    setSalesNote(item.salesNote);
  }, [item]);

  if (!item) {
    return (
      <div className="grid min-h-72 place-items-center p-8 text-center">
        <div>
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-wash text-accent">
            <Sparkles className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-medium">Un aperçu, à portée de clic</p>
          <p className="mt-1 max-w-xs text-caption leading-relaxed text-muted">
            Sélectionnez un audit ou un message pour consulter ses informations détaillées.
          </p>
        </div>
      </div>
    );
  }

  if ("source" in item) {
    return (
      <article className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-caption font-medium uppercase tracking-wide text-muted">
              {item.source === "contact" ? "Demande de contact" : "Message à un designer"}
            </p>
            <h2 className="mt-2 break-words text-title font-semibold">
              {item.name || item.designerId || item.email || "Message sans nom"}
            </h2>
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-wash text-accent">
            <Mail className="size-5" aria-hidden="true" />
          </span>
        </div>
        <p className="mt-2 text-caption text-muted">{formatDate(item.createdAt)}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {item.email ? (
            <span className="break-all text-sm text-ink">{item.email}</span>
          ) : (
            <p className="text-sm text-muted">E-mail non renseigné</p>
          )}
        </div>
        {item.designerId ? (
          <p className="mt-4 rounded-xl bg-wash/60 px-3 py-2 text-sm text-muted">
            Designer concerné : <span className="font-medium text-ink">{item.designerId}</span>
          </p>
        ) : null}
        <div className="mt-6 rounded-2xl border border-line/70 bg-bg/60 p-4 sm:p-5">
          <p className="mb-2 text-caption font-medium uppercase tracking-wide text-muted">
            Contenu du message
          </p>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{item.message}</p>
        </div>
        <ReplyComposer
          key={`${item.source}-${item.id}`}
          item={item}
          onUnreadChange={onUnreadChange}
        />
        <form
          className="mt-5 rounded-2xl border border-line/70 bg-bg/60 p-4 sm:p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void onSaveLead(item, salesStatus, salesNote);
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">Suivi commercial</h3>
              <p className="mt-1 text-caption text-muted">
                Note privée pour organiser le prochain échange.
              </p>
            </div>
            <select
              aria-label="Étape commerciale du prospect"
              value={salesStatus}
              onChange={(event) => {
                if (
                  isSalesStatusFilter(event.currentTarget.value) &&
                  event.currentTarget.value !== "all"
                ) {
                  setSalesStatus(event.currentTarget.value);
                }
              }}
              className="h-11 rounded-pill border border-line bg-surface px-3 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-sm"
            >
              {SALES_STATUS_OPTIONS.filter((option) => option.value !== "all").map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <label className="mt-4 block text-sm font-medium">
            Notes
            <textarea
              maxLength={2_000}
              value={salesNote}
              onChange={(event) => setSalesNote(event.target.value)}
              rows={4}
              className="mt-2 w-full resize-y rounded-2xl border border-line bg-surface px-4 py-3 text-base text-ink sm:text-sm outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-accent"
              placeholder="Prochaine action, contexte, besoins…"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={
                loading || (salesStatus === item.salesStatus && salesNote === item.salesNote)
              }
            >
              {loading ? "Enregistrement…" : "Enregistrer le suivi"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => void onToggleRead(item, !item.read)}
            >
              {item.read ? "Marquer comme non lu" : "Marquer comme lu"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={loading}
              onClick={() => onDelete(item)}
              className="text-critical"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Supprimer
            </Button>
          </div>
        </form>
      </article>
    );
  }

  const report = item.report;
  const score = item.score ?? report?.score ?? null;

  return (
    <article className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-caption font-medium uppercase tracking-wide text-muted">
            Détail de l’audit
          </p>
          <h2 className="mt-2 break-words text-title font-semibold">
            {item.productName || item.url || "Audit par captures"}
          </h2>
        </div>
        <AuditStatusBadge status={item.status} />
      </div>
      <p className="mt-2 text-caption text-muted">{formatDate(item.createdAt)}</p>
      <dl className="mt-5 grid grid-cols-2 gap-3">
        <DetailMetric label="Score" value={score === null ? "—" : `${score}/100`} />
        <DetailMetric
          label="Durée"
          value={item.durationMs === null ? "—" : `${(item.durationMs / 1000).toFixed(1)} s`}
        />
        <DetailMetric label="Captures" value={String(item.imageCount)} />
        <DetailMetric label="Identifiant" value={item.id} />
      </dl>
      {item.url ? (
        <a
          className="mt-4 inline-flex max-w-full items-center gap-2 break-all text-sm text-accent hover:underline"
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="min-w-0 break-all">{item.url}</span>
          <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
        </a>
      ) : null}
      {item.errorMessage ? <AuditFailureCause item={item} /> : null}
      {report ? (
        <div className="mt-6 space-y-6 border-t border-line pt-6">
          <section>
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold">Synthèse</h3>
              <span className="rounded-full bg-accent/10 px-3 py-1 text-sm font-semibold text-accent">
                {report.score}/100
              </span>
            </div>
            {report.verdict ? <p className="mt-2 text-sm font-medium">{report.verdict}</p> : null}
            <p className="mt-2 text-sm leading-relaxed text-muted">{report.summary}</p>
          </section>

          <section>
            <h3 className="mb-3 font-semibold">Scores par critère</h3>
            <div className="space-y-3">
              {scoreKeysOf(report.scores).map((key) => (
                <ScoreMetric key={key} label={SCORE_LABELS[key]} score={report.scores[key]} />
              ))}
            </div>
          </section>

          {report.quickWins.length > 0 ? (
            <section>
              <h3 className="mb-3 font-semibold">Actions prioritaires</h3>
              <ol className="space-y-2">
                {report.quickWins.map((action, index) => (
                  <li
                    key={`${index}-${action}`}
                    className="flex items-start gap-3 rounded-xl bg-wash/60 p-3 text-sm leading-relaxed"
                  >
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-caption font-semibold text-accent">
                      {index + 1}
                    </span>
                    <span>{action}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {report.findings.length > 0 ? (
            <section>
              <h3 className="mb-3 font-semibold">
                Constats <span className="text-muted">({report.findings.length})</span>
              </h3>
              <ul className="space-y-3">
                {report.findings.map((finding, index) => (
                  <li
                    key={`${finding.category}-${index}`}
                    className="rounded-2xl border border-line p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-caption font-medium ${FINDING_SEVERITY_CLASSES[finding.severity]}`}
                      >
                        {SEVERITY_LABELS[finding.severity]}
                      </span>
                      <span className="text-caption text-muted">{finding.category}</span>
                    </div>
                    <h4 className="mt-3 text-sm font-semibold">{finding.title}</h4>
                    {finding.location ? (
                      <p className="mt-1 text-caption text-subtle">{finding.location}</p>
                    ) : null}
                    {finding.problem ? (
                      <p className="mt-2 text-sm leading-relaxed text-muted">{finding.problem}</p>
                    ) : null}
                    {finding.recommendation ? (
                      <p className="mt-3 rounded-xl bg-wash/60 px-3 py-2 text-sm leading-relaxed">
                        <span className="font-medium">Recommandation · </span>
                        {finding.recommendation}
                      </p>
                    ) : null}
                    {finding.observation || finding.why || finding.impact || finding.improvement ? (
                      <details className="group mt-3 border-t border-line pt-2">
                        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
                          Contexte et impact
                          <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
                        </summary>
                        <div className="space-y-2 pb-1 text-sm leading-relaxed text-muted">
                          {finding.observation ? (
                            <p>
                              <strong className="text-ink">Observation · </strong>
                              {finding.observation}
                            </p>
                          ) : null}
                          {finding.why ? (
                            <p>
                              <strong className="text-ink">Pourquoi · </strong>
                              {finding.why}
                            </p>
                          ) : null}
                          {finding.impact ? (
                            <p>
                              <strong className="text-ink">Impact · </strong>
                              {finding.impact}
                            </p>
                          ) : null}
                          {finding.improvement ? (
                            <p>
                              <strong className="text-ink">Piste proposée · </strong>
                              {finding.improvement}
                            </p>
                          ) : null}
                        </div>
                      </details>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {report.strengths.length > 0 ? (
            <section>
              <h3 className="mb-3 font-semibold">Points forts</h3>
              <ul className="space-y-2">
                {report.strengths.map((strength, index) => (
                  <li
                    key={`${index}-${strength}`}
                    className="flex items-start gap-2 text-sm leading-relaxed"
                  >
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-praise"
                      aria-hidden="true"
                    />
                    <span>{strength}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {item.site?.pages.length ? (
            <details className="group rounded-2xl bg-wash/50 p-4">
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
                Pages analysées ({item.site.pages.length})
                <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="mt-2 space-y-2">
                {item.site.pages.map((page) => (
                  <li key={page.url} className="text-sm">
                    <p className="font-medium">{page.title || page.path}</p>
                    <p className="break-all text-caption text-muted">{page.path || page.url}</p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

const FUNNEL_STATUS_LABEL = { sent: "Envoyé", saved: "Enregistré", failed: "Échec" } as const;

function leadsToCsv(leads: AdminFunnelData["leads"]) {
  const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = leads.map((lead) =>
    [
      lead.email,
      lead.url ?? "",
      lead.score === null ? "" : String(lead.score),
      lead.followUp ? "oui" : "non",
      FUNNEL_STATUS_LABEL[lead.status],
      lead.createdAt,
    ]
      .map(cell)
      .join(","),
  );
  return ["E-mail,Site,Score,Relance acceptée,Envoi,Date", ...rows].join("\n");
}

function downloadLeadsCsv(leads: AdminFunnelData["leads"]) {
  const blob = new Blob(["\ufeff", leadsToCsv(leads)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `contacts-rapports-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function StatsPanel({
  data,
  loading,
  days,
  onDaysChange,
  onClear,
  onDeleteLead,
}: {
  data: AdminFunnelData | null;
  loading: boolean;
  days: 7 | 30 | 90;
  onDaysChange: (days: 7 | 30 | 90) => void;
  onClear: (scope: "funnel" | "leads" | "all") => void;
  onDeleteLead: (id: string, email: string) => void;
}) {
  if (!data) {
    return (
      <div role="tabpanel" id="admin-panel" aria-labelledby="admin-tab-stats" className="space-y-5">
        <SpendPanel />
        <div role="status" className="rounded-2xl bg-surface p-6 text-sm text-muted">
          {loading ? "Chargement des statistiques…" : "Aucune donnée pour l’instant."}
        </div>
      </div>
    );
  }
  const first = data.steps[0]?.sessions ?? 0;
  const empty = data.steps.every((step) => step.events === 0);
  return (
    <div role="tabpanel" id="admin-panel" aria-labelledby="admin-tab-stats" className="space-y-5">
      <SpendPanel />
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-title font-semibold">Entonnoir de conversion</h2>
          <div role="group" aria-label="Période" className="flex gap-1.5">
            {([7, 30, 90] as const).map((value) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={days === value ? "default" : "outline"}
                aria-pressed={days === value}
                disabled={loading}
                onClick={() => onDaysChange(value)}
              >
                {value} j
              </Button>
            ))}
          </div>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          {data.days} derniers jours · visiteurs uniques par étape. Mesure anonyme, sans cookie ni
          adresse IP.
        </p>
      </div>

      {empty ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-sm text-muted">
          Aucun événement enregistré. Les mesures apparaissent après le prochain déploiement, dès
          que des visiteurs utilisent le site.
        </p>
      ) : (
        <ol className="space-y-2 rounded-3xl border border-line/70 bg-surface p-4 shadow-border sm:p-6">
          {data.steps.map((step, index) => {
            const previous = index === 0 ? step.sessions : data.steps[index - 1].sessions;
            const stepRate = previous > 0 ? Math.round((step.sessions / previous) * 100) : null;
            const width = first > 0 ? Math.max(2, Math.round((step.sessions / first) * 100)) : 0;
            return (
              <li key={step.name} className="rounded-xl p-2 sm:p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-ink">{step.label}</span>
                  <span className="shrink-0 text-sm tabular-nums text-ink">
                    {step.sessions}
                    {index > 0 && stepRate !== null ? (
                      <span className="ml-2 text-caption text-muted">
                        {stepRate} % de l’étape précédente
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-wash" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-500"
                    style={{ width: `${width}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <DetailMetric label="Audits échoués" value={String(data.extras.audit_failed)} />
        <DetailMetric label="Analyses annulées" value={String(data.extras.audit_cancelled)} />
        <DetailMetric label="Liens partagés" value={String(data.extras.share_created)} />
        <DetailMetric label="Rapports envoyés" value={String(data.extras.report_emailed)} />
      </dl>

      {data.ctaSources.length > 0 ? (
        <section className="rounded-3xl border border-line/70 bg-surface p-4 shadow-border sm:p-6">
          <h3 className="font-semibold">Où cliquent les visiteurs</h3>
          <ul className="mt-3 divide-y divide-line">
            {data.ctaSources.map((row) => (
              <li key={row.source} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-muted">{row.source}</span>
                <span className="font-medium tabular-nums text-ink">{row.clicks}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-3xl border border-line/70 bg-surface p-4 shadow-border sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Contacts qui ont reçu leur rapport ({data.leadsTotal})</h3>
          {data.leads.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => downloadLeadsCsv(data.leads)}
            >
              <Download className="size-4" aria-hidden="true" />
              Exporter en CSV
            </Button>
          ) : null}
        </div>
        {data.leads.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Aucun contact pour l’instant.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {data.leads.map((lead) => (
              <li key={lead.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={`mailto:${lead.email}`}
                    className="break-all text-sm font-medium text-ink hover:underline"
                  >
                    {lead.email}
                  </a>
                  <span className="text-caption text-muted">
                    {FUNNEL_STATUS_LABEL[lead.status]} · {formatDate(lead.createdAt)}
                    <button
                      type="button"
                      aria-label={`Supprimer ${lead.email}`}
                      onClick={() => onDeleteLead(lead.id, lead.email)}
                      className="ml-2 inline-grid size-8 place-items-center rounded-full align-middle text-muted transition-colors [@media(hover:hover)]:hover:bg-wash [@media(hover:hover)]:hover:text-critical"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </span>
                </div>
                <p className="mt-1 break-all text-caption text-muted">
                  {lead.url?.replace(/^https?:\/\//, "") ?? "Audit sur captures"}
                  {lead.score !== null ? ` · ${lead.score}/100` : ""}
                  {lead.followUp ? " · accepte d’être relancé" : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FeedbackPanel refreshKey={data.leadsTotal + data.steps.reduce((n, s) => n + s.events, 0)} />

      <section className="rounded-3xl border border-line/70 bg-surface p-4 shadow-border sm:p-6">
        <h3 className="font-semibold">Gérer les données</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Effacez les mesures pour repartir de zéro. Chaque action demande une confirmation et ne
          touche ni aux audits, ni aux comptes, ni aux messages.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => onClear("funnel")}>
            <Trash2 className="size-4" aria-hidden="true" />
            Effacer les mesures
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onClear("leads")}>
            <Trash2 className="size-4" aria-hidden="true" />
            Supprimer les contacts
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-critical text-white"
            onClick={() => onClear("all")}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Tout effacer
          </Button>
        </div>
      </section>
    </div>
  );
}

function ReplyComposer({
  item,
  onUnreadChange,
}: {
  item: AdminMessageItem;
  onUnreadChange: (unreadMessages: number) => void;
}) {
  const defaultSubject = "Réponse à votre demande sur Uxilyse";
  const [replies, setReplies] = useState<AdminReplyItem[] | null>(null);
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(
    item.name ? `Bonjour ${item.name.split(" ")[0]},\n\n` : "Bonjour,\n\n",
  );
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    void getAdminMessageReplies({ data: { id: item.id, source: item.source } })
      .then((rows) => {
        if (active) setReplies(rows);
      })
      .catch(() => {
        if (active) setReplies([]);
      });
    return () => {
      active = false;
    };
  }, [item.id, item.source]);

  if (!item.email) {
    return (
      <p className="mt-5 rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
        Ce message n’a pas d’adresse e-mail : impossible d’y répondre directement.
      </p>
    );
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setFeedback(null);
    try {
      const result = await replyToAdminMessage({
        data: { id: item.id, source: item.source, subject, body },
      });
      setReplies(result.replies);
      onUnreadChange(result.unreadMessages);
      if (result.status === "sent") {
        setFeedback({ kind: "ok", text: `Réponse envoyée à ${item.email}.` });
        setBody("");
      } else if (result.status === "saved") {
        setFeedback({
          kind: "warn",
          text: "Réponse enregistrée mais pas envoyée : l’envoi d’e-mails n’est pas configuré (RESEND_API_KEY et MAIL_FROM). Vous pouvez l’envoyer depuis votre messagerie.",
        });
      } else {
        setFeedback({ kind: "error", text: result.error ?? "L’envoi a échoué. Réessayez." });
      }
    } catch (sendError) {
      setFeedback({
        kind: "error",
        text: sendError instanceof Error ? sendError.message : "L’envoi a échoué. Réessayez.",
      });
    } finally {
      setSending(false);
    }
  }

  const mailto = `mailto:${item.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <section className="mt-5 rounded-2xl border border-line/70 bg-bg/60 p-4 sm:p-5">
      <h3 className="font-semibold">Répondre</h3>
      <p className="mt-1 text-caption text-muted">
        Envoi à <span className="break-all font-medium text-ink">{item.email}</span>
      </p>

      {replies && replies.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {replies.map((reply) => (
            <li key={reply.id} className="rounded-xl bg-wash/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
                <span className="font-medium text-ink">{reply.subject}</span>
                <span
                  className={
                    reply.status === "sent"
                      ? "font-medium text-praise"
                      : reply.status === "failed"
                        ? "font-medium text-critical"
                        : "font-medium text-subtle"
                  }
                >
                  {reply.status === "sent"
                    ? "Envoyée"
                    : reply.status === "failed"
                      ? "Échec d’envoi"
                      : "Enregistrée"}{" "}
                  · {formatDate(reply.createdAt)}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted">
                {reply.body}
              </p>
            </li>
          ))}
        </ul>
      ) : null}

      <form onSubmit={(event) => void send(event)} className="mt-4 grid gap-3">
        <label className="block text-sm font-medium">
          Objet
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            maxLength={200}
            required
            className="mt-2 h-11 w-full rounded-pill border border-line bg-surface px-4 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-sm"
          />
        </label>
        <label className="block text-sm font-medium">
          Message
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={7}
            maxLength={5000}
            required
            className="mt-2 w-full resize-y rounded-2xl border border-line bg-surface px-4 py-3 text-base text-ink outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-accent sm:text-sm"
            placeholder="Votre réponse…"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" loading={sending} disabled={body.trim() === ""}>
            <Mail className="size-4" aria-hidden="true" />
            {sending ? "Envoi…" : "Envoyer la réponse"}
          </Button>
          <a
            href={mailto}
            className="inline-flex min-h-10 items-center rounded-pill px-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Ouvrir dans ma messagerie
          </a>
        </div>
        {feedback ? (
          <p
            role="status"
            className={`rounded-xl px-3 py-2 text-sm ${
              feedback.kind === "ok"
                ? "bg-praise/10 text-praise"
                : feedback.kind === "warn"
                  ? "bg-major/10 text-major"
                  : "bg-critical/10 text-critical"
            }`}
          >
            {feedback.text}
          </p>
        ) : null}
      </form>
    </section>
  );
}

function DetailMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-wash/60 p-3">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="mt-1 truncate text-sm font-medium" title={value}>
        {value}
      </dd>
    </div>
  );
}

function ScoreMetric({ label, score }: { label: string; score: number }) {
  const boundedScore = Math.min(100, Math.max(0, Math.round(score)));
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-caption">
        <span className="truncate text-muted">{label}</span>
        <span className="shrink-0 font-medium tabular-nums">{boundedScore}/100</span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label} : ${boundedScore} sur 100`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={boundedScore}
        className="h-1.5 overflow-hidden rounded-full bg-wash"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width]"
          style={{ width: `${boundedScore}%` }}
        />
      </div>
    </div>
  );
}
