import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import type { AIMessage } from "@/types";
import { stripPromptPrefix } from "@/lib/formatting";

interface MessageItemProps {
  message: AIMessage;
  index: number;
}

// SVG icon components for tool types
const ToolIcons = {
  file: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 1H4a1 1 0 00-1 1v12a1 1 0 001 1h8a1 1 0 001-1V5L9 1z" />
      <path d="M9 1v4h4" />
    </svg>
  ),
  pencil: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11.5 1.5a2.12 2.12 0 013 3L5 14l-4 1 1-4 9.5-9.5z" />
    </svg>
  ),
  terminal: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3l5 5-5 5" />
      <path d="M9 13h5" />
    </svg>
  ),
  search: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M14 14l-3.5-3.5" />
    </svg>
  ),
  globe: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="8" r="6" />
      <path d="M2 8h12" />
      <path d="M8 2a10 10 0 014 6 10 10 0 01-4 6 10 10 0 01-4-6 10 10 0 014-6z" />
    </svg>
  ),
  agent: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="5" r="3" />
      <path d="M2 14a6 6 0 0112 0" />
    </svg>
  ),
  tool: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 2l4 4-6 6-4-4 6-6z" />
      <path d="M2 14l3-3" />
    </svg>
  ),
  checkmark: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-green-600 dark:text-green-400">
      <path d="M3 8.5l3.5 3.5 6.5-8" />
    </svg>
  ),
  cross: (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-destructive">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  ),
  spinner: (
    <span className="inline-block w-2.5 h-2.5 border border-muted-foreground/40 border-t-primary rounded-full animate-spin" />
  ),
} as const;

/** Extract the most meaningful parameter from a tool's input for display. */
function getToolSummary(name: string, input?: Record<string, unknown>): { icon: React.ReactNode; label: string; detail: string } {
  if (!input) return { icon: ToolIcons.tool, label: name, detail: "" };

  switch (name) {
    // File operations
    case "Read":
      return { icon: ToolIcons.file, label: "Read", detail: shortPath(input.file_path as string) };
    case "Write":
      return { icon: ToolIcons.pencil, label: "Write", detail: shortPath(input.file_path as string) };
    case "Edit":
      return { icon: ToolIcons.pencil, label: "Edit", detail: shortPath(input.file_path as string) };
    case "NotebookEdit":
      return { icon: ToolIcons.pencil, label: "NotebookEdit", detail: shortPath(input.notebook_path as string) };

    // Shell / terminal
    case "Bash":
      return { icon: ToolIcons.terminal, label: "Bash", detail: (input.command as string) || "" };

    // Search
    case "Glob":
      return { icon: ToolIcons.search, label: "Glob", detail: (input.pattern as string) || "" };
    case "Grep":
      return { icon: ToolIcons.search, label: "Grep", detail: (input.pattern as string) || "" };

    // Web
    case "WebSearch":
      return { icon: ToolIcons.globe, label: "WebSearch", detail: (input.query as string) || "" };
    case "WebFetch":
      return { icon: ToolIcons.globe, label: "WebFetch", detail: (input.url as string) || "" };

    // Agents / tasks
    case "Task":
      return { icon: ToolIcons.agent, label: "Task", detail: (input.description as string) || (input.prompt as string)?.slice(0, 80) || "" };
    case "TodoRead":
      return { icon: ToolIcons.file, label: "TodoRead", detail: "" };
    case "TodoWrite":
      return { icon: ToolIcons.pencil, label: "TodoWrite", detail: "" };

    default:
      // Try common parameter names
      for (const key of ["file_path", "path", "command", "query", "pattern", "url", "prompt", "description"]) {
        if (typeof input[key] === "string" && (input[key] as string).length > 0) {
          return { icon: ToolIcons.tool, label: name, detail: (input[key] as string) };
        }
      }
      return { icon: ToolIcons.tool, label: name, detail: "" };
  }
}

/** Shorten a file path to just filename or last 2 segments. */
function shortPath(p: string | undefined): string {
  if (!p) return "";
  const parts = p.split("/").filter(Boolean);
  if (parts.length <= 2) return p;
  return ".../" + parts.slice(-2).join("/");
}

function ToolUseItem({ tool, index }: { tool: { name?: string; input?: Record<string, unknown> }; index: number }) {
  const name = tool.name || "unknown";
  const input = tool.input;

  // Codex command_execution — only render the completed version.
  // Skip in_progress items entirely (the completed event replaces them in the data layer,
  // but old DB records or cached messages may still contain in_progress duplicates).
  if (name === "command_execution" && input) {
    const command = input.command as string | undefined;
    const status = input.status as string | undefined;
    const exitCode = input.exit_code as number | undefined;

    // Never render in-progress items — completed version is the source of truth
    if (status === "in_progress") return null;

    const isSuccess = exitCode === 0 || exitCode === undefined;

    return (
      <div key={index} className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="shrink-0 w-3.5 flex items-center justify-center">
          {isSuccess ? ToolIcons.checkmark : ToolIcons.cross}
        </span>
        <code className="text-[11px] text-foreground/80 truncate">{command || "..."}</code>
        {exitCode !== undefined && exitCode !== 0 && (
          <span className="text-[10px] text-destructive/80">exit {exitCode}</span>
        )}
      </div>
    );
  }

  const { icon, label, detail } = getToolSummary(name, input);

  // If there's a concise detail, show inline
  if (detail && detail.length <= 120) {
    return (
      <div key={index} className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
        <span className="shrink-0 w-3.5 flex items-center justify-center opacity-60">{icon}</span>
        <span className="font-medium text-primary/80 shrink-0">{label}</span>
        <code className="text-[11px] text-foreground/60 truncate min-w-0">{detail}</code>
      </div>
    );
  }

  // Large detail — collapsible
  if (detail) {
    return (
      <details key={index} className="group text-xs text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground flex items-center gap-1.5 list-none [&::-webkit-details-marker]:hidden min-w-0">
          <span className="shrink-0 w-3.5 flex items-center justify-center opacity-60">{icon}</span>
          <span className="font-medium text-primary/80 shrink-0">{label}</span>
          <code className="text-[11px] text-foreground/60 truncate min-w-0">{detail}</code>
        </summary>
        <pre className="mt-1.5 ml-5 text-[10px] text-muted-foreground/70 bg-muted/30 p-2.5 rounded overflow-auto max-h-48 whitespace-pre-wrap break-all">
          {JSON.stringify(input, null, 2)}
        </pre>
      </details>
    );
  }

  // No meaningful detail — show tool name + compact JSON fallback
  const inputJson = input ? JSON.stringify(input) : "";
  if (inputJson.length > 120) {
    return (
      <details key={index} className="group text-xs text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground flex items-center gap-1.5 list-none [&::-webkit-details-marker]:hidden min-w-0">
          <span className="shrink-0 w-3.5 flex items-center justify-center opacity-60">{icon}</span>
          <span className="font-medium text-primary/80">{label}</span>
        </summary>
        <pre className="mt-1.5 ml-5 text-[10px] text-muted-foreground/70 bg-muted/30 p-2.5 rounded overflow-auto max-h-48 whitespace-pre-wrap break-all">
          {JSON.stringify(input, null, 2)}
        </pre>
      </details>
    );
  }

  return (
    <div key={index} className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="shrink-0 w-3.5 flex items-center justify-center opacity-60">{icon}</span>
      <span className="font-medium text-primary/80">{label}</span>
      {inputJson && <code className="text-[10px] text-foreground/50">{inputJson}</code>}
    </div>
  );
}

export function MessageItem({ message: msg, index }: MessageItemProps) {
  if (msg.type === "system" && msg.subtype === "init") {
    return null;
  }

  switch (msg.type) {
    case "assistant": {
      // Handle content as array (normal case) - safely check it's an array first
      const contentArray = Array.isArray(msg.message?.content) ? msg.message.content : [];
      const textContent = contentArray
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");
      const toolUses = contentArray.filter((c) => c.type === "tool_use");

      if (!textContent && (!toolUses || toolUses.length === 0)) {
        return null;
      }

      return (
        <div key={index} className="space-y-1">
          {textContent && (
            <Streamdown
              className="prose prose-neutral dark:prose-invert prose-sm max-w-none select-text [&>*:last-child]:mb-0 border-l-2 border-primary/30 pl-4"
              plugins={{ code }}
            >
              {textContent}
            </Streamdown>
          )}
          {toolUses?.map((tool, i) => (
            <ToolUseItem key={i} tool={tool} index={i} />
          ))}
        </div>
      );
    }
    case "user": {
      // Skip subagent prompts (they have a parent_tool_use_id)
      if (msg.parent_tool_use_id) {
        return null;
      }
      // Handle both formats: content as string (from JSONL) or content as array (from stream)
      let textContent: string | undefined;
      let toolResults: Array<{
        type: string;
        content?: string | Array<{ type: string; text?: string }>;
        tool_use_id?: string;
      }> = [];

      if (typeof msg.message?.content === "string") {
        textContent = msg.message.content;
      } else if (Array.isArray(msg.message?.content)) {
        // Separate text content from tool_result content
        const textItems = msg.message.content.filter((c) => c.type === "text");
        toolResults = msg.message.content.filter((c) => c.type === "tool_result");
        textContent = textItems.map((c) => c.text).join("\n");
      } else {
        textContent = msg.content;
      }

      // Strip prompt prefixes (e.g., PRD prompt) from displayed content
      const displayContent = textContent ? stripPromptPrefix(textContent) : "";

      // If we only have tool results (no text), render them as collapsible items
      if (!displayContent.trim() && toolResults.length > 0) {
        return (
          <div key={index} className="space-y-1">
            {toolResults.map((result, i) => {
              // content can be string or array of {type, text} objects
              let resultContent = "";
              if (typeof result.content === "string") {
                resultContent = result.content;
              } else if (Array.isArray(result.content)) {
                resultContent = result.content
                  .filter((c: { type: string }) => c.type === "text")
                  .map((c: { text?: string }) => c.text || "")
                  .join("\n");
              }
              const isLarge = resultContent.length > 200;

              if (isLarge) {
                return (
                  <details key={i} className="group text-xs text-muted-foreground">
                    <summary className="cursor-pointer hover:text-foreground flex items-center gap-1.5 list-none [&::-webkit-details-marker]:hidden">
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="shrink-0 transition-transform group-open:rotate-90"
                      >
                        <path d="M6 4l4 4-4 4" />
                      </svg>
                      <span className="font-mono text-muted-foreground/70">tool_result</span>
                      <code className="text-[10px] text-muted-foreground/70 truncate max-w-[300px]">
                        {resultContent}
                      </code>
                    </summary>
                    <pre className="mt-2 ml-4 text-[10px] text-muted-foreground/70 bg-background p-3 rounded-md overflow-auto max-h-48 whitespace-pre-wrap break-all">
                      {resultContent}
                    </pre>
                  </details>
                );
              }

              return (
                <div key={i} className="flex items-baseline gap-2 text-xs text-muted-foreground">
                  <span className="font-mono text-muted-foreground/70">tool_result</span>
                  <code className="text-[10px] text-muted-foreground/70">{resultContent}</code>
                </div>
              );
            })}
          </div>
        );
      }

      if (!displayContent.trim()) {
        return null;
      }

      // Detect skill injections (start with "Base directory for this skill:")
      if (displayContent.startsWith("Base directory for this skill:")) {
        // Extract skill name from path
        const match = displayContent.match(/skills\/([^/\n]+)/);
        const skillName = match ? match[1] : "skill";
        return (
          <details key={index} className="group text-xs text-muted-foreground">
            <summary className="cursor-pointer hover:text-foreground flex items-center gap-1.5 list-none [&::-webkit-details-marker]:hidden">
              <svg
                width="10"
                height="10"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0 transition-transform group-open:rotate-90"
              >
                <path d="M6 4l4 4-4 4" />
              </svg>
              <span className="font-mono text-primary font-medium">skill_content</span>
              <code className="text-[10px] text-muted-foreground/70">{skillName}</code>
            </summary>
            <pre className="mt-2 ml-4 text-[10px] text-muted-foreground/70 bg-background p-3 rounded-md overflow-auto max-h-48 whitespace-pre-wrap break-all">
              {displayContent}
            </pre>
          </details>
        );
      }

      return (
        <div key={index} className="flex justify-end">
          <div className="text-sm bg-[#FAF7F5] dark:bg-muted/40 text-[#594545] dark:text-foreground rounded-md px-3 py-2 select-text whitespace-pre-wrap max-w-[85%] w-fit">
            {displayContent}
          </div>
        </div>
      );
    }
    case "tool_result": {
      const output = msg.content || msg.result || "";
      if (!output.trim()) return null;
      return (
        <details key={index} className="group">
          <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground flex items-center gap-1.5 list-none [&::-webkit-details-marker]:hidden">
            <svg
              width="10"
              height="10"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 transition-transform group-open:rotate-90"
            >
              <path d="M6 4l4 4-4 4" />
            </svg>
            Output
          </summary>
          <pre className="mt-1.5 ml-5 text-[11px] text-muted-foreground bg-muted/30 p-2.5 rounded overflow-auto max-h-48">
            {output}
          </pre>
        </details>
      );
    }
    case "result":
      return null;
    case "system":
      // Only show errors, not exit messages
      if (!msg.content?.startsWith("Error:")) return null;
      return (
        <p key={index} className="text-xs text-destructive">
          {msg.content}
        </p>
      );
    default:
      return null;
  }
}
