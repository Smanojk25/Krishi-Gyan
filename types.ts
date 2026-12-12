
export enum Sender {
  USER = 'user',
  BOT = 'model'
}

export type SupportedLanguage = 'en' | 'hi' | 'kn';

export type AppMode = 'CHAT' | 'IMAGE_ANALYSIS';

export type UIMode = 'IMAGE_MODE' | 'CHAT_MODE';

export interface ClassPrediction {
  className: string;
  confidence: number;
}

export interface Prediction {
  plant: string;
  condition: string;
  confidence: number;
  isHealthy: boolean;
  topPredictions?: ClassPrediction[]; // The top 3 classes from the CNN
  symptoms?: string[];
  treatments?: string[];
  reasoning?: string;
  heatmapDescription?: string; // XAI: Description of the affected area (e.g. "Leaf tips")
}

export interface Message {
  id: string;
  text: string;
  sender: Sender;
  timestamp: Date;
  image?: string; // Base64 string
  isThinking?: boolean;
  language?: SupportedLanguage; // The language context for this message (important for TTS)
  prediction?: Prediction; // Structured data representing the classifier output
}

export interface GeminiResponse {
  text: string;
  prediction?: Prediction;
}

export enum CameraStatus {
  IDLE = 'idle',
  ACTIVE = 'active',
  CAPTURING = 'capturing',
  ERROR = 'error'
}
