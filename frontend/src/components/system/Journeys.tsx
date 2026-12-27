'use client';

import React, { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { SplitWords } from '@/components/home/fx';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { FLOWS, NodeId, NODES } from '@/content/system';
import { RoadMap } from './RoadMap';
import { SequenceDiagram } from './SequenceDiagram';

const STEP_MS = 3600;
const STEP_COLUMNS: Record<number, string> = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' };

/** The opening of the page: pick a journey and watch the request drive through the system. */
export function Journeys() {
  const reduce = useReducedMotion();
  const [flowId, setFlowId] = useState('save');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState<NodeId>('api');
  const [view, setView] = useState<'map' | 'messages'>('map');
  const flow = FLOWS.find((f) => f.id === flowId)!;
  const last = flow.steps.length - 1;
  const node = NODES.find((n) => n.id === picked)!;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => (step < last ? setStep(step + 1) : setPlaying(false)), STEP_MS);
    return () => clearTimeout(t);
  }, [playing, step, last]);

  const choose = (id: string) => {
    setFlowId(id);
    setStep(0);
    setPlaying(true);
  };

  return (
    <>
      <section id="map" className="scroll-mt-24 bg-ink-950 px-5 pb-12 pt-28 text-white lg:pt-28">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-4 lg:grid-cols-[auto_1fr] lg:items-end lg:gap-14">
            <h1 className="font-display text-[clamp(2.6rem,5vw,3.75rem)] font-bold leading-none tracking-[-0.01em]">
              <SplitWords text="How Faisla works inside." stagger={0.04} />
            </h1>
            <p className="max-w-md leading-relaxed text-white/80">Pick a journey and follow your request from part to part, or tap a part to see what it does.</p>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-x-2 gap-y-2" role="group" aria-label="Journeys">
            {FLOWS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={f.id === flowId}
                onClick={() => choose(f.id)}
                className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-white ${f.id === flowId ? 'bg-white text-ink-950' : 'bg-white/10 text-white hover:bg-white/20'}`}
              >
                {f.label}
              </button>
            ))}
            <button type="button" onClick={() => setView(view === 'map' ? 'messages' : 'map')} className="rounded-lg px-2 py-2.5 text-sm font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus-visible:outline-white lg:ml-auto">
              {view === 'map' ? 'Show the exact messages' : 'Back to the map'}
            </button>
          </div>

          <div className="mt-5">
            {view === 'map' ? (
              <RoadMap step={flow.steps[step]} seen={new Set(flow.steps.slice(0, step).flatMap((s) => s.edges))} picked={picked} onPick={setPicked} still={reduce} />
            ) : (
              <div className="rounded-xl bg-white p-4 lg:p-6">
                <SequenceDiagram steps={flow.steps} step={step} />
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:gap-6">
            <button
              type="button"
              onClick={() => {
                if (!playing && step === last) setStep(0);
                setPlaying(!playing);
              }}
              className="vs-btn-signal h-12 shrink-0 self-start px-5 py-0 text-sm focus-visible:outline-white"
            >
              {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />} {playing ? 'Pause' : 'Play'}
            </button>
            <ol className={`grid flex-1 gap-x-5 gap-y-1 ${STEP_COLUMNS[flow.steps.length]}`}>
              {flow.steps.map((s, i) => (
                <li key={s.text}>
                  <button
                    type="button"
                    aria-current={i === step ? 'step' : undefined}
                    onClick={() => {
                      setPlaying(false);
                      setStep(i);
                    }}
                    className="group flex h-full w-full gap-3 rounded-md py-2 text-left text-sm leading-relaxed focus-visible:outline-white lg:flex-col lg:gap-2.5 lg:py-0"
                  >
                    <span className={`tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold transition-colors ${i === step ? 'bg-signal text-ink-950' : i < step ? 'bg-white/30 text-white' : 'bg-white/10 text-white/80'}`}>{i + 1}</span>
                    <span className={`transition-colors ${i === step ? 'text-white' : 'text-white/65 group-hover:text-white'}`}>{s.text}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section aria-live="polite" aria-label="About the selected part" className="bg-paper px-5 py-12">
        <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="font-display text-3xl font-bold text-ink-950">{node.title}</h2>
            <p className="mt-2 max-w-md leading-relaxed text-ink-700">{node.role}</p>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-500"><span className="font-semibold text-ink-950">Built with</span> {node.tech.join(', ')}</p>
          </div>
          <ul className="space-y-3 self-center text-ink-700">
            {node.notes.map((t) => (
              <li key={t} className="flex gap-3 leading-relaxed">
                <span className="mt-[0.7em] h-0.5 w-4 shrink-0 bg-signal-600" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
