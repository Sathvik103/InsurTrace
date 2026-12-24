'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ArrowUp, Check, Copy, MessagesSquare, RotateCcw, X } from 'lucide-react';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { DUR, EASE, SPRING, STAGGER } from '@/lib/motion';
import { useAssistant } from '@/context/AssistantContext';
import { useAuth } from '@/context/AuthContext';
import { needsStatus, StatusSnapshot } from '@/lib/assistantEngine';
import { converse, EMPTY_TALK, Figures, Reply, Talk, toSituation } from '@/lib/claimTalk';
import { overallRecommendation, rupees } from '@/lib/claimCheck';
import { apiFetch } from '@/lib/api';
import type { SystemStatus } from '@/lib/useSystemStatus';
import { KEYS } from '@/lib/storage';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  text?: string;
  answer?: Reply;
}
type Thread = { messages: Message[]; talk: Talk };
type Engine = 'device' | 'claude';

/** Pages inside the app shell have their own Ask button, so the floating one stays away. */
const HAS_OWN_BUTTON = /^\/(vehicles|decision|verification|reports|settings|onboarding)(\/|$)/;

async function loadStatus(): Promise<StatusSnapshot> {
  try {
    const s = await apiFetch<SystemStatus>('/api/v1/system/status', { anonymous: true, timeoutMs: 20000 });
    return {
      reachable: true,
      ledgerStatus: s.components?.hyperledger_fabric?.status,
      ledgerMode: s.components?.hyperledger_fabric?.mode,
      dataMode: s.data_mode,
    };
  } catch {
    return { reachable: false };
  }
}

function restoreThread(): Thread {
  const empty = { messages: [], talk: EMPTY_TALK };
  if (typeof window === 'undefined') return empty;
  try {
    const t = JSON.parse(sessionStorage.getItem(KEYS.assistantThread) || 'null') as Thread | null;
    return t && Array.isArray(t.messages) && t.talk ? t : empty;
  } catch {
    return empty;
  }
}

/** Asks Claude through our API. Sends the recent turns and the figures, never names or number plates. */
async function askClaude(messages: Message[], talk: Talk): Promise<Reply> {
  const turns = messages.slice(-15).map((m) => ({ role: m.role, text: (m.text ?? m.answer?.paragraphs.join('\n\n') ?? '').slice(0, 3000) })).filter((t) => t.text);
  while (turns[0]?.role === 'assistant') turns.shift();
  const res = await apiFetch<{ text: string; figures: Record<string, number> | null }>('/api/v1/assistant/chat', { method: 'POST', body: { turns, situation: toSituation(talk.facts) }, timeoutMs: 60000 });
  return {
    paragraphs: res.text.split(/\n{2,}/),
    source: 'your-result',
    figures: res.figures ? { claim: res.figures.you_pay_workshop_if_claiming + res.figures.bonus_lost_over_3_years, pay: res.figures.paying_yourself_costs, over: '3 years' } : undefined,
  };
}

export function AssistantWidget() {
  const pathname = usePathname();
  const { isOpen, open, close, context, consumePendingQuestion, pendingQuestion } = useAssistant();
  const { status: authStatus } = useAuth();
  const reduce = useReducedMotion();
  const [thread, setThread] = useState<Thread>(restoreThread);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [claudeReady, setClaudeReady] = useState(false);
  const [engine, setEngine] = useState<Engine>(() => (typeof window !== 'undefined' && localStorage.getItem(KEYS.assistantEngine) === 'claude' ? 'claude' : 'device'));
  const { messages } = thread;
  const idRef = useRef(messages.reduce((m, x) => Math.max(m, x.id), 0) + 1);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const signedIn = authStatus === 'authenticated';
  const useClaude = engine === 'claude' && claudeReady && signedIn;

  useEffect(() => {
    try {
      sessionStorage.setItem(KEYS.assistantThread, JSON.stringify({ messages: messages.slice(-40), talk: thread.talk }));
    } catch {}
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  }, [messages, thread.talk, thinking, reduce]);

  useEffect(() => {
    if (!isOpen || !signedIn) return;
    apiFetch<{ model_enabled: boolean }>('/api/v1/assistant/status', { anonymous: true, timeoutMs: 20000 })
      .then((s) => setClaudeReady(s.model_enabled))
      .catch(() => setClaudeReady(false));
  }, [isOpen, signedIn]);

  const chooseEngine = (e: Engine) => {
    setEngine(e);
    try {
      localStorage.setItem(KEYS.assistantEngine, e);
    } catch {}
  };

  const ask = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || thinking) return;
      setInput('');
      const mine: Message = { id: idRef.current++, role: 'user', text: q };
      setThread((t) => ({ ...t, messages: [...t.messages, mine] }));
      setThinking(true);
      const status = needsStatus(q) ? await loadStatus() : undefined;
      // The device always follows the conversation, so it can take over at any point.
      const local = converse(q, thread.talk, context, status);
      let reply = local.reply;
      if (useClaude) {
        try {
          reply = await askClaude([...thread.messages, mine], local.talk);
        } catch {
          reply = { ...local.reply, paragraphs: [...local.reply.paragraphs, '(Claude didn’t answer, so this came from the on-device assistant.)'] };
        }
      } else {
        await new Promise((r) => setTimeout(r, reduce ? 0 : 420)); // long enough to read as a reply
      }
      setThread((t) => ({ messages: [...t.messages, { id: idRef.current++, role: 'assistant', answer: reply }], talk: local.talk }));
      setThinking(false);
    },
    [context, thinking, reduce, thread, useClaude]
  );

  // Questions sent from elsewhere in the app.
  useEffect(() => {
    if (isOpen && pendingQuestion) {
      const q = consumePendingQuestion();
      if (q) setTimeout(() => ask(q), 0);
    }
  }, [isOpen, pendingQuestion, consumePendingQuestion, ask]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => inputRef.current?.focus(), 250);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, close]);

  const rec = context.kind === 'claim-result' ? overallRecommendation(context.result) : null;
  const opening = rec === 'CLAIM' ? 'I’d claim this one. Change my mind.' : rec === 'SELF-PAY' ? 'I’d pay this one yourself. Change my mind.' : rec ? 'This one’s close. Let’s talk it through.' : 'What happened to the car?';
  const starters = rec
    ? [rec === 'CLAIM' ? 'Argue the other side' : 'Convince me to claim', 'I can’t afford it right now', 'At what bill should I claim?', rec === 'CLAIM' ? 'Draft a message to my insurer' : 'Draft a message to the workshop']
    : ['I have a repair quote', 'I just had an accident', 'The other driver hit me', 'The workshop told me to claim'];
  const lastId = messages[messages.length - 1]?.id;

  return (
    <>
      <AnimatePresence>
        {!isOpen && !HAS_OWN_BUTTON.test(pathname) && (
          <motion.button
            key="launcher"
            type="button"
            onClick={() => open()}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12, transition: { duration: DUR.fast } }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING}
            className="fixed bottom-4 right-4 z-[60] flex h-13 w-13 items-center justify-center rounded-xl bg-ink-950 text-signal shadow-[0_10px_28px_-8px_rgba(19,27,51,0.55)] ring-1 ring-white/15 transition-colors hover:bg-ink-800 lg:bottom-6 lg:right-6 print:hidden"
            aria-label="Talk to the assistant"
          >
            <MessagesSquare className="h-6 w-6" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div key="scrim" className="fixed inset-0 z-[60] bg-ink-900/40 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.fast }} onClick={close} />
            <motion.section
              key="panel"
              role="dialog"
              aria-label="Assistant"
              aria-modal="false"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 32, transition: { duration: DUR.fast, ease: EASE } }}
              transition={SPRING}
              className="fixed inset-x-0 bottom-0 z-[61] flex h-[90dvh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-[0_24px_64px_-16px_rgba(19,27,51,0.45)] ring-1 ring-ink-100 md:inset-x-auto md:bottom-6 md:right-6 md:h-[min(700px,calc(100dvh-48px))] md:w-[420px] md:rounded-2xl"
            >
              <header className="flex items-center gap-1 bg-ink-950 py-3 pl-5 pr-3 text-white">
                <h2 className="flex-1 font-display text-xl font-bold">Talk it through</h2>
                {messages.length > 0 && (
                  <button type="button" onClick={() => setThread({ messages: [], talk: EMPTY_TALK })} className="rounded-md p-2.5 text-white/75 transition-colors hover:bg-white/10 hover:text-white" aria-label="Start a new conversation">
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
                <button type="button" onClick={close} className="rounded-md p-2.5 text-white/75 transition-colors hover:bg-white/10 hover:text-white" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </header>

              {claudeReady && signedIn && <EnginePicker engine={engine} onChoose={chooseEngine} />}

              <div ref={listRef} className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-6" aria-live="polite">
                {messages.length === 0 && (
                  <div>
                    <p className="font-display text-3xl font-bold leading-tight text-ink-950">{opening}</p>
                    <p className="mt-2 text-ink-500">{rec ? 'Push back, ask what-ifs, or have me argue the other side.' : 'Tell me in your own words. I’ll take a side, and you can argue with it.'}</p>
                    <div className="mt-6 flex flex-col items-start gap-2">
                      {starters.map((q, i) => (
                        <motion.div key={q} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * STAGGER, duration: DUR.base, ease: EASE }}>
                          <Suggestion text={q} onClick={() => ask(q)} />
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m) =>
                  m.role === 'user' ? (
                    <motion.p key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.base, ease: EASE }} className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-xl rounded-br-sm bg-ink-950 px-4 py-2.5 text-[15px] text-white">
                      {m.text}
                    </motion.p>
                  ) : (
                    <AssistantTurn key={m.id} reply={m.answer!} latest={m.id === lastId} onAsk={ask} onNavigate={close} />
                  )
                )}

                {thinking && (
                  <div className="flex h-6 items-center gap-1.5" role="status" aria-label="Writing an answer">
                    {[0, 1, 2].map((i) => (
                      <motion.span key={i} className="h-2 w-2 rounded-full bg-ink-300" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(input);
                }}
                className="border-t border-ink-100 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              >
                <div className="flex items-end gap-2 rounded-xl border border-ink-200 p-1.5 pl-4 transition-colors focus-within:border-ink-950">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        ask(input);
                      }
                    }}
                    rows={1}
                    maxLength={600}
                    placeholder={messages.length ? 'Reply' : 'My bumper is cracked, they quoted ₹12,000'}
                    aria-label="Your message"
                    className="field-sizing-content max-h-28 min-h-10 flex-1 resize-none bg-transparent py-2 text-base text-ink-900 placeholder:text-ink-400 focus:outline-none"
                  />
                  <button type="submit" disabled={!input.trim() || thinking} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ink-950 text-white transition-colors hover:bg-ink-800 disabled:bg-ink-100 disabled:text-ink-400" aria-label="Send">
                    <ArrowUp className="h-5 w-5" />
                  </button>
                </div>
              </form>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

function EnginePicker({ engine, onChoose }: { engine: Engine; onChoose: (e: Engine) => void }) {
  return (
    <div className="border-b border-ink-100 px-5 py-3">
      <div className="flex rounded-lg bg-ink-50 p-1" role="radiogroup" aria-label="Who answers">
        {([['device', 'On this device'], ['claude', 'Claude AI']] as const).map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={engine === k} onClick={() => onChoose(k)} className={`relative flex-1 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${engine === k ? 'text-ink-950' : 'text-ink-500 hover:text-ink-900'}`}>
            {engine === k && <motion.span layoutId="assistant-engine" transition={SPRING} className="absolute inset-0 rounded-md bg-white shadow-sm" />}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-ink-500">
        {engine === 'claude' ? 'Your messages and claim figures go to Anthropic to write the answer. Your name and number plate are not added.' : 'Private: nothing you type leaves this browser.'}
      </p>
    </div>
  );
}

function Suggestion({ text, onClick }: { text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-lg border border-ink-200 bg-white px-3.5 py-2 text-left text-sm font-medium text-ink-800 transition-colors hover:border-ink-950 active:bg-ink-50">
      {text}
    </button>
  );
}

function AssistantTurn({ reply, latest, onAsk, onNavigate }: { reply: Reply; latest: boolean; onAsk: (q: string) => void; onNavigate: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DUR.base, ease: EASE }} className="space-y-3">
      <div className="max-w-[94%] space-y-2.5 text-[15px] leading-relaxed text-ink-900">
        {reply.paragraphs.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
      </div>
      {reply.figures && <FiguresBar figures={reply.figures} />}
      {reply.draft && <Draft text={reply.draft} />}
      {reply.links?.map((l) => (
        <Link key={l.href} href={l.href} onClick={onNavigate} className="flex w-fit items-center gap-1.5 text-sm font-semibold text-ink-950 underline-offset-4 hover:underline">
          {l.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ))}
      {latest && !!reply.followUps?.length && (
        <div className="flex flex-wrap gap-2 pt-1">
          {reply.followUps.map((q) => <Suggestion key={q} text={q} onClick={() => onAsk(q)} />)}
        </div>
      )}
    </motion.div>
  );
}

function FiguresBar({ figures: f }: { figures: Figures }) {
  const max = Math.max(f.claim, f.pay, 1);
  return (
    <figure className="rounded-lg bg-paper p-4">
      {[{ label: 'Claim', v: f.claim, win: f.claim < f.pay }, { label: 'Pay yourself', v: f.pay, win: f.pay <= f.claim }].map((o, i) => (
        <div key={o.label} className={i ? 'mt-3' : ''}>
          <div className="flex justify-between text-sm">
            <span className="text-ink-600">{o.label}</span>
            <span className={`tabular font-semibold ${o.win ? 'text-ink-950' : 'text-ink-500'}`}>{rupees(o.v)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-sm bg-ink-100">
            <motion.div className={`h-full rounded-sm ${o.win ? 'bg-ink-950' : 'bg-ink-300'}`} style={{ originX: 0 }} initial={{ scaleX: 0 }} animate={{ scaleX: o.v / max }} transition={{ duration: DUR.slow, delay: i * STAGGER, ease: EASE }} />
          </div>
        </div>
      ))}
      <figcaption className="mt-3 text-xs text-ink-500">Estimated total cost to you over {f.over}</figcaption>
    </figure>
  );
}

function Draft({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };
  return (
    <div className="rounded-lg bg-paper p-4">
      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-800">{text}</pre>
      <button type="button" onClick={copy} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-950 underline-offset-4 hover:underline">
        {copied ? <Check className="h-4 w-4 text-gain" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />} {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
