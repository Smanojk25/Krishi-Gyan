import React, { useState, useRef, useEffect } from 'react';
import { Send, Image as ImageIcon, Camera, Loader2, Leaf, Globe, Upload, MessageSquare, ArrowUp, X, Trash2 } from 'lucide-react';
import { Message, Sender, SupportedLanguage, Prediction, AppMode, UIMode, GeminiResponse } from './types';
import { sendMessageToGemini } from './services/geminiService';
import MessageBubble from './components/MessageBubble';
import CameraCapture from './components/CameraCapture';

const App: React.FC = () => {
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [uiMode, setUiMode] = useState<UIMode>('IMAGE_MODE');

  // Separate histories for separate modes
  const [chatMessages, setChatMessages] = useState<Message[]>([
    {
      id: 'chat-init',
      text: "Hello! I'm your Krishi Gyan Chat Assistant. Ask me anything about farming, crops, or soil health.",
      sender: Sender.BOT,
      timestamp: new Date(),
      language: 'en'
    }
  ]);

  const [analysisMessages, setAnalysisMessages] = useState<Message[]>([]);

  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [lastPrediction, setLastPrediction] = useState<Prediction | undefined>(undefined);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Scroll logic needs to run when the active view's messages change
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatMessages, analysisMessages, uiMode, isLoading]);

  // Handle Mode Switching
  const handleModeSwitch = (mode: UIMode) => {
    setUiMode(mode);
    // We do NOT clear history when switching. We keep the context separate.
    setInputValue('');
  };

  const activeMessages = uiMode === 'IMAGE_MODE' ? analysisMessages : chatMessages;

  const handleSend = async () => {
    if ((!inputValue.trim() && !selectedImage) || isLoading) return;

    const currentAppMode: AppMode = uiMode === 'IMAGE_MODE' ? 'IMAGE_ANALYSIS' : 'CHAT';

    const newMessage: Message = {
      id: Date.now().toString(),
      text: inputValue,
      sender: Sender.USER,
      timestamp: new Date(),
      image: (uiMode === 'IMAGE_MODE' && selectedImage) ? selectedImage : undefined,
      language: language
    };

    // Update appropriate state
    if (uiMode === 'IMAGE_MODE') {
      setAnalysisMessages(prev => [...prev, newMessage]);
    } else {
      setChatMessages(prev => [...prev, newMessage]);
    }

    setInputValue('');
    // NOTE: We don't immediately clear selectedImage so the UI doesn't jump, 
    // but typically we consume it. For this UI, let's clear it after sending.
    setSelectedImage(null);
    setIsLoading(true);

    let response: GeminiResponse;
    try {
      response = await sendMessageToGemini(
        newMessage.text,
        newMessage.image,
        language,
        currentAppMode,
        lastPrediction
      );
    } catch (error) {
      console.error("Gemini request failed:", error);
      const errorText = language === 'hi'
        ? "सिस्टम त्रुटि: अनुरोध संसाधित करने में असमर्थ। कृपया पुनः प्रयास करें।"
        : language === 'kn'
          ? "ಸಿಸ್ಟಮ್ ದೋಷ: ವಿನಂತಿಯನ್ನು ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."
          : "System Error: Unable to process request. Please try again.";
      response = { text: errorText };
    } finally {
      setIsLoading(false);
    }

    const botMessage: Message = {
      id: (Date.now() + 1).toString(),
      text: response.text,
      sender: Sender.BOT,
      timestamp: new Date(),
      language: language,
      prediction: response.prediction
    };

    if (response.prediction) {
      setLastPrediction(response.prediction);
    }

    // Update appropriate state
    if (uiMode === 'IMAGE_MODE') {
      setAnalysisMessages(prev => [...prev, botMessage]);
    } else {
      setChatMessages(prev => [...prev, botMessage]);
    }

  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
        // If we are in Chat Mode and upload, switch to Image Mode?
        // The UI implies strict separation, but user experience suggests auto-switch.
        if (uiMode === 'CHAT_MODE') {
          setUiMode('IMAGE_MODE');
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleCameraCapture = (base64Image: string) => {
    setSelectedImage(base64Image);
    setShowCamera(false);
    if (uiMode === 'CHAT_MODE') {
      setUiMode('IMAGE_MODE');
    }
  };

  const clearImage = () => {
    setSelectedImage(null);
  };

  const getPlaceholder = () => {
    if (uiMode === 'CHAT_MODE') {
      switch (language) {
        case 'hi': return 'कृषि संबंधित प्रश्न पूछें...';
        case 'kn': return 'ಕೃಷಿ ಸಂಬಂಧಿತ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳಿ...';
        default: return 'Ask about farming...';
      }
    } else {
      switch (language) {
        case 'hi': return 'फोटो के बारे में पूछें...';
        case 'kn': return 'ಚಿತ್ರದ ಬಗ್ಗೆ ಕೇಳಿ...';
        default: return selectedImage ? 'Ask about this image...' : 'Upload an image or ask a question...';
      }
    }
  };

  // Renderers for specific views
  const renderImageModeView = () => {
    const hasHistory = analysisMessages.length > 0;

    return (
      <div className="flex flex-col h-full">
        {/* Empty State for Image Mode */}
        {!hasHistory && !selectedImage && (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center animate-fade-in">
            <div className="w-24 h-24 bg-blue-50 rounded-full flex items-center justify-center mb-6 animate-bounce-slow">
              <Upload size={40} className="text-[#4A90E2]" />
            </div>
            <h2 className="text-2xl font-bold text-slate-700 mb-2">Plant Disease Detection</h2>
            <p className="text-slate-500 max-w-md mb-8">
              Upload a clear photo of your crop or leaf to detect diseases and get treatment advice immediately.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 w-full max-w-xs">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 flex items-center justify-center gap-2 bg-[#4A90E2] text-white px-6 py-3 rounded-full font-semibold shadow-lg hover:bg-[#357ABD] transition-transform active:scale-95"
              >
                <ImageIcon size={20} />
                Upload Photo
              </button>
              <button
                onClick={() => setShowCamera(true)}
                className="flex-1 flex items-center justify-center gap-2 bg-white text-[#4A90E2] border-2 border-[#4A90E2] px-6 py-3 rounded-full font-semibold shadow-sm hover:bg-blue-50 transition-transform active:scale-95"
              >
                <Camera size={20} />
                Take Photo
              </button>
            </div>
          </div>
        )}

        {/* Content when there is history or selected image */}
        {(hasHistory || selectedImage) && (
          <>
            <div className="flex-1 overflow-y-auto p-4 md:p-6 scroll-smooth">
              <div className="max-w-3xl mx-auto">
                {/* History */}
                {analysisMessages.map(msg => (
                  <MessageBubble key={msg.id} message={msg} />
                ))}

                {/* Loading Indicator */}
                {isLoading && (
                  <div className="flex w-full mb-6 justify-start">
                    <div className="flex flex-row gap-3 items-start">
                      <div className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center">
                        <Leaf size={18} className="text-emerald-600 animate-pulse" />
                      </div>
                      <div className="px-4 py-3 bg-white border border-gray-100 rounded-2xl rounded-tl-none shadow-sm">
                        <div className="typing-indicator flex gap-1 p-1">
                          <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                          <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                          <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Input Area for Image Mode */}
            <div className="bg-white border-t border-gray-200 p-4 shrink-0 z-20">
              <div className="max-w-3xl mx-auto w-full">
                {/* Image Preview Container */}
                {selectedImage && (
                  <div className="mb-4 relative inline-block group">
                    <div className="absolute -inset-1 bg-gradient-to-r from-blue-400 to-emerald-400 rounded-lg opacity-75 blur opacity-40"></div>
                    <img
                      src={selectedImage}
                      alt="Analysis Target"
                      className="relative h-32 w-auto object-cover rounded-lg border-2 border-white shadow-md"
                    />
                    <button
                      onClick={clearImage}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1.5 shadow-lg hover:bg-red-600 transition z-10"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  {/* Mini Upload Actions if history exists but no image selected */}
                  {!selectedImage && hasHistory && (
                    <div className="flex gap-1">
                      <button onClick={() => fileInputRef.current?.click()} className="p-3 text-gray-500 bg-gray-100 hover:bg-blue-50 hover:text-[#2D70B3] rounded-full transition-colors">
                        <ImageIcon size={20} />
                      </button>
                      <button onClick={() => setShowCamera(true)} className="p-3 text-gray-500 bg-gray-100 hover:bg-blue-50 hover:text-[#2D70B3] rounded-full transition-colors">
                        <Camera size={20} />
                      </button>
                    </div>
                  )}

                  {/* Text Input */}
                  <div className="flex-1 bg-gray-100 rounded-full flex items-center px-5 py-3 border border-transparent focus-within:border-[#4A90E2] focus-within:bg-white focus-within:shadow-sm transition-all">
                    <input
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={getPlaceholder()}
                      className="w-full bg-transparent border-none focus:ring-0 text-sm md:text-base outline-none text-slate-700 placeholder:text-slate-400"
                    />
                  </div>

                  <button
                    onClick={handleSend}
                    disabled={isLoading || (!inputValue.trim() && !selectedImage)}
                    className={`p-3 rounded-full shadow-md transition-all flex items-center justify-center ${isLoading || (!inputValue.trim() && !selectedImage)
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'bg-[#4A90E2] text-white hover:bg-[#357ABD] hover:shadow-lg active:scale-95'
                      }`}
                  >
                    {isLoading ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderChatModeView = () => {
    return (
      <div className="flex flex-col h-full">
        <div className="flex-1 overflow-y-auto p-4 md:p-6 scroll-smooth">
          <div className="max-w-3xl mx-auto">
            {chatMessages.map(msg => (
              <MessageBubble key={msg.id} message={msg} />
            ))}

            {isLoading && (
              <div className="flex w-full mb-6 justify-start">
                <div className="flex flex-row gap-3 items-start">
                  <div className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center">
                    <Leaf size={18} className="text-emerald-600 animate-pulse" />
                  </div>
                  <div className="px-4 py-3 bg-white border border-gray-100 rounded-2xl rounded-tl-none shadow-sm">
                    <div className="typing-indicator flex gap-1 p-1">
                      <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                      <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                      <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <div className="bg-white border-t border-gray-200 p-4 shrink-0 z-20">
          <div className="max-w-3xl mx-auto w-full flex items-center gap-3">
            <div className="flex-1 bg-gray-100 rounded-full flex items-center px-5 py-3 border border-transparent focus-within:border-[#4A90E2] focus-within:bg-white focus-within:shadow-sm transition-all">
              <input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={getPlaceholder()}
                className="w-full bg-transparent border-none focus:ring-0 text-sm md:text-base outline-none text-slate-700 placeholder:text-slate-400"
              />
            </div>
            <button
              onClick={handleSend}
              disabled={isLoading || !inputValue.trim()}
              className={`p-3 rounded-full shadow-md transition-all flex items-center justify-center ${isLoading || !inputValue.trim()
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                : 'bg-[#4A90E2] text-white hover:bg-[#357ABD] hover:shadow-lg active:scale-95'
                }`}
            >
              {isLoading ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-slate-50 text-slate-800 font-sans overflow-hidden">

      {/* Hidden File Input */}
      <input
        type="file"
        accept="image/*"
        className="hidden"
        ref={fileInputRef}
        onChange={handleFileSelect}
      />

      {/* Sidebar Menu - Desktop */}
      <aside className="hidden md:flex flex-col shrink-0 transition-all bg-[#4A90E2] p-4 gap-6" style={{ width: '180px' }}>
        <div className="px-2 mt-2">
          <h2 className="text-white font-bold text-xl tracking-tight flex items-center gap-2">
            <Leaf className="text-white" size={24} />
            Krishi Gyan
          </h2>
          <p className="text-blue-100 text-xs opacity-80 mt-1">AI Disease Detector</p>
        </div>

        <nav className="flex flex-col gap-3">
          <button
            onClick={() => handleModeSwitch('IMAGE_MODE')}
            className={`flex items-center gap-3 px-4 py-3 transition-all text-sm font-medium w-full text-left rounded-full ${uiMode === 'IMAGE_MODE'
              ? 'bg-white text-[#2D70B3] font-bold shadow-md'
              : 'bg-white/10 text-white hover:bg-white/20'
              }`}
          >
            <span className="text-lg">⬆️</span>
            <span>Upload Image</span>
          </button>

          <button
            onClick={() => handleModeSwitch('CHAT_MODE')}
            className={`flex items-center gap-3 px-4 py-3 transition-all text-sm font-medium w-full text-left rounded-full ${uiMode === 'CHAT_MODE'
              ? 'bg-white text-[#2D70B3] font-bold shadow-md'
              : 'bg-white/10 text-white hover:bg-white/20'
              }`}
          >
            <span className="text-lg">💬</span>
            <span>Chat Assistant</span>
          </button>
        </nav>

        <div className="mt-auto px-2 pb-4">
          <div className="bg-blue-600/30 rounded-lg p-3 text-white/80 text-xs">
            <p className="font-semibold text-white mb-1">Tips:</p>
            For best results, ensure the leaf or fruit is well-lit and centered.
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">

        {/* Mobile Header */}
        <header className="md:hidden bg-[#4A90E2] text-white px-4 py-3 flex items-center justify-between shrink-0 shadow-sm z-20">
          <div className="flex items-center gap-2">
            <Leaf size={20} />
            <h1 className="font-bold text-lg">Krishi Gyan</h1>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="bg-white/20 border border-white/30 text-white text-xs rounded-lg focus:ring-white focus:border-white block p-1.5 outline-none"
          >
            <option value="en" className="text-slate-800">ENG</option>
            <option value="hi" className="text-slate-800">HIN</option>
            <option value="kn" className="text-slate-800">KAN</option>
          </select>
        </header>

        {/* Desktop Header (Language Only) */}
        <div className="hidden md:flex justify-end p-4 absolute top-0 right-0 z-30">
          <div className="bg-white/80 backdrop-blur-sm rounded-full shadow-sm border border-gray-200 px-3 py-1.5 flex items-center gap-2">
            <Globe size={14} className="text-gray-500" />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="bg-transparent text-gray-700 text-xs font-medium outline-none cursor-pointer"
            >
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
              <option value="kn">ಕನ್ನಡ (Kannada)</option>
            </select>
          </div>
        </div>

        {/* Main View Area */}
        <main className="flex-1 overflow-hidden bg-slate-50 relative">
          {uiMode === 'IMAGE_MODE' ? renderImageModeView() : renderChatModeView()}
        </main>

        {/* Mobile Bottom Tab Bar */}
        <div className="md:hidden bg-white border-t border-gray-200 flex justify-around p-2 pb-safe shrink-0 z-30">
          <button
            onClick={() => handleModeSwitch('IMAGE_MODE')}
            className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all ${uiMode === 'IMAGE_MODE'
              ? 'text-[#4A90E2] bg-blue-50'
              : 'text-gray-400'
              }`}
          >
            <span className="text-xl">⬆️</span>
            <span className="text-[10px] font-bold">Upload</span>
          </button>
          <button
            onClick={() => handleModeSwitch('CHAT_MODE')}
            className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all ${uiMode === 'CHAT_MODE'
              ? 'text-[#4A90E2] bg-blue-50'
              : 'text-gray-400'
              }`}
          >
            <span className="text-xl">💬</span>
            <span className="text-[10px] font-bold">Chat</span>
          </button>
        </div>

        {/* Camera Modal */}
        {showCamera && (
          <CameraCapture
            onCapture={handleCameraCapture}
            onClose={() => setShowCamera(false)}
          />
        )}
      </div>
    </div>
  );
};

export default App;
