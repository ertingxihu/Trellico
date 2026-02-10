export interface AIMessage {
  type: string;
  subtype?: string;
  message?: {
    role?: string;
    // content can be a string (user messages from JSONL) or array (assistant messages)
    content?: string | Array<{ type: string; text?: string; name?: string; input?: Record<string, unknown> }>;
  };
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  content?: string;
  result?: string;
  total_cost_usd?: number;
  duration_ms?: number;
  session_id?: string;
  /** If present, this message is part of a subagent context (not a real user message) */
  parent_tool_use_id?: string;
}

export type Provider = "claude_code" | "amp" | "codex";

export interface FolderSession {
  id: string;
  provider: string;
  session_type: "plan" | "ralph_prd";
  display_name: string | null;
  created_at: string;
  linked_plan: string | null;
  linked_ralph_prd: string | null;
  linked_ralph_iteration: string | null;
}

export interface SessionPlanLink {
  session_id: string;
  plan_file_name: string;
  link_type: "plan" | "ralph_prd";
  created_at: string;
  updated_at: string;
  provider: Provider;
}

export interface RalphIteration {
  iteration_number: number;
  session_id: string;
  status: "running" | "completed" | "stopped";
  created_at: string;
  provider: Provider | null;
  stop_reason?: string | null;
}

export interface GeneratingItem {
  id: string;              // Unique ID (use processId)
  displayName: string;     // User message or "Converting [name]..."
  type: "plan" | "ralph_prd";
  sessionId: string;       // Session ID (starts as __pending__${id}, updated when real ID received)
  targetName?: string;     // For ralph_prd: the expected prd name (plan filename)
  provider?: Provider;     // Provider used for this session (for enforcing provider match on continue)
}

// ============================================================
// Ralph Safety Types
// ============================================================

export type CircuitBreakerState = "closed" | "half_open" | "open";

export interface CircuitBreakerConfig {
  maxNoProgressCount: number;
  maxSameErrorCount: number;
  maxPermissionDenialCount: number;
  halfOpenRetryAfterMs: number;
  enabled: boolean;
}

export interface RateLimitConfig {
  maxCallsPerHour: number;
  cooldownMs: number;
  enabled: boolean;
}

export interface TimeoutConfig {
  maxIterationMs: number;
  enabled: boolean;
}

export interface AfkModeConfig {
  maxIterations: number;
  enabled: boolean;
}

export interface RalphSafetyConfig {
  circuitBreaker: CircuitBreakerConfig;
  rateLimit: RateLimitConfig;
  timeout: TimeoutConfig;
  afkMode: AfkModeConfig;
}

export interface RalphStatusBlock {
  status: "IN_PROGRESS" | "COMPLETED" | "BLOCKED" | "FAILED";
  tasksCompleted: number;
  tasksTotal: number;
  filesModified: string[];
  testsStatus: "PASS" | "FAIL" | "SKIPPED" | "NOT_RUN";
  exitSignal: boolean;
  recommendation: "CONTINUE" | "STOP" | "RETRY" | "INVESTIGATE";
  errorSummary?: string;
}

export interface CircuitBreakerSnapshot {
  state: CircuitBreakerState;
  noProgressCount: number;
  sameErrorCount: number;
  permissionDenialCount: number;
  lastError: string | null;
  lastStateChange: number;
}

export interface RalphLoopStats {
  totalIterations: number;
  completedIterations: number;
  failedIterations: number;
  totalApiCalls: number;
  apiCallsThisHour: number;
  startedAt: number | null;
  lastIterationAt: number | null;
  circuitBreaker: CircuitBreakerSnapshot;
  consecutiveTestOnlyCount: number;
}
