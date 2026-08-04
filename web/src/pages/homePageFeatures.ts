export type HomeFeature = {
  text: string;
  highlight: string;
  suffix: string;
};

function isHomeFeature(value: unknown): value is HomeFeature {
  if (!value || typeof value !== "object") return false;
  const feature = value as Partial<HomeFeature>;
  return (
    typeof feature.text === "string" &&
    typeof feature.highlight === "string" &&
    typeof feature.suffix === "string"
  );
}

export function normalizeHomeFeatures(value: unknown): HomeFeature[] {
  const candidates = Array.isArray(value)
    ? value
    : value && typeof value === "object"
      ? Object.values(value)
      : [];

  return candidates.filter(isHomeFeature);
}
