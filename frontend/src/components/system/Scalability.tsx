import React from 'react';
import { SCALE } from '@/content/system';
import { Heading } from './Heading';

/** How each part copes today, next to what would change with far more users. */
export function Scalability() {
  return (
    <section id="scale" className="scroll-mt-24 bg-ink-950 px-5 py-20 text-white lg:py-28">
      <div className="mx-auto max-w-6xl">
        <Heading title="What holds up, and what changes next." />
        <table className="mt-12 block w-full text-left lg:table">
          <thead className="hidden lg:table-header-group">
            <tr className="text-lg">
              <th scope="col" className="w-[18%] pb-4"><span className="sr-only">Part</span></th>
              <th scope="col" className="w-[41%] pb-4 pr-10 font-semibold">Today</th>
              <th scope="col" className="pb-4 font-semibold text-signal">With many more users</th>
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {SCALE.map((s) => (
              <tr key={s.area} className="block border-t border-white/20 py-6 align-top lg:table-row lg:py-0">
                <th scope="row" className="block pr-6 font-display text-xl font-bold lg:table-cell lg:py-6">{s.area}</th>
                <td className="mt-2 block leading-relaxed text-white/80 lg:table-cell lg:py-6 lg:pr-10"><span className="font-semibold text-white lg:hidden">Today: </span>{s.today}</td>
                <td className="mt-2 block leading-relaxed text-white/80 lg:table-cell lg:py-6"><span className="font-semibold text-signal lg:hidden">Next: </span>{s.next}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
