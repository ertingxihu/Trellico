import type {
  RalphSafetyConfig,
  RalphStatusBlock,
  RalphLoopStats,
  AIMessage,
} from "@/types";
import { CircuitBreaker } from "./circuitBreaker";
import { RateLimiter } from "./rateLimiter";
import { TestOnlyDetector } from "./testOnlyDetector";

export class RalphSafetyController {
  private config: RalphSafetyConfig;
  private circuitBreaker: CircuitBreaker;
  private rateLimiter: RateLimiter;
  private testOnlyDetector: TestOnlyDetector;

  private totalIterations = 0;
  private completedIterations = 0;
  private failedIterations = 0;
  private totalApiCalls = 0;
  private startedAt: number | null = null;
  private lastIterationAt: number | null = null;

  constructor(config: RalphSafetyConfig) {
    this.config = config;
    this.circuitBreaker = new CircuitBreaker(config.circuitBreaker);
    this.rateLimiter = new RateLimiter(config.rateLimit);
    this.testOnlyDetector = new TestOnlyDetector();
  }

  canStartNextIteration(): { allowed: boolean; reason: string } {
    // Check circuit breaker (if enabled)
    if (this.config.circuitBreaker.enabled && !this.circuitBreaker.canProceed()) {
      return {
        allowed: false,
        reason: `circuit_breaker: ${this.circuitBreaker.getState()} state`,
      };
    }

    // Check rate limiter (if enabled)
    if (this.config.rateLimit.enabled && !this.rateLimiter.canCall()) {
      const cooldown = this.rateLimiter.getCooldownMs();
      return {
        allowed: false,
        reason: `rate_limit: ${this.rateLimiter.getCallsThisHour()}/${this.config.rateLimit.maxCallsPerHour} calls/hour, cooldown ${Math.ceil(cooldown / 1000)}s`,
      };
    }

    // Check AFK mode (if enabled)
    if (this.config.afkMode.enabled && this.totalIterations >= this.config.afkMode.maxIterations) {
      return {
        allowed: false,
        reason: `max_iterations: reached ${this.config.afkMode.maxIterations} iterations limit`,
      };
    }

    // Check test-only loop (always checked when circuit breaker is enabled)
    if (this.config.circuitBreaker.enabled && this.testOnlyDetector.isStuck()) {
      return {
        allowed: false,
        reason: `test_only_loop: ${this.testOnlyDetector.getConsecutiveCount()} consecutive test-only iterations`,
      };
    }

    return { allowed: true, reason: "" };
  }

  recordIterationComplete(
    status: RalphStatusBlock | null,
    messages: AIMessage[]
  ): void {
    this.totalIterations++;
    this.totalApiCalls++;
    this.lastIterationAt = Date.now();

    if (!this.startedAt) {
      this.startedAt = Date.now();
    }

    if (status?.status === "COMPLETED" || status?.status === "IN_PROGRESS") {
      this.completedIterations++;
    } else {
      this.failedIterations++;
    }

    // Record to sub-systems
    this.circuitBreaker.recordIteration(status, messages);
    this.rateLimiter.recordCall();
    this.testOnlyDetector.recordIteration(status);
  }

  getStats(): RalphLoopStats {
    return {
      totalIterations: this.totalIterations,
      completedIterations: this.completedIterations,
      failedIterations: this.failedIterations,
      totalApiCalls: this.totalApiCalls,
      apiCallsThisHour: this.rateLimiter.getCallsThisHour(),
      startedAt: this.startedAt,
      lastIterationAt: this.lastIterationAt,
      circuitBreaker: this.circuitBreaker.getSnapshot(),
      consecutiveTestOnlyCount: this.testOnlyDetector.getConsecutiveCount(),
    };
  }

  reset(): void {
    this.totalIterations = 0;
    this.completedIterations = 0;
    this.failedIterations = 0;
    this.totalApiCalls = 0;
    this.startedAt = null;
    this.lastIterationAt = null;
    this.circuitBreaker.reset();
    this.rateLimiter.reset();
    this.testOnlyDetector.reset();
  }
}
