export interface McpFieldKeySource {
  label?: string;
  name?: string;
}

function normalizeKeyPart(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export function getMcpFieldKey(field: McpFieldKeySource): string {
  const label = normalizeKeyPart(field.label);
  if (label) return label;
  const name = normalizeKeyPart(field.name);
  if (name) return name;
  return "";
}
