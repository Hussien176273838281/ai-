import React, { useEffect, useRef } from 'react';

interface HackerMatrixBgProps {
  dimmed?: boolean;
}

const GLYPHS = '01أبتثجحخدذرزسشصضطظعغفقكلمنهويABCDEF0123456789∑∆Ωλ';

export const HackerMatrixBg: React.FC<HackerMatrixBgProps> = ({ dimmed = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    const fontSize = 15;
    let columns = Math.floor(width / fontSize);
    let drops = Array.from({ length: columns }, () => Math.random() * -45);
    let speeds = Array.from({ length: columns }, () => 0.7 + Math.random() * 0.65);
    let isAccentCol = Array.from({ length: columns }, (_, i) => i % 9 === 0);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      columns = Math.floor(width / fontSize);
      drops = Array.from({ length: columns }, () => Math.random() * -45);
      speeds = Array.from({ length: columns }, () => 0.7 + Math.random() * 0.65);
      isAccentCol = Array.from({ length: columns }, (_, i) => i % 9 === 0);
    };

    window.addEventListener('resize', handleResize);

    let animId: number;
    let lastTime = 0;

    const draw = (time: number) => {
      animId = requestAnimationFrame(draw);
      if (time - lastTime < 45) return;
      lastTime = time;

      ctx.fillStyle = dimmed ? 'rgba(2, 6, 3, 0.28)' : 'rgba(2, 6, 3, 0.11)';
      ctx.fillRect(0, 0, width, height);

      ctx.font = `600 ${fontSize}px "IBM Plex Mono", "Cairo", monospace`;

      for (let i = 0; i < drops.length; i++) {
        const char = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        const x = i * fontSize;
        const y = drops[i] * fontSize;

        // Bright Matrix movie head character
        const isBrightHead = Math.random() > 0.25;
        if (isBrightHead) {
          ctx.fillStyle = isAccentCol[i] ? '#B8FFFF' : '#D9FFD9';
          ctx.globalAlpha = dimmed ? 0.35 : 0.92;
          ctx.fillText(char, x, y);
        }

        // Trailing phosphor character one step above
        const trailChar = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        ctx.fillStyle = isAccentCol[i] ? '#00F0FF' : '#00FF41';
        ctx.globalAlpha = dimmed ? 0.2 : 0.72;
        ctx.fillText(trailChar, x, y - fontSize);

        if (y > height && Math.random() > 0.972) {
          drops[i] = 0;
        }
        drops[i] += speeds[i];
      }
      ctx.globalAlpha = 1;
    };

    if (!prefersReducedMotion) {
      animId = requestAnimationFrame(draw);
    } else {
      ctx.fillStyle = '#020603';
      ctx.fillRect(0, 0, width, height);
    }

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [dimmed]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-500 ${
        dimmed ? 'opacity-40' : 'opacity-90'
      }`}
    />
  );
};
