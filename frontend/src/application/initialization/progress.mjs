export function initializationProgress(states = {}, expected = 9) {
  const values = Object.values(states);
  const ready = values.filter(s => s === "ready").length;
  const failed = values.filter(s => s === "error" || s === "blocked").length;
  const total = Math.max(expected, values.length);
  return {ready, failed, total, pending: total - ready - failed};
}
