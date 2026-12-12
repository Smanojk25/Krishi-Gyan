import React, { useRef, useState, useEffect } from 'react';
import { Camera, X, Zap, Image as ImageIcon } from 'lucide-react';
import { CameraStatus } from '../types';

interface CameraCaptureProps {
  onCapture: (base64Image: string) => void;
  onClose: () => void;
}

const CameraCapture: React.FC<CameraCaptureProps> = ({ onCapture, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<CameraStatus>(CameraStatus.IDLE);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setStatus(CameraStatus.ACTIVE);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } // Prefer back camera for plants
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Camera error:", err);
      setStatus(CameraStatus.ERROR);
      setErrorMsg("Unable to access camera. Please ensure permissions are granted.");
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      setStatus(CameraStatus.CAPTURING);
      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      // Set canvas dimensions to match video
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        // Get Base64 string
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        onCapture(dataUrl);
        stopCamera();
        onClose(); // Close modal after capture
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black bg-opacity-90 flex flex-col items-center justify-center p-4">
      <div className="relative w-full max-w-lg bg-black rounded-2xl overflow-hidden shadow-2xl border border-gray-800">
        {/* Header */}
        <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-center z-10 bg-gradient-to-b from-black/70 to-transparent">
          <span className="text-white font-medium flex items-center gap-2">
            <ImageIcon size={18} />
            Position plant in frame
          </span>
          <button onClick={onClose} className="text-white bg-white/20 p-2 rounded-full hover:bg-white/30 backdrop-blur-md transition">
            <X size={20} />
          </button>
        </div>

        {/* Video Feed */}
        <div className="relative bg-gray-900 aspect-[3/4] w-full flex items-center justify-center">
          {status === CameraStatus.ERROR ? (
            <div className="text-red-400 text-center p-6">
              <p className="mb-2 font-bold">Camera Error</p>
              <p className="text-sm">{errorMsg}</p>
            </div>
          ) : (
            <video 
              ref={videoRef} 
              autoPlay 
              playsInline 
              className="w-full h-full object-cover"
            />
          )}
          
          {/* Hidden Canvas for Capture */}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* Controls */}
        <div className="p-6 bg-gray-900 flex justify-center items-center gap-8">
          <button 
            onClick={capturePhoto}
            disabled={status !== CameraStatus.ACTIVE}
            className="w-16 h-16 rounded-full bg-white border-4 border-gray-300 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="w-12 h-12 rounded-full bg-white border-2 border-black"></div>
          </button>
        </div>
      </div>
    </div>
  );
};

export default CameraCapture;