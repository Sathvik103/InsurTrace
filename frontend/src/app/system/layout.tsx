import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'How Faisla works inside',
  description: 'The system behind Faisla: architecture, request flows, stack, data model, trade-offs and how it scales.',
  alternates: { canonical: '/system' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
