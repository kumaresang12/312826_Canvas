import { describe, expect, it } from "vitest";
import {
  convertIhModelsToAllOptions,
  pickFallbackModel,
} from "./ih-model-options";

describe("convertIhModelsToAllOptions", () => {
  it("lists all models except auto, without friendly-name filtering", () => {
    const result = convertIhModelsToAllOptions([
      "auto",
      "bedrock-claude-sonnet-4-5",
      "unknown-model-xyz",
      { id: "claude-sonnet-4-5", label: "claude-sonnet-4-5" },
      { value: "gpt-4o" },
    ]);

    expect(result.map((m) => m.value)).toEqual([
      "bedrock-claude-sonnet-4-5",
      "unknown-model-xyz",
      "claude-sonnet-4-5",
      "gpt-4o",
    ]);
    expect(result[0].label).toBe("bedrock-claude-sonnet-4-5");
    expect(result[2].label).toBe("claude-sonnet-4-5");
  });
});

describe("pickFallbackModel", () => {
  it("prefers current, then HTTP default, then first", () => {
    const options = convertIhModelsToAllOptions([
      "bedrock-claude-sonnet-4-5",
      "bedrock-claude-haiku-4-5",
    ]);
    expect(pickFallbackModel(options, "bedrock-claude-sonnet-4-5")?.value).toBe(
      "bedrock-claude-sonnet-4-5",
    );
    expect(pickFallbackModel(options)?.value).toBe("bedrock-claude-haiku-4-5");
  });
});
