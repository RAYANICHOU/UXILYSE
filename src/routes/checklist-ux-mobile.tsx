import { createFileRoute } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { ArticlePage, ArticleSection } from "@/components/lumen/article-page";
import { articleJsonLd, pageHead } from "@/lib/seo";

const TITLE = "Checklist UX mobile : 24 points à vérifier sur votre site";
const DESCRIPTION =
  "Une liste pratique pour vérifier l’expérience mobile d’un site : lisibilité, zones de toucher, navigation, formulaires, vitesse perçue et accessibilité.";

export const Route = createFileRoute("/checklist-ux-mobile")({
  head: () =>
    pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: "/checklist-ux-mobile",
      type: "article",
      jsonLd: articleJsonLd({
        title: TITLE,
        description: DESCRIPTION,
        path: "/checklist-ux-mobile",
        modified: "2026-12-28",
      }),
    }),
  component: ChecklistPage,
});

const GROUPS: { title: string; items: string[] }[] = [
  {
    title: "Lisibilité",
    items: [
      "Le texte courant fait au moins 16 px et se lit sans zoomer.",
      "Le contraste du texte respecte le niveau AA des règles d’accessibilité WCAG : 4,5:1 pour le texte courant, 3:1 pour les grands titres.",
      "Les lignes de texte restent courtes : pas de pavé sur toute la largeur de l’écran.",
      "Aucun contenu n’oblige à faire défiler la page horizontalement.",
    ],
  },
  {
    title: "Zones de toucher",
    items: [
      "Les boutons et liens font au moins 44 × 44 px (Apple recommande 44, Google 48).",
      "Deux éléments cliquables voisins sont assez espacés pour ne pas les confondre.",
      "L’action principale est accessible au pouce, sans effort dans le bas ou le milieu de l’écran.",
      "Aucune information importante ne dépend d’un survol, qui n’existe pas au toucher.",
    ],
  },
  {
    title: "Navigation",
    items: [
      "Le menu tient en quelques entrées claires, sans sous-menus profonds.",
      "On voit toujours où l’on est et comment revenir en arrière.",
      "Le logo ramène à l’accueil.",
      "La recherche, si elle existe, est facile à trouver.",
    ],
  },
  {
    title: "Formulaires",
    items: [
      "Le clavier proposé correspond au champ : e-mail, téléphone, nombre.",
      "Les champs font au moins 16 px de police, sinon certains téléphones zooment automatiquement.",
      "Chaque champ a une étiquette visible, pas seulement un texte d’exemple qui disparaît.",
      "Les erreurs sont affichées près du champ concerné, avec une phrase qui explique quoi corriger.",
    ],
  },
  {
    title: "Vitesse perçue",
    items: [
      "Le contenu utile apparaît vite, avant les éléments décoratifs.",
      "Les images sont adaptées à la taille d’un téléphone, pas des fichiers de bureau.",
      "Un indicateur montre que quelque chose se charge, plutôt qu’un écran vide.",
      "Les animations ne bloquent pas l’accès au contenu.",
    ],
  },
  {
    title: "Accessibilité et confiance",
    items: [
      "Les images qui portent une information ont un texte alternatif.",
      "L’interface reste utilisable avec une taille de texte agrandie dans les réglages du téléphone.",
      "Les moyens de contact sont visibles, avec ceux que votre public utilise vraiment (e-mail, téléphone, messagerie).",
      "Les prix, délais et conditions importantes sont faciles à trouver.",
    ],
  },
];

function ChecklistPage() {
  return (
    <ArticlePage
      eyebrow="Guide pratique"
      updated="28 décembre 2026"
      title="Checklist UX mobile : 24 points à vérifier"
      related={[
        {
          to: "/audit-ux",
          label: "Audit UX : le guide",
          hint: "Définition, méthode et étapes d’un audit.",
        },
        {
          to: "/heuristiques-nielsen",
          label: "Les 10 heuristiques de Nielsen",
          hint: "Les règles de base de l’évaluation d’une interface.",
        },
      ]}
      intro="Sur un téléphone, les petits défauts coûtent cher : on lit vite, on touche avec le pouce, et on quitte au premier doute. Passez votre site en revue avec cette liste, depuis un vrai téléphone."
    >
      {GROUPS.map((group) => (
        <ArticleSection key={group.title} title={group.title}>
          <ul className="divide-y divide-line/60 border-y border-line/60">
            {group.items.map((item) => (
              <li key={item} className="flex gap-4 py-4 text-[1rem] leading-relaxed">
                <Check className="mt-1.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                <span className="text-muted">{item}</span>
              </li>
            ))}
          </ul>
        </ArticleSection>
      ))}
      <ArticleSection title="Comment s’en servir">
        <p>
          Testez depuis un vrai téléphone, en conditions réelles : connexion moyenne, une seule
          main. Notez chaque point qui échoue et traitez d’abord ceux qui bloquent une action
          importante (contact, achat, inscription).
        </p>
      </ArticleSection>
    </ArticlePage>
  );
}
