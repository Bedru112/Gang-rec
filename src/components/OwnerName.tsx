import { BADGE_CATALOG, BadgeGlyph, SantaHatIcon, type BadgeLanguage } from '../data/badgesCatalog';
import { useI18n } from '../i18n/LanguageContext';
import {
  isStylizedNameEffect,
  normalizeEquippedBadges,
  normalizeNameEffect,
  type BadgeId,
  type NameEffect,
} from '../types/room';
import { sanitizeHexColor } from '../utils/avatar';

export function getNameEffectClassName(effect: NameEffect | null | undefined): string {
  switch (normalizeNameEffect(effect)) {
    case 'rainbow':
      return 'gang-rainbow-name';
    case 'rainbow-pastel':
      return 'gang-rainbow-pastel-name';
    case 'rainbow-neon':
      return 'gang-rainbow-neon-name';
    case 'rainbow-fire':
      return 'gang-rainbow-fire-name';
    case 'gradient-sunset':
      return 'gang-gradient-sunset-name';
    case 'gradient-ocean':
      return 'gang-gradient-ocean-name';
    case 'gradient-aurora':
      return 'gang-gradient-aurora-name';
    case 'gradient-cyber':
      return 'gang-gradient-cyber-name';
    case 'gradient-gold':
      return 'gang-gradient-gold-name';
    case 'gradient-crimson':
      return 'gang-gradient-crimson-name';
    default:
      return '';
  }
}

export function getNameEffectTagClass(effect: NameEffect | null | undefined): string {
  switch (normalizeNameEffect(effect)) {
    case 'rainbow-pastel':
      return 'bg-zinc-900/80 border-pink-300/50 text-pink-200';
    case 'rainbow-neon':
      return 'bg-zinc-900/80 border-cyan-400/50 text-cyan-200';
    case 'rainbow-fire':
      return 'bg-zinc-900/80 border-orange-400/50 text-orange-200';
    case 'gradient-sunset':
      return 'bg-zinc-900/80 border-rose-400/50 text-rose-200';
    case 'gradient-ocean':
      return 'bg-zinc-900/80 border-sky-400/50 text-sky-200';
    case 'gradient-aurora':
      return 'bg-zinc-900/80 border-emerald-400/50 text-emerald-200';
    case 'gradient-cyber':
      return 'bg-zinc-900/80 border-cyan-400/50 text-fuchsia-200';
    case 'gradient-gold':
      return 'bg-zinc-900/80 border-amber-400/50 text-amber-200';
    case 'gradient-crimson':
      return 'bg-zinc-900/80 border-red-400/50 text-red-200';
    default:
      return 'bg-zinc-900/80 border-fuchsia-400/50 text-fuchsia-200';
  }
}

interface OwnerNameProps {
  nick: string;
  isAppOwner?: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  hasDiscord?: boolean;
  equippedBadges?: BadgeId[] | null;
  showCallSantaHat?: boolean;
  className?: string;
}

function DiscordLogoBadge({ label }: { label: string }) {
  return (
    <span
      title={label}
      className="inline-flex items-center shrink-0 text-[#5865F2]"
    >
      <svg
        className="w-3.5 h-3.5"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-label={label}
      >
        <path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.02.06.03.09.02 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z" />
      </svg>
    </span>
  );
}

export function OwnerName({
  nick,
  isAppOwner = false,
  hasRedName = false,
  nameColor = null,
  nameEffect = 'none',
  nameTag = null,
  hasDiscord = false,
  equippedBadges = null,
  showCallSantaHat = false,
  className = '',
}: OwnerNameProps) {
  const { t, language } = useI18n();
  const badgeLang: BadgeLanguage =
    language === 'en' || language === 'es' || language === 'fr' ? language : 'pt-BR';
  const customHex = sanitizeHexColor(nameColor) ?? (hasRedName ? '#f87171' : null);
  const resolvedEffect = normalizeNameEffect(nameEffect);
  const effectiveHex = customHex ?? (isAppOwner ? '#c084fc' : null);
  const cleanTag = typeof nameTag === 'string' && nameTag.trim() ? nameTag.trim().slice(0, 12) : null;
  const showCustomTag = Boolean(cleanTag && !(isAppOwner && cleanTag.toUpperCase() === 'ADM'));
  const resolvedBadges = normalizeEquippedBadges(
    equippedBadges ?? undefined,
    equippedBadges ?? undefined
  );
  const hasSantaHatBadge = resolvedBadges.includes('christmas_santa');
  const trailingBadges =
    showCallSantaHat && hasSantaHatBadge
      ? resolvedBadges.filter((id) => id !== 'christmas_santa')
      : resolvedBadges;

  const isStylized = isStylizedNameEffect(resolvedEffect);
  const effectClassName = getNameEffectClassName(resolvedEffect);
  const isGlowing = resolvedEffect === 'glow';

  const glowShadowColor = effectiveHex ?? '#ffffff';
  const nameStyle = isStylized
    ? undefined
    : effectiveHex || isGlowing
      ? {
          ...(effectiveHex ? { color: effectiveHex } : {}),
          textShadow: isGlowing
            ? `0 0 6px ${glowShadowColor}, 0 0 14px ${glowShadowColor}cc, 0 0 22px ${glowShadowColor}66`
            : 'none',
        }
      : { textShadow: 'none' as const };

  const tagStyle =
    !isStylized && effectiveHex
      ? {
          color: effectiveHex,
          borderColor: `${effectiveHex}55`,
          backgroundColor: `${effectiveHex}18`,
        }
      : undefined;

  const content = (
    <>
      {showCallSantaHat && hasSantaHatBadge && (
        <span
          title={BADGE_CATALOG.christmas_santa.title[badgeLang]}
          className="inline-flex items-center shrink-0 -mt-0.5"
        >
          <SantaHatIcon size={15} tilted />
        </span>
      )}
      <span
        className={`truncate ${
          isStylized
            ? `${effectClassName} font-semibold`
            : effectiveHex || isAppOwner
              ? 'font-semibold'
              : ''
        }`}
        style={nameStyle}
      >
        {nick}
      </span>
      {isAppOwner && (
        <span
          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wide leading-none border border-red-500/45 bg-red-500/15 text-red-300 shrink-0"
        >
          ADM
        </span>
      )}
      {showCustomTag && cleanTag && (
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none border shrink-0 ${
            isStylized
              ? getNameEffectTagClass(resolvedEffect)
              : effectiveHex
                ? ''
                : 'bg-zinc-900 border-zinc-700 text-zinc-200'
          }`}
          style={tagStyle}
        >
          {cleanTag}
        </span>
      )}
      {hasDiscord && <DiscordLogoBadge label={t('owner.loggedWithDiscord')} />}
      {trailingBadges.map((badgeId) => {
        const def = BADGE_CATALOG[badgeId];
        return (
          <span
            key={badgeId}
            title={def.title[badgeLang]}
            className="inline-flex items-center shrink-0"
          >
            <BadgeGlyph badgeId={badgeId} size={14} />
          </span>
        );
      })}
    </>
  );

  if (isAppOwner) {
    return (
      <span
        title={t('owner.appOwner')}
        className={`relative inline-flex items-center gap-1.5 min-w-0 max-w-full group/owner cursor-default align-bottom ${className}`}
      >
        {content}
        <span
          role="tooltip"
          className="pointer-events-none opacity-0 group-hover/owner:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-1.5 z-50 px-2 py-0.5 rounded-md bg-purple-950 border border-purple-500/50 text-purple-200 text-[10px] font-semibold whitespace-nowrap shadow-lg"
        >
          {t('owner.appOwner')}
        </span>
      </span>
    );
  }

  return (
    <span
      title={customHex || isStylized ? t('owner.customName') : undefined}
      className={`inline-flex items-center gap-1.5 min-w-0 max-w-full align-bottom ${className}`}
    >
      {content}
    </span>
  );
}
