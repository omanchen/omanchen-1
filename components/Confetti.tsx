
import React, { useEffect, useState } from 'react';

const colors = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#a78bfa', '#f472b6'];

interface Particle {
  id: number;
  x: number;
  y: number;
  color: string;
  rotation: number;
  delay: number;
}

const Confetti: React.FC = () => {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    const newParticles = Array.from({ length: 50 }).map((_, i) => ({
      id: i,
      x: Math.random() * 100, // percentage
      y: -10 - Math.random() * 20, // start above screen
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360,
      delay: Math.random() * 0.5,
    }));
    setParticles(newParticles);
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {particles.map((p) => (
        <div
          key={p.id}
          style={{
            position: 'absolute',
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: '10px',
            height: '10px',
            backgroundColor: p.color,
            transform: `rotate(${p.rotation}deg)`,
            animation: `fall 3s linear forwards ${p.delay}s`,
          }}
        />
      ))}
      <style>
        {`
          @keyframes fall {
            0% { top: -10%; transform: rotate(0deg) translateX(0); opacity: 1; }
            100% { top: 110%; transform: rotate(720deg) translateX(50px); opacity: 0; }
          }
        `}
      </style>
    </div>
  );
};

export default Confetti;
