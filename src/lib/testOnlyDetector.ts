import type { RalphStatusBlock } from "@/types";

const TEST_FILE_PATTERNS = [
  /\.test\./,
  /\.spec\./,
  /__tests__\//,
  /\/tests\//,
  /\.test$/,
  /\.spec$/,
];

function isTestFile(path: string): boolean {
  return TEST_FILE_PATTERNS.some((pattern) => pattern.test(path));
}

export class TestOnlyDetector {
  private consecutiveTestOnlyCount = 0;

  recordIteration(status: RalphStatusBlock | null): void {
    if (!status || status.filesModified.length === 0) {
      // No files modified - not a test-only iteration, but also not progress
      return;
    }

    const allTestFiles = status.filesModified.every(isTestFile);
    if (allTestFiles) {
      this.consecutiveTestOnlyCount++;
    } else {
      this.consecutiveTestOnlyCount = 0;
    }
  }

  isStuck(): boolean {
    return this.consecutiveTestOnlyCount >= 3;
  }

  getConsecutiveCount(): number {
    return this.consecutiveTestOnlyCount;
  }

  reset(): void {
    this.consecutiveTestOnlyCount = 0;
  }
}
