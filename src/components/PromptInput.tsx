import { cn } from "@/lib/utils";

interface PromptInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onStop: () => void;
  isRunning: boolean;
  placeholder?: string;
  rows?: number;
  variant?: "default" | "compact";
  autoFocus?: boolean;
  providerSlot?: React.ReactNode;
}

export function PromptInput({
  value,
  onChange,
  onSubmit,
  onStop,
  isRunning,
  placeholder = "Ask anything...",
  rows = 4,
  variant = "default",
  autoFocus = false,
  providerSlot,
}: PromptInputProps) {
  const isCompact = variant === "compact";

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !isRunning) {
        onSubmit(e);
      }
    }
  };

  return (
    <div
      className={cn(
        "rounded-lg border border-[#e8e2dd] dark:border-border bg-[#FAF7F5] dark:bg-muted/20 overflow-hidden"
      )}
    >
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={isCompact ? 3 : rows}
        autoFocus={autoFocus}
        className={cn(
          "w-full resize-none bg-transparent border-0 outline-none px-3 py-2.5 font-mono text-[#594545] dark:text-foreground placeholder:text-[#594545]/30 dark:placeholder:text-muted-foreground/40",
          isCompact ? "text-sm" : "text-base"
        )}
      />
      <div className="flex items-center justify-between px-2 pb-2">
        <div className="flex items-center min-w-0">
          {providerSlot}
        </div>
        <button
          type={isRunning ? "button" : "submit"}
          onClick={isRunning ? onStop : (e) => onSubmit(e as unknown as React.FormEvent)}
          disabled={!isRunning && !value.trim()}
          className={cn(
            "rounded-md flex items-center justify-center transition-colors shrink-0",
            isCompact ? "w-6 h-6" : "w-7 h-7",
            isRunning
              ? "bg-destructive/80 text-white hover:bg-destructive"
              : value.trim()
                ? "bg-primary/90 text-primary-foreground hover:bg-primary"
                : "bg-muted text-muted-foreground"
          )}
        >
          {isRunning ? (
            <svg
              width={isCompact ? 10 : 12}
              height={isCompact ? 10 : 12}
              viewBox="0 0 12 12"
              fill="currentColor"
            >
              <rect x="1" y="1" width="10" height="10" rx="1" />
            </svg>
          ) : (
            <svg
              width={isCompact ? 12 : 14}
              height={isCompact ? 12 : 14}
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 12V4M4 8l4-4 4 4" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
