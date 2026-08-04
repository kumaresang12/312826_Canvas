import { describe, expect, it } from "vitest";

import { normalizeHomeFeatures } from "./homePageFeatures";

const firstFeature = {
  text: "Design an ",
  highlight: "enterprise programme",
  suffix: " today",
};

describe("normalizeHomeFeatures", () => {
  it("preserves feature arrays", () => {
    expect(normalizeHomeFeatures([firstFeature])).toEqual([firstFeature]);
  });

  it("converts numeric-keyed translation objects into arrays", () => {
    const secondFeature = {
      text: "Surface ",
      highlight: "growth opportunities",
      suffix: "",
    };

    expect(
      normalizeHomeFeatures({ 0: firstFeature, 1: secondFeature }),
    ).toEqual([firstFeature, secondFeature]);
  });

  it("drops invalid translation values", () => {
    expect(normalizeHomeFeatures("missing translation")).toEqual([]);
    expect(normalizeHomeFeatures({ 0: { text: "Incomplete" } })).toEqual([]);
  });
});
