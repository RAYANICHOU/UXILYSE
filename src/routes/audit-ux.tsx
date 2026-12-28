import { createFileRoute, Link } from "@tanstack/react-router";
import { ArticlePage, ArticleSection } from "@/components/lumen/article-page";
import { SCORE_LABELS } from "@/lib/audit-types";
import { articleJsonLd, pageHead } from "@/lib/seo";

const TITLE = "Audit UX : définition, méthode étape par étape et rapport type";
const DESCRIPTION =
  "Qu’est-ce qu’un audit UX, quand en faire un, comment le mener étape par étape, quelles méthodes utiliser et comment lire le rapport. Guide complet, avec la méthode d’Uxilyse.";

export const Route = createFileRoute("/audit-ux")({
  head: () =>
    pageHead({
      title: TITLE,
      description: DESCRIPTION,
      path: "/audit-ux",
      type: "article",
      jsonLd: articleJsonLd({
        title: TITLE,
        description: DESCRIPTION,
        path: "/audit-ux",
        modified: "2026-12-28",
      }),
    }),
  component: AuditUxPage,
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

const STEPS: { title: string; text: string }[] = [
  {
    title: "Définir l’objectif et le public",
    text: "Que doit réussir le site (vendre, faire contacter, informer) et pour qui ? Sans cela, tout constat reste flottant.",
  },
  {
    title: "Choisir les parcours clés",
    text: "Listez les 2 à 4 chemins qui comptent : trouver une offre, s’inscrire, acheter, contacter. L’audit suit ces parcours de bout en bout.",
  },
  {
    title: "Analyser l’interface avec une grille",
    text: "Passez chaque écran au crible avec des critères fixes, comme les heuristiques de Nielsen, pour ne rien oublier et rester comparable d’un audit à l’autre.",
  },
  {
    title: "Croiser avec des données, si elles existent",
    text: "Statistiques de visite, taux d’abandon, enregistrements de sessions, retours du support : ils confirment ou contredisent vos impressions.",
  },
  {
    title: "Prioriser",
    text: "Classez chaque problème selon sa gravité, la fréquence à laquelle les gens le rencontrent et l’effort nécessaire pour le corriger.",
  },
  {
    title: "Recommander des actions concrètes",
    text: "Un bon constat dit ce qui est observé, pourquoi cela gêne l’utilisateur et quoi changer. Une remarque sans piste n’aide personne.",
  },
  {
    title: "Mesurer après correction",
    text: "Refaites l’analyse après les changements pour vérifier que le problème a bien disparu et qu’aucun autre n’est apparu.",
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Quelle est la différence entre un audit UX et un audit UI ?",
    a: "L’audit UX examine l’expérience globale : parcours, clarté, effort demandé. L’audit UI s’intéresse à l’interface visible : hiérarchie, typographie, couleurs, cohérence des composants. Les deux se complètent, et Uxilyse analyse les deux.",
  },
  {
    q: "Quand faire un audit UX ?",
    a: "Avant une refonte, après un lancement, quand les visiteurs n’agissent pas comme prévu, ou régulièrement pour suivre l’évolution d’un site.",
  },
  {
    q: "Un audit automatique suffit-il ?",
    a: "Il donne un premier diagnostic rapide, mais ne remplace ni les données d’usage ni un test avec de vrais utilisateurs. Il est utile pour repérer l’essentiel et décider où creuser.",
  },
  {
    q: "Faut-il tester avec de vrais utilisateurs ?",
    a: "C’est la meilleure façon de confirmer un problème. Même quelques personnes qui essaient d’accomplir une tâche révèlent beaucoup de blocages.",
  },
  {
    q: "À quelle fréquence auditer un site ?",
    a: "Après chaque changement important, et au moins de temps en temps pour un site qui évolue. Le suivi du score dans le temps aide à voir si les corrections portent leurs fruits.",
  },
];

const TOC = [
  { id: "definition", title: "Qu’est-ce qu’un audit UX ?" },
  { id: "quand", title: "Quand faire un audit UX ?" },
  { id: "methodes", title: "Les méthodes les plus courantes" },
  { id: "etapes", title: "Les étapes d’un audit UX" },
  { id: "priorites", title: "Comment prioriser les problèmes" },
  { id: "rapport", title: "À quoi ressemble un bon rapport d’audit" },
  { id: "manuel-auto", title: "Audit manuel, automatique ou mixte ?" },
  { id: "uxilyse", title: "Comment Uxilyse réalise l’audit" },
  { id: "limites", title: "Ce que l’audit Uxilyse ne peut pas faire" },
  { id: "faq", title: "Questions fréquentes" },
];

function AuditUxPage() {
  const keys = Object.keys(SCORE_LABELS) as ScoreKey[];
  return (
    <ArticlePage
      eyebrow="Guide"
      updated="28 décembre 2026"
      toc={TOC}
      title="Audit UX : définition, méthode et étapes"
      intro="Un audit UX est un examen méthodique de l’expérience qu’un site ou une application offre à ses utilisateurs. Voici comment il se déroule, quelles méthodes existent, comment lire un rapport, et comment Uxilyse procède."
      related={[
        {
          to: "/heuristiques-nielsen",
          label: "Les 10 heuristiques de Nielsen",
          hint: "La grille d’évaluation la plus utilisée, expliquée avec des exemples.",
        },
        {
          to: "/checklist-ux-mobile",
          label: "Checklist UX mobile",
          hint: "24 points à vérifier sur un téléphone.",
        },
      ]}
    >
      <ArticleSection id="definition" title="Qu’est-ce qu’un audit UX ?">
        <p>
          Un audit UX (ou audit ergonomique) évalue si un site permet à ses visiteurs d’atteindre
          leur but sans effort inutile. On y repère ce qui crée de la confusion, ce qui fait hésiter
          ou abandonner, et ce qui fonctionne déjà bien.
        </p>
        <p>
          Il se distingue d’un audit technique (vitesse, code, sécurité) ou d’un audit de
          référencement : ici, on regarde ce que vit la personne devant l’écran. L’audit UI en est
          le volet visuel : hiérarchie, typographie, espacement, cohérence des composants.
        </p>
      </ArticleSection>

      <ArticleSection id="quand" title="Quand faire un audit UX ?">
        <ul className="list-disc space-y-2 pl-5">
          <li>avant une refonte, pour savoir quoi garder et quoi changer ;</li>
          <li>
            après un lancement, pour repérer ce que les premiers visiteurs ne comprennent pas ;
          </li>
          <li>
            quand les visiteurs ne font pas ce que vous attendez (contact, achat, inscription) ;
          </li>
          <li>avant d’investir dans la publicité ou du trafic vers un site qui n’est pas prêt ;</li>
          <li>régulièrement, pour suivre l’évolution d’un site qui change.</li>
        </ul>
      </ArticleSection>

      <ArticleSection id="methodes" title="Les méthodes les plus courantes">
        <ul className="list-disc space-y-3 pl-5">
          <li>
            <strong className="font-medium text-ink">L’évaluation heuristique :</strong> un expert
            passe l’interface au crible avec une grille de principes reconnus, comme les{" "}
            <Link to="/heuristiques-nielsen" className="text-ink underline underline-offset-4">
              10 heuristiques de Nielsen
            </Link>
            .
          </li>
          <li>
            <strong className="font-medium text-ink">Le parcours pas à pas :</strong> on suit une
            tâche précise en se mettant à la place d’un utilisateur qui découvre le site.
          </li>
          <li>
            <strong className="font-medium text-ink">L’analyse des données :</strong> statistiques
            de visite, entonnoirs, enregistrements de sessions, retours du support.
          </li>
          <li>
            <strong className="font-medium text-ink">Les tests utilisateurs :</strong> on observe de
            vraies personnes essayer de réaliser une tâche et l’on note où elles bloquent.
          </li>
          <li>
            <strong className="font-medium text-ink">Le contrôle d’accessibilité :</strong>{" "}
            contraste, taille du texte, navigation au clavier, lisibilité sur mobile.
          </li>
        </ul>
      </ArticleSection>

      <ArticleSection id="etapes" title="Les étapes d’un audit UX">
        <ol className="divide-y divide-line/60 border-y border-line/60">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-5 py-5">
              <span className="mt-0.5 w-6 shrink-0 text-sm tabular-nums text-subtle">
                {index + 1}
              </span>
              <div>
                <p className="text-[1.0625rem] font-medium text-ink">{step.title}</p>
                <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </ArticleSection>

      <ArticleSection id="priorites" title="Comment prioriser les problèmes">
        <p>
          Tous les défauts ne se valent pas. On les classe généralement selon trois critères : la
          gravité (empêche-t-il d’accomplir la tâche ?), la fréquence (combien de personnes le
          rencontrent ?) et l’effort de correction. Un problème grave, fréquent et simple à corriger
          passe en premier.
        </p>
      </ArticleSection>

      <ArticleSection id="rapport" title="À quoi ressemble un bon rapport d’audit">
        <ul className="list-disc space-y-2 pl-5">
          <li>un résumé qui rappelle le contexte, l’objectif et la conclusion générale ;</li>
          <li>des constats classés par priorité, chacun avec ce qui est observé ;</li>
          <li>l’impact sur l’utilisateur, en langage clair ;</li>
          <li>une recommandation concrète par constat ;</li>
          <li>les points forts, pour savoir ce qu’il ne faut pas casser ;</li>
          <li>un suivi dans le temps, pour voir si les corrections ont fonctionné.</li>
        </ul>
      </ArticleSection>

      <ArticleSection id="manuel-auto" title="Audit manuel, automatique ou mixte ?">
        <p>
          Un audit mené par un designer va plus loin dans l’interprétation, tient compte de
          l’histoire du projet et peut s’appuyer sur des échanges avec l’équipe. Il demande du temps
          et un budget.
        </p>
        <p>
          Un audit automatisé est rapide et reproductible : il donne un diagnostic de départ et un
          score que l’on peut comparer dans le temps. Il ne voit ni les données d’usage ni ce qu’un
          test utilisateur révèlerait. La combinaison des deux est souvent la plus utile : l’outil
          repère, le designer tranche et approfondit.
        </p>
      </ArticleSection>

      <ArticleSection id="uxilyse" title="Comment Uxilyse réalise l’audit">
        <p>
          À partir de l’adresse d’un site, Uxilyse récupère la page d’accueil et plusieurs pages
          clés du même site. Il lit le texte visible, les titres, les boutons et les liens, et
          examine des captures d’écran de l’accueil et de quelques pages importantes.
        </p>
        <p>
          L’analyse est produite par un modèle d’intelligence artificielle, guidé par une grille
          d’audit conçue par un designer. Elle commence par le contexte (type de site, secteur,
          public, objectif) et juge chaque point par rapport à cela. Quand une information n’est pas
          identifiable, le rapport indique « non précisé » plutôt que de l’inventer.
        </p>
        <p>Chaque site reçoit une note sur dix dimensions :</p>
        <ul className="divide-y divide-line/60 border-y border-line/60">
          {keys.map((key) => (
            <li key={key} className="py-5">
              <p className="text-[1.0625rem] font-medium text-ink">{SCORE_LABELS[key]}</p>
              <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">
                {DIMENSION_NOTES[key]}
              </p>
            </li>
          ))}
        </ul>
        <p>
          Les problèmes sont classés en trois niveaux (critique, important, mineur), les points
          forts sont signalés à part, et le vocabulaire reste celui de l’utilisateur, pas du code.
        </p>
      </ArticleSection>

      <ArticleSection id="limites" title="Ce que l’audit Uxilyse ne peut pas faire">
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

      <ArticleSection id="faq" title="Questions fréquentes">
        <dl className="divide-y divide-line/60 border-y border-line/60">
          {FAQ.map((item) => (
            <div key={item.q} className="py-5">
              <dt className="text-[1.0625rem] font-medium text-ink">{item.q}</dt>
              <dd className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">{item.a}</dd>
            </div>
          ))}
        </dl>
      </ArticleSection>
    </ArticlePage>
  );
}
