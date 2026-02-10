import type { RalphSafetyConfig } from "@/types";

export function getDefaultSafetyConfig(): RalphSafetyConfig {
  return {
    circuitBreaker: {
      maxNoProgressCount: 3,
      maxSameErrorCount: 2,
      maxPermissionDenialCount: 3,
      halfOpenRetryAfterMs: 60_000,
      enabled: false,
    },
    rateLimit: {
      maxCallsPerHour: 60,
      cooldownMs: 60_000,
      enabled: false,
    },
    timeout: {
      maxIterationMs: 1_800_000, // 30 minutes
      enabled: false,
    },
    afkMode: {
      maxIterations: 50,
      enabled: false,
    },
  };
}
