import { ImageResponse } from 'next/og';

export const alt = 'Faisla: know if a car insurance claim is worth it';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: '#12296f', color: 'white', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 40, fontWeight: 700 }}>
          <svg width="64" height="64" viewBox="0 0 40 40" fill="none"><rect x="0.5" y="0.5" width="39" height="39" rx="8" fill="#12296f" stroke="#ffffff" strokeOpacity="0.35" /><path d="M13.5 32v-3.5a7 7 0 0 1 7-7H27" stroke="#ffc81e" strokeWidth="5.5" /><path d="M13.5 32V17.5a7 7 0 0 1 7-7H31" stroke="#fff" strokeWidth="5.5" /></svg>
          Faisla
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05, maxWidth: 980 }}>Had a dent or a scrape? Know if claiming is worth it.</div>
          <div style={{ fontSize: 30, color: '#ffdc6b' }}>Insurer payout, your cost and No-Claim Bonus impact, line by line. Free.</div>
        </div>
      </div>
    ),
    size
  );
}
