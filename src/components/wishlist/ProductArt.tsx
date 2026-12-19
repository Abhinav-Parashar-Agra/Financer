import { useId } from 'react';

import { cn } from '@/lib/utils';
import type { DreamArtwork } from '@/types/finance';

interface Palette {
  from: string;
  to: string;
  accent: string;
  motif: string;
}

const PALETTES: Record<DreamArtwork, Palette> = {
  headphones: { from: '#FFE9DC', to: '#FFD2BC', accent: '#F47738', motif: '#FFB48A' },
  keyboard: { from: '#FFF3DD', to: '#FFE3B8', accent: '#F47738', motif: '#F3C36B' },
  camera: { from: '#E9F3EE', to: '#D5E8DD', accent: '#1B7A57', motif: '#93C4AC' },
  earbuds: { from: '#F3EDE7', to: '#E5D8CB', accent: '#C94F16', motif: '#D8B9A1' },
  lamp: { from: '#FFF2E4', to: '#FFDFC4', accent: '#E36226', motif: '#FFC79F' },
  sneakers: { from: '#F5EFE8', to: '#EADFD1', accent: '#F47738', motif: '#E4C9AE' },
  generic: { from: '#FFE9DC', to: '#FFCBAD', accent: '#C94F16', motif: '#FFB48A' },
};

function Sparkle({
  x,
  y,
  size = 7,
  color = '#FFFFFF',
  opacity = 0.85,
}: {
  x: number;
  y: number;
  size?: number;
  color?: string;
  opacity?: number;
}) {
  return (
    <path
      d={`M${x} ${y - size} Q${x + size * 0.2} ${y - size * 0.2} ${x + size} ${y} Q${x + size * 0.2} ${y + size * 0.2} ${x} ${y + size} Q${x - size * 0.2} ${y + size * 0.2} ${x - size} ${y} Q${x - size * 0.2} ${y - size * 0.2} ${x} ${y - size}Z`}
      fill={color}
      opacity={opacity}
    />
  );
}

export function ProductArt({
  artwork,
  label,
  className,
  decorative = false,
}: {
  artwork: DreamArtwork;
  label: string;
  className?: string;
  decorative?: boolean;
}) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const palette = PALETTES[artwork];

  return (
    <svg
      viewBox="0 0 400 260"
      preserveAspectRatio="xMidYMid slice"
      className={cn('block h-full w-full', className)}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : `${label} — illustrative placeholder artwork`}
      aria-hidden={decorative ? true : undefined}
    >
      <defs>
        <linearGradient id={`art-${gradientId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.from} />
          <stop offset="100%" stopColor={palette.to} />
        </linearGradient>
        <linearGradient id={`art-gloss-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="400" height="260" fill={`url(#art-${gradientId})`} />
      <circle cx="326" cy="44" r="92" fill={palette.motif} opacity="0.42" />
      <circle cx="58" cy="226" r="58" fill="#FFFFFF" opacity="0.24" />
      <path
        d="M0 222 C92 190 152 230 238 206 C302 188 350 198 400 176 L400 260 L0 260Z"
        fill="#FFFFFF"
        opacity="0.18"
      />
      <Sparkle x={58} y={56} size={7} />
      <Sparkle x={342} y={196} size={5} opacity={0.7} />
      <circle cx="98" cy="86" r="3.5" fill="#FFFFFF" opacity="0.8" />
      <ellipse cx="200" cy="228" rx="124" ry="14" fill="#3B1F0E" opacity="0.1" />

      {artwork === 'headphones' ? (
        <g>
          <path
            d="M118 152 C112 62 288 62 282 152"
            fill="none"
            stroke="#2D2622"
            strokeWidth="19"
            strokeLinecap="round"
          />
          <path
            d="M131 122 C138 78 262 78 269 122"
            fill="none"
            stroke="#4A3F38"
            strokeWidth="6"
            strokeLinecap="round"
            opacity="0.75"
          />
          <rect x="98" y="132" width="60" height="88" rx="28" fill="#2D2622" />
          <rect x="110" y="146" width="36" height="60" rx="18" fill="#F47738" />
          <rect x="116" y="152" width="10" height="34" rx="5" fill={`url(#art-gloss-${gradientId})`} />
          <rect x="242" y="132" width="60" height="88" rx="28" fill="#2D2622" />
          <rect x="254" y="146" width="36" height="60" rx="18" fill="#F47738" />
          <rect x="260" y="152" width="10" height="34" rx="5" fill={`url(#art-gloss-${gradientId})`} />
          <path
            d="M82 168 C70 174 70 190 82 196"
            fill="none"
            stroke={palette.accent}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M64 158 C46 170 46 194 64 206"
            fill="none"
            stroke={palette.accent}
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.6"
          />
          <circle cx="298" cy="128" r="8" fill="#FFF6EF" opacity="0.9" />
        </g>
      ) : null}

      {artwork === 'keyboard' ? (
        <g transform="rotate(-7 200 140)">
          <rect x="78" y="104" width="248" height="106" rx="20" fill="#3B2C23" opacity="0.16" />
          <rect x="74" y="94" width="252" height="106" rx="19" fill="#2D2622" />
          <rect x="84" y="86" width="232" height="98" rx="15" fill="#FFF8EE" />
          {[0, 1, 2, 3].map((row) =>
            row === 3
              ? null
              : Array.from({ length: 9 - (row === 2 ? 1 : 0) }).map((_, col) => {
                  const keyIndex = row * 9 + col;
                  const isAccent = (keyIndex * 7 + row) % 11 === 0;
                  return (
                    <rect
                      key={`${row}-${col}`}
                      x={96 + (row % 2) * 4 + col * 23}
                      y={98 + row * 20}
                      width="19"
                      height="15"
                      rx="5"
                      fill={isAccent ? '#F47738' : '#FFE4D2'}
                    />
                  );
                }),
          )}
          <rect x="96" y="158" width="31" height="15" rx="5" fill="#FFE4D2" />
          <rect x="133" y="158" width="41" height="15" rx="5" fill="#FFD2BC" />
          <rect x="180" y="158" width="112" height="15" rx="5" fill="#F47738" />
          <rect x="298" y="158" width="20" height="15" rx="5" fill="#FFE4D2" />
          <rect x="94" y="98" width="212" height="14" rx="7" fill={`url(#art-gloss-${gradientId})`} opacity="0.6" />
        </g>
      ) : null}

      {artwork === 'camera' ? (
        <g>
          <rect x="148" y="68" width="58" height="34" rx="10" fill="#2D2622" />
          <rect x="160" y="76" width="34" height="12" rx="4" fill="#5D4C41" />
          <rect x="114" y="88" width="172" height="118" rx="26" fill="#FFF9F3" />
          <rect x="114" y="88" width="172" height="118" rx="26" fill="none" stroke="#E8D8C8" strokeWidth="2" />
          <rect x="114" y="118" width="172" height="24" fill="#FFE2D1" />
          <rect x="126" y="122" width="148" height="16" rx="8" fill="#F47738" />
          <rect x="116" y="162" width="168" height="42" rx="22" fill={`url(#art-gloss-${gradientId})`} opacity="0.45" />
          <circle cx="232" cy="72" r="11" fill="#F47738" />
          <circle cx="232" cy="69" r="8" fill="#FF9B62" />
          <circle cx="150" cy="104" r="8" fill="#2D2622" />
          <circle cx="150" cy="104" r="3.5" fill="#FFF6EF" />
          <circle cx="200" cy="150" r="42" fill="#2D2622" />
          <circle cx="200" cy="150" r="32" fill="#5A4B41" />
          <circle cx="200" cy="150" r="22" fill="#223A3E" />
          <circle cx="192" cy="142" r="8" fill="#FFFFFF" opacity="0.8" />
          <circle cx="209" cy="159" r="3.5" fill="#9FD6C1" opacity="0.8" />
          <rect x="252" y="98" width="20" height="10" rx="5" fill="#E8D8C8" />
          <path d="M286 76 L310 62 L318 78 L294 92 Z" fill="#FFFFFF" opacity="0.9" />
          <Sparkle x={316} y={78} size={5} color="#F47738" opacity={0.8} />
        </g>
      ) : null}

      {artwork === 'earbuds' ? (
        <g>
          <g transform="translate(158 92) rotate(-16)">
            <rect x="-9" y="-2" width="18" height="64" rx="9" fill="#FFF9F3" stroke="#E4D3C3" strokeWidth="2" />
            <ellipse cx="0" cy="0" rx="24" ry="20" fill="#FFF9F3" stroke="#E4D3C3" strokeWidth="2" />
            <circle cx="1" cy="-1" r="9" fill="#2D2622" />
            <circle cx="1" cy="-1" r="4" fill="#F47738" />
          </g>
          <g transform="translate(242 92) rotate(16)">
            <rect x="-9" y="-2" width="18" height="64" rx="9" fill="#FFF9F3" stroke="#E4D3C3" strokeWidth="2" />
            <ellipse cx="0" cy="0" rx="24" ry="20" fill="#FFF9F3" stroke="#E4D3C3" strokeWidth="2" />
            <circle cx="-1" cy="-1" r="9" fill="#2D2622" />
            <circle cx="-1" cy="-1" r="4" fill="#F47738" />
          </g>
          <rect x="132" y="130" width="136" height="88" rx="36" fill="#FFF9F3" stroke="#E4D3C3" strokeWidth="2" />
          <path d="M132 164 H268" stroke="#E7D7C7" strokeWidth="3" />
          <circle cx="200" cy="150" r="4.5" fill="#1B7A57" />
          <rect x="152" y="142" width="42" height="14" rx="7" fill={`url(#art-gloss-${gradientId})`} opacity="0.7" />
          <path
            d="M300 112 C312 118 312 132 300 138"
            fill="none"
            stroke={palette.accent}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M314 102 C334 114 334 136 314 148"
            fill="none"
            stroke={palette.accent}
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.55"
          />
        </g>
      ) : null}

      {artwork === 'lamp' ? (
        <g>
          <polygon points="270,122 318,102 356,214 258,214" fill="#FFD39A" opacity="0.45" />
          <rect x="126" y="206" width="148" height="17" rx="8.5" fill="#2D2622" />
          <rect x="148" y="198" width="104" height="12" rx="6" fill="#4A3B31" />
          <path d="M150 198 L196 142" stroke="#2D2622" strokeWidth="11" strokeLinecap="round" />
          <circle cx="196" cy="142" r="9" fill="#F47738" />
          <path d="M196 142 L266 96" stroke="#2D2622" strokeWidth="11" strokeLinecap="round" />
          <g transform="translate(282 92) rotate(34)">
            <path d="M-44 -14 L44 -14 L60 26 L-60 26 Z" fill="#F47738" />
            <rect x="-56" y="22" width="112" height="9" rx="4.5" fill="#FFE1CC" />
            <ellipse cx="0" cy="33" rx="22" ry="9" fill="#FFF2C4" opacity="0.95" />
          </g>
          <circle cx="196" cy="142" r="4" fill="#FFE1CC" />
          <path
            d="M104 98 C116 106 116 122 104 130"
            fill="none"
            stroke={palette.accent}
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.5"
          />
        </g>
      ) : null}

      {artwork === 'sneakers' ? (
        <g>
          <path
            d="M92 184 C108 156 148 140 188 154 C218 164 244 166 286 160 C306 157 322 170 320 192 L92 192 Z"
            fill="#FFF9F3"
            stroke="#E3D2C2"
            strokeWidth="2"
          />
          <path
            d="M92 186 H322 C324 198 316 206 302 206 H112 C98 206 90 198 92 186 Z"
            fill="#2D2622"
          />
          <path
            d="M126 186 C152 174 178 172 214 178 C238 182 262 182 292 176"
            fill="none"
            stroke="#F47738"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path d="M162 154 L196 172" stroke="#2D2622" strokeWidth="5" strokeLinecap="round" />
          <path d="M178 148 L212 168" stroke="#2D2622" strokeWidth="5" strokeLinecap="round" />
          <path d="M196 147 L226 164" stroke="#2D2622" strokeWidth="5" strokeLinecap="round" />
          <path d="M282 164 C290 168 294 178 290 186" fill="none" stroke="#F47738" strokeWidth="6" strokeLinecap="round" />
          <circle cx="116" cy="198" r="30" fill="#FFFFFF" opacity="0.16" />
        </g>
      ) : null}

      {artwork === 'generic' ? (
        <g>
          <rect x="142" y="120" width="116" height="86" rx="16" fill="#C94F16" />
          <rect x="142" y="120" width="116" height="86" rx="16" fill={`url(#art-gloss-${gradientId})`} opacity="0.25" />
          <rect x="128" y="98" width="144" height="34" rx="12" fill="#2D2622" />
          <rect x="188" y="98" width="24" height="108" rx="5" fill="#FFD2BC" />
          <path
            d="M200 96 C178 76 160 74 156 88 C152 102 178 100 200 96Z"
            fill="#FFF9F3"
          />
          <path
            d="M200 96 C222 76 240 74 244 88 C248 102 222 100 200 96Z"
            fill="#FFF9F3"
          />
          <circle cx="200" cy="96" r="10" fill="#F47738" />
          <Sparkle x={124} y={72} size={7} color="#FFFFFF" opacity={0.9} />
          <circle cx="282" cy="82" r="5" fill="#FFFFFF" opacity="0.75" />
        </g>
      ) : null}
    </svg>
  );
}
