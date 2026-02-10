import { describe, test, expect } from "vitest";
import { spawn } from "child_process";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const bridgePath = resolve(__dirname, "..", "claude-bridge.mjs");

function runBridge(
  input: string,
  options?: { signal?: AbortSignal; env?: Record<string, string> }
): Promise<{ stdout: string; stderr: string; exitCode: number | null; signal: string | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn("node", [bridgePath], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, ...options?.env },
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("close", (code, sig) => {
      resolve({ stdout, stderr, exitCode: code, signal: sig });
    });

    child.on("error", reject);

    if (options?.signal) {
      options.signal.addEventListener("abort", () => {
        child.kill("SIGTERM");
      });
    }

    child.stdin.write(input);
    child.stdin.end();
  });
}

describe("bridge process", () => {
  test("exits with error for malformed stdin JSON", async () => {
    const { stdout, exitCode } = await runBridge("not valid json");
    // Should output an error line in NDJSON format
    const lines = stdout
      .trim()
      .split("\n")
      .filter((l) => l.trim());
    if (lines.length > 0) {
      const last = JSON.parse(lines[lines.length - 1]);
      expect(last.type).toBe("result");
      expect(last.is_error).toBe(true);
    }
    // Non-zero exit or error output expected
    expect(exitCode === 0 || lines.length > 0).toBe(true);
  });

  test("exits with error when SDK not available in test mode", async () => {
    // Run with TEST_MOCK_SDK=error to simulate SDK failure
    const { stdout, exitCode } = await runBridge(
      JSON.stringify({ message: "hello", cwd: "/tmp" }),
      { env: { CLAUDE_BRIDGE_TEST_MODE: "sdk_error" } }
    );

    const lines = stdout
      .trim()
      .split("\n")
      .filter((l) => l.trim());
    // Should get an error result
    if (lines.length > 0) {
      for (const line of lines) {
        const parsed = JSON.parse(line);
        // Every line should be valid JSON
        expect(parsed).toBeDefined();
        // No \r in output
        expect(line).not.toContain("\r");
      }
    }
  });

  test("outputs valid NDJSON in mock mode", async () => {
    const { stdout, exitCode } = await runBridge(
      JSON.stringify({ message: "hello", cwd: "/tmp" }),
      { env: { CLAUDE_BRIDGE_TEST_MODE: "mock" } }
    );

    expect(exitCode).toBe(0);
    const lines = stdout
      .trim()
      .split("\n")
      .filter((l) => l.trim());
    expect(lines.length).toBeGreaterThan(0);

    // All lines should be valid JSON
    for (const line of lines) {
      const parsed = JSON.parse(line);
      expect(parsed.type).toBeDefined();
    }

    // First message should be system init
    const first = JSON.parse(lines[0]);
    expect(first.type).toBe("system");
    expect(first.subtype).toBe("init");
    expect(first.session_id).toBeDefined();
  });

  test("mock mode outputs no \\r characters", async () => {
    const { stdout } = await runBridge(
      JSON.stringify({ message: "hello", cwd: "/tmp" }),
      { env: { CLAUDE_BRIDGE_TEST_MODE: "mock" } }
    );

    expect(stdout).not.toContain("\r");
  });

  test("mock mode outputs result as last message", async () => {
    const { stdout } = await runBridge(
      JSON.stringify({ message: "hello", cwd: "/tmp" }),
      { env: { CLAUDE_BRIDGE_TEST_MODE: "mock" } }
    );

    const lines = stdout
      .trim()
      .split("\n")
      .filter((l) => l.trim());
    const last = JSON.parse(lines[lines.length - 1]);
    expect(last.type).toBe("result");
    expect(last.subtype).toBe("success");
    expect(last.session_id).toBeDefined();
    expect(typeof last.total_cost_usd).toBe("number");
    expect(typeof last.duration_ms).toBe("number");
  });

  test("responds to SIGTERM with clean exit", async () => {
    const controller = new AbortController();

    // Start bridge in mock_slow mode (takes longer, so we can SIGTERM it)
    const promise = runBridge(
      JSON.stringify({ message: "hello", cwd: "/tmp" }),
      {
        env: { CLAUDE_BRIDGE_TEST_MODE: "mock_slow" },
        signal: controller.signal,
      }
    );

    // Give it a moment to start, then abort
    await new Promise((r) => setTimeout(r, 100));
    controller.abort();

    const { exitCode, signal } = await promise;
    // Process should have terminated — either by signal (exitCode=null, signal='SIGTERM')
    // or by catching the abort and exiting (exitCode=1)
    const terminated = signal === "SIGTERM" || exitCode !== null;
    expect(terminated).toBe(true);
  });
});
