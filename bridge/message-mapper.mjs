/**
 * Maps an SDK message to the AIMessage format expected by the frontend.
 * Returns null for messages that should be skipped.
 *
 * @param {object} sdkMsg - A message from @anthropic-ai/claude-agent-sdk
 * @returns {object|null} An AIMessage-compatible object, or null to skip
 */
export function mapSdkMessage(sdkMsg) {
  switch (sdkMsg.type) {
    case "system": {
      // Only pass through init messages; skip compact_boundary, status, etc.
      if (sdkMsg.subtype === "init") {
        return {
          type: "system",
          subtype: "init",
          session_id: sdkMsg.session_id,
          tools: sdkMsg.tools,
          model: sdkMsg.model,
        };
      }
      return null;
    }

    case "assistant": {
      return {
        type: "assistant",
        message: sdkMsg.message,
        ...(sdkMsg.parent_tool_use_id
          ? { parent_tool_use_id: sdkMsg.parent_tool_use_id }
          : {}),
      };
    }

    case "result": {
      return {
        type: "result",
        subtype: sdkMsg.subtype,
        session_id: sdkMsg.session_id,
        is_error: sdkMsg.is_error ?? false,
        result: sdkMsg.result,
        total_cost_usd: sdkMsg.total_cost_usd,
        duration_ms: sdkMsg.duration_ms,
        num_turns: sdkMsg.num_turns,
        ...(sdkMsg.errors ? { errors: sdkMsg.errors } : {}),
      };
    }

    // Skip user messages — the frontend adds its own user messages
    case "user":
      return null;

    // Skip streaming partial messages (stream_event)
    case "stream_event":
      return null;

    // Skip internal SDK types
    case "tool_progress":
    case "tool_use_summary":
    case "auth_status":
    case "control_request":
    case "control_response":
      return null;

    default:
      return null;
  }
}
