import { describe, test, expect } from "vitest";
import { mapSdkMessage } from "../message-mapper.mjs";

import initFixture from "../../tests/fixtures/sdk-messages/init.json";
import assistantTextFixture from "../../tests/fixtures/sdk-messages/assistant-text.json";
import assistantToolUseFixture from "../../tests/fixtures/sdk-messages/assistant-tool-use.json";
import resultSuccessFixture from "../../tests/fixtures/sdk-messages/result-success.json";
import resultErrorFixture from "../../tests/fixtures/sdk-messages/result-error.json";

describe("mapSdkMessage", () => {
  test("maps system init → AIMessage system/init with session_id", () => {
    const result = mapSdkMessage(initFixture);
    expect(result).not.toBeNull();
    expect(result!.type).toBe("system");
    expect(result!.subtype).toBe("init");
    expect(result!.session_id).toBe("abc-123-def-456");
  });

  test("maps assistant text → AIMessage with message.content array", () => {
    const result = mapSdkMessage(assistantTextFixture);
    expect(result).not.toBeNull();
    expect(result!.type).toBe("assistant");
    expect(result!.message).toBeDefined();
    expect(Array.isArray(result!.message!.content)).toBe(true);
    const content = result!.message!.content as Array<{ type: string; text?: string }>;
    expect(content[0].type).toBe("text");
    expect(content[0].text).toBe("The answer is 4.");
  });

  test("maps assistant tool_use → AIMessage with tool_use in content", () => {
    const result = mapSdkMessage(assistantToolUseFixture);
    expect(result).not.toBeNull();
    expect(result!.type).toBe("assistant");
    const content = result!.message!.content as Array<{ type: string; name?: string }>;
    expect(content.length).toBe(2);
    expect(content[1].type).toBe("tool_use");
    expect(content[1].name).toBe("Read");
  });

  test("maps result success → AIMessage with cost/duration/session_id", () => {
    const result = mapSdkMessage(resultSuccessFixture);
    expect(result).not.toBeNull();
    expect(result!.type).toBe("result");
    expect(result!.subtype).toBe("success");
    expect(result!.total_cost_usd).toBe(0.05);
    expect(result!.duration_ms).toBe(5200);
    expect(result!.session_id).toBe("abc-123-def-456");
    expect(result!.result).toBe("Task completed successfully.");
  });

  test("maps result error → AIMessage with is_error and error info", () => {
    const result = mapSdkMessage(resultErrorFixture);
    expect(result).not.toBeNull();
    expect(result!.type).toBe("result");
    expect(result!.subtype).toBe("error_during_execution");
    expect(result!.is_error).toBe(true);
  });

  test("passes through parent_tool_use_id for subagent messages", () => {
    const sdkMsg = {
      ...assistantTextFixture,
      parent_tool_use_id: "tu_123",
    };
    const result = mapSdkMessage(sdkMsg);
    expect(result!.parent_tool_use_id).toBe("tu_123");
  });

  test("returns null for user messages (frontend filters these)", () => {
    const sdkMsg = {
      type: "user",
      message: { role: "user", content: "hello" },
      parent_tool_use_id: null,
      session_id: "abc",
    };
    const result = mapSdkMessage(sdkMsg);
    expect(result).toBeNull();
  });

  test("returns null for user replay messages", () => {
    const sdkMsg = {
      type: "user",
      message: { role: "user", content: "hello" },
      parent_tool_use_id: null,
      session_id: "abc",
      isReplay: true,
    };
    const result = mapSdkMessage(sdkMsg);
    expect(result).toBeNull();
  });

  test("returns null for stream_event (partial messages)", () => {
    const sdkMsg = {
      type: "stream_event",
      event: {},
      parent_tool_use_id: null,
      uuid: "00000000-0000-0000-0000-000000000099",
      session_id: "abc",
    };
    const result = mapSdkMessage(sdkMsg);
    expect(result).toBeNull();
  });

  test("returns null for compact_boundary system messages", () => {
    const sdkMsg = {
      type: "system",
      subtype: "compact_boundary",
      compact_metadata: { trigger: "auto", pre_tokens: 1000 },
      uuid: "00000000-0000-0000-0000-000000000099",
      session_id: "abc",
    };
    const result = mapSdkMessage(sdkMsg);
    expect(result).toBeNull();
  });

  test("returns null for status system messages", () => {
    const sdkMsg = {
      type: "system",
      subtype: "status",
      status: "compacting",
      uuid: "00000000-0000-0000-0000-000000000099",
      session_id: "abc",
    };
    const result = mapSdkMessage(sdkMsg);
    expect(result).toBeNull();
  });

  test("returns null for tool_progress messages", () => {
    const sdkMsg = {
      type: "tool_progress",
      tool_use_id: "tu_01",
      tool_name: "Bash",
      parent_tool_use_id: null,
      elapsed_time_seconds: 5,
      uuid: "00000000-0000-0000-0000-000000000099",
      session_id: "abc",
    };
    const result = mapSdkMessage(sdkMsg);
    expect(result).toBeNull();
  });
});
