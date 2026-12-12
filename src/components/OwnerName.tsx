import { useI18n } from '../i18n/LanguageContext';
import type { NameEffect } from '../types/room';
import { sanitizeHexColor } from '../utils/avatar';

interface OwnerNameProps {
  nick: string;
  isAppOwner?: boolean;
  hasRedName?: boolean;
  nameColor?: string | null;
  nameEffect?: NameEffect | null;
  nameTag?: string | null;
  hasDiscord?: boolean;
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
  className = '',
}: OwnerNameProps) {
  const { t } = useI18n();
  const customHex = sanitizeHexColor(nameColor) ?? (hasRedName ? '#f87171' : null);
  const resolvedEffect: NameEffect =
    nameEffect === 'rainbow' ? 'rainbow' : nameEffect === 'glow' ? 'glow' : 'none';
  const effectiveHex = customHex ?? (isAppOwner ? '#c084fc' : null);
  const cleanTag = typeof nameTag === 'string' && nameTag.trim() ? nameTag.trim().slice(0, 12) : null;
  const showCustomTag = Boolean(cleanTag && !(isAppOwner && cleanTag.toUpperCase() === 'ADM'));

  const isRainbow = resolvedEffect === 'rainbow';
  const isGlowing = resolvedEffect === 'glow';

  const nameStyle = isRainbow
    ? undefined
    : effectiveHex
      ? {
          color: effectiveHex,
          ...(isGlowing ? { textShadow: `0 0 10px ${effectiveHex}88` } : {}),
        }
      : undefined;

  const tagStyle =
    !isRainbow && effectiveHex
      ? {
          color: effectiveHex,
          borderColor: `${effectiveHex}55`,
          backgroundColor: `${effectiveHex}18`,
        }
      : undefined;

  const content = (
    <>
      <span
        className={`truncate ${
          isRainbow
            ? 'gang-rainbow-name font-semibold'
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
            isRainbow
              ? 'bg-zinc-900/80 border-fuchsia-400/50 text-fuchsia-200'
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
      title={customHex || isRainbow ? t('owner.customName') : undefined}
      className={`inline-flex items-center gap-1.5 min-w-0 max-w-full align-bottom ${className}`}
    >
      {content}
    </span>
  );
}
