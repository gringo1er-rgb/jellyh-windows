#!/usr/bin/env bash
# Construction officielle JellyH Windows : exe x86_64-pc-windows-msvc croisé
# via cargo-xwin (méthode documentée par Tauri), dans un conteneur Debian
# pour ne rien installer sur l'hôte.
set -euo pipefail
cd "$(dirname "$0")"
test -d assets/www || { echo "Assets manquants : lancez d'abord python3 prepare_web.py <WGT JellyH TV>"; exit 1; }
# Icône applicative : régénérer icon.res si icon.ico a changé (llvm-rc sur l'hôte).
if [ icon.ico -nt icon.res ] || [ ! -f icon.res ]; then
  llvm-rc /nologo resource.rc /fo icon.res
fi
docker run --rm \
  -v "$PWD":/src -v jellyh-win-xwin:/root/.cache/cargo-xwin -w /src \
  rust:1-bookworm \
  bash -euo pipefail -c '
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y -qq --no-install-recommends ca-certificates curl clang lld >/dev/null
    rustup target add x86_64-pc-windows-msvc
    if [ ! -x "$(command -v cargo-xwin)" ]; then
      curl -fsSL https://github.com/rust-cross/cargo-xwin/releases/download/v0.24.2/cargo-xwin-v0.24.2.x86_64-unknown-linux-musl.tar.gz -o /tmp/cargo-xwin.tar.gz
      echo "b17075336a26dbbb11e6ad02c91b198da175f2fab7e252ca60cce532ab61337d  /tmp/cargo-xwin.tar.gz" | sha256sum -c
      tar xzf /tmp/cargo-xwin.tar.gz -C /usr/local/cargo/bin
    fi
    cargo xwin build --release --target x86_64-pc-windows-msvc
    mkdir -p out
    cp target/x86_64-pc-windows-msvc/release/jellyh.exe out/JellyH-windows-x64.exe
    (cd out && sha256sum JellyH-windows-x64.exe > JellyH-windows-x64.exe.sha256)
    ls -l out/
  '
