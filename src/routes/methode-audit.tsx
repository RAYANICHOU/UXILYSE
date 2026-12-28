import { createFileRoute } from "@tanstack/react-router";
import { ArticlePage, ArticleSection } from "@/components/lumen/article-page";
import { SCORE_LABELS } from "@/lib/audit-types";
import { articleJsonLd, pageHead } from "@/lib/seo";

const TITLE = "Méthode d’audit UX et UI : comment Uxilyse analyse un site";
const DESCRIPTION =
  "Ce que l’audit Uxilyse regarde, les dix dimensions notées, comment les problèmes sont classés par priorité, et ce que l’analyse ne peut pas faire.";

export const Route = createFileRoute("/methode-audit")({
  head: () =>
    pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: "/methode-audit",
      type: "article",
      jsonLd: articleJsonLd({
        title: TITLE,
        description: DESCRIPTION,
        path: "/methode-audit",
        modified: "2026-12-28",
      }),
    }),
  component: MethodPage,
});

type ScoreKey = keyof typeof SCORE_LABELS;

const DIMENSION_NOTES: Record<ScoreKey, string> = {
  valueProposition: "Comprend-on en quelques secondes ce que propose le site et pour qui ?",
  visualHierarchy: "L’œil est-il guidé vers ce qui compte, dans le bon ordre ?",
  cognitiveLoad: "La page demande-t-elle trop d’efforts de lecture ou de décision ?",
  guidance: "Le visiteur sait-il quelle est l’étape suivante et comment l’atteindre ?",
  socialProof: "Des éléments rassurent-ils : avis, références, preuves de sérieux ?",
  visualAccessibility: "Contraste, taille du texte, lisibilité, zones faciles à toucher.",
  emotionalEngagement: "Le ton, les images et le rythme donnent-ils envie de continuer ?",
  contentRichness: "Le contenu est-il assez dense et utile, sans être confus ?",
  visualDesign: "Qualité graphique : typographie, espacement, couleurs, finition.",
  consistency: "Les boutons, titres et composants se comportent-ils de façon cohérente ?",
};

function MethodPage() {
  const keys = Object.keys(SCORE_LABELS) as ScoreKey[];
  return (
    <ArticlePage
      eyebrow="Méthode"
      title="Comment Uxilyse audite l’UX et l’UI d’un site"
      intro="Un audit n’a de valeur que si l’on sait comment il est fait. Voici ce que l’analyse examine, comment elle juge, et où elle s’arrête."
    >
      <ArticleSection title="Ce qui est analysé">
        <p>
          À partir de l’adresse d’un site, Uxilyse récupère la page d’accueil et plusieurs pages
          clés du même site. Il lit le texte visible, les titres, les boutons et les liens, et
          examine des captures d’écran de l’accueil et de quelques pages importantes.
        </p>
        <p>
          L’analyse est produite par un modèle d’intelligence artificielle, guidé par une grille
          d’audit conçue par un designer. Elle ne remplace ni un test avec de vrais utilisateurs ni
          le regard d’un professionnel : c’est un point de départ rapide.
        </p>
      </ArticleSection>

      <ArticleSection title="Le contexte d’abord">
        <p>
          Un même écran n’est pas bon ou mauvais dans l’absolu. L’audit commence donc par déterminer
          le type de site, le secteur, le public visé et l’objectif principal, puis juge chaque
          point par rapport à cela. Quand une information n’est pas identifiable, le rapport indique
          « non précisé » plutôt que de l’inventer.
        </p>
      </ArticleSection>

      <ArticleSection title="Dix dimensions notées">
        <p>Chaque site reçoit une note sur dix dimensions, de l’interface à la cohérence :</p>
        <ul className="divide-y divide-line/70 overflow-hidden rounded-xl border border-line/70 bg-surface">
          {keys.map((key) => (
            <li key={key} className="px-5 py-4">
              <p className="text-sm font-medium text-ink">{SCORE_LABELS[key]}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{DIMENSION_NOTES[key]}</p>
            </li>
          ))}
        </ul>
      </ArticleSection>

      <ArticleSection title="Des constats classés par priorité">
        <p>
          Les problèmes relevés sont classés en trois niveaux : critique, important et mineur. Les
          points forts sont signalés à part. Chaque constat précise ce qui est observé, l’impact
          pour l’utilisateur, une recommandation concrète et, quand c’est possible, l’élément
          visible qui le justifie.
        </p>
        <p>
          Le rapport évite le vocabulaire technique : il décrit ce que vit le visiteur, pas le code
          de la page.
        </p>
      </ArticleSection>

      <ArticleSection title="Ce que l’audit ne peut pas faire">
        <ul className="list-disc space-y-2 pl-5">
          <li>Mesurer l’usage réel : il n’a accès à aucune donnée d’analytique ni de clics.</li>
          <li>Voir les pages derrière une connexion ou un paiement.</li>
          <li>
            Être complet sur certains sites : un site très animé, protégé contre les robots ou très
            lent à charger peut donner une capture partielle.
          </li>
          <li>Se substituer à un test utilisateur ou à l’avis d’un designer.</li>
        </ul>
        <p>
          En cas de doute sur un constat, comparez-le à ce que vous observez vous-même sur votre
          site : c’est l’usage prévu.
        </p>
      </ArticleSection>
    </ArticlePage>
  );
}
