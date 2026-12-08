import React, { useEffect, useRef, useState } from 'react';

interface AudioSpectrumProps {
  analyser: AnalyserNode | null;
  isActive: boolean;
  accentHex: string;
}

export const AudioSpectrum: React.FC<AudioSpectrumProps> = ({ analyser, isActive, accentHex }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dbLevel, setDbLevel] = useState<string>('-60.0');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    const barCount = 32;
    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(barCount);
    const timeData = analyser ? new Uint8Array(analyser.fftSize) : new Uint8Array(128);
    const peaks = new Float32Array(barCount);
    let lastDbUpdate = 0;

    const render = (time: number) => {
      animId = requestAnimationFrame(render);
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);

      let rms = 0;
      if (analyser && isActive) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const v = (timeData[i] - 128) / 128;
          sumSq += v * v;
        }
        rms = Math.sqrt(sumSq / timeData.length);
      } else if (isActive) {
        rms = 0.08 + 0.04 * Math.abs(Math.sin(time * 0.005));
      }

      if (time - lastDbUpdate > 120) {
        const db = isActive ? Math.max(-60, Math.min(0, 20 * Math.log10(Math.max(rms, 0.001)))) : -60.0;
        setDbLevel(db.toFixed(1));
        lastDbUpdate = time;
      }

      // Tactical grid lines
      ctx.strokeStyle = 'rgba(0, 255, 65, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.5);
      ctx.lineTo(width, height * 0.5);
      ctx.stroke();

      // Mirrored tactical audio bars (Matrix green + amber + cyan like intercept scope)
      const gap = 2;
      const barWidth = (width - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        let norm = 0.06;
        if (isActive) {
          if (analyser) {
            const idx = Math.floor((i / barCount) * Math.min(freqData.length, 48));
            norm = Math.max(0.08, freqData[idx] / 255);
          } else {
            norm = 0.22 + 0.55 * Math.abs(Math.sin(time * 0.004 + i * 0.45));
          }
        }

        if (norm > peaks[i]) {
          peaks[i] = norm;
        } else {
          peaks[i] = Math.max(norm, peaks[i] - 0.015);
        }

        const halfH = Math.max(2, norm * (height * 0.44));
        const x = i * (barWidth + gap);
        const ratio = i / barCount;
        const barColor =
          ratio < 0.45 ? '#00FF41' : ratio < 0.78 ? '#FFB000' : accentHex || '#00F0FF';

        ctx.fillStyle = barColor;
        ctx.globalAlpha = isActive ? 0.6 : 0.18;
        ctx.fillRect(x, height * 0.5 - halfH, barWidth, halfH * 2);

        if (isActive) {
          const peakH = peaks[i] * (height * 0.44);
          ctx.fillStyle = '#E6FFE6';
          ctx.globalAlpha = 0.85;
          ctx.fillRect(x, height * 0.5 - peakH, barWidth, 1.2);
          ctx.fillRect(x, height * 0.5 + peakH, barWidth, 1.2);
        }
      }

      // Live real-time waveform trace overlaid on top
      ctx.beginPath();
      ctx.strokeStyle = isActive ? '#00F0FF' : 'rgba(0, 255, 65, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = isActive ? 0.95 : 0.4;
      const sliceCount = analyser ? Math.min(timeData.length, 96) : 48;
      for (let i = 0; i < sliceCount; i++) {
        const x = (i / (sliceCount - 1)) * width;
        let sample = 0;
        if (isActive) {
          sample = analyser
            ? (timeData[i] - 128) / 128
            : Math.sin(time * 0.012 + i * 0.35) * 0.3;
        }
        const y = height * 0.5 + sample * (height * 0.42);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [analyser, isActive, accentHex]);

  const numericDb = parseFloat(dbLevel);
  const isHotDb = isActive && numericDb > -12;

  return (
    <div className="space-y-1">
      <canvas
        ref={canvasRef}
        width={290}
        height={44}
        className="w-full h-11 rounded-sm bg-black/70 border border-[#00FF41]/30"
      />
      <div dir="ltr" className="flex items-center justify-between text-[10px] font-mono-nums">
        <span className={isHotDb ? 'text-amber-300 font-semibold' : 'text-[#00FF41]/90'}>
          SIGNAL DB: {dbLevel} dB
        </span>
        <span className="text-[#00F0FF]/85">FREQ: 48.0 kHz</span>
      </div>
    </div>
  );
};
