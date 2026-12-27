import React from 'react';

/** Section heading shared by the System page. */
export function Heading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h2 className="font-display text-4xl font-bold leading-[1.02] tracking-[-0.01em] sm:text-5xl">{title}</h2>
      {children && <p className="mt-4 text-lg leading-relaxed opacity-80">{children}</p>}
    </div>
  );
}
