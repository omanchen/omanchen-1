import React, { useRef, useEffect } from 'react';

interface VisualizerProps {
  audioData: Uint8Array;
  colorClass?: string;
}

const Visualizer: React.FC<VisualizerProps> = ({ audioData, colorClass = "bg-purple-500" }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    const barWidth = (width / audioData.length) * 2.5;
    let barHeight;
    let x = 0;

    // Extract color from Tailwind class is tricky in canvas, so we default to a hex
    // mapping simple classes to hex or just using a gradient.
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#a855f7'); // Purple 500
    gradient.addColorStop(1, '#ec4899'); // Pink 500

    ctx.fillStyle = gradient;

    for (let i = 0; i < audioData.length; i++) {
      barHeight = audioData[i] / 2; // Scale down

      ctx.fillRect(x, height - barHeight, barWidth, barHeight);

      x += barWidth + 1;
    }
  }, [audioData]);

  return (
    <canvas 
      ref={canvasRef} 
      width={300} 
      height={100} 
      className="w-full h-24 rounded-lg opacity-80"
    />
  );
};

export default Visualizer;
