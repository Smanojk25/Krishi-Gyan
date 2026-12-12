
import React, { useState, useEffect } from 'react';
import { Message, Sender } from '../types';
import { User, Bot, Volume2, StopCircle, CheckCircle, AlertTriangle, Activity, BarChart2, List, Shield, ScanEye, ArrowRight } from 'lucide-react';

interface MessageBubbleProps {
  message: Message;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  const isUser = message.sender === Sender.USER;
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Handle TTS - Use language-specific voices with same quality settings
  const handleSpeak = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message.text);

      // Use proper language code for clear pronunciation
      let langCode = 'en-IN';
      if (message.language === 'hi') langCode = 'hi-IN';
      if (message.language === 'kn') langCode = 'kn-IN';

      utterance.lang = langCode;

      // TTS Settings - same as Hindi voice for consistent quality
      utterance.rate = 0.95;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();

      // Priority Selection Logic:
      // 1. Google voices for the specific language (highest quality)
      // 2. Any voice matching the language
      // 3. Fallback to default
      const preferredVoice =
        voices.find(v => v.lang.startsWith(langCode.split('-')[0]) && v.name.includes('Google')) ||
        voices.find(v => v.lang.startsWith(langCode.split('-')[0]));

      if (preferredVoice) {
        utterance.voice = preferredVoice;
        console.log('Using voice:', preferredVoice.name, 'for language:', message.language);
      }

      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = (e) => {
        console.error("TTS Error:", e);
        setIsSpeaking(false);
      };

      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } else {
      alert("Text-to-speech is not supported in this browser.");
    }
  };

  const handleStop = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  useEffect(() => {
    // Ensure voices are loaded (Chrome needs this sometimes)
    const loadVoices = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.onvoiceschanged = loadVoices;
    loadVoices();

    return () => {
      if (isSpeaking) window.speechSynthesis.cancel();
    };
  }, [isSpeaking]);

  return (
    <div className={`flex w-full mb-6 ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`flex max-w-[95%] md:max-w-[85%] ${isUser ? 'flex-row-reverse' : 'flex-row'} gap-3`}>

        {/* Avatar */}
        <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${isUser ? 'bg-emerald-600 text-white' : 'bg-white border border-gray-200 text-emerald-600 shadow-sm'}`}>
          {isUser ? <User size={18} /> : <Bot size={18} />}
        </div>

        {/* Content Bubble */}
        <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} w-full`}>
          <div className={`px-4 py-3 rounded-2xl shadow-sm text-sm md:text-base w-full ${isUser
            ? 'bg-emerald-600 text-white rounded-tr-none'
            : 'bg-white border border-gray-100 text-slate-800 rounded-tl-none'
            }`}>
            {/* Image Attachment */}
            {message.image && (
              <div className="mb-3 overflow-hidden rounded-lg border border-white/20">
                <img src={message.image} alt="Uploaded crop" className="max-h-64 object-cover w-full" />
              </div>
            )}

            {/* Prediction/Diagnosis Card (Only for Bot) */}
            {message.prediction && (
              <div className="mb-4 overflow-hidden rounded-lg border border-gray-200 bg-slate-50">
                {/* Primary Diagnosis Header */}
                <div className={`p-3 border-b flex items-center gap-3 ${message.prediction.isHealthy ? 'bg-emerald-50 border-emerald-100 text-emerald-900' : 'bg-amber-50 border-amber-100 text-amber-900'}`}>
                  <div className={`p-2 rounded-full ${message.prediction.isHealthy ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                    {message.prediction.isHealthy ? <CheckCircle size={20} /> : <AlertTriangle size={20} />}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-lg leading-tight">
                      {message.prediction.condition}
                    </h3>
                    <p className="text-xs font-semibold uppercase tracking-wide opacity-70 flex items-center gap-1">
                      {message.prediction.plant}
                      <span className="mx-1">•</span>
                      {message.prediction.confidence < 0.7 ? "Low Confidence" : "High Confidence"}
                    </p>
                  </div>
                  <div className="flex flex-col items-center justify-center bg-white/80 px-2 py-1 rounded-md shadow-sm">
                    <span className="text-[10px] font-bold text-gray-400 uppercase">Score</span>
                    <span className={`text-sm font-bold ${message.prediction.confidence > 0.8 ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {(message.prediction.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>

                <div className="p-4 space-y-5">
                  {/* Top-3 Predictions (Classifier Output) */}
                  {message.prediction.topPredictions && message.prediction.topPredictions.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1">
                        <BarChart2 size={14} /> Classification Analysis
                      </h4>
                      <div className="space-y-3">
                        {message.prediction.topPredictions.slice(0, 3).map((pred, idx) => (
                          <div key={idx} className="relative">
                            <div className="flex justify-between text-xs font-medium mb-1 text-gray-700">
                              <span>{pred.className}</span>
                              <span className="text-gray-500">{(pred.confidence * 100).toFixed(1)}%</span>
                            </div>
                            <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-700 ${idx === 0
                                  ? (message.prediction?.isHealthy ? 'bg-emerald-500' : 'bg-amber-500')
                                  : 'bg-gray-300'
                                  }`}
                                style={{ width: `${pred.confidence * 100}%` }}
                              ></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* XAI / Localization */}
                  {(message.prediction.heatmapDescription || message.prediction.reasoning) && (
                    <div className="bg-indigo-50/50 p-3 rounded-lg border border-indigo-100">
                      <h4 className="text-xs font-bold text-indigo-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                        <ScanEye size={14} /> Visual Diagnostics (XAI)
                      </h4>
                      {message.prediction.heatmapDescription && (
                        <div className="text-xs text-gray-700 mb-2 flex gap-2">
                          <span className="font-semibold text-indigo-800 shrink-0">Affected Area:</span>
                          <span>{message.prediction.heatmapDescription}</span>
                        </div>
                      )}
                      {message.prediction.reasoning && (
                        <div className="text-xs text-gray-600 italic border-l-2 border-indigo-200 pl-2">
                          "{message.prediction.reasoning}"
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4">
                    {/* Symptoms */}
                    {message.prediction.symptoms && message.prediction.symptoms.length > 0 && (
                      <div>
                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                          <List size={14} /> Observed Symptoms
                        </h4>
                        <ul className="space-y-1">
                          {message.prediction.symptoms.map((symptom, i) => (
                            <li key={i} className="text-xs text-gray-700 flex items-start gap-2 bg-gray-50 p-1.5 rounded">
                              <span className="mt-1 w-1 h-1 rounded-full bg-gray-400 shrink-0"></span>
                              {symptom}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Treatments */}
                    {message.prediction.treatments && message.prediction.treatments.length > 0 && (
                      <div>
                        <h4 className="text-xs font-bold text-emerald-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                          <Shield size={14} /> Recommended Actions
                        </h4>
                        <ul className="space-y-1">
                          {message.prediction.treatments.map((treatment, i) => (
                            <li key={i} className="text-xs text-gray-700 flex items-start gap-2 bg-emerald-50/50 p-1.5 rounded border border-emerald-100/50">
                              <ArrowRight size={10} className="mt-1 text-emerald-500 shrink-0" />
                              {treatment}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Text Content */}
            <div className="whitespace-pre-wrap leading-relaxed text-slate-700">
              {message.text}
            </div>
          </div>

          {/* Message Actions (Only for Bot) */}
          {!isUser && !message.isThinking && (
            <div className="mt-2 flex items-center gap-2">
              {isSpeaking ? (
                <button
                  onClick={handleStop}
                  className="flex items-center gap-1 text-xs font-medium text-red-500 hover:text-red-600 bg-red-50 px-3 py-1.5 rounded-full transition-colors border border-red-100"
                >
                  <StopCircle size={14} />
                  Stop
                </button>
              ) : (
                <button
                  onClick={handleSpeak}
                  className="flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full transition-colors border border-emerald-100"
                >
                  <Volume2 size={14} />
                  {message.language === 'hi' ? 'सुनें' : message.language === 'kn' ? 'ಆಲಿಸಿ' : 'Listen'}
                </button>
              )}
              <span className="text-xs text-gray-400 ml-2">
                {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          )}

          {/* Timestamp for User */}
          {isUser && (
            <span className="text-xs text-gray-400 mt-1 mr-1">
              {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
