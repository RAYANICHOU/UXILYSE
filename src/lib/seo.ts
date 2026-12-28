/**
 * Balises de référencement communes : titre, description, URL canonique, Open Graph, Twitter.
 * Chaque route public appelle pageHead() dans son `head`. Pour changer de domaine principal,
 * modifier SITE_URL ici (et public/robots.txt, public/sitemap.xml).
 */
export const SITE_URL =
  (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/+$/, "") ||
  "https://www.uxilyse.com";

export const SITE_NAME = "Uxilyse";
const OG_IMAGE = `${SITE_URL}/og.jpg`;

type PageHeadOptions = {
  title: string;
  description: string;
  /** Chemin de la page, par exemple "/" ou "/designers". */
  path: string;
  /** Données structurées schema.org (objet JSON-LD) ajoutées à la page. */
  jsonLd?: Record<string, unknown>;
  /** "article" pour une page de contenu (guide, méthode) ; "website" par défaut. */
  type?: "website" | "article";
};

const OG_IMAGE_ALT = "Uxilyse : audit UX et UI d'un site ou d'une application";

export function pageHead({ title, description, path, jsonLd, type = "website" }: PageHeadOptions) {
  const url = `${SITE_URL}${path === "/" ? "" : path}`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { property: "og:type", content: type },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:locale", content: "fr_FR" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url || `${SITE_URL}/` },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: OG_IMAGE_ALT },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: OG_IMAGE },
      { name: "twitter:image:alt", content: OG_IMAGE_ALT },
    ],
    links: [{ rel: "canonical", href: url || `${SITE_URL}/` }],
    scripts: jsonLd ? [{ type: "application/ld+json", children: JSON.stringify(jsonLd) }] : [],
  };
}

/** Pages privées : à ne pas indexer. */
export const NOINDEX_META = [{ name: "robots", content: "noindex, nofollow" }];

/** Données structurées d'une page de contenu : article + fil d'Ariane, rattachés à l'organisation. */
export function articleJsonLd({
  title,
  description,
  path,
  modified,
}: {
  title: string;
  description: string;
  path: string;
  modified: string;
}) {
  const url = `${SITE_URL}${path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: title,
        description,
        inLanguage: "fr-FR",
        mainEntityOfPage: url,
        image: OG_IMAGE,
        dateModified: modified,
        author: { "@id": `${SITE_URL}/#organization` },
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: title, item: url },
        ],
      },
    ],
  };
}
