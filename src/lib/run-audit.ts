import { createServerFn } from "@tanstack/react-start";
import { dropAbsenceSentences, isUnverifiableAbsence } from "@/lib/absence-claims";
import { isInvisibleTechnicalFinding } from "@/lib/technical-claims";
import { redirectedToLogin } from "@/lib/login-redirect";
import {
  AuditEngineError,
  causeForOpenRouterStatus,
  diagnoseAuditError,
  type AuditDiagnosis,
} from "@/lib/audit-diagnostics";
import { AuditInputSchema, type AuditInput } from "@/lib/audit-input";
import {
  SCORE_KEYS,
  averageScore,
  type AuditFinding,
  type AuditImageInput,
  type AuditReport,
  type AuditScores,
  type FindingSeverity,
  type SiteAudit,
} from "@/lib/audit-types";
import {
  collectNonVerified,
  validateFindingEvidence,
  type AuditEvidenceSources,
} from "@/lib/audit-evidence";
import { isUnmeasuredContrastClaim } from "@/lib/unmeasured-claims";
import {
  mergeDuplicateFindings,
  prioritizeFindings,
  reconcileVerdict,
} from "@/lib/audit-report-quality";
import {
  extractSignals,
  formatSignals,
  inferSiteType,
  selectAuditPageUrls,
  type PageSignals,
} from "@/lib/site-signals";
import {
  assertPublicHostname,
  createPublicNetworkAgent,
  NonPublicAddressError,
  parsePublicHttpUrl,
} from "@/lib/safe-outbound.server";
import { fetch as undiciFetch, type Response as UndiciResponse } from "undici";

const MAX_AUDIT_PAGES = 50;
const MAX_CONCURRENT_PAGE_FETCHES = 6;
const MAX_SCREENSHOT_BYTES = 2_500_000;
/** Une capture pleine page est bien plus lourde qu'un écran : on tolère davantage avant de se rabattre. */
const MAX_FULL_PAGE_SCREENSHOT_BYTES = 5_000_000;
/** Pages clés capturées en plus de l'accueil. */
const SECONDARY_CAPTURE_COUNT = 3;
/** Total de texte transmis au modèle pour l'ensemble des pages, réparti entre elles. */
const TOTAL_PAGE_TEXT_BUDGET = 40_000;
const HOMEPAGE_TEXT_CHARS = 7_000;

/** Part de texte accordée à chaque page : l'accueil d'abord, puis un partage égal du reste. */
function pageTextBudget(index: number, pageCount: number) {
  if (index === 0) return HOMEPAGE_TEXT_CHARS;
  const others = Math.max(1, pageCount - 1);
  const share = Math.floor((TOTAL_PAGE_TEXT_BUDGET - HOMEPAGE_TEXT_CHARS) / others);
  return Math.max(400, Math.min(2_500, share));
}
const USER_AUDIT_UNAVAILABLE_MESSAGE =
  "L’analyse est temporairement indisponible. Réessayez dans quelques instants.";
const USER_AUDIT_KEY_REJECTED_MESSAGE =
  "La clé OpenRouter configurée est refusée. Vérifiez ou remplacez OPENROUTER_API_KEY dans les variables serveur, puis redémarrez ou redéployez l’application.";

const AUDIT_JSON_SCHEMA = {
  name: "ux_ui_audit",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      productName: { type: "string" },
      score: { type: "integer", minimum: 0, maximum: 100 },
      verdict: { type: "string" },
      summary: { type: "string" },
      scores: {
        type: "object",
        additionalProperties: false,
        properties: {
          valueProposition: { type: "integer" },
          visualHierarchy: { type: "integer" },
          cognitiveLoad: { type: "integer" },
          guidance: { type: "integer" },
          socialProof: { type: "integer" },
          visualAccessibility: { type: "integer" },
          emotionalEngagement: { type: "integer" },
          contentRichness: { type: "integer" },
          visualDesign: { type: "integer" },
          consistency: { type: "integer" },
        },
        required: [
          "valueProposition",
          "visualHierarchy",
          "cognitiveLoad",
          "guidance",
          "socialProof",
          "visualAccessibility",
          "emotionalEngagement",
          "contentRichness",
          "visualDesign",
          "consistency",
        ],
      },
      strengths: { type: "array", items: { type: "string" } },
      findings: {
        type: "array",
        minItems: 0,
        maxItems: 5,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            severity: {
              type: "string",
              enum: ["critical", "major", "minor"],
            },
            effort: {
              type: "string",
              enum: ["low", "medium", "high"],
            },
            confidence: {
              type: "string",
              enum: ["high", "medium", "low"],
            },
            evidence: {
              type: "array",
              minItems: 1,
              maxItems: 3,
              items: {
                type: "object",
                additionalProperties: false,
                properties: {
                  source: {
                    type: "string",
                    enum: ["page_text", "objective_fact", "screenshot"],
                  },
                  reference: { type: "string" },
                  excerpt: { type: "string" },
                },
                required: ["source", "reference", "excerpt"],
              },
            },
            category: {
              type: "string",
              enum: [
                "Proposition de valeur",
                "Hiérarchie visuelle",
                "Charge cognitive",
                "Guidage utilisateur",
                "Preuve sociale",
                "Accessibilité visuelle",
                "Engagement émotionnel",
                "Densité et richesse du contenu",
                "Design visuel",
                "Cohérence des composants",
              ],
            },
            title: { type: "string" },
            location: { type: "string" },
            problem: { type: "string" },
            observation: { type: "string" },
            why: { type: "string" },
            impact: { type: "string" },
            recommendation: { type: "string" },
            improvement: { type: "string" },
          },
          required: [
            "severity",
            "effort",
            "confidence",
            "evidence",
            "category",
            "title",
            "location",
            "problem",
            "observation",
            "why",
            "impact",
            "recommendation",
            "improvement",
          ],
        },
      },
      nonVerified: { type: "array", items: { type: "string" } },
      context: {
        type: "object",
        additionalProperties: false,
        properties: {
          siteType: { type: "string" },
          sector: { type: "string" },
          audience: { type: "string" },
          goal: { type: "string" },
        },
        required: ["siteType", "sector", "audience", "goal"],
      },
    },
    required: [
      "context",
      "productName",
      "score",
      "verdict",
      "summary",
      "scores",
      "strengths",
      "findings",
      "nonVerified",
    ],
  },
} as const;

function clamp(n: number, min = 0, max = 100) {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function takeNonEmptyStrings(value: unknown, limit: number, maxLength: number): string[] {
  if (!Array.isArray(value) || limit <= 0) return [];
  const result: string[] = [];
  for (const item of value) {
    const text = String(item).slice(0, maxLength);
    if (text) result.push(text);
    if (result.length === limit) break;
  }
  return result;
}

type PageFetchOutcome =
  | { kind: "ok"; html: string; url: string }
  | { kind: "not-found" }
  | { kind: "blocked" }
  | { kind: "not-html" }
  | { kind: "server" }
  | { kind: "network" };

async function readPageHtml(response: UndiciResponse, maxBytes: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let bytesRead = 0;
  let complete = false;

  try {
    while (bytesRead < maxBytes) {
      const { done, value } = await reader.read();
      if (done) {
        complete = true;
        break;
      }
      const length = Math.min(value.byteLength, maxBytes - bytesRead);
      chunks.push(decoder.decode(value.subarray(0, length), { stream: true }));
      bytesRead += length;
      if (length < value.byteLength) break;
    }
    if (!complete && bytesRead >= maxBytes) await reader.cancel();
    chunks.push(decoder.decode());
    return chunks.join("");
  } finally {
    reader.releaseLock();
  }
}

async function fetchPage(
  url: string,
  timeoutMs = 8000,
  allowedOrigin?: string,
): Promise<PageFetchOutcome> {
  let currentUrl = url;
  const dispatcher = createPublicNetworkAgent();
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    for (let redirectCount = 0; redirectCount <= 4; redirectCount += 1) {
      if (!parsePublicHttpUrl(currentUrl)) return { kind: "network" };
      const res = await undiciFetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        dispatcher,
        signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
        },
      });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get("location");
        await res.body?.cancel();
        if (!location || redirectCount === 4) return { kind: "network" };
        const nextUrl = new URL(location, currentUrl);
        if (
          !parsePublicHttpUrl(nextUrl.toString()) ||
          (allowedOrigin && nextUrl.origin !== allowedOrigin)
        ) {
          return { kind: "network" };
        }
        currentUrl = nextUrl.toString();
        continue;
      }
      if (res.status === 404 || res.status === 410) {
        await res.body?.cancel();
        return { kind: "not-found" };
      }
      if (res.status === 401 || res.status === 403) {
        await res.body?.cancel();
        return { kind: "blocked" };
      }
      if (res.status >= 500) {
        await res.body?.cancel();
        return { kind: "server" };
      }
      if (!res.ok) {
        await res.body?.cancel();
        return { kind: "network" };
      }
      // Un PDF, une image ou des données ne sont pas une page à auditer.
      const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
      if (contentType && !/html|xml|text\/plain/.test(contentType)) {
        await res.body?.cancel();
        return { kind: "not-html" };
      }
      const html = await readPageHtml(res, 380_000);
      return { kind: "ok", html, url: res.url || currentUrl };
    }
    return { kind: "network" };
  } catch {
    // DNS (site inexistant), connexion refusée ou délai dépassé.
    return { kind: "network" };
  } finally {
    await dispatcher.close();
  }
}

async function readImageBuffer(response: UndiciResponse, maxBytes: number): Promise<Buffer | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let bytesRead = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, bytesRead);
      bytesRead += value.byteLength;
      if (bytesRead > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
}

async function fetchImage(
  url: string,
  timeoutMs = 12_000,
  signal?: AbortSignal,
  maxBytes = MAX_SCREENSHOT_BYTES,
): Promise<AuditImageInput | null> {
  let currentUrl = url;
  const dispatcher = createPublicNetworkAgent();
  try {
    const requestSignal = signal
      ? AbortSignal.any([AbortSignal.timeout(timeoutMs), signal])
      : AbortSignal.timeout(timeoutMs);
    let response: UndiciResponse | null = null;
    for (let redirectCount = 0; redirectCount <= 4; redirectCount += 1) {
      if (!parsePublicHttpUrl(currentUrl)) return null;
      response = await undiciFetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        dispatcher,
        signal: requestSignal,
        headers: {
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        },
      });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || redirectCount === 4) return null;
      const nextUrl = new URL(location, currentUrl);
      if (!parsePublicHttpUrl(nextUrl.toString())) return null;
      currentUrl = nextUrl.toString();
    }
    if (!response) return null;
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    const mime = (response.headers.get("content-type") ?? "image/jpeg").split(";")[0]!.trim();
    if (!mime.startsWith("image/")) {
      await response.body?.cancel();
      return null;
    }
    if (mime !== "image/png" && mime !== "image/jpeg") {
      await response.body?.cancel();
      return null;
    }
    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      await response.body?.cancel();
      return null;
    }
    const buffer = await readImageBuffer(response, maxBytes);
    if (!buffer || buffer.byteLength < 3_000) return null;
    return { name: "capture-page.jpg", mime, dataBase64: buffer.toString("base64") };
  } catch {
    return null;
  } finally {
    await dispatcher.close();
  }
}

async function captureWithMicrolink(
  url: string,
  signal: AbortSignal,
  fullPage = false,
): Promise<AuditImageInput | null> {
  const microlink = `https://api.microlink.io/?url=${encodeURIComponent(url)}&screenshot=true&meta=false&viewport.width=1280&viewport.height=900&waitForTimeout=1500${fullPage ? "&screenshot.fullPage=true&screenshot.type=jpeg" : ""}`;
  try {
    const res = await fetch(microlink, {
      signal: AbortSignal.any([AbortSignal.timeout(fullPage ? 9000 : 4500), signal]),
    });
    if (res.ok) {
      const body = (await res.json()) as { data?: { screenshot?: { url?: string } } };
      const shot = body.data?.screenshot?.url;
      if (shot) {
        const image = await fetchImage(
          shot,
          fullPage ? 7000 : 4500,
          signal,
          fullPage ? MAX_FULL_PAGE_SCREENSHOT_BYTES : MAX_SCREENSHOT_BYTES,
        );
        if (image) return image;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** Capture « navigateur complet » (Firecrawl) : attend le chargement, fait défiler, renvoie aussi le HTML rendu. */
type RenderedPage = { image: AuditImageInput | null; html: string | null };

function firecrawlKey() {
  return process.env.FIRECRAWL_API_KEY?.trim() || "";
}

async function captureWithFirecrawl(
  url: string,
  signal: AbortSignal,
): Promise<RenderedPage | null> {
  const key = firecrawlKey();
  if (!key) return null;
  try {
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        url,
        formats: ["html", { type: "screenshot", fullPage: true, format: "jpeg", quality: 80 }],
        viewport: { width: 1280, height: 900 },
        waitFor: 2500,
        actions: [
          { type: "wait", milliseconds: 1000 },
          { type: "scroll", direction: "down", amount: "viewport", maxScrolls: 8 },
          { type: "wait", milliseconds: 1200 },
        ],
        timeout: 34_000,
        timeoutBehavior: "return-partial",
      }),
    });
    if (!res.ok) {
      console.warn("[lumen] firecrawl status", res.status);
      return null;
    }
    const body = (await res.json()) as {
      success?: boolean;
      data?: { html?: string; screenshot?: string };
    };
    if (!body.success || !body.data) return null;
    const html = typeof body.data.html === "string" ? body.data.html.slice(0, 380_000) : null;
    const shot = body.data.screenshot;
    const image = shot
      ? await fetchImage(shot, 8000, signal, MAX_FULL_PAGE_SCREENSHOT_BYTES)
      : null;
    console.info("[lumen] firecrawl capture", {
      image: Boolean(image),
      htmlChars: html?.length ?? 0,
    });
    return { image, html };
  } catch {
    return null;
  }
}

async function captureWithMshots(
  url: string,
  signal: AbortSignal,
): Promise<AuditImageInput | null> {
  const mshots = `https://s.wordpress.com/mshots/v1/${encodeURIComponent(url)}?w=1280`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const image = await fetchImage(
      attempt === 0 ? mshots : `${mshots}&cb=${Date.now()}`,
      4500,
      signal,
    );
    if (image) return image;
    if (attempt === 0 && !signal.aborted) {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  return null;
}

async function captureScreenshot(
  url: string,
  parentSignal?: AbortSignal,
  fullPage = false,
): Promise<AuditImageInput | null> {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), fullPage ? 14_000 : 6000);
  const signal = parentSignal
    ? AbortSignal.any([controller.signal, parentSignal])
    : controller.signal;
  try {
    if (fullPage) {
      // Page entière d'abord (plus lente) ; l'écran visible sert de repli si elle échoue ou est trop lourde.
      const fallback = captureWithMshots(url, signal);
      const full = await captureWithMicrolink(url, signal, true);
      console.info("[lumen] homepage capture", {
        fullPage: Boolean(full),
        bytes: full ? Buffer.byteLength(full.dataBase64, "base64") : 0,
      });
      return full ?? (await fallback);
    }
    const candidates = [captureWithMicrolink(url, signal), captureWithMshots(url, signal)];
    return await Promise.any(
      candidates.map((candidate) =>
        candidate.then((image) => {
          if (!image) throw new Error("Screenshot unavailable");
          return image;
        }),
      ),
    );
  } catch (error) {
    if (error instanceof AggregateError) return null;
    throw error;
  } finally {
    clearTimeout(deadline);
    controller.abort();
  }
}

const SYSTEM_PROMPT = `Tu es directrice du design chez Lumen, un studio d'audit UX/UI d'une exigence voisine d'Apple.
Tu parles français, avec une langue calme, précise, sans jargon inutile et sans flatterie.

Tu juges chaque interface sur EXACTEMENT ces 10 dimensions (le champ "scores" et les "category" des findings utilisent ces clés) :
1. valueProposition — Clarté de la proposition de valeur : en 5 secondes, comprend-on ce que fait le produit, pour qui, et pourquoi c'est mieux ? Promesse lisible dès le hero, un seul message prioritaire, bénéfice concret.
2. visualHierarchy — Hiérarchie visuelle : l'œil est-il guidé vers l'essentiel ? Un seul titre principal, ordre titres / sous-titres / CTA lisible, action primaire visuellement dominante, rythme et espacements cohérents.
3. cognitiveLoad — Charge cognitive : l'écran est-il simple à traiter ? Peu de choix simultanés, groupes logiques, vocabulaire simple, pas de jargon ni d'éléments qui se disputent l'attention. Score haut = charge faible.
4. guidance — Guidage utilisateur : l'utilisateur sait-il toujours quoi faire ensuite ? Étapes visibles, CTA avec verbe + objet, états (actif, erreur, vide, chargement) explicites, aide contextuelle au bon moment.
5. socialProof — Preuve sociale : la confiance est-elle démontrée ? Témoignages vérifiables, logos clients, chiffres d'usage, avis, labels ou certifications placés près des points de décision.
6. visualAccessibility — Accessibilité visuelle : le contenu est-il lisible par tous ? Contrastes AA, tailles de texte suffisantes, cibles tactiles généreuses, alternatives aux images, navigation au clavier.
7. emotionalEngagement — Engagement émotionnel : l'interface donne-t-elle envie ? Ton humain, visuels authentiques, microcopy chaleureuse, détails soignés, personnalité sans gadget.
8. contentRichness — Densité et richesse du contenu : le contenu est-il assez substantiel sans noyer ? Informations utiles au bon niveau de détail, exemples concrets, pas de zones vides ni de murs de texte.
9. visualDesign — Design visuel (UI) : le rendu est-il soigné et identifiable ? Choix et lisibilité de la typographie (familles, tailles, graisses, interlignes), harmonie de la palette et usage mesuré de la couleur d'accent, qualité et cohérence des images, illustrations et icônes, finition des détails (arrondis, ombres, bordures, états au survol).
10. consistency — Cohérence des composants (UI) : les éléments semblent-ils issus d'un même système ? Boutons, champs, cartes, liens et menus de même forme, taille et comportement d'une zone à l'autre ; alignements sur une grille ; espacements et rythme vertical réguliers ; styles de titres uniformes.

CONTEXTE D'ABORD. Avant de juger, établis le contexte dans le champ "context" : siteType (nature du site), sector (secteur et marché, par exemple « mutuelle de santé, Côte d'Ivoire » seulement si c'est identifiable), audience (qui vient sur ce site et avec quel besoin), goal (l'action principale que le site veut obtenir : adhérer, acheter, contacter, s'informer…). Chaque champ tient en 12 mots maximum ; si un élément est invisible, écris « non précisé » plutôt que d'inventer.
Tout le rapport est ensuite jugé par rapport à CE contexte, pas dans l'absolu : chaque constat explique en quoi il gêne CE public dans CET objectif (le champ "impact" nomme explicitement le public ou l'objectif). Aucun conseil qui vaudrait pour n'importe quel site. Les attentes changent selon le contexte : une mutuelle rassure et explique les démarches, une boutique réduit les étapes d'achat, un média facilite la lecture. Quand le contexte local est identifiable, tiens-en compte (usage mobile dominant, connexions lentes, moyens de paiement locaux comme le mobile money, WhatsApp comme canal de contact, langues) sans rien supposer qui ne se voit pas.

Règles absolues :
- Tu audites l'EXPÉRIENCE UTILISATEUR (UX) ET l'INTERFACE (UI) perçues : ce que voit, comprend et ressent l'utilisateur. Les deux comptent à parts égales.
- Avant de rédiger, examine chaque capture en détail, zone par zone : typographie (tailles, graisses, interlignes, nombre de familles), couleurs (harmonie, accent, contrastes), alignements, espacements, forme et état des boutons et champs, qualité des images et icônes. Les défauts d'interface se prouvent par une capture : utilise la source "screenshot" avec le détail précis observé.
- Quand des captures sont fournies, au moins deux des constats (sur cinq au maximum) portent sur l'interface (hiérarchie visuelle, accessibilité visuelle, design visuel, cohérence des composants), à condition qu'ils soient réellement observés. N'en invente pas : un site visuellement soigné peut n'avoir aucun constat d'interface, et les points forts visuels vont alors dans "strengths".
- Commence par déduire le type de site à partir de l'URL, des contenus et des visuels (e-commerce, marketplace, SaaS, application web, éditorial, portfolio, institutionnel, services ou présentation), puis adapte tes attentes au parcours et à l'objectif propres à ce type. Si les indices sont insuffisants, reste prudent et n'invente pas de catégorie.
- Mentionne brièvement le type de site estimé dans le résumé du rapport seulement si les indices sont suffisamment clairs.
- Évalue les éléments pertinents pour ce type de site : achat et livraison pour un e-commerce, découverte et comparaison d'offres pour une marketplace, activation et compréhension des fonctionnalités pour un SaaS ou une application, lecture et navigation éditoriale pour un média, mise en valeur des projets et contact pour un portfolio, accès aux informations et démarches pour un site institutionnel, prise de contact ou réservation pour un site de services.
- Ne pénalise jamais l'absence d'un élément qui n'est pas attendu pour le type de site (par exemple, pas d'avis clients obligatoires sur un portfolio, pas de panier sur un site éditorial). La preuve sociale et la densité de contenu ne sont pertinentes que si elles aident réellement l'utilisateur à atteindre l'objectif du site.
- Tu ne vois qu'un EXTRAIT du site : une capture de la première page (entière quand c'est précisé, sinon seulement le haut) et un extrait du texte de chaque page, jamais le site entier ni les interactions. N'affirme donc JAMAIS qu'un élément « manque », « est absent » ou « n'existe pas » (témoignages, tarifs, FAQ, contact, mentions, avis, page à propos, etc.) à partir de ce seul extrait : il peut exister plus bas ou sur une autre page. Une absence ne peut être signalée que si elle est visible sur la capture dans la zone du haut de page (hero, en-tête, navigation) ou établie par un repère factuel calculé. Sinon, range l'hypothèse dans "nonVerified", formulée comme « à vérifier ».
- Une popup, un bandeau de cookies ou une fenêtre de consentement visible sur la capture n'est pas un défaut du site : ne la critique pas et ne juge pas le contenu qu'elle recouvre comme absent ou illisible. Évalue la page comme après la fermeture de cette fenêtre.
- Ne signale qu'un problème qu'un visiteur perçoit en utilisant la page (ce qu'il voit, lit, clique). Tout ce qui n'existe que dans la structure ou le texte brut de la page sans apparaître à l'écran (code, balises, scripts, texte masqué, caractères techniques) n'est PAS un constat : ne le mentionne pas, sauf si une capture le montre clairement. Une observation « vraie » mais invisible ou anecdotique pour l'utilisateur est à écarter ; garde les constats qui changent réellement la compréhension ou l'action.
- Ne produis AUCUN constat sur le texte alternatif des images, les balises, les titres H1/H2, les attributs d'accessibilité (aria, étiquettes de lecteur d'écran), le référencement, les métadonnées, la langue déclarée, l'indication d'affichage mobile ou toute notion de structure interne : un visiteur ne les voit pas. Ignore ces lignes des repères factuels pour tes constats. Limite-toi à ce qui se voit et se lit à l'écran (lisibilité, contraste, hiérarchie visuelle, clarté des textes et des boutons, parcours).
- INTERDIT de parler de code, HTML, balises, meta, viewport, h1, alt, DOM, SEO technique, SERP. Aucun terme développeur.
- Chaque finding exige 1 à 3 preuves dans "evidence", avec "source", "reference" et "excerpt". Pour "page_text", cite mot pour mot une phrase présente dans le contenu de la page et référence son URL exacte. Pour "objective_fact", copie mot pour mot un fait calculé côté serveur et référence son URL exacte. Pour "screenshot", référence exactement une capture nommée capture-1, capture-2, etc., et décris un détail réellement visible.
- Ne produis jamais un finding sans preuve vérifiable. Si un élément ne peut pas être observé à partir du texte, des faits calculés ou des captures fournis, ne l'affirme pas et ajoute-le à "nonVerified".
- Ajoute une "confidence" par finding : "high" pour une preuve directe et non ambiguë, "medium" pour une preuve visible nécessitant une interprétation, "low" pour une indication indirecte mais réellement étayée.
- Cite des preuves concrètes (emplacement à l'écran, texte exact, fait calculé ou détail de capture).
- Les "Repères factuels calculés automatiquement" sont des mesures objectives, pas des conclusions. Ne les transforme pas en problèmes UX sans interprétation et preuve correspondante, et ne mentionne jamais la méthode technique à l'utilisateur.
- Chaque finding remplit un champ "location" : la zone précise dans l'interface (hero, header, navigation, grille tarifaire, footer, formulaire, liste, popup…) ET l'élément exact (bouton « X », champ « Y », lien « Z », image, carte, tableau…). Interdit les localisations vagues (« une partie de la page », « quelque part ») : le constat doit être retrouvable à la lecture de l'écran.
- Chaque finding = problème vécu par l'utilisateur + observation visible + pourquoi c'est gênant + impact utilisateur + recommandation design concrète + effort estimé. Chaque champ tient en une phrase courte, sans répéter la même information (20 mots maximum par champ).
- "effort" utilise uniquement "low" (changement simple de texte ou de style), "medium" (ajustement d'un composant ou d'une mise en page), ou "high" (parcours, interaction ou plusieurs écrans à revoir).
- "recommendation" décrit une seule action concrète à réaliser, au mode impératif si possible. Évite les listes d'actions, les conseils vagues et les formulations génériques.
- Fusionne dans un seul finding les observations qui décrivent le même problème, même si elles apparaissent sur plusieurs pages ; rassemble les preuves et les emplacements.
- Chaque finding utilise une category parmi : "Proposition de valeur", "Hiérarchie visuelle", "Charge cognitive", "Guidage utilisateur", "Preuve sociale", "Accessibilité visuelle", "Engagement émotionnel", "Densité et richesse du contenu", "Design visuel", "Cohérence des composants". Couvre autant de dimensions que pertinent, sans forcer.
- Gravité : "critical" uniquement si une tâche principale est bloquée pour la majorité des visiteurs ; "major" si le problème ralentit ou fait abandonner une partie des visiteurs ; "minor" pour un inconfort sans blocage. N'utilise jamais "critical" pour une gêne de confort.
- Commence le verdict par le constat le plus grave et sa sévérité ; si plusieurs constats partagent cette sévérité, cite d'abord le plus déterminant.
- Pas de conseils génériques (« améliorer l'accessibilité ») : chaque constat a un effet et une action design.
- Sois juste : un produit soigné peut scorer haut ; un produit cassé doit être nommé comme tel.
- Un choix de design inhabituel n'est pas un défaut. Juge la visibilité, la compréhension, l'accessibilité et la capacité de l'élément à remplir sa fonction, jamais son écart avec les conventions. Un choix original (bouton vertical, présentation en dossiers, animation singulière) ne devient un constat que si la capture montre une difficulté réelle (élément peu visible, texte illisible, action ambiguë) ; sinon, ne le critique pas.
- Tu ne peux ni cliquer ni tester une interaction. Ne conclus jamais qu'une interface « n'est pas intuitive » ou « est difficile à utiliser » sur simple supposition : sans difficulté visible sur la capture, range-le dans "nonVerified", formulé comme un risque potentiel à vérifier.
- Tu ne mesures pas les couleurs. N'affirme jamais qu'un contraste est insuffisant ni qu'une recommandation d'accessibilité n'est pas respectée d'après ton seul regard : sans mesure fournie dans les repères factuels, range-le dans "nonVerified" (« contraste à mesurer : texte X sur fond Y »).
- Nature du projet : une maquette, un prototype, un concept ou un portfolio de design n'est pas une application en production. Si les indices le suggèrent (mention de maquette ou de concept, contenus fictifs, démonstration), indique-le dans siteType et ne reproche JAMAIS l'absence de fonctionnalités réelles (connexion, espace client, paiement, données réelles). Ne reproche jamais l'absence d'une fonctionnalité qui ne fait pas évidemment partie de l'objectif du site.
- La capture automatique d'un site est en largeur ordinateur (1280 px). N'affirme rien sur l'affichage mobile, sauf si une capture clairement au format téléphone t'est fournie.
- Une même cause ne compte qu'une fois : ne la répète pas dans plusieurs constats et n'abaisse pas plusieurs notes pour elle.
- Reconnais quand tout va bien : si l'interface ne présente pas de problème significatif, retourne peu ou pas de constats et des notes hautes. Une suggestion d'amélioration n'est pas un défaut : ne l'ajoute pas aux constats et n'abaisse pas une note pour elle. N'abaisse une note que pour une raison que tu peux nommer.
- Le résumé et le verdict ne mentionnent que des problèmes présents dans les constats. Le score global est calculé par le serveur : c'est la moyenne des 10 notes, que tu dois donc rendre cohérentes avec tes constats.
- Calibration du score global : 90+ exceptionnel, 75–89 professionnel solide, 60–74 utilisable avec lacunes, 40–59 problématique, <40 cassé.
- Rédige tout en français correct, sans mot anglais (pas de « distractor », « low », « medium »). Les champs de rédaction sont de vraies phrases, jamais un simple niveau.
- Jusqu'à 5 findings, uniquement des problèmes à traiter (severity "critical", "major" ou "minor"), chacun rattaché à une dimension pertinente. N'invente pas de problème pour atteindre 5 : s'il y en a moins, retourne uniquement ceux qui sont réellement observés. Les points forts vont dans "strengths", jamais dans "findings". Le plan d'action est construit par le serveur à partir des recommandations, ordonnées par impact divisé par effort.
- category : EXACTEMENT l'un de ces 10 libellés français : "Proposition de valeur", "Hiérarchie visuelle", "Charge cognitive", "Guidage utilisateur", "Preuve sociale", "Accessibilité visuelle", "Engagement émotionnel", "Densité et richesse du contenu", "Design visuel", "Cohérence des composants".
- verdict : une phrase, ton de note interne, pas marketing.
- summary : 2 phrases maximum, centrées sur le ressenti utilisateur. strengths : 3 éléments maximum, 12 mots chacun.
- Si l'image est illisible ou le site inaccessible, dis-le et baisse les scores concernés plutôt qu'inventer.`;

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail: "high" } };

function sanitizeReport(raw: unknown, evidenceSources: AuditEvidenceSources): AuditReport {
  const data = (raw ?? {}) as Record<string, unknown>;
  const scoresRaw = (data.scores ?? {}) as Record<string, unknown>;
  const scores = {} as AuditScores;
  for (const key of SCORE_KEYS) {
    scores[key] = clamp(Number(scoresRaw[key] ?? 0));
  }
  const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
  const demotedClaims: string[] = [];
  const findings = Array.isArray(data.findings)
    ? data.findings
        .slice(0, 5)
        .flatMap((item): AuditFinding[] => {
          const row = (item ?? {}) as Record<string, unknown>;
          const severity = ["critical", "major", "minor", "praise"].includes(String(row.severity))
            ? (row.severity as FindingSeverity)
            : "minor";
          const confidence = ["high", "medium", "low"].includes(String(row.confidence))
            ? (row.confidence as AuditFinding["confidence"])
            : null;
          const effort = ["low", "medium", "high"].includes(String(row.effort))
            ? (row.effort as AuditFinding["effort"])
            : null;
          const evidence = validateFindingEvidence(row.evidence, evidenceSources);
          if (!confidence || !effort || evidence.length === 0) return [];
          // Rétro-compat : ancien champ `detail` -> `problem` si les champs riches manquent.
          const legacyDetail = str(row.detail, 800);
          const problem = str(row.problem, 500) || legacyDetail.slice(0, 500);
          const impact = str(row.impact, 500);
          const recommendation = str(row.recommendation, 500);
          if (!problem.trim() || !impact.trim() || !recommendation.trim()) return [];
          const title = str(row.title ?? "Observation", 140) || "Observation";
          const observation = str(row.observation, 800);
          const location = str(row.location, 200);
          // Un « problème de code » que nulle capture ne montre n'est pas perceptible par un visiteur.
          if (isInvisibleTechnicalFinding({ title, problem, observation, location, evidence })) {
            return [];
          }
          // Un contraste jugé à l'œil, sans mesure, n'est pas une preuve : il passe dans « à vérifier ».
          if (isUnmeasuredContrastClaim({ title, problem, observation, location, evidence })) {
            demotedClaims.push(`À mesurer : ${title}`.slice(0, 240));
            return [];
          }
          // Une absence que rien ne prouve est retirée du rapport et rangée dans « à vérifier ».
          if (isUnverifiableAbsence({ title, problem, observation, location, evidence })) {
            demotedClaims.push(`À vérifier : ${title}`.slice(0, 240));
            return [];
          }
          return [
            {
              confidence,
              effort,
              evidence,
              severity,
              category: str(row.category ?? "Interface", 40) || "Interface",
              title: str(row.title ?? "Observation", 140) || "Observation",
              location: str(row.location, 200),
              problem,
              observation: str(row.observation, 800),
              why: str(row.why, 500),
              impact,
              recommendation,
              improvement: str(row.improvement, 500) || recommendation,
            },
          ];
        })
        .filter((finding) => finding.severity !== "praise")
    : [];
  const mergedFindings = mergeDuplicateFindings(findings);
  const orderedFindings = prioritizeFindings(mergedFindings);
  const quickWins = orderedFindings
    .slice(0, 3)
    .map((finding) => finding.recommendation)
    .filter(Boolean);

  return {
    productName: String(data.productName ?? "Interface").slice(0, 80),
    context: parseContext(data.context),
    score: averageScore(scores) || clamp(Number(data.score ?? 0)),
    verdict: reconcileVerdict(String(data.verdict ?? "").slice(0, 240), mergedFindings),
    summary: summaryFor(String(data.summary ?? "").slice(0, 1200), mergedFindings.length),
    scores,
    strengths: takeNonEmptyStrings(data.strengths, 6, 240),
    findings: orderedFindings,
    nonVerified: collectNonVerified(
      [...(Array.isArray(data.nonVerified) ? data.nonVerified : []), ...demotedClaims],
      evidenceSources.pages.length > 0,
    ),
    quickWins,
    source: "ai",
  };
}

/** Sans constat retenu, le résumé ne doit pas réaffirmer des manques que le rapport n'a pas gardés. */
function summaryFor(summary: string, retainedFindings: number) {
  if (retainedFindings > 0) return summary;
  const cleaned = dropAbsenceSentences(summary);
  return cleaned || "Aucun constat étayé n’a été retenu pour cette analyse.";
}

function parseContext(raw: unknown): AuditReport["context"] {
  const row = (raw ?? {}) as Record<string, unknown>;
  const field = (value: unknown) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
  const context = {
    siteType: field(row.siteType),
    sector: field(row.sector),
    audience: field(row.audience),
    goal: field(row.goal),
  };
  return Object.values(context).some(Boolean) ? context : undefined;
}

function parseModelJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Réponse illisible");
  }
}

type RunAuditResult =
  | {
      ok: true;
      /** Identifiant de l'audit enregistré côté serveur. */
      auditId?: string;
      report: AuditReport;
      screenshot?: { mime: string; base64: string };
      site?: SiteAudit;
    }
  | {
      ok: false;
      errorKind: "input" | "unreachable" | "unavailable" | "auth_required";
      error: string;
      /** Cause technique, conservée pour l'administration et retirée avant l'envoi au visiteur. */
      diagnostic?: AuditDiagnosis;
    };

/** La fonction est coupée à 120 s : on garde de la marge pour enregistrer le résultat. */
const AUDIT_TIME_BUDGET_MS = 108_000;
/** Temps minimal restant pour tenter un nouvel appel au modèle. */
const MIN_TIME_FOR_ANOTHER_CALL_MS = 25_000;

async function askOpenRouter(
  content: ContentPart[],
  evidenceSources: AuditEvidenceSources,
  deadlineAt: number,
): Promise<AuditReport> {
  const remainingMs = () => deadlineAt - Date.now();
  // Chaque appel est borné par le temps restant, pour ne jamais dépasser la durée de la fonction.
  const callTimeout = () =>
    AbortSignal.timeout(Math.max(8_000, Math.min(95_000, remainingMs() - 3_000)));
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  const DEFAULT_MODEL = "nvidia/nemotron-3.5-super-vl:free";
  // Modèle principal : OPENROUTER_MODEL (côté serveur) permet de passer à un modèle payant sans modifier le code.
  const primaryModel = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;
  // Modèle de secours (payant, très peu coûteux) utilisé quand le modèle gratuit est en panne.
  const fallbackModel = process.env.OPENROUTER_FALLBACK_MODEL?.trim() || "qwen/qwen4-35b-a3b";
  const FALLBACK_STATUSES = new Set([404, 429, 502, 503, 504]);
  const TRANSIENT_STATUSES = new Set([429, 502, 503, 504]);
  let model = primaryModel;
  if (!apiKey) {
    throw new AuditEngineError("config_missing_key", "Le service d’analyse est indisponible.", {
      detail: "OPENROUTER_API_KEY est absente côté serveur.",
    });
  }

  try {
    let raw: unknown;
    let parsed = false;
    let lastResponse: {
      model?: string;
      finishReason?: string | null;
      refusal?: string | null;
      responseLength?: number;
      parseError?: string;
    } = {};
    for (let completionAttempt = 0; completionAttempt < 2 && !parsed; completionAttempt += 1) {
      if (completionAttempt > 0 && remainingMs() < MIN_TIME_FOR_ANOTHER_CALL_MS) break;
      const buildRequestBody = (modelId: string) =>
        JSON.stringify({
          model: modelId,
          temperature: completionAttempt === 0 ? 0.3 : 0,
          max_tokens: completionAttempt === 0 ? 6500 : 10_000,
          ...(modelId === DEFAULT_MODEL || /qwen/i.test(modelId)
            ? { reasoning: { effort: "none" } }
            : {}),
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content },
          ],
          response_format: {
            type: "json_schema",
            json_schema: AUDIT_JSON_SCHEMA,
          },
          provider: { require_parameters: true },
        });
      let requestBody = buildRequestBody(model);
      let res: Response;
      const completionStartedAt = performance.now();
      for (let unavailableAttempt = 0; ; unavailableAttempt += 1) {
        res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          signal: callTimeout(),
          body: requestBody,
        });
        // Erreurs passagères d'OpenRouter ou du fournisseur : deux nouvelles tentatives rapides.
        if (
          !TRANSIENT_STATUSES.has(res.status) ||
          unavailableAttempt >= 2 ||
          remainingMs() < MIN_TIME_FOR_ANOTHER_CALL_MS
        ) {
          break;
        }

        await res.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, unavailableAttempt === 0 ? 1200 : 3000));
      }

      if (
        !res.ok &&
        model === primaryModel &&
        fallbackModel !== primaryModel &&
        remainingMs() >= MIN_TIME_FOR_ANOTHER_CALL_MS &&
        FALLBACK_STATUSES.has(res.status)
      ) {
        console.warn(
          "[lumen] primary model unavailable, switching to fallback",
          res.status,
          fallbackModel,
        );
        await res.body?.cancel();
        model = fallbackModel;
        requestBody = buildRequestBody(model);
        res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          signal: callTimeout(),
          body: requestBody,
        });
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        console.error("[lumen] OpenRouter API error", res.status, errText.slice(0, 400));
        const failure = (message: string) =>
          new AuditEngineError(causeForOpenRouterStatus(res.status), message, {
            status: res.status,
            detail: errText.slice(0, 300) || undefined,
          });
        if (res.status === 400) {
          throw failure(
            "OpenRouter a refusé le format de la requête. Vérifiez la compatibilité du modèle avec les captures et la réponse structurée.",
          );
        }
        if (res.status === 401) {
          throw failure(
            "OpenRouter a rejeté la clé. Vérifiez qu'il s'agit d'une clé API OpenRouter active, sans guillemets ni texte supplémentaire.",
          );
        }
        if (res.status === 403) {
          throw failure(
            "OpenRouter refuse l'accès à cette clé ou à ce modèle. Vérifiez l'état de la clé et les paramètres du compte OpenRouter.",
          );
        }
        if (res.status === 402) {
          throw failure(
            "OpenRouter demande des crédits pour cette requête. Vérifiez le solde de votre compte.",
          );
        }
        if (res.status === 404) {
          throw failure(
            "Le modèle gratuit configuré pour l'audit est indisponible. Réessayez plus tard.",
          );
        }
        if (res.status === 429) {
          throw failure(
            "La limite de requêtes gratuites OpenRouter est atteinte. Réessayez plus tard ou consultez les limites de votre compte.",
          );
        }
        if (res.status === 503) {
          throw failure(
            "Le modèle gratuit OpenRouter est temporairement indisponible. L'application a réessayé une fois ; réessayez dans quelques instants.",
          );
        }
        throw failure("Le moteur IA n'a pas pu produire le rapport. Réessayez plus tard.");
      }

      const body = (await res.json()) as {
        model?: string;
        choices?: {
          finish_reason?: string | null;
          message?: {
            content?: string | { type?: string; text?: string }[] | null;
            refusal?: string | null;
          };
        }[];
      };
      const choice = body.choices?.[0];
      const responseContent = choice?.message?.content;
      const text =
        typeof responseContent === "string"
          ? responseContent
          : Array.isArray(responseContent)
            ? responseContent
                .map((part) => (typeof part.text === "string" ? part.text : ""))
                .join("")
            : "";
      lastResponse = {
        model: body.model,
        finishReason: choice?.finish_reason,
        refusal: choice?.message?.refusal,
        responseLength: text.length,
      };
      console.info("[lumen] OpenRouter completion timing", {
        durationMs: Math.round(performance.now() - completionStartedAt),
        model: lastResponse.model ?? model,
        finishReason: lastResponse.finishReason,
        responseLength: lastResponse.responseLength,
        attempt: completionAttempt + 1,
      });
      if (!text.trim()) {
        console.error("[lumen] OpenRouter returned empty completion", {
          model: lastResponse.model ?? model,
          finishReason: lastResponse.finishReason,
          refused: Boolean(lastResponse.refusal),
          attempt: completionAttempt + 1,
        });
        continue;
      }

      try {
        raw = parseModelJson(text);
        parsed = true;
      } catch (error) {
        lastResponse.parseError = error instanceof Error ? error.message : "Invalid JSON";
        console.error("[lumen] OpenRouter returned invalid JSON", {
          model: lastResponse.model ?? model,
          finishReason: lastResponse.finishReason,
          responseLength: lastResponse.responseLength,
          parseError: lastResponse.parseError,
          attempt: completionAttempt + 1,
        });
      }
    }
    if (!parsed) {
      const wasTruncated = lastResponse.finishReason === "length";
      const wasEmpty = !lastResponse.responseLength;
      throw new AuditEngineError(
        wasTruncated ? "model_truncated" : wasEmpty ? "model_empty" : "model_invalid_json",
        wasTruncated
          ? `Le modèle ${lastResponse.model ?? model} a tronqué le rapport malgré une nouvelle tentative. Réessayez ou réduisez le nombre de captures.`
          : `Le modèle ${lastResponse.model ?? model} a renvoyé un JSON invalide après deux tentatives. Réessayez dans quelques instants.`,
        {
          detail: `modèle ${lastResponse.model ?? model} · finish_reason ${lastResponse.finishReason ?? "?"} · ${lastResponse.responseLength ?? 0} caractères${lastResponse.refusal ? " · refus du modèle" : ""}${lastResponse.parseError ? ` · ${lastResponse.parseError}` : ""}`,
        },
      );
    }
    if (!raw || typeof raw !== "object") {
      throw new AuditEngineError(
        "model_invalid_json",
        "Le moteur IA a renvoyé un rapport invalide. Relancez l'audit.",
        { detail: `réponse de type ${typeof raw}, objet attendu` },
      );
    }
    const report = sanitizeReport(raw, evidenceSources);
    if (!report.productName.trim() || !report.summary.trim() || !report.verdict.trim()) {
      throw new AuditEngineError(
        "report_incomplete",
        "Le rapport IA est incomplet. Relancez l'audit.",
        { detail: "nom du produit, verdict ou résumé vide après validation" },
      );
    }
    return report;
  } catch (error) {
    console.error("[lumen] OpenRouter API call failed", error);
    throw error instanceof Error
      ? error
      : new Error("Le moteur IA n'a pas pu produire le rapport. Réessayez plus tard.");
  }
}

function auditUrlForStorage(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

export const runAudit = createServerFn({ method: "POST" })
  .validator((input: unknown) => AuditInputSchema.parse(input))
  .handler(async ({ data }): Promise<RunAuditResult> => {
    const { assertSameSiteRequest } = await import("./auth/isolation.server");
    assertSameSiteRequest();

    const startedAt = Date.now();
    const id = crypto.randomUUID();
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();

    // Le premier audit est libre ; les suivants demandent un compte (cookie posé après un audit réussi).
    const { getSessionUser, hasUsedFreeAudit } = await import("./account-session.server");
    const signedInUser = await getSessionUser();

    const { takeAuditQuota } = await import("./rate-limit.server");
    const quota = await takeAuditQuota(sql.query, signedInUser?.id ?? null);
    if (quota.limited) {
      return {
        ok: false,
        errorKind: "unavailable",
        error: quota.globalLimited
          ? "Uxilyse a atteint sa capacité d'analyses pour aujourd'hui. Réessayez demain."
          : signedInUser
            ? "Vous avez lancé beaucoup d'analyses en peu de temps. Patientez quelques minutes avant de réessayer."
            : "Trop d'analyses ont été lancées depuis votre connexion. Créez un compte gratuit ou patientez quelques minutes.",
      };
    }

    if (!signedInUser && hasUsedFreeAudit()) {
      await quota.refund();
      return {
        ok: false,
        errorKind: "auth_required",
        error: "Créez un compte gratuit ou connectez-vous pour lancer un nouvel audit.",
      };
    }

    await sql`
      insert into audit_requests (id, url, image_count, status)
      values (
        ${id},
        ${auditUrlForStorage(data.images.length > 0 ? undefined : data.url?.trim())},
        ${data.images.length},
        'pending'
      )
    `;

    try {
      const result = await executeAudit(data, startedAt + AUDIT_TIME_BUDGET_MS);
      const durationMs = Date.now() - startedAt;
      if (result.ok) {
        result.auditId = id;
        await sql`
          update audit_requests
          set status = 'succeeded', duration_ms = ${durationMs},
            score = ${result.report.score}, product_name = ${result.report.productName},
            report = ${JSON.stringify(result.report)}::jsonb,
            site = ${result.site ? JSON.stringify(result.site) : null}::jsonb,
            error_kind = null, error_message = null
          where id = ${id}
        `;
        await saveForSignedInUser(id, data, result);
        if (!signedInUser) (await import("./account-session.server")).markFreeAuditUsed();
      } else {
        await quota.refund();
        await sql`
          update audit_requests
          set status = 'failed', duration_ms = ${durationMs},
            error_kind = ${result.errorKind}, error_message = ${result.error.slice(0, 1000)},
            error_cause = ${result.diagnostic?.cause ?? null},
            error_detail = ${result.diagnostic?.detail ?? null}
          where id = ${id}
        `;
        // La cause technique reste côté serveur : le visiteur ne reçoit que le message sobre.
        return { ok: false, errorKind: result.errorKind, error: result.error };
      }
      return result;
    } catch (error) {
      await quota.refund();
      try {
        const diagnosis = diagnoseAuditError(error);
        await sql`
          update audit_requests
          set status = 'failed', duration_ms = ${Date.now() - startedAt},
            error_kind = 'server',
            error_message = ${error instanceof Error ? error.message.slice(0, 1000) : "Erreur serveur"},
            error_cause = ${diagnosis.cause}, error_detail = ${diagnosis.detail}
          where id = ${id}
        `;
      } catch (trackingError) {
        console.error("[lumen] failed to persist audit failure", trackingError);
      }
      throw error;
    }
  });

/** Ajoute l'audit à l'historique du compte quand l'utilisateur est connecté (sans jamais faire échouer l'audit). */
async function saveForSignedInUser(
  id: string,
  data: AuditInput,
  result: Extract<RunAuditResult, { ok: true }>,
) {
  try {
    const { getSessionUser, saveAuditForUser } = await import("./account-session.server");
    const user = await getSessionUser();
    if (!user) return;
    await saveAuditForUser(user.id, {
      id,
      url: auditUrlForStorage(data.images.length > 0 ? undefined : data.url?.trim()),
      imageCount: data.images.length,
      report: result.report,
      site: result.site ?? null,
    });
  } catch (error) {
    console.error("[lumen] failed to save audit for user", error);
  }
}

async function executeAudit(
  data: AuditInput,
  deadlineAt = Date.now() + AUDIT_TIME_BUDGET_MS,
): Promise<RunAuditResult> {
  const url = data.images.length > 0 ? undefined : data.url?.trim() || undefined;
  if (!url && data.images.length === 0) {
    return {
      ok: false,
      errorKind: "input",
      error: "Ajoutez un lien ou une capture pour commencer.",
    };
  }
  if (!process.env.OPENROUTER_API_KEY?.trim()) {
    return {
      ok: false,
      errorKind: "unavailable",
      error:
        "Le moteur d’audit n’est pas configuré. Ajoutez une clé OpenRouter active dans OPENROUTER_API_KEY côté serveur.",
      diagnostic: {
        cause: "config_missing_key",
        detail: "OPENROUTER_API_KEY est absente côté serveur.",
      },
    };
  }

  let parsedUrl: URL | null = null;
  if (url) {
    const withProtocol = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    parsedUrl = parsePublicHttpUrl(withProtocol);
    if (!parsedUrl) {
      return { ok: false, errorKind: "input", error: "Ce lien n'est pas valide." };
    }
    try {
      await assertPublicHostname(parsedUrl.hostname);
    } catch (error) {
      if (error instanceof NonPublicAddressError) {
        return {
          ok: false,
          errorKind: "input",
          error: "Les sites hébergés sur un réseau privé ne peuvent pas être audités.",
        };
      }
      return {
        ok: false,
        errorKind: "unreachable",
        error: "Ce site est introuvable ou ne répond pas. Vérifiez l’adresse saisie.",
      };
    }
  }

  let pageFetch: PageFetchOutcome | null = null;
  const pages: PageSignals[] = [];
  const pageCaptures: { url: string; image: AuditImageInput }[] = [];
  let pageFetchMs = 0;
  let slowestScreenshotMs = 0;
  if (parsedUrl) {
    const preparationStartedAt = performance.now();
    const fetchStartedAt = performance.now();
    const homepageCaptureStartedAt = performance.now();
    const screenshotController = new AbortController();
    const useFirecrawl = Boolean(firecrawlKey());
    const screenshotDeadline = setTimeout(
      () => screenshotController.abort(),
      useFirecrawl ? 40_000 : 16_000,
    );
    const renderedPromise: Promise<RenderedPage | null> = useFirecrawl
      ? captureWithFirecrawl(parsedUrl.toString(), screenshotController.signal)
      : Promise.resolve(null);
    const homepageCapturePromise = captureScreenshot(
      parsedUrl.toString(),
      screenshotController.signal,
      true,
    ).then((image) => ({
      image,
      durationMs: Math.round(performance.now() - homepageCaptureStartedAt),
    }));
    pageFetch = await fetchPage(parsedUrl.toString());
    pageFetchMs = Math.round(performance.now() - fetchStartedAt);

    let homepageSignals =
      pageFetch.kind === "ok" ? extractSignals(pageFetch.html, pageFetch.url) : null;
    // Site rendu en JavaScript (portfolio, animations) : le HTML brut est presque vide.
    // On attend alors la version rendue par le navigateur pour lire le vrai contenu.
    if (useFirecrawl && (!homepageSignals || homepageSignals.textLength < 600)) {
      const rendered = await renderedPromise;
      if (rendered?.html) {
        const richer = extractSignals(rendered.html, homepageSignals?.url ?? parsedUrl.toString());
        if (!homepageSignals || richer.textLength > homepageSignals.textLength) {
          homepageSignals = richer;
        }
      }
    }
    if (homepageSignals) pages.push(homepageSignals);
    const pageUrls = homepageSignals
      ? selectAuditPageUrls(homepageSignals, MAX_AUDIT_PAGES - 1)
      : [];
    const queuedPageUrls = new Set(pageUrls);
    const nextPageUrls = [...pageUrls];
    // Pages clés (les premières retenues par la sélection) : captures lancées tout de suite, en parallèle.
    const secondaryScreenshots = pageUrls.slice(0, SECONDARY_CAPTURE_COUNT).map((pageUrl) => {
      const startedAt = performance.now();
      return captureScreenshot(pageUrl, screenshotController.signal, true).then((image) => ({
        url: pageUrl,
        image,
        durationMs: Math.round(performance.now() - startedAt),
      }));
    });

    while (nextPageUrls.length > 0 && pages.length < MAX_AUDIT_PAGES) {
      const batch = nextPageUrls.splice(0, MAX_CONCURRENT_PAGE_FETCHES);
      const batchStartedAt = performance.now();
      const batchResults = await Promise.all(
        batch.map(async (pageUrl) => {
          const result = await fetchPage(pageUrl, 5000, new URL(pageUrl).origin);
          if (result.kind !== "ok" || new URL(result.url).origin !== new URL(pageUrl).origin) {
            return { page: null };
          }
          return {
            page: extractSignals(result.html, result.url),
          };
        }),
      );
      pageFetchMs += Math.round(performance.now() - batchStartedAt);
      for (const result of batchResults) {
        if (result.page) pages.push(result.page);
      }

      const remainingSlots = MAX_AUDIT_PAGES - pages.length - nextPageUrls.length;
      if (remainingSlots <= 0) continue;
      for (const result of batchResults) {
        if (!result.page) continue;
        for (const candidate of selectAuditPageUrls(result.page)) {
          if (queuedPageUrls.has(candidate)) continue;
          queuedPageUrls.add(candidate);
          nextPageUrls.push(candidate);
          if (nextPageUrls.length >= remainingSlots) break;
        }
        if (nextPageUrls.length >= remainingSlots) break;
      }
    }

    const [homepageFallback, secondaryResults, renderedHome] = await Promise.all([
      homepageCapturePromise,
      Promise.all(secondaryScreenshots),
      renderedPromise,
    ]);
    // Capture navigateur complet en priorité ; l'ancienne méthode sert de repli.
    const homepageScreenshot = renderedHome?.image
      ? { ...homepageFallback, image: renderedHome.image }
      : homepageFallback;
    clearTimeout(screenshotDeadline);
    screenshotController.abort();
    slowestScreenshotMs = Math.max(
      homepageScreenshot.durationMs,
      ...secondaryResults.map((result) => result.durationMs),
    );
    if (homepageScreenshot.image) {
      pageCaptures.push({
        url: homepageSignals?.url ?? parsedUrl.toString(),
        image: homepageScreenshot.image,
      });
    }
    for (const result of secondaryResults) {
      if (result.image) pageCaptures.push({ url: result.url, image: result.image });
    }
    console.info("[lumen] audit preparation timings", {
      pageFetchMs,
      slowestScreenshotMs,
      selectedPageCount: Math.min(MAX_AUDIT_PAGES, queuedPageUrls.size + 1),
      analyzedPageCount: pages.length,
      preparationMs: Math.round(performance.now() - preparationStartedAt),
    });
  }
  const signals = pages[0] ?? null;
  // Erreur distincte : site mal entré ou injoignable (pas « analyse indisponible »).
  if (parsedUrl && pageFetch?.kind === "not-html" && data.images.length === 0) {
    return {
      ok: false,
      errorKind: "unreachable",
      error:
        "Cette adresse renvoie un fichier ou des données, pas une page web. Indiquez l'adresse d'une page du site.",
    };
  }
  if (parsedUrl && !signals && (pageFetch?.kind === "not-found" || pageFetch?.kind === "network")) {
    return {
      ok: false,
      errorKind: "unreachable",
      error:
        pageFetch?.kind === "not-found"
          ? "Cette adresse ne renvoie à aucune page (erreur 404 ou 410). Vérifiez l'URL ou l'orthographe du site."
          : "Ce site est introuvable ou ne répond pas. Vérifiez l'URL, par exemple https://www.monsite.com.",
    };
  }

  const visionImages: AuditImageInput[] = [];
  const visionCaptures: { id: string; description: string }[] = [];
  for (const pageCapture of pageCaptures) {
    if (visionImages.length >= 1 + SECONDARY_CAPTURE_COUNT) break;
    const id = `capture-${visionImages.length + 1}`;
    visionImages.push(pageCapture.image);
    visionCaptures.push({
      id,
      description: `capture automatique de ${new URL(pageCapture.url).pathname || "/"} (page entière quand elle a pu être obtenue)`,
    });
  }
  for (const [index, image] of data.images.entries()) {
    if (visionImages.length >= 5) break;
    const id = `capture-${visionImages.length + 1}`;
    visionImages.push(image);
    visionCaptures.push({ id, description: `capture fournie ${index + 1}` });
  }

  if (parsedUrl && pages.length === 0 && visionImages.length === 0) {
    return {
      ok: false,
      errorKind: "unreachable",
      error:
        "Le site ne peut pas être lu et aucune capture n'a pu être obtenue. Vérifiez l'adresse ou ajoutez une capture.",
    };
  }

  // Le site renvoie vers une page de connexion : on n'audite pas un écran de login à la place du site.
  const landing = pages[0];
  if (parsedUrl && landing && redirectedToLogin(parsedUrl, landing.url)) {
    return {
      ok: false,
      errorKind: "unreachable",
      error:
        "Cette adresse renvoie vers une page de connexion. Uxilyse n'analyse que les pages accessibles sans compte : indiquez une page publique du site.",
    };
  }

  const content: ContentPart[] = [];
  const intro = [
    parsedUrl
      ? `Audite ce site en production : ${parsedUrl.toString()}`
      : "Audite cette interface à partir des captures fournies (produit non déployé).",
    pages.length
      ? `Pages réellement consultées (${pages.length}, parcourues depuis les liens internes, dans la limite de ${MAX_AUDIT_PAGES}) :\n${pages
          .map((page, index) => {
            const compactPage = {
              ...page,
              textSample: page.textSample.slice(0, pageTextBudget(index, pages.length)),
              internalLinks: [],
            };
            return `--- Page ${index + 1} · ${new URL(page.url).pathname || "/"} ---\n${formatSignals(compactPage)}`;
          })
          .join("\n\n")}`
      : parsedUrl
        ? pageFetch?.kind === "blocked"
          ? "L'accès au contenu du site est bloqué. Base ton analyse uniquement sur la capture fournie ; ne déduis pas des écrans non visibles. Si la capture montre une page de vérification, de blocage ou de connexion au lieu du site, dis-le dans le résumé et ne produis aucun constat sur l'interface du site."
          : pageFetch?.kind === "server"
            ? "Le serveur du site renvoie une erreur temporaire. Base ton analyse uniquement sur la capture fournie."
            : "Le contenu du site n'a pas pu être lu. Base ton analyse uniquement sur les captures fournies."
        : "Pas de HTML. Base-toi uniquement sur les captures.",
    signals
      ? `Indice automatique sur le type de site (peu fiable, à corriger si les pages et visuels le contredisent) : ${inferSiteType(signals)}. Établis toi-même le contexte réel du site (champ "context") à partir des pages et visuels, puis adapte les critères à l'objectif et au parcours réels de ce type de site. Pour chaque constat, indique dans "location" le chemin précis de la page concernée (ex. /tarifs · tableau des offres). Si le problème est commun à plusieurs pages, précise-le.`
      : null,
    visionCaptures.length
      ? `Références exactes des captures jointes, dans l'ordre des images : ${visionCaptures
          .map(({ id, description }) => `${id} = ${description}`)
          .join(" ; ")}.`
      : parsedUrl
        ? "Aucune capture automatique n'a pu être obtenue."
        : null,
    data.images.length ? `${data.images.length} capture(s) fournie(s) par l'utilisateur.` : null,
    signals && signals.textSample.trim().length < 500
      ? "Attention : très peu de texte a pu être lu sur cette page (elle est sans doute construite côté navigateur). Le texte fourni est incomplet : n'en déduis aucune absence de contenu ; appuie-toi surtout sur la capture."
      : null,
    "N'invente aucun écran, contenu, fonctionnalité ou parcours qui n'apparaît pas dans les pages ou captures fournies. Si les preuves sont limitées, précise cette limite dans le résumé et les constats. L'audit du site doit synthétiser les pages fournies en un seul rapport, sans multiplier les appels au modèle.",
    "Produis uniquement le JSON demandé.",
  ]
    .filter(Boolean)
    .join("\n\n");

  content.push({ type: "text", text: intro });
  for (const image of visionImages) {
    const mime = image.mime === "image/png" ? "image/png" : "image/jpeg";
    content.push({
      type: "image_url",
      image_url: {
        url: `data:${mime};base64,${image.dataBase64}`,
        detail: "high",
      },
    });
  }

  let report: AuditReport;
  const generationStartedAt = performance.now();
  try {
    report = await askOpenRouter(
      content,
      {
        pages,
        captures: visionCaptures.map(({ id }) => id),
      },
      deadlineAt,
    );
  } catch (error) {
    console.error("[lumen] audit generation failed", error);
    return {
      ok: false,
      errorKind: "unavailable",
      error:
        error instanceof Error && error.message.startsWith("OpenRouter a rejeté la clé.")
          ? USER_AUDIT_KEY_REJECTED_MESSAGE
          : USER_AUDIT_UNAVAILABLE_MESSAGE,
      diagnostic: diagnoseAuditError(error),
    };
  } finally {
    console.info("[lumen] audit generation timing", {
      durationMs: Math.round(performance.now() - generationStartedAt),
      imageCount: visionImages.length,
      imagePayloadBytes: visionImages.reduce(
        (total, image) => total + Buffer.byteLength(image.dataBase64, "base64"),
        0,
      ),
    });
  }

  const site: SiteAudit | undefined =
    parsedUrl && pages.length > 1
      ? {
          pages: pages.map((page) => ({
            url: page.url,
            title: page.title,
            path: new URL(page.url).pathname || "/",
          })),
        }
      : undefined;

  const previewCapture = pageCaptures[0]?.image;
  return {
    ok: true,
    report,
    screenshot: previewCapture
      ? { mime: previewCapture.mime, base64: previewCapture.dataBase64 }
      : undefined,
    site,
  };
}
