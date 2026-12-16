export type PageSignals = {
  url: string;
  title: string;
  documentTitle: string;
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
  objectiveFacts: string[];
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
const MAX_OBJECTIVE_EXAMPLES = 12;

function readAttribute(element: string, name: string): string | null {
  const openingTag = element.match(/^<[^\s/>]+/)?.[0] ?? "";
  const attributes = element.slice(openingTag.length).replace(/\/?>\s*$/, "");
  const attributePattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of attributes.matchAll(attributePattern)) {
    if (match[1]?.toLowerCase() === name.toLowerCase()) {
      return (match[2] ?? match[3] ?? match[4] ?? "").trim();
    }
  }
  return null;
}

function attributeValue(element: string, name: string): string {
  return readAttribute(element, name) ?? "";
}

function plainText(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function describeElement(tag: string, attributes: string, index: number): string {
  const type = attributeValue(attributes, "type");
  const placeholder = attributeValue(attributes, "placeholder");
  if (placeholder) return `champ « ${placeholder} »`;
  if (tag === "textarea") return `zone de texte ${index + 1}`;
  if (tag === "select") return `menu de sélection ${index + 1}`;
  const typeNames: Record<string, string> = {
    email: "champ d’adresse e-mail",
    password: "champ de mot de passe",
    search: "champ de recherche",
    tel: "champ de téléphone",
    url: "champ d’adresse web",
  };
  return `${typeNames[type] ?? "champ de formulaire"} ${index + 1}`;
}

function extractObjectiveFacts(
  html: string,
  documentTitle: string,
  description: string,
  viewport: string,
  h1Count: number,
  images: RegExpMatchArray[],
): string[] {
  const imageAlt = images.map((match) => attributeValue(match[0], "alt"));
  const missingAlt = images.flatMap((match, index) =>
    readAttribute(match[0], "alt") !== null ? [] : [`image ${index + 1}`],
  );
  const emptyAlt = images.flatMap((match, index) =>
    readAttribute(match[0], "alt") === "" ? [`image ${index + 1}`] : [],
  );
  const allIds = new Set(
    [...html.matchAll(/<[a-z][^>]*>/gi)]
      .map((match) => attributeValue(match[0], "id"))
      .filter(Boolean),
  );

  const emptyLinks = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)].flatMap((match) => {
    const attributes = match[1] ?? "";
    const href = attributeValue(attributes, "href");
    const content = match[2] ?? "";
    const labelledBy = attributeValue(attributes, "aria-labelledby").split(/\s+/).filter(Boolean);
    const hasName =
      plainText(content).length > 0 ||
      Boolean(
        attributeValue(attributes, "aria-label") ||
        attributeValue(attributes, "title") ||
        (labelledBy.length > 0 && labelledBy.every((labelId) => allIds.has(labelId))) ||
        [...content.matchAll(/<img\b[^>]*>/gi)].some((image) => attributeValue(image[0], "alt")),
      );
    const path = href.split(/[?#]/, 1)[0] || "/";
    return href && !hasName ? [`lien sans intitulé clair vers "${path}"`] : [];
  });

  const explicitLabelIds = new Set(
    [...html.matchAll(/<label\b[^>]*>/gi)]
      .map((match) => attributeValue(match[0], "for"))
      .filter(Boolean),
  );
  const labelsContainingControls = [...html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label\s*>/gi)].map(
    (match) => match[0],
  );
  const controls = [...html.matchAll(/<(input|select|textarea)\b[^>]*>/gi)].filter((match) => {
    const type = attributeValue(match[0], "type").toLowerCase();
    return !["hidden", "submit", "button", "reset", "image"].includes(type);
  });
  const unlabeledControls = controls.flatMap((control, index) => {
    const tag = (control[1] ?? "").toLowerCase();
    const attributes = control[0] ?? "";
    const id = attributeValue(attributes, "id");
    const labelledBy = attributeValue(attributes, "aria-labelledby").split(/\s+/).filter(Boolean);
    const hasAccessibleLabel =
      Boolean(attributeValue(attributes, "aria-label")) ||
      (labelledBy.length > 0 && labelledBy.every((labelId) => allIds.has(labelId))) ||
      (id && explicitLabelIds.has(id)) ||
      labelsContainingControls.some((label) => label.includes(control[0] ?? ""));
    return hasAccessibleLabel ? [] : [describeElement(tag, attributes, index)];
  });

  const examples = (values: string[]) =>
    values.length ? values.slice(0, MAX_OBJECTIVE_EXAMPLES).join(", ") : "aucun";
  return [
    `Titre affiché par la page: ${documentTitle || "absent"}`,
    `Présentation courte de la page: ${description || "absente"}`,
    `Indication d’affichage adaptée aux mobiles détectée: ${viewport ? "oui" : "non"}`,
    `Titres principaux repérés: ${h1Count}`,
    `Images: ${images.length}; description textuelle manquante: ${missingAlt.length} (${examples(missingAlt)}); description volontairement vide: ${emptyAlt.length} (${examples(emptyAlt)})`,
    `Liens sans intitulé clair repérés: ${emptyLinks.length} (${examples(emptyLinks)})`,
    `Champs de formulaire: ${controls.length}; sans intitulé clair repéré: ${unlabeledControls.length} (${examples(unlabeledControls)})`,
    `Images avec description textuelle: ${imageAlt.filter(Boolean).length}`,
  ];
}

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
    `Repères factuels calculés automatiquement (à reformuler en langage utilisateur, sans mentionner la méthode technique):\n${signals.objectiveFacts.map((fact) => `- ${fact}`).join("\n")}`,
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
    plainText(match[2] ?? ""),
  );
  const h1Count = [...stripped.matchAll(/<h1\b/gi)].length;
  const images = [...stripped.matchAll(/<img\b[^>]*>/gi)];
  const imageAltCount = images.filter((match) => attributeValue(match[0], "alt")).length;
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
  const documentTitle = pick(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const description =
    [...stripped.matchAll(/<meta\b[^>]*>/gi)]
      .map((match) => match[0])
      .find((tag) => attributeValue(tag, "name").toLowerCase() === "description")
      ?.match(/(?:^|\s)content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
      ?.slice(1)
      .find(Boolean)
      ?.trim() ?? "";
  const viewport =
    [...stripped.matchAll(/<meta\b[^>]*>/gi)]
      .map((match) => match[0])
      .find((tag) => attributeValue(tag, "name").toLowerCase() === "viewport")
      ?.match(/(?:^|\s)content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
      ?.slice(1)
      .find(Boolean)
      ?.trim() ?? "";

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
      pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || documentTitle,
    documentTitle,
    description,
    lang: pick(/<html[^>]+lang=["']([^"']+)["']/i),
    viewport,
    headings: headings.filter(Boolean).slice(0, 16),
    h1Count,
    imageCount: images.length,
    imageAltCount,
    actions,
    textLength: textSample.length,
    textSample,
    internalLinks,
    objectiveFacts: extractObjectiveFacts(
      stripped,
      documentTitle,
      description,
      viewport,
      h1Count,
      images,
    ),
  };
}
