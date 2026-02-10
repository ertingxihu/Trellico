import { useState, type RefObject } from "react";
import type { AIMessage, RalphIteration, RalphLoopStats, RalphSafetyConfig } from "@/types";
import { SplitView } from "./SplitView";
import { ChatPanel } from "./ChatPanel";
import { ContentPanel } from "./ContentPanel";
import { Button } from "@/components/ui/button";
import { RalphMonitorPanel } from "./RalphMonitorPanel";
import { RalphSafetySettings } from "./RalphSafetySettings";

interface RalphPrdSplitViewProps {
  messages: AIMessage[];
  scrollRef: RefObject<HTMLDivElement | null>;
  showScrollbar: boolean;
  onScroll: () => void;
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onStop: () => void;
  isRunning: boolean;
  ralphLinkedSessionId: string | null;
  sidebarOpen: boolean;
  selectedRalphPrd: string;
  ralphPrdContent: string;
  splitPosition: number;
  onSplitChange: (pos: number) => void;
  onStartRalphing: () => void;
  onRunOnce: () => void;
  isRalphing: boolean;
  ralphingPrd: string | null;
  isViewingIteration: boolean;
  iterations: RalphIteration[];
  selectedIterationNumber: number | null;
  loopStats: RalphLoopStats;
  safetyConfig: RalphSafetyConfig;
  onSafetyConfigChange: (config: RalphSafetyConfig) => void;
}

export function RalphPrdSplitView({
  messages,
  scrollRef,
  showScrollbar,
  onScroll,
  inputValue,
  onInputChange,
  onSubmit,
  onStop,
  isRunning,
  ralphLinkedSessionId,
  sidebarOpen,
  selectedRalphPrd,
  ralphPrdContent,
  splitPosition,
  onSplitChange,
  onStartRalphing,
  onRunOnce,
  isRalphing,
  ralphingPrd,
  isViewingIteration,
  iterations,
  selectedIterationNumber,
  loopStats,
  safetyConfig,
  onSafetyConfigChange,
}: RalphPrdSplitViewProps) {
  const [safetySettingsOpen, setSafetySettingsOpen] = useState(false);

  // Right panel needs padding when sidebar is closed AND left panel is nearly collapsed
  const leftPanelCollapsed = splitPosition < 6;
  const rightPanelNeedsPadding = !sidebarOpen && leftPanelCollapsed;

  // Check iteration states
  const lastIteration = iterations[iterations.length - 1];
  const isRalphingThisPrd = isRalphing && ralphingPrd === selectedRalphPrd;
  const isRalphingCompleted =
    !isRalphing && lastIteration?.status === "completed";
  // Treat both "stopped" and stale "running" (state machine idle) as resumable
  const canResume =
    !isRalphing &&
    (lastIteration?.status === "stopped" || lastIteration?.status === "running");

  // Check if viewing a stopped/running iteration that is the latest (can resume from iteration view)
  const selectedIteration = selectedIterationNumber
    ? iterations.find((i) => i.iteration_number === selectedIterationNumber)
    : null;
  const isLatestIteration =
    selectedIterationNumber === lastIteration?.iteration_number;
  const canResumeFromIteration =
    isViewingIteration &&
    isLatestIteration &&
    (selectedIteration?.status === "stopped" || selectedIteration?.status === "running") &&
    !isRalphing;

  // Determine button state
  const buttonDisabled = isRunning || isRalphingThisPrd || isRalphingCompleted;
  const buttonText = isRalphingThisPrd
    ? "In Progress..."
    : isRalphingCompleted
      ? "Completed"
      : canResume
        ? "Resume Ralphing!"
        : "Start Ralphing!";

  // Show monitor panel when any safety feature is enabled or when ralphing
  const hasAnySafetyEnabled =
    safetyConfig.circuitBreaker.enabled ||
    safetyConfig.rateLimit.enabled ||
    safetyConfig.timeout.enabled ||
    safetyConfig.afkMode.enabled;
  const showMonitor = hasAnySafetyEnabled && (isRalphingThisPrd || loopStats.totalIterations > 0);

  return (
    <>
      <SplitView
        leftPanel={
          <ChatPanel
            messages={messages}
            scrollRef={scrollRef}
            showScrollbar={showScrollbar}
            onScroll={onScroll}
            inputValue={inputValue}
            onInputChange={onInputChange}
            onSubmit={onSubmit}
            onStop={onStop}
            isRunning={isRunning}
            hasLinkedSession={!!ralphLinkedSessionId}
            sidebarOpen={sidebarOpen}
            emptyMessage="No chat history for this Ralph PRD"
          />
        }
        rightPanel={
          <ContentPanel
            title={`${selectedRalphPrd}.json`}
            content={ralphPrdContent}
            contentType="json"
            rightPanelNeedsPadding={rightPanelNeedsPadding}
            isRalphPrd
            headerActions={
              <div className="flex items-center gap-2">
                {/* Safety settings gear */}
                <button
                  onClick={() => setSafetySettingsOpen(true)}
                  className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                  title="Safety settings"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>

                {/* Main action buttons */}
                {!isViewingIteration ? (
                  <>
                    {!isRalphingThisPrd && !isRalphingCompleted && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={onRunOnce}
                        disabled={isRunning || isRalphing}
                        className="font-mono text-sm"
                      >
                        Run Once
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={onStartRalphing}
                      disabled={buttonDisabled}
                      className="font-mono text-sm"
                    >
                      {isRalphingThisPrd && (
                        <span className="w-2 h-2 rounded-full bg-primary-foreground animate-pulse mr-2" />
                      )}
                      {buttonText}
                    </Button>
                  </>
                ) : canResumeFromIteration ? (
                  <Button size="sm" onClick={onStartRalphing} disabled={isRunning}>
                    Resume Ralphing!
                  </Button>
                ) : undefined}
              </div>
            }
            footerContent={
              showMonitor ? (
                <RalphMonitorPanel stats={loopStats} config={safetyConfig} />
              ) : undefined
            }
          />
        }
        splitPosition={splitPosition}
        onSplitChange={onSplitChange}
      />

      <RalphSafetySettings
        config={safetyConfig}
        onConfigChange={onSafetyConfigChange}
        isOpen={safetySettingsOpen}
        onClose={() => setSafetySettingsOpen(false)}
      />
    </>
  );
}
