import { Cookie, Shield } from 'lucide-react';
import type { LegalTab } from './LegalModal';

export type CookieConsentLevel = 'all' | 'essential';

export const COOKIE_CONSENT_STORAGE_KEY = 'gangrec_cookie_consent_v1';

export function loadCookieConsent(): { level: CookieConsentLevel; updatedAt: number } | null {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { level?: string; updatedAt?: number };
    if (parsed.level === 'all' || parsed.level === 'essential') {
      return {
        level: parsed.level,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveCookieConsent(level: CookieConsentLevel) {
  try {
    localStorage.setItem(
      COOKIE_CONSENT_STORAGE_KEY,
      JSON.stringify({ level, updatedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

interface CookieConsentBannerProps {
  visible: boolean;
  onAccept: (level: CookieConsentLevel) => void;
  onOpenLegal: (tab: LegalTab) => void;
}

export function CookieConsentBanner({
  visible,
  onAccept,
  onOpenLegal,
}: CookieConsentBannerProps) {
  if (!visible) return null;

  return (
    <aside
      aria-label="Aviso de cookies e privacidade"
      className="fixed bottom-3 left-3 right-3 sm:left-4 sm:right-auto sm:max-w-lg z-40 rounded-2xl bg-[#101116]/95 backdrop-blur-md border border-zinc-800 p-4 shadow-2xl space-y-3"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 shrink-0">
          <Cookie className="w-4 h-4" />
        </div>
        <div className="space-y-1 min-w-0">
          <h2 className="text-xs sm:text-sm font-display font-semibold text-white">
            Aviso de Cookies e Privacidade (LGPD)
          </h2>
          <p className="text-[11px] sm:text-xs text-zinc-400 leading-relaxed">
            Usamos armazenamento local essencial para manter seu código, perfil e amigos, e cookie de sessão apenas se você conectar Google ou Discord. Não usamos cookies de anúncios.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
          <button
            type="button"
            onClick={() => onOpenLegal('cookies')}
            className="underline underline-offset-2 hover:text-white transition-colors"
          >
            Política de Cookies
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-white transition-colors"
          >
            <Shield className="w-3 h-3" />
            <span>Privacidade</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="underline underline-offset-2 hover:text-white transition-colors"
          >
            Termos
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onAccept('essential')}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 text-xs font-medium hover:bg-zinc-800 transition-colors"
          >
            Apenas essenciais
          </button>
          <button
            type="button"
            onClick={() => onAccept('all')}
            className="px-3.5 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
          >
            Aceitar todos
          </button>
        </div>
      </div>
    </aside>
  );
}
