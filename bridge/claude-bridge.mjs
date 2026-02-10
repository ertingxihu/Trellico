#!/usr/bin/env node
/**
 * Claude Agent SDK Bridge
 *
 * Thin Node.js sidecar that bridges @anthropic-ai/claude-agent-sdk with Tauri.
 * Reads a JSON request from stdin, runs query() from the SDK, and streams
 * AIMessage-compatible NDJSON to stdout.
 *
 * Protocol:
 *   stdin:  { message: string, cwd: string, sessionId?: string }
 *   stdout: NDJSON lines, each an AIMessage object
 *   cancel: SIGTERM → graceful abort via AbortController
 */

import { mapSdkMessage } from "./message-mapper.mjs";

function emit(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function emitError(message) {
  emit({
    type: "result",
    subtype: "error_during_execution",
    is_error: true,
    errors: [message],
    total_cost_usd: 0,
    duration_ms: 0,
    num_turns: 0,
    session_id: "",
  });
}

// ── Read stdin ──────────────────────────────────────────────────────────

async function readStdin() {
  let data = "";
  for await (const chunk of process.stdin) {
    data += chunk;
  }
  return data;
}

// ── Mock mode for testing ───────────────────────────────────────────────

async function runMock(request) {
  const sessionId = "mock-session-" + Date.now();

  emit({
    type: "system",
    subtype: "init",
    session_id: sessionId,
    tools: ["Read", "Write", "Bash"],
    model: "claude-sonnet-4-5-20250929",
  });

  emit({
    type: "assistant",
    message: {
      role: "assistant",
      content: [{ type: "text", text: `Mock response to: ${request.message}` }],
    },
  });

  emit({
    type: "result",
    subtype: "success",
    session_id: sessionId,
    is_error: false,
    result: "Mock completed.",
    total_cost_usd: 0.001,
    duration_ms: 100,
    num_turns: 1,
  });
}

async function runMockSlow(request) {
  const sessionId = "mock-session-" + Date.now();

  emit({
    type: "system",
    subtype: "init",
    session_id: sessionId,
    tools: ["Read"],
    model: "claude-sonnet-4-5-20250929",
  });

  // Simulate slow processing (for SIGTERM testing)
  await new Promise((r) => setTimeout(r, 5000));

  emit({
    type: "result",
    subtype: "success",
    session_id: sessionId,
    is_error: false,
    result: "Slow mock completed.",
    total_cost_usd: 0.001,
    duration_ms: 5000,
    num_turns: 1,
  });
}

async function runSdkError() {
  throw new Error("SDK initialization failed: mock error");
}

// ── Real SDK mode ───────────────────────────────────────────────────────

async function runSdk(request) {
  const { query } = await import("@anthropic-ai/claude-agent-sdk");

  const abortController = new AbortController();

  // Handle SIGTERM for graceful cancellation
  process.on("SIGTERM", () => {
    abortController.abort();
  });

  const options = {
    cwd: request.cwd,
    permissionMode: "bypassPermissions",
    allowDangerouslySkipPermissions: true,
    abortController,
  };

  // Session resumption
  if (request.sessionId) {
    options.resume = request.sessionId;
  }

  const q = query({
    prompt: request.message,
    options,
  });

  try {
    for await (const msg of q) {
      const mapped = mapSdkMessage(msg);
      if (mapped) {
        emit(mapped);
      }
    }
  } finally {
    q.close();
  }
}

// ── Main ────────────────────────────────────────────────────────────────

async function main() {
  let request;
  try {
    const input = await readStdin();
    request = JSON.parse(input);
  } catch (err) {
    emitError(`Invalid input: ${err.message}`);
    process.exit(1);
  }

  const testMode = process.env.CLAUDE_BRIDGE_TEST_MODE;

  try {
    if (testMode === "mock") {
      await runMock(request);
    } else if (testMode === "mock_slow") {
      await runMockSlow(request);
    } else if (testMode === "sdk_error") {
      await runSdkError();
    } else {
      await runSdk(request);
    }
  } catch (err) {
    emitError(err.message || String(err));
    process.exit(1);
  }
}

main().then(() => process.exit(0));
