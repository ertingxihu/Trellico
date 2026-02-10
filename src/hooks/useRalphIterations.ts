import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AIMessage, RalphIteration, RalphSafetyConfig, RalphLoopStats } from "@/types";
import { getRalphPrompt } from "@/prompts";
import { useMessageStore } from "@/contexts";
import { shouldExitLoop, extractRalphStatusFromMessages } from "@/lib/ralphStatusParser";
import { RalphSafetyController } from "@/lib/ralphSafetyController";

interface UseRalphIterationsProps {
  folderPath: string | null;
  runAI: (message: string, folderPath: string, sessionId: string | null) => Promise<string>;
  safetyConfig: RalphSafetyConfig;
  onAutoSelectIteration?: () => void;
  onSafetyStop?: (prdName: string, reason: string) => void;
  onCompletion?: (prdName: string) => void;
  onError?: (prdName: string, error: string) => void;
}

interface UseRalphIterationsReturn {
  iterations: Record<string, RalphIteration[]>;
  isRalphing: boolean;
  ralphingPrd: string | null;
  currentIteration: number | null;
  selectedIteration: { prd: string; iteration: number } | null;
  currentProcessId: string | null;
  loopStats: RalphLoopStats;
  startRalphing: (prdName: string) => Promise<void>;
  startRalphingOnce: (prdName: string) => Promise<void>;
  stopRalphing: () => void;
  selectIteration: (prdName: string, iterationNumber: number) => void;
  clearIterationSelection: () => void;
  clearIterationsForPrd: (prdName: string) => void;
  handleAIExit: (messages: AIMessage[], sessionId: string) => void;
  handleAIError: (processId: string) => void;
  handleSessionIdReceived: (processId: string, sessionId: string) => void;
}

// State machine for ralph execution status
type RalphStatus =
  | { status: "idle" }
  | { status: "running"; prdName: string; iterationNumber: number; processId: string };

export function useRalphIterations({
  folderPath,
  runAI,
  safetyConfig,
  onAutoSelectIteration,
  onSafetyStop,
  onCompletion,
  onError,
}: UseRalphIterationsProps): UseRalphIterationsReturn {
  const store = useMessageStore();

  // Iterations loaded from backend (source of truth is the file)
  const [iterations, setIterations] = useState<Record<string, RalphIteration[]>>({});

  // State machine for ralph execution - replaces all the individual refs
  const [ralphState, setRalphState] = useState<RalphStatus>({ status: "idle" });

  // Selected iteration for viewing
  const [selectedIteration, setSelectedIteration] = useState<{
    prd: string;
    iteration: number;
  } | null>(null);

  // Track previous folder path to detect folder switches and clear state synchronously
  const [prevFolderPath, setPrevFolderPath] = useState<string | null>(folderPath);

  // Ref for the current ralph state - needed for async callbacks
  const ralphStateRef = useRef<RalphStatus>({ status: "idle" });

  // Ref for folder path - needed to detect folder switches in async callbacks
  const folderPathRef = useRef<string | null>(folderPath);

  // HITL mode: when true, stop after a single iteration instead of continuing the loop
  const hitlModeRef = useRef(false);

  // Safety controller - recreated when config changes
  const controllerRef = useRef<RalphSafetyController>(new RalphSafetyController(safetyConfig));

  // Track stats for UI (updated after each iteration)
  const [loopStats, setLoopStats] = useState<RalphLoopStats>(() =>
    new RalphSafetyController(safetyConfig).getStats()
  );

  // Recreate controller when safety config changes
  const configJson = useMemo(() => JSON.stringify(safetyConfig), [safetyConfig]);
  useEffect(() => {
    controllerRef.current = new RalphSafetyController(safetyConfig);
    setLoopStats(controllerRef.current.getStats());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configJson]);

  // Callback refs to avoid stale closures
  const onSafetyStopRef = useRef(onSafetyStop);
  const onCompletionRef = useRef(onCompletion);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onSafetyStopRef.current = onSafetyStop;
    onCompletionRef.current = onCompletion;
    onErrorRef.current = onError;
  }, [onSafetyStop, onCompletion, onError]);

  // Clear state synchronously when folder changes (React pattern for adjusting state based on props)
  // Refs will be synced by existing useEffects
  if (folderPath !== prevFolderPath) {
    setPrevFolderPath(folderPath);
    setIterations({});
    setSelectedIteration(null);
    setRalphState({ status: "idle" });
  }

  // Reset controller when folder changes (in effect to avoid ref access during render)
  useEffect(() => {
    controllerRef.current.reset();
    setLoopStats(controllerRef.current.getStats());
  }, [folderPath]);

  // Keep refs in sync with state
  useEffect(() => {
    ralphStateRef.current = ralphState;
  }, [ralphState]);

  useEffect(() => {
    folderPathRef.current = folderPath;
  }, [folderPath]);

  // Derived values from state machine
  const isRalphing = ralphState.status === "running";
  const ralphingPrd = ralphState.status === "running" ? ralphState.prdName : null;
  const currentIteration = ralphState.status === "running" ? ralphState.iterationNumber : null;
  const currentProcessId = ralphState.status === "running" ? ralphState.processId : null;

  // Helper to mark an iteration as stopped
  const markIterationStopped = useCallback(
    async (prdName: string, iterationNumber: number, stopReason?: string) => {
      if (!folderPath) return;
      try {
        if (stopReason) {
          await invoke("db_update_ralph_iteration_stop_reason", {
            folderPath,
            prdName,
            iterationNumber,
            status: "stopped",
            stopReason,
          });
        } else {
          await invoke("db_update_ralph_iteration_status", {
            folderPath,
            prdName,
            iterationNumber,
            status: "stopped",
          });
        }
        setIterations((prev) => ({
          ...prev,
          [prdName]: (prev[prdName] || []).map((i) =>
            i.iteration_number === iterationNumber
              ? { ...i, status: "stopped" as const, stop_reason: stopReason ?? null }
              : i
          ),
        }));
      } catch {
        // Failed to update status
      }
    },
    [folderPath]
  );

  // Load all iterations from database
  const loadAllIterations = useCallback(async () => {
    if (!folderPath) return;
    try {
      const allIterations = await invoke<Record<string, RalphIteration[]>>(
        "db_get_all_ralph_iterations",
        { folderPath }
      );
      setIterations(allIterations);
    } catch (err) {
      console.error("Failed to load iterations:", err);
    }
  }, [folderPath]);

  // Load iterations from database when folder changes
  useEffect(() => {
    if (!folderPath) return;
    // Initial load (deferred to avoid synchronous setState in effect)
    queueMicrotask(() => loadAllIterations());
  }, [folderPath, loadAllIterations]);

  const createAndStartIteration = useCallback(
    async (prdName: string, iterationNumber: number): Promise<string | null> => {
      if (!folderPath) return null;

      // Save iteration to database
      await invoke("db_save_ralph_iteration", {
        folderPath,
        prdName,
        iterationNumber,
        status: "running",
      });

      // Update local state
      setIterations((prev) => ({
        ...prev,
        [prdName]: [
          ...(prev[prdName] || []),
          {
            iteration_number: iterationNumber,
            session_id: "",
            status: "running" as const,
            created_at: new Date().toISOString(),
            provider: null,
          },
        ],
      }));

      // Build the prd path and run Claude
      const prdPath = `.trellico/ralph/${prdName}/prd.json`;
      const prompt = getRalphPrompt(prdPath);

      const processId = await runAI(prompt, folderPath, null);
      return processId;
    },
    [folderPath, runAI]
  );

  const startRalphing = useCallback(
    async (prdName: string) => {
      if (!folderPath || ralphStateRef.current.status === "running") return;

      // AFK mode by default (hitlModeRef is set externally by startRalphingOnce)
      // Reset only if not already set by startRalphingOnce
      if (!hitlModeRef.current) {
        hitlModeRef.current = false;
      }

      // Reset safety controller for new loop start
      controllerRef.current.reset();
      setLoopStats(controllerRef.current.getStats());

      // Load existing iterations to determine next iteration number
      let prdIterations: RalphIteration[] = [];
      try {
        prdIterations = await invoke<RalphIteration[]>("db_get_ralph_iterations", {
          folderPath,
          prdName,
        });
      } catch (err) {
        console.error("Failed to load iterations:", err);
      }

      const nextIterationNumber = prdIterations.length + 1;

      // Clear selection before starting
      setSelectedIteration(null);

      // Create and start the iteration
      let processId: string | null = null;
      try {
        processId = await createAndStartIteration(prdName, nextIterationNumber);
      } catch (err) {
        // If runAI fails (e.g., provider error), mark iteration as stopped
        console.error("Failed to start iteration:", err);
        await markIterationStopped(prdName, nextIterationNumber);
        return;
      }
      if (!processId) return;

      // Update state machine - single state update
      setRalphState({
        status: "running",
        prdName,
        iterationNumber: nextIterationNumber,
        processId,
      });

      // Auto-select the new iteration
      setSelectedIteration({ prd: prdName, iteration: nextIterationNumber });
      onAutoSelectIteration?.();
    },
    [folderPath, createAndStartIteration, onAutoSelectIteration, markIterationStopped]
  );

  // HITL single-iteration mode: run one iteration then stop
  const startRalphingOnce = useCallback(
    async (prdName: string) => {
      hitlModeRef.current = true;
      await startRalphing(prdName);
    },
    [startRalphing]
  );

  const stopRalphing = useCallback(async () => {
    const currentState = ralphStateRef.current;
    if (currentState.status !== "running") return;

    const { prdName, iterationNumber } = currentState;

    // Update state machine first
    setRalphState({ status: "idle" });

    await markIterationStopped(prdName, iterationNumber, "user_stopped");
  }, [markIterationStopped]);

  const selectIteration = useCallback(
    async (prdName: string, iterationNumber: number) => {
      if (!folderPath) return;

      // Capture folder path to detect switches during async operations
      const capturedFolderPath = folderPath;

      setSelectedIteration({ prd: prdName, iteration: iterationNumber });

      // Fetch iteration directly from database
      let iteration: RalphIteration | undefined;
      try {
        const prdIterations = await invoke<RalphIteration[]>("db_get_ralph_iterations", {
          folderPath: capturedFolderPath,
          prdName,
        });
        iteration = prdIterations.find((i) => i.iteration_number === iterationNumber);
      } catch (err) {
        console.error("Failed to fetch iterations:", err);
        return;
      }

      // Abort if folder changed during async operation
      if (folderPathRef.current !== capturedFolderPath) return;

      if (!iteration) return;

      // Check if this is the currently running iteration
      const currentState = ralphStateRef.current;
      const isCurrentRunningIteration =
        currentState.status === "running" &&
        currentState.prdName === prdName &&
        currentState.iterationNumber === iterationNumber;

      if (isCurrentRunningIteration) {
        // Switch to viewing the live session
        const sessionId = store.getProcessSessionId(currentState.processId);
        if (sessionId) {
          // For live session, just switch to it (messages are already accumulating)
          store.viewSession(sessionId);
        }
      } else if (iteration.session_id) {
        // Load session history from database
        try {
          const history = await invoke<AIMessage[]>("db_get_session_messages", {
            sessionId: iteration.session_id,
          });

          // Abort if folder changed during async operation
          if (folderPathRef.current !== capturedFolderPath) return;
          // Skip the first user message (the hidden prompt)
          const filteredHistory =
            history.length > 0 && history[0].type === "user" ? history.slice(1) : history;
          store.viewSession(iteration.session_id, filteredHistory, iteration.provider ?? undefined);
        } catch (err) {
          console.error("Failed to load session history:", err);
        }
      }
    },
    [folderPath, store]
  );

  const clearIterationSelection = useCallback(() => {
    setSelectedIteration(null);
  }, []);

  const clearIterationsForPrd = useCallback((prdName: string) => {
    setIterations((prev) => {
      const next = { ...prev };
      delete next[prdName];
      return next;
    });
  }, []);

  // Handle session ID received - persist immediately so we don't lose it on crash
  const handleSessionIdReceived = useCallback(
    async (processId: string, sessionId: string) => {
      const currentState = ralphStateRef.current;
      // Only persist if this is the process we're tracking
      if (currentState.status !== "running" || currentState.processId !== processId) return;
      if (!folderPath) return;

      const { prdName, iterationNumber } = currentState;
      try {
        await invoke("db_update_ralph_iteration_session_id", {
          folderPath,
          prdName,
          iterationNumber,
          sessionId,
        });
        // Update local state
        setIterations((prev) => ({
          ...prev,
          [prdName]: (prev[prdName] || []).map((i): RalphIteration =>
            i.iteration_number === iterationNumber ? { ...i, session_id: sessionId } : i
          ),
        }));
      } catch (err) {
        console.error("Failed to persist session ID:", err);
      }
    },
    [folderPath]
  );

  // Handle AI exit - called from useAISession when ai-exit event fires
  const handleAIExit = useCallback(
    async (messages: AIMessage[], sessionId: string) => {
      // Read current state from ref (always up-to-date)
      const currentState = ralphStateRef.current;
      if (currentState.status !== "running") return;

      // Only handle exit for the current ralph iteration's process
      // Other Claude sessions (e.g., follow-ups in other iterations) should be ignored
      const ralphSessionId = store.getProcessSessionId(currentState.processId);
      if (sessionId !== ralphSessionId) return;

      const { prdName, iterationNumber } = currentState;

      if (!folderPath) return;

      try {
        // Persist the session ID to the database
        if (sessionId) {
          await invoke("db_update_ralph_iteration_session_id", {
            folderPath,
            prdName,
            iterationNumber,
            sessionId,
          });
        }

        // Extract status block and record iteration with safety controller
        const statusBlock = extractRalphStatusFromMessages(messages);
        controllerRef.current.recordIterationComplete(statusBlock, messages);
        setLoopStats(controllerRef.current.getStats());

        // Check if complete using dual-condition exit gate
        const exitCheck = shouldExitLoop(messages);
        if (exitCheck.shouldExit) {
          // Mark iteration as completed and stop ralphing
          await invoke("db_update_ralph_iteration_status", {
            folderPath,
            prdName,
            iterationNumber,
            status: "completed",
          });

          // Update local state
          setIterations((prev) => ({
            ...prev,
            [prdName]: (prev[prdName] || []).map((i): RalphIteration =>
              i.iteration_number === iterationNumber
                ? { ...i, status: "completed", session_id: sessionId }
                : i
            ),
          }));

          // Update state machine to idle
          setRalphState({ status: "idle" });
          onCompletionRef.current?.(prdName);
        } else {
          // Check safety before continuing
          const safetyCheck = controllerRef.current.canStartNextIteration();
          if (!safetyCheck.allowed) {
            // Safety stop - mark current iteration as completed, then stop
            await invoke("db_update_ralph_iteration_status", {
              folderPath,
              prdName,
              iterationNumber,
              status: "completed",
            });

            setIterations((prev) => ({
              ...prev,
              [prdName]: (prev[prdName] || []).map((i): RalphIteration =>
                i.iteration_number === iterationNumber
                  ? { ...i, status: "completed", session_id: sessionId }
                  : i
              ),
            }));

            setRalphState({ status: "idle" });
            onSafetyStopRef.current?.(prdName, safetyCheck.reason);
            return;
          }

          // HITL mode: stop after single iteration
          if (hitlModeRef.current) {
            hitlModeRef.current = false;
            await invoke("db_update_ralph_iteration_status", {
              folderPath,
              prdName,
              iterationNumber,
              status: "completed",
            });
            setIterations((prev) => ({
              ...prev,
              [prdName]: (prev[prdName] || []).map((i): RalphIteration =>
                i.iteration_number === iterationNumber
                  ? { ...i, status: "completed", session_id: sessionId }
                  : i
              ),
            }));
            setRalphState({ status: "idle" });
            return;
          }

          // Mark current iteration as completed (it finished without COMPLETE signal)
          await invoke("db_update_ralph_iteration_status", {
            folderPath,
            prdName,
            iterationNumber,
            status: "completed",
          });

          // Start next iteration
          const nextIterationNumber = iterationNumber + 1;

          await invoke("db_save_ralph_iteration", {
            folderPath,
            prdName,
            iterationNumber: nextIterationNumber,
            status: "running",
          });

          // Update local state
          setIterations((prev) => ({
            ...prev,
            [prdName]: [
              ...(prev[prdName] || []).map((i) =>
                i.iteration_number === iterationNumber
                  ? { ...i, status: "completed" as const, session_id: sessionId }
                  : i
              ),
              {
                iteration_number: nextIterationNumber,
                session_id: "",
                status: "running" as const,
                created_at: new Date().toISOString(),
                provider: null,
              },
            ],
          }));

          // Run Claude with new session
          const prdPath = `.trellico/ralph/${prdName}/prd.json`;
          const prompt = getRalphPrompt(prdPath);
          let processId: string;
          try {
            processId = await runAI(prompt, folderPath, null);
          } catch (err) {
            // Failed to start next iteration, mark it as stopped
            console.error("Failed to start next iteration:", err);
            await markIterationStopped(prdName, nextIterationNumber);
            setRalphState({ status: "idle" });
            onErrorRef.current?.(prdName, String(err));
            return;
          }

          // Update state machine with new iteration
          setRalphState({
            status: "running",
            prdName,
            iterationNumber: nextIterationNumber,
            processId,
          });

          // Auto-select the new iteration
          setSelectedIteration({ prd: prdName, iteration: nextIterationNumber });
          onAutoSelectIteration?.();
        }
      } catch (err) {
        console.error("Failed to handle AI exit:", err);
        // On error, mark current iteration as stopped and reset to idle state
        await markIterationStopped(prdName, iterationNumber);
        setRalphState({ status: "idle" });
        onErrorRef.current?.(prdName, String(err));
      }
    },
    [folderPath, runAI, onAutoSelectIteration, store, markIterationStopped]
  );

  // Handle AI errors (provider errors, auth errors, etc.) - marks iteration as stopped
  const handleAIError = useCallback(
    async (processId: string) => {
      const currentState = ralphStateRef.current;
      // Only handle if this is our process
      if (currentState.status !== "running" || currentState.processId !== processId) return;

      const { prdName, iterationNumber } = currentState;

      // Mark iteration as stopped and reset state
      await markIterationStopped(prdName, iterationNumber, "provider_error");
      setRalphState({ status: "idle" });
      onErrorRef.current?.(prdName, "Provider error");
    },
    [markIterationStopped]
  );

  return {
    iterations,
    isRalphing,
    ralphingPrd,
    currentIteration,
    selectedIteration,
    currentProcessId,
    loopStats,
    startRalphing,
    startRalphingOnce,
    stopRalphing,
    selectIteration,
    clearIterationSelection,
    clearIterationsForPrd,
    handleAIExit,
    handleAIError,
    handleSessionIdReceived,
  };
}
