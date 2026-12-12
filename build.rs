// Le lien MSVC reçoit l'icône applicative (explorateur + barre des tâches)
// pré-compilée par llvm-rc depuis resource.rc (voir build.sh).
fn main() {
    if std::env::var("CARGO_CFG_WINDOWS").is_ok() {
        // lld-link accepte les .res en entrée positionnelle (le /RES: de link.exe
        // n'est pas implémenté par rust-lld) — chemin absolu, le cwd du lieur varie.
        let res = std::path::Path::new(&env!("CARGO_MANIFEST_DIR")).join("icon.res");
        println!("cargo:rustc-link-arg={}", res.display());
    }
    println!("cargo:rerun-if-changed=icon.res");
}
