
import { GoogleGenAI, Type } from "@google/genai";
import { GeminiResponse, SupportedLanguage, Prediction, AppMode } from "../types";

// Initialize the Gemini client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
const modelId = 'gemini-2.5-flash';

// --- STEP 1: CNN SIMULATOR INSTRUCTIONS ---
const getCNNInstruction = () => {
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
};

// --- STEP 2: AGENT INSTRUCTIONS (As provided by user) ---
const getAgentInstruction = (lang: SupportedLanguage) => {
  const langName = lang === 'hi' ? 'Hindi' : lang === 'kn' ? 'Kannada' : 'English';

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
    15. RESPONSE LANGUAGE: You must respond in ${langName}.

    TTS INTEGRATION RULES (STRICT):
    - OUTPUT FORMAT: Plain text ONLY. No markdown (**bold**, *italic*), no emojis, no symbols (-, *, •, #).
    - SENTENCE STRUCTURE: Write short, clear, and simple sentences. Avoid complex clauses.
    - READABILITY: Make the text easy to speak aloud with Text-to-Speech engines.
    - LANGUAGE: Respond in ${langName} only.
    - TONE: Helpful, direct, and neutral.
  `;
};

// Helper: Simulate the CNN Analysis
async function simulateCNN(base64Image: string): Promise<Prediction> {
  const cleanBase64 = base64Image.split(',')[1] || base64Image;

  const response = await ai.models.generateContent({
    model: modelId,
    contents: {
      role: 'user',
      parts: [
        { inlineData: { mimeType: "image/jpeg", data: cleanBase64 } },
        { text: "Analyze this plant image." }
      ]
    },
    config: {
      systemInstruction: getCNNInstruction(),
      temperature: 0.2, // Low temperature for consistent classification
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

  const result = JSON.parse(response.text || "{}");
  const cls = result.classification;

  if (!cls) {
    throw new Error("CNN Simulation failed to return valid data");
  }

  return {
    plant: cls.plant_name,
    condition: cls.condition_name,
    confidence: cls.confidence,
    isHealthy: cls.is_healthy,
    topPredictions: cls.top_3_predictions ? cls.top_3_predictions.map((p: any) => ({ className: p.class_name, confidence: p.confidence })) : [],
    symptoms: cls.symptoms || [],
    treatments: cls.treatments || [],
    reasoning: cls.reasoning || "",
    heatmapDescription: cls.heatmap_location || ""
  };
}

// Helper: Check if query is agriculture-related
async function isAgricultureRelated(userText: string, lang: SupportedLanguage): Promise<boolean> {
  const systemInstruction = `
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
  `;

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: {
        role: 'user',
        parts: [{ text: userText }]
      },
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.1, // Very low temperature for consistent classification
      }
    });

    const result = (response.text || "").trim().toLowerCase();
    return result === "true";
  } catch (error) {
    console.error("Agriculture filter error:", error);
    // On error, allow the query to proceed (fail open)
    return true;
  }
}

// Helper: Get error message for non-agriculture queries
function getNonAgricultureErrorMessage(lang: SupportedLanguage): string {
  switch (lang) {
    case 'hi':
      return "क्षमा करें, मैं केवल कृषि, खेती, फसलों, मिट्टी, पौधों की बीमारियों और संबंधित विषयों से संबंधित प्रश्नों का उत्तर दे सकता हूं। कृपया मुझसे कृषि के बारे में कुछ पूछें।";
    case 'kn':
      return "ಕ್ಷಮಿಸಿ, ನಾನು ಕೃಷಿ, ಕೃಷಿ, ಬೆಳೆಗಳು, ಮಣ್ಣು, ಸಸ್ಯ ರೋಗಗಳು ಮತ್ತು ಸಂಬಂಧಿತ ವಿಷಯಗಳಿಗೆ ಸಂಬಂಧಿಸಿದ ಪ್ರಶ್ನೆಗಳಿಗೆ ಮಾತ್ರ ಉತ್ತರಿಸಬಲ್ಲೆ. ದಯವಿಟ್ಟು ನನಗೆ ಕೃಷಿಯ ಬಗ್ಗೆ ಏನಾದರೂ ಕೇಳಿ.";
    default:
      return "I'm sorry, but I can only answer questions related to agriculture, farming, crops, soil, plant diseases, and related topics. Please ask me something about agriculture.";
  }
}

// Helper: Generate Agent Response (Text Only)
async function generateAgentResponse(
  userText: string,
  mode: 'CHAT_MODE' | 'IMAGE_MODE',
  context: Prediction | null | undefined,
  lang: SupportedLanguage
): Promise<string> {

  const inputPayload = {
    mode: mode,
    user_message: userText,
    image_context: context ? {
      fruit: context.plant,
      predicted_disease: context.condition,
      confidence: context.confidence,
      // ALIGNMENT: Map internal 'topPredictions' to 'top3_candidates' as per api_cnn.py specification
      top3_candidates: context.topPredictions?.map(p => ({
        label: p.className,
        confidence: p.confidence
      })) || [],
      // Note: While api_cnn.py only returns classification data, we include symptoms/treatments 
      // here as if they were enriched by a middleware database layer before reaching the Agent.
      symptoms: context.symptoms,
      treatments: context.treatments
    } : null
  };

  const response = await ai.models.generateContent({
    model: modelId,
    contents: {
      role: 'user',
      parts: [{ text: JSON.stringify(inputPayload) }]
    },
    config: {
      systemInstruction: getAgentInstruction(lang),
      temperature: 0.7,
    }
  });

  return response.text || "";
}

export const sendMessageToGemini = async (
  text: string,
  base64Image: string | null | undefined,
  language: SupportedLanguage,
  mode: AppMode,
  lastPrediction?: Prediction
): Promise<GeminiResponse> => {
  try {
    // CASE 1: IMAGE ANALYSIS (First time upload)
    if (mode === 'IMAGE_ANALYSIS' && base64Image) {
      // Step 1: Run CNN Simulation
      const prediction = await simulateCNN(base64Image);

      // Step 2: Run Agent with CNN context
      const botText = await generateAgentResponse(
        text || "Analyze this image",
        'IMAGE_MODE',
        prediction,
        language
      );

      return {
        text: botText,
        prediction: prediction
      };
    }

    // CASE 2: IMAGE ANALYSIS (Follow-up, no new image)
    else if (mode === 'IMAGE_ANALYSIS' && !base64Image) {
      // Strictly use last prediction as context
      const botText = await generateAgentResponse(
        text,
        'IMAGE_MODE',
        lastPrediction,
        language
      );

      return {
        text: botText,
        // We do not return a new prediction object here, as we are just chatting about the old one
        prediction: lastPrediction
      };
    }

    // CASE 3: PURE CHAT MODE
    else {
      // Filter non-agriculture queries
      const isAgriRelated = await isAgricultureRelated(text, language);

      if (!isAgriRelated) {
        // Return error message in user's language
        return {
          text: getNonAgricultureErrorMessage(language)
        };
      }

      const botText = await generateAgentResponse(
        text,
        'CHAT_MODE',
        null,
        language
      );

      return {
        text: botText
      };
    }

  } catch (error) {
    console.error("Gemini Service Error:", error);

    let errorText = "System Error: Unable to process request. Please try again.";
    if (language === 'hi') errorText = "सिस्टम त्रुटि: अनुरोध संसाधित करने में असमर्थ। कृपया पुनः प्रयास करें।";
    if (language === 'kn') errorText = "ಸಿಸ್ಟಮ್ ದೋಷ: ವಿನಂತಿಯನ್ನು ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.";

    return {
      text: errorText
    };
  }
};
