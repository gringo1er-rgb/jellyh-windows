# JellyH Windows

Client Jellyfin natif pour Windows 10/11 x64, en Rust : fenêtre [tao],
moteur [WebView2] (Chromium, déjà présent sur Windows 10/11), bundle web
JellyH identique aux clients TV/macOS/Ubuntu embarqué dans l'exe.

Comme WebView2 est Chromium, H.264/AAC/VP9 sont lus nativement — aucun
plugin GStreamer nécessaire.

## Nouveauté 0.1.2 — loupe de recherche

- Une petite **loupe** ronde apparaît en haut à droite de l'accueil, des médiathèques, des fiches et de la recherche : un clic ouvre directement la recherche.
- La recherche propose des filtres **Tout / Films / Séries / Épisodes**, et retient le choix (localStorage, il survit au rechargement de la vue).
- À la souris : cliquer la loupe ouvre la recherche ; le parcours aux flèches reste identique à celui de la TV.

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
   python3 prepare_web.py ../jellyh-tizen/out/JellyH-TV-0.4.12-unsigned.wgt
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
