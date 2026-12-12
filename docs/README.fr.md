<p align="center"><img src="images/banner.svg" alt="Claude Bot, projet non officiel sans lien avec Anthropic" width="100%"></p>

<p align="center"><a href="../README.md">English</a> · <b>Français</b></p>

> [!IMPORTANT]
> **Projet non officiel.** Claude Bot n'est ni créé, ni approuvé, ni soutenu par Anthropic, et n'a aucun lien avec l'entreprise. « Claude » et « Claude Code » sont des marques d'Anthropic.

Application Windows pour créer des petits bots en pixel, chacun avec sa tête, son rôle et ses instructions, et discuter avec eux avec ton abonnement Claude ou ta clé API.

![Accueil](images/home.png)

## Équipes
Choisis un manager et jusqu'à 6 membres, puis donne une mission à l'équipe. Le manager répartit le travail, les membres répondent et le manager rédige la synthèse. Une mission coûte un appel par membre sollicité, plus deux pour le manager.

![Mission d'équipe (réponses de démonstration)](images/team.png)

## Projets
Donne à un bot ou à une équipe un dossier ou des fichiers, avec des notes sur le projet. Les fichiers qui ressemblent à des secrets, les binaires, `node_modules` et les liens sont ignorés. Ce qui est lu est envoyé à Claude : n'ajoute rien de confidentiel.

On peut aussi importer un **dépôt GitHub public** (`proprietaire/nom`) : copie locale en lecture seule, actualisée à la demande.

**Projets de ton compte Claude :** pas d'accès direct, l'application les importe depuis l'export de données de claude.ai (Paramètres → Confidentialité → Exporter les données). Seuls les fichiers de projets du ZIP sont ouverts. Copies en lecture seule ; refais un export pour actualiser.

Trois modes : **lecture seule** ; **manuel** (tu vois les différences et tu appliques) ; **auto** (écrit directement, avec une pause pour les scripts et les grosses suppressions). Chaque changement appliqué peut être annulé. Les bots n'exécutent aucune commande. En mode auto, un texte piégé dans tes fichiers pourrait orienter ce qu'un bot écrit : garde-le pour des dossiers de confiance, de préférence sous git.

## Modèles
Chaque bot a son modèle (Sonnet, Haiku, Opus, Fable selon ton forfait) et son niveau d'effort.

## Logo
Dans les réglages, choisis une créature ou ta propre image.

## Installation
1. [Télécharge l'installeur](https://github.com/LOCALGLOCKUSR/Claude-Bot/releases/latest/download/ClaudeBot-Setup.exe) et lance-le. Tu choisis le dossier.
2. Il n'est pas signé : « Informations complémentaires » puis « Exécuter quand même ».

Ensuite, l'application te prévient des nouvelles versions et les installe.

## Connexion
- **Abonnement :** bouton **Installer Claude Code** dans l'application, choix du disque (environ 300 Mo), puis **Me connecter**. L'application ne lit jamais tes identifiants. Une installation = une personne.
- **Clé API :** colle-la dans les réglages. Elle est chiffrée sur ton ordinateur et l'usage est facturé par Anthropic.

**Vie privée :** avec un abonnement, Claude Code ajoute l'e-mail de ton compte à ce que voit le modèle. Les bots ont pour consigne de ne jamais le répéter, ce qui n'est pas une garantie.

Tu es responsable du respect des [conditions d'Anthropic](https://code.claude.com/docs/en/legal-and-compliance) avec ton compte.

## Licence
[MIT](../LICENSE)
