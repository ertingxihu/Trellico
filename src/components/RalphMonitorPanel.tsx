import type { RalphLoopStats, RalphSafetyConfig } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";

interface RalphMonitorPanelProps {
  stats: RalphLoopStats;
  config: RalphSafetyConfig;
}

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

export function RalphMonitorPanel({ stats, config }: RalphMonitorPanelProps) {
  const [isOpen, setIsOpen] = useState(true);

  const cbState = stats.circuitBreaker.state;
  const apiUsage = config.rateLimit.enabled
    ? (stats.apiCallsThisHour / config.rateLimit.maxCallsPerHour) * 100
    : 0;
  const runDuration = useMemo(() => {
    if (!stats.startedAt) return 0;
    return (stats.lastIterationAt ?? stats.startedAt) - stats.startedAt;
  }, [stats.startedAt, stats.lastIterationAt]);

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <button className="w-full flex items-center justify-between px-3 py-2 text-[11px] text-muted-foreground hover:text-foreground transition-colors">
          <span className="font-mono uppercase tracking-wider">Monitor</span>
          <svg
            width="10"
            height="10"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn(
              "transition-transform",
              isOpen ? "rotate-90" : "rotate-0"
            )}
          >
            <path d="M6 4l4 4-4 4" />
          </svg>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-3 pb-3 space-y-2">
          {/* Iteration count */}
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-muted-foreground">Iterations</span>
            <span>
              {stats.completedIterations}/{stats.totalIterations}
              {stats.failedIterations > 0 && (
                <span className="text-destructive ml-1">
                  ({stats.failedIterations} failed)
                </span>
              )}
            </span>
          </div>

          {/* Circuit breaker state */}
          {config.circuitBreaker.enabled && (
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-muted-foreground">Circuit Breaker</span>
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px] px-1.5 py-0",
                  cbState === "closed" &&
                    "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
                  cbState === "half_open" &&
                    "bg-amber-500/10 text-amber-400 border-amber-500/20",
                  cbState === "open" &&
                    "bg-red-500/10 text-red-400 border-red-500/20"
                )}
              >
                {cbState}
              </Badge>
            </div>
          )}

          {/* API calls */}
          {config.rateLimit.enabled && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">API Calls/hr</span>
                <span>
                  {stats.apiCallsThisHour}/{config.rateLimit.maxCallsPerHour}
                </span>
              </div>
              <Progress value={apiUsage} className="h-1" />
            </div>
          )}

          {/* Run duration */}
          {stats.startedAt && (
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-muted-foreground">Duration</span>
              <span>{formatDuration(runDuration)}</span>
            </div>
          )}

          {/* Test-only loop warning */}
          {stats.consecutiveTestOnlyCount > 0 && (
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-amber-400">Test-only loops</span>
              <span className="text-amber-400">
                {stats.consecutiveTestOnlyCount}
              </span>
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
