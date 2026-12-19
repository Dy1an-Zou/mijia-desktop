//! Offline comparison host. Builds only the existing overview inside Tauri, with a
//! separate WebView profile and no native device, login, updater or tray commands.
//! The Vite fixture is supplied by scripts/native-windows.mjs, never by a user URL.
#![cfg_attr(windows, windows_subsystem = "windows")]
use std::{
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};
use tauri::{WebviewUrl, WebviewWindowBuilder};

struct Probe {
    start: Instant,
    path: PathBuf,
    finished: AtomicBool,
}
fn measured(state: &Probe, data: serde_json::Value) -> Result<(), String> {
    if let Some(phase) = data.get("progress").and_then(|value| value.as_array()) {
        if phase.len() <= 8 && phase.iter().all(|v| v.is_u64()) {
            let file = state.path.with_file_name("progress.json");
            std::fs::write(file, serde_json::json!(phase).to_string())
                .map_err(|_| "io".to_string())?;
        }
        return Ok(());
    }
    if data["count"] != 17
        || !data["ready"].is_u64()
        || !data["previewMs"].is_number()
        || data["timings"]
            .as_array()
            .is_none_or(|v| v.len() != 100 || v.iter().any(|n| !n.is_number()))
    {
        return Err("fixture".into());
    }
    if state.finished.swap(true, Ordering::AcqRel) {
        return Ok(());
    }
    let report = serde_json::json!({
        "hostMs":state.start.elapsed().as_secs_f64()*1000.0,
        "count":data["count"],"timings":data["timings"],"pid":std::process::id(),
        "ready":data["ready"],"previewMs":data["previewMs"],"updated":data["updated"].as_u64(),
        "fixtureStart":data["fixtureStart"].as_u64(), "wake":data["wake"].as_u64()
    });
    std::fs::write(&state.path, report.to_string()).map_err(|_| "io".to_string())
}

fn main() {
    let start = Instant::now();
    let context = tauri::generate_context!();
    if context.config().identifier != "io.mijiadesktop.offline.compare"
        || !context.config().app.windows.is_empty()
        || !matches!(
            context.config().build.frontend_dist.as_ref(),
            Some(tauri::utils::config::FrontendDist::Directory(_))
        )
    {
        std::process::exit(8);
    }
    let dir = std::env::current_exe()
        .unwrap()
        .parent()
        .unwrap()
        .to_path_buf();
    let path = dir.join("comparison.json");
    let wait = dir.join("finish");
    // Never wait on a previous WebView profile during close/relaunch.
    let profile = dir.join(format!("test-profile-{}", std::process::id()));
    let probe = Probe {
        start,
        path,
        finished: AtomicBool::new(false),
    };
    tauri::Builder::default()
        .setup(move |app| {
            let window =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .visible(false)
                    .focused(false)
                    .skip_taskbar(true)
                    .decorations(false)
                    .inner_size(1440.0, 930.0)
                    .data_directory(profile)
                    // Keep the measurement channel separate from the legacy
                    // command bridge. Only numerical results are accepted.
                    .on_document_title_changed(move |_, title| {
                        let Some(raw) = title.strip_prefix("FIXTURE:") else {
                            return;
                        };
                        if raw.len() > 4096 {
                            return;
                        }
                        if let Ok(data) = serde_json::from_str(raw) {
                            let _ = measured(&probe, data);
                        }
                    })
                    .build()?;
            assert!(!window.is_visible()?);
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                while !wait.exists() && start.elapsed() < Duration::from_secs(30) {
                    std::thread::sleep(Duration::from_millis(50));
                }
                handle.exit(if wait.exists() { 0 } else { 9 });
            });
            Ok(())
        })
        .run(context)
        .expect("offline comparison");
}
