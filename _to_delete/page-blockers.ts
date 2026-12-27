/**
 * Pages qui ne sont pas le site : vérification anti-robot, domaine à vendre ou parqué.
 * Auditer une telle page produirait un rapport trompeur ; on prévient plutôt l'utilisateur.
 */

type PageSample = { title: string; text: string };

const BOT_WALL =
  /\b(?:just a moment|attention required|checking your browser|verify(?:ing)? (?:that )?you are (?:a )?human|are you a robot|enable javascript and cookies|ddos protection|access denied|request blocked|vérification de sécurité|vérifiez que vous êtes un humain|veuillez patienter|accès refusé|captcha)\b/i;

const PARKED =
  /\b(?:this domain (?:is|may be) for sale|domain (?:is )?for sale|buy this domain|domain parking|parked (?:domain|free)|ce domaine est (?:à vendre|en vente)|nom de domaine (?:à vendre|en vente)|acheter ce domaine|page de parking)\b/i;

/** Une vraie page de site a bien plus de texte : on ne juge que les pages très courtes. */
const MAX_TEXT_FOR_BLOCKER = 1500;

export type PageBlocker = { kind: "bot_wall" | "parked"; message: string };

export function detectUnauditablePage(page: PageSample): PageBlocker | null {
  const text = page.text.trim();
  if (text.length > MAX_TEXT_FOR_BLOCKER) return null;
  const haystack = `${page.title}\n${text}`;
  if (BOT_WALL.test(haystack)) {
    return {
      kind: "bot_wall",
      message:
        "Ce site affiche une vérification anti-robot au lieu de son contenu : Uxilyse ne peut pas l'analyser automatiquement. Ajoutez plutôt des captures d'écran de ses pages.",
    };
  }
  if (PARKED.test(haystack)) {
    return {
      kind: "parked",
      message:
        "Cette adresse mène à un nom de domaine en vente ou non utilisé, pas à un site à analyser. Vérifiez l'adresse.",
    };
  }
  return null;
}
