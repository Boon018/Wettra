import { PROBABILITY_MODELS } from "../api/forecastSpec.js";

export function validChance(p) {
  return Number.isFinite(p) && p >= 0 && p <= 100;
}

// One vote per ensemble family and valid time. Best Match can repeat
// one of these forecasts, so it only fills hours with no explicit input.
export function combineChance(values, fallback) {
  const inputs = PROBABILITY_MODELS.map((id) => values[id]).filter(validChance);
  return {
    precipitation_probability: inputs.length
      ? inputs.reduce((sum, p) => sum + p, 0) / inputs.length
      : validChance(fallback)
        ? fallback
        : null,
    probabilitySources: inputs.length,
  };
}
