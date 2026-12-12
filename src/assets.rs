//! Fichiers web embarqués, servis par le serveur HTTP loopback de JellyH.

use include_dir::{include_dir, Dir};

/// Bundle JellyH (base Jellyfin Web 12.4 + adaptateurs desktop), compilé dans le binaire.
static ASSETS: Dir<'static> = include_dir!("$CARGO_MANIFEST_DIR/assets");

/// Résout un chemin de requête (avec ou sans « / » initial, query string, pourcent-encodage)
/// vers le contenu embarqué. Refuse toute évasion hors du répertoire embarqué.
pub fn resolve_asset(requested: &str) -> Option<&'static [u8]> {
    let decoded = percent_encoding::percent_decode(requested.as_bytes())
        .decode_utf8()
        .ok()?;
    let path = decoded.trim();
    if path.is_empty() || path.contains('\0') || path.contains('\\') {
        return None;
    }
    let path = path.split(['?', '#']).next().unwrap_or(path);
    let path = path.strip_prefix('/').unwrap_or(path);
    if path.split('/').any(|segment| segment == "..") {
        return None;
    }
    ASSETS.get_file(path).map(|file| file.contents())
}

/// Type MIME selon l'extension du fichier embarqué.
pub fn mime_for(name: &str) -> &'static str {
    let extension = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match extension.as_str() {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "webmanifest" => "application/manifest+json",
        "txt" | "md" => "text/plain; charset=utf-8",
        "map" => "application/json",
        _ => "application/octet-stream",
    }
}
