/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Trophy } from 'lucide-react';

type GameState = 'START' | 'PLAYING' | 'GAMEOVER';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>('START');
  const [score, setScore] = useState(0);
  const [milestone, setMilestone] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animFrameId: number;
    let isRunning = true;

    // --- State Variables ---
    let width = canvas.width;
    let height = canvas.height;
    let currentGameState: GameState = 'START';

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      if (ground) ground.y = height - Math.max(100, height * 0.15);
      if (cube && currentGameState === 'START') {
         cube.x = width * 0.35;
      }
    };

    window.addEventListener('resize', resize);

    // Color generation for Cube (Vibrant high-contrast)
    const hslToRgb = (h: number, s: number, l: number) => {
      s /= 100;
      l /= 100;
      const k = (n: number) => (n + h / 30) % 12;
      const a = s * Math.min(l, 1 - l);
      const f = (n: number) =>
        l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
      return [
        Math.round(255 * f(0)),
        Math.round(255 * f(8)),
        Math.round(255 * f(4)),
      ];
    };

    const pickRandomVibrantColor = () => {
      const hue = Math.floor(Math.random() * 360);
      return hslToRgb(hue, 85, 55); 
    };

    let targetCubeColor = pickRandomVibrantColor();
    let currentCubeColor = [...targetCubeColor];

    // --- Game Entities ---
    const gravity = 0.55; // Slightly gentler gravity for older players
    const jumpForce = -11.5;
    const size = 50; // Larger cube for better visibility

    let currentScore = 0;

    let cube = {
      x: 0,
      y: 0,
      vy: 0,
      scaleX: 1,
      scaleY: 1,
      targetScaleX: 1,
      targetScaleY: 1,
      rotation: 0,
      jumpsLeft: 2, // Double jump feature
    };

    let ground = {
      y: 0,
      height: 1000,
    };

    interface Obstacle {
      x: number;
      width: number;
      height: number;
      passed: boolean;
    }
    let obstacles: Obstacle[] = [];
    let baseSpeed = 4.0; // Starts slow

    interface Particle {
      x: number; y: number; vx: number; vy: number; life: number; maxLife: number; size: number; color: number[];
    }
    let particles: Particle[] = [];

    let successFlash = 0; 
    let milestoneMessageTime = 0;

    // --- Actions ---
    const spawnParticles = (x: number, y: number, color: number[], count: number = 6) => {
      for (let i = 0; i < count; i++) {
        particles.push({
          x: x,
          y: y,
          vx: (Math.random() - 0.5) * 8,
          vy: -Math.random() * 5 - 2,
          life: 1,
          maxLife: 0.5 + Math.random() * 0.5,
          size: 5 + Math.random() * 8,
          color: [...color]
        });
      }
    };

    const setSquash = (sx: number, sy: number) => {
      cube.scaleX = sx;
      cube.scaleY = sy;
      cube.targetScaleX = 1;
      cube.targetScaleY = 1;
    };

    // --- Reset Game ---
    const resetGame = () => {
      resize();
      cube.x = width * 0.35; // Moved further from the edge (center-focus area)
      cube.y = ground.y - size / 2;
      cube.vy = 0;
      cube.scaleX = 1;
      cube.scaleY = 1;
      cube.targetScaleX = 1;
      cube.targetScaleY = 1;
      cube.rotation = 0;
      cube.jumpsLeft = 2;

      obstacles = [];
      particles = [];
      currentScore = 0;
      setScore(0);
      setMilestone(0);
      milestoneMessageTime = 0;
      baseSpeed = 4.0;

      targetCubeColor = pickRandomVibrantColor();
      currentCubeColor = [...targetCubeColor];
      
      currentGameState = 'PLAYING';
      setGameState('PLAYING');
    };

    // --- Update Loop ---
    const update = () => {
      if (currentGameState !== 'PLAYING') return;

      // Color transition
      currentCubeColor[0] += (targetCubeColor[0] - currentCubeColor[0]) * 0.1;
      currentCubeColor[1] += (targetCubeColor[1] - currentCubeColor[1]) * 0.1;
      currentCubeColor[2] += (targetCubeColor[2] - currentCubeColor[2]) * 0.1;

      // Feedback fade
      if (successFlash > 0) successFlash -= 0.05;
      if (milestoneMessageTime > 0) milestoneMessageTime -= 0.016;

      // Physics
      cube.vy += gravity;
      cube.y += cube.vy;
      
      // Rotate while in air
      if (cube.y < ground.y - size / 2) {
        cube.rotation += 0.05;
      }

      // Smooth scale recovery
      cube.scaleX += (cube.targetScaleX - cube.scaleX) * 0.15;
      cube.scaleY += (cube.targetScaleY - cube.scaleY) * 0.15;

      // Ground Collision
      if (cube.y >= ground.y - (size * cube.scaleY) / 2) {
        if (cube.vy > 2) {
          // Landed! Heavy Squash & Juice Splash
          setSquash(1.7, 0.4);
          cube.rotation = Math.round(cube.rotation / (Math.PI / 2)) * (Math.PI / 2); // snap to nearest 90deg
          spawnParticles(cube.x, ground.y, currentCubeColor, 5); // Juice splash particles
        }
        cube.y = ground.y - (size * cube.scaleY) / 2;
        cube.vy = 0;
        cube.jumpsLeft = 2; // Reset double jumps
      }

      // Obstacle management (Manageable speed, increasing gradually)
      const currentSpeed = baseSpeed + (currentScore * 0.08);

      // Spawn closer to maintain a consistent rhythm but don't rush
      const spawnDistance = Math.max(350, 600 - (currentScore * 10));
      if (obstacles.length === 0 || (width - obstacles[obstacles.length - 1].x) > spawnDistance) {
         obstacles.push({
            x: width + 50,
            width: 45 + Math.random() * 25,
            height: 40 + Math.random() * 45,
            passed: false
         });
      }

      for (let i = obstacles.length - 1; i >= 0; i--) {
        const obs = obstacles[i];
        obs.x -= currentSpeed;

        // Passed obstacle -> feedback
        if (!obs.passed && cube.x > obs.x + obs.width) {
           obs.passed = true;
           currentScore++;
           setScore(currentScore);
           successFlash = 1.0; // Trigger haptic/visual flash feedback
           
           // Milestones every 5
           if (currentScore > 0 && currentScore % 5 === 0) {
              milestoneMessageTime = 3.5; 
              setMilestone(currentScore);
           }
        }

        // Hit obstacle?
        const hitX = cube.x + size / 2 > obs.x && cube.x - size / 2 < obs.x + obs.width;
        const hitY = cube.y + size / 2 > ground.y - obs.height;
        if (hitX && hitY) {
           currentGameState = 'GAMEOVER';
           setGameState('GAMEOVER');
           setSquash(2.5, 0.1); // flat death
           spawnParticles(cube.x, cube.y, currentCubeColor, 15);
        }

        if (obs.x + obs.width < -100) {
           obstacles.splice(i, 1);
        }
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += gravity * 0.8;
        p.life -= 0.025;
        if (p.life <= 0) particles.splice(i, 1);
      }
    };

    // --- Draw Loop ---
    const draw = () => {
      // High contrast clean background
      ctx.fillStyle = '#F4F4F5'; // Very light gray
      ctx.fillRect(0, 0, width, height);

      // Flash background on successful jump (visual feedback)
      if (successFlash > 0) {
         ctx.fillStyle = `rgba(100, 255, 100, ${successFlash * 0.2})`;
         ctx.fillRect(0, 0, width, height);
      }

      // Draw Ground
      ctx.fillStyle = '#18181B'; // High contrast dark ground
      ctx.fillRect(0, ground.y, width, height - ground.y);

      if (currentGameState === 'START') {
        cube.y = ground.y - size/2;
      }

      // Find next obstacle to evaluate optimal jump cue
      let nextObs = obstacles.find(o => !o.passed);
      let showGlow = false;
      if (nextObs && currentGameState === 'PLAYING') {
         const distToObs = nextObs.x - cube.x;
         // Clear visual cue (optimal time to jump)
         if (distToObs > 40 && distToObs < 200 && cube.y >= ground.y - (size * cube.scaleY) / 2 - 5) {
            showGlow = true;
         }
      }

      // Draw Obstacles
      for (const obs of obstacles) {
        // Dark, clear obstacle with solid borders
        ctx.fillStyle = '#27272A'; 
        ctx.beginPath();
        ctx.roundRect(obs.x, ground.y - obs.height, obs.width, obs.height, [8, 8, 0, 0]);
        ctx.fill();
        
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      // Draw Particles
      for (const p of particles) {
         ctx.fillStyle = `rgba(${p.color.join(',')}, ${Math.max(0, p.life)})`;
         ctx.beginPath();
         // rounded droplet
         ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
         ctx.fill();
         ctx.strokeStyle = `rgba(0,0,0, ${Math.max(0, p.life)})`;
         ctx.lineWidth = 2;
         ctx.stroke();
      }

      // Draw Cube
      ctx.save();
      ctx.translate(cube.x, cube.y);
      ctx.rotate(cube.rotation);
      
      // Slight scale pop on successful clear
      const popScale = 1 + (successFlash * 0.15);
      ctx.scale(cube.scaleX * popScale, cube.scaleY * popScale);

      // Coordination Cue: Gold Glow when it's time to jump
      if (showGlow) {
         ctx.shadowColor = 'rgba(250, 204, 21, 0.9)';
         ctx.shadowBlur = 30;
         ctx.strokeStyle = 'rgba(250, 204, 21, 1)';
         ctx.lineWidth = 8;
         ctx.beginPath();
         ctx.roundRect(-size / 2 - 4, -size / 2 - 4, size + 8, size + 8, 14);
         ctx.stroke();
      } else {
         // Default Soft shadow
         ctx.shadowColor = 'rgba(0,0,0,0.3)';
         ctx.shadowBlur = 20;
         ctx.shadowOffsetY = 12;
      }

      ctx.fillStyle = `rgb(${currentCubeColor.join(',')})`;
      ctx.beginPath();
      ctx.roundRect(-size / 2, -size / 2, size, size, 12);
      ctx.fill();
      
      // High contrast thick border
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Inner details
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.roundRect(-size / 2 + 8, -size / 2 + 8, size - 20, size - 20, 6);
      ctx.fill();

      ctx.restore();

      // Milestone Celebration Overlay
      if (milestoneMessageTime > 0) {
         ctx.save();
         const alpha = Math.min(1, milestoneMessageTime);
         ctx.fillStyle = `rgba(249, 115, 22, ${alpha})`; // Bright Orange
         ctx.font = '900 64px system-ui, sans-serif';
         ctx.textAlign = 'center';
         
         // Pulsing zoom effect
         const pulse = 1 + Math.sin(milestoneMessageTime * 8) * 0.05;
         ctx.translate(width / 2, height * 0.25);
         ctx.scale(pulse, pulse);
         
         const text = `🎉 MILESTONE ${milestone}! 🎉`;
         ctx.fillText(text, 0, 0);
         
         ctx.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
         ctx.lineWidth = 4;
         ctx.strokeText(text, 0, 0);
         ctx.restore();
      }
    };

    const loop = () => {
      if (!isRunning) return;
      update();
      draw();
      animFrameId = requestAnimationFrame(loop);
    };

    resize();
    loop();

    // --- Interaction ---
    const handleJump = () => {
      if (currentGameState === 'START' || currentGameState === 'GAMEOVER') {
         return;
      }
      
      // Allow Double Jump
      if (cube.jumpsLeft > 0) {
        cube.vy = jumpForce;
        // Jelly stretch effect
        setSquash(0.6, 1.5); 
        targetCubeColor = pickRandomVibrantColor();
        cube.jumpsLeft--;
        spawnParticles(cube.x, cube.y + size/2, currentCubeColor, 3); // minor puff on jump
      }
    };

    const inputHandler = (e: Event) => {
       e.preventDefault(); 
       handleJump();
    };

    window.addEventListener('mousedown', inputHandler);
    window.addEventListener('touchstart', inputHandler, { passive: false });
    window.addEventListener('keydown', (e) => {
       if (e.code === 'Space') {
          e.preventDefault();
          handleJump();
       }
    });

    // Expose reset to component scope
    (window as any).__resetGame = resetGame;

    return () => {
      isRunning = false;
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousedown', inputHandler);
      window.removeEventListener('touchstart', inputHandler);
    };
  }, []);

  return (
    <div className="relative w-full h-screen overflow-hidden selection:bg-transparent bg-[#F4F4F5]">
      <canvas
        ref={canvasRef}
        className="block touch-none"
      />
      
      {/* UI Overlay */}
      <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
         {gameState === 'PLAYING' && (
            <div className="absolute top-8 left-10 text-8xl font-black text-gray-800 tracking-tighter drop-shadow-xl select-none">
               {score}
            </div>
         )}
         
         {gameState === 'START' && (
            <div className="flex flex-col items-center pointer-events-auto transition-opacity duration-300">
               <h1 className="text-7xl md:text-8xl font-black text-gray-900 mb-6 tracking-tighter drop-shadow-lg text-center">JELLY JUMP</h1>
               <div className="bg-white p-6 md:p-8 rounded-3xl shadow-2xl border-4 border-gray-200 max-w-md w-[90%] mb-10">
                 <h3 className="font-extrabold text-2xl mb-4 text-gray-900 text-center border-b-2 pb-2">How to Play</h3>
                 <ul className="text-gray-700 font-semibold space-y-4 text-base md:text-lg">
                    <li className="flex items-start gap-2">
                       <span className="text-blue-600 bg-blue-100 px-2 rounded">1</span> 
                       <span><strong>Tap or Click</strong> anywhere to jump.</span>
                    </li>
                    <li className="flex items-start gap-2">
                       <span className="text-blue-600 bg-blue-100 px-2 rounded">2</span> 
                       <span><strong>Double Tap</strong> quickly to jump twice.</span>
                    </li>
                    <li className="flex items-start gap-2">
                       <span className="text-yellow-600 bg-yellow-100 px-2 rounded">★</span> 
                       <span>Watch for the <strong>Gold Glow</strong> â it's the perfect time to jump!</span>
                    </li>
                 </ul>
               </div>
               <button 
                  onClick={() => (window as any).__resetGame?.()}
                  className="bg-purple-600 text-white hover:bg-purple-700 px-12 py-6 rounded-full font-black uppercase tracking-widest text-xl md:text-2xl transition-transform active:scale-95 flex items-center gap-3 shadow-[0_10px_0_#581c87] active:shadow-[0_0px_0_#581c87] active:translate-y-2 border-4 border-purple-900"
               >
                  <Play size={28} fill="currentColor" /> Start Game
               </button>
            </div>
         )}

         {gameState === 'GAMEOVER' && (
            <div className="flex flex-col items-center pointer-events-auto animate-in fade-in zoom-in duration-300">
               <div className="bg-white px-12 py-10 rounded-3xl shadow-2xl border-8 border-gray-900 text-center mb-10">
                  <p className="text-gray-500 font-black uppercase tracking-widest text-xl mb-2">Final Score</p>
                  <h2 className="text-9xl font-black text-gray-900 mb-4 tracking-tighter drop-shadow-md">{score}</h2>
                  {score > 0 && score % 5 === 0 && (
                     <p className="text-orange-500 font-bold flex justify-center items-center gap-2 text-xl bg-orange-100 py-2 rounded-lg">
                        <Trophy size={24}/> Milestone Cleared!
                     </p>
                  )}
               </div>
               <button 
                  onClick={() => (window as any).__resetGame?.()}
                  className="bg-blue-600 text-white hover:bg-blue-700 px-12 py-6 rounded-full font-black uppercase tracking-widest text-xl md:text-2xl transition-transform active:scale-95 flex items-center gap-3 shadow-[0_10px_0_#1e3a8a] active:shadow-[0_0px_0_#1e3a8a] active:translate-y-2 border-4 border-blue-900"
               >
                  <RotateCcw size={28} strokeWidth={3} /> Play Again
               </button>
            </div>
         )}
      </div>
    </div>
  );
}
