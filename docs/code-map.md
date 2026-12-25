# Carte du code Uxilyse

Ce document est le point de départ quand tu fais évoluer l'application ou qu'une partie ne fonctionne plus.

## Démarrage rapide

1. Lance `npm run dev`.
2. Ouvre `http://localhost:8080`.
3. Après chaque changement important, lance `npm run typecheck`.
4. Pour vérifier les règles de code, lance `npm run lint`.
5. Pour les tests disponibles, lance `npm test`.

## Analyse et moteur IA

Tous les rapports d'audit sont générés par l'API OpenRouter avec le modèle gratuit `nvidia/nemotron-3.5-super-vl:free`, compatible avec les captures d'écran et les réponses JSON structurées. Sans clé, l'audit indique que la clé serveur manque ; si OpenRouter rejette la clé, l'erreur demande de la vérifier ou de la remplacer. Les autres erreurs du moteur affichent un message générique et aucun rapport de repli n'est produit. Le modèle gratuit peut être limité ou momentanément indisponible ; une réponse vide ou un JSON invalide est retenté une fois, avec un budget de génération supérieur. Les rapports demandent jusqu'à cinq constats à traiter, sans en inventer pour atteindre ce nombre ; le plan d'action est construit à partir des recommandations, ordonné selon l'impact et l'effort estimés. Les points forts sont présentés séparément. Pour un audit par URL, les pages sont parcourues récursivement à partir des liens de même origine, jusqu'à 50 pages, avec un maximum de six lectures simultanées ; les pages prioritaires sont visitées d'abord. Les captures de l'accueil et d'une page interne sont également parallélisées. Un seul appel au modèle produit la synthèse globale afin d'éviter de multiplier la latence. Les captures automatiques via Microlink et WordPress sont tentées en parallèle, avec un délai maximal de 6 secondes ; le raisonnement du modèle est désactivé pour privilégier la vitesse. La lecture HTML s'arrête à 380 Ko, les deux captures automatiques ne sont pas préchargées à nouveau dans le navigateur, et l'interface n'ajoute pas de délai artificiel après la réponse. Les journaux du serveur indiquent la durée de lecture des pages, des captures et de chaque réponse OpenRouter, ainsi que le nombre et le poids des captures. Configure la clé côté serveur uniquement :

Chaque constat doit citer une preuve rattachée à une page, un fait objectif extrait côté serveur ou une capture réellement fournie à l'IA ; les constats sans preuve correspondante sont rejetés. Le rapport affiche aussi le niveau de confiance et une section « Non vérifié » pour les limites de l'analyse. Les faits calculés incluent les titres, métadonnées, descriptions textuelles d'images, liens sans nom accessible et champs de formulaire sans libellé détecté. La gravité suit une grille bloquant/ralentissant/confort et le serveur réaligne le verdict sur le constat étayé le plus grave.

1. Copie `.env.example` vers `.env.local`.
2. Crée une clé dans les [paramètres OpenRouter](https://openrouter.ai/settings/keys) et ajoute-la à `OPENROUTER_API_KEY` dans `.env.local`.
3. Le formulaire de contact n'envoie aucun e-mail : les demandes sont uniquement consultables dans l'espace admin (aucune clé Resend nécessaire).
4. Relance `npm run dev` pour que le serveur charge les variables.

La clé peut être écrite sous la forme `OPENROUTER_API_KEY=...` ou `export OPENROUTER_API_KEY="..."`. `.env.local` prévaut sur `.env`, et une variable déjà présente dans le processus prévaut sur ces fichiers. En production, configure `OPENROUTER_API_KEY` dans les variables d'environnement du fournisseur de déploiement puis redéploie. Le formulaire de contact n'envoie aucun e-mail : les demandes sont conservées en base et visibles dans l'admin. Les limites des modèles gratuits peuvent évoluer ; consulte la [FAQ OpenRouter](https://openrouter.ai/docs/faq).

Les appels serveur d'audit et de formulaires refusent les requêtes navigateur cross-site. L'audit limite les captures à quatre images JPEG/PNG, avec un budget combiné de 2,1 Mo de données Base64 et une capture automatique de 2,5 Mo maximum, afin de rester sous les limites de payload des fonctions serverless. Ces contrôles ne limitent pas les appels automatisés directs : en production, configure une limite de débit Vercel pour protéger le quota OpenRouter. Les variables sensibles restent côté serveur.

Ne place jamais de clé API dans `.grok/app-env.json`, dans une variable `VITE_`, dans le navigateur ou dans un commit. Le wrapper `scripts/with-app-env.mjs` ne transmet au serveur que les clés explicitement autorisées.

Pour activer l'authentification fédérée dans le preview, configure `GROK_PREVIEW_CLIENT_SECRET` dans `.env.local` et dans les secrets serveur du déploiement concerné. Utilise la valeur configurée côté broker, ne la committe jamais et renouvelle-la si elle a déjà été exposée. Better Auth 1.7 utilise le callback `/api/auth/callback/<providerId>` ; le broker doit autoriser ce chemin pour le client preview.

Sans `DATABASE_URL`, l'application utilise PGlite. Le build Vercel inclut et vérifie ses fichiers runtime (`pglite.data`, `pglite.wasm` et `initdb.wasm`) ; si l'un manque, le build échoue au lieu de produire une fonction cassée. Pour un déploiement précompilé, déploie la sortie `.vercel/output` produite par ce même build (`vercel deploy --prebuilt`) afin que ces fichiers arrivent avec la fonction. Cette base embarquée n'est pas un stockage persistant fiable en serverless ; configure `DATABASE_URL` vers PostgreSQL en production.

## Administration

La page `/admin` est désactivée si `ADMIN_PASSWORD` ou `ADMIN_SESSION_SECRET` est absent ou vide, en local comme en production. Les nouveaux mots de passe n’ont pas de longueur minimale imposée et sont hachés par scrypt. Définis ces variables dans `.env.local` en développement et dans les secrets serveur en production. `ADMIN_USERNAME` est facultatif (par défaut `admin`). Ne préfixe jamais ces valeurs par `VITE_`. Les sessions utilisent un cookie `HttpOnly`, `Secure`, `SameSite=Strict`, valable 8 heures. Modifier les identifiants révoque les autres sessions. En production, configure aussi une limitation de tentatives de connexion dans le pare-feu Vercel ou un proxy de confiance.

Le tableau de bord s'ouvre sur le suivi commercial des demandes de contact et des messages aux designers. Chaque prospect peut être classé « À traiter », « Contacté », « Qualifié », « Gagné » ou « Perdu », et recevoir une note privée ; la recherche, les filtres d'étape et de type, ainsi que la pagination, s'appliquent côté serveur. Les volumes d'audit par état et le taux de réussite sont affichés en haut du tableau de bord. L'onglet « Audits » permet de consulter et rechercher les audits, puis de sélectionner un ou plusieurs résultats de la page pour les supprimer ; une confirmation est requise et seuls les identifiants sélectionnés sont supprimés. La migration `0009_admin_sales_pipeline.sql` efface irréversiblement les audits déjà enregistrés, conformément à la demande de réinitialisation ; les nouveaux audits restent soumis à la conservation habituelle de 30 jours. L'onglet « Paramètres » permet de modifier le nom d'utilisateur et le mot de passe ; ce dernier est stocké haché en base.

Les audits conservent leur URL sans paramètres ni fragment, le rapport et les métadonnées pendant 30 jours ; les captures envoyées ne sont jamais conservées. Vercel lance chaque jour à 03:00 UTC une purge des audits expirés, protégée par `CRON_SECRET` (à définir dans les variables serveur Vercel et, pour les tests locaux, dans `.env.local`). Pour limiter la charge, chaque exécution supprime au plus 10 000 lignes ; un éventuel retard est résorbé par les exécutions suivantes. Les messages existants suivent leur conservation actuelle en base. Les audits commencés avant cette fonctionnalité ne sont pas rétroactivement disponibles. En production, ajoute une limitation de tentatives de connexion au niveau du fournisseur ou du proxy.

Les réglages de l’espace `/admin` distinguent l’accès au compte du fonctionnement de l’application : ils affichent l’état du moteur OpenRouter, du stockage, de la conservation des audits et de la réception des demandes. Le formulaire public `/designers` peut être mis en pause ou réactivé depuis l’admin ; l’API vérifie aussi cet état côté serveur. Les demandes sont enregistrées dans `contact_requests`, affichées dans « Prospects » → « Contacts » et ne déclenchent aucun e-mail automatique. Les réglages sont conservés dans `admin_workspace_settings` ; les versions de session sont stockées dans `admin_credentials` afin de révoquer les sessions après un changement d’identifiants.

## Comptes, partage et réponses

- **Comptes** (`src/lib/accounts.ts`, `src/lib/account-session.server.ts`, page `/compte`) : inscription et connexion par e-mail et mot de passe (haché par scrypt). La session est un cookie `__Host-uxilyse-session` valable 30 jours ; seule l'empreinte du jeton est en base (`app_sessions`). Les audits réussis faits en étant connecté sont copiés dans `user_audits` et conservés sans la limite de 30 jours. À la connexion, les audits récents de l'appareil encore présents en base sont rattachés au compte. Le Better Auth du dossier `src/lib/auth/` reste désactivé et n'est pas utilisé.
- **Partage** (`src/lib/share.ts`, page `/r/<jeton>`) : le bouton « Partager » du rapport copie une version figée du rapport dans `shared_reports`. Le lien est en lecture seule, non indexé (`noindex`) et peut être désactivé depuis la notification qui suit le partage. Il n'inclut pas la capture d'écran. Les rapports faits avant cette fonction n'ont pas d'identifiant serveur et ne peuvent pas être partagés.
- **Réponses aux messages** (`replyToAdminMessage` dans `src/lib/admin.ts`, `src/lib/mailer.server.ts`) : l'admin peut répondre depuis le détail d'un message. L'envoi passe par l'API Resend ; configure `RESEND_API_KEY` et `MAIL_FROM` (adresse d'un domaine vérifié dans Resend, par exemple `Uxilyse <contact@uxilyse.com>`), et éventuellement `MAIL_REPLY_TO`, côté serveur uniquement. Sans ces variables, la réponse est seulement enregistrée (`message_replies`, statut « Enregistrée ») et l'admin peut l'envoyer depuis sa messagerie. Une réponse marque le message comme lu et passe le prospect « À traiter » en « Contacté ».
- Limites de débit : connexion et inscription 10 par 15 min, création de liens 30 par heure (`src/lib/rate-limit.ts`).
- Migration : `migrations/0012_accounts_sharing_replies.sql`.

## Audit gratuit puis compte obligatoire

- Le premier audit sans compte est libre. Après un audit réussi, le serveur pose le cookie `__Host-uxilyse-free` ; `runAudit` refuse ensuite les audits d'un visiteur sans compte (`errorKind: "auth_required"`) et le site ouvre la fenêtre de connexion (`src/components/lumen/auth-gate.tsx`). Une fois connecté, l'audit en attente se lance tout seul. Cette règle est un levier de conversion, pas une barrière de sécurité : un visiteur qui efface ses cookies retrouve un audit gratuit.
- **Google et Facebook** (`src/lib/oauth.server.ts`, routes `/api/oauth/<fournisseur>/start` et `/callback`) : flux OAuth 2.0 maison (PKCE pour Google, jeton d'état en cookie). Les boutons n'apparaissent que si les variables serveur existent : `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` et `FACEBOOK_APP_ID` + `FACEBOOK_APP_SECRET`. URL de retour à déclarer chez chaque fournisseur : `<SITE_URL>/api/oauth/google/callback` et `<SITE_URL>/api/oauth/facebook/callback` (définis `SITE_URL`). Un compte est rattaché à un compte e-mail existant uniquement si le fournisseur confirme l'adresse.
- Migration : `migrations/0014_oauth_accounts.sql`.

## Entonnoir de conversion

- **Mesure** (`src/lib/analytics-events.ts`, `src/lib/analytics.ts`, `src/lib/track.ts`) : événements anonymes (identifiant de session aléatoire dans le navigateur, ni cookie ni adresse IP, « Ne pas me suivre » respecté) stockés 90 jours dans `funnel_events`. Pour mesurer une nouvelle action, ajoute son nom à `EVENT_NAMES` puis appelle `track("nom", { … })`. L'onglet « Statistiques » de l'admin affiche les visiteurs uniques par étape (`FUNNEL_STEPS`), les sources des clics d'appel à l'action et les contacts.
- **Appel à l'action du rapport** : « Faire corriger ces points » (sous le verdict) et « Être accompagné » (en bas) ouvrent `/designers` avec l'URL, le score et le nombre de problèmes critiques ; le message est prérempli et modifiable.
- **Rapport par e-mail sans compte** (`src/components/lumen/email-report.tsx`, `src/lib/report-email.ts`) : envoie le score, les priorités et le lien `/r/<jeton>`. Les adresses sont enregistrées dans `report_leads` avec le consentement facultatif à être recontacté. Définis `SITE_URL` (par exemple `https://www.uxilyse.com`) pour fixer le domaine des liens envoyés.
- Migration : `migrations/0013_funnel_events_report_leads.sql`.

## Export du rapport

Le bouton « Exporter en PDF » ouvre la boîte de dialogue d'impression du navigateur ; choisissez « Enregistrer au format PDF ». Le PDF est un document dédié, distinct de la page web : synthèse et score, aperçu de l'interface, détail des scores, constats avec recommandations, actions prioritaires et points forts. Il est mis en page en A4 paysage avec Lexend, le logo Uxilyse, une hiérarchie éditoriale et des règles de pagination et de retour à la ligne pour éviter les débordements.

## Où chercher selon le problème

| Symptôme                                                | Premier fichier à ouvrir             | Ensuite                                                                                              |
| ------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| La page d'accueil ne s'affiche plus                     | `src/routes/index.tsx`               | `src/components/lumen/landing.tsx`, `src/lib/audit-store.ts`                                         |
| Le formulaire URL ou les captures ne réagissent plus    | `src/components/lumen/landing.tsx`   | `src/components/lumen/dropzone.tsx`, `src/lib/compress-image.ts`                                     |
| Le formulaire de contact ne transmet pas les messages   | `src/routes/designers.tsx`           | `src/lib/contact.ts`, `src/lib/admin.ts`                                                             |
| Le backoffice ou sa connexion ne fonctionne pas         | `src/routes/admin.tsx`               | `src/lib/admin.ts`, `src/lib/run-audit.ts`, `migrations/0008_admin_workspace_settings.sql`           |
| L'audit ne démarre pas ou échoue                        | `src/components/lumen/landing.tsx`   | `src/lib/run-audit.ts`, puis les variables d'environnement                                           |
| L'écran de chargement est incorrect                     | `src/components/lumen/analyzing.tsx` | `src/lib/audit-store.ts`                                                                             |
| Le rapport est vide ou mal présenté                     | `src/components/lumen/report.tsx`    | `src/lib/audit-types.ts`, `src/lib/run-audit.ts`                                                     |
| Les scores ou les findings sont incohérents             | `src/lib/audit-types.ts`             | `src/lib/site-signals.ts`, `src/lib/run-audit.ts`                                                    |
| Les couleurs, espacements ou animations sont incorrects | `src/styles.css`                     | le composant qui porte la classe CSS concernée                                                       |
| Le thème ou le header ne fonctionne plus                | `src/components/theme-toggle.tsx`    | `src/components/lumen/header.tsx`, `src/routes/admin.tsx`, `src/styles.css`, `src/routes/__root.tsx` |
| Le compte ou l'historique ne s'ouvre pas                | `src/routes/compte.tsx`              | `src/routes/historique.tsx`, `src/lib/auth/use-current-user.ts`                                      |
| Une préférence utilisateur ne s'enregistre pas          | `src/routes/parametres.tsx`          | `src/components/lumen/header.tsx`, `src/styles.css`                                                  |
| La navigation entre pages est cassée                    | `src/routes/`                        | `src/routeTree.gen.ts`, `src/router.tsx`                                                             |
| La connexion ou la session est cassée                   | `src/lib/auth/client.ts`             | `src/lib/auth/provider.tsx`, `src/lib/auth/server.ts`, `src/lib/auth/verify.server.ts`               |
| Les données ne se sauvegardent plus                     | `src/lib/db.ts`                      | `src/lib/app-data/`, `migrations/`                                                                   |

## Architecture en une phrase

`__root.tsx` installe l'application globale, `routes/` choisit l'écran, les composants affichent l'interface, les fichiers `lib/` portent l'état et la logique, et `scripts/`/`migrations/` gèrent l'environnement et la base.

## Parcours principal : lancer un audit

1. `src/routes/index.tsx` affiche `Landing`, `Analyzing` ou `Report` selon `phase`.
2. `src/components/lumen/landing.tsx` récupère l'URL et les images.
3. `src/lib/audit-store.ts` crée un identifiant de requête et suit l'état `idle → analyzing → report`.
4. `src/lib/run-audit.ts` récupère les pages et délègue la génération du rapport au moteur IA.
5. `src/lib/site-signals.ts` extrait les signaux des pages réellement consultées ; leur liste n'est pas affichée dans le rapport.
6. `src/lib/audit-types.ts` définit le contrat des rapports.
7. `src/components/lumen/report.tsx` affiche le résultat.

## Compte et règles d'accès

- `/compte`, `/historique` et `/parametres` attendent une session utilisateur.
- Quand l'authentification réelle est désactivée en local, `DEV_USER` fournit un espace de développement stable.
- L'historique affiche les audits locaux sans limite de durée.
- L'audit par URL parcourt récursivement les liens internes, jusqu'à 50 pages ; les pages visitées servent à la synthèse, sans être listées dans le rapport.

## Parcours d'une erreur

1. Lis le message exact dans la console du navigateur ou du terminal.
2. Pars du fichier mentionné dans la stack trace.
3. Remonte vers son appelant immédiat, pas vers toute l'application.
4. Lance `npm run typecheck` après une correction de type.
5. Lance le test ciblé ou `npm test` après une correction de comportement.
6. Si le problème concerne le serveur, vérifie les variables d'environnement avant de modifier l'UI.

## Règles de sécurité à garder en tête

- Les fichiers `*.server.ts` ne doivent jamais être importés dans un composant client.
- Ne fais jamais confiance à un identifiant utilisateur reçu directement du navigateur.
- `src/routeTree.gen.ts` est généré : modifie la route dans `src/routes/`, puis régénère l'arbre avec l'outil TanStack disponible dans le projet.

## Fichiers générés et ressources

- `src/routeTree.gen.ts` est généré par TanStack Router.
- `public/` contient les assets servis tels quels.
- `scripts/` contient les outils de build, preview, migration et vérification.

## Notification des nouveaux messages

`notifyNewMessage` (`src/lib/mailer.server.ts`) envoie un e-mail à `ADMIN_NOTIFY_EMAIL` à chaque message du formulaire de contact ou de la page designers. Il faut aussi `RESEND_API_KEY` et `MAIL_FROM`. L'e-mail a pour `reply-to` l'adresse du visiteur. Un échec d'envoi n'empêche jamais l'enregistrement du message.
