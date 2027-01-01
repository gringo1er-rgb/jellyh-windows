# JellyH Windows

Client Jellyfin natif pour Windows 10/11 x64, en Rust : fenêtre [tao],
moteur [WebView2] (Chromium, déjà présent sur Windows 10/11), bundle web
JellyH identique aux clients TV/macOS/Ubuntu embarqué dans l'exe.

Comme WebView2 est Chromium, H.264/AAC/VP9 sont lus nativement — aucun
plugin GStreamer nécessaire.

## Aperçu de l’interface

![Accueil JellyH Windows](docs/screenshots/accueil.jpg)

| Fiche film & distribution cliquable | Fiche acteur & filmographie |
| :---: | :---: |
| ![Fiche film JellyH Windows](docs/screenshots/fiche-film.jpg) | ![Fiche acteur JellyH Windows](docs/screenshots/fiche-acteur.jpg) |

| Médiathèque paginée & filtres de tri | Autorisation Connexion rapide (Quick Connect) |
| :---: | :---: |
| ![Médiathèque JellyH Windows](docs/screenshots/mediatheque.jpg) | ![Connexion rapide JellyH Windows](docs/screenshots/connexion-rapide.jpg) |

## Nouveauté 0.2.5 — fiches acteurs cliquables avec filmographie

- Cliquer ou valider une vignette d’acteur dans la « Distribution » d’un film ou d’un épisode ouvre sa fiche complète : portrait, dates et lieu de naissance, biographie extensible, et grilles **Films** et **Séries** (y compris apparitions en invité) (bundle TV **0.5.6**).

## Nouveauté 0.2.4 — correction des épisodes orphelins (ex. dossier Temp)

- Plus d’épisodes de séries aléatoires ni de file de lecture polluée pour les fichiers vidéo isolés dans un dossier temporaire (bundle TV **0.5.4**).

## Nouveauté 0.2.3 — correction effective des tuiles séries en doublon

- Intègre le bundle web régénéré (**0.5.3**) corrigeant définitivement les tuiles séries en doublon et la navigation sur l’accueil.

## Nouveauté 0.2.2 — correction des tuiles séries en doublon

- **Plus de tuiles série en double ni de blocage de navigation** dans « Ajouts récents » et les médiathèques (bundle TV **0.5.2**).

## Nouveauté 0.2.1 — résumé complet sur les fiches film et épisode

- **Résumé complet sur les fiches Film et Épisode** : aperçu élargi jusqu’à 5 lignes et, dès qu’un résumé est tronqué, bouton **« Résumé complet »** (ou clic direct sur le texte) ouvrant une fenêtre de lecture défilable (molette ou flèches Haut/Bas, fermeture via `Échap`).
- **Accueil et médiathèques inchangés**. Bundle JellyH TV **0.5.1**.

## Nouveauté 0.2.0 — interface modernisée, navigation fluide et Connexion rapide

- **Navigation fluide 60 fps (*smooth*)** : défilement animé `cubic ease-out` interruptible sur l’accueil (rangées horizontales et étagère verticale), les médiathèques, les fiches (épisodes et distribution), la recherche et le rail latéral.
- **Interface modernisée (identité JellyH préservée)** : zoom subtil et halo cyan doux au survol/focus, surbrillance de la rangée active, crossfade cinématique des décors avec pré-décodage asynchrone (`img.decode()`), dégradés Hero adoucis, note (`★`) et durée ajoutées au bandeau Hero, barres de progression et badges « Vu » affinés, badge de version **`v0.2.0`** pilule sous le logo.
- **Autorisation Connexion rapide (Quick Connect)** : bouton « **Connexion rapide** » en bas du rail latéral pour saisir le code à 6 chiffres affiché sur un autre appareil (TV Samsung, téléphone, navigateur…) et l’autoriser en un clic (`POST /QuickConnect/Authorize`), avec sélecteur de compte pour les administrateurs et avertissement si désactivé côté serveur.
- **Intégration Windows soignée** : barre de titre sombre native Windows 10/11 (`Theme::Dark`), fond WebView2 `#0b1118` sans flash blanc au démarrage, pilule « Tirer pour actualiser » en verre dépoli.
- **Bundle JellyH TV 0.5.0** (restauration du focus renforcée au retour de fiche, respect intégral de `prefers-reduced-motion`).

## Nouveauté 0.1.9 — infos média et suppression selon les droits

- **Bouton « Infos média »** sur les fiches film/épisode : conteneur, taille, débit, pistes vidéo/audio/sous-titres, chemin du fichier (si le serveur l'expose).
- **Bouton « Supprimer »** affiché seulement si le compte y est autorisé côté serveur ; avec le droit approprié, option d'effacer aussi le fichier sur le disque.
- Bundle JellyH TV **0.4.22**.

## Nouveauté 0.1.8 — un clic ouvre la fiche, jamais la lecture

- Cliquer une affiche sur l'accueil (y compris « Reprendre la lecture ») ouvre **la fiche** du film ou de l'épisode au lieu de lancer la vidéo ; lecture via les boutons « Lire » / « Reprendre ». Bundle JellyH TV **0.4.21**.

## Nouveauté 0.1.7 — recherche au clavier physique

- La page **Rechercher** accepte le **clavier réel** : frappe directe (lettres, chiffres, ponctuation, espace, retour arrière), résultats lancés après une courte pause. Le clavier virtuel reste utilisable à la souris.
- Bundle JellyH TV **0.4.19**.

## Nouveauté 0.1.6 — titres supprimés : plus d'écran vide

- **Clic sur un titre disparu** (effacé du serveur mais encore proposé par l'accueil) : au lieu d'une page blanche en apparence figée, la fiche affiche « **Titre indisponible** » avec un bouton Retour actif.
- Fiche robuste : saisons, épisodes et distribution ne peuvent plus faire échouer toute la page si le serveur les refuse.
- Bundle JellyH TV **0.4.18**.

## Nouveauté 0.1.5 — médiathèques paginées et lecture des séries corrigée

- **Les médiathèques chargent les titres par pages de 48** au lieu de tout charger d'un coup : ouverture plus rapide, mémoire maîtrisée, et accès à l'intégralité du catalogue via les boutons « Page précédente / suivante » (plus de plafond à 1 000 titres).
- **Une erreur réseau** affiche un message et un bouton **Réessayer** au lieu d'une médiathèque vide ; un catalogue qui rétrécit se recale sur la dernière page valide.
- **Bouton « Lecture » d'une fiche série** : la recherche du prochain épisode non vu utilisait un paramètre que le serveur ignore silencieusement — un contenu d'une autre médiathèque pouvait démarrer. Utilise désormais l'endpoint officiel `/Shows/NextUp`, avec repli sur le premier épisode.
- **Retour de fiche** : l'affiche ouverte retrouve exactement le focus, même si une page arrivait en retard.
- Bundle JellyH TV **0.4.17**.

## Nouveauté 0.1.4 — serveur et session conservés après fermeture

JellyH utilise maintenant une adresse locale interne stable pour retrouver les
serveurs et les sessions enregistrés. Après une mise à jour depuis la 0.1.3 ou
une version antérieure, renseignez le serveur et connectez-vous une dernière
fois en laissant « Se souvenir de moi » activé. Si le port local 41737 est
occupé, JellyH affiche une erreur sans changer d’adresse ni effacer la session.

### 0.1.3 — loupe souris et sortie de recherche (bundle TV 0.4.15)

- **Loupe souris débloquée** : la loupe ronde (accueil, médiathèques, fiches, recherche) réagit maintenant de façon fiable au pointeur — gestion `click` + `pointerup` + `touchend` avec anti-rebond, cible élargie et zone cliquable au-dessus des autres couches. Un clic de souris ouvre la recherche du premier coup.
- **Sortie de la recherche fiable** : la page de recherche libère désormais le routeur (événement `viewshow`), donc Retour/Escape, la touche Retour et la flèche gauche ne gèlent plus la navigation ; la flèche gauche depuis le clavier virtuel ramène au rail.
- Bundle web commun **JellyH TV 0.4.15** (mêmes correctifs que la TV 0.4.14/0.4.15), exe autonome et installeur NSIS reconstruits depuis le même build.

## Raccourcis

| Touche | Action |
|---|---|
| F5 ou Ctrl+R | Recharger |
| F11 | Plein écran |
| Ctrl+Q / Ctrl+W | Quitter |
| Ctrl+`+` / Ctrl+`-` / Ctrl+0 | Zoom |

## Construire

1. Embarquer le bundle commun (depuis le WGT TV publié) :
   ```bash
   python3 prepare_web.py ../jellyh-tizen   # arbre TV reconstruit (0.4.15)
   ```
2. Croiser l'exe MSVC dans Docker (cargo-xwin) :
   ```bash
   bash build.sh
   ```
   L'artefact est `out/JellyH-windows-x64.exe`.

## Installer

Récupérer l'exe depuis la page [Releases](../../releases) et le poser où
l'on veut (dossier personnel recommandé). Au premier lancement, Windows
peut afficher « Windows a protégé ton PC » (exe non signé) :
« Plus d'informations » → « Exécuter ».

Données (session, préférences) : `%LOCALAPPDATA%\JellyH`.

## Smoke test

Pour vérifier la persistance du bundle dans Chromium, installez Playwright et
son Chromium, préparez `assets/`, puis lancez `cargo build --example
persistence_probe` et `node tests/restart-session.cjs`. Le test ferme le serveur
interne et le navigateur entre les deux lancements, et vérifie que le second
affiche l’accueil sans réauthentification.

Le fixture Jellyfin tourne sur the-beast ; sur la machine Windows :
```powershell
powershell -File tests\run_smoke.ps1 -Fixture http://192.168.1.201:<port>
```

[tao]: https://github.com/tauri-apps/tao
[WebView2]: https://learn.microsoft.com/microsoft-edge/webview2/
