import { useEffect, useRef, useCallback, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import type { AIMessage, Provider } from "@/types";
import { useMessageStore } from "@/contexts";

interface AIOutput {
  process_id: string;
  data: string;
}

interface AIExit {
  process_id: string;
  code: number;
}

interface AIError {
  process_id: string;
  error: string;
}

interface ProcessInfo {
  sessionId: string;
  buffer: string;
  provider: Provider;
  sessionType: "plan" | "ralph_prd";
  onExit?: (messages: AIMessage[]) => void;
  initialUserMessage?: string; // Track user message for new sessions (saved to DB when session ID arrives)
}

interface ProviderStatus {
  available: boolean;
  error: string | null;
  error_type: string | null; // "not_installed", "not_logged_in", "unknown"
  auth_instructions: string | null; // Instructions for authenticating
}

interface LegacyStreamMessage extends AIMessage {
  error?: string;
  is_error?: boolean;
  result?: string;
}

interface CodexItemPayload {
  id?: string;
  type: string;
  text?: string;
  command?: string;
  aggregated_output?: string;
  status?: string;
  exit_code?: number;
}

interface CodexThreadStartedEvent {
  type: "thread.started";
  thread_id: string;
}

interface CodexItemEvent {
  type: "item.started" | "item.completed";
  item: CodexItemPayload;
}

interface CodexErrorEvent {
  type: "error";
  message?: string;
}

interface CodexTurnFailedEvent {
  type: "turn.failed";
  error?: { message?: string };
}

export interface ProviderAvailabilityError {
  message: string;
  type: "not_installed" | "not_logged_in" | "unknown";
  authInstructions?: string;
}

interface UseAISessionOptions {
  onAIExit?: (messages: AIMessage[], sessionId: string) => void;
  onAIError?: (processId: string) => void;
  onSessionIdReceived?: (processId: string, sessionId: string) => void;
  folderPath?: string | null;
}

function normalizeCodexItemToMessages(item: CodexItemPayload, eventType: string): AIMessage[] {
  if (item.type === "agent_message" && typeof item.text === "string" && item.text.trim()) {
    return [{ type: "assistant", message: { content: [{ type: "text", text: item.text }] } }];
  }

  // Command output is exposed as tool_use + tool_result so existing UI can render it.
  // We only emit on item.completed to avoid duplicate rows (item.started would show a
  // spinner that never gets removed). The session-level "thinking" indicator already
  // tells the user the AI is working while commands run.
  if (item.type === "command_execution") {
    if (eventType !== "item.completed" || !item.command) return [];

    const messages: AIMessage[] = [
      {
        type: "assistant",
        message: {
          content: [
            {
              type: "tool_use",
              name: "command_execution",
              input: {
                command: item.command,
                status: item.status ?? "completed",
                exit_code: item.exit_code,
              },
            },
          ],
        },
      },
    ];

    if (item.aggregated_output?.trim()) {
      messages.push({ type: "tool_result", content: item.aggregated_output });
    }

    return messages;
  }

  // Reasoning is optional for display; we intentionally skip it to reduce chat noise.
  return [];
}

export function useAISession(options: UseAISessionOptions = {}) {
  const { onAIExit, onAIError, onSessionIdReceived, folderPath } = options;
  const store = useMessageStore();

  // CRITICAL: Use a ref for store so event listeners always access the latest
  // store functions without needing to re-create listeners on every state change.
  // The context value object changes on every render (not memoized), which would
  // cause useEffect([store]) to tear down and re-create listeners constantly,
  // leading to race conditions and stale closures.
  const storeRef = useRef(store);
  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  // Track process_id -> session info mapping
  const processesRef = useRef<Map<string, ProcessInfo>>(new Map());
  const onAIExitRef = useRef(onAIExit);
  const onAIErrorRef = useRef(onAIError);
  const onSessionIdReceivedRef = useRef(onSessionIdReceived);
  const folderPathRef = useRef(folderPath);

  // Keep folder path ref in sync
  useEffect(() => {
    folderPathRef.current = folderPath;
  }, [folderPath]);

  // Track message sequence numbers per session for DB persistence
  const sequenceCounters = useRef<Map<string, number>>(new Map());

  // Track provider availability errors
  const [aiError, setAIError] = useState<ProviderAvailabilityError | null>(null);

  // Keep the callback refs up to date
  useEffect(() => {
    onAIExitRef.current = onAIExit;
  }, [onAIExit]);

  useEffect(() => {
    onAIErrorRef.current = onAIError;
  }, [onAIError]);

  useEffect(() => {
    onSessionIdReceivedRef.current = onSessionIdReceived;
  }, [onSessionIdReceived]);

  // Check provider availability
  const checkProviderAvailable = useCallback(async (provider: Provider): Promise<ProviderStatus> => {
    return invoke<ProviderStatus>("check_provider_available", { provider });
  }, []);

  // Set up event listeners ONCE. Uses storeRef to always access latest store
  // functions without re-creating listeners on every state change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    let unlisteners: UnlistenFn[] = [];
    let mounted = true;

    const setupListeners = async () => {
      console.log("🍞[listeners] setting up ai-output, ai-exit, ai-error listeners (once)");
      const outputUnlisten = await listen<AIOutput>("ai-output", (event) => {
        if (!mounted) return;
        const s = storeRef.current;

        const { process_id, data } = event.payload;
        console.log("🍞[ai-output] received", { process_id, dataLength: data.length, dataPreview: data.slice(0, 200) });
        const processInfo = processesRef.current.get(process_id);
        if (!processInfo) {
          console.warn("🍞[ai-output] DROPPED — no processInfo for", process_id);
          return;
        }

        const endProcessWithError = (
          message: string,
          type: ProviderAvailabilityError["type"] = "unknown"
        ) => {
          setAIError({ message, type });
          s.addMessage({ type: "system", content: `Error: ${message}` }, process_id);
          onAIErrorRef.current?.(process_id);
          console.log("🍞🍞[js] endProcessWithError calling s.endProcess(", process_id, ")");
          s.endProcess(process_id);
          processesRef.current.delete(process_id);
        };

        const persistSessionIdIfNeeded = (sessionId: string) => {
          if (!sessionId || processInfo.sessionId === sessionId) return;

          processInfo.sessionId = sessionId;
          s.setLiveSessionId(sessionId, process_id);

          // If there's an initial user message, start at 1 (user message gets sequence 1)
          const startSequence = processInfo.initialUserMessage ? 1 : 0;
          sequenceCounters.current.set(sessionId, startSequence);

          const processFolderPath = s.getProcessFolderPath(process_id);
          if (processFolderPath) {
            invoke("db_create_session", {
              sessionId,
              folderPath: processFolderPath,
              provider: processInfo.provider,
              sessionType: processInfo.sessionType,
            })
              .then(() => {
                if (processInfo.initialUserMessage) {
                  return invoke("db_save_message", {
                    sessionId,
                    messageJson: JSON.stringify({ type: "user", content: processInfo.initialUserMessage }),
                    sequence: 1,
                    messageType: "user",
                  });
                }
                return Promise.resolve();
              })
              .catch(() => {
                // Failed to persist session metadata; runtime chat continues.
              });
          }

          onSessionIdReceivedRef.current?.(process_id, sessionId);
        };

        const appendMessage = (message: AIMessage) => {
          s.addMessage(message, process_id);

          const sessionId = processInfo.sessionId;
          if (!sessionId || sessionId.startsWith("__pending__")) return;

          const seq = (sequenceCounters.current.get(sessionId) ?? 0) + 1;
          sequenceCounters.current.set(sessionId, seq);
          invoke("db_save_message", {
            sessionId,
            messageJson: JSON.stringify(message),
            sequence: seq,
            messageType: message.type,
          }).catch((err) => {
            console.error("Failed to save message to DB:", err);
          });
        };

        // Strip \r from PTY output (Amp uses PTY; harmless no-op for Claude/Codex)
        processInfo.buffer += data.replace(/\r/g, "");
        const lines = processInfo.buffer.split("\n");
        processInfo.buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          try {
            const parsed = JSON.parse(trimmed) as
              | LegacyStreamMessage
              | CodexThreadStartedEvent
              | CodexItemEvent
              | CodexErrorEvent
              | CodexTurnFailedEvent;

            // Codex stream-json event format
            if (processInfo.provider === "codex") {
              console.log("🍞🍞[js][codex] event type=", parsed.type, "process_id=", process_id);

              if (parsed.type === "thread.started" && "thread_id" in parsed) {
                console.log("🍞🍞[js][codex] thread.started → thread_id=", (parsed as CodexThreadStartedEvent).thread_id);
                persistSessionIdIfNeeded((parsed as CodexThreadStartedEvent).thread_id);
                continue;
              }

              if (parsed.type === "turn.started") {
                console.log("🍞🍞[js][codex] turn.started — skipping");
                continue;
              }

              if ((parsed.type === "item.started" || parsed.type === "item.completed") && "item" in parsed) {
                const codexMessages = normalizeCodexItemToMessages(parsed.item, parsed.type);
                console.log("🍞🍞[js][codex]", parsed.type, "→", codexMessages.length, "messages, item.type=", parsed.item?.type);
                for (const msg of codexMessages) {
                  appendMessage(msg);
                }
                continue;
              }

              if (parsed.type === "error") {
                const message = (parsed as CodexErrorEvent).message || "Codex execution error";
                const lower = message.toLowerCase();

                // MCP client startup failures are non-fatal — Codex continues working.
                if (lower.includes("mcp client") && lower.includes("failed to start")) {
                  console.warn("🍞[codex] non-fatal MCP error:", message);
                  continue;
                }

                // Only treat authentication/billing errors as fatal — kill the session.
                // All other errors are non-fatal warnings (tool failures, config issues, etc.)
                // that Codex can recover from on its own.
                const isFatal =
                  lower.includes("not logged in") ||
                  lower.includes("codex login") ||
                  lower.includes("unauthorized") ||
                  lower.includes("invalid api key") ||
                  lower.includes("authentication");
                if (isFatal) {
                  endProcessWithError(message, "not_logged_in");
                  return;
                }

                // Non-fatal: log and continue — Codex process keeps running
                console.warn("🍞[codex] non-fatal error:", message);
                continue;
              }

              if (parsed.type === "turn.failed") {
                const message = (parsed as CodexTurnFailedEvent).error?.message || "Codex turn failed";
                const lower = message.toLowerCase();

                // Auth failures are fatal
                if (lower.includes("not logged in") || lower.includes("codex login") || lower.includes("unauthorized")) {
                  endProcessWithError(message, "not_logged_in");
                  return;
                }

                // Non-fatal turn failure: show as a warning in chat, don't kill the process.
                // The Codex process will exit naturally and trigger ai-exit.
                console.warn("🍞[codex] turn failed:", message);
                appendMessage({ type: "system", content: `Error: ${message}` });
                continue;
              }

              // turn.completed = Codex finished its response. End the session immediately.
              if (parsed.type === "turn.completed") {
                console.log("🍞🍞[js][codex] ⚡ TURN.COMPLETED for process_id=", process_id);
                console.log("🍞🍞[js][codex] processInfo.sessionId=", processInfo.sessionId);
                const messages =
                  s.getRunningSessionMessages(processInfo.sessionId) || s.getViewedMessagesRef();
                console.log("🍞🍞[js][codex] messages count=", messages?.length);
                if (processInfo.onExit) {
                  console.log("🍞🍞[js][codex] calling processInfo.onExit");
                  processInfo.onExit(messages);
                } else if (onAIExitRef.current) {
                  console.log("🍞🍞[js][codex] calling onAIExitRef.current");
                  onAIExitRef.current(messages, processInfo.sessionId);
                } else {
                  console.warn("🍞🍞[js][codex] ⚠️ NO exit callback available!");
                }
                console.log("🍞🍞[js][codex] calling s.endProcess(", process_id, ")");
                s.endProcess(process_id);
                processesRef.current.delete(process_id);
                console.log("🍞🍞[js][codex] ✅ session ended, processRef deleted");
                return;
              }

              // Unhandled Codex event type — log it
              console.log("🍞🍞[js][codex] unhandled event type=", parsed.type, "— skipping");
              continue;
            }

            // Detect errors from result messages
            if (parsed.type === "result" && (parsed as LegacyStreamMessage).is_error && (parsed as LegacyStreamMessage).error) {
              const error = (parsed as LegacyStreamMessage).error || "Provider error";
              const errorLower = error.toLowerCase();

              // Detect payment/credits errors (Amp returns 402)
              if (error.includes("402") || errorLower.includes("paid credits") || errorLower.includes("add credits")) {
                endProcessWithError("This provider requires paid credits. Please add credits to your account.", "unknown");
                return;
              }

              // Detect authentication errors
              if (
                errorLower.includes("authentication") ||
                errorLower.includes("invalid api key") ||
                errorLower.includes("unauthorized") ||
                errorLower.includes("not logged in")
              ) {
                endProcessWithError(
                  "Provider is not logged in. Please run the CLI in your terminal to authenticate.",
                  "not_logged_in"
                );
                return;
              }
            }

            // Legacy error detection for older formats
            if (
              (parsed as LegacyStreamMessage).error === "authentication_failed" ||
              ((parsed as LegacyStreamMessage).is_error &&
                (parsed as LegacyStreamMessage).result?.includes("Invalid API key"))
            ) {
              endProcessWithError(
                "Provider is not logged in. Please run the CLI in your terminal to authenticate.",
                "not_logged_in"
              );
              return;
            }

            // Extract session ID from Claude/Amp init message
            if (parsed.type === "system" && parsed.subtype === "init" && parsed.session_id) {
              console.log("🍞[ai-output] init message, session_id =", parsed.session_id);
              persistSessionIdIfNeeded(parsed.session_id);
            }

            // Skip user messages from the stream - we already add them ourselves in runAI()
            if (parsed.type === "user" && !parsed.parent_tool_use_id) {
              continue;
            }

            console.log("🍞[ai-output] appendMessage", { type: parsed.type, subtype: (parsed as LegacyStreamMessage).subtype });
            appendMessage(parsed as AIMessage);
          } catch {
            // Not valid JSON, ignore
            console.log("🍞[ai-output] non-JSON line skipped:", trimmed.slice(0, 100));
          }
        }
      });

      const exitUnlisten = await listen<AIExit>("ai-exit", (event) => {
        if (!mounted) {
          console.warn("🍞🍞[js][ai-exit] IGNORED — component unmounted");
          return;
        }
        const s = storeRef.current;

        const { process_id, code } = event.payload;
        console.log("🍞🍞[js][ai-exit] received, process_id=", process_id, "code=", code);
        const processInfo = processesRef.current.get(process_id);
        if (!processInfo) {
          console.warn("🍞🍞[js][ai-exit] DROPPED — no processInfo (already cleaned up by turn.completed?)");
          return;
        }

        console.log("🍞🍞[js][ai-exit] processInfo found, provider=", processInfo.provider, "sessionId=", processInfo.sessionId);

        // Flush remaining buffer — the last line may not end with \n
        if (processInfo.buffer.trim()) {
          console.log("🍞🍞[js][ai-exit] flushing buffer, len=", processInfo.buffer.trim().length);
          try {
            const parsed = JSON.parse(processInfo.buffer.trim());
            if (parsed.type && parsed.type !== "user") {
              console.log("🍞🍞[js][ai-exit] buffer contained type=", parsed.type);
              s.addMessage(parsed as AIMessage, process_id);
            }
          } catch {
            console.log("🍞🍞[js][ai-exit] buffer not valid JSON, discarded");
          }
          processInfo.buffer = "";
        }

        // Call the exit callback with messages for this session
        const messages =
          s.getRunningSessionMessages(processInfo.sessionId) || s.getViewedMessagesRef();
        console.log("🍞🍞[js][ai-exit] calling exit callback, messages=", messages?.length);
        if (processInfo.onExit) {
          processInfo.onExit(messages);
        } else if (onAIExitRef.current) {
          onAIExitRef.current(messages, processInfo.sessionId);
        }

        console.log("🍞🍞[js][ai-exit] calling s.endProcess(", process_id, ")");
        s.endProcess(process_id);
        processesRef.current.delete(process_id);
        console.log("🍞🍞[js][ai-exit] ✅ cleanup done");
      });

      const errorUnlisten = await listen<AIError>("ai-error", (event) => {
        if (!mounted) return;
        const s = storeRef.current;

        const { process_id, error } = event.payload;
        console.error("🍞[ai-error] received", { process_id, error });

        // Detect spawn failures (provider not installed) - handle even if processInfo not yet set
        if (
          error.includes("Failed to spawn") ||
          error.includes("No such file") ||
          error.includes("not installed")
        ) {
          setAIError({
            message: "AI provider is not installed. Please install it first.",
            type: "not_installed",
          });
          onAIErrorRef.current?.(process_id);
          s.endProcess(process_id);
          processesRef.current.delete(process_id);
          return;
        }

        const processInfo = processesRef.current.get(process_id);
        if (processInfo) {
          s.addMessage({ type: "system", content: `Error: ${error}` }, process_id);
          onAIErrorRef.current?.(process_id);
          s.endProcess(process_id);
          processesRef.current.delete(process_id);
        }
      });

      unlisteners = [outputUnlisten, exitUnlisten, errorUnlisten];
    };

    setupListeners();

    return () => {
      mounted = false;
      unlisteners.forEach((unlisten) => unlisten());
    };
  }, []);

  const runAI = useCallback(
    async (
      message: string,
      folderPath: string,
      sessionId: string | null,
      provider: Provider,
      userMessageToShow?: string,
      sessionType: "plan" | "ralph_prd" = "plan",
      onExit?: (messages: AIMessage[]) => void
    ): Promise<string> => {
      const s = storeRef.current;
      console.log("🍞[runAI:1] checking provider availability", { provider });
      // Check provider availability before starting
      const status = await invoke<ProviderStatus>("check_provider_available", { provider });
      console.log("🍞[runAI:2] provider status", status);
      if (!status.available) {
        console.error("🍞[runAI:2] BLOCKED — provider not available", status);
        setAIError({
          message: status.error || "AI provider is not available",
          type: (status.error_type as ProviderAvailabilityError["type"]) || "unknown",
          authInstructions: status.auth_instructions || undefined,
        });
        throw new Error(status.error || "Provider not available");
      }

      // Start the process and get process_id
      console.log("🍞[runAI:3] invoking run_provider", { provider, messageLength: message.length, folderPath, sessionId });
      const processId = await invoke<string>("run_provider", {
        provider,
        message,
        folderPath,
        sessionId,
      });
      console.log("🍞[runAI:4] process spawned", { processId });

      // Track this process
      // For new sessions (no sessionId), store the user message to persist to DB when session ID arrives
      processesRef.current.set(processId, {
        sessionId: sessionId || "__pending__",
        buffer: "",
        provider,
        sessionType,
        onExit,
        initialUserMessage: !sessionId ? userMessageToShow : undefined,
      });
      console.log("🍞[runAI:5] process tracked, starting live session in store");

      // Start live session in store
      s.startProcess(processId, folderPath, sessionId ?? undefined, provider);

      // Add the user message to display
      if (userMessageToShow) {
        s.addMessage({ type: "user", content: userMessageToShow }, processId);
        console.log("🍞[runAI:6] user message added to store");

        // If we have an existing session ID (resuming), save the user message to DB
        if (sessionId) {
          const seq = (sequenceCounters.current.get(sessionId) ?? 0) + 1;
          sequenceCounters.current.set(sessionId, seq);
          invoke("db_save_message", {
            sessionId,
            messageJson: JSON.stringify({ type: "user", content: userMessageToShow }),
            sequence: seq,
            messageType: "user",
          }).catch((err) => {
            console.error("Failed to save user message to DB:", err);
          });
        }
      }

      console.log("🍞[runAI:7] done — waiting for ai-output events now");
      return processId;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const stopAI = useCallback(
    async (processId?: string) => {
      const s = storeRef.current;
      try {
        await invoke("stop_provider", { processId: processId || null });
        if (processId) {
          s.endProcess(processId);
          processesRef.current.delete(processId);
        } else {
          // Stop all - clear all processes
          for (const pid of processesRef.current.keys()) {
            s.endProcess(pid);
          }
          processesRef.current.clear();
        }
      } catch (err) {
        console.error("Failed to stop AI:", err);
      }
    },
    []
  );

  const clearAIError = useCallback(() => {
    setAIError(null);
  }, []);

  return {
    runAI,
    stopAI,
    isSessionRunning: store.isSessionRunning,
    hasAnyRunning: store.hasAnyRunning,
    aiError,
    clearAIError,
    checkProviderAvailable,
  };
}
