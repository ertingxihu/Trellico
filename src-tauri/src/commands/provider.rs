use crate::providers::Provider;
use crate::state::AI_PROCESSES;
use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use serde::Serialize;
use std::io::Read;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use uuid::Uuid;

#[derive(Clone, Serialize)]
struct AIOutput {
    process_id: String,
    data: String,
}

#[derive(Clone, Serialize)]
struct AIExit {
    process_id: String,
    code: i32,
}

#[derive(Clone, Serialize)]
struct AIError {
    process_id: String,
    error: String,
}

#[tauri::command]
pub async fn run_provider(
    app: AppHandle,
    provider: Provider,
    message: String,
    folder_path: String,
    session_id: Option<String>,
) -> Result<String, String> {
    // Generate unique process ID
    let process_id = Uuid::new_v4().to_string();
    let process_id_clone = process_id.clone();

    // Create stop flag for this process
    let stop_flag = Arc::new(AtomicBool::new(false));
    let stop_flag_clone = stop_flag.clone();

    // Store the stop flag
    {
        let mut processes = AI_PROCESSES.lock().map_err(|e| e.to_string())?;
        processes.insert(process_id.clone(), stop_flag);
    }

    let app_clone = app.clone();

    std::thread::spawn(move || {
        eprintln!("🍞🍞[rust][run_provider] thread started, provider={:?}, process_id={}", provider, process_id_clone);
        let result = run_provider_process(
            &app_clone,
            provider,
            &message,
            &folder_path,
            session_id.as_deref(),
            &process_id_clone,
            stop_flag_clone,
        );

        eprintln!("🍞🍞[rust][run_provider] process finished, result={:?}", result.as_ref().map(|c| *c));

        // Remove process from tracking
        if let Ok(mut processes) = AI_PROCESSES.lock() {
            processes.remove(&process_id_clone);
        }

        match result {
            Ok(code) => {
                eprintln!("🍞🍞[rust][run_provider] emitting ai-exit code={}", code);
                let _ = app_clone.emit(
                    "ai-exit",
                    AIExit {
                        process_id: process_id_clone,
                        code,
                    },
                );
            }
            Err(e) => {
                eprintln!("🍞🍞[rust][run_provider] emitting ai-error: {}", e);
                let _ = app_clone.emit(
                    "ai-error",
                    AIError {
                        process_id: process_id_clone,
                        error: e,
                    },
                );
            }
        }
    });

    Ok(process_id)
}

#[tauri::command]
pub fn stop_provider(process_id: Option<String>) -> Result<(), String> {
    let processes = AI_PROCESSES.lock().map_err(|e| e.to_string())?;

    if let Some(pid) = process_id {
        // Stop specific process
        if let Some(stop_flag) = processes.get(&pid) {
            stop_flag.store(true, Ordering::SeqCst);
        }
    } else {
        // Stop all processes
        for stop_flag in processes.values() {
            stop_flag.store(true, Ordering::SeqCst);
        }
    }

    Ok(())
}

#[derive(Clone, Serialize)]
pub struct ProviderStatus {
    pub available: bool,
    pub error: Option<String>,
    pub error_type: Option<String>, // "not_installed", "not_logged_in", "unknown"
    pub auth_instructions: Option<String>, // Instructions for authenticating
}

#[tauri::command]
pub fn check_provider_available(provider: Provider) -> ProviderStatus {
    // Find binary (GUI apps don't inherit shell PATH)
    let binary_path = match provider.find_binary() {
        Some(path) => path,
        None => {
            return ProviderStatus {
                available: false,
                error: Some(provider.not_installed_message()),
                error_type: Some("not_installed".to_string()),
                auth_instructions: None,
            };
        }
    };

    // Verify it runs
    match std::process::Command::new(&binary_path)
        .arg("--version")
        .output()
    {
        Ok(output) if output.status.success() => {
            // Binary works, now check authentication
            match provider.check_authenticated() {
                Ok(()) => ProviderStatus {
                    available: true,
                    error: None,
                    error_type: None,
                    auth_instructions: None,
                },
                Err(auth_error) => ProviderStatus {
                    available: false,
                    error: Some(auth_error),
                    error_type: Some("not_logged_in".to_string()),
                    auth_instructions: Some(provider.auth_instructions().to_string()),
                },
            }
        }
        Ok(output) => {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let stdout = String::from_utf8_lossy(&output.stdout);
            let combined = format!("{} {}", stderr, stdout);

            // Check if it's an auth error
            if provider.is_auth_error(&combined) {
                ProviderStatus {
                    available: false,
                    error: Some(provider.not_logged_in_message().to_string()),
                    error_type: Some("not_logged_in".to_string()),
                    auth_instructions: Some(provider.auth_instructions().to_string()),
                }
            } else {
                ProviderStatus {
                    available: false,
                    error: Some(format!("{} error: {}", provider.display_name(), stderr)),
                    error_type: Some("unknown".to_string()),
                    auth_instructions: None,
                }
            }
        }
        Err(e) => ProviderStatus {
            available: false,
            error: Some(format!("Failed to run {}: {}", provider.display_name(), e)),
            error_type: Some("not_installed".to_string()),
            auth_instructions: None,
        },
    }
}

fn run_provider_process(
    app: &AppHandle,
    provider: Provider,
    message: &str,
    folder_path: &str,
    session_id: Option<&str>,
    process_id: &str,
    stop_flag: Arc<AtomicBool>,
) -> Result<i32, String> {
    match provider {
        Provider::ClaudeCode => run_claude_sdk_bridge(
            app,
            message,
            folder_path,
            session_id,
            process_id,
            stop_flag,
        ),
        Provider::Codex => run_codex_direct(
            app,
            message,
            folder_path,
            session_id,
            process_id,
            stop_flag,
        ),
        Provider::Amp => run_pty_provider(
            app, provider, message, folder_path, session_id, process_id, stop_flag,
        ),
    }
}

/// Find a Node.js binary by checking common installation paths.
/// GUI apps on macOS don't inherit the user's shell PATH.
pub fn find_node_binary() -> Option<PathBuf> {
    let home = std::env::var("HOME").ok()?;

    let candidates = vec![
        "/opt/homebrew/bin/node".to_string(),
        "/usr/local/bin/node".to_string(),
        format!("{}/.local/bin/node", home),
        format!("{}/.nvm/current/bin/node", home),
        "/usr/bin/node".to_string(),
    ];

    // Also check NVM versions directory for the latest installed version
    let nvm_dir = format!("{}/.nvm/versions/node", home);
    if let Ok(entries) = std::fs::read_dir(&nvm_dir) {
        let mut versions: Vec<String> = entries
            .filter_map(|e| e.ok())
            .filter_map(|e| e.file_name().into_string().ok())
            .collect();
        versions.sort();
        if let Some(latest) = versions.last() {
            let nvm_node = format!("{}/{}/bin/node", nvm_dir, latest);
            if PathBuf::from(&nvm_node).exists() {
                return Some(PathBuf::from(nvm_node));
            }
        }
    }

    for path_str in &candidates {
        let path = PathBuf::from(path_str);
        if path.exists() {
            return Some(path);
        }
    }

    // Fallback: try `which` (works in dev mode with inherited PATH)
    if let Ok(output) = std::process::Command::new("which")
        .arg("node")
        .output()
    {
        if output.status.success() {
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !path.is_empty() {
                return Some(PathBuf::from(path));
            }
        }
    }

    None
}

/// Resolve the path to the bridge script.
/// In dev mode: use the script from the project root's bridge/ directory.
/// In production: use the bundled resource.
fn resolve_bridge_path(app: &AppHandle) -> Result<PathBuf, String> {
    // Production: bundled resource
    if let Ok(resource_dir) = app.path().resource_dir() {
        let resource_path = resource_dir.join("bridge").join("claude-bridge.mjs");
        if resource_path.exists() {
            return Ok(resource_path);
        }
    }

    // Development: relative to Cargo manifest directory
    let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("bridge")
        .join("claude-bridge.mjs");

    if dev_path.exists() {
        return Ok(dev_path);
    }

    Err("Bridge script not found. Ensure bridge/claude-bridge.mjs exists.".to_string())
}

/// Run Claude Code via the Agent SDK bridge (no PTY).
fn run_claude_sdk_bridge(
    app: &AppHandle,
    message: &str,
    folder_path: &str,
    session_id: Option<&str>,
    process_id: &str,
    stop_flag: Arc<AtomicBool>,
) -> Result<i32, String> {
    use std::io::{BufRead, BufReader, Write};
    use std::process::{Command, Stdio};

    let node_path = find_node_binary()
        .ok_or_else(|| "Node.js is not installed. Claude Agent SDK requires Node.js.".to_string())?;

    let bridge_path = resolve_bridge_path(app)?;

    let mut child = Command::new(&node_path)
        .arg(&bridge_path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn bridge: {}", e))?;

    // Filter out __pending__ session IDs — frontend placeholders, not real session IDs
    let real_session_id = session_id.filter(|sid| !sid.starts_with("__pending__"));

    // Write request JSON to stdin, then close it
    {
        let stdin = child
            .stdin
            .as_mut()
            .ok_or_else(|| "Failed to open bridge stdin".to_string())?;
        let request = serde_json::json!({
            "message": message,
            "cwd": folder_path,
            "sessionId": real_session_id,
        });
        stdin
            .write_all(request.to_string().as_bytes())
            .map_err(|e| format!("Failed to write to bridge stdin: {}", e))?;
    }
    drop(child.stdin.take());

    // Read stdout line-by-line (clean NDJSON — no buffer management needed)
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to open bridge stdout".to_string())?;
    let reader = BufReader::new(stdout);

    for line in reader.lines() {
        // Check stop flag
        if stop_flag.load(Ordering::SeqCst) {
            #[cfg(unix)]
            {
                unsafe {
                    libc::kill(child.id() as i32, libc::SIGTERM);
                }
            }
            #[cfg(not(unix))]
            {
                let _ = child.kill();
            }
            break;
        }

        match line {
            Ok(text) => {
                if text.trim().is_empty() {
                    continue;
                }
                let _ = app.emit(
                    "ai-output",
                    AIOutput {
                        process_id: process_id.to_string(),
                        data: format!("{}\n", text),
                    },
                );
            }
            Err(e) => {
                let _ = app.emit(
                    "ai-error",
                    AIError {
                        process_id: process_id.to_string(),
                        error: format!("Bridge read error: {}", e),
                    },
                );
                break;
            }
        }
    }

    // Capture stderr for debugging
    if let Some(mut stderr) = child.stderr.take() {
        let mut stderr_buf = String::new();
        let _ = stderr.read_to_string(&mut stderr_buf);
        if !stderr_buf.trim().is_empty() {
            eprintln!("[claude-bridge stderr] {}", stderr_buf);
        }
    }

    let status = child
        .wait()
        .map_err(|e| format!("Failed to wait for bridge: {}", e))?;

    Ok(status.code().unwrap_or(-1))
}

/// Run Codex CLI directly via process spawn (no PTY).
/// Codex outputs clean NDJSON to stdout when invoked with `--json`.
fn run_codex_direct(
    app: &AppHandle,
    message: &str,
    folder_path: &str,
    session_id: Option<&str>,
    process_id: &str,
    stop_flag: Arc<AtomicBool>,
) -> Result<i32, String> {
    use std::io::{BufRead, BufReader};
    use std::process::{Command, Stdio};

    let binary_path = Provider::Codex
        .find_binary()
        .ok_or_else(|| "Codex CLI is not installed".to_string())?;

    // Filter out __pending__ session IDs — these are frontend placeholders,
    // not real Codex thread IDs. Treat them as new sessions.
    let real_session_id = session_id.filter(|sid| !sid.starts_with("__pending__"));

    // Build args: codex exec --json --skip-git-repo-check [resume <thread_id>] "message"
    let mut args = vec![
        "exec".to_string(),
        "--json".to_string(),
        "--skip-git-repo-check".to_string(),
    ];
    if let Some(sid) = real_session_id {
        args.push("resume".to_string());
        args.push(sid.to_string());
    }
    args.push(message.to_string());

    let mut child = Command::new(&binary_path)
        .args(&args)
        .current_dir(folder_path)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit()) // Let stderr flow through to avoid pipe deadlock
        .spawn()
        .map_err(|e| format!("Failed to spawn Codex CLI: {}", e))?;

    // Read stdout line-by-line (clean NDJSON)
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to open Codex stdout".to_string())?;
    let reader = BufReader::new(stdout);

    eprintln!("🍞🍞[rust][codex] read loop START, child_pid={}, process_id={}", child.id(), process_id);
    let mut line_count = 0u64;

    for line in reader.lines() {
        if stop_flag.load(Ordering::SeqCst) {
            eprintln!("🍞🍞[rust][codex] stop_flag=true → killing child");
            #[cfg(unix)]
            {
                unsafe {
                    libc::kill(child.id() as i32, libc::SIGTERM);
                }
            }
            #[cfg(not(unix))]
            {
                let _ = child.kill();
            }
            break;
        }

        match line {
            Ok(text) => {
                if text.trim().is_empty() {
                    continue;
                }
                line_count += 1;

                // Extract event type for logging
                let event_type = if let Some(start) = text.find("\"type\":\"") {
                    let rest = &text[start + 8..];
                    rest.split('"').next().unwrap_or("?")
                } else {
                    "no-type"
                };
                eprintln!("🍞🍞[rust][codex] line#{} type={} len={}", line_count, event_type, text.len());

                let emit_result = app.emit(
                    "ai-output",
                    AIOutput {
                        process_id: process_id.to_string(),
                        data: format!("{}\n", text),
                    },
                );
                eprintln!("🍞🍞[rust][codex] line#{} emit ai-output → {:?}", line_count, emit_result.is_ok());

                // When Codex emits turn.completed, the AI response is done.
                // Kill the process immediately — it may hang during MCP server
                // cleanup, and we don't want the user waiting for that.
                if text.contains("\"turn.completed\"") {
                    eprintln!("🍞🍞[rust][codex] ⚡ TURN.COMPLETED at line#{} → killing child_pid={}", line_count, child.id());
                    #[cfg(unix)]
                    {
                        unsafe {
                            libc::kill(child.id() as i32, libc::SIGTERM);
                        }
                    }
                    #[cfg(not(unix))]
                    {
                        let _ = child.kill();
                    }
                    eprintln!("🍞🍞[rust][codex] kill sent, breaking loop");
                    break;
                }
            }
            Err(e) => {
                eprintln!("🍞🍞[rust][codex] read ERROR: {}", e);
                let _ = app.emit(
                    "ai-error",
                    AIError {
                        process_id: process_id.to_string(),
                        error: format!("Codex read error: {}", e),
                    },
                );
                break;
            }
        }
    }

    eprintln!("🍞🍞[rust][codex] read loop END after {} lines, calling child.wait()...", line_count);
    let status = child
        .wait()
        .map_err(|e| format!("Failed to wait for Codex: {}", e))?;

    let exit_code = status.code().unwrap_or(-1);
    eprintln!("🍞🍞[rust][codex] child.wait() done, exit_code={}", exit_code);
    Ok(exit_code)
}

/// Run a provider via PTY (used for Amp only).
fn run_pty_provider(
    app: &AppHandle,
    provider: Provider,
    message: &str,
    folder_path: &str,
    session_id: Option<&str>,
    process_id: &str,
    stop_flag: Arc<AtomicBool>,
) -> Result<i32, String> {
    let binary_path = provider
        .find_binary()
        .ok_or_else(|| format!("{} is not installed", provider.display_name()))?;

    let pty_system = native_pty_system();

    let pair = pty_system
        .openpty(PtySize {
            rows: 24,
            cols: 9999, // Very wide to prevent PTY line-wrapping which breaks JSONL parsing
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("Failed to open pty: {}", e))?;

    let mut cmd = CommandBuilder::new(binary_path);

    let args = provider.build_args(message, session_id);
    cmd.args(&args);
    cmd.cwd(folder_path);

    let mut child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("Failed to spawn {}: {}", provider.display_name(), e))?;

    drop(pair.slave);

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("Failed to clone reader: {}", e))?;

    let _master = pair.master;

    let mut buf = [0u8; 8192];
    loop {
        if stop_flag.load(Ordering::SeqCst) {
            let _ = child.kill();
            break;
        }

        match reader.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => {
                if let Ok(text) = std::str::from_utf8(&buf[..n]) {
                    let _ = app.emit(
                        "ai-output",
                        AIOutput {
                            process_id: process_id.to_string(),
                            data: text.to_string(),
                        },
                    );
                }
            }
            Err(e) => {
                if e.kind() != std::io::ErrorKind::Other {
                    let _ = app.emit(
                        "ai-error",
                        AIError {
                            process_id: process_id.to_string(),
                            error: format!("Read error: {}", e),
                        },
                    );
                }
                break;
            }
        }
    }

    let status = child
        .wait()
        .map_err(|e| format!("Failed to wait for process: {}", e))?;

    Ok(status.exit_code().try_into().unwrap_or(-1))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_find_node_binary_returns_some() {
        // In a dev environment, Node.js should be findable
        let result = find_node_binary();
        assert!(result.is_some(), "Node.js should be findable in dev env");
    }

    #[test]
    fn test_find_node_binary_path_is_executable() {
        if let Some(path) = find_node_binary() {
            assert!(path.exists(), "Node path should exist: {:?}", path);
            let output = std::process::Command::new(&path)
                .arg("--version")
                .output()
                .expect("should be able to run node --version");
            assert!(output.status.success(), "node --version should succeed");
        }
    }

    #[test]
    fn test_direct_spawn_reads_ndjson_lines() {
        use std::io::{BufRead, BufReader};
        use std::process::{Command, Stdio};

        let fixture_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .join("tests/fixtures/codex-events/success.jsonl");

        assert!(fixture_path.exists(), "Fixture file should exist: {:?}", fixture_path);

        let mut child = Command::new("cat")
            .arg(&fixture_path)
            .stdout(Stdio::piped())
            .spawn()
            .expect("failed to spawn cat");

        let stdout = child.stdout.take().unwrap();
        let reader = BufReader::new(stdout);
        let mut lines_read = 0;

        for line in reader.lines() {
            let text = line.unwrap();
            if text.trim().is_empty() {
                continue;
            }
            let parsed: serde_json::Value = serde_json::from_str(&text)
                .unwrap_or_else(|_| panic!("Line should be valid JSON: {}", text));
            assert!(
                parsed.get("type").is_some(),
                "Each line should have a 'type' field: {}",
                text
            );
            lines_read += 1;
        }

        assert!(lines_read > 0, "Should have read at least one line");
        let status = child.wait().unwrap();
        assert!(status.success());
    }

    #[test]
    fn test_direct_spawn_all_fixtures_valid_json() {
        use std::io::{BufRead, BufReader};
        use std::process::{Command, Stdio};

        let fixtures_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .join("tests/fixtures/codex-events");

        let fixture_files = ["success.jsonl", "command.jsonl", "failure.jsonl", "resume.jsonl"];

        for fixture_name in &fixture_files {
            let fixture_path = fixtures_dir.join(fixture_name);
            assert!(
                fixture_path.exists(),
                "Fixture file should exist: {:?}",
                fixture_path
            );

            let mut child = Command::new("cat")
                .arg(&fixture_path)
                .stdout(Stdio::piped())
                .spawn()
                .unwrap_or_else(|_| panic!("failed to spawn cat for {}", fixture_name));

            let stdout = child.stdout.take().unwrap();
            let reader = BufReader::new(stdout);
            let mut lines_read = 0;

            for line in reader.lines() {
                let text = line.unwrap();
                if text.trim().is_empty() {
                    continue;
                }
                let parsed: serde_json::Value = serde_json::from_str(&text)
                    .unwrap_or_else(|_| {
                        panic!("[{}] Line should be valid JSON: {}", fixture_name, text)
                    });
                assert!(
                    parsed.get("type").is_some(),
                    "[{}] Each line should have a 'type' field",
                    fixture_name
                );
                lines_read += 1;
            }

            assert!(
                lines_read > 0,
                "[{}] Should have read at least one line",
                fixture_name
            );
            child.wait().unwrap();
        }
    }
}
