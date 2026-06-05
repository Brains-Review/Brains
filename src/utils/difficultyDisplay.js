export const formatDifficultyLabel = (value) => {
  const text = String(value || "").trim();
  const lower = text.toLowerCase();

  if (lower === "beginner" || lower === "easy") {
    return "Core";
  }

  return text;
};
