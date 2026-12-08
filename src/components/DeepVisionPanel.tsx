import React, { useState } from 'react';
import {
  ScanSearch,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Maximize2,
  X,
  FileText,
  UserCheck,
  SunMedium,
} from 'lucide-react';

export interface DeepVisionAnalysis {
  sceneSummary: string;
  subjectAnalysis: string;
  environmentAndLighting: string;
  visibleText: string;
  detectedItems: Array<{ name: string; detail: string }>;
  threatLevel: 'nominal' | 'caution' | 'critical' | string;
  threatReason: string;
  musicPromptEn?: string;
  musicPromptAr?: string;
}

interface DeepVisionPanelProps {
  analysis: DeepVisionAnalysis | null;
  isScanning: boolean;
  isCameraActive: boolean;
  lastScanTime: string | null;
  scanError: string | null;
  cooldownSeconds?: number;
  onTriggerScan: () => void;
}

export const DeepVisionPanel: React.FC<DeepVisionPanelProps> = ({
  analysis,
  isScanning,
  isCameraActive,
  lastScanTime,
  scanError,
  cooldownSeconds = 0,
  onTriggerScan,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const threat = analysis?.threatLevel || 'nominal';

  const threatBadge =
    threat === 'critical'
      ? { label: 'حالة حرجة', cls: 'text-[#FF2244] border-[#FF2244]/60 bg-[#FF2244]/15', icon: ShieldAlert }
      : threat === 'caution'
      ? { label: 'قيد الانتباه', cls: 'text-amber-300 border-amber-400/60 bg-amber-500/15', icon: AlertTriangle }
      : { label: 'الحالة مستقرة', cls: 'text-[#00FF41] border-[#00FF41]/50 bg-[#00FF41]/10', icon: CheckCircle2 };

  const ThreatIcon = threatBadge.icon;

  return (
    <>
      {/* Compact Bottom-Center Surveillance Console Strip */}
      <div
        className={`matrix-panel border rounded-sm p-2.5 w-full transition-colors ${
          threat === 'critical' && isCameraActive
            ? 'border-[#FF2244]/75'
            : threat === 'caution' && isCameraActive
            ? 'border-amber-400/65'
            : 'border-[#00FF41]/40'
        }`}
      >
        {/* Top Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 mb-2 border-b border-[#00FF41]/20">
          <div className="flex items-center gap-2 min-w-0">
            <ScanSearch className="w-3.5 h-3.5 text-[#00F0FF] shrink-0" />
            <h2 className="text-[11px] font-bold text-[#00FF41] truncate">التحليل البصري الشامل للذكاء الاصطناعي</h2>
            {analysis && (
              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold rounded-sm border shrink-0 ${threatBadge.cls}`}>
                <ThreatIcon className="w-3 h-3" />
                <span>{threatBadge.label}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {lastScanTime && (
              <span className="font-mono-nums text-[10px] text-[#00F0FF]/85">{lastScanTime}</span>
            )}
            <button
              onClick={onTriggerScan}
              disabled={!isCameraActive || isScanning || cooldownSeconds > 0}
              className="flex items-center gap-1 px-2.5 py-1 min-h-[28px] text-[10px] font-bold rounded-sm border border-[#00F0FF]/55 bg-[#00F0FF]/12 hover:bg-[#00F0FF]/25 text-[#00F0FF] whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#00F0FF]"
            >
              <RefreshCw className={`w-3 h-3 ${isScanning ? 'animate-spin' : ''}`} />
              <span>
                {isScanning
                  ? 'جاري المسح...'
                  : cooldownSeconds > 0
                  ? `انتظر ${cooldownSeconds}ث`
                  : 'فحص شامل'}
              </span>
            </button>
            {analysis && (
              <button
                onClick={() => setIsExpanded(true)}
                title="عرض التقرير الكامل"
                className="flex items-center gap-1 px-2 py-1 min-h-[28px] text-[10px] font-semibold rounded-sm border border-[#00FF41]/40 bg-black/50 hover:bg-[#00FF41]/15 text-[#00FF41] whitespace-nowrap shrink-0 transition-colors"
              >
                <Maximize2 className="w-3 h-3" />
                <span className="hidden sm:inline">التقرير</span>
              </button>
            )}
          </div>
        </div>

        {/* Rate-limit / Error Banner */}
        {scanError && (
          <div className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-400/45 rounded-sm px-2.5 py-1.5 mb-2 flex items-center justify-between gap-2">
            <span className="truncate">{scanError}</span>
            {cooldownSeconds > 0 && (
              <span className="font-mono-nums text-[10px] font-bold text-amber-300 shrink-0">
                {cooldownSeconds}s
              </span>
            )}
          </div>
        )}

        {/* Compact Structured Intelligence Grid */}
        {!analysis ? (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-emerald-100/70 py-1.5 px-2 bg-black/45 border border-[#00FF41]/15 rounded-sm">
            <span>
              {isCameraActive
                ? isScanning
                  ? 'جاري تحليل كامل المشهد والأشخاص والأغراض والنصوص بدقة عالية...'
                  : cooldownSeconds > 0
                  ? `في انتظار انتهاء فترة التهدئة (${cooldownSeconds} ثانية)...`
                  : 'سيبدأ التحليل الشامل لكل ما تراه الكاميرا تلقائياً...'
                : 'بانتظار تشغيل الكاميرا لتحليل المشهد والأشخاص والأغراض والنصوص المقروءة.'}
            </span>
            <span dir="ltr" className="font-mono-nums text-[9px] text-[#00FF41]/60 shrink-0">
              PACKET_SNIFFER :: AES-256 STREAM
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
            {/* Scene & Subject */}
            <div className="bg-black/50 border border-[#00FF41]/20 rounded-sm p-2 min-w-0">
              <div className="text-[10px] font-bold text-[#00F0FF] mb-0.5">المشهد والشخص</div>
              <p className="text-emerald-50/90 leading-snug line-clamp-2">{analysis.sceneSummary}</p>
              <p className="text-emerald-200/75 leading-snug line-clamp-1 mt-0.5 text-[10px]">{analysis.subjectAnalysis}</p>
            </div>

            {/* Environment & OCR */}
            <div className="bg-black/50 border border-[#00FF41]/20 rounded-sm p-2 min-w-0">
              <div className="text-[10px] font-bold text-amber-300 mb-0.5">البيئة والنصوص المقروءة</div>
              <p className="text-emerald-50/85 leading-snug line-clamp-2">{analysis.environmentAndLighting}</p>
              <p className="text-fuchsia-300/90 leading-snug line-clamp-1 mt-0.5 text-[10px]">
                نصوص: {analysis.visibleText || 'لا توجد نصوص مقروءة'}
              </p>
            </div>

            {/* Exhaustive Detected Items */}
            <div className="bg-black/50 border border-[#00FF41]/20 rounded-sm p-2 min-w-0">
              <div className="flex items-center justify-between text-[10px] font-bold text-[#00FF41] mb-1">
                <span>العناصر المرصودة بالكادر</span>
                <span className="font-mono-nums text-[#00F0FF]">{analysis.detectedItems?.length || 0}</span>
              </div>
              <div className="flex flex-wrap gap-1 max-h-11 overflow-hidden">
                {(analysis.detectedItems || []).slice(0, 6).map((item, idx) => (
                  <span
                    key={`${item.name}-${idx}`}
                    title={item.detail}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] bg-[#00FF41]/10 border border-[#00FF41]/30 rounded-sm text-emerald-100 truncate max-w-[140px]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00F0FF] shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Expanded Full Intelligence Dossier Modal */}
      {isExpanded && analysis && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm pointer-events-auto"
          onClick={() => setIsExpanded(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#030a05] border border-[#00FF41]/55 rounded-sm p-5 max-w-2xl w-full shadow-[0_0_45px_rgba(0,255,65,0.22)] max-h-[88vh] overflow-y-auto space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#00FF41]/25 pb-3">
              <div className="flex items-center gap-2">
                <ScanSearch className="w-5 h-5 text-[#00F0FF]" />
                <h3 className="text-base font-bold text-[#00FF41]">التقرير الاستخباراتي البصري الكامل</h3>
              </div>
              <button
                onClick={() => setIsExpanded(false)}
                aria-label="إغلاق"
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-sm border border-[#00FF41]/35 bg-black/60 hover:bg-[#00FF41]/20 text-[#00FF41]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`flex items-center justify-between gap-2 px-3 py-2 rounded-sm border ${threatBadge.cls}`}>
              <span className="flex items-center gap-1.5 font-bold">
                <ThreatIcon className="w-4 h-4" />
                <span>{threatBadge.label}</span>
              </span>
              <span>{analysis.threatReason}</span>
            </div>

            <div className="bg-black/50 border border-[#00FF41]/20 rounded-sm p-3">
              <div className="font-bold text-[#00F0FF] mb-1">ملخص المشهد العام</div>
              <p className="text-emerald-50/95 leading-relaxed">{analysis.sceneSummary}</p>
            </div>

            <div className="bg-black/50 border border-[#00FF41]/20 rounded-sm p-3">
              <div className="font-bold text-[#00FF41] mb-1 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#00F0FF]" />
                <span>تحليل الشخص والوضعية</span>
              </div>
              <p className="text-emerald-50/90 leading-relaxed">{analysis.subjectAnalysis}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-black/50 border border-[#00FF41]/20 rounded-sm p-3">
                <div className="font-bold text-amber-300 mb-1 flex items-center gap-1.5">
                  <SunMedium className="w-4 h-4" />
                  <span>البيئة والإضاءة</span>
                </div>
                <p className="text-emerald-50/85 leading-relaxed">{analysis.environmentAndLighting}</p>
              </div>
              <div className="bg-black/50 border border-[#00FF41]/20 rounded-sm p-3">
                <div className="font-bold text-fuchsia-300 mb-1 flex items-center gap-1.5">
                  <FileText className="w-4 h-4" />
                  <span>النصوص والشاشات المقروءة</span>
                </div>
                <p className="text-emerald-50/85 leading-relaxed">{analysis.visibleText || 'لا توجد نصوص مقروءة'}</p>
              </div>
            </div>

            {Array.isArray(analysis.detectedItems) && analysis.detectedItems.length > 0 && (
              <div className="bg-black/50 border border-[#00FF41]/20 rounded-sm p-3">
                <div className="font-bold text-[#00FF41] mb-2 flex items-center justify-between">
                  <span>كافة العناصر المرصودة</span>
                  <span className="font-mono-nums text-[#00F0FF]">{analysis.detectedItems.length}</span>
                </div>
                <ul className="space-y-1.5">
                  {analysis.detectedItems.map((item, idx) => (
                    <li
                      key={`${item.name}-${idx}`}
                      className="flex items-start justify-between gap-3 py-1 border-b border-[#00FF41]/10 last:border-b-0"
                    >
                      <span className="font-semibold text-emerald-200 shrink-0">· {item.name}</span>
                      <span className="text-emerald-100/75 text-left">{item.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
