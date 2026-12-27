import React from 'react';

/** Side view of a motorcycle or scooter, front on the right, in a 320 x 200 frame. */
export function TwoWheeler({ type, paint, line = false }: { type: 'motorcycle' | 'scooter'; paint: { body: string; shade: string }; line?: boolean }) {
  const edge = line ? 'rgba(232,228,218,0.55)' : 'rgba(20,19,16,0.3)';
  const fill = (c: string) => (line ? 'rgba(212,206,191,0.08)' : c);
  const bar = (c: string) => (line ? edge : c);
  const panel = { fill: fill(paint.body), stroke: edge, strokeWidth: 1.6, strokeLinejoin: 'round' as const };
  const shade = { ...panel, fill: fill(paint.shade) };
  const dark = { ...panel, fill: fill('#1b1e25') };
  const steel = { ...panel, fill: fill('#9aa3af') };
  const rod = (d: string, w: number, c = '#5c6470') => <path d={d} fill="none" stroke={bar(c)} strokeWidth={line ? 1.6 : w} strokeLinecap="round" strokeLinejoin="round" />;
  const wheel = (cx: number, cy: number, r: number) => (
    <g>
      <circle cx={cx} cy={cy} r={r - 4} fill="none" stroke={bar('#1b1e25')} strokeWidth={line ? 1.6 : 9} />
      <circle cx={cx} cy={cy} r={r - 10} fill="none" stroke={bar('#b9c1cc')} strokeWidth={line ? 1 : 3} />
      {[0, 60, 120].map((a) => {
        const dx = (r - 11) * Math.cos((a * Math.PI) / 180);
        const dy = (r - 11) * Math.sin((a * Math.PI) / 180);
        return <line key={a} x1={cx - dx} y1={cy - dy} x2={cx + dx} y2={cy + dy} stroke={bar('#7b8592')} strokeWidth={line ? 1 : 3} />;
      })}
      <circle cx={cx} cy={cy} r={r * 0.24} fill={fill('#b9c1cc')} stroke={edge} strokeWidth="1.4" />
    </g>
  );

  if (type === 'scooter') {
    return (
      <g>
        {!line && <ellipse cx="164" cy="188" rx="132" ry="6" fill="#141310" opacity="0.14" />}
        {wheel(78, 160, 27)}
        {wheel(250, 160, 27)}
        {rod('M250 160 L216 62', 8)}
        <path d="M60 158 L116 152 L118 164 L62 170 Z" {...steel} />
        <path d="M222 138 C230 122 268 120 284 144 L276 148 C264 134 244 134 232 146 Z" {...panel} />
        <path d="M118 142 L228 136 C234 144 232 154 222 156 L124 160 Z" {...shade} />
        <path d="M36 112 C44 90 92 84 146 94 C156 112 154 134 142 152 L112 154 C108 130 62 126 46 142 C36 134 32 122 36 112 Z" {...panel} />
        <path d="M44 116 C70 104 112 106 144 118" fill="none" stroke={edge} strokeWidth="1.6" />
        <path d="M46 90 C70 76 122 76 150 90 C152 96 148 100 142 100 C110 92 76 92 50 98 C44 98 42 94 46 90 Z" {...dark} />
        {rod('M44 92 L32 88 L36 100', 4)}
        <path d="M202 56 L226 54 C242 84 248 112 240 140 L222 144 C218 112 210 84 202 56 Z" {...panel} />
        <path d="M196 40 L226 36 C238 42 240 56 230 62 L200 62 C194 56 192 46 196 40 Z" {...panel} />
        <ellipse cx="230" cy="49" rx="8" ry="9" fill={line ? 'none' : '#f6f1d3'} stroke={edge} strokeWidth="1.6" />
        {rod('M206 42 L186 38', 6, '#1b1e25')}
        {rod('M202 40 L196 20', 3)}
        <ellipse cx="193" cy="15" rx="11" ry="7" {...dark} />
        <path d="M34 106 L46 102 L46 116 L36 118 Z" fill={line ? 'none' : '#c0392b'} stroke={edge} strokeWidth="1.4" />
      </g>
    );
  }
  return (
    <g>
      {!line && <ellipse cx="162" cy="190" rx="138" ry="6" fill="#141310" opacity="0.14" />}
      {wheel(70, 146, 42)}
      {wheel(250, 146, 42)}
      {rod('M70 146 L150 138', 8)}
      {rod('M98 104 L82 142', 6, '#a3262c')}
      {rod('M250 146 L218 60', 9, '#9aa3af')}
      {rod('M140 108 L128 146 L188 158 L210 88', 6, '#27324d')}
      <path d="M128 108 L188 104 L196 140 C192 154 178 160 158 160 L134 154 Z" {...steel} />
      {[116, 124, 132].map((y) => <path key={y} d={`M136 ${y} L188 ${y - 3}`} fill="none" stroke={edge} strokeWidth="2" />)}
      <circle cx="152" cy="146" r="10" fill={fill('#6f7b8c')} stroke={edge} strokeWidth="1.6" />
      {rod('M184 142 C190 170 160 166 132 164', 7, '#6f7b8c')}
      <path d="M44 146 L132 156 L132 170 L46 164 C40 160 40 150 44 146 Z" {...steel} />
      <path d="M212 118 C228 98 270 94 294 118 L288 124 C268 106 240 108 220 126 Z" {...panel} />
      <path d="M94 98 L146 100 L136 128 L112 126 C102 120 96 110 94 98 Z" {...panel} />
      <path d="M34 84 L58 74 L112 92 L104 104 L52 96 Z" {...panel} />
      <path d="M58 76 C80 68 104 80 136 82 C142 88 140 96 134 100 C108 98 84 92 62 88 Z" {...dark} />
      <path d="M132 96 C130 74 152 58 184 58 C206 58 216 70 220 84 C204 98 170 104 136 102 Z" {...panel} />
      <path d="M148 80 C164 70 188 68 206 76" fill="none" stroke={edge} strokeWidth="1.6" />
      <path d="M224 52 C240 48 254 58 254 70 C252 82 238 88 226 84 Z" {...panel} />
      <ellipse cx="248" cy="69" rx="7" ry="11" fill={line ? 'none' : '#f6f1d3'} stroke={edge} strokeWidth="1.6" />
      {rod('M220 62 L212 46 L194 44', 5, '#1b1e25')}
      {rod('M212 46 L202 22', 3)}
      <ellipse cx="198" cy="17" rx="13" ry="7" {...dark} />
      <path d="M32 84 L44 80 L46 92 L36 94 Z" fill={line ? 'none' : '#c0392b'} stroke={edge} strokeWidth="1.4" />
    </g>
  );
}
