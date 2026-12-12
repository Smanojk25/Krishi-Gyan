import { GeminiResponse, SupportedLanguage, Prediction, AppMode } from "../types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}

function isPrediction(value: unknown): value is Prediction {
  if (!isRecord(value)) return false;

  const topPredictions = value.topPredictions;
  return typeof value.plant === "string"
    && typeof value.condition === "string"
    && typeof value.confidence === "number"
    && typeof value.isHealthy === "boolean"
    && (topPredictions === undefined || (
      Array.isArray(topPredictions)
      && topPredictions.every(item => isRecord(item)
        && typeof item.className === "string"
        && typeof item.confidence === "number")
    ))
    && (value.symptoms === undefined || isStringArray(value.symptoms))
    && (value.treatments === undefined || isStringArray(value.treatments))
    && (value.reasoning === undefined || typeof value.reasoning === "string")
    && (value.heatmapDescription === undefined || typeof value.heatmapDescription === "string");
}

export const sendMessageToGemini = async (
  text: string,
  base64Image: string | null | undefined,
  language: SupportedLanguage,
  mode: AppMode,
  lastPrediction?: Prediction
): Promise<GeminiResponse> => {
  const response = await fetch("/api/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, base64Image, language, mode, lastPrediction })
  });
  const responseBody: unknown = await response.json();

  if (!isRecord(responseBody)) {
    throw new Error("The AI service returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      typeof responseBody.error === "string"
        ? responseBody.error
        : `The AI service request failed (${response.status}).`
    );
  }

  if (typeof responseBody.text !== "string") {
    throw new Error("The AI service returned an invalid response.");
  }

  return {
    text: responseBody.text,
    ...(isPrediction(responseBody.prediction) ? { prediction: responseBody.prediction } : {})
  };
};
