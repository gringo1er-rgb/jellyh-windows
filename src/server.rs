//! Mini-serveur HTTP loopback : sert le bundle JellyH embarqué dans le binaire.
//! Une origine stable permet à WebView2 de retrouver le localStorage de JellyH.

use jellyh::assets::{mime_for, resolve_asset};
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::thread;
use std::time::Duration;

const CSP: &str = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; \
style-src 'self' 'unsafe-inline'; connect-src 'self' http: https: ws: wss:; \
img-src 'self' data: blob: http: https:; media-src 'self' blob: data: http: https:; \
font-src 'self' data:; worker-src 'self' blob:; \
frame-src https://www.youtube.com https://www.youtube-nocookie.com; \
object-src 'none'; base-uri 'self'; frame-ancestors 'none'";

// Ne pas modifier entre les versions : le port fait partie de l'origine Web.
pub const APP_PORT: u16 = 41737;

/// En production, ne jamais retomber sur un autre port en cas d'occupation :
/// cela ouvrirait la WebView avec un profil de stockage vide pour cette origine.
pub fn start(smoke: bool) -> std::io::Result<u16> {
    let bind_port = if smoke { 0 } else { APP_PORT };
    let listener = TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, bind_port))?;
    let port = listener.local_addr()?.port();
    thread::spawn(move || {
        for stream in listener.incoming() {
            if let Ok(stream) = stream {
                thread::spawn(|| {
                    let _ = serve(stream);
                });
            }
        }
    });
    Ok(port)
}

fn serve(mut stream: TcpStream) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(5)))?;
    stream.set_write_timeout(Some(Duration::from_secs(120)))?;
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line)? == 0 {
        return Ok(());
    }
    let mut header_bytes = 0usize;
    loop {
        let mut header = String::new();
        let read = reader.read_line(&mut header)?;
        header_bytes += read;
        if read == 0 || header == "\r\n" || header_bytes > 65536 {
            break;
        }
    }
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let target = parts.next().unwrap_or("");
    let head_only = method == "HEAD";
    let (status, reason, body) = match method {
        "GET" | "HEAD" => match resolve_asset(target) {
            Some(bytes) => ("200", "OK", Some(bytes)),
            None => ("404", "Not Found", None),
        },
        _ => ("405", "Method Not Allowed", None),
    };
    let mime = mime_for(target.split(['?', '#']).next().unwrap_or(target));
    let response_head = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: {mime}\r\nContent-Length: {}\r\n\
         Content-Security-Policy: {CSP}\r\nX-Content-Type-Options: nosniff\r\n\
         Referrer-Policy: no-referrer\r\nPermissions-Policy: camera=(), microphone=(), geolocation=()\r\n\
         Cache-Control: no-store\r\nConnection: close\r\n\r\n",
        body.map_or(0, <[u8]>::len)
    );
    stream.write_all(response_head.as_bytes())?;
    if !head_only {
        if let Some(bytes) = body {
            stream.write_all(bytes)?;
        }
    }
    Ok(())
}
