fn main() {
    #[cfg(feature = "desktop")]
    {
        if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
            stage_hardware_broker();
            embed_telemetry_payload_digest();
        }
        // Use one shared compatibility resource for the app and native tests.
        // Layered child input windows require Windows 8+ compatibility.
        let windows = tauri_build::WindowsAttributes::new_without_app_manifest();
        tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
            .expect("build desktop resources");
        println!("cargo:rerun-if-changed=windows-app-manifest.xml");
        println!("cargo:rerun-if-changed=windows-compatibility.rc");
        if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
            embed_resource::compile_for_everything(
                "windows-compatibility.rc",
                embed_resource::NONE,
            )
            .manifest_required()
            .expect("embed Windows compatibility manifest");
        }
    }
}

#[cfg(feature = "desktop")]
fn stage_hardware_broker() {
    use sha2::{Digest, Sha256};
    use std::{env, fs, path::PathBuf, process::Command};

    let root = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").expect("crate path"));
    let broker = root.join("hardware-broker");
    // Both Cargo profiles and Tauri's bundler consume the same Broker bytes.
    let output = env::var_os("CARGO_TARGET_DIR")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        // Leave space for Cargo's hashed filenames under long Windows build roots.
        .map(|path| path.join("hb"))
        .unwrap_or_else(|| broker.join("target"));
    let target = env::var("TARGET").expect("Cargo target");
    println!("cargo:rerun-if-changed=hardware-broker/src");
    println!("cargo:rerun-if-changed=hardware-broker/Cargo.toml");
    println!("cargo:rerun-if-changed=hardware-broker/Cargo.lock");
    println!("cargo:rerun-if-changed=../plugins/contract/src");
    println!("cargo:rerun-if-changed=../plugins/contract/data");
    let result = Command::new(env::var_os("CARGO").expect("Cargo executable"))
        .arg("build")
        .arg("--locked")
        .arg("--release")
        .arg("--manifest-path")
        .arg(broker.join("Cargo.toml"))
        .arg("--target")
        .arg(&target)
        .env("CARGO_TARGET_DIR", &output)
        .env_remove("RUSTFLAGS")
        .env_remove("CARGO_ENCODED_RUSTFLAGS")
        .status()
        .expect("build the bundled hardware broker");
    assert!(
        result.success(),
        "failed to build the bundled hardware broker"
    );

    let bytes = fs::read(
        output
            .join(&target)
            .join("release/mijia-hardware-broker.exe"),
    )
    .expect("read the bundled hardware broker");
    let digest = format!("{:x}", Sha256::digest(&bytes));
    let sidecars = root.join("hardware-sidecar");
    fs::create_dir_all(&sidecars).expect("create Windows sidecar directory");
    let sidecar = sidecars.join(format!("mijia-hardware-broker-{target}.exe"));
    if fs::read(&sidecar).ok().as_deref() != Some(bytes.as_slice()) {
        let temporary = sidecar.with_extension(format!("{}.tmp", std::process::id()));
        fs::write(&temporary, &bytes).expect("stage the Windows sidecar");
        fs::rename(temporary, &sidecar).expect("publish the Windows sidecar");
    }
    println!("cargo:rustc-env=MIJIA_BROKER_BUILD_SHA256={digest}");
}

#[cfg(feature = "desktop")]
fn embed_telemetry_payload_digest() {
    use sha2::{Digest, Sha256};

    let manifest = "telemetry-payload/manifest.json";
    println!("cargo:rerun-if-changed={manifest}");
    if let Ok(bytes) = std::fs::read(manifest) {
        println!("cargo:rustc-env=MIJIA_TELEMETRY_PAYLOAD_SHA256={:x}", Sha256::digest(bytes));
    }
}
