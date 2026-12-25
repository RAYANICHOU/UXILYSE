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
};

export function pageHead({ title, description, path, jsonLd }: PageHeadOptions) {
  const url = `${SITE_URL}${path === "/" ? "" : path}`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:locale", content: "fr_FR" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url || `${SITE_URL}/` },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: url || `${SITE_URL}/` }],
    scripts: jsonLd ? [{ type: "application/ld+json", children: JSON.stringify(jsonLd) }] : [],
  };
}

/** Pages privées : à ne pas indexer. */
export const NOINDEX_META = [{ name: "robots", content: "noindex, nofollow" }];
