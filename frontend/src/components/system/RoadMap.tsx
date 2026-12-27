'use client';

import React from 'react';
import { EDGES, NodeId, NODES, Step } from '@/content/system';

/**
 * The system drawn as a road map: parts are number plates, connections are roads,
 * and a request is a car driving along them. Wide screens and phones get their own
 * layout, so nothing scrolls sideways.
 */

type Point = [number, number];
interface Layout {
  w: number;
  h: number;
  plateH: number;
  road: number;
  zones: { x: number; y: number; w: number; h: number; label: string }[];
  /** Centre x, centre y, width. */
  plates: Record<NodeId, [number, number, number]>;
  /** Corner points of each road, in the direction of the edge. */
  roads: Record<string, Point[]>;
}

const WIDE: Layout = {
  w: 1180, h: 486, plateH: 84, road: 15,
  zones: [
    { x: 20, y: 54, w: 260, h: 424, label: 'Your device' },
    { x: 410, y: 54, w: 260, h: 424, label: 'Website host and our server' },
    { x: 757, y: 54, w: 403, h: 424, label: 'Managed services' },
  ],
  plates: {
    engine: [150, 130, 220], web: [150, 275, 220], assistant: [150, 420, 220],
    vercel: [540, 130, 220], api: [540, 275, 220], pdf: [540, 420, 220],
    auth: [958, 130, 220], db: [958, 275, 220], gateway: [855, 420, 166], fabric: [1062, 420, 166],
  },
  roads: {
    'web-engine': [[150, 233], [150, 172]],
    'web-assistant': [[150, 317], [150, 378]],
    'web-api': [[260, 290], [430, 290]],
    'web-vercel': [[260, 256], [345, 256], [345, 130], [430, 130]],
    'web-auth': [[260, 256], [345, 256], [345, 24], [958, 24], [958, 88]],
    'api-auth': [[650, 256], [714, 256], [714, 130], [848, 130]],
    'api-db': [[650, 290], [848, 290]],
    'api-gateway': [[650, 290], [714, 290], [714, 420], [772, 420]],
    'api-pdf': [[540, 317], [540, 378]],
    'gateway-fabric': [[938, 420], [979, 420]],
  },
};

const TALL: Layout = {
  w: 360, h: 712, plateH: 60, road: 10,
  zones: [
    { x: 0, y: 0, w: 360, h: 206, label: 'Your device' },
    { x: 0, y: 222, w: 360, h: 222, label: 'Our server' },
    { x: 0, y: 460, w: 360, h: 252, label: 'Services' },
  ],
  plates: {
    web: [180, 60, 156], engine: [95, 160, 142], assistant: [265, 160, 142],
    api: [180, 294, 156], vercel: [95, 398, 142], pdf: [265, 398, 142],
    db: [95, 540, 142], auth: [265, 540, 142], gateway: [95, 660, 142], fabric: [265, 660, 142],
  },
  roads: {
    'web-engine': [[140, 90], [140, 110], [95, 110], [95, 130]],
    'web-assistant': [[220, 90], [220, 110], [265, 110], [265, 130]],
    'web-api': [[180, 90], [180, 264]],
    'web-vercel': [[102, 60], [11, 60], [11, 398], [24, 398]],
    'web-auth': [[258, 60], [349, 60], [349, 540], [336, 540]],
    'api-auth': [[180, 324], [180, 488], [265, 488], [265, 510]],
    'api-db': [[180, 324], [180, 488], [95, 488], [95, 510]],
    'api-gateway': [[180, 324], [180, 602], [95, 602], [95, 630]],
    'api-pdf': [[225, 324], [225, 346], [265, 346], [265, 368]],
    'gateway-fabric': [[166, 660], [194, 660]],
  },
};

/** Straight roads with rounded bends. */
function path(points: Point[], bend: number): string {
  let d = `M${points[0].join(' ')}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const towards = ([a, b]: Point): Point => {
      const len = Math.hypot(a - x, b - y);
      const k = Math.min(bend, len / 2) / len;
      return [x + (a - x) * k, y + (b - y) * k];
    };
    d += ` L${towards(points[i - 1]).join(' ')} Q${x} ${y} ${towards(points[i + 1]).join(' ')}`;
  }
  return `${d} L${points[points.length - 1].join(' ')}`;
}

function Car({ d, back, still, scale }: { d: string; back: boolean; still: boolean; scale: number }) {
  return (
    <g>
      <g transform={`scale(${scale})`}>
        <rect x={-14} y={-7.5} width={28} height={15} rx={4.5} fill="#ffffff" stroke="#12296f" strokeWidth={1.5} />
        <path d="M3 -5 h4 q2 5 0 10 h-4 z M-9 -4.5 h3 v9 h-3 z" fill="#12296f" />
      </g>
      <animateMotion
        path={d}
        dur="2.2s"
        repeatCount={still ? 1 : 'indefinite'}
        rotate={back ? 'auto-reverse' : 'auto'}
        calcMode="linear"
        keyTimes="0;1"
        // With reduced motion the car is parked halfway instead of driving.
        keyPoints={still ? '0.5;0.5' : back ? '1;0' : '0;1'}
        fill="freeze"
      />
    </g>
  );
}

function Plan({ layout, step, seen, picked, onPick, still, className }: { layout: Layout; step: Step; seen: Set<string>; picked: NodeId; onPick: (id: NodeId) => void; still: boolean; className: string }) {
  const lit = new Set(step.edges);
  const lines = EDGES.map((e) => {
    const call = step.calls.find(([a, b]) => (a === e.a && b === e.b) || (a === e.b && b === e.a));
    return { ...e, d: path(layout.roads[e.id], layout.road * 1.3), on: lit.has(e.id), back: call?.[0] === e.b };
  });
  // Lit roads are drawn last, on top of the ones they share a stretch with.
  const ordered = [...lines.filter((l) => !l.on), ...lines.filter((l) => l.on)];
  const pc = (v: number, of: number) => `${(v / of) * 100}%`;
  const wide = layout === WIDE;

  return (
    <div className={`relative w-full ${className}`} style={{ aspectRatio: `${layout.w} / ${layout.h}` }}>
      <svg viewBox={`0 0 ${layout.w} ${layout.h}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
        {layout.zones.map((z) => (
          <g key={z.label}>
            <rect x={z.x} y={z.y} width={z.w} height={z.h} rx={12} fill="#ffffff" fillOpacity={0.06} />
            <text x={z.x + (wide ? 20 : 24)} y={z.y + (wide ? 22 : 21)} fontSize={wide ? 14 : 12} fontWeight={600} fill="#ffffff" fillOpacity={0.75}>{z.label}</text>
          </g>
        ))}
        {ordered.map((l) => (
          <g key={l.id} fill="none" strokeLinecap="round">
            <path d={l.d} stroke={l.on ? '#ffc81e' : seen.has(l.id) ? '#5f7ac4' : '#2f4a99'} strokeWidth={layout.road} style={{ transition: 'stroke 300ms' }} />
            <path d={l.d} stroke={l.on ? '#7a5800' : '#ffffff'} strokeOpacity={l.on ? 0.7 : 0.35} strokeWidth={1.5} strokeDasharray="7 7" strokeLinecap="butt" />
          </g>
        ))}
        {lines.filter((l) => l.on).map((l) => (
          <Car key={`${l.id}-${l.back}-${still}-${step.text}`} d={l.d} back={l.back} still={still} scale={wide ? 1 : 0.72} />
        ))}
      </svg>

      {NODES.map((n) => {
        const [cx, cy, w] = layout.plates[n.id];
        const on = step.nodes.includes(n.id);
        return (
          <button
            key={n.id}
            type="button"
            onClick={() => onPick(n.id)}
            aria-pressed={picked === n.id}
            className={`absolute flex flex-col items-center justify-center rounded-lg border-2 px-2 text-center transition-colors duration-300 focus-visible:outline-white ${
              on ? 'border-ink-900 bg-signal text-ink-950' : n.optional ? 'border-dashed border-white/50 bg-ink-950 text-white hover:border-white' : 'border-ink-900 bg-white text-ink-950 hover:bg-ink-50'
            } ${picked === n.id ? 'ring-2 ring-white ring-offset-2 ring-offset-ink-950' : ''}`}
            style={{ left: pc(cx - w / 2, layout.w), top: pc(cy - layout.plateH / 2, layout.h), width: pc(w, layout.w), height: pc(layout.plateH, layout.h) }}
          >
            <span className={`font-display font-bold leading-tight ${wide ? 'text-lg xl:text-xl' : 'text-[15px]'}`}>{n.title}</span>
            {(wide || n.optional) && <span className={`leading-tight opacity-80 ${wide ? 'mt-0.5 text-xs' : 'text-[11px]'}`}>{wide ? n.sub : 'Not in use live'}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function RoadMap(props: { step: Step; seen: Set<string>; picked: NodeId; onPick: (id: NodeId) => void; still: boolean }) {
  return (
    <>
      <Plan {...props} layout={WIDE} className="hidden lg:block" />
      <Plan {...props} layout={TALL} className="mx-auto max-w-md lg:hidden" />
    </>
  );
}
