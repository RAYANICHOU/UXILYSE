import { createFileRoute, Link } from "@tanstack/react-router";
import { ArticlePage, ArticleSection } from "@/components/lumen/article-page";
import { articleJsonLd, pageHead } from "@/lib/seo";

const TITLE = "Les 10 heuristiques de Nielsen expliquées, avec des exemples";
const DESCRIPTION =
  "Les dix principes d’évaluation d’une interface formulés par Jakob Nielsen : explication simple de chacun et exemple concret, pour auditer un site ou une application.";

export const Route = createFileRoute("/heuristiques-nielsen")({
  head: () =>
    pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: "/heuristiques-nielsen",
      type: "article",
      jsonLd: articleJsonLd({
        title: TITLE,
        description: DESCRIPTION,
        path: "/heuristiques-nielsen",
        modified: "2026-12-28",
      }),
    }),
  component: HeuristicsPage,
});

const HEURISTICS: { name: string; text: string; example: string }[] = [
  {
    name: "Visibilité de l’état du système",
    text: "L’utilisateur doit toujours savoir ce qui se passe : un chargement, une action prise en compte, une étape franchie.",
    example:
      "Après un paiement, l’écran affiche clairement que l’opération est en cours puis confirmée, au lieu de rester figé.",
  },
  {
    name: "Correspondance entre le système et le monde réel",
    text: "Le site parle le langage de ses utilisateurs, avec des mots et des repères qui leur sont familiers.",
    example:
      "Un menu qui dit « Envoyer de l’argent » plutôt qu’un terme interne comme « Initier un transfert ».",
  },
  {
    name: "Contrôle et liberté de l’utilisateur",
    text: "On doit pouvoir annuler, revenir en arrière ou sortir d’une situation sans être piégé.",
    example:
      "Un bouton « Annuler » visible dans un tunnel d’achat, ou la possibilité de défaire une suppression.",
  },
  {
    name: "Cohérence et standards",
    text: "Un même élément se comporte toujours de la même façon, et les conventions du web sont respectées.",
    example: "Tous les boutons principaux ont le même style, et le logo ramène à l’accueil.",
  },
  {
    name: "Prévention des erreurs",
    text: "Mieux vaut empêcher l’erreur que l’expliquer après coup : contraintes, confirmations, valeurs par défaut sensibles.",
    example:
      "Une demande de confirmation avant de supprimer un compte, ou un champ de date qui refuse une date impossible.",
  },
  {
    name: "Reconnaître plutôt que se souvenir",
    text: "L’interface rend les options visibles pour ne pas obliger à mémoriser des informations d’un écran à l’autre.",
    example:
      "Un récapitulatif de la commande visible pendant le paiement, sans avoir à revenir au panier.",
  },
  {
    name: "Flexibilité et efficacité d’utilisation",
    text: "Le site sert aussi bien le débutant que l’habitué, avec des raccourcis ou des parcours plus rapides.",
    example:
      "Une recherche avec suggestions, ou la possibilité de rééditer une commande précédente.",
  },
  {
    name: "Design esthétique et minimaliste",
    text: "Chaque information en trop concurrence celles qui comptent. On garde l’essentiel.",
    example:
      "Un écran d’accueil avec une action principale claire plutôt que dix boutons de même poids.",
  },
  {
    name: "Aider à reconnaître, diagnostiquer et corriger les erreurs",
    text: "Les messages d’erreur disent en langage clair ce qui s’est passé et comment le résoudre.",
    example:
      "« Cette adresse e-mail semble incomplète : il manque un @ », plutôt que « Erreur 422 ».",
  },
  {
    name: "Aide et documentation",
    text: "Quand l’interface ne suffit pas, l’aide est facile à trouver, courte et centrée sur la tâche.",
    example:
      "Un lien « Besoin d’aide ? » près d’un formulaire complexe, qui répond aux questions les plus fréquentes.",
  },
];

function HeuristicsPage() {
  return (
    <ArticlePage
      eyebrow="Guide"
      updated="28 décembre 2026"
      title="Les 10 heuristiques de Nielsen, expliquées"
      intro="Formulées par le chercheur en ergonomie Jakob Nielsen, ces dix règles servent de grille pour évaluer une interface. Elles restent l’une des bases les plus utilisées d’un audit UX."
      related={[
        {
          to: "/audit-ux",
          label: "Audit UX : le guide",
          hint: "Définition, méthode et étapes d’un audit.",
        },
        {
          to: "/checklist-ux-mobile",
          label: "Checklist UX mobile",
          hint: "24 points à vérifier sur un téléphone.",
        },
      ]}
    >
      <ArticleSection title="À quoi servent les heuristiques ?">
        <p>
          Une heuristique est une règle générale, pas une loi : elle aide à repérer rapidement les
          problèmes d’ergonomie d’une interface sans attendre un test avec des utilisateurs. Elles
          s’appliquent à un site, une application mobile ou un logiciel.
        </p>
        <p>
          Elles servent de point de départ à un{" "}
          <Link to="/audit-ux" className="text-ink underline underline-offset-4">
            audit UX
          </Link>
          . Un résultat positif ne garantit pas un bon site : seuls des utilisateurs réels peuvent
          le confirmer.
        </p>
      </ArticleSection>

      <ArticleSection title="Les dix heuristiques">
        <ol className="divide-y divide-line/60 border-y border-line/60">
          {HEURISTICS.map((item, index) => (
            <li key={item.name} className="flex gap-5 py-6">
              <span className="mt-0.5 w-6 shrink-0 text-sm tabular-nums text-subtle">
                {index + 1}
              </span>
              <div>
                <h3 className="text-[1.0625rem] font-medium text-ink">{item.name}</h3>
                <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">{item.text}</p>
                <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted">
                  <span className="font-medium text-ink">Exemple : </span>
                  {item.example}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </ArticleSection>

      <ArticleSection title="Comment les appliquer à votre site">
        <p>
          Parcourez un parcours important (contact, achat, inscription), puis relevez à chaque étape
          les heuristiques qui ne sont pas respectées. Classez ensuite les problèmes par gravité et
          par fréquence, et corrigez d’abord ceux qui bloquent une action.
        </p>
      </ArticleSection>
    </ArticlePage>
  );
}
