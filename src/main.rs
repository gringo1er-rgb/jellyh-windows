//! JellyH pour Windows — client Jellyfin natif (Rust + WebView2).
//! Fenêtre tao unique, bundle web JellyH embarqué servi en loopback,
//! raccourcis clavier, instance unique (mutex nommé), mode smoke test.
//! Le moteur est WebView2 (Chromium d'Edge), présent sur Windows 10/11 ;
//! H.264/AAC sont donc natifs, sans plugin GStreamer.
#![windows_subsystem = "windows"]

mod server;

use jellyh::assets::resolve_asset;
use std::cell::Cell;
use std::env;
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::process::exit;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use tao::{
    event::{ElementState, Event, KeyEvent, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    keyboard::{KeyCode, ModifiersState},
    window::{Fullscreen, Icon, Theme, WindowBuilder},
};
use url::Url;
use wry::{WebViewBuilder, WebViewBuilderExtWindows};

/// Garde de navigation : seule l'origine exacte du serveur loopback est autorisée.
/// Une comparaison de préfixe suffirait à laisser passer « http://127.0.0.1:***@evil.com/ ».
fn same_origin(base: &Url, candidate: &str) -> bool {
    match Url::parse(candidate) {
        Ok(url) => {
            url.scheme() == base.scheme()
                && url.host_str() == base.host_str()
                && url.port_or_known_default() == base.port_or_known_default()
        }
        Err(_) => false,
    }
}

/// Verrou d'instance unique : mutex nommé Windows. Le handle est volontairement
/// oublié jusqu'à la fin du processus — le noyau le libère à la sortie, y compris
/// en cas de crash (pas de fichier stale à nettoyer).
fn acquire_single_instance() -> bool {
    use windows_sys::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
    use windows_sys::Win32::System::Threading::CreateMutexW;
    let name: Vec<u16> = "Local\\jellyh-windows-single-instance\0".encode_utf16().collect();
    let handle = unsafe { CreateMutexW(std::ptr::null(), 1, name.as_ptr()) };
    if handle.is_null() {
        // Ne pas empêcher l'app de démarrer si l'API échoue.
        return true;
    }
    let last = unsafe { GetLastError() };
    last != ERROR_ALREADY_EXISTS
}

/// Icône de la fenêtre, décodée depuis le PNG embarqué (RGBA 8 bits attendu,
/// ce qu'est icon.png dans le bundle : 512×512).
fn window_icon() -> Option<Icon> {
    let bytes = resolve_asset("icon.png")?;
    let mut reader = png::Decoder::new(std::io::Cursor::new(bytes)).read_info().ok()?;
    let expected = {
        let info = reader.info();
        matches!(
            (info.color_type, info.bit_depth),
            (png::ColorType::Rgba, png::BitDepth::Eight)
        )
    };
    if !expected {
        return None;
    }
    let mut buf = vec![0u8; reader.output_buffer_size()];
    let info = reader.next_frame(&mut buf).ok()?;
    Icon::from_rgba(buf, info.width, info.height).ok()
}

/// En mode smoke, chaque ligne du pilote est écrite dans JELLYH_SMOKE_LOG
/// (le binaire est sans console ; le runner relit le fichier ensuite).
type SmokeLog = Arc<Mutex<Option<File>>>;

fn emit(log: &SmokeLog, line: &str) {
    if let Some(file) = log.lock().unwrap().as_mut() {
        let _ = writeln!(file, "{line}");
        let _ = file.flush();
    }
}

fn show_startup_error(message: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
    let message: Vec<u16> = message.encode_utf16().chain([0]).collect();
    let title: Vec<u16> = "JellyH".encode_utf16().chain([0]).collect();
    unsafe { MessageBoxW(std::ptr::null_mut(), message.as_ptr(), title.as_ptr(), MB_OK | MB_ICONERROR) };
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.iter().any(|a| a == "--version" || a == "-V") {
        println!("JellyH {} (Windows)", env!("CARGO_PKG_VERSION"));
        return;
    }
    let smoke: Option<String> = args
        .iter()
        .position(|a| a == "--smoke")
        .and_then(|i| args.get(i + 1))
        .cloned();

    if smoke.is_none() && !acquire_single_instance() {
        return;
    }

    // Dossier de données WebView2 : %LOCALAPPDATA%\JellyH, jamais à côté de
    // l'exe (Program Files est en lecture seule). En smoke : répertoire jetable.
    let data_dir = match &smoke {
        Some(_) => env::temp_dir().join(format!("jellyh-smoke-{}", std::process::id())),
        None => env::var("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|_| env::temp_dir())
            .join("JellyH"),
    };
    let _ = fs::create_dir_all(&data_dir);
    env::set_var("WEBVIEW2_USER_DATA_FOLDER", &data_dir);

    let log: SmokeLog = Arc::new(Mutex::new(smoke.as_ref().and_then(|_| {
        env::var("JELLYH_SMOKE_LOG")
            .ok()
            .and_then(|p| OpenOptions::new().create(true).write(true).truncate(true).open(p).ok())
    })));

    // En smoke, le watchdog tue le processus si le pilote ne rend pas la main.
    if smoke.is_some() {
        let log_watch = log.clone();
        thread::spawn(move || {
            thread::sleep(Duration::from_secs(240));
            emit(&log_watch, "SMOKE FAIL : délai dépassé (240 s)");
            exit(2);
        });
    }

    let port = match server::start(smoke.is_some()) {
        Ok(port) => port,
        Err(error) => {
            if smoke.is_some() {
                emit(&log, &format!("SMOKE FAIL : serveur interne : {error}"));
            } else {
                show_startup_error(&format!(
                    "Impossible d’ouvrir l’adresse locale 127.0.0.1:{}. Fermez l’application qui utilise ce port, puis relancez JellyH.\n\n{error}",
                    server::APP_PORT
                ));
            }
            exit(1);
        }
    };
    let base = format!("http://127.0.0.1:{port}");
    let base_url = Url::parse(&base).expect("URL loopback invalide");
    let entry = format!("{base}/www/index.html");
    let driver: Option<String> = smoke
        .as_ref()
        .map(|url| include_str!("../tests/smoke-driver.js").replace("__FIXTURE__", url));

    let event_loop = EventLoop::new();
    let mut window_builder = WindowBuilder::new()
        .with_title("JellyH")
        .with_theme(Some(Theme::Dark))
        .with_inner_size(tao::dpi::LogicalSize::new(1280.0, 800.0))
        .with_min_inner_size(tao::dpi::LogicalSize::new(860.0, 540.0));
    if let Some(icon) = window_icon() {
        window_builder = window_builder.with_window_icon(Some(icon));
    }
    let window = window_builder
        .build(&event_loop)
        .expect("Impossible de créer la fenêtre");

    let smoke_mode = driver.is_some();
    let log_ipc = log.clone();
    let mut builder = WebViewBuilder::new()
        .with_url(&entry)
        .with_background_color((11, 17, 24, 255))
        .with_clipboard(true)
        .with_navigation_handler({
            let base_url = base_url.clone();
            move |url: String| same_origin(&base_url, &url)
        })
        .with_ipc_handler(move |request: wry::http::Request<String>| {
            if !smoke_mode {
                return;
            }
            let message = request.body();
            emit(&log_ipc, message);
            if message.contains(r#""type":"done""#) {
                let failed = message
                    .split(r#""failed":"#)
                    .nth(1)
                    .and_then(|rest| rest.trim_end_matches('}').parse::<u32>().ok())
                    .unwrap_or(9);
                emit(
                    &log_ipc,
                    &format!(
                        "SMOKE {} : {} échec(s)",
                        if failed == 0 { "PASS" } else { "FAIL" },
                        failed
                    ),
                );
                exit(if failed == 0 { 0 } else { 1 });
            }
        })
        // Comportement « application » : pas de menu contextuel ni de raccourcis
        // propres au navigateur, tout passe par nos propres touches.
        .with_default_context_menus(false)
        .with_browser_accelerator_keys(false);
    if let Some(driver) = driver {
        builder = builder.with_initialization_script(driver).with_incognito(true);
    }
    let webview = builder.build(&window).expect("Impossible de créer la WebView");

    let modifiers = Cell::new(ModifiersState::empty());
    let fullscreen = Cell::new(false);
    let zoom = Cell::new(1.0_f64);

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => *control_flow = ControlFlow::Exit,
            Event::WindowEvent {
                event: WindowEvent::ModifiersChanged(state),
                ..
            } => modifiers.set(state),
            Event::WindowEvent {
                event:
                    WindowEvent::KeyboardInput {
                        event:
                            KeyEvent {
                                state: ElementState::Pressed,
                                physical_key: code,
                                ..
                            },
                        ..
                    },
                ..
            } => {
                let ctrl = modifiers.get().control_key() || modifiers.get().super_key();
                match code {
                    _ if ctrl => match code {
                        KeyCode::KeyQ | KeyCode::KeyW => *control_flow = ControlFlow::Exit,
                        KeyCode::KeyR => {
                            let _ = webview.reload();
                        }
                        KeyCode::Equal | KeyCode::NumpadAdd => {
                            let next = (zoom.get() + 0.1).min(3.0);
                            zoom.set(next);
                            let _ = webview.zoom(next);
                        }
                        KeyCode::Minus | KeyCode::NumpadSubtract => {
                            let next = (zoom.get() - 0.1).max(0.5);
                            zoom.set(next);
                            let _ = webview.zoom(next);
                        }
                        KeyCode::Digit0 | KeyCode::Numpad0 => {
                            zoom.set(1.0);
                            let _ = webview.zoom(1.0);
                        }
                        _ => {}
                    },
                    KeyCode::F5 => {
                        let _ = webview.reload();
                    }
                    KeyCode::F11 => {
                        let on = !fullscreen.get();
                        fullscreen.set(on);
                        window.set_fullscreen(on.then_some(Fullscreen::Borderless(None)));
                    }
                    _ => {}
                }
            }
            _ => {}
        }
    });
}
