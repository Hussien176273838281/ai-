import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

export interface LogEntry {
  id: string;
  time: string;
  tag: string;
  message: string;
  level: 'nominal' | 'info' | 'warn' | 'alert';
}

interface TerminalLogPanelProps {
  isActive: boolean;
  emotion: string;
  objects: string[];
  faceLocked: boolean;
  deepVisionSummary?: string | null;
  threatLevel?: string;
}

const PORT_SCAN_LINES = [
  { tag: '[*]', msg: 'SCANNING PORT 80/443...', level: 'nominal' as const },
  { tag: '[+]', msg: 'INTRUSION PAYLOAD VERIFIED -> 192.168.1.104', level: 'info' as const },
  { tag: '[+]', msg: 'ROUTE: 192.168.1.104 -> 10.0.4.19 [TRACE OK]', level: 'nominal' as const },
  { tag: '[*]', msg: 'TLSv1.3 HANDSHAKE · AES-256 STREAM LOCKED', level: 'info' as const },
  { tag: '[!]', msg: 'PROBE 192.168.88.12:22 -> PACKET FILTERED', level: 'warn' as const },
  { tag: '[+]', msg: 'SYS_STATUS: ACCESS GRANTED', level: 'nominal' as const },
];

function nowTimestamp(): string {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const TerminalLogPanel: React.FC<TerminalLogPanelProps> = ({
  isActive,
  emotion,
  objects,
  faceLocked,
  deepVisionSummary,
  threatLevel,
}) => {
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'init-1',
      time: nowTimestamp(),
      tag: '[*]',
      message: 'AES-256 SECURE LINK READY · STANDBY',
      level: 'info',
    },
    {
      id: 'init-2',
      time: nowTimestamp(),
      tag: '[+]',
      message: 'OPTICAL TRACKING ENGINE INITIALIZED',
      level: 'nominal',
    },
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevStateRef = useRef({ emotion: '', objectsKey: '', faceLocked: false, isActive: false, deepSummary: '' });
  const pktIdxRef = useRef(0);

  const pushLog = (tag: string, message: string, level: LogEntry['level']) => {
    setLogs(prev => [
      ...prev.slice(-24),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        time: nowTimestamp(),
        tag,
        message,
        level,
      },
    ]);
  };

  useEffect(() => {
    const prev = prevStateRef.current;
    if (isActive !== prev.isActive) {
      pushLog(
        isActive ? '[+]' : '[!]',
        isActive ? 'SYS_STATUS: OPTICAL INTERCEPT ACTIVE' : 'SYS_STATUS: SURVEILLANCE PAUSED',
        isActive ? 'nominal' : 'warn'
      );
      prev.isActive = isActive;
    }

    if (isActive && faceLocked !== prev.faceLocked) {
      pushLog(
        faceLocked ? '[+]' : '[!]',
        faceLocked ? 'SUBJECT_ID: 001 · BIOMETRIC LOCK CONFIRMED' : 'BIO_SEARCH · RE-ACQUIRING TARGET',
        faceLocked ? 'nominal' : 'warn'
      );
      prev.faceLocked = faceLocked;
    }

    if (isActive && emotion !== prev.emotion) {
      const isCrit = emotion === 'angry' || emotion === 'fear';
      pushLog(
        isCrit ? '[!]' : '[*]',
        `PSYCH_STATE -> ${emotion.toUpperCase()}`,
        isCrit ? 'alert' : 'info'
      );
      prev.emotion = emotion;
    }

    const objectsKey = objects.join(',');
    if (isActive && objectsKey !== prev.objectsKey) {
      if (objects.length > 0) {
        pushLog('[+]', `TARGET_OBJ: ${objects.slice(0, 3).join(', ')}`, 'nominal');
      }
      prev.objectsKey = objectsKey;
    }

    if (isActive && deepVisionSummary && deepVisionSummary !== prev.deepSummary) {
      pushLog(
        '[AI]',
        deepVisionSummary,
        threatLevel === 'critical' ? 'alert' : threatLevel === 'caution' ? 'warn' : 'info'
      );
      prev.deepSummary = deepVisionSummary;
    }
  }, [isActive, emotion, objects, faceLocked, deepVisionSummary, threatLevel]);

  useEffect(() => {
    if (!isActive) return;
    const interval = window.setInterval(() => {
      const item = PORT_SCAN_LINES[pktIdxRef.current % PORT_SCAN_LINES.length];
      pktIdxRef.current += 1;
      pushLog(item.tag, item.msg, item.level);
    }, 2200);
    return () => clearInterval(interval);
  }, [isActive]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  const isCriticalEmotion = emotion === 'angry' || emotion === 'fear';

  return (
    <div
      className={`matrix-panel border rounded-sm w-full flex flex-col flex-1 min-h-[120px] overflow-hidden transition-colors ${
        isCriticalEmotion && isActive ? 'border-[#FF2244]/70' : 'border-[#00FF41]/40'
      }`}
    >
      {/* Window Title Bar matching Tactical Terminal */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[#00FF41]/25 bg-black/55 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="w-2 h-2 rounded-full bg-[#FF2244]/85" />
            <span className="w-2 h-2 rounded-full bg-amber-400/85" />
            <span className="w-2 h-2 rounded-full bg-[#00FF41]/85" />
          </div>
          <span className="text-[11px] font-bold text-[#00FF41] truncate mr-1">سجل الاختراق والشبكة</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[9px] font-mono-nums text-[#00F0FF] shrink-0">
          <ShieldCheck className="w-3 h-3 text-[#00FF41]" />
          AES-256
        </span>
      </div>

      {/* Live Terminal Feed */}
      <div
        ref={scrollRef}
        dir="ltr"
        className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-0.5 font-mono-nums text-[10px] leading-snug"
      >
        {logs.map((entry) => {
          const color =
            entry.level === 'alert'
              ? 'text-[#FF2244] bg-[#FF2244]/10 px-1'
              : entry.level === 'warn'
              ? 'text-amber-300'
              : entry.level === 'info'
              ? 'text-[#00F0FF]/95'
              : 'text-[#00FF41]/90';

          return (
            <div key={entry.id} className={`flex items-start gap-1.5 ${color}`}>
              <span className="font-bold shrink-0">{entry.tag}</span>
              <span className="truncate">{entry.message}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
