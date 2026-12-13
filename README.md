# JellyH Windows

Client Jellyfin natif pour Windows 10/11 x64, en Rust : fenêtre [tao],
moteur [WebView2] (Chromium, déjà présent sur Windows 10/11), bundle web
JellyH identique aux clients TV/macOS/Ubuntu embarqué dans l'exe.

Comme WebView2 est Chromium, H.264/AAC/VP9 sont lus nativement — aucun
plugin GStreamer nécessaire.

## Nouveauté 0.1.3 — loupe souris et sortie de recherche (bundle TV 0.4.15)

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

Le fixture Jellyfin tourne sur the-beast ; sur la machine Windows :
```powershell
powershell -File tests\run_smoke.ps1 -Fixture http://192.168.1.201:<port>
```

[tao]: https://github.com/tauri-apps/tao
[WebView2]: https://learn.microsoft.com/microsoft-edge/webview2/
