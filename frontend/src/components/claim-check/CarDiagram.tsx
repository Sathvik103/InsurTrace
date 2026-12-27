'use client';

import React from 'react';
import { SPRING } from '@/lib/motion';
import { motion } from 'framer-motion';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { Check } from 'lucide-react';
import type { DamagePart } from '@/lib/claimCheck';
import type { BodyType } from '@/lib/bodyType';
import { TwoWheeler } from '@/components/vehicle/TwoWheeler';

const ROUND = 'M100 8 C142 8 164 22 166 52 L170 120 C172 160 172 200 170 240 L166 282 C163 304 140 312 100 312 C60 312 37 304 34 282 L30 240 C28 200 28 160 30 120 L34 52 C36 22 58 8 100 8 Z';
const BOXY = 'M100 8 C150 8 166 16 168 40 L172 120 L172 240 L170 290 C169 306 156 312 100 312 C44 312 31 306 30 290 L28 240 L28 120 L32 40 C34 16 50 8 100 8 Z';

/** Narrow at the front, over the single wheel. */
const TAPERED = 'M100 8 C120 8 130 16 134 34 L144 84 C164 92 172 104 172 124 L172 282 C172 302 160 312 100 312 C40 312 28 302 28 282 L28 124 C28 104 36 92 56 84 L66 34 C70 16 80 8 100 8 Z';

/** Per body type: outline, cabin (roof) extent and rear treatment, all in the same 200x320 frame. */
function TopDown({ type }: { type: BodyType }) {
  const boxy = type === 'suv' || type === 'van' || type === 'pickup' || type === 'minitruck' || type === 'truck' || type === 'bus';
  const glass = (d: string, o = 0.9) => <path d={d} fill="url(#car-glass)" opacity={o} />;
  const roof = (y: number, h: number) => <rect x="58" y={y} width="84" height={h} rx="14" fill="#ffffff" stroke="#c1cbdf" strokeWidth="1.5" />;
  return (
    <>
      <path d={type === 'auto' ? TAPERED : boxy ? BOXY : ROUND} fill="url(#car-body)" stroke="#93a0bb" strokeWidth="2" />
      {type === 'auto' ? (
        <>
          {glass('M66 84 Q100 72 134 84 L138 104 Q100 94 62 104 Z')}
          <rect x="44" y="116" width="112" height="160" rx="16" fill="#ffffff" stroke="#c1cbdf" strokeWidth="1.5" />
          {[156, 196, 236].map((y) => <path key={y} d={`M52 ${y} Q100 ${y - 6} 148 ${y}`} stroke="#dde4f0" strokeWidth="2" fill="none" />)}
        </>
      ) : type === 'bus' ? (
        <>
          {glass('M46 34 Q100 26 154 34 L150 54 Q100 48 50 54 Z')}
          <rect x="46" y="64" width="108" height="222" rx="10" fill="#ffffff" stroke="#c1cbdf" strokeWidth="1.5" />
          {[104, 186].map((y) => <rect key={y} x="78" y={y} width="44" height="26" rx="4" fill="#eef1f7" stroke="#c1cbdf" strokeWidth="1.5" />)}
          <path d="M34 76 L34 278 M166 76 L166 278" stroke="#9dd7b9" strokeWidth="6" strokeDasharray="26 8" />
        </>
      ) : type === 'minitruck' || type === 'truck' ? (
        <>
          {glass('M50 40 Q100 32 150 40 L146 62 Q100 56 54 62 Z')}
          {roof(66, 40)}
          <rect x="36" y="114" width="128" height="186" rx="6" fill="#dde4f0" stroke="#93a0bb" strokeWidth="1.5" />
          {[150, 186, 222, 258].map((y) => <path key={y} d={`M44 ${y} L156 ${y}`} stroke="#c1cbdf" strokeWidth="2" />)}
        </>
      ) : (
        <>
          <path d="M62 30 Q100 22 138 30" stroke="#c1cbdf" strokeWidth="2" fill="none" />
          {type === 'van' ? glass('M52 74 Q100 60 148 74 L142 104 Q100 96 58 104 Z') : glass('M54 98 Q100 82 146 98 L140 128 Q100 120 60 128 Z')}
          {type === 'sedan' && (<>{roof(132, 84)}{glass('M60 220 Q100 228 140 220 L146 246 Q100 258 54 246 Z', 0.75)}<path d="M52 262 Q100 270 148 262" stroke="#c1cbdf" strokeWidth="2" fill="none" /></>)}
          {type === 'hatchback' && (<>{roof(132, 112)}{glass('M58 250 Q100 258 142 250 L148 278 Q100 290 52 278 Z', 0.75)}</>)}
          {type === 'suv' && (<>{roof(132, 118)}{glass('M56 254 Q100 260 144 254 L148 282 Q100 290 52 282 Z', 0.75)}<path d="M62 138 L62 244 M138 138 L138 244" stroke="#93a0bb" strokeWidth="3" strokeLinecap="round" /></>)}
          {type === 'mpv' && (<>{roof(132, 136)}{glass('M58 272 Q100 278 142 272 L146 290 Q100 298 54 290 Z', 0.75)}</>)}
          {type === 'van' && (<>{roof(108, 176)}{glass('M58 288 Q100 292 142 288 L144 300 Q100 306 56 300 Z', 0.7)}</>)}
          {type === 'pickup' && (
            <>
              {roof(132, 64)}
              {glass('M60 200 Q100 206 140 200 L142 212 Q100 218 58 212 Z', 0.75)}
              <rect x="40" y="222" width="120" height="80" rx="6" fill="#dde4f0" stroke="#93a0bb" strokeWidth="1.5" />
              {[244, 266, 288].map((y) => <path key={y} d={`M48 ${y} L152 ${y}`} stroke="#c1cbdf" strokeWidth="2" />)}
            </>
          )}
        </>
      )}
      {type !== 'auto' && type !== 'bus' && <path d="M34 168 L58 168 M142 168 L166 168" stroke="#c1cbdf" strokeWidth="2" />}
    </>
  );
}

/** Drawing of the vehicle with tappable damage spots: from above, or from the side for two-wheelers. */
export function CarDiagram({ parts, selected, onToggle, type = 'sedan' }: { parts: DamagePart[]; selected: Set<string>; onToggle: (id: string) => void; type?: BodyType }) {
  const reduce = useReducedMotion();
  const spots = parts.filter((p) => p.x >= 0);
  const side = type === 'motorcycle' || type === 'scooter';

  return (
    <div className={`relative mx-auto ${side ? 'aspect-[8/5] max-w-[440px]' : 'aspect-[5/8] max-w-[260px]'} w-full select-none`}>
      {side ? (
        <svg viewBox="0 0 320 200" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <TwoWheeler type={type} paint={{ body: '#dde4f0', shade: '#c1cbdf' }} />
        </svg>
      ) : (
      <svg viewBox="0 0 200 320" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="car-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f0f3f9" />
            <stop offset="1" stopColor="#dde4f0" />
          </linearGradient>
          <linearGradient id="car-glass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9dd7b9" />
            <stop offset="1" stopColor="#62bd90" />
          </linearGradient>
        </defs>
        {(type === 'auto' ? [[94, 0], [22, 226], [166, 226]] : [[26, 62], [162, 62], [26, 236], [162, 236]]).map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="12" height="40" rx="5" fill="#27324d" />
        ))}
        <TopDown type={type} />
        {type === 'auto' ? (
          <path d="M88 14 Q100 9 112 14" stroke="#62bd90" strokeWidth="5" strokeLinecap="round" fill="none" />
        ) : (
          <>
            {[24, 176].map((x) => <ellipse key={x} cx={x} cy={['minitruck', 'truck', 'bus'].includes(type) ? 58 : 118} rx="8" ry="5" fill="#c1cbdf" />)}
            <path d="M46 20 Q56 14 68 16 M154 20 Q144 14 132 16" stroke="#62bd90" strokeWidth="5" strokeLinecap="round" fill="none" />
          </>
        )}
        <path d="M48 302 Q58 308 70 306 M152 302 Q142 308 130 306" stroke="#f2a7a7" strokeWidth="5" strokeLinecap="round" fill="none" />
        <text x="100" y={type === 'auto' ? 40 : ['minitruck', 'truck', 'bus'].includes(type) ? 33 : 58} textAnchor="middle" fontSize="9" fill="#93a0bb" fontWeight="600" letterSpacing="1.5">FRONT</text>
      </svg>
      )}

      {spots.map((part, i) => {
        const on = selected.has(part.id);
        return (
          <div key={part.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${part.x}%`, top: `${part.y}%` }}>
          <motion.button
            type="button"
            onClick={() => onToggle(part.id)}
            aria-pressed={on}
            aria-label={`${part.label}${on ? ' (selected)' : ''}`}
            title={part.label}
            initial={reduce ? false : { scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1 + i * 0.04, ...SPRING }}
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
          >
            <span className="relative flex h-8 w-8 items-center justify-center">
              {!on && !reduce && (
                <motion.span
                  className="absolute inset-0 rounded-md bg-ink-950/25"
                  animate={{ scale: [1, 1.6], opacity: [0.6, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.12 }}
                />
              )}
              <span
                className={`relative flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-md transition-colors ${
                  on ? 'border-white bg-loss text-white' : 'border-white bg-ink-950 text-white'
                }`}
              >
                {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <span className="h-1.5 w-1.5 rounded-full bg-signal" />}
              </span>
            </span>
          </motion.button>
          </div>
        );
      })}
    </div>
  );
}
