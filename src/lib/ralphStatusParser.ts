import type { AIMessage, RalphStatusBlock } from "@/types";

/**
 * Parse a RALPH_STATUS block from text.
 * Handles missing, malformed, or multiple blocks (takes the last one).
 */
export function parseRalphStatus(text: string): RalphStatusBlock | null {
  const regex = /<ralph_status>\s*([\s\S]*?)\s*<\/ralph_status>/g;
  let lastMatch: string | null = null;
  let match;

  while ((match = regex.exec(text)) !== null) {
    lastMatch = match[1];
  }

  if (!lastMatch) return null;

  try {
    const parsed = JSON.parse(lastMatch);
    // Validate required fields
    if (
      typeof parsed.status !== "string" ||
      typeof parsed.tasksCompleted !== "number" ||
      typeof parsed.tasksTotal !== "number" ||
      typeof parsed.exitSignal !== "boolean"
    ) {
      return null;
    }
    return {
      status: parsed.status,
      tasksCompleted: parsed.tasksCompleted,
      tasksTotal: parsed.tasksTotal,
      filesModified: Array.isArray(parsed.filesModified) ? parsed.filesModified : [],
      testsStatus: parsed.testsStatus || "NOT_RUN",
      exitSignal: parsed.exitSignal,
      recommendation: parsed.recommendation || "CONTINUE",
      errorSummary: parsed.errorSummary,
    };
  } catch {
    return null;
  }
}

/**
 * Extract RALPH_STATUS from the last 3 assistant messages.
 */
export function extractRalphStatusFromMessages(
  messages: AIMessage[]
): RalphStatusBlock | null {
  const assistantMessages = messages
    .filter((m) => m.type === "assistant")
    .slice(-3);

  for (let i = assistantMessages.length - 1; i >= 0; i--) {
    const msg = assistantMessages[i];
    const contentArray = Array.isArray(msg.message?.content)
      ? msg.message.content
      : [];
    const text = contentArray
      .filter((c) => c.type === "text")
      .map((c) => c.text || "")
      .join("\n");

    const status = parseRalphStatus(text);
    if (status) return status;
  }

  return null;
}

/**
 * Dual-condition exit gate: checks both RALPH_STATUS and legacy <promise>COMPLETE</promise>.
 */
export function shouldExitLoop(
  messages: AIMessage[]
): { shouldExit: boolean; reason: string } {
  // Priority 1: Check RALPH_STATUS
  const status = extractRalphStatusFromMessages(messages);
  if (status) {
    if (status.exitSignal && status.status === "COMPLETED") {
      return { shouldExit: true, reason: "RALPH_STATUS: exitSignal=true, status=COMPLETED" };
    }
    // If we have a status block but it doesn't signal exit, don't exit
    return { shouldExit: false, reason: "" };
  }

  // Priority 2: Fallback to legacy <promise>COMPLETE</promise>
  const lastAssistant = messages
    .filter((m) => m.type === "assistant")
    .slice(-1)[0];

  if (lastAssistant) {
    const contentArray = Array.isArray(lastAssistant.message?.content)
      ? lastAssistant.message.content
      : [];
    const text = contentArray
      .filter((c) => c.type === "text")
      .map((c) => c.text || "")
      .join("\n");

    if (text.includes("<promise>COMPLETE</promise>")) {
      return { shouldExit: true, reason: "Legacy: <promise>COMPLETE</promise> found" };
    }
  }

  return { shouldExit: false, reason: "" };
}
