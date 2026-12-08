'use client';

import { Sun, Moon } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

interface Particle {
  id: number;
  delay: number;
  duration: number;
}

interface CinematicThemeSwitcherProps {
  isDark?: boolean;
  onToggle?: () => void;
  compact?: boolean;
}

export default function CinematicThemeSwitcher({
  isDark: controlledIsDark,
  onToggle,
  compact = false,
}: CinematicThemeSwitcherProps) {
  const [mounted, setMounted] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [isAnimating, setIsAnimating] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const [fallbackDark, setFallbackDark] = useState(false);
  const isDark = mounted ? (controlledIsDark ?? fallbackDark) : false;

  useEffect(() => {
    setMounted(true);
    setFallbackDark(document.documentElement.dataset.theme === 'dark');
  }, []);

  const generateParticles = () => {
    const newParticles: Particle[] = [];
    const particleCount = 3;

    for (let i = 0; i < particleCount; i++) {
      newParticles.push({
        id: i,
        delay: i * 0.1,
        duration: 0.6 + i * 0.1,
      });
    }

    setParticles(newParticles);
    setIsAnimating(true);

    setTimeout(() => {
      setIsAnimating(false);
      setParticles([]);
    }, 1000);
  };

  const handleToggle = () => {
    generateParticles();
    if (onToggle) {
      onToggle();
    } else {
      const next = isDark ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      setFallbackDark(next === 'dark');
    }
  };

  if (!mounted) {
    return (
      <div className="relative inline-block">
        <div
          className={
            compact
              ? 'relative flex h-[38px] w-[68px] items-center rounded-full bg-gray-200 p-1'
              : 'relative flex h-[64px] w-[104px] items-center rounded-full bg-gray-200 p-1'
          }
        />
      </div>
    );
  }

  return (
    <div className="relative inline-block">
      {/* SVG Filter for Film Grain Texture */}
      <svg className="absolute w-0 h-0" aria-hidden="true">
        <defs>
          <filter id="grain-light">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.9"
              numOctaves="4"
              result="noise"
            />
            <feColorMatrix
              in="noise"
              type="saturate"
              values="0"
              result="desaturatedNoise"
            />
            <feComponentTransfer in="desaturatedNoise" result="lightGrain">
              <feFuncA type="linear" slope="0.3" />
            </feComponentTransfer>
            <feBlend in="SourceGraphic" in2="lightGrain" mode="overlay" />
          </filter>

          <filter id="grain-dark">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.9"
              numOctaves="4"
              result="noise"
            />
            <feColorMatrix
              in="noise"
              type="saturate"
              values="0"
              result="desaturatedNoise"
            />
            <feComponentTransfer in="desaturatedNoise" result="darkGrain">
              <feFuncA type="linear" slope="0.5" />
            </feComponentTransfer>
            <feBlend in="SourceGraphic" in2="darkGrain" mode="overlay" />
          </filter>
        </defs>
      </svg>

      {/* Pill-shaped track container */}
      <motion.button
        ref={toggleRef}
        type="button"
        onClick={handleToggle}
        className={
          compact
            ? 'relative flex h-[38px] w-[68px] items-center rounded-full p-[4px] transition-all duration-300 focus:outline-none cursor-pointer'
            : 'relative flex h-[64px] w-[104px] items-center rounded-full p-[6px] transition-all duration-300 focus:outline-none cursor-pointer'
        }
        style={{
          background: isDark
            ? 'radial-gradient(ellipse at top left, #292929 0%, #1c1c1c 45%, #121212 100%)'
            : 'radial-gradient(ellipse at top left, #FFFDF9 0%, #F2ECE4 45%, #E7DED6 100%)',
          boxShadow: isDark
            ? `
              inset 4px 4px 10px rgba(0, 0, 0, 0.9),
              inset -4px -4px 10px rgba(201, 167, 107, 0.14),
              inset 0 2px 4px rgba(0, 0, 0, 0.95),
              inset 0 -2px 4px rgba(255, 255, 255, 0.05),
              0 1px 1px rgba(255, 255, 255, 0.04),
              0 4px 12px rgba(0, 0, 0, 0.45)
            `
            : `
              inset 4px 4px 10px rgba(141, 129, 121, 0.28),
              inset -4px -4px 10px rgba(255, 253, 249, 0.95),
              inset 0 2px 4px rgba(141, 129, 121, 0.2),
              inset 0 -2px 4px rgba(255, 255, 255, 0.9),
              0 1px 2px rgba(255, 255, 255, 0.9),
              0 4px 12px rgba(39, 32, 44, 0.08)
            `,
          border: isDark
            ? '1.5px solid rgba(201, 167, 107, 0.32)'
            : '1.5px solid rgba(141, 129, 121, 0.38)',
          position: 'relative',
        }}
        aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
        role="switch"
        aria-checked={isDark}
        whileTap={{ scale: 0.98 }}
      >
        {/* Deep inner groove/rim effect */}
        <div
          className="absolute inset-[3px] rounded-full pointer-events-none"
          style={{
            boxShadow: isDark
              ? 'inset 0 2px 6px rgba(0, 0, 0, 0.85), inset 0 -1px 3px rgba(201, 167, 107, 0.12)'
              : 'inset 0 2px 6px rgba(141, 129, 121, 0.25), inset 0 -1px 3px rgba(255, 253, 249, 0.85)',
          }}
        />

        {/* Multi-layer glossy overlay */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background: isDark
              ? `
                radial-gradient(ellipse at top, rgba(201, 167, 107, 0.1) 0%, transparent 50%),
                linear-gradient(to bottom, rgba(255, 255, 255, 0.06) 0%, transparent 30%, transparent 70%, rgba(0, 0, 0, 0.3) 100%)
              `
              : `
                radial-gradient(ellipse at top, rgba(255, 253, 249, 0.85) 0%, transparent 50%),
                linear-gradient(to bottom, rgba(255, 253, 249, 0.7) 0%, transparent 30%, transparent 70%, rgba(141, 129, 121, 0.12) 100%)
              `,
            mixBlendMode: 'overlay',
          }}
        />

        {/* Ambient occlusion effect */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            boxShadow: isDark
              ? 'inset 0 0 15px rgba(0, 0, 0, 0.5)'
              : 'inset 0 0 15px rgba(141, 129, 121, 0.14)',
          }}
        />

        {/* Background Icons */}
        <div className={compact ? 'absolute inset-0 flex items-center justify-between px-2.5' : 'absolute inset-0 flex items-center justify-between px-4'}>
          <Sun size={compact ? 14 : 20} style={{ color: isDark ? 'rgba(244, 239, 230, 0.55)' : '#B94734' }} />
          <Moon size={compact ? 14 : 20} style={{ color: isDark ? '#C9A76B' : '#746D70' }} />
        </div>

        {/* Circular Thumb with Bouncy Spring Physics */}
        <motion.div
          className={
            compact
              ? 'relative z-10 flex h-[28px] w-[28px] items-center justify-center rounded-full overflow-hidden'
              : 'relative z-10 flex h-[44px] w-[44px] items-center justify-center rounded-full overflow-hidden'
          }
          style={{
            background: isDark
              ? 'linear-gradient(145deg, #3a352c 0%, #292929 55%, #1f1d18 100%)'
              : 'linear-gradient(145deg, #FFFDF9 0%, #FAF6EF 55%, #F2ECE4 100%)',
            boxShadow: isDark
              ? `
                inset 2px 2px 4px rgba(201, 167, 107, 0.2),
                inset -2px -2px 4px rgba(0, 0, 0, 0.8),
                0 4px 12px rgba(0, 0, 0, 0.55),
                0 2px 4px rgba(0, 0, 0, 0.4)
              `
              : `
                inset 2px 2px 4px rgba(141, 129, 121, 0.18),
                inset -2px -2px 4px rgba(255, 255, 255, 1),
                0 4px 12px rgba(39, 32, 44, 0.14),
                0 2px 4px rgba(39, 32, 44, 0.08)
              `,
            border: isDark
              ? '1.5px solid rgba(201, 167, 107, 0.45)'
              : '1.5px solid rgba(255, 253, 249, 0.95)',
          }}
          animate={{
            x: isDark ? (compact ? 28 : 46) : 0,
          }}
          transition={{
            type: 'spring',
            stiffness: 300,
            damping: 20,
          }}
        >
          {/* Glossy shine overlay on thumb */}
          <div
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              background: 'linear-gradient(to bottom, rgba(255, 255, 255, 0.4) 0%, transparent 40%, rgba(0, 0, 0, 0.1) 100%)',
              mixBlendMode: 'overlay',
            }}
          />

          {/* Particle Layer */}
          {isAnimating &&
            particles.map((particle) => (
              <motion.div
                key={particle.id}
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
              >
                <motion.div
                  className="absolute rounded-full"
                  style={{
                    width: '10px',
                    height: '10px',
                    background: isDark
                      ? 'radial-gradient(circle, rgba(201, 167, 107, 0.55) 0%, rgba(201, 167, 107, 0) 70%)'
                      : 'radial-gradient(circle, rgba(185, 71, 52, 0.55) 0%, rgba(185, 71, 52, 0) 70%)',
                    mixBlendMode: 'normal',
                  }}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: isDark ? 6 : 8, opacity: [0, 1, 0] }}
                  transition={{
                    duration: isDark ? 0.5 : particle.duration,
                    delay: particle.delay,
                    ease: 'easeOut',
                  }}
                >
                  <div
                    className="absolute inset-0 rounded-full opacity-40"
                    style={{
                      backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
                      mixBlendMode: 'overlay',
                    }}
                  />
                </motion.div>
              </motion.div>
            ))}

          {/* Icon */}
          <div className="relative z-10">
            {isDark ? (
              <Moon size={compact ? 14 : 20} style={{ color: '#C9A76B' }} />
            ) : (
              <Sun size={compact ? 14 : 20} style={{ color: '#B94734' }} />
            )}
          </div>
        </motion.div>
      </motion.button>
    </div>
  );
}
