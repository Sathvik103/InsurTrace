/**
 * The product's motion, in one place. Use these instead of one-off numbers.
 *   fast  feedback on something the user just touched, and anything leaving
 *   base  something arriving or opening
 *   slow  a chart drawing itself, or a number counting up
 */
export const EASE = [0.16, 1, 0.3, 1] as const;
export const DUR = { fast: 0.18, base: 0.36, slow: 0.7 } as const;
/** For things that slide between positions: tabs, sheets, the chat panel. */
export const SPRING = { type: 'spring', stiffness: 440, damping: 36 } as const;
/** Gap between neighbours when a list arrives. */
export const STAGGER = 0.05;
