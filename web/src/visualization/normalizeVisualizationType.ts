export function normalizeVisualizationType(value: unknown): string {
  return typeof value === "string"
    ? value.trim().toLowerCase().replace(/_/g, "-")
    : "";
}
