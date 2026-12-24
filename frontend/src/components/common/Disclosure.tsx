'use client';

import React, { useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { DUR, EASE } from '@/lib/motion';

/** A row that opens to show more. Stack several inside a DisclosureGroup. */
export function Disclosure({ title, value, defaultOpen = false, children }: { title: string; /** The one figure worth seeing while closed. */ value?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div>
      <h3>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={id} className="group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-ink-50 sm:px-6">
          <span className="min-w-0 flex-1 text-base font-semibold text-ink-900">{title}</span>
          {value != null && <span className={`tabular shrink-0 text-sm text-ink-500 transition-opacity ${open ? 'opacity-0' : ''}`}>{value}</span>}
          <ChevronDown className={`h-5 w-5 shrink-0 text-ink-400 transition-transform duration-300 ease-out-expo group-hover:text-ink-900 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: DUR.fast, ease: EASE } }} transition={{ duration: DUR.base, ease: EASE }} className="overflow-hidden">
            <div className="px-5 pb-6 pt-1 sm:px-6">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function DisclosureGroup({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`divide-y divide-ink-100 overflow-hidden rounded-xl border border-ink-100 bg-white ${className}`}>{children}</div>;
}
