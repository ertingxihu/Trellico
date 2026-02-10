import React from "react";
import { MessageList } from "@/components/MessageList";
import { PromptInput } from "@/components/PromptInput";
import { ProviderSelector } from "@/components/ProviderSelector";
import type { AIMessage, Provider } from "@/types";

interface ChatViewProps {
  messages: AIMessage[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  showScrollbar: boolean;
  onScroll: () => void;
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onStop: () => void;
  isRunning: boolean;
  placeholder?: string;
  provider: Provider;
  onProviderChange: (provider: Provider) => void;
}

export function ChatView({
  messages,
  scrollRef,
  showScrollbar,
  onScroll,
  inputValue,
  onInputChange,
  onSubmit,
  onStop,
  isRunning,
  placeholder = "Ask anything...",
  provider,
  onProviderChange,
}: ChatViewProps) {
  return (
    <>
      <div className="h-12 shrink-0" data-tauri-drag-region />
      <MessageList
        messages={messages}
        scrollRef={scrollRef}
        showScrollbar={showScrollbar}
        onScroll={onScroll}
        isRunning={isRunning}
      />
      <div className="select-none relative bg-[#FFFFFF] dark:bg-card">
        {isRunning && (
          <div className="absolute top-0 left-0 right-0 h-0.5 overflow-hidden z-10">
            <div
              className="h-full w-full"
              style={{
                background:
                  "linear-gradient(90deg, transparent, #c96442, #e07a56, #c96442, transparent)",
                backgroundSize: "33% 100%",
                backgroundRepeat: "no-repeat",
                animation: "flowAnimation 1.5s ease-in-out infinite alternate",
              }}
            />
            <style>{`
              @keyframes flowAnimation {
                0% { background-position: -33% 0; }
                100% { background-position: 133% 0; }
              }
            `}</style>
          </div>
        )}
        <form onSubmit={onSubmit} className="max-w-4xl w-full mx-auto px-6 py-6">
          <PromptInput
            value={inputValue}
            onChange={onInputChange}
            onSubmit={onSubmit}
            onStop={onStop}
            isRunning={isRunning}
            placeholder={placeholder}
            rows={4}
            autoFocus
            providerSlot={
              <ProviderSelector value={provider} onChange={onProviderChange} compact />
            }
          />
        </form>
      </div>
    </>
  );
}
