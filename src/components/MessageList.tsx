import type { RefObject } from "react";
import type { AIMessage } from "@/types";
import { MessageItem } from "./MessageItem";

interface MessageListProps {
  messages: AIMessage[];
  scrollRef: RefObject<HTMLDivElement | null>;
  showScrollbar: boolean;
  onScroll: () => void;
  className?: string;
  isRunning?: boolean;
}

function ThinkingIndicator() {
  return (
    <div className="text-sm text-muted-foreground/70 border-l-2 border-primary/30 pl-4">
      <span className="thinking-shimmer">正在思考……</span>
      <style>{`
        .thinking-shimmer {
          background: linear-gradient(
            90deg,
            oklch(0.45 0.015 260) 0%,
            oklch(0.575 0.155 42) 40%,
            oklch(0.72 0.155 42) 50%,
            oklch(0.575 0.155 42) 60%,
            oklch(0.45 0.015 260) 100%
          );
          background-size: 200% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: shimmer 2s ease-in-out infinite;
        }
        .dark .thinking-shimmer {
          background: linear-gradient(
            90deg,
            oklch(0.55 0.01 260) 0%,
            oklch(0.72 0.155 42) 40%,
            oklch(0.82 0.12 42) 50%,
            oklch(0.72 0.155 42) 60%,
            oklch(0.55 0.01 260) 100%
          );
          background-size: 200% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: shimmer 2s ease-in-out infinite;
        }
        @keyframes shimmer {
          0% { background-position: 100% 0; }
          100% { background-position: -100% 0; }
        }
      `}</style>
    </div>
  );
}

export function MessageList({
  messages,
  scrollRef,
  showScrollbar,
  onScroll,
  className = "max-w-3xl mx-auto px-6",
  isRunning = false,
}: MessageListProps) {
  return (
    <div
      className={`flex-1 overflow-auto select-none scroll-container ${showScrollbar ? "is-scrolling" : ""}`}
      ref={scrollRef}
      onScroll={onScroll}
    >
      <div className={`pt-0 pb-4 space-y-3 overflow-hidden ${className}`}>
        {messages.map((msg, i) => (
          <MessageItem key={i} message={msg} index={i} />
        ))}
        {isRunning && <ThinkingIndicator />}
      </div>
    </div>
  );
}
