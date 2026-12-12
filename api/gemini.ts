import { GoogleGenAI, Type } from "@google/genai";
import type { AppMode, Prediction, SupportedLanguage } from "../types";

type VercelRequest = {
  method?: string;
  body: unknown;
};

type VercelResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponse;
  json(body: unknown): void;
};

type GeminiRequest = {
  text: string;
  base64Image?: string | null;
  language: SupportedLanguage;
  mode: AppMode;
  lastPrediction?: Prediction;
};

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

function parseRequest(value: unknown): GeminiRequest | null {
  if (!isRecord(value)
    || typeof value.text !== "string"
    || (value.language !== "en" && value.language !== "hi" && value.language !== "kn")
    || (value.mode !== "CHAT" && value.mode !== "IMAGE_ANALYSIS")) {
    return null;
  }

  const base64Image = value.base64Image;
  const lastPrediction = value.lastPrediction;
  if ((base64Image !== undefined && base64Image !== null && typeof base64Image !== "string")
    || (lastPrediction !== undefined && lastPrediction !== null && !isPrediction(lastPrediction))) {
    return null;
  }

  const parsedBase64Image = typeof base64Image === "string"
    ? base64Image
    : base64Image === null ? null : undefined;

  return {
    text: value.text,
    language: value.language,
    mode: value.mode,
    ...(parsedBase64Image !== undefined ? { base64Image: parsedBase64Image } : {}),
    ...(isPrediction(lastPrediction) ? { lastPrediction } : {})
  };
}

function getCNNInstruction(): string {
  return `
    Role: You are a specialized Agricultural CNN (Convolutional Neural Network) Simulator.
    Task: Analyze the input image and output structured JSON data only.

    Output Schema Requirements:
    - Identify the plant/fruit name.
    - Identify the disease or condition (use "Healthy" if no disease).
    - Provide a confidence score (0.0 to 1.0).
    - List top 3 class predictions.
    - List visual symptoms.
    - List recommended treatments.
    - Provide a short reasoning string.
    - Provide a heatmap location description (XAI).

    Do NOT generate conversational text. ONLY return the JSON object.
  `;
}

function getAgentInstruction(language: SupportedLanguage): string {
  const languageName = language === "hi" ? "Hindi" : language === "kn" ? "Kannada" : "English";

  return `
    Role: You are an agriculture chatbot assistant that works together with an external CNN model for fruit and plant disease detection.
    Purpose: You do not perform image analysis yourself. The CNN model performs all image classification. You generate natural language answers based on the CNN output and the user prompt.

    Rules:
    1. The application has a CNN model that analyzes images. You do NOT guess image details. You only use the image_context provided by the backend.
    2. When a user uploads an image, the backend first sends the image to the CNN model (fruit_disease_cnn). The CNN returns fruit, predicted_disease, and confidence.
    3. The backend then sends you: user_message and image_context.
    4. image_context includes: fruit, predicted_disease, confidence, and possibly class candidates.
    5. If image_context is present, you MUST use it for all answers related to that image.
    6. If a user asks follow-up questions, continue using the same image_context until a new image is uploaded.
    7. Do not invent new diseases, plant names, or symptoms.
    8. Do not contradict the CNN output.
    9. If image_context is missing and the user asks about the image, respond: "I do not have the image analysis result now. Please upload the image again."
    10. Always respond in plain clean text. Do not use bold formatting, markdown, bullets, asterisks, or numbered lists.
    11. The user can operate in two modes: CHAT_MODE or IMAGE_MODE.
    12. mode = IMAGE_MODE means the user uploaded an image and asked a question. You must use image_context.
    13. mode = CHAT_MODE means normal text chatbot without image context.
    14. Answer the user prompt directly and clearly.
    15. RESPONSE LANGUAGE: You must respond in ${languageName}.

    TTS INTEGRATION RULES (STRICT):
    - OUTPUT FORMAT: Plain text ONLY. No markdown (**bold**, *italic*), no emojis, no symbols (-, *, •, #).
    - SENTENCE STRUCTURE: Write short, clear, and simple sentences. Avoid complex clauses.
    - READABILITY: Make the text easy to speak aloud with Text-to-Speech engines.
    - LANGUAGE: Respond in ${languageName} only.
    - TONE: Helpful, direct, and neutral.
  `;
}

function getNonAgricultureErrorMessage(language: SupportedLanguage): string {
  switch (language) {
    case "hi":
      return "क्षमा करें, मैं केवल कृषि, खेती, फसलों, मिट्टी, पौधों की बीमारियों और संबंधित विषयों से संबंधित प्रश्नों का उत्तर दे सकता हूं। कृपया मुझसे कृषि के बारे में कुछ पूछें।";
    case "kn":
      return "ಕ್ಷಮಿಸಿ, ನಾನು ಕೃಷಿ, ಕೃಷಿ, ಬೆಳೆಗಳು, ಮಣ್ಣು, ಸಸ್ಯ ರೋಗಗಳು ಮತ್ತು ಸಂಬಂಧಿತ ವಿಷಯಗಳಿಗೆ ಸಂಬಂಧಿಸಿದ ಪ್ರಶ್ನೆಗಳಿಗೆ ಮಾತ್ರ ಉತ್ತರಿಸಬಲ್ಲೆ. ದಯವಿಟ್ಟು ನನಗೆ ಕೃಷಿಯ ಬಗ್ಗೆ ಏನಾದರೂ ಕೇಳಿ.";
    default:
      return "I'm sorry, but I can only answer questions related to agriculture, farming, crops, soil, plant diseases, and related topics. Please ask me something about agriculture.";
  }
}

async function simulateCNN(ai: GoogleGenAI, base64Image: string): Promise<Prediction> {
  const cleanBase64 = base64Image.split(",")[1] || base64Image;
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: {
      role: "user",
      parts: [
        { inlineData: { mimeType: "image/jpeg", data: cleanBase64 } },
        { text: "Analyze this plant image." }
      ]
    },
    config: {
      systemInstruction: getCNNInstruction(),
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          classification: {
            type: Type.OBJECT,
            properties: {
              plant_name: { type: Type.STRING },
              condition_name: { type: Type.STRING },
              is_healthy: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              top_3_predictions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    class_name: { type: Type.STRING },
                    confidence: { type: Type.NUMBER }
                  },
                  required: ["class_name", "confidence"]
                }
              },
              symptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
              treatments: { type: Type.ARRAY, items: { type: Type.STRING } },
              reasoning: { type: Type.STRING },
              heatmap_location: { type: Type.STRING }
            },
            required: ["plant_name", "condition_name", "is_healthy", "confidence"]
          }
        }
      }
    }
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(response.text || "{}");
  } catch {
    throw new Error("Gemini returned invalid image analysis data.");
  }

  if (!isRecord(parsed) || !isRecord(parsed.classification)) {
    throw new Error("Gemini did not return image classification data.");
  }

  const classification = parsed.classification;
  if (typeof classification.plant_name !== "string"
    || typeof classification.condition_name !== "string"
    || typeof classification.is_healthy !== "boolean"
    || typeof classification.confidence !== "number") {
    throw new Error("Gemini returned incomplete image classification data.");
  }

  const topPredictions = Array.isArray(classification.top_3_predictions)
    ? classification.top_3_predictions.flatMap(item => {
      if (!isRecord(item) || typeof item.class_name !== "string" || typeof item.confidence !== "number") {
        return [];
      }
      return [{ className: item.class_name, confidence: item.confidence }];
    })
    : [];
  const plant = classification.plant_name.replace(/_/g, " ");
  const condition = classification.condition_name.replace(/_/g, " ");
  const isHealthy = classification.is_healthy;
  const symptoms = isStringArray(classification.symptoms)
    ? classification.symptoms
    : isHealthy ? ["No visible disease symptoms", "Healthy appearance"] : [
      `Visible signs of ${condition}`,
      "Leaf discoloration or spots",
      "Potential yield reduction"
    ];
  const treatments = isStringArray(classification.treatments)
    ? classification.treatments
    : isHealthy ? ["Continue regular care", "Monitor for changes"] : [
      "Consult agricultural expert",
      "Apply appropriate fungicide/pesticide",
      "Remove affected plant parts",
      "Improve air circulation"
    ];

  return {
    plant,
    condition,
    confidence: classification.confidence,
    isHealthy,
    topPredictions,
    symptoms,
    treatments,
    reasoning: typeof classification.reasoning === "string"
      ? classification.reasoning
      : `CNN classified as ${plant} with ${condition} (confidence: ${(classification.confidence * 100).toFixed(2)}%)`,
    heatmapDescription: typeof classification.heatmap_location === "string"
      ? classification.heatmap_location
      : "Center region"
  };
}

async function isAgricultureRelated(
  ai: GoogleGenAI,
  userText: string
): Promise<boolean> {
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: {
      role: "user",
      parts: [{ text: userText }]
    },
    config: {
      systemInstruction: `
        Role: You are a query classifier for an agriculture chatbot.
        Task: Determine if the user's query is related to agriculture, farming, crops, soil, plant diseases, livestock, irrigation, fertilizers, pesticides, agricultural equipment, or any related agricultural topics.

        Rules:
        1. Return "true" if the query is agriculture-related.
        2. Return "false" if the query is NOT agriculture-related.
        3. Be strict: queries about cooking, weather (unless specifically about farming weather), general science, politics, entertainment, sports, etc. should return "false".
        4. Queries about plants in general agricultural context should return "true".
        5. Queries about gardening, horticulture, and home farming should return "true".
        6. The query may be in English, Hindi, or Kannada.

        Output: Only return "true" or "false" as plain text.
      `,
      temperature: 0.1
    }
  });

  if (typeof response.text !== "string") {
    throw new Error("Gemini returned an empty agriculture classification.");
  }
  return response.text.trim().toLowerCase() === "true";
}

async function generateAgentResponse(
  ai: GoogleGenAI,
  userText: string,
  mode: "CHAT_MODE" | "IMAGE_MODE",
  context: Prediction | null | undefined,
  language: SupportedLanguage
): Promise<string> {
  const inputPayload = {
    mode,
    user_message: userText,
    image_context: context ? {
      fruit: context.plant,
      predicted_disease: context.condition,
      confidence: context.confidence,
      top3_candidates: context.topPredictions?.map(prediction => ({
        label: prediction.className,
        confidence: prediction.confidence
      })) || [],
      symptoms: context.symptoms,
      treatments: context.treatments
    } : null
  };

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: {
      role: "user",
      parts: [{ text: JSON.stringify(inputPayload) }]
    },
    config: {
      systemInstruction: getAgentInstruction(language),
      temperature: 0.7
    }
  });

  if (typeof response.text !== "string" || !response.text.trim()) {
    throw new Error("Gemini returned an empty response.");
  }
  return response.text;
}

async function handleGeminiRequest(
  ai: GoogleGenAI,
  request: GeminiRequest
): Promise<{ text: string; prediction?: Prediction }> {
  if (request.mode === "IMAGE_ANALYSIS" && request.base64Image) {
    const prediction = await simulateCNN(ai, request.base64Image);
    const text = await generateAgentResponse(
      ai,
      request.text || "Analyze this image",
      "IMAGE_MODE",
      prediction,
      request.language
    );
    return { text, prediction };
  }

  if (request.mode === "IMAGE_ANALYSIS") {
    const text = await generateAgentResponse(
      ai,
      request.text,
      "IMAGE_MODE",
      request.lastPrediction,
      request.language
    );
    return { text, prediction: request.lastPrediction };
  }

  const isAgriculture = await isAgricultureRelated(ai, request.text);
  if (!isAgriculture) {
    return { text: getNonAgricultureErrorMessage(request.language) };
  }

  const text = await generateAgentResponse(
    ai,
    request.text,
    "CHAT_MODE",
    null,
    request.language
  );
  return { text };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  const request = parseRequest(req.body);
  if (!request) {
    res.status(400).json({ error: "Invalid request payload." });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
    return;
  }

  try {
    const result = await handleGeminiRequest(new GoogleGenAI({ apiKey }), request);
    res.status(200).json(result);
  } catch (error) {
    console.error("Gemini API request failed:", error);
    res.status(502).json({ error: "Gemini request failed. Check the server logs and API configuration." });
  }
}
