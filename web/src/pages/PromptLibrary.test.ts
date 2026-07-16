import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

type MyTemplateMenuSource = {
  visibility: "Public" | "Private";
  status:
    | "Published"
    | "Pending Approval"
    | "Pending Removal"
    | "Rejected"
    | "Disabled";
  approverComments?: string;
};

const loadInlinedMenuBuilder = (): ((
  prompt: MyTemplateMenuSource,
  handlers: {
    onView: () => void;
    onComments: () => void;
    onDisable: () => void;
    onReEnable: () => void;
    onDiscard: () => void;
  },
) => { label: string; onClick: () => void; disabled?: boolean }[]) => {
  const filePath = path.resolve(__dirname, "PromptLibrary.tsx");
  const source = fs.readFileSync(filePath, "utf8");
  const marker = "export const buildMyTemplateMenuActions";
  const start = source.indexOf(marker);

  if (start === -1) {
    throw new Error("buildMyTemplateMenuActions not found in PromptLibrary.tsx");
  }

  const bodyStart = source.indexOf("{", start);
  if (bodyStart === -1) {
    throw new Error("Unable to parse buildMyTemplateMenuActions body");
  }

  let depth = 0;
  let end = -1;
  for (let i = bodyStart; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  if (end === -1) {
    throw new Error("Unable to find end of buildMyTemplateMenuActions");
  }

  const tsSnippet =
    source
      .slice(start, end + 1)
      .replace("export const", "const") +
    "\nmodule.exports = { buildMyTemplateMenuActions };";

  const compiled = ts.transpileModule(tsSnippet, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;

  const sandbox: { module: { exports: unknown }; exports: unknown } = {
    module: { exports: {} },
    exports: {},
  };

  vm.runInNewContext(compiled, sandbox);
  const exported = sandbox.module.exports as {
    buildMyTemplateMenuActions: (
      prompt: MyTemplateMenuSource,
      handlers: {
        onView: () => void;
        onComments: () => void;
        onDisable: () => void;
        onReEnable: () => void;
        onDiscard: () => void;
      },
    ) => { label: string; onClick: () => void; disabled?: boolean }[];
  };

  return exported.buildMyTemplateMenuActions;
};

const buildMyTemplateMenuActions = loadInlinedMenuBuilder();

const makeTemplate = (
  overrides: Partial<MyTemplateMenuSource> = {},
): MyTemplateMenuSource => ({
  visibility: "Private",
  status: "Disabled",
  ...overrides,
});

describe("buildMyTemplateMenuActions", () => {
  it("shows view and enable actions for a disabled private template", () => {
    const onView = vi.fn();
    const onComments = vi.fn();
    const onDisable = vi.fn();
    const onReEnable = vi.fn();
    const onDiscard = vi.fn();

    const actions = buildMyTemplateMenuActions(makeTemplate(), {
      onView,
      onComments,
      onDisable,
      onReEnable,
      onDiscard,
    });

    expect(actions.map((action) => action.label)).toEqual([
      "View",
      "Enable Template",
    ]);

    actions[1].onClick();
    expect(onReEnable).toHaveBeenCalledTimes(1);
    expect(onComments).not.toHaveBeenCalled();
    expect(onDisable).not.toHaveBeenCalled();
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("keeps disabled public templates on the view/comments path", () => {
    const actions = buildMyTemplateMenuActions(
      makeTemplate({ visibility: "Public" }),
      {
        onView: vi.fn(),
        onComments: vi.fn(),
        onDisable: vi.fn(),
        onReEnable: vi.fn(),
        onDiscard: vi.fn(),
      },
    );

    expect(actions.map((action) => action.label)).toEqual([
      "View",
      "Comments",
    ]);
  });

  it("omits comments for published templates", () => {
    const actions = buildMyTemplateMenuActions(
      makeTemplate({ status: "Published", visibility: "Public" }),
      {
        onView: vi.fn(),
        onComments: vi.fn(),
        onDisable: vi.fn(),
        onReEnable: vi.fn(),
        onDiscard: vi.fn(),
      },
    );

    expect(actions.map((action) => action.label)).toEqual([
      "View",
      "Disable",
    ]);
  });
});