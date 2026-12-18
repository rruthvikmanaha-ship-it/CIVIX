import {
  AlertCircle,
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setError(null);
      setStarting(true);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStarting(false);
        setError('Camera access is not supported in this browser. Please use the file upload control instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (err) {
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser settings or upload a photo file directly.'
            : 'Unable to access a camera device. Connect a camera or use the file upload control instead.';
        setError(message);
      } finally {
        setStarting(false);
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      if (capturedUrl) {
        URL.revokeObjectURL(capturedUrl);
        setCapturedUrl(null);
        setCapturedBlob(null);
      }
      return;
    }
    if (!capturedUrl) {
      void startCamera(facingMode);
    }
    return () => {
      stopStream();
    };
  }, [open, facingMode, capturedUrl, startCamera, stopStream]);

  if (!open) return null;

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopStream();
        setCapturedBlob(blob);
        setCapturedUrl(URL.createObjectURL(blob));
      },
      'image/jpeg',
      0.88
    );
  };

  const handleRetake = () => {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl(null);
    setCapturedBlob(null);
  };

  const handleUsePhoto = () => {
    if (!capturedBlob) return;
    const timestamp = Date.now();
    const file = new File([capturedBlob], `civix_evidence_${timestamp}.jpg`, {
      type: 'image/jpeg',
    });
    onCapture(file);
    handleRetake();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#1b1734]/50 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-modal-title"
        className="w-full max-w-[560px] rounded-xl bg-white border border-[#e5e0f0] shadow-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#ece7f5] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Camera className="w-4 h-4 text-[#5b32b8]" strokeWidth={1.75} />
            <h3
              id="camera-modal-title"
              className="font-display text-[15px] font-semibold text-[#1b1734]"
            >
              Capture Resolution Evidence
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera"
            className="p-1.5 rounded-lg text-[#5e5878] hover:bg-[#f2eef9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 bg-[#f7f5fc]">
          <div className="relative aspect-[16/10] w-full rounded-lg overflow-hidden bg-[#18142b] flex items-center justify-center border border-[#e0d9ee]">
            {error ? (
              <div className="p-6 text-center max-w-sm">
                <AlertCircle className="w-7 h-7 text-rose-300 mx-auto mb-2.5" strokeWidth={1.75} />
                <p className="text-[13px] text-white/90 leading-relaxed">{error}</p>
              </div>
            ) : capturedUrl ? (
              <img
                src={capturedUrl}
                alt="Captured evidence preview"
                className="w-full h-full object-contain"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
                {starting && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#18142b]/70 text-white text-[13px]">
                    Starting camera...
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#ece7f5] flex flex-wrap items-center justify-between gap-2.5 bg-white">
          {capturedUrl ? (
            <>
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#ded8eb] text-[#3c3657] hover:bg-[#f5f2fa] text-[13px] font-medium cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                Retake
              </button>
              <button
                type="button"
                onClick={handleUsePhoto}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13px] font-medium cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2} />
                Use Photo
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={Boolean(error) || starting}
                onClick={() =>
                  setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#ded8eb] text-[#3c3657] hover:bg-[#f5f2fa] text-[13px] font-medium disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                Switch Camera
              </button>
              <button
                type="button"
                disabled={Boolean(error) || starting}
                onClick={handleCapture}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13px] font-medium disabled:opacity-50 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
                Capture Photo
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
