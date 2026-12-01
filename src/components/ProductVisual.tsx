import React, { useState } from 'react';
import { Armchair } from 'lucide-react';

interface ProductVisualProps {
  imageUrl: string;
  alt: string;
  className?: string;
}

function ArchitecturalSvgPlate({ variant }: { variant: string }) {
  switch (variant) {
    case 'travertine-table':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="bgTrav" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F2EFE8" />
              <stop offset="100%" stopColor="#E4DFD4" />
            </linearGradient>
            <linearGradient id="stoneTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E9E2D4" />
              <stop offset="55%" stopColor="#DCD2C0" />
              <stop offset="100%" stopColor="#C9BEA9" />
            </linearGradient>
            <linearGradient id="stoneCol" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#C7BCA6" />
              <stop offset="40%" stopColor="#DFD6C4" />
              <stop offset="100%" stopColor="#B8AC95" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#bgTrav)" />
          <ellipse cx="200" cy="236" rx="135" ry="18" fill="#1A1917" fillOpacity="0.09" />
          <rect x="108" y="156" width="44" height="76" rx="6" fill="url(#stoneCol)" />
          <rect x="248" y="156" width="44" height="76" rx="6" fill="url(#stoneCol)" />
          <rect x="64" y="132" width="272" height="28" rx="12" fill="url(#stoneTop)" stroke="#B7AB94" strokeWidth="1" />
          <ellipse cx="200" cy="136" rx="124" ry="8" fill="#F5F1E8" fillOpacity="0.65" />
          <path d="M135 144 C170 148, 220 142, 265 146" stroke="#B7AB94" strokeWidth="1.2" fill="none" strokeOpacity="0.5" />
          <rect x="176" y="102" width="48" height="30" rx="12" fill="#9A7B4F" fillOpacity="0.22" stroke="#9A7B4F" strokeOpacity="0.45" />
        </svg>
      );

    case 'teak-credenza':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="bgCred" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F3F0EA" />
              <stop offset="100%" stopColor="#E6E0D4" />
            </linearGradient>
            <linearGradient id="teakBody" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A97449" />
              <stop offset="50%" stopColor="#8F5D37" />
              <stop offset="100%" stopColor="#724829" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#bgCred)" />
          <ellipse cx="200" cy="242" rx="148" ry="14" fill="#1A1917" fillOpacity="0.09" />
          <rect x="86" y="206" width="12" height="34" rx="2" fill="#5D3A21" />
          <rect x="302" y="206" width="12" height="34" rx="2" fill="#5D3A21" />
          <rect x="188" y="206" width="10" height="30" rx="2" fill="#5D3A21" />
          <rect x="64" y="120" width="272" height="88" rx="4" fill="url(#teakBody)" />
          <rect x="64" y="114" width="272" height="9" rx="2" fill="#BA8456" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((i) => (
            <line
              key={i}
              x1={76 + i * 12.2}
              y1="128"
              x2={76 + i * 12.2}
              y2="202"
              stroke="#5E391F"
              strokeWidth="1.4"
              strokeOpacity="0.45"
            />
          ))}
          <line x1="154" y1="124" x2="154" y2="206" stroke="#4D2E18" strokeWidth="1.5" />
          <line x1="246" y1="124" x2="246" y2="206" stroke="#4D2E18" strokeWidth="1.5" />
          <rect x="142" y="156" width="4" height="18" rx="2" fill="#D4B475" />
          <rect x="254" y="156" width="4" height="18" rx="2" fill="#D4B475" />
          <path d="M112 114 L126 114 L122 86 L116 86 Z" fill="#D6CFC2" />
        </svg>
      );

    case 'spindle-chair':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="bgSpin" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F3F0E9" />
              <stop offset="100%" stopColor="#E4DFD3" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#bgSpin)" />
          <ellipse cx="145" cy="246" rx="52" ry="10" fill="#1A1917" fillOpacity="0.09" />
          <ellipse cx="258" cy="246" rx="52" ry="10" fill="#1A1917" fillOpacity="0.09" />
          {/* Left Chair */}
          <path d="M108 164 L100 244 M176 164 L184 244 M118 166 L114 234 M168 166 L172 234" stroke="#6E472B" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M104 82 C104 72, 180 72, 180 82" stroke="#5A3921" strokeWidth="9" fill="none" strokeLinecap="round" />
          {[0, 1, 2, 3, 4].map((i) => (
            <line key={i} x1={116 + i * 13} y1="84" x2={116 + i * 13} y2="156" stroke="#7A5033" strokeWidth="3.2" />
          ))}
          <rect x="102" y="154" width="82" height="13" rx="6" fill="#8A5B39" />
          {/* Right Chair */}
          <path d="M220 164 L212 244 M288 164 L296 244 M230 166 L226 234 M280 166 L284 234" stroke="#6E472B" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M216 82 C216 72, 292 72, 292 82" stroke="#5A3921" strokeWidth="9" fill="none" strokeLinecap="round" />
          {[0, 1, 2, 3, 4].map((i) => (
            <line key={i} x1={228 + i * 13} y1="84" x2={228 + i * 13} y2="156" stroke="#7A5033" strokeWidth="3.2" />
          ))}
          <rect x="214" y="154" width="82" height="13" rx="6" fill="#8A5B39" />
        </svg>
      );

    case 'cane-bookshelf':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#EFECE4" />
          <ellipse cx="200" cy="264" rx="100" ry="12" fill="#1A1917" fillOpacity="0.08" />
          <rect x="128" y="42" width="144" height="202" rx="4" fill="#D9C8AE" fillOpacity="0.45" stroke="#8C623E" strokeWidth="6" />
          {[84, 126, 168, 210].map((y) => (
            <rect key={y} x="131" y={y} width="138" height="6" fill="#7D5432" />
          ))}
          <line x1="128" y1="244" x2="128" y2="262" stroke="#684426" strokeWidth="7" strokeLinecap="round" />
          <line x1="272" y1="244" x2="272" y2="262" stroke="#684426" strokeWidth="7" strokeLinecap="round" />
          <rect x="148" y="58" width="12" height="26" fill="#2C3E35" rx="1" />
          <rect x="163" y="62" width="10" height="22" fill="#9A7B4F" rx="1" />
          <rect x="176" y="55" width="11" height="29" fill="#5A534A" rx="1" />
          <circle cx="235" cy="112" r="13" fill="#C9BEA9" />
          <rect x="150" y="142" width="42" height="26" fill="#EAE4D8" stroke="#B7AB94" rx="2" />
        </svg>
      );

    case 'rattan-nightstand':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#F1EEE7" />
          <ellipse cx="200" cy="246" rx="88" ry="12" fill="#1A1917" fillOpacity="0.09" />
          <line x1="138" y1="194" x2="132" y2="242" stroke="#754D2E" strokeWidth="7" strokeLinecap="round" />
          <line x1="262" y1="194" x2="268" y2="242" stroke="#754D2E" strokeWidth="7" strokeLinecap="round" />
          <rect x="128" y="108" width="144" height="90" rx="5" fill="#9B6B43" />
          <rect x="124" y="102" width="152" height="9" rx="3" fill="#B38054" />
          <rect x="140" y="120" width="120" height="36" rx="3" fill="#D5BC96" stroke="#785030" strokeWidth="1.5" />
          <circle cx="200" cy="138" r="3.5" fill="#634024" />
          <rect x="140" y="164" width="120" height="24" rx="2" fill="#5E3C22" fillOpacity="0.35" />
          <rect x="184" y="84" width="32" height="18" rx="4" fill="#DDD4C3" />
          <path d="M174 84 L226 84 L216 58 L184 58 Z" fill="#FAF7F0" stroke="#D5CBB8" />
        </svg>
      );

    case 'brass-floor-lamp':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="lampGlow" cx="50%" cy="28%" r="42%">
              <stop offset="0%" stopColor="#F5DDA6" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#EFECE4" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="400" height="300" fill="#EFECE4" />
          <rect width="400" height="300" fill="url(#lampGlow)" />
          <ellipse cx="200" cy="256" rx="56" ry="11" fill="#1A1917" fillOpacity="0.1" />
          <rect x="166" y="236" width="68" height="18" rx="5" fill="#D7CEBC" stroke="#B7AC98" />
          <line x1="200" y1="88" x2="200" y2="236" stroke="#B6914E" strokeWidth="6" />
          <path d="M150 96 L250 96 L234 46 L166 46 Z" fill="#FAF6ED" stroke="#D2C7B4" strokeWidth="1.5" />
          <ellipse cx="200" cy="96" rx="50" ry="6" fill="#F2E2BA" fillOpacity="0.65" />
        </svg>
      );

    case 'alabaster-pendant':
    default:
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="alabasterGlow" cx="50%" cy="54%" r="38%">
              <stop offset="0%" stopColor="#FFF6DF" />
              <stop offset="60%" stopColor="#E6DCC6" />
              <stop offset="100%" stopColor="#EFECE4" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="400" height="300" fill="#EFECE4" />
          <circle cx="200" cy="162" r="105" fill="url(#alabasterGlow)" />
          <rect x="184" y="14" width="32" height="10" rx="2" fill="#9A7B4F" />
          <line x1="200" y1="24" x2="200" y2="110" stroke="#2D2A26" strokeWidth="2.5" />
          <rect x="190" y="108" width="20" height="14" rx="2" fill="#B59153" />
          <path d="M132 182 C132 128, 268 128, 268 182 Z" fill="#F8F3E8" stroke="#D4C9B3" strokeWidth="1.5" />
          <ellipse cx="200" cy="182" rx="68" ry="12" fill="#EFE4C9" stroke="#D4C9B3" />
        </svg>
      );
  }
}

export const ProductVisual: React.FC<ProductVisualProps> = ({
  imageUrl,
  alt,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  if (imageUrl.startsWith('svg:')) {
    const variant = imageUrl.replace('svg:', '');
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#EFECE4] ${className}`}>
        <ArchitecturalSvgPlate variant={variant} />
      </div>
    );
  }

  if (imgError || !imageUrl) {
    return (
      <div
        className={`relative w-full h-full overflow-hidden bg-gradient-to-br from-[#EFECE4] to-[#E3DDD0] flex flex-col items-center justify-center p-4 text-center ${className}`}
      >
        <Armchair className="w-8 h-8 text-[#8C8476] mb-2" />
        <span className="text-xs font-medium text-[#6E6A63] line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};
