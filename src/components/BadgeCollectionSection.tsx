import { Check, Lock, Sparkles } from 'lucide-react';
import { BADGE_CATALOG, BadgeGlyph, type BadgeLanguage } from '../data/badgesCatalog';
import { useI18n } from '../i18n/LanguageContext';
import {
  ALL_BADGE_IDS,
  MAX_EQUIPPED_BADGES,
  normalizeBadgeList,
  normalizeEquippedBadges,
  type BadgeId,
} from '../types/room';

interface BadgeCollectionSectionProps {
  unlockedBadges?: BadgeId[] | null;
  equippedBadges?: BadgeId[] | null;
  interactive?: boolean;
  onToggleEquip?: (badgeId: BadgeId) => void;
  compact?: boolean;
}

export function BadgeCollectionSection({
  unlockedBadges,
  equippedBadges,
  interactive = false,
  onToggleEquip,
  compact = false,
}: BadgeCollectionSectionProps) {
  const { t, language } = useI18n();
  const lang: BadgeLanguage =
    language === 'en' || language === 'es' || language === 'fr' ? language : 'pt-BR';

  const normalizedUnlocked = normalizeBadgeList(unlockedBadges);
  const normalizedEquipped = normalizeEquippedBadges(equippedBadges, normalizedUnlocked);

  return (
    <div className="rounded-lg bg-[#070709] border border-zinc-800 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{t('badges.collectionTitle')}</span>
        </div>
        <span className="text-[11px] font-mono text-zinc-400">
          {t('badges.equippedCounter', {
            count: normalizedEquipped.length,
            max: MAX_EQUIPPED_BADGES,
          })}
        </span>
      </div>

      <p className="text-[11px] text-zinc-400 leading-snug">
        {interactive ? t('badges.collectionHintSelf') : t('badges.collectionHintOther')}
      </p>

      <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-1'} gap-2`}>
        {ALL_BADGE_IDS.map((badgeId) => {
          const def = BADGE_CATALOG[badgeId];
          const isUnlocked = normalizedUnlocked.includes(badgeId);
          const isEquipped = normalizedEquipped.includes(badgeId);
          const canEquipMore = normalizedEquipped.length < MAX_EQUIPPED_BADGES;

          return (
            <div
              key={badgeId}
              className={`rounded-md border p-3 flex items-center justify-between gap-3 transition-colors ${
                isUnlocked
                  ? isEquipped
                    ? 'bg-amber-950/20 border-amber-500/45'
                    : 'bg-[#0D0E13] border-zinc-700/80'
                  : 'bg-[#090A0E] border-zinc-800/70 opacity-75'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                    isUnlocked
                      ? 'bg-zinc-900 border-amber-400/35'
                      : 'bg-zinc-950 border-zinc-800 grayscale opacity-60'
                  }`}
                >
                  <BadgeGlyph badgeId={badgeId} size={24} />
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-white truncate">
                      {def.title[lang]}
                    </span>
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                      {def.seasonTag[lang]}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-snug">
                    {isUnlocked ? def.description[lang] : def.unlockHint[lang]}
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                {!isUnlocked ? (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-medium text-zinc-500">
                    <Lock className="w-3 h-3" />
                    <span>{t('badges.lockedLabel')}</span>
                  </span>
                ) : interactive && onToggleEquip ? (
                  <button
                    type="button"
                    disabled={!isEquipped && !canEquipMore}
                    onClick={() => onToggleEquip(badgeId)}
                    title={
                      !isEquipped && !canEquipMore
                        ? t('badges.maxEquippedReached', { max: MAX_EQUIPPED_BADGES })
                        : undefined
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                      isEquipped
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
                        : canEquipMore
                          ? 'bg-zinc-800 border-zinc-600 text-white hover:bg-zinc-700'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    {isEquipped && <Check className="w-3 h-3" />}
                    <span>{isEquipped ? t('badges.equippedBtn') : t('badges.equipBtn')}</span>
                  </button>
                ) : isEquipped ? (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-950/60 border border-amber-500/40 text-[10px] font-semibold text-amber-200">
                    <Check className="w-3 h-3" />
                    <span>{t('badges.onProfile')}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-medium text-zinc-400">
                    {t('badges.inCollection')}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
