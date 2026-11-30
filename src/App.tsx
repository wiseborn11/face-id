import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  ScanFace,
  ShieldCheck,
  AlertTriangle,
  Download,
  RefreshCw,
  Trash2,
  WifiOff,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import { runFaceInference, Detection } from './utils/ultralytics';

const ENDPOINT = import.meta.env.VITE_ULTRALYTICS_ENDPOINT || '';
const API_KEY = import.meta.env.VITE_ULTRALYTICS_API_KEY || '';

export default function App() {
  const [tab, setTab] = useState<'overview' | 'scanner'>('overview');
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [confThreshold, setConfThreshold] = useState<number>(0.35);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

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
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const drawCanvas = (src: string, boxes: Detection[], refW: number, refH: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.src = src;
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      const scaleX = img.naturalWidth / refW;
      const scaleY = img.naturalHeight / refH;

      boxes.forEach((d) => {
        const x = d.box.x1 * scaleX;
        const y = d.box.y1 * scaleY;
        const w = (d.box.x2 - d.box.x1) * scaleX;
        const h = (d.box.y2 - d.box.y1) * scaleY;

        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = Math.max(3, img.naturalWidth * 0.004);
        ctx.strokeRect(x, y, w, h);

        const label = ` (%)`;
        const fontSize = Math.max(16, Math.round(img.naturalWidth * 0.024));
        ctx.font = `bold px sans-serif`;
        const textWidth = ctx.measureText(label).width;
        ctx.fillStyle = '#10b981';
        ctx.fillRect(x, Math.max(0, y - fontSize - 10), textWidth + 16, fontSize + 10);
        ctx.fillStyle = '#020617';
        ctx.fillText(label, x + 8, Math.max(fontSize, y - 6));
      });
    };
  };

  const scanImage = async (srcToUse: string) => {
    setError('');
    setDetections([]);
    if (!ENDPOINT || !API_KEY) {
      setError('Missing VITE_ULTRALYTICS_ENDPOINT or VITE_ULTRALYTICS_API_KEY in Environment Variables.');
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
      setDetections(found);
      drawCanvas(srcToUse, found, width, height);
    } catch (err: any) {
      setError(err?.message || 'Failed to reach inference endpoint.');
    } finally {
      setLoading(false);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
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
              onClick={() => setTab('overview')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition `}
            >
              Overview
            </button>
            <button
              onClick={() => setTab('scanner')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition `}
            >
              Live Scanner
            </button>
          </nav>

          {installPrompt ? (
            <button
              onClick={handleInstall}
              className="flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-3 py-2 rounded-lg transition"
            >
              <Download className="w-3.5 h-3.5" /> Install App
            </button>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" /> Zero Retention
            </span>
          )}
        </div>
      </header>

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
                Upload a photograph or capture a live camera frame to verify registered identities with 1:1 HTML5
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
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={handleFile}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 transition"
                  >
                    <Upload className="w-4 h-4" /> Upload Photo
                  </button>
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 transition"
                  >
                    <Camera className="w-4 h-4" /> Take Picture
                  </button>
                </div>

                {imageSrc && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => scanImage(imageSrc)}
                      disabled={loading}
                      className="bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 transition"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 `} /> Re-Scan
                    </button>
                    <button
                      onClick={() => {
                        setImageSrc(null);
                        setDetections([]);
                        setError('');
                      }}
                      className="bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 p-2 rounded-lg transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="min-h-[380px] rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-center overflow-hidden p-2">
                {imageSrc ? (
                  <canvas ref={canvasRef} className="max-w-full max-h-[540px] rounded-lg object-contain" />
                ) : (
                  <div className="text-center space-y-2 p-8">
                    <ScanFace className="w-10 h-10 text-slate-600 mx-auto" />
                    <p className="text-sm text-slate-400">Upload a photo or capture a camera frame to begin.</p>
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
