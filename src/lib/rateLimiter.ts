import type { RateLimitConfig } from "@/types";

export class RateLimiter {
  private config: RateLimitConfig;
  private timestamps: number[] = [];

  constructor(config: RateLimitConfig) {
    this.config = config;
  }

  recordCall(): void {
    this.timestamps.push(Date.now());
  }

  canCall(): boolean {
    if (!this.config.enabled) return true;
    this.pruneOldTimestamps();
    return this.timestamps.length < this.config.maxCallsPerHour;
  }

  getCooldownMs(): number {
    if (!this.config.enabled || this.timestamps.length === 0) return 0;
    this.pruneOldTimestamps();
    if (this.timestamps.length < this.config.maxCallsPerHour) return 0;
    const oldest = this.timestamps[0];
    const expiresAt = oldest + 3_600_000;
    return Math.max(0, expiresAt - Date.now());
  }

  getCallsThisHour(): number {
    this.pruneOldTimestamps();
    return this.timestamps.length;
  }

  reset(): void {
    this.timestamps = [];
  }

  private pruneOldTimestamps(): void {
    const cutoff = Date.now() - 3_600_000; // 1 hour ago
    this.timestamps = this.timestamps.filter((t) => t > cutoff);
  }
}
