use std::fs;
use std::path::{Path, PathBuf};

/// Upstream `tauri-winres` escapes `'` as `\'` inside generated `.rc` files, which breaks
/// Windows `RC.EXE` whenever the repo lives under a user directory containing an apostrophe
/// (for example `C:\Users\Burak's Asus\...`). When that happens, stage `icons/icon.ico` into
/// an apostrophe-free temp path for the duration of `RC.EXE` and clean it up immediately after.
fn stage_windows_icon_if_needed(icon_path: &Path) -> Option<PathBuf> {
    if !cfg!(target_os = "windows") {
        return None;
    }

    let canonical = fs::canonicalize(icon_path).ok()?;
    if !canonical.to_string_lossy().contains('\'') {
        return None;
    }

    let candidate_dirs = [
        std::env::var_os("TEMP"),
        std::env::var_os("TMP"),
        std::env::var_os("PUBLIC"),
        std::env::var_os("ProgramData"),
    ];

    let pid = std::process::id();
    for dir in candidate_dirs.into_iter().flatten() {
        let dir_path = PathBuf::from(dir);
        if dir_path.to_string_lossy().contains('\'') || !dir_path.is_dir() {
            continue;
        }
        let staged = dir_path.join(format!("mino-rooftop-icon-{pid}.ico"));
        if fs::copy(icon_path, &staged).is_ok() {
            return Some(staged);
        }
    }

    None
}

fn main() {
    println!("cargo:rerun-if-changed=icons/icon.ico");
    let icon_path = Path::new("icons/icon.ico");
    let staged_icon = stage_windows_icon_if_needed(icon_path);

    let result = if let Some(ref staged) = staged_icon {
        let windows = tauri_build::WindowsAttributes::new().window_icon_path(staged);
        tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
    } else {
        tauri_build::try_build(tauri_build::Attributes::new())
    };

    if let Some(staged) = staged_icon {
        let _ = fs::remove_file(staged);
    }

    result.expect("failed to run tauri-build");
}
