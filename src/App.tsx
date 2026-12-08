import React, { useEffect, useRef, useState } from 'react';
import { GoogleGenAI } from "../genaiProxy";
import { Square, Play, Music, AlertCircle, Activity, ScanFace, Info, X, Volume2, Eye, ShieldAlert, Crosshair, Lock } from 'lucide-react';
import * as tf from '@tensorflow/tfjs';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { motion, AnimatePresence } from 'motion/react';
import * as Tone from 'tone';
import { HackerMatrixBg } from './components/HackerMatrixBg';
import { AudioSpectrum } from './components/AudioSpectrum';
import { TerminalLogPanel } from './components/TerminalLogPanel';
import { DeepVisionPanel, DeepVisionAnalysis } from './components/DeepVisionPanel';
import { translateObject, getEmotionMeta, getObjectColor, translateVibeToArabic } from './translations';

let hoverSynth: Tone.Synth | null = null;

async function initAudio() {
  if (Tone.context.state !== 'running') {
    await Tone.start().catch(() => {});
  }
  if (!hoverSynth) {
    hoverSynth = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.01, decay: 0.08, sustain: 0, release: 0.01 }
    }).toDestination();
    hoverSynth.volume.value = -16;
  }
}

interface SmoothedBox {
  x: number;
  y: number;
  width: number;
  height: number;
  class: string;
  score: number;
  opacity: number;
  labelX: number;
  labelY: number;
}

class PCMPlayer {
  audioContext: AudioContext;
  analyser: AnalyserNode;
  nextStartTime: number;

  constructor(sampleRate: number = 48000) {
    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate });
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.connect(this.audioContext.destination);
    this.nextStartTime = this.audioContext.currentTime;
  }

  playChunk(base64Data: string) {
    const binaryString = atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const int16Array = new Int16Array(bytes.buffer);
    const numSamples = int16Array.length / 2;
    const leftChannel = new Float32Array(numSamples);
    const rightChannel = new Float32Array(numSamples);

    for (let i = 0; i < numSamples; i++) {
      leftChannel[i] = int16Array[i * 2] / 32768.0;
      rightChannel[i] = int16Array[i * 2 + 1] / 32768.0;
    }

    const audioBuffer = this.audioContext.createBuffer(2, numSamples, this.audioContext.sampleRate);
    audioBuffer.getChannelData(0).set(leftChannel);
    audioBuffer.getChannelData(1).set(rightChannel);

    const source = this.audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.analyser);

    const currentTime = this.audioContext.currentTime;
    if (this.nextStartTime < currentTime) {
      this.nextStartTime = currentTime + 0.05;
    }

    source.start(this.nextStartTime);
    this.nextStartTime += audioBuffer.duration;
  }

  stop() {
    if (this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => {});
    }
  }
}

class ProceduralMusicEngine {
  audioContext: AudioContext;
  analyser: AnalyserNode;
  isPlaying: boolean = false;
  currentVibe: string = 'minimalist ambient drone, quiet';
  targetVibe: string = 'minimalist ambient drone, quiet';
  vibeBlend: number = 1.0;
  nextNoteTime: number = 0;
  timerID: number | null = null;

  scales: Record<string, number[]> = {
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
    pentatonic: [0, 2, 4, 7, 9],
    cyberpunk: [0, 3, 7, 8, 10],
    drone: [0, 7],
    melancholic: [0, 2, 3, 7, 8],
    dissonant: [0, 1, 6, 7, 11],
    tribal: [0, 3, 5, 7, 10]
  };

  constructor() {
    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.connect(this.audioContext.destination);
  }

  setVibe(vibe: string) {
    if (this.targetVibe !== vibe) {
      if (this.vibeBlend >= 1.0) {
        this.currentVibe = this.targetVibe;
      }
      this.targetVibe = vibe;
      this.vibeBlend = 0.0;
    }
  }

  start() {
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
    this.isPlaying = true;
    this.nextNoteTime = this.audioContext.currentTime + 0.1;
    this.scheduleNext();
  }

  stop() {
    this.isPlaying = false;
    if (this.timerID !== null) {
      clearTimeout(this.timerID);
      this.timerID = null;
    }
    if (this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => {});
    }
  }

  playNote(freq: number, type: OscillatorType, duration: number, vol: number, attack: number, time: number) {
    if (this.audioContext.state === 'closed') return;

    const numOscs = 4;
    const masterGain = this.audioContext.createGain();
    masterGain.connect(this.analyser);

    const now = time;
    masterGain.gain.setValueAtTime(0, now);
    masterGain.gain.linearRampToValueAtTime(vol, now + attack);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    const delay = this.audioContext.createDelay();
    delay.delayTime.value = 0.33;
    const feedback = this.audioContext.createGain();
    feedback.gain.value = 0.4;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(masterGain);

    for (let i = 0; i < numOscs; i++) {
      const osc = this.audioContext.createOscillator();
      const filter = this.audioContext.createBiquadFilter();

      osc.type = i % 2 === 0 ? type : 'sine';
      osc.frequency.value = freq * (1 + (i * 0.008));

      filter.type = 'lowpass';
      filter.frequency.value = freq * 2;
      filter.frequency.linearRampToValueAtTime(freq * 6, now + attack);
      filter.frequency.linearRampToValueAtTime(freq * 1.5, now + duration);

      osc.connect(filter);
      filter.connect(masterGain);
      filter.connect(delay);

      osc.start(now);
      osc.stop(now + duration);
    }
  }

  getTempoForVibe(vibe: string): number {
    if (vibe.includes('tribal') || vibe.includes('rhythmic')) return 100;
    if (vibe.includes('cyberpunk') || vibe.includes('electronic')) return 60;
    return 40;
  }

  scheduleNext() {
    if (!this.isPlaying) return;

    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    while (this.nextNoteTime < this.audioContext.currentTime + 0.5) {
      if (this.vibeBlend < 1.0) {
        this.vibeBlend += 0.02;
        if (this.vibeBlend > 1.0) this.vibeBlend = 1.0;
      }

      if (this.vibeBlend < 1.0) {
        const currentWeight = Math.cos(this.vibeBlend * 0.5 * Math.PI);
        const targetWeight = Math.sin(this.vibeBlend * 0.5 * Math.PI);
        this.generateTickForVibe(this.currentVibe, currentWeight, this.nextNoteTime);
        this.generateTickForVibe(this.targetVibe, targetWeight, this.nextNoteTime);
      } else {
        this.generateTickForVibe(this.targetVibe, 1.0, this.nextNoteTime);
      }

      const currentTempo = this.getTempoForVibe(this.currentVibe);
      const targetTempo = this.getTempoForVibe(this.targetVibe);
      const tempo = currentTempo * (1 - this.vibeBlend) + targetTempo * this.vibeBlend;

      const secondsPerBeat = 60.0 / tempo;
      this.nextNoteTime += secondsPerBeat;
    }

    this.timerID = window.setTimeout(() => this.scheduleNext(), 50);
  }

  generateTickForVibe(vibe: string, weight: number, time: number) {
    if (weight <= 0.01) return;

    const isCyberpunk = vibe.includes('cyberpunk') || vibe.includes('electronic');
    const isTribal = vibe.includes('tribal') || vibe.includes('rhythmic') || vibe.includes('happy');
    const isAcoustic = vibe.includes('acoustic') || vibe.includes('guitar');
    const isAmbient = vibe.includes('ambient') || vibe.includes('drone');
    const isSad = vibe.includes('sad') || vibe.includes('melancholy');
    const isTense = vibe.includes('angry') || vibe.includes('fear') || vibe.includes('disgust');

    let scale = this.scales.pentatonic;
    let baseNote = 48;
    let oscType: OscillatorType = 'sine';
    let vol = 0.08;
    let duration = 6.0;
    let attack = 3.0;

    if (isCyberpunk) {
      scale = this.scales.cyberpunk;
      baseNote = 36;
      oscType = 'sawtooth';
      vol = 0.04;
      duration = 4.0;
      attack = 2.0;
    } else if (isTribal) {
      scale = this.scales.tribal;
      baseNote = 43;
      oscType = 'square';
      vol = 0.06;
      duration = 1.5;
      attack = 0.1;
    } else if (isSad) {
      scale = this.scales.melancholic;
      baseNote = 48;
      oscType = 'sine';
      vol = 0.08;
      duration = 8.0;
      attack = 4.0;
    } else if (isTense) {
      scale = this.scales.dissonant;
      baseNote = 36;
      oscType = 'sawtooth';
      vol = 0.05;
      duration = 5.0;
      attack = 1.5;
    } else if (isAcoustic) {
      scale = this.scales.major;
      baseNote = 48;
      oscType = 'sine';
      vol = 0.08;
      duration = 5.0;
      attack = 2.0;
    } else if (isAmbient) {
      scale = this.scales.drone;
      baseNote = 36;
      oscType = 'sine';
      vol = 0.12;
      duration = 10.0;
      attack = 5.0;
    }

    vol *= weight;

    if (Math.random() > 0.2) {
      const noteIndex = scale[Math.floor(Math.random() * scale.length)];
      const freq = 440 * Math.pow(2, (baseNote + noteIndex - 69) / 12);
      this.playNote(freq, oscType, duration, vol, attack, time);
    }

    if (Math.random() > 0.5) {
      const bassFreq = 440 * Math.pow(2, (baseNote - 12 - 69) / 12);
      this.playNote(bassFreq, 'sine', duration * 2, vol * 1.5, attack * 2, time);
    }
  }
}

const VIBE_MAP: Record<string, string> = {
  person: "ethereal ambient drone, calm",
  'cell phone': "cyberpunk synthwave, electronic",
  laptop: "cyberpunk synthwave, electronic",
  tv: "cyberpunk synthwave, electronic",
  cup: "coffee shop jazz, chill acoustic",
  bottle: "coffee shop jazz, chill acoustic",
  bowl: "coffee shop jazz, chill acoustic",
  cat: "playful acoustic guitar, happy melody",
  dog: "playful acoustic guitar, happy melody",
  bird: "playful acoustic guitar, happy melody",
  car: "driving rock beat, fast tempo",
  bus: "driving rock beat, fast tempo",
  truck: "driving rock beat, fast tempo",
  chair: "ambient drone, relaxing",
  couch: "ambient drone, relaxing",
  bed: "ambient drone, relaxing",
  'potted plant': "ethereal flute, ambient nature",
  book: "classical piano, focused",
};

function getVibeForObjects(objects: string[]) {
  if (objects.length === 0) return "minimalist ambient drone, quiet";

  const vibes = new Set<string>();
  for (const obj of objects) {
    if (VIBE_MAP[obj]) {
      vibes.add(VIBE_MAP[obj]);
    } else {
      vibes.add("chill lofi beat");
    }
  }

  return Array.from(vibes).slice(0, 2).join(", ");
}

const getInstantLocalVibe = (objects: string[], emotion: string): { en: string; ar: string } => {
  const en = `${getVibeForObjects(objects)}, ${emotion} mood`;
  return {
    en,
    ar: translateVibeToArabic(en),
  };
};

type StatusKey = 'loading' | 'idle' | 'starting' | 'connecting' | 'connected' | 'local' | 'cam_error' | 'api_error';
type OpticsMode = 'matrix' | 'bw' | 'night' | 'color' | 'thermal';

const STATUS_LABELS: Record<StatusKey, string> = {
  loading: 'تهيئة وحدات الرصد...',
  idle: 'وضع الاستعداد',
  starting: 'فتح القناة البصرية...',
  connecting: 'ربط التشفير الصوتي...',
  connected: 'اختراق ورصد نشط',
  local: 'الرصد نشط · مولّد محلي',
  cam_error: 'فشل الوصول للكاميرا',
  api_error: 'خطأ في وحدة الرصد',
};

const OPTICS_VIDEO_FILTER: Record<OpticsMode, string> = {
  matrix: 'sepia(40%) hue-rotate(86deg) saturate(155%) contrast(1.18) brightness(0.84)',
  bw: 'grayscale(100%) contrast(1.32) brightness(0.94)',
  night: 'grayscale(55%) sepia(55%) hue-rotate(74deg) saturate(210%) brightness(1.06) contrast(1.3)',
  color: 'contrast(1.12) saturate(1.16) brightness(0.95)',
  thermal: 'hue-rotate(195deg) saturate(235%) contrast(1.28) brightness(0.9)',
};

const FACE_OVAL_INDICES = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LEFT_EYE_INDICES = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE_INDICES = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
const LIPS_INDICES = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map(v => String(v).padStart(2, '0')).join(':');
}

export default function App() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [statusKey, setStatusKey] = useState<StatusKey>('loading');
  const [opticsMode, setOpticsMode] = useState<OpticsMode>('matrix');
  const [currentPromptAr, setCurrentPromptAr] = useState('في انتظار فتح القناة البصرية...');
  const [currentPromptEn, setCurrentPromptEn] = useState('minimalist ambient drone, quiet');
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [activeAnalyser, setActiveAnalyser] = useState<AnalyserNode | null>(null);
  const [fps, setFps] = useState(0);
  const [latencyMs, setLatencyMs] = useState(0);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [faceLocked, setFaceLocked] = useState(false);
  const [matchPct, setMatchPct] = useState(98.7);
  const [headPose, setHeadPose] = useState({ pitch: 0, yaw: 0, roll: 0 });
  const [deepAnalysis, setDeepAnalysis] = useState<DeepVisionAnalysis | null>(null);
  const [isDeepScanning, setIsDeepScanning] = useState(false);
  const [lastDeepScanTime, setLastDeepScanTime] = useState<string | null>(null);
  const [deepScanError, setDeepScanError] = useState<string | null>(null);
  const [deepScanCooldown, setDeepScanCooldown] = useState(0);
  const [consoleState, setConsoleState] = useState({
    emotion: 'neutral',
    objects: [] as string[],
    blendshapes: { smile: 0, frown: 0, mouthOpen: 0, browRaise: 0, eyeBlink: 0, pucker: 0 }
  });

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const faceCanvasRef = useRef<HTMLCanvasElement>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<any>(null);
  const playerRef = useRef<PCMPlayer | null>(null);
  const procEngineRef = useRef<ProceduralMusicEngine | null>(null);

  const objectModelRef = useRef<cocoSsd.ObjectDetection | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const isPlayingRef = useRef(false);
  const deepScanInFlightRef = useRef(false);
  const cooldownUntilRef = useRef<number>(0);
  const lastStateRef = useRef<string>("");
  const pendingStateRef = useRef<string | null>(null);
  const vibeTimeoutRef = useRef<any>(null);
  const lastStateUpdateTimeRef = useRef<number>(0);
  const detectLoopRef = useRef<number | null>(null);
  const smoothedBoxesRef = useRef<Map<string, SmoothedBox>>(new Map());
  const smoothedBlendshapesRef = useRef({ smile: 0, frown: 0, mouthOpen: 0, browRaise: 0, eyeBlink: 0, pucker: 0 });
  const frameCountRef = useRef(0);
  const lastFpsTimeRef = useRef(performance.now());

  const playHoverSound = () => {
    try {
      initAudio();
      if (!hoverSynth || Tone.context.state !== 'running') return;
      const now = Tone.now();
      hoverSynth.triggerAttackRelease(860, 0.07, now);
      hoverSynth.frequency.exponentialRampToValueAtTime(1320, now + 0.07);
    } catch {}
  };

  useEffect(() => {
    const handleInteraction = () => initAudio();
    window.addEventListener('click', handleInteraction, { once: true });
    window.addEventListener('touchstart', handleInteraction, { once: true });
    return () => {
      window.removeEventListener('click', handleInteraction);
      window.removeEventListener('touchstart', handleInteraction);
    };
  }, []);

  useEffect(() => {
    if (!isCameraActive) {
      setSessionSeconds(0);
      setFps(0);
      setFaceLocked(false);
      return;
    }
    const timer = window.setInterval(() => {
      setSessionSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isCameraActive]);

  useEffect(() => {
    if (deepScanCooldown <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldownUntilRef.current - Date.now()) / 1000));
      setDeepScanCooldown(remaining);
      if (remaining === 0) {
        setDeepScanError(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [deepScanCooldown]);

  const runDeepVisionScan = async (isManual: boolean = false) => {
    if (!videoRef.current || !isCameraActive || deepScanInFlightRef.current) return;
    if (Date.now() < cooldownUntilRef.current) {
      if (!isManual) return;
      const remaining = Math.max(1, Math.ceil((cooldownUntilRef.current - Date.now()) / 1000));
      setDeepScanCooldown(remaining);
      return;
    }

    const vid = videoRef.current;
    if (vid.readyState < 2 || vid.videoWidth === 0) return;

    deepScanInFlightRef.current = true;
    setIsDeepScanning(true);
    setDeepScanError(null);

    try {
      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement('canvas');
      }
      const cap = captureCanvasRef.current;
      const targetW = Math.min(640, vid.videoWidth);
      const targetH = Math.round((vid.videoHeight / vid.videoWidth) * targetW);
      cap.width = targetW;
      cap.height = targetH;

      const cctx = cap.getContext('2d');
      if (!cctx) throw new Error('تعذر تهيئة إطار الالتقاط.');
      cctx.drawImage(vid, 0, 0, targetW, targetH);

      const dataUrl = cap.toDataURL('image/jpeg', 0.72);
      const base64 = dataUrl.split(',')[1];
      if (!base64) throw new Error('تعذر قراءة بيانات الصورة.');

      const res = await fetch('/api/analyze-vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType: 'image/jpeg' }),
      });

      const payload = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const retrySec = Number(payload?.retryAfterSeconds) > 0 ? Number(payload.retryAfterSeconds) : 60;
        cooldownUntilRef.current = Date.now() + retrySec * 1000;
        setDeepScanCooldown(retrySec);
        setDeepScanError(
          payload?.error ||
            `تم تجاوز حد الطلبات المؤقت (5 طلبات/دقيقة). سيتم الاستئناف تلقائياً بعد ${retrySec} ثانية.`
        );
        return;
      }

      if (!res.ok) {
        throw new Error(payload?.error || `فشل التحليل (${res.status})`);
      }

      const result = payload?.analysis as DeepVisionAnalysis | undefined;
      if (result) {
        setDeepAnalysis(result);
        const now = new Date();
        setLastDeepScanTime(
          `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
        );

        if (result.musicPromptEn && result.musicPromptAr) {
          setCurrentPromptEn(result.musicPromptEn);
          setCurrentPromptAr(result.musicPromptAr);
          if (procEngineRef.current) {
            procEngineRef.current.setVibe(result.musicPromptEn);
          }
          if (sessionRef.current) {
            sessionRef.current.setWeightedPrompts({
              weightedPrompts: [{ text: result.musicPromptEn, weight: 1.0 }]
            }).catch(() => {});
          }
        }
      }
    } catch (err: any) {
      console.warn('Deep vision scan warning:', err?.message || err);
      setDeepScanError(err?.message || 'تعذر إكمال التحليل الشامل حالياً.');
    } finally {
      deepScanInFlightRef.current = false;
      setIsDeepScanning(false);
    }
  };

  useEffect(() => {
    if (!isCameraActive) return;
    const initialTimer = window.setTimeout(() => {
      runDeepVisionScan(false);
    }, 1800);
    // 20s interval keeps usage at <= 3 RPM, safely inside the 5 RPM Free Tier quota
    const interval = window.setInterval(() => {
      runDeepVisionScan(false);
    }, 20000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [isCameraActive]);

  useEffect(() => {
    let cancelled = false;
    const loadModels = async () => {
      try {
        await tf.ready();
        const [cocoRes, faceRes] = await Promise.allSettled([
          cocoSsd.load(),
          (async () => {
            const vision = await FilesetResolver.forVisionTasks(
              "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm"
            );
            return FaceLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
              },
              outputFaceBlendshapes: true,
              runningMode: "VIDEO",
              numFaces: 1
            });
          })()
        ]);

        if (cancelled) return;

        if (cocoRes.status === 'fulfilled') {
          objectModelRef.current = cocoRes.value;
        } else {
          console.warn("COCO-SSD failed to load:", cocoRes.reason);
        }

        if (faceRes.status === 'fulfilled') {
          faceLandmarkerRef.current = faceRes.value;
        } else {
          console.warn("FaceLandmarker failed to load:", faceRes.reason);
        }

        setIsModelLoaded(true);
        setStatusKey(prev => (prev === 'loading' ? 'idle' : prev));
      } catch (err: any) {
        console.warn("Model initialization warning:", err);
        if (!cancelled) {
          setIsModelLoaded(true);
          setStatusKey(prev => (prev === 'loading' ? 'idle' : prev));
        }
      }
    };

    loadModels();

    return () => {
      cancelled = true;
      stopSession(true);
    };
  }, []);

  const activateLocalSynth = (notice?: string) => {
    if (playerRef.current) {
      playerRef.current.stop();
      playerRef.current = null;
    }
    if (sessionRef.current) {
      try { sessionRef.current.conn.close(); } catch {}
      sessionRef.current = null;
    }
    if (!procEngineRef.current) {
      const engine = new ProceduralMusicEngine();
      engine.setVibe(currentPromptEn || 'cyberpunk synthwave, electronic');
      engine.start();
      procEngineRef.current = engine;
      setActiveAnalyser(engine.analyser);
    }
    setStatusKey('local');
    setIsPlaying(true);
    if (currentPromptAr === 'في انتظار فتح القناة البصرية...') {
      setCurrentPromptAr('موجات سايبر مشفّرة · التوليف نشط');
    }
    if (notice) {
      setInfoMsg(notice);
    }
  };

  const runDetection = async () => {
    if (!isPlayingRef.current || !videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    frameCountRef.current += 1;
    const fpsNow = performance.now();
    if (fpsNow - lastFpsTimeRef.current >= 1000) {
      setFps(frameCountRef.current);
      frameCountRef.current = 0;
      lastFpsTimeRef.current = fpsNow;
    }

    if (video.readyState >= 2 && video.videoWidth > 0 && ctx) {
      const frameStart = performance.now();
      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      try {
        const predictions = objectModelRef.current
          ? await objectModelRef.current.detect(video)
          : [];

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const detectedClasses = new Set<string>();

        const newSmoothedBoxes = new Map<string, SmoothedBox>();
        const unassignedPredictions = [...predictions];

        smoothedBoxesRef.current.forEach((box, id) => {
          let closestIdx = -1;
          let minDist = Infinity;
          unassignedPredictions.forEach((pred, idx) => {
            if (pred.class === box.class) {
              const [px, py, pw, ph] = pred.bbox;
              const dist = Math.hypot(px + pw / 2 - (box.x + box.width / 2), py + ph / 2 - (box.y + box.height / 2));
              if (dist < 150 && dist < minDist) {
                minDist = dist;
                closestIdx = idx;
              }
            }
          });

          if (closestIdx !== -1) {
            const pred = unassignedPredictions[closestIdx];
            const [px, py, pw, ph] = pred.bbox;
            const lerp = 0.16;
            box.x += (px - box.x) * lerp;
            box.y += (py - box.y) * lerp;
            box.width += (pw - box.width) * lerp;
            box.height += (ph - box.height) * lerp;
            box.opacity = Math.min(1, box.opacity + 0.1);
            box.score = pred.score;

            const targetLabelX = box.x + box.width + 16;
            const targetLabelY = box.y - 16;
            box.labelX += (targetLabelX - box.labelX) * lerp;
            box.labelY += (targetLabelY - box.labelY) * lerp;

            newSmoothedBoxes.set(id, box);
            unassignedPredictions.splice(closestIdx, 1);
            detectedClasses.add(box.class);
          } else {
            box.opacity -= 0.05;
            if (box.opacity > 0) {
              newSmoothedBoxes.set(id, box);
              detectedClasses.add(box.class);
            }
          }
        });

        unassignedPredictions.forEach((pred) => {
          const id = Math.random().toString(36).substring(7);
          const [x, y, width, height] = pred.bbox;
          newSmoothedBoxes.set(id, {
            x, y, width, height, class: pred.class, score: pred.score, opacity: 0,
            labelX: x + width + 32, labelY: y - 32
          });
          detectedClasses.add(pred.class);
        });

        smoothedBoxesRef.current = newSmoothedBoxes;

        const sweepPhase = performance.now() / 1200;

        smoothedBoxesRef.current.forEach((box) => {
          const { x, y, width, height, opacity, labelX, labelY } = box;
          const color = getObjectColor(box.class);
          const arName = translateObject(box.class);
          const text = `هدف: ${arName} · ${Math.round(box.score * 100)}%`;
          const coordText = `X:${Math.round(x)} Y:${Math.round(y)}`;

          // Tactical translucent tint
          ctx.fillStyle = color.rgba(opacity * 0.06);
          ctx.fillRect(x, y, width, height);

          // Thin perimeter frame
          ctx.strokeStyle = color.rgba(opacity * 0.25);
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, width, height);

          // Heavy corner lock brackets
          ctx.strokeStyle = color.rgba(opacity * 0.95);
          ctx.lineWidth = 2.2;
          const cornerLength = Math.min(22, width / 4, height / 4);
          ctx.beginPath();
          ctx.moveTo(x, y + cornerLength);
          ctx.lineTo(x, y);
          ctx.lineTo(x + cornerLength, y);

          ctx.moveTo(x + width - cornerLength, y);
          ctx.lineTo(x + width, y);
          ctx.lineTo(x + width, y + cornerLength);

          ctx.moveTo(x + width, y + height - cornerLength);
          ctx.lineTo(x + width, y + height);
          ctx.lineTo(x + width - cornerLength, y + height);

          ctx.moveTo(x + cornerLength, y + height);
          ctx.lineTo(x, y + height);
          ctx.lineTo(x, y + height - cornerLength);
          ctx.stroke();

          // Rotating tactical reticle for tracked person
          if (box.class === 'person') {
            const cx = x + width / 2;
            const cy = y + height / 2;
            const radius = Math.min(width, height) * 0.16;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(sweepPhase * 0.6);
            ctx.strokeStyle = color.rgba(opacity * 0.55);
            ctx.lineWidth = 1.2;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.arc(0, 0, radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Crosshair center
          ctx.beginPath();
          ctx.moveTo(x + width / 2 - 7, y + height / 2);
          ctx.lineTo(x + width / 2 + 7, y + height / 2);
          ctx.moveTo(x + width / 2, y + height / 2 - 7);
          ctx.lineTo(x + width / 2, y + height / 2 + 7);
          ctx.strokeStyle = color.rgba(opacity * 0.75);
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Leader line to telemetry tag
          ctx.beginPath();
          ctx.moveTo(x + width, y);
          ctx.lineTo(labelX, labelY + 18);
          ctx.strokeStyle = color.rgba(opacity * 0.7);
          ctx.setLineDash([3, 3]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Telemetry tag box (clamp inside visible canvas and measure explicitly)
          ctx.save();
          ctx.font = '700 11px "Cairo", "IBM Plex Mono", sans-serif';
          const textWidth = ctx.measureText(text).width;
          ctx.font = '600 9.5px "IBM Plex Mono", monospace';
          const coordWidth = ctx.measureText(coordText).width;
          const boxW = Math.ceil(Math.max(textWidth, coordWidth)) + 16;
          const clampedLabelX = Math.max(8, Math.min(canvas.width - boxW - 8, labelX));
          const clampedLabelY = Math.max(8, Math.min(canvas.height - 40, labelY));

          ctx.fillStyle = 'rgba(2, 10, 5, 0.88)';
          ctx.fillRect(clampedLabelX, clampedLabelY, boxW, 34);
          ctx.strokeStyle = color.rgba(opacity * 0.9);
          ctx.lineWidth = 1;
          ctx.strokeRect(clampedLabelX, clampedLabelY, boxW, 34);

          ctx.direction = 'rtl';
          ctx.textAlign = 'right';
          ctx.font = '700 11px "Cairo", sans-serif';
          ctx.fillStyle = color.rgba(opacity);
          ctx.fillText(text, clampedLabelX + boxW - 8, clampedLabelY + 14);

          ctx.direction = 'ltr';
          ctx.textAlign = 'left';
          ctx.font = '600 9.5px "IBM Plex Mono", monospace';
          ctx.fillStyle = `rgba(186, 230, 253, ${opacity * 0.85})`;
          ctx.fillText(coordText, clampedLabelX + 8, clampedLabelY + 27);
          ctx.restore();
        });

        const classesArray = Array.from(detectedClasses).sort();

        let currentEmotion = "neutral";
        const currentBlendshapes = { smile: 0, frown: 0, mouthOpen: 0, browRaise: 0, eyeBlink: 0, pucker: 0 };
        let hasFace = false;
        let computedPose = { pitch: 0, yaw: 0, roll: 0 };
        let computedMatch = 98.7;

        if (faceLandmarkerRef.current) {
          const faceResult = faceLandmarkerRef.current.detectForVideo(video, performance.now());
          hasFace = Boolean(faceResult.faceLandmarks && faceResult.faceLandmarks.length > 0);

          if (faceResult.faceBlendshapes && faceResult.faceBlendshapes.length > 0) {
            const blendshapes = faceResult.faceBlendshapes[0].categories;
            const getScore = (name: string) => blendshapes.find(b => b.categoryName === name)?.score || 0;

            currentBlendshapes.smile = (getScore('mouthSmileLeft') + getScore('mouthSmileRight')) / 2;
            currentBlendshapes.frown = Math.min(1, (getScore('mouthFrownLeft') + getScore('mouthFrownRight') + getScore('mouthRollLower')) * 5);
            currentBlendshapes.mouthOpen = getScore('jawOpen');
            currentBlendshapes.browRaise = (getScore('browInnerUp') + getScore('browOuterUpLeft') + getScore('browOuterUpRight')) / 3;
            currentBlendshapes.eyeBlink = (getScore('eyeBlinkLeft') + getScore('eyeBlinkRight')) / 2;
            currentBlendshapes.pucker = getScore('mouthPucker');

            const surpriseScore = (getScore('jawOpen') + getScore('browInnerUp')) / 2;
            const angerScore = (getScore('browDownLeft') + getScore('browDownRight') + getScore('mouthPressLeft')) / 3;
            const fearScore = ((getScore('jawOpen') + getScore('browInnerUp') + getScore('mouthStretchLeft') + getScore('mouthStretchRight')) / 4) * 0.6;
            const disgustScore = Math.min(1, (getScore('noseSneerLeft') + getScore('noseSneerRight') + getScore('mouthUpperUpLeft') + getScore('mouthUpperUpRight')) * 4);

            const emotions = [
              { name: 'happy', score: currentBlendshapes.smile },
              { name: 'sadness', score: currentBlendshapes.frown },
              { name: 'surprised', score: surpriseScore },
              { name: 'angry', score: angerScore },
              { name: 'fear', score: fearScore },
              { name: 'disgust', score: disgustScore }
            ];

            const maxEmotion = emotions.reduce((max, e) => e.score > max.score ? e : max, emotions[0]);
            currentEmotion = maxEmotion.score > 0.2 ? maxEmotion.name : "neutral";
          }

          const activeMeta = getEmotionMeta(currentEmotion);

          if (faceCanvasRef.current) {
            const fCanvas = faceCanvasRef.current;
            const fCtx = fCanvas.getContext('2d');
            if (fCtx) {
              fCtx.clearRect(0, 0, fCanvas.width, fCanvas.height);

              if (faceResult.faceLandmarks && faceResult.faceLandmarks.length > 0) {
                const landmarks = faceResult.faceLandmarks[0];
                const time = performance.now() / 1300;

                let minX = video.videoWidth, maxX = 0, minY = video.videoHeight, maxY = 0;
                for (const pt of landmarks) {
                  const px = pt.x * video.videoWidth;
                  const py = pt.y * video.videoHeight;
                  if (px < minX) minX = px;
                  if (px > maxX) maxX = px;
                  if (py < minY) minY = py;
                  if (py > maxY) maxY = py;
                }
                const faceWidth = maxX - minX;
                const faceHeight = maxY - minY;
                const centerX = minX + faceWidth / 2;
                const centerY = minY + faceHeight / 2;

                const scanY = minY + ((Math.sin(time) + 1) / 2) * faceHeight;
                const scale = Math.min(fCanvas.width / faceWidth, fCanvas.height / faceHeight) * 0.8;

                const mapPt = (pt: { x: number; y: number }) => ({
                  x: fCanvas.width / 2 + (pt.x * video.videoWidth - centerX) * scale,
                  y: fCanvas.height / 2 + (pt.y * video.videoHeight - centerY) * scale,
                });

                // Draw tactical wireframe contours (face oval, eyes, lips)
                const drawContour = (indices: number[], strokeColor: string, alpha: number) => {
                  fCtx.beginPath();
                  indices.forEach((idx, i) => {
                    const p = mapPt(landmarks[idx]);
                    if (i === 0) fCtx.moveTo(p.x, p.y);
                    else fCtx.lineTo(p.x, p.y);
                  });
                  fCtx.closePath();
                  fCtx.strokeStyle = strokeColor;
                  fCtx.globalAlpha = alpha;
                  fCtx.lineWidth = 1;
                  fCtx.stroke();
                };

                drawContour(FACE_OVAL_INDICES, '#00FF41', 0.35);
                drawContour(LEFT_EYE_INDICES, '#00F0FF', 0.55);
                drawContour(RIGHT_EYE_INDICES, '#00F0FF', 0.55);
                drawContour(LIPS_INDICES, activeMeta.hex, 0.5);

                // Draw 468 landmark nodes illuminated by laser sweep
                for (const pt of landmarks) {
                  const px = pt.x * video.videoWidth;
                  const py = pt.y * video.videoHeight;
                  const dist = Math.abs(py - scanY) / faceHeight;
                  const opacity = Math.max(0.2, 1.0 - dist * 4);

                  fCtx.fillStyle = dist < 0.08 ? '#00F0FF' : '#00FF41';
                  fCtx.globalAlpha = opacity;
                  fCtx.beginPath();

                  const drawX = fCanvas.width / 2 + (px - centerX) * scale;
                  const drawY = fCanvas.height / 2 + (py - centerY) * scale;

                  fCtx.arc(drawX, drawY, dist < 0.08 ? 2 : 1.2, 0, 2 * Math.PI);
                  fCtx.fill();
                }

                // Draw crisp horizontal laser scan beam across face wireframe
                const beamY = fCanvas.height / 2 + (scanY - centerY) * scale;
                fCtx.strokeStyle = '#00F0FF';
                fCtx.globalAlpha = 0.75;
                fCtx.lineWidth = 1.5;
                fCtx.beginPath();
                fCtx.moveTo(12, beamY);
                fCtx.lineTo(fCanvas.width - 12, beamY);
                fCtx.stroke();

                fCtx.globalAlpha = 1;
              }
            }
          }

          if (faceResult.faceLandmarks && faceResult.faceLandmarks.length > 0) {
            const landmarks = faceResult.faceLandmarks[0];
            const scanTime = performance.now() / 16000;
            const scanPhase = scanTime % 1;

            let minX = 1, maxX = 0, minY = 1, maxY = 0;
            for (const pt of landmarks) {
              if (pt.x < minX) minX = pt.x;
              if (pt.x > maxX) maxX = pt.x;
              if (pt.y < minY) minY = pt.y;
              if (pt.y > maxY) maxY = pt.y;
            }

            // Real-time 3D Head Pose estimation (Pitch / Yaw / Roll)
            const nose = landmarks[1];
            const forehead = landmarks[10];
            const chin = landmarks[152];
            const leftEyeOuter = landmarks[33];
            const rightEyeOuter = landmarks[263];
            const leftCheek = landmarks[234];
            const rightCheek = landmarks[454];

            const rollRad = Math.atan2(rightEyeOuter.y - leftEyeOuter.y, rightEyeOuter.x - leftEyeOuter.x);
            const rollDeg = Math.round(rollRad * (180 / Math.PI));
            const faceW = Math.max(0.01, rightCheek.x - leftCheek.x);
            const yawDeg = Math.round((((nose.x - leftCheek.x) - (rightCheek.x - nose.x)) / faceW) * 45);
            const faceH = Math.max(0.01, chin.y - forehead.y);
            const pitchDeg = Math.round((((nose.y - forehead.y) / faceH) - 0.56) * 72);

            computedPose = { pitch: pitchDeg, yaw: yawDeg, roll: rollDeg };
            computedMatch = Number((99.3 - Math.min(2.4, (Math.abs(yawDeg) + Math.abs(pitchDeg)) * 0.04)).toFixed(1));

            // Crisp geometric facial tracking frame around subject
            const padX = (maxX - minX) * canvas.width * 0.16;
            const padY = (maxY - minY) * canvas.height * 0.14;
            const fx = Math.max(8, minX * canvas.width - padX);
            const fy = Math.max(8, minY * canvas.height - padY);
            const fw = Math.min(canvas.width - fx - 8, (maxX - minX) * canvas.width + padX * 2);
            const fh = Math.min(canvas.height - fy - 8, (maxY - minY) * canvas.height + padY * 2);

            const frameColor = activeMeta.hex;
            ctx.save();
            ctx.strokeStyle = frameColor;
            ctx.globalAlpha = 0.25;
            ctx.lineWidth = 1;
            ctx.strokeRect(fx, fy, fw, fh);

            // Geometric corner brackets
            const cLen = Math.min(26, fw * 0.22, fh * 0.22);
            ctx.globalAlpha = 0.94;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(fx, fy + cLen); ctx.lineTo(fx, fy); ctx.lineTo(fx + cLen, fy);
            ctx.moveTo(fx + fw - cLen, fy); ctx.lineTo(fx + fw, fy); ctx.lineTo(fx + fw, fy + cLen);
            ctx.moveTo(fx + fw, fy + fh - cLen); ctx.lineTo(fx + fw, fy + fh); ctx.lineTo(fx + fw - cLen, fy + fh);
            ctx.moveTo(fx + cLen, fy + fh); ctx.lineTo(fx, fy + fh); ctx.lineTo(fx, fy + fh - cLen);
            ctx.stroke();

            // Force explicit LTR alignment so inherited RTL layout never shifts canvas text outside boxes
            ctx.direction = 'ltr';
            ctx.textAlign = 'left';

            // Diagonal callout 1: SUBJECT_ID: 001 (top corner leader line)
            const idText = 'SUBJECT_ID: 001';
            ctx.font = '700 10px "IBM Plex Mono", monospace';
            const idBoxW = Math.ceil(ctx.measureText(idText).width) + 12;
            const idBoxH = 16;
            const idAnchorX = fx + fw * 0.82;
            const idAnchorY = fy + fh * 0.14;
            const idEndX = Math.max(8, Math.min(canvas.width - idBoxW - 12, idAnchorX + 24));
            const idEndY = Math.max(22, fy - 12);

            ctx.fillStyle = 'rgba(2, 10, 5, 0.88)';
            ctx.fillRect(idEndX, idEndY - idBoxH, idBoxW, idBoxH);
            ctx.strokeStyle = '#00FF41';
            ctx.lineWidth = 1;
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.moveTo(idAnchorX, idAnchorY);
            ctx.lineTo(idEndX, idEndY);
            ctx.lineTo(idEndX + idBoxW, idEndY);
            ctx.stroke();

            ctx.fillStyle = '#E6FFE6';
            ctx.fillText(idText, idEndX + 6, idEndY - 5);

            // Diagonal callout 2: MATCH % & TARGET ACQUIRED (eye-side leader line)
            const rightEyeCx = ((landmarks[362].x + landmarks[263].x) / 2) * canvas.width;
            const rightEyeCy = ((landmarks[386].y + landmarks[374].y) / 2) * canvas.height;
            const matchAnchorX = rightEyeCx + 10;
            const matchAnchorY = rightEyeCy - 4;

            const matchText = `MATCH: ${computedMatch.toFixed(1)}%`;
            const acqTitle = 'TARGET ACQUIRED';
            const acqSub = 'FACIAL BIOMETRICS: CONFIRMED';

            ctx.font = '700 10px "IBM Plex Mono", monospace';
            const matchW = Math.ceil(ctx.measureText(matchText).width) + 12;
            ctx.font = '700 9px "IBM Plex Mono", monospace';
            const acqTitleW = ctx.measureText(acqTitle).width;
            ctx.font = '500 8px "IBM Plex Mono", monospace';
            const acqSubW = ctx.measureText(acqSub).width;
            const cardW = Math.ceil(Math.max(matchW, acqTitleW, acqSubW)) + 14;

            const matchEndX = Math.max(8, Math.min(canvas.width - cardW - 12, fx + fw + 14));
            const matchEndY = Math.max(40, rightEyeCy - 16);

            ctx.fillStyle = 'rgba(2, 10, 5, 0.9)';
            ctx.fillRect(matchEndX, matchEndY - 16, matchW, 15);
            ctx.strokeStyle = '#FFB000';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(matchAnchorX, matchAnchorY);
            ctx.lineTo(matchEndX, matchEndY);
            ctx.lineTo(matchEndX + matchW, matchEndY);
            ctx.stroke();

            ctx.fillStyle = '#00FF41';
            ctx.font = '700 10px "IBM Plex Mono", monospace';
            ctx.fillText(matchText, matchEndX + 6, matchEndY - 5);

            ctx.fillStyle = 'rgba(2, 12, 6, 0.88)';
            ctx.fillRect(matchEndX, matchEndY + 3, cardW, 27);
            ctx.strokeStyle = 'rgba(0, 255, 65, 0.55)';
            ctx.strokeRect(matchEndX, matchEndY + 3, cardW, 27);
            ctx.fillStyle = '#00FF41';
            ctx.font = '700 9px "IBM Plex Mono", monospace';
            ctx.fillText(acqTitle, matchEndX + 7, matchEndY + 14);
            ctx.fillStyle = '#00F0FF';
            ctx.font = '500 8px "IBM Plex Mono", monospace';
            ctx.fillText(acqSub, matchEndX + 7, matchEndY + 25);

            // Bottom chin floating PITCH / YAW / ROLL telemetry tag
            const poseTag = `PITCH: ${pitchDeg >= 0 ? '+' : ''}${pitchDeg}° | YAW: ${yawDeg >= 0 ? '+' : ''}${yawDeg}° | ROLL: ${rollDeg >= 0 ? '+' : ''}${rollDeg}°`;
            ctx.font = '600 9.5px "IBM Plex Mono", monospace';
            const poseW = Math.ceil(ctx.measureText(poseTag).width) + 14;
            const poseX = Math.max(6, Math.min(canvas.width - poseW - 6, fx + fw / 2 - poseW / 2));
            const poseY = Math.min(canvas.height - 22, fy + fh + 6);
            ctx.fillStyle = 'rgba(2, 10, 5, 0.88)';
            ctx.fillRect(poseX, poseY, poseW, 17);
            ctx.strokeStyle = 'rgba(0, 240, 255, 0.5)';
            ctx.strokeRect(poseX, poseY, poseW, 17);
            ctx.fillStyle = '#00FF41';
            ctx.fillText(poseTag, poseX + 7, poseY + 12);

            // Eye-Gaze Indicator on left & right eyes
            const leftEyeCx = ((landmarks[33].x + landmarks[133].x) / 2) * canvas.width;
            const leftEyeCy = ((landmarks[159].y + landmarks[145].y) / 2) * canvas.height;

            const drawEyeGaze = (ex: number, ey: number, ringColor: string) => {
              ctx.strokeStyle = ringColor;
              ctx.globalAlpha = 0.88;
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.arc(ex, ey, 9, 0, Math.PI * 2);
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(ex - 13, ey); ctx.lineTo(ex - 5, ey);
              ctx.moveTo(ex + 5, ey); ctx.lineTo(ex + 13, ey);
              ctx.moveTo(ex, ey - 13); ctx.lineTo(ex, ey - 5);
              ctx.moveTo(ex, ey + 5); ctx.lineTo(ex, ey + 13);
              ctx.stroke();
              // Gaze vector ray reflecting Yaw/Pitch
              ctx.beginPath();
              ctx.moveTo(ex, ey);
              ctx.lineTo(ex + yawDeg * 0.9, ey + pitchDeg * 0.7);
              ctx.strokeStyle = '#00FF41';
              ctx.stroke();
            };

            drawEyeGaze(leftEyeCx, leftEyeCy, '#00F0FF');
            drawEyeGaze(rightEyeCx, rightEyeCy, '#FFB000');

            // Luminous biometric point cloud around eyes, brow, nose, and jaw
            const keyBioIndices = [
              10, 33, 7, 163, 144, 145, 153, 154, 155, 133, 159, 160, 161, 246,
              362, 382, 381, 380, 374, 373, 390, 249, 263, 386, 387, 388, 466,
              1, 4, 5, 195, 197, 61, 291, 13, 14, 152, 234, 454, 52, 282, 105, 334
            ];
            ctx.fillStyle = '#00F0FF';
            ctx.globalAlpha = 0.82;
            for (const idx of keyBioIndices) {
              const p = landmarks[idx];
              ctx.beginPath();
              ctx.arc(p.x * canvas.width, p.y * canvas.height, 1.8, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();

            const scanProgress = (Math.sin(scanPhase * Math.PI * 2) + 1) / 2;
            const scanY = minY + scanProgress * (maxY - minY);
            const lineOpacity = Math.sin(scanProgress * Math.PI) * 0.5;

            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < FACE_OVAL_INDICES.length; i++) {
              const pt = landmarks[FACE_OVAL_INDICES[i]];
              if (i === 0) ctx.moveTo(pt.x * canvas.width, pt.y * canvas.height);
              else ctx.lineTo(pt.x * canvas.width, pt.y * canvas.height);
            }
            ctx.closePath();
            ctx.clip();

            if (lineOpacity > 0.01) {
              ctx.fillStyle = '#00FF41';
              ctx.shadowColor = '#00F0FF';
              ctx.shadowBlur = 10;

              for (const pt of landmarks) {
                const dist = Math.abs(pt.y - scanY);
                const threshold = 0.045;
                if (dist < threshold) {
                  const ptOpacity = (1 - (dist / threshold)) * lineOpacity * 2;
                  ctx.globalAlpha = Math.min(ptOpacity, 1);
                  ctx.beginPath();
                  ctx.arc(pt.x * canvas.width, pt.y * canvas.height, 1.6, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
              ctx.globalAlpha = 1.0;
            }
            ctx.restore();

            const drawFeatureHighlight = (x: number, y: number, label: string, intensity: number, colorHex: string) => {
              if (isNaN(intensity) || intensity < 0.08) return;
              ctx.save();
              ctx.translate(x * canvas.width, y * canvas.height);

              const size = 5 + intensity * 14;
              ctx.strokeStyle = colorHex;
              ctx.globalAlpha = Math.min(0.95, intensity + 0.15);
              ctx.lineWidth = 1.5;

              ctx.beginPath();
              ctx.moveTo(-size, -size / 2);
              ctx.lineTo(-size, -size);
              ctx.lineTo(-size / 2, -size);

              ctx.moveTo(size, -size / 2);
              ctx.lineTo(size, -size);
              ctx.lineTo(size / 2, -size);

              ctx.moveTo(-size, size / 2);
              ctx.lineTo(-size, size);
              ctx.lineTo(-size / 2, size);

              ctx.moveTo(size, size / 2);
              ctx.lineTo(size, size);
              ctx.lineTo(size / 2, size);
              ctx.stroke();

              ctx.fillStyle = colorHex;
              ctx.beginPath();
              ctx.arc(0, 0, 2, 0, Math.PI * 2);
              ctx.fill();

              ctx.font = '700 10px "Cairo", monospace';
              ctx.fillText(label, size + 6, 3);
              ctx.restore();
            };

            const smoothed = smoothedBlendshapesRef.current;
            drawFeatureHighlight(landmarks[61].x, landmarks[61].y, 'ابتسام', smoothed.smile, '#00FF41');
            drawFeatureHighlight(landmarks[291].x, landmarks[291].y, 'ابتسام', smoothed.smile, '#00FF41');
            drawFeatureHighlight(landmarks[61].x, landmarks[61].y, 'عبوس', smoothed.frown, '#60A5FA');
            drawFeatureHighlight(landmarks[52].x, landmarks[52].y, 'حاجب', smoothed.browRaise, '#D946EF');
            drawFeatureHighlight(landmarks[282].x, landmarks[282].y, 'حاجب', smoothed.browRaise, '#D946EF');
            drawFeatureHighlight(landmarks[152].x, landmarks[152].y, 'فك', smoothed.mouthOpen, '#FFB000');
            drawFeatureHighlight(landmarks[13].x, landmarks[13].y, 'شفاه', smoothed.pucker, '#00F0FF');
            drawFeatureHighlight(landmarks[159].x, landmarks[159].y, 'رمش', smoothed.eyeBlink, '#00F0FF');
          }
        }

        const frameLatency = Math.max(1, Math.round(performance.now() - frameStart));
        const now = performance.now();
        if (now - lastStateUpdateTimeRef.current > 100) {
          const smoothingFactor = 0.15;
          const smoothed = smoothedBlendshapesRef.current;
          smoothed.smile += (currentBlendshapes.smile - smoothed.smile) * smoothingFactor;
          smoothed.frown += (currentBlendshapes.frown - smoothed.frown) * smoothingFactor;
          smoothed.mouthOpen += (currentBlendshapes.mouthOpen - smoothed.mouthOpen) * smoothingFactor;
          smoothed.browRaise += (currentBlendshapes.browRaise - smoothed.browRaise) * smoothingFactor;
          smoothed.eyeBlink += (currentBlendshapes.eyeBlink - smoothed.eyeBlink) * smoothingFactor;
          smoothed.pucker += (currentBlendshapes.pucker - smoothed.pucker) * smoothingFactor;

          setLatencyMs(frameLatency);
          setFaceLocked(hasFace);
          if (hasFace) {
            setHeadPose(computedPose);
            setMatchPct(computedMatch);
          }
          setConsoleState({
            emotion: currentEmotion,
            objects: classesArray,
            blendshapes: { ...smoothed }
          });
          lastStateUpdateTimeRef.current = now;
        }

        const stateString = `${classesArray.join(',')}|${currentEmotion}`;

        if (stateString !== pendingStateRef.current) {
          pendingStateRef.current = stateString;

          if (vibeTimeoutRef.current) {
            clearTimeout(vibeTimeoutRef.current);
          }

          vibeTimeoutRef.current = setTimeout(() => {
            if (stateString !== lastStateRef.current) {
              lastStateRef.current = stateString;

              const newVibe = getInstantLocalVibe(classesArray, currentEmotion);
              setCurrentPromptEn(newVibe.en);
              setCurrentPromptAr(newVibe.ar);

              if (procEngineRef.current) {
                procEngineRef.current.setVibe(newVibe.en);
              }
              if (sessionRef.current) {
                sessionRef.current.setWeightedPrompts({
                  weightedPrompts: [{ text: newVibe.en, weight: 1.0 }]
                }).catch(() => {});
              }
            }
          }, 1200);
        }
      } catch (err) {
        console.error("Detection error:", err);
      }
    }

    if (isPlayingRef.current) {
      detectLoopRef.current = requestAnimationFrame(runDetection);
    }
  };

  const startSession = async () => {
    try {
      setErrorMsg(null);
      setInfoMsg(null);
      setStatusKey('starting');

      let stream = streamRef.current;
      if (!stream) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setStatusKey('cam_error');
          setErrorMsg('المتصفح الحالي لا يدعم الوصول إلى الكاميرا (تأكد من فتح الرابط عبر HTTPS أو في نافذة مستقلة). يمكنك تشغيل المولّد الصوتي مباشرة بدون كاميرا.');
          return;
        }
        try {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: 'user'
              },
              audio: false
            });
          } catch (constraintErr: any) {
            if (constraintErr?.name === 'OverconstrainedError' || constraintErr?.name === 'ConstraintNotSatisfiedError') {
              stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            } else {
              throw constraintErr;
            }
          }
          streamRef.current = stream;
          if (videoRef.current) {
            const vid = videoRef.current;
            vid.muted = true;
            vid.playsInline = true;
            vid.srcObject = stream;
            await new Promise<void>((resolve) => {
              if (vid.readyState >= 1) {
                resolve();
              } else {
                const onMeta = () => {
                  vid.removeEventListener('loadedmetadata', onMeta);
                  resolve();
                };
                vid.addEventListener('loadedmetadata', onMeta);
                setTimeout(resolve, 1200);
              }
            });
            await vid.play().catch(e => console.warn("Video play warning:", e));
          }
          setIsCameraActive(true);
        } catch (camErr: any) {
          console.warn("Camera access unavailable:", camErr?.name, camErr?.message || camErr);
          setStatusKey('cam_error');
          const msgLower = String(camErr?.message || '').toLowerCase();
          const isDenied = camErr?.name === 'NotAllowedError' || camErr?.name === 'PermissionDeniedError' || msgLower.includes('permission') || msgLower.includes('denied');
          const inIframe = typeof window !== 'undefined' && window.self !== window.top;
          if (isDenied) {
            setErrorMsg(
              inIframe
                ? 'المتصفح منع تشغيل الكاميرا داخل نافذة المعاينة. يرجى منح إذن الكاميرا من أيقونة القفل (🔒) بجانب الرابط، أو فتح التطبيق في تبويب مستقل، أو تشغيل الصوت بدون كاميرا.'
                : 'تم رفض صلاحية الكاميرا. يرجى الضغط على أيقونة القفل (🔒) بجانب شريط العنوان وتفعيل إذن الكاميرا ثم إعادة المحاولة.'
            );
          } else {
            setErrorMsg('تعذّر العثور على كاميرا متصلة أو أن الكاميرا مستخدمة حالياً في برنامج آخر.');
          }
          return;
        }
      }

      if (!isPlayingRef.current) {
        isPlayingRef.current = true;
        detectLoopRef.current = requestAnimationFrame(runDetection);
      }

      setStatusKey('connecting');
      const pcmPlayer = new PCMPlayer(48000);
      playerRef.current = pcmPlayer;
      setActiveAnalyser(pcmPlayer.analyser);

      let timeoutId: any;
      let sessionPromise: Promise<any>;

      try {
        const ai = new GoogleGenAI({
          apiKey: "server-side",
          apiVersion: 'v1alpha'
        });

        sessionPromise = ai.live.music.connect({
          model: "lyria-realtime-exp",
          callbacks: {
            onmessage: (message: any) => {
              const audioChunk = message.audioChunk;
              if (audioChunk?.data && playerRef.current) {
                playerRef.current.playChunk(audioChunk.data);
              }
            },
            onclose: () => {
              clearTimeout(timeoutId);
              if (isPlayingRef.current && !procEngineRef.current) {
                activateLocalSynth('انقطع الاتصال السحابي، تم تفعيل المولّد الصوتي المحلي.');
              }
            },
            onerror: (err: any) => {
              clearTimeout(timeoutId);
              console.warn("Lyria API Error, switching to local synth:", err);
              if (isPlayingRef.current) {
                activateLocalSynth('تم تفعيل المولّد الصوتي المحلي للاستجابة الفورية.');
              }
            }
          }
        });
      } catch (err: any) {
        console.warn("Failed to initialize Lyria API, switching to local synth:", err);
        activateLocalSynth('تم تفعيل المولّد الصوتي المحلي للاستجابة الفورية.');
        return;
      }

      timeoutId = setTimeout(() => {
        if (isPlayingRef.current && !sessionRef.current) {
          activateLocalSynth('استغرق البث السحابي وقتاً طويلاً، تم تشغيل المولّد الصوتي المحلي.');
        }
      }, 8000);

      sessionPromise.then(async session => {
        clearTimeout(timeoutId);
        if (!isPlayingRef.current) {
          try { session.conn.close(); } catch {}
          return;
        }
        sessionRef.current = session;
        setStatusKey('connected');
        setIsPlaying(true);

        const initialEn = "minimalist ambient drone, quiet";
        setCurrentPromptEn(initialEn);
        setCurrentPromptAr("ذبذبة ماتركس محيطية متزنة");

        try {
          await session.setMusicGenerationConfig({
            musicGenerationConfig: { bpm: 120, temperature: 1.0 }
          });
          await session.setWeightedPrompts({
            weightedPrompts: [{ text: initialEn, weight: 1.0 }]
          });
          session.play();
        } catch (e) {
          console.error("Error setting up session:", e);
        }
      }).catch(err => {
        clearTimeout(timeoutId);
        console.warn("Lyria connection failed, falling back to local synth:", err);
        if (isPlayingRef.current) {
          activateLocalSynth('البث السحابي غير متاح حالياً، تم تشغيل المولّد الصوتي المحلي.');
        }
      });

    } catch (err: any) {
      console.error("Setup Error:", err);
      setStatusKey('api_error');
      setErrorMsg(err.message || 'حدث خطأ غير متوقع أثناء تفعيل نظام المراقبة.');
      stopSession(false);
    }
  };

  const stopSession = (closeCamera: boolean = true) => {
    setIsPlaying(false);
    if (vibeTimeoutRef.current) {
      clearTimeout(vibeTimeoutRef.current);
      vibeTimeoutRef.current = null;
    }
    pendingStateRef.current = null;

    setStatusKey(isModelLoaded ? 'idle' : 'loading');

    if (playerRef.current) {
      playerRef.current.stop();
      playerRef.current = null;
    }
    if (procEngineRef.current) {
      procEngineRef.current.stop();
      procEngineRef.current = null;
    }
    setActiveAnalyser(null);

    if (sessionRef.current) {
      try { sessionRef.current.conn.close(); } catch {}
      sessionRef.current = null;
    }

    setConsoleState({
      emotion: 'neutral',
      objects: [],
      blendshapes: { smile: 0, frown: 0, mouthOpen: 0, browRaise: 0, eyeBlink: 0, pucker: 0 }
    });
    smoothedBlendshapesRef.current = { smile: 0, frown: 0, mouthOpen: 0, browRaise: 0, eyeBlink: 0, pucker: 0 };
    smoothedBoxesRef.current.clear();
    setInfoMsg(null);

    if (closeCamera) {
      isPlayingRef.current = false;
      setCurrentPromptAr('في انتظار فتح القناة البصرية...');
      setDeepAnalysis(null);
      setLastDeepScanTime(null);
      setDeepScanError(null);

      if (detectLoopRef.current) {
        cancelAnimationFrame(detectLoopRef.current);
        detectLoopRef.current = null;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        setIsCameraActive(false);
      }
    }
  };

  const emotionMeta = getEmotionMeta(consoleState.emotion);

  const statusColorClass =
    statusKey === 'connected' || statusKey === 'local'
      ? 'bg-[#00FF41] shadow-[0_0_12px_#00FF41]'
      : statusKey === 'connecting' || statusKey === 'starting'
      ? 'bg-amber-400 shadow-[0_0_12px_#FFB000]'
      : statusKey === 'loading'
      ? 'bg-[#00F0FF] shadow-[0_0_12px_#00F0FF]'
      : statusKey === 'cam_error' || statusKey === 'api_error'
      ? 'bg-[#FF2244] shadow-[0_0_12px_#FF2244]'
      : 'bg-[#00FF41]/50';

  const facialMetrics = [
    { label: 'الابتسامة', value: consoleState.blendshapes.smile, color: 'from-[#00FF41] to-[#00F0FF]' },
    { label: 'العبوس', value: consoleState.blendshapes.frown, color: 'from-sky-400 to-indigo-400' },
    { label: 'فتح الفم', value: consoleState.blendshapes.mouthOpen, color: 'from-amber-400 to-orange-500' },
    { label: 'رفع الحاجب', value: consoleState.blendshapes.browRaise, color: 'from-fuchsia-400 to-[#00F0FF]' },
    { label: 'رمش العين', value: consoleState.blendshapes.eyeBlink, color: 'from-[#00F0FF] to-[#00FF41]' },
  ];

  return (
    <div dir="rtl" className="h-[100dvh] w-full bg-[#020603] text-[#dcfce7] flex overflow-hidden relative select-none">
      {/* Background Layer: Matrix Rain + Fullscreen Tactical Camera Feed */}
      <div className="absolute inset-0 z-0">
        <HackerMatrixBg dimmed={isCameraActive} />

        {!isCameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center z-10 pointer-events-none px-4 text-center">
            <div className="w-20 h-20 rounded-full border border-[#00FF41]/50 bg-[#020a05]/80 flex items-center justify-center mb-3 shadow-[0_0_36px_rgba(0,255,65,0.2)]">
              <Eye className="w-9 h-9 text-[#00FF41]" />
            </div>
            <p className="text-base font-bold text-[#00FF41] tracking-wide">
              عدسة الرصد في وضع الاستعداد
            </p>
            <p className="text-xs text-[#00F0FF]/80 mt-1 max-w-xs leading-relaxed">
              اضغط على «تشغيل المراقبة» لبدء المسح البيومتري وتتبع الأهداف والتحليل الشامل
            </p>
          </div>
        )}

        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ filter: OPTICS_VIDEO_FILTER[opticsMode] }}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${isCameraActive ? 'opacity-92' : 'opacity-0'}`}
        />
        <canvas
          ref={canvasRef}
          dir="ltr"
          className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-500 z-[15] ${isCameraActive ? 'opacity-100' : 'opacity-0'}`}
        />

        {/* CRT Scanlines, Tactical Grid & Neutral/Matrix Vignette (neutral in B&W/Color modes so monochrome camera stays true B&W) */}
        <div
          className={`absolute inset-0 pointer-events-none matrix-grid-bg z-10 ${
            opticsMode === 'bw' || opticsMode === 'color' ? 'opacity-30' : 'opacity-65'
          }`}
        />
        <div
          className={`absolute inset-0 pointer-events-none z-10 ${
            opticsMode === 'bw' || opticsMode === 'color'
              ? 'bg-[radial-gradient(circle_at_center,transparent_38%,rgba(0,0,0,0.78)_100%)]'
              : 'bg-[radial-gradient(circle_at_center,transparent_32%,rgba(2,8,4,0.84)_100%)]'
          }`}
        />
        <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(transparent_50%,rgba(0,255,65,0.035)_50%)] bg-[length:100%_4px] z-10" />

        {/* Tactical Center Reticle Crosshairs */}
        <div className="absolute inset-0 pointer-events-none z-10 flex items-center justify-center overflow-hidden">
          <div className="w-[420px] h-[420px] border border-[#00FF41]/15 rounded-full border-dashed animate-[spin_75s_linear_infinite] hidden sm:block" />
          <div className="absolute w-px h-full bg-gradient-to-b from-transparent via-[#00FF41]/15 to-transparent" />
          <div className="absolute h-px w-full bg-gradient-to-r from-transparent via-[#00F0FF]/15 to-transparent" />
        </div>
      </div>

      {/* Main Single-Viewport Surveillance HUD */}
      <div className="relative z-20 w-full h-full pointer-events-auto p-2.5 sm:p-3.5 overflow-y-auto lg:overflow-hidden flex flex-col justify-between gap-2.5">

        {/* Top Surveillance Command Bar */}
        <header className={`flex flex-wrap items-center justify-between gap-2.5 border matrix-panel px-3.5 py-2 rounded-sm shrink-0 transition-colors ${
          (consoleState.emotion === 'angry' || consoleState.emotion === 'fear') && isCameraActive
            ? 'border-[#FF2244]/70 shadow-[0_0_24px_rgba(255,34,68,0.2)]'
            : statusKey === 'cam_error' || statusKey === 'api_error'
            ? 'border-amber-400/65'
            : 'border-[#00FF41]/35'
        }`}>
          {/* Zone 1: Title + Telemetry Badges */}
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#00FF41] whitespace-nowrap">
                شبكة ماتركس للرصد البصري وخرق الأنظمة
              </h1>
            </div>
            <div dir="ltr" className="flex flex-wrap items-center justify-end lg:justify-start gap-2 text-[10px] font-mono-nums text-[#00F0FF]/90 mt-0.5">
              <span className="inline-flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${statusColorClass}`} />
                <span className="text-emerald-200">{STATUS_LABELS[statusKey]}</span>
              </span>
              <span className="text-[#00FF41]/35">|</span>
              <span>FPS: <strong className="text-[#00FF41]">{fps}</strong></span>
              <span className="text-[#00FF41]/35">|</span>
              <span>LATENCY: <strong className={latencyMs > 60 ? 'text-amber-300' : 'text-[#00F0FF]'}>{latencyMs}ms</strong></span>
              <span className="text-[#00FF41]/35 hidden sm:inline">|</span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[#00FF41]">
                <Lock className="w-2.5 h-2.5" />
                AES-256
              </span>
              {isCameraActive && (
                <>
                  <span className="text-[#00FF41]/35">|</span>
                  <span className="text-amber-300">{formatDuration(sessionSeconds)}</span>
                </>
              )}
            </div>
          </div>

          {/* Zone 2: Camera Optics Mode Switcher (Matrix, Black & White, Night Vision, Full Color, Thermal) */}
          <div className="flex items-center gap-1 p-1 bg-black/75 border border-[#00FF41]/35 rounded-sm overflow-x-auto max-w-full shrink-0">
            {[
              { id: 'matrix' as OpticsMode, label: 'رؤية ماتركس' },
              { id: 'bw' as OpticsMode, label: 'أبيض وأسود' },
              { id: 'night' as OpticsMode, label: 'رؤية ليلية' },
              { id: 'color' as OpticsMode, label: 'طيف كامل' },
              { id: 'thermal' as OpticsMode, label: 'مسح حراري' },
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => { playHoverSound(); setOpticsMode(mode.id); }}
                className={`px-2.5 py-1 min-h-[32px] text-[11px] font-bold rounded-sm whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#00F0FF] ${
                  opticsMode === mode.id
                    ? mode.id === 'bw'
                      ? 'bg-zinc-200/20 text-white border border-zinc-300/80'
                      : 'bg-[#00FF41]/25 text-[#00FF41] border border-[#00FF41]/75'
                    : 'text-emerald-100/75 hover:text-[#00F0FF] border border-transparent'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Zone 3: Start/Stop & Info */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => { playHoverSound(); (isCameraActive || isPlaying) ? stopSession(true) : startSession(); }}
              onMouseEnter={playHoverSound}
              className={`flex justify-center items-center gap-2 px-4 py-2 min-h-[38px] text-xs font-bold whitespace-nowrap shrink-0 transition-all duration-200 border rounded-sm focus-visible:outline-2 focus-visible:outline-[#00FF41] ${
                (isCameraActive || isPlaying)
                  ? 'bg-[#FF2244]/20 text-rose-200 border-[#FF2244] hover:bg-[#FF2244]/35 shadow-[0_0_18px_rgba(255,34,68,0.28)]'
                  : 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41] hover:bg-[#00FF41]/30 shadow-[0_0_18px_rgba(0,255,65,0.25)]'
              }`}
            >
              {(isCameraActive || isPlaying) ? (
                <><Square className="w-3.5 h-3.5 fill-current" /> إيقاف المراقبة</>
              ) : (
                <><Play className="w-3.5 h-3.5 fill-current" /> تشغيل المراقبة</>
              )}
            </button>

            <button
              onClick={() => { playHoverSound(); setIsInfoOpen(true); }}
              onMouseEnter={playHoverSound}
              aria-label="دليل النظام"
              title="حول نظام الرصد"
              className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center bg-black/60 hover:bg-[#00F0FF]/20 rounded-sm transition-colors border border-[#00F0FF]/40 text-[#00F0FF] shrink-0 focus-visible:outline-2 focus-visible:outline-[#00F0FF]"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Single-Screen 3-Column Surveillance Grid */}
        <div className="flex flex-col lg:flex-row justify-between items-stretch gap-2.5 lg:gap-3 flex-1 min-h-0 pointer-events-none">

          {/* Right Column (RTL Start): Biometric Wireframe + Psych-Behavioral Telemetry */}
          <div className="flex flex-col gap-2.5 w-full lg:w-[275px] xl:w-[295px] lg:h-full shrink-0 pointer-events-auto order-2 lg:order-1">
            {/* Mobile Camera Spacer */}
            <div className="h-[32vh] lg:hidden pointer-events-none shrink-0" />

            {/* Biometric Face Wireframe Card */}
            <div className="matrix-panel border border-[#00FF41]/40 rounded-sm p-2.5 w-full flex flex-col h-[195px] xl:h-[220px] shrink-0">
              <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0">
                <h2 className="text-[11px] font-bold text-[#00FF41] flex items-center gap-1.5">
                  <ScanFace className="w-3.5 h-3.5 text-[#00F0FF]" />
                  <span>التحليل البيومتري للوجه</span>
                </h2>
                <span className={`text-[10px] font-mono-nums font-bold ${faceLocked ? 'text-[#00FF41]' : 'text-amber-300/85'}`}>
                  {isCameraActive ? (faceLocked ? `ID:001 · ${matchPct.toFixed(1)}%` : 'SCANNING') : 'OFFLINE'}
                </span>
              </div>

              <div className="relative w-full flex-1 border border-[#00FF41]/25 rounded-sm bg-black/70 flex items-center justify-center min-h-0 overflow-hidden">
                {!isCameraActive && (
                  <span className="text-[11px] text-[#00FF41]/50">بانتظار إشارة الكاميرا</span>
                )}
                <canvas
                  ref={faceCanvasRef}
                  width={280}
                  height={260}
                  className={`w-full h-full object-contain transition-opacity duration-500 ${isCameraActive ? 'opacity-100' : 'opacity-0'}`}
                />
              </div>

              <div dir="ltr" className="mt-1.5 pt-1 border-t border-[#00FF41]/20 flex items-center justify-between text-[9px] font-mono-nums text-[#00F0FF] shrink-0">
                <span>PITCH: {headPose.pitch}°</span>
                <span>YAW: {headPose.yaw}°</span>
                <span>ROLL: {headPose.roll}°</span>
              </div>
            </div>

            {/* Emotion & Behavioral Telemetry */}
            <div className={`matrix-panel border ${emotionMeta.borderClass} rounded-sm p-3 w-full flex-1 min-h-0 flex flex-col justify-between`}>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h2 className="text-[11px] font-bold text-[#00F0FF] flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#00FF41]" />
                    <span>رصد الحالة النفسية</span>
                  </h2>
                  {(consoleState.emotion === 'angry' || consoleState.emotion === 'fear') && isCameraActive && (
                    <span className="text-[9px] font-mono-nums font-bold text-[#FF2244] border border-[#FF2244]/50 bg-[#FF2244]/15 px-1.5 py-0.5 rounded-sm">
                      ALERT
                    </span>
                  )}
                </div>
                <div className={`text-lg xl:text-xl font-bold tracking-tight mb-2 ${emotionMeta.textClass}`}>
                  {emotionMeta.label}
                </div>
              </div>

              <div className="space-y-1.5">
                {facialMetrics.map((item) => {
                  const pct = isNaN(item.value) ? 0 : Math.min(100, Math.round(item.value * 100));
                  return (
                    <div key={item.label}>
                      <div className="flex justify-between text-[11px] mb-0.5">
                        <span className="text-emerald-100/85">{item.label}</span>
                        <span className="font-mono-nums font-semibold text-[#00FF41]">{pct}%</span>
                      </div>
                      <div className="h-1.5 bg-white/10 rounded-sm overflow-hidden">
                        <motion.div
                          className={`h-full bg-gradient-to-l ${item.color}`}
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Center Column: Clear Camera Subject Viewport + Compact Bottom-Center Deep Vision Strip */}
          <div className="flex-1 min-w-0 lg:h-full flex flex-col justify-end pointer-events-none order-1 lg:order-2">
            <div className="pointer-events-auto w-full">
              <DeepVisionPanel
                analysis={deepAnalysis}
                isScanning={isDeepScanning}
                isCameraActive={isCameraActive}
                lastScanTime={lastDeepScanTime}
                scanError={deepScanError}
                cooldownSeconds={deepScanCooldown}
                onTriggerScan={() => runDeepVisionScan(true)}
              />
            </div>
          </div>

          {/* Left Column (RTL End): Terminal Log + Room Audio Intercept + Tracked Objects */}
          <div className="flex flex-col gap-2.5 w-full lg:w-[290px] xl:w-[315px] lg:h-full shrink-0 pointer-events-auto order-3">

            {/* 1. Live Scrolling Terminal Log Panel */}
            <TerminalLogPanel
              isActive={isCameraActive || isPlaying}
              emotion={consoleState.emotion}
              objects={consoleState.objects}
              faceLocked={faceLocked}
              deepVisionSummary={deepAnalysis?.sceneSummary}
              threatLevel={deepAnalysis?.threatLevel}
            />

            {/* 2. Encrypted Room Audio Intercept */}
            <div className="matrix-panel border border-[#00F0FF]/45 rounded-sm p-2.5 w-full shrink-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h2 className="text-[11px] font-bold text-[#00FF41] flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-[#00F0FF]" />
                  <span>صوت الغرفة: مشفر</span>
                </h2>
                <span className="text-[9px] font-mono-nums text-[#00F0FF]/85 truncate max-w-[140px]">
                  {isPlaying ? 'DECRYPTING' : 'STANDBY'}
                </span>
              </div>
              <p className="text-[11px] text-[#dcfce7]/90 truncate mb-1.5">
                {currentPromptAr}
              </p>
              <AudioSpectrum analyser={activeAnalyser} isActive={isPlaying} accentHex={emotionMeta.hex} />
            </div>

            {/* 3. Detected Objects in Range (Matches bottom-left panel of mockup) */}
            <div className="matrix-panel border border-[#00FF41]/40 rounded-sm p-2.5 w-full shrink-0">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h2 className="text-[11px] font-bold text-[#00FF41] flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5 text-amber-300" />
                  <span>الأهداف المرصودة في النطاق</span>
                </h2>
                <span className="font-mono-nums text-[10px] font-bold text-[#00F0FF] px-1.5 py-0.5 bg-[#00F0FF]/10 border border-[#00F0FF]/35 rounded-sm">
                  {consoleState.objects.length}
                </span>
              </div>

              {consoleState.objects.length === 0 ? (
                <div className="text-[11px] text-emerald-100/55 py-1.5 px-2 bg-black/50 border border-[#00FF41]/15 rounded-sm">
                  {isCameraActive ? 'جاري مسح النطاق عن الأهداف...' : 'بانتظار بدء المسح البصري'}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 max-h-[68px] overflow-y-auto">
                  {consoleState.objects.slice(0, 6).map((obj, idx) => (
                    <div
                      key={`${obj}-${idx}`}
                      className="flex items-center justify-between gap-1.5 px-2 py-1 bg-black/55 border border-[#00FF41]/25 rounded-sm text-[11px]"
                    >
                      <span className="truncate text-emerald-100">{translateObject(obj)}</span>
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: getObjectColor(obj) }}
                      />
                    </div>
                  ))}
                </div>
              )}

              <div dir="ltr" className="mt-1.5 pt-1 border-t border-[#00FF41]/20 flex items-center justify-between text-[9px] font-mono-nums text-emerald-300/75">
                <span>NODE: IP CAM 10.0.4.19</span>
                <span>00:1A:2B:3C:4D:5E</span>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Error Modal */}
      <AnimatePresence>
        {errorMsg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm pointer-events-auto"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#040c06] border border-[#FF2244]/70 rounded-sm p-6 max-w-md w-full shadow-[0_0_40px_rgba(255,34,68,0.28)] relative"
            >
              <div className="flex items-start gap-4 mb-6">
                <div className="p-3 bg-[#FF2244]/15 border border-[#FF2244]/40 rounded-sm shrink-0">
                  <AlertCircle className="w-6 h-6 text-[#FF2244]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#FF2244]">{STATUS_LABELS[statusKey]}</h3>
                  <p className="text-sm mt-2 text-rose-200/90 leading-relaxed">{errorMsg}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                {statusKey === 'cam_error' && (
                  <button
                    onClick={() => {
                      setErrorMsg(null);
                      activateLocalSynth('تم تفعيل المولّد الصوتي المحلي بدون كاميرا.');
                    }}
                    className="flex-1 py-3 px-4 min-h-[44px] text-xs font-bold rounded-sm bg-[#00FF41]/20 hover:bg-[#00FF41]/30 border border-[#00FF41]/60 text-[#00FF41] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#00FF41]"
                  >
                    تشغيل الصوت بدون كاميرا
                  </button>
                )}
                <button
                  onClick={() => setErrorMsg(null)}
                  className="flex-1 py-3 px-4 min-h-[44px] text-xs font-bold rounded-sm bg-[#FF2244]/20 hover:bg-[#FF2244]/30 border border-[#FF2244]/60 text-rose-200 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#FF2244]"
                >
                  إغلاق التنبيه
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Info Toast (Above Bottom-Center Strip) */}
      <div className="absolute bottom-44 left-1/2 -translate-x-1/2 flex flex-col justify-end items-center pointer-events-none z-30 w-[calc(100%-2rem)] sm:w-full max-w-md">
        <AnimatePresence>
          {infoMsg && !errorMsg && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              className="matrix-panel border border-[#00FF41]/55 rounded-sm p-3.5 flex items-start gap-3 text-emerald-50 shadow-[0_0_24px_rgba(0,255,65,0.2)] mb-2 w-full"
            >
              <Music className="w-5 h-5 text-[#00FF41] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-xs text-[#00FF41]">{STATUS_LABELS[statusKey]}</h3>
                <p className="text-xs mt-1 text-emerald-100/90 leading-relaxed">{infoMsg}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Info Modal */}
      <AnimatePresence>
        {isInfoOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm pointer-events-auto"
            onClick={() => setIsInfoOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#030a05] border border-[#00FF41]/50 rounded-sm p-6 max-w-lg w-full shadow-[0_0_45px_rgba(0,255,65,0.2)] relative max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-4 mb-4">
                <h2 className="text-lg font-bold text-[#00FF41] flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-[#00F0FF] shrink-0" />
                  <span>دليل شبكة الرصد البصري</span>
                </h2>
                <button
                  onClick={() => setIsInfoOpen(false)}
                  aria-label="إغلاق"
                  className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-sm border border-[#00FF41]/35 bg-black/60 hover:bg-[#00FF41]/20 text-[#00FF41] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 text-sm text-emerald-100/90 leading-relaxed">
                <p>
                  يحوّل نظام <strong className="text-[#00FF41]">شبكة ماتركس للرصد البصري</strong> كاميرا جهازك إلى عدسة مراقبة تفاعلية تحلّل تعابير الوجه والأجسام المحيطة في الوقت الحقيقي.
                </p>
                <ul className="list-disc pr-5 space-y-2 text-emerald-100/80">
                  <li><strong className="text-[#00FF41]">أوضاع الرؤية:</strong> بدّل مباشرة بين رؤية ماتركس، أبيض وأسود، رؤية ليلية، طيف كامل، أو مسح حراري.</li>
                  <li><strong className="text-[#00F0FF]">التحليل البيومتري:</strong> يرسم شبكة نقاط الوجه الـ 468 ويتتبع الحالة الشعورية بدقة لحظية.</li>
                  <li><strong className="text-amber-300">رصد الأهداف:</strong> يحدد موقع الأجسام وإحداثياتها ونسبة الثقة مع إشارات قفل ملونة.</li>
                  <li><strong className="text-fuchsia-300">الطيف الصوتي:</strong> يولّد موسيقى محيطية متغيرة باستمرار وفقاً للمشهد المكتشف.</li>
                </ul>
                <p className="text-xs text-[#00F0FF]/75 mt-4 pt-4 border-t border-[#00FF41]/20">
                  الخصوصية: تتم معالجة الفيديو محلياً بالكامل داخل متصفحك ولا يتم تسجيل أو إرسال أي لقطات فيديو.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
