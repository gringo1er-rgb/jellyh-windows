// Lance le vrai serveur de ressources sans ouvrir de fenêtre native.
#[path = "../src/server.rs"]
mod server;

fn main() {
    let port = server::start(std::env::args().any(|arg| arg == "--smoke"))
        .expect("Impossible de lier le serveur interne");
    println!("http://127.0.0.1:{port}/www/index.html");
    let mut stop = String::new();
    let _ = std::io::stdin().read_line(&mut stop);
}
