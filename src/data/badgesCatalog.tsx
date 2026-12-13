import { useId } from 'react';
import type { BadgeId } from '../types/room';

export type BadgeLanguage = 'pt-BR' | 'en' | 'es' | 'fr';

export interface BadgeDefinition {
  id: BadgeId;
  seasonTag: Record<BadgeLanguage, string>;
  title: Record<BadgeLanguage, string>;
  description: Record<BadgeLanguage, string>;
  unlockHint: Record<BadgeLanguage, string>;
  accentColor: string;
}

export const BADGE_CATALOG: Record<BadgeId, BadgeDefinition> = {
  christmas_santa: {
    id: 'christmas_santa',
    seasonTag: {
      'pt-BR': 'Natal da GANG',
      en: 'GANG Christmas',
      es: 'Navidad de la GANG',
      fr: 'Noël de la GANG',
    },
    title: {
      'pt-BR': 'Gorro do Papai Noel',
      en: "Santa's Hat",
      es: 'Gorro de Papá Noel',
      fr: 'Bonnet du Père Noël',
    },
    description: {
      'pt-BR': 'Você encontrou o Papai Noel escondido e ativou a magia do Natal na GANG.',
      en: 'You found the hidden Santa and activated Christmas magic on GANG.',
      es: 'Encontraste a Papá Noel escondido y activaste la magia de Navidad en la GANG.',
      fr: 'Vous avez trouvé le Père Noël caché et activé la magie de Noël sur GANG.',
    },
    unlockHint: {
      'pt-BR': 'Encontre o Papai Noel escondido no canto da tela.',
      en: 'Find the hidden Santa peeking in the corner of the screen.',
      es: 'Encuentra a Papá Noel escondido en la esquina de la pantalla.',
      fr: 'Trouvez le Père Noël caché dans le coin de l’écran.',
    },
    accentColor: '#ef4444',
  },
};

export function SantaHatIcon({
  size = 16,
  className = '',
  tilted = false,
}: {
  size?: number;
  className?: string;
  tilted?: boolean;
}) {
  const gradId = useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={tilted ? { transform: 'rotate(-10deg)' } : undefined}
      aria-hidden="true"
    >
      {/* Red hat body */}
      <path
        d="M5.5 21.5C6.2 13.8 11.2 6.8 18.8 5.2C22.4 4.4 25.5 6.4 26.6 9.8C27.2 11.6 26.8 13.8 26.3 15.2C25.2 13.9 23.4 12.8 20.6 13.2C18.8 13.4 18.2 16.4 20.4 18.8L5.5 21.5Z"
        fill={`url(#${gradId})`}
        stroke="#7f1d1d"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Subtle highlight fold */}
      <path
        d="M9.5 18.2C10.5 12.8 14.3 8.4 19.2 7.1"
        stroke="#fca5a5"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.7"
      />
      {/* White fur cuff */}
      <rect
        x="3.5"
        y="19.8"
        width="19.5"
        height="6"
        rx="3"
        fill="#f8fafc"
        stroke="#cbd5e1"
        strokeWidth="1.1"
      />
      {/* Fluffy fur bumps */}
      <circle cx="6.2" cy="22.8" r="2.6" fill="#ffffff" />
      <circle cx="10.4" cy="23.1" r="2.7" fill="#ffffff" />
      <circle cx="14.8" cy="22.9" r="2.7" fill="#ffffff" />
      <circle cx="19.4" cy="22.7" r="2.6" fill="#ffffff" />
      {/* White pom-pom */}
      <circle
        cx="26.3"
        cy="14.2"
        r="3.4"
        fill="#ffffff"
        stroke="#cbd5e1"
        strokeWidth="1.1"
      />
      <defs>
        <linearGradient
          id={gradId}
          x1="7"
          y1="7"
          x2="25"
          y2="21"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="55%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function BadgeGlyph({
  badgeId,
  size = 16,
  className = '',
}: {
  badgeId: BadgeId;
  size?: number;
  className?: string;
}) {
  if (badgeId === 'christmas_santa') {
    return <SantaHatIcon size={size} className={className} />;
  }
  return null;
}
