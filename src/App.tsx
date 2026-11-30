import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  ScanFace,
  AlertTriangle,
  Download,
  RefreshCw,
  Trash2,
  WifiOff,
  CheckCircle2,
  HelpCircle,
  X,
} from 'lucide-react';
import { runFaceInference, Detection } from './utils/ultralytics';

const ENDPOINT = import.meta.env.VITE_ULTRALYTICS_ENDPOINT || '';
const API_KEY = import.meta.env.VITE_ULTRALYTICS_API_KEY || '';

export default function App() {
  const [tab, setTab] = useState<'overview' | 'scanner'>('scanner');
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [inferenceSize, setInferenceSize] = useState<{ w: number; h: number } | null>(null);
  const [confThreshold, setConfThreshold] = useState<number>(0.35);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCamInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      stopCamera();
    };
  }, []);

  // Bind WebRTC stream reliably once <video> mounts
  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraOpen]);

  // Always draw the selected/captured photo immediately, then overlay boxes when ready
  useEffect(() => {
    if (!imageSrc || cameraOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.src = imageSrc;
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      if (detections.length > 0 && inferenceSize) {
        const scaleX = img.naturalWidth / inferenceSize.w;
        const scaleY = img.naturalHeight / inferenceSize.h;

        detections.forEach((d) => {
          const x = d.box.x1 * scaleX;
          const y = d.box.y1 * scaleY;
          const w = (d.box.x2 - d.box.x1) * scaleX;
          const h = (d.box.y2 - d.box.y1) * scaleY;

          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = Math.max(3, img.naturalWidth * 0.004);
          ctx.strokeRect(x, y, w, h);

          const label = `${d.name} (${(d.confidence * 100).toFixed(1)}%)`;
          const fontSize = Math.max(16, Math.round(img.naturalWidth * 0.024));
          ctx.font = `bold ${fontSize}px sans-serif`;
          const textWidth = ctx.measureText(label).width;
          ctx.fillStyle = '#10b981';
          ctx.fillRect(x, Math.max(0, y - fontSize - 10), textWidth + 16, fontSize + 10);
          ctx.fillStyle = '#020617';
          ctx.fillText(label, x + 8, Math.max(fontSize, y - 6));
        });
      }
    };
  }, [imageSrc, detections, inferenceSize, cameraOpen]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const startCamera = async () => {
    setError('');
    setTab('scanner');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      mobileCamInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setError('Camera permission blocked or no webcam found. Allow camera access in your browser address bar, or use Upload Photo.');
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      setError('Camera is still warming up—wait a second and click Capture & Scan again.');
      return;
    }
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = video.videoWidth;
    tempCanvas.height = video.videoHeight;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
    const dataUrl = tempCanvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    setImageSrc(dataUrl);
    scanImage(dataUrl);
  };

  const handleInstall = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } else {
      setShowInstallHelp(true);
    }
  };

  const scanImage = async (srcToUse: string) => {
    setError('');
    setDetections([]);
    setInferenceSize(null);
    if (!ENDPOINT || !API_KEY) {
      setError('Missing VITE_ULTRALYTICS_ENDPOINT or VITE_ULTRALYTICS_API_KEY in Vercel Environment Variables.');
      return;
    }
    setLoading(true);
    try {
      const { detections: found, width, height } = await runFaceInference({
        imageSrc: srcToUse,
        endpoint: ENDPOINT,
        apiKey: API_KEY,
        confThreshold,
      });
      setInferenceSize({ w: width, h: height });
      setDetections(found);
    } catch (err: any) {
      setError(err?.message || 'Failed to reach inference endpoint.');
    } finally {
      setLoading(false);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    stopCamera();
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setImageSrc(dataUrl);
      setTab('scanner');
      scanImage(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {isOffline && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-300 text-xs py-2 px-4 flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" /> Offline Mode — App shell cached; reconnect to run cloud scans.
        </div>
      )}

      <header className="border-b border-slate-800/80 bg-slate-900/70 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <ScanFace className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold tracking-tight text-slate-50 leading-none">FaceID Vision</h1>
              <p className="text-[11px] text-slate-400 mt-0.5">Stateless YOLO Identity System</p>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => { stopCamera(); setTab('overview'); }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                tab === 'overview' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setTab('scanner')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                tab === 'scanner' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Live Scanner
            </button>
          </nav>

          <button
            onClick={handleInstall}
            className="flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3.5 py-2 rounded-lg transition"
          >
            <Download className="w-3.5 h-3.5" /> Download App
          </button>
        </div>
      </header>

      {showInstallHelp && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white">Install FaceID Vision</h3>
              <button onClick={() => setShowInstallHelp(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="text-xs text-slate-300 space-y-2 list-disc pl-4">
              <li><strong>Chrome / Edge (Desktop):</strong> Click the Install icon on the right side of the address bar, or open menu (⋮) → Cast, save, and share → Install page as app.</li>
              <li><strong>Android Chrome:</strong> Tap menu (⋮) → Install app / Add to Home screen.</li>
              <li><strong>iPhone Safari:</strong> Tap Share → Add to Home Screen.</li>
            </ul>
            <button
              onClick={() => setShowInstallHelp(false)}
              className="w-full bg-emerald-500 text-slate-950 font-semibold text-xs py-2.5 rounded-lg"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-10">
        {tab === 'overview' ? (
          <div className="grid lg:grid-cols-2 gap-10 items-center py-6">
            <div className="space-y-6">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full">
                Ultralytics YOLO26n • Cloud Inference
              </span>
              <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
                Real-Time Facial <span className="text-emerald-400">Identity Verification</span>
              </h2>
              <p className="text-slate-400 text-base leading-relaxed">
                Upload a photograph or capture a live webcam frame to verify registered identities with 1:1 HTML5
                Canvas bounding-box mapping. Built with zero biometric storage—frames are processed strictly in
                temporary memory.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={() => setTab('scanner')}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-5 py-3 rounded-xl text-sm flex items-center gap-2 transition"
                >
                  <ScanFace className="w-4 h-4" /> Launch Scanner
                </button>
                <button
                  onClick={handleInstall}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold px-5 py-3 rounded-xl text-sm flex items-center gap-2 transition"
                >
                  <Download className="w-4 h-4" /> Download App
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {[
                { title: '1:1 Canvas Mapping', desc: 'Bounding boxes stay locked to faces across mobile and desktop screens.' },
                { title: 'Verified vs. Unknown', desc: 'Displays confidence scores for matches and flags unregistered subjects.' },
                { title: 'Zero Data Retention', desc: 'Stateless architecture with no database or image history.' },
                { title: 'Installable PWA', desc: 'Works as a standalone web app on Android, iOS, and desktop.' },
              ].map((item) => (
                <div key={item.title} className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
                  <h3 className="font-semibold text-slate-100 text-sm">{item.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
                  <input ref={mobileCamInputRef} type="file" accept="image/*" capture="user" onChange={handleFile} className="hidden" />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 transition"
                  >
                    <Upload className="w-4 h-4" /> Upload Photo
                  </button>
                  <button
                    onClick={cameraOpen ? stopCamera : startCamera}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 transition"
                  >
                    <Camera className="w-4 h-4" /> {cameraOpen ? 'Close Camera' : 'Take Picture'}
                  </button>
                </div>

                {imageSrc && !cameraOpen && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => scanImage(imageSrc)}
                      disabled={loading}
                      className="bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 transition"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Re-Scan
                    </button>
                    <button
                      onClick={() => {
                        setImageSrc(null);
                        setDetections([]);
                        setInferenceSize(null);
                        setError('');
                      }}
                      className="bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 p-2 rounded-lg transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="min-h-[380px] rounded-xl bg-slate-950 border border-slate-800/80 flex flex-col items-center justify-center overflow-hidden p-3 gap-3">
                {cameraOpen ? (
                  <>
                    <video ref={videoRef} autoPlay playsInline muted className="max-w-full max-h-[460px] rounded-lg" />
                    <button
                      onClick={captureFrame}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-5 py-2.5 rounded-lg flex items-center gap-2"
                    >
                      <Camera className="w-4 h-4" /> Capture & Scan
                    </button>
                  </>
                ) : imageSrc ? (
                  <canvas ref={canvasRef} className="max-w-full max-h-[540px] rounded-lg object-contain" />
                ) : (
                  <div className="text-center space-y-2 p-8">
                    <ScanFace className="w-10 h-10 text-slate-600 mx-auto" />
                    <p className="text-sm text-slate-400">Upload a photo or click Take Picture to open your webcam.</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-5 h-fit">
              <div>
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-slate-400 font-medium">Confidence Threshold</span>
                  <span className="text-emerald-400 font-mono">{Math.round(confThreshold * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={0.9}
                  step={0.05}
                  value={confThreshold}
                  onChange={(e) => setConfThreshold(parseFloat(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div className="border-t border-slate-800 pt-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Verification Output</h3>

                {error && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {loading && (
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-emerald-400 animate-pulse">
                    Running cloud neural inference...
                  </div>
                )}

                {!loading && !error && imageSrc && detections.length > 0 && (
                  <div className="space-y-2">
                    {detections.map((d, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2.5">
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                          <div>
                            <p className="text-sm font-semibold text-white">{d.name}</p>
                            <p className="text-[11px] text-emerald-300">Identity Verified</p>
                          </div>
                        </div>
                        <span className="text-xs font-mono font-bold bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-md">
                          {(d.confidence * 100).toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {!loading && !error && imageSrc && detections.length === 0 && (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-center space-y-1">
                    <HelpCircle className="w-6 h-6 text-amber-400 mx-auto" />
                    <p className="text-sm font-semibold text-amber-300">Unknown Subject</p>
                    <p className="text-xs text-slate-400">
                      No registered identity matched above {Math.round(confThreshold * 100)}% confidence.
                    </p>
                  </div>
                )}

                {!imageSrc && !error && (
                  <p className="text-xs text-slate-500">Awaiting photo upload or camera capture.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}