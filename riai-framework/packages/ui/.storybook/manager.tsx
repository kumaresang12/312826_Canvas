import React from "react";
import { addons, types } from "@storybook/manager-api";
import { useGlobals } from "@storybook/manager-api";

function BrandColorTool() {
  const [globals, updateGlobals] = useGlobals();
  const color = (globals.brandColor as string) || "";

  return (
    <div
      title="Override brand colour — applies across all stories"
      style={{ display: "flex", alignItems: "center", gap: 6, padding: "0 10px" }}
    >
      <span style={{ fontSize: 11, opacity: 0.6, userSelect: "none" }}>Brand</span>
      <input
        type="color"
        value={color || "#0d9488"}
        onChange={(e) => updateGlobals({ brandColor: e.target.value })}
        style={{
          width: 24,
          height: 24,
          padding: 1,
          border: "1px solid rgba(0,0,0,0.15)",
          borderRadius: 4,
          cursor: "pointer",
          background: "none",
        }}
      />
      {color && (
        <button
          onClick={() => updateGlobals({ brandColor: "" })}
          title="Reset to theme default"
          style={{
            fontSize: 10,
            opacity: 0.5,
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "0 2px",
            lineHeight: 1,
          }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

addons.register("riai/brand-color", () => {
  addons.add("riai/brand-color/tool", {
    type: types.TOOL,
    title: "Brand colour",
    render: BrandColorTool,
  });
});
