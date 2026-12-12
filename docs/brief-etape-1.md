# Brief Claude Code, étape 1 : bots et chat

Projet : « Claude Bot » (nom de travail). Dépôt : `LOCALGLOCKUSR/Claude-Bot`, branche `main`.
Maquettes : https://claude.ai/artifact/88CJGSTj2CZozSn5ooSnCM

## 0. Façon de travailler
- Lis tout le brief, inspecte le dépôt, puis propose ton plan avant de coder.
- Vérifie dans la documentation officielle à jour (et avec `claude --help`) chaque option CLI et chaque API du SDK. Ce brief ne les garantit pas.
- Un ADR par décision structurante dans `docs/adr/`.
- Un jalon GitHub « V1 », une epic par section 6, des issues petites.
- Commits petits, une branche par epic.

## 1. But
Une application de bureau Windows open source, installée en un double-clic, où l'on crée des bots avec un avatar en pixel et où l'on discute avec eux. Elle fonctionne avec l'abonnement Claude de l'utilisateur ou avec sa clé API.

## 2. Périmètre
**Dans la V1**
- Premier lancement guidé : détection de Claude Code (avec aide à l'installation s'il manque), connexion, puis premier bot.
- Créer, modifier, dupliquer, supprimer un bot (nom, rôle, instructions, modèle, avatar).
- Éditeur d'avatar : corps, yeux, bouche, accessoire, couleur, aléatoire.
- Chat en streaming, bouton Arrêter, historique des conversations, nouvelle conversation.
- États de l'avatar : au repos, réflexion, au travail, erreur.
- Thèmes clair et sombre, fenêtre redimensionnable.
- Messages d'erreur clairs : non connecté, limite atteinte, réseau, modèle indisponible.
- Consommation par bot, quand le fournisseur la donne.
- Export et import d'un bot en JSON, sans aucun secret.

**Hors V1** (ne pas coder, ne pas afficher de boutons morts)
- Étape 2 : projets, dépôts, fichiers, outils avec validations.
- Étape 3 : équipes et managers.
- Étape 4 : connecteurs, MCP, compétences, plugins, tâches planifiées.

**Les bots n'ont AUCUN outil en V1** : pas de fichiers, pas de terminal, pas de web. Désactive-les explicitement chez les deux fournisseurs et teste-le.

## 3. Stack
- Electron (Windows d'abord, sans bloquer macOS et Linux plus tard).
- Interface : React, TypeScript, Tailwind, Vite.
- Logique : processus principal Electron en Node et TypeScript, IPC typé avec l'interface. Aucun serveur HTTP, aucun port ouvert.
- Base : SQLite avec migrations, dans le dossier de données de l'utilisateur.
- Distribution : installeur Windows publié dans GitHub Releases, construit par la CI. Pas de Docker.
- Monorepo : `apps/desktop` (main, preload, renderer), `packages/shared` (types et schémas de validation).
- Licence proposée : MIT. README en anglais, avec une version française.

## 4. Fournisseurs de modèle
Une interface commune `ModelProvider` (envoyer, streamer, annuler, reprendre une session), deux implémentations :

1. **Abonnement** : pilote le binaire officiel `claude` déjà installé par l'utilisateur, non modifié et non inclus dans l'installeur, en mode non interactif avec sortie JSON en flux.
2. **Clé API** : Claude Agent SDK. La clé est saisie dans les réglages et chiffrée avec `safeStorage` d'Electron.

Le SDK s'appuie sur le binaire Claude Code : vérifie les conditions de redistribution avant de l'embarquer dans l'installeur.

Règles non négociables :
- L'application ne propose jamais son propre « Se connecter avec Claude ».
- Elle ne lit, ne copie, ne stocke et ne journalise jamais les identifiants ou jetons Claude.
- En mode abonnement, l'utilisateur se connecte lui-même dans Claude Code (commande `claude`, puis `/login`).
- Une installation = un seul utilisateur. Aucun partage d'un abonnement entre plusieurs personnes.
- La clé API n'est jamais renvoyée au navigateur ni écrite dans les logs.

Référence : https://code.claude.com/docs/en/legal-and-compliance
Le mode abonnement est à confirmer auprès d'Anthropic avant toute publication.

## 5. Sécurité
- `contextIsolation` et `sandbox` activés, `nodeIntegration` désactivé, CSP stricte.
- Preload minimal ; chaque message IPC est validé côté processus principal.
- Aucune page distante chargée dans l'application ; les liens s'ouvrent dans le navigateur.
- Le rendu Markdown des réponses est assaini. Aucune image distante chargée automatiquement.
- Aucune chaîne venant de l'utilisateur ne passe par un shell : arguments en tableau uniquement.
- La clé API n'est jamais stockée en clair.
- Aucun secret dans le dépôt, scan de secrets en CI.
- Étape 2 : les outils agiront sur le vrai PC. Prévoir un ADR sur l'isolation (dossier de projet autorisé, validations) avant d'en activer un seul.

## 6. Epics
1. **Socle** : monorepo, lint, tests, CI Windows.
2. **Données** : `bots`, `conversations`, `messages`, `settings`. Prévoir `projects` et `teams` dans le modèle documenté, sans les créer encore.
3. **Fournisseurs** : interface, les deux implémentations, faux fournisseur pour les tests.
4. **Bots** : CRUD, éditeur d'avatar, import et export.
5. **Chat** : streaming, arrêt, historique, erreurs.
6. **Interface** : reprendre les maquettes (Accueil, Créer un bot, Chat, Réglages).
7. **Publication** : installeur, README, captures, guide d'installation (dont l'avertissement SmartScreen d'un installeur non signé), CONTRIBUTING, SECURITY.

## 7. Avatars
- Grille 16×16 rendue en SVG, décrite par des données : `{body, eyes, mouth, accessory, color}`.
- Créatures originales (blob, robot, fantôme, champignon). Ne reprendre aucune mascotte ni aucun logo existant, Anthropic compris.
- Respecter `prefers-reduced-motion`.

## 8. Nom
Le nom affiché vit dans **une seule constante**. « Claude » est une marque d'Anthropic : ne pas publier sous « Claude Bot » sans autorisation écrite. Prévoir le renommage avant la première version publique.

## 9. Definition of Done
- Sur un Windows neuf avec Claude Code installé, l'installeur puis la connexion suffisent pour discuter avec un bot. Sans Claude Code, le mode clé API fonctionne.
- Les deux modes sont testés à la main, les tests automatiques passent avec le faux fournisseur.
- Un test prouve qu'un bot ne peut utiliser aucun outil.
- Aucun secret dans la base, les logs ou les exports.
- Lint et typecheck sans erreur, CI verte.
- README suivi pas à pas par quelqu'un d'autre.
