import type {
  CircuitBreakerConfig,
  CircuitBreakerState,
  CircuitBreakerSnapshot,
  RalphStatusBlock,
  AIMessage,
} from "@/types";

export class CircuitBreaker {
  private config: CircuitBreakerConfig;
  private state: CircuitBreakerState = "closed";
  private noProgressCount = 0;
  private sameErrorCount = 0;
  private permissionDenialCount = 0;
  private lastError: string | null = null;
  private lastStateChange: number = Date.now();
  private openedAt: number | null = null;

  constructor(config: CircuitBreakerConfig) {
    this.config = config;
  }

  recordIteration(status: RalphStatusBlock | null, messages: AIMessage[]): void {
    if (!this.config.enabled) return;

    const hasProgress = this.detectProgress(status, messages);
    const errorSummary = status?.errorSummary || null;
    const hasPermissionDenial = this.detectPermissionDenial(messages);

    if (hasProgress) {
      // Good iteration - reset counters
      this.noProgressCount = 0;
      this.sameErrorCount = 0;
      this.permissionDenialCount = 0;
      this.lastError = null;

      if (this.state === "half_open") {
        this.transitionTo("closed");
      }
    } else {
      // No progress
      this.noProgressCount++;

      // Track same error
      if (errorSummary) {
        if (errorSummary === this.lastError) {
          this.sameErrorCount++;
        } else {
          this.sameErrorCount = 1;
          this.lastError = errorSummary;
        }
      }

      // Track permission denials
      if (hasPermissionDenial) {
        this.permissionDenialCount++;
      }

      // Check if we should open the circuit
      if (this.state === "half_open") {
        // Probe failed, go back to open
        this.transitionTo("open");
      } else if (this.state === "closed") {
        if (
          this.noProgressCount >= this.config.maxNoProgressCount ||
          this.sameErrorCount >= this.config.maxSameErrorCount ||
          this.permissionDenialCount >= this.config.maxPermissionDenialCount
        ) {
          this.transitionTo("open");
        }
      }
    }
  }

  canProceed(): boolean {
    if (!this.config.enabled) return true;

    if (this.state === "closed") return true;

    if (this.state === "open" && this.openedAt) {
      const elapsed = Date.now() - this.openedAt;
      if (elapsed >= this.config.halfOpenRetryAfterMs) {
        this.transitionTo("half_open");
        return true;
      }
      return false;
    }

    // half_open - allow one probe
    return this.state === "half_open";
  }

  getState(): CircuitBreakerState {
    return this.state;
  }

  getSnapshot(): CircuitBreakerSnapshot {
    return {
      state: this.state,
      noProgressCount: this.noProgressCount,
      sameErrorCount: this.sameErrorCount,
      permissionDenialCount: this.permissionDenialCount,
      lastError: this.lastError,
      lastStateChange: this.lastStateChange,
    };
  }

  reset(): void {
    this.state = "closed";
    this.noProgressCount = 0;
    this.sameErrorCount = 0;
    this.permissionDenialCount = 0;
    this.lastError = null;
    this.lastStateChange = Date.now();
    this.openedAt = null;
  }

  private transitionTo(newState: CircuitBreakerState): void {
    this.state = newState;
    this.lastStateChange = Date.now();
    if (newState === "open") {
      this.openedAt = Date.now();
    } else {
      this.openedAt = null;
    }
  }

  private detectProgress(
    status: RalphStatusBlock | null,
    _messages: AIMessage[]
  ): boolean {
    if (!status) return false;

    // Progress = tasks completed increased, or files were modified, or tests passed
    return (
      status.tasksCompleted > 0 ||
      status.filesModified.length > 0 ||
      status.testsStatus === "PASS"
    );
  }

  private detectPermissionDenial(messages: AIMessage[]): boolean {
    const lastMessages = messages.slice(-3);
    return lastMessages.some((m) => {
      const text =
        typeof m.content === "string" ? m.content : "";
      return (
        text.includes("permission denied") ||
        text.includes("Permission denied") ||
        text.includes("PERMISSION_DENIED")
      );
    });
  }
}
