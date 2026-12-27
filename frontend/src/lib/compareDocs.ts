/** Types and grouping for the mismatch finder. The comparing itself happens on the server. */

export type DocKind = 'policy' | 'quote' | 'settlement';
export type CheckStatus = 'differs' | 'unsure' | 'missing' | 'agrees';

export interface CompareSide {
  document: DocKind;
  value: string | null;
  lines: { page: number; text: string }[];
}

export interface CompareCheck {
  id: string;
  title: string;
  status: CheckStatus;
  summary: string;
  sides: CompareSide[];
}

export interface CompareResponse {
  documents: Partial<Record<DocKind, { filename: string; ocr_used: boolean; total_pages: number; pages_read: number }>>;
  checks: CompareCheck[];
}

export const DOC_NAME: Record<DocKind, string> = { policy: 'Policy', quote: 'Workshop quote', settlement: 'Settlement letter' };

export const GROUPS: { status: CheckStatus; title: string }[] = [
  { status: 'differs', title: 'Don’t match' },
  { status: 'unsure', title: 'Not sure' },
  { status: 'missing', title: 'Only in one document' },
  { status: 'agrees', title: 'Match' },
];

/** The one-line result. "No mismatches" is said only when something was really compared. */
export function headline(checks: CompareCheck[]): string {
  const count = (s: CheckStatus) => checks.filter((c) => c.status === s).length;
  const differs = count('differs');
  if (differs) return `${differs} ${differs === 1 ? 'thing doesn’t' : 'things don’t'} match`;
  if (count('unsure')) return 'Nothing clearly wrong, but some lines need your eyes';
  if (count('agrees')) return 'No mismatches in what we could compare';
  return 'We couldn’t find anything to compare';
}

/** Limits of the reading that the user should know before relying on the result. */
export function readingNotes(documents: CompareResponse['documents']): string[] {
  const notes: string[] = [];
  for (const kind of Object.keys(DOC_NAME) as DocKind[]) {
    const d = documents[kind];
    if (!d) continue;
    const name = DOC_NAME[kind].toLowerCase();
    if (d.ocr_used) notes.push(`The ${name} was read from an image, which can misread digits. Check its lines against your copy.`);
    if (d.pages_read < d.total_pages) notes.push(`Only the first ${d.pages_read} of ${d.total_pages} pages of the ${name} were read.`);
  }
  return notes;
}
