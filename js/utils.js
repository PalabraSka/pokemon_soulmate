export function format_label(value) {
  return value
    .split("-")
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function normalize_text(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
