export type PageSignals = {
  url: string;
  title: string;
  description: string;
  lang: string;
  viewport: string;
  headings: string[];
  h1Count: number;
  imageCount: number;
  imageAltCount: number;
  actions: string[];
  textLength: number;
  textSample: string;
  internalLinks: string[];
};

export type SiteType =
  | "e-commerce"
  | "marketplace"
  | "application web"
  | "site éditorial"
  | "portfolio"
  | "site institutionnel"
  | "logiciel SaaS"
  | "site de services"
  | "site de présentation";

const MAX_INTERNAL_LINKS_PER_PAGE = 500;

export function inferSiteType(signals: PageSignals): SiteType {
  const content = [
    signals.url,
    signals.title,
    signals.description,
    ...signals.headings,
    ...signals.actions,
    signals.textSample,
  ]
    .join(" ")
    .toLocaleLowerCase("fr");

  if (/marketplace|place de marché|vendeurs|vendeur|annonces/.test(content)) {
    return "marketplace";
  }
  if (/panier|ajouter au panier|boutique|livraison|commande|e-commerce|shopping/.test(content)) {
    return "e-commerce";
  }
  if (/tableau de bord|dashboard|connexion|se connecter|espace client|workspace/.test(content)) {
    return "application web";
  }
  if (/magazine|journal|actualité|actualités|blog|recettes|guide pratique/.test(content)) {
    return "site éditorial";
  }
  if (
    /portfolio|réalisations|mes projets|photographe|illustrateur|designer indépendant/.test(content)
  ) {
    return "portfolio";
  }
  if (/mairie|service public|collectivité|association|organisme public|université/.test(content)) {
    return "site institutionnel";
  }
  if (/saas|logiciel|plateforme|essai gratuit|abonnement|outil en ligne/.test(content)) {
    return "logiciel SaaS";
  }
  if (/agence|cabinet|consultation|devis|prendre rendez-vous|prestations/.test(content)) {
    return "site de services";
  }
  return "site de présentation";
}

export function formatSignals(signals: PageSignals) {
  return [
    `URL: ${signals.url}`,
    `Type de site estimé : ${inferSiteType(signals)}`,
    signals.lang ? `Langue: ${signals.lang}` : null,
    `Titre: ${signals.title || "(absent)"}`,
    signals.description ? `Description: ${signals.description}` : null,
    signals.headings.length ? `Titres visibles : ${signals.headings.join(" · ")}` : null,
    `Images : ${signals.imageCount}`,
    signals.actions.length
      ? `Actions proposées : ${signals.actions.slice(0, 12).join(" · ")}`
      : null,
    signals.internalLinks.length
      ? `Autres pages disponibles : ${signals.internalLinks.slice(0, 12).join(" · ")}`
      : null,
    `Contenu extrait : ${signals.textSample || "(vide)"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function selectAuditPageUrls(
  page: PageSignals,
  maxPages = Number.POSITIVE_INFINITY,
): string[] {
  if (maxPages <= 0) return [];
  const pageUrl = new URL(page.url);
  const seen = new Set([`${pageUrl.origin}${pageUrl.pathname.replace(/\/+$/, "") || "/"}`]);
  const candidates = page.internalLinks.flatMap((link, index) => {
    try {
      const url = new URL(link, pageUrl);
      if (
        url.origin !== pageUrl.origin ||
        (url.protocol !== "http:" && url.protocol !== "https:")
      ) {
        return [];
      }

      url.hash = "";
      url.search = "";
      url.pathname = url.pathname.replace(/\/{2,}/g, "/").replace(/\/+$/, "") || "/";
      const path = url.pathname.toLocaleLowerCase("fr");
      const normalized = `${url.origin}${url.pathname}`;
      if (
        seen.has(normalized) ||
        /\.(?:avif|css|gif|ico|jpe?g|js|pdf|png|svg|webp|woff2?)$/i.test(path) ||
        /\/(?:admin|author|cancel|cart|category|checkout|delete|login|logout|privacy|remove|search|tag|terms|unsubscribe|wp-admin|wp-json)(?:\/|$)/i.test(
          path,
        )
      ) {
        return [];
      }

      seen.add(normalized);
      const priority = /\/(?:pricing|price|tarifs?|plans?)(?:\/|$)/i.test(path)
        ? 5
        : /\/(?:product|produits?|features?|fonctionnalites|services?|solutions?)(?:\/|$)/i.test(
              path,
            )
          ? 4
          : /\/(?:about|a-propos|contact|faq|how-it-works|comment-ca-marche|portfolio|work)(?:\/|$)/i.test(
                path,
              )
            ? 3
            : 1;
      return [{ url: url.toString(), path, priority, index }];
    } catch {
      return [];
    }
  });

  return candidates
    .sort((a, b) => b.priority - a.priority || a.index - b.index)
    .slice(0, maxPages)
    .map((candidate) => candidate.url);
}

export function extractSignals(html: string, url: string): PageSignals {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");

  const pick = (re: RegExp) => {
    const match = stripped.match(re);
    return match?.[1]?.replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim() ?? "";
  };

  const headings = [...stripped.matchAll(/<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/gi)].map((match) =>
    (match[2] ?? "")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim(),
  );
  const h1Count = [...stripped.matchAll(/<h1\b/gi)].length;
  const images = [...stripped.matchAll(/<img\b[^>]*>/gi)];
  const imageAltCount = images.filter((match) => /alt\s*=\s*["'][^"']+/i.test(match[0])).length;
  const actions = [...stripped.matchAll(/<(?:button|a)[^>]*>([\s\S]*?)<\/(?:button|a)>/gi)]
    .map((match) =>
      (match[1] ?? "")
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .slice(0, 30);
  const textSample = stripped
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 5000);

  const baseUrl = new URL(url);
  const internalLinks: string[] = [];
  const seen = new Set<string>();
  for (const match of stripped.matchAll(/<a[^>]+href=["']([^"']+)["']/gi)) {
    if (internalLinks.length >= MAX_INTERNAL_LINKS_PER_PAGE) break;
    const href = (match[1] ?? "").trim();
    if (
      !href ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:") ||
      href.startsWith("javascript:")
    ) {
      continue;
    }
    try {
      const absolute = new URL(href, baseUrl);
      if (absolute.origin === baseUrl.origin && !seen.has(absolute.pathname)) {
        absolute.hash = "";
        absolute.search = "";
        absolute.pathname = absolute.pathname.replace(/\/{2,}/g, "/").replace(/\/+$/, "") || "/";
        seen.add(absolute.pathname);
        internalLinks.push(absolute.toString());
      }
    } catch {
      continue;
    }
  }

  return {
    url,
    title:
      pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      pick(/<title[^>]*>([\s\S]*?)<\/title>/i),
    description: pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i),
    lang: pick(/<html[^>]+lang=["']([^"']+)["']/i),
    viewport: pick(/<meta[^>]+name=["']viewport["'][^>]+content=["']([^"']+)["']/i),
    headings: headings.filter(Boolean).slice(0, 16),
    h1Count,
    imageCount: images.length,
    imageAltCount,
    actions,
    textLength: textSample.length,
    textSample,
    internalLinks,
  };
}
