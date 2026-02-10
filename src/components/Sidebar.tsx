import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { kebabToTitle } from "@/lib/formatting";
import type { RalphIteration, GeneratingItem } from "@/types";
import { FolderSelector } from "./FolderSelector";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { useTheme } from "@/hooks/useTheme";
import { MoreHorizontal, Pencil, Trash2, Sun, Moon, Monitor } from "lucide-react";

interface FolderOption {
  path: string;
  name: string;
  isRunning: boolean;
}

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  plans: string[];
  selectedPlan: string | null;
  onSelectPlan: (plan: string) => void;
  onNewPlan: () => void;
  ralphPrds: string[];
  selectedRalphPrd: string | null;
  onSelectRalphPrd: (prd: string) => void;
  ralphIterations: Record<string, RalphIteration[]>;
  selectedRalphIteration: { prd: string; iteration: number } | null;
  onSelectRalphIteration: (prd: string, iteration: number) => void;
  generatingPlans: GeneratingItem[];
  generatingRalphPrds: GeneratingItem[];
  onSelectGeneratingItem: (item: GeneratingItem) => void;
  selectedGeneratingItemId: string | null;
  // Multi-folder props
  folders: FolderOption[];
  activeFolderPath: string | null;
  onSelectFolder: (path: string) => void;
  onCloseFolder: (path: string) => void;
  onAddFolder: () => void;
  // Session/PRD management
  onRenameSession: (sessionId: string, currentName: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onRenameRalphPrd: (prdName: string) => void;
  onDeleteRalphPrd: (prdName: string) => void;
}

function SidebarToggleIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18" />
    </svg>
  );
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        "transition-transform shrink-0",
        expanded ? "rotate-90" : "rotate-0"
      )}
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

const SAFETY_STOP_REASONS = [
  "circuit_breaker",
  "rate_limit",
  "max_iterations",
  "test_only_loop",
];

function isSafetyStop(stopReason?: string | null): boolean {
  if (!stopReason) return false;
  return SAFETY_STOP_REASONS.some((r) => stopReason.startsWith(r));
}

function formatStopReason(stopReason: string): string {
  if (stopReason.startsWith("circuit_breaker")) return "Circuit breaker tripped";
  if (stopReason.startsWith("rate_limit")) return "Rate limit reached";
  if (stopReason.startsWith("max_iterations")) return "Max iterations reached";
  if (stopReason.startsWith("test_only_loop")) return "Test-only loop detected";
  if (stopReason === "user_stopped") return "Stopped by user";
  if (stopReason === "provider_error") return "Provider error";
  return stopReason;
}

function StatusDot({ status, stopReason }: { status: string; stopReason?: string | null }) {
  const safetyStop = status === "stopped" && isSafetyStop(stopReason);

  const dot = (
    <span
      className={cn(
        "w-2 h-2 rounded-full shrink-0",
        status === "running" && "bg-emerald-500 animate-pulse",
        status === "completed" && "bg-emerald-500",
        status === "stopped" && safetyStop && "bg-amber-500",
        status === "stopped" && !safetyStop && "bg-red-500"
      )}
    />
  );

  if (status === "stopped" && stopReason) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>{dot}</TooltipTrigger>
          <TooltipContent side="right">
            {formatStopReason(stopReason)}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return dot;
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex items-center gap-0.5 bg-muted/50 rounded-md p-0.5">
      <button
        onClick={() => setTheme("light")}
        className={cn(
          "p-1 rounded transition-colors",
          theme === "light"
            ? "bg-background text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        )}
        title="Light mode"
      >
        <Sun className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => setTheme("dark")}
        className={cn(
          "p-1 rounded transition-colors",
          theme === "dark"
            ? "bg-background text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        )}
        title="Dark mode"
      >
        <Moon className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => setTheme("system")}
        className={cn(
          "p-1 rounded transition-colors",
          theme === "system"
            ? "bg-background text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        )}
        title="System theme"
      >
        <Monitor className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function SidebarFooter() {
  return (
    <div className="mt-auto border-t px-3 py-2 flex items-center justify-end">
      <ThemeToggle />
    </div>
  );
}

export function Sidebar({
  isOpen,
  onToggle,
  activeTab,
  onTabChange,
  plans,
  selectedPlan,
  onSelectPlan,
  onNewPlan,
  ralphPrds,
  selectedRalphPrd,
  onSelectRalphPrd,
  ralphIterations,
  selectedRalphIteration,
  onSelectRalphIteration,
  generatingPlans,
  generatingRalphPrds,
  onSelectGeneratingItem,
  selectedGeneratingItemId,
  folders,
  activeFolderPath,
  onSelectFolder,
  onCloseFolder,
  onAddFolder,
  onRenameSession,
  onDeleteSession,
  onRenameRalphPrd,
  onDeleteRalphPrd,
}: SidebarProps) {
  const [expandedPrds, setExpandedPrds] = useState<Set<string>>(new Set());
  const [prevIterationsKeys, setPrevIterationsKeys] = useState<string[]>([]);

  // Auto-expand PRDs when they get iterations (React pattern for syncing with props)
  const currentKeys = Object.keys(ralphIterations).filter(
    (prd) => ralphIterations[prd]?.length > 0
  );
  const keysChanged = currentKeys.length !== prevIterationsKeys.length ||
    currentKeys.some((key) => !prevIterationsKeys.includes(key));

  if (keysChanged) {
    setPrevIterationsKeys(currentKeys);
    const newPrds = currentKeys.filter((prd) => !expandedPrds.has(prd));
    if (newPrds.length > 0) {
      const next = new Set(expandedPrds);
      newPrds.forEach((prd) => next.add(prd));
      setExpandedPrds(next);
    }
  }

  const togglePrdExpand = (prd: string) => {
    setExpandedPrds((prev) => {
      const next = new Set(prev);
      if (next.has(prd)) {
        next.delete(prd);
      } else {
        next.add(prd);
      }
      return next;
    });
  };

  return (
    <>
      {/* Sidebar */}
      <aside
        className={cn(
          "border-r flex flex-col bg-sidebar transition-all duration-200 relative z-10",
          isOpen ? "w-64" : "w-0 border-r-0"
        )}
      >
        <div
          className={cn(
            "flex flex-col h-full overflow-hidden w-64",
            isOpen ? "opacity-100" : "opacity-0"
          )}
        >
          {/* Titlebar area with toggle button next to traffic lights */}
          <div className="h-12 relative shrink-0">
            <div className="absolute inset-0" data-tauri-drag-region />
            <button
              onClick={onToggle}
              className="absolute left-[85px] top-1/2 -translate-y-[calc(50%+2px)] p-1 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground z-10"
            >
              <SidebarToggleIcon />
            </button>
          </div>
          {/* Folder selector */}
          <FolderSelector
            folders={folders}
            activeFolderPath={activeFolderPath}
            onSelectFolder={onSelectFolder}
            onCloseFolder={onCloseFolder}
            onAddFolder={onAddFolder}
          />
          <div className="px-2">
            <Tabs value={activeTab} onValueChange={onTabChange} className="w-full">
              <TabsList className="w-full">
                <TabsTrigger value="plans" className="flex-1">
                  Plans
                </TabsTrigger>
                <TabsTrigger value="ralph" className="flex-1">
                  Ralph
                </TabsTrigger>
              </TabsList>
              <TabsContent value="plans" className="mt-0">
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start gap-2 hover:bg-muted"
                  onClick={onNewPlan}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M8 3v10M3 8h10" />
                  </svg>
                  New plan
                </Button>
                {plans.length > 0 || generatingPlans.length > 0 ? (
                  <div className="mt-2 space-y-px">
                    {generatingPlans.map((item) => (
                      <div
                        key={item.id}
                        className={cn(
                          "group flex items-center rounded-md transition-colors",
                          selectedGeneratingItemId === item.id
                            ? "bg-primary/8"
                            : "hover:bg-muted/30"
                        )}
                      >
                        <button
                          onClick={() => onSelectGeneratingItem(item)}
                          className={cn(
                            "flex-1 text-left px-2 py-1.5 text-sm truncate",
                            selectedGeneratingItemId === item.id
                              ? "text-foreground font-medium"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {item.displayName}
                        </button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              className="p-1 mr-1 rounded opacity-0 group-hover:opacity-100 hover:bg-muted text-muted-foreground hover:text-foreground transition-opacity"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onRenameSession(item.sessionId, item.displayName)}>
                              <Pencil className="w-4 h-4 mr-2" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => onDeleteSession(item.sessionId)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="w-4 h-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    ))}
                    {plans.map((plan) => (
                      <button
                        key={plan}
                        onClick={() => onSelectPlan(plan)}
                        className={cn(
                          "w-full text-left px-2 py-1.5 text-sm rounded-md transition-colors truncate",
                          selectedPlan === plan
                            ? "bg-primary/8 text-foreground font-medium"
                            : "text-muted-foreground hover:bg-muted/30 hover:text-foreground"
                        )}
                      >
                        {kebabToTitle(plan)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground px-1 mt-2">No plans yet</p>
                )}
              </TabsContent>
              <TabsContent value="ralph" className="mt-0">
                {ralphPrds.length > 0 || generatingRalphPrds.length > 0 ? (
                  <div className="mt-2 space-y-px">
                    {generatingRalphPrds.map((item) => (
                      <div
                        key={item.id}
                        className={cn(
                          "group flex items-center rounded-md transition-colors",
                          selectedGeneratingItemId === item.id
                            ? "bg-primary/8"
                            : "hover:bg-muted/30"
                        )}
                      >
                        <button
                          onClick={() => onSelectGeneratingItem(item)}
                          className={cn(
                            "flex-1 text-left px-2 py-1.5 text-sm truncate",
                            selectedGeneratingItemId === item.id
                              ? "text-foreground font-medium"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {item.displayName}
                        </button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              className="p-1 mr-1 rounded opacity-0 group-hover:opacity-100 hover:bg-muted text-muted-foreground hover:text-foreground transition-opacity"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onRenameSession(item.sessionId, item.displayName)}>
                              <Pencil className="w-4 h-4 mr-2" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => onDeleteSession(item.sessionId)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="w-4 h-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    ))}
                    {ralphPrds.map((prd) => {
                      const iterations = ralphIterations[prd] || [];
                      const hasIterations = iterations.length > 0;
                      const isExpanded = expandedPrds.has(prd);
                      const isPrdSelected = selectedRalphPrd === prd && !selectedRalphIteration;

                      return (
                        <div key={prd}>
                          <div
                            className={cn(
                              "group flex items-center gap-1 rounded-md transition-colors",
                              isPrdSelected ? "bg-primary/8" : "hover:bg-muted/30"
                            )}
                          >
                            {hasIterations && (
                              <button
                                onClick={() => togglePrdExpand(prd)}
                                className="p-1 rounded hover:bg-muted/30 text-muted-foreground hover:text-foreground"
                              >
                                <ChevronIcon expanded={isExpanded} />
                              </button>
                            )}
                            <button
                              onClick={() => onSelectRalphPrd(prd)}
                              className={cn(
                                "flex-1 text-left py-1.5 text-sm truncate",
                                hasIterations ? "px-1" : "px-2",
                                isPrdSelected
                                  ? "text-foreground font-medium"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {kebabToTitle(prd)}
                            </button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  className="p-1 mr-1 rounded opacity-0 group-hover:opacity-100 hover:bg-muted text-muted-foreground hover:text-foreground transition-opacity"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => onRenameRalphPrd(prd)}>
                                  <Pencil className="w-4 h-4 mr-2" />
                                  Rename
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => onDeleteRalphPrd(prd)}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="w-4 h-4 mr-2" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          {hasIterations && isExpanded && (
                            <div className="ml-6 space-y-px mt-0.5">
                              {iterations.map((iter) => {
                                const isIterSelected =
                                  selectedRalphIteration?.prd === prd &&
                                  selectedRalphIteration?.iteration === iter.iteration_number;
                                return (
                                  <button
                                    key={iter.iteration_number}
                                    onClick={() => onSelectRalphIteration(prd, iter.iteration_number)}
                                    className={cn(
                                      "w-full text-left px-2 py-1 text-xs rounded-md transition-colors flex items-center gap-2",
                                      isIterSelected
                                        ? "bg-primary/8 text-foreground font-medium"
                                        : "text-muted-foreground hover:bg-muted/30 hover:text-foreground"
                                    )}
                                  >
                                    <StatusDot status={iter.status} stopReason={iter.stop_reason} />
                                    <span>Iteration {iter.iteration_number}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground px-1 mt-2">No Ralph PRDs yet</p>
                )}
              </TabsContent>
            </Tabs>
          </div>
          <SidebarFooter />
        </div>
      </aside>

      {/* Toggle button and drag region when sidebar is closed */}
      {!isOpen && (
        <div className="absolute top-0 left-0 h-12 w-32 z-50">
          <div className="absolute inset-0" data-tauri-drag-region />
          <button
            onClick={onToggle}
            className="absolute left-[85px] top-1/2 -translate-y-[calc(50%+2px)] p-1 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground z-10"
          >
            <SidebarToggleIcon />
          </button>
        </div>
      )}
    </>
  );
}
