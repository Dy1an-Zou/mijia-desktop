#![cfg_attr(windows, windows_subsystem = "windows")]
#[cfg(windows)]
fn main() -> std::process::ExitCode {
    let result = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .worker_threads(4)
        .thread_stack_size(2 * 1024 * 1024)
        .build()
        .and_then(|rt| rt.block_on(mijia_desktop::native::serve()));
    match result {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => 23.into(),
        Err(_) => 1.into(),
    }
}
#[cfg(not(windows))]
fn main() {
    eprintln!("Windows is required.");
    std::process::exit(1)
}
