import { useCallback, useEffect, useState } from 'react';
import { Bug, CheckCircle2, Inbox, Lightbulb, Loader2, Send, X } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import type { AppTheme, BugReportItem, ReportCategory } from '../types/room';

interface FeedbackModalProps {
  isOpen: boolean;
  authorNick: string;
  authorUserCode: string;
  theme: AppTheme;
  roomId?: string | null;
  isAppOwner: boolean;
  authToken?: string | null;
  onClose: () => void;
}

export function FeedbackModal({
  isOpen,
  authorNick,
  authorUserCode,
  theme,
  roomId = null,
  isAppOwner,
  authToken = null,
  onClose,
}: FeedbackModalProps) {
  const { language, t } = useI18n();
  const [tab, setTab] = useState<'submit' | 'inbox'>('submit');
  const [category, setCategory] = useState<ReportCategory>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const [reports, setReports] = useState<BugReportItem[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  const dateLocale =
    language === 'en' ? 'en-US' : language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'pt-BR';

  const loadReports = useCallback(async () => {
    if (!isAppOwner) return;
    setLoadingReports(true);
    setInboxError(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/reports', {
        credentials: 'include',
        headers,
      });
      const data = (await res.json().catch(() => null)) as {
        reports?: BugReportItem[];
        error?: string;
      } | null;
      if (!res.ok) {
        setInboxError(data?.error || t('feedback.ownerRequired'));
        return;
      }
      setReports(Array.isArray(data?.reports) ? data.reports : []);
    } catch {
      setInboxError(t('feedback.loadError'));
    } finally {
      setLoadingReports(false);
    }
  }, [authToken, isAppOwner, t]);

  useEffect(() => {
    if (isOpen && tab === 'inbox' && isAppOwner) {
      void loadReports();
    }
  }, [isOpen, tab, isAppOwner, loadReports]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (cleanTitle.length < 3) {
      setSubmitError(t('feedback.titleTooShort'));
      return;
    }
    if (cleanDesc.length < 5) {
      setSubmitError(t('feedback.descTooShort'));
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/reports', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          category,
          title: cleanTitle,
          description: cleanDesc,
          authorNick: authorNick || t('common.guest'),
          authorUserCode: authorUserCode || 'GR-0000',
          theme,
          roomId,
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setSubmitError(data?.error || t('feedback.submitFailed'));
        return;
      }
      setSubmittedOk(true);
      setTitle('');
      setDescription('');
    } catch {
      setSubmitError(t('feedback.networkError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88dvh] rounded-lg bg-[#0D0E13] border border-zinc-800 shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-800/80 bg-[#0A0B0F] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              <Bug className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="text-base font-display font-bold text-white truncate"
              >
                {t('feedback.title')}
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {t('feedback.subtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
            aria-label={t('feedback.closeAria')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isAppOwner && (
          <div className="px-5 pt-2.5 border-b border-zinc-800/80 bg-[#070709] flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('submit')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                tab === 'submit'
                  ? 'border-white text-white'
                  : 'border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t('feedback.tabSubmit')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('inbox')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                tab === 'inbox'
                  ? 'border-white text-white'
                  : 'border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>{t('feedback.tabInbox')}</span>
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'inbox' && isAppOwner ? (
            <div className="space-y-3">
              {loadingReports ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('feedback.loading')}</span>
                </div>
              ) : inboxError ? (
                <div className="p-4 rounded-md bg-red-950/30 border border-red-900/50 text-xs text-red-300">
                  {inboxError}
                </div>
              ) : reports.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
                  {t('feedback.empty')}
                </div>
              ) : (
                reports.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-semibold ${
                          item.category === 'bug' ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {item.category === 'bug' ? t('feedback.bugBadge') : t('feedback.improvementBadge')}
                      </span>
                      <span className="text-[11px] font-mono text-zinc-500">
                        {new Date(item.createdAt).toLocaleString(dateLocale, {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                    <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                      {item.description}
                    </p>
                    <div className="text-[11px] text-zinc-500 pt-1">
                      {item.authorNick} · <span className="font-mono">{item.authorUserCode}</span> · {t('feedback.themeLabel')} {item.theme}
                      {item.roomId ? ` · ${t('feedback.roomLabel')} ${item.roomId}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : submittedOk ? (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-lg bg-emerald-950/60 border border-emerald-700/50 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-display font-bold text-white">
                  {t('feedback.successTitle')}
                </h3>
                <p className="text-xs text-zinc-400">
                  {t('feedback.successDesc')}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittedOk(false)}
                  className="px-4 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
                >
                  {t('feedback.sendAnother')}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
                >
                  {t('common.close')}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#070709] border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setCategory('bug')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-[5px] text-xs font-semibold transition-colors ${
                    category === 'bug'
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Bug className="w-3.5 h-3.5" />
                  <span>{t('feedback.reportBugBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCategory('melhoria')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-[5px] text-xs font-semibold transition-colors ${
                    category === 'melhoria'
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>{t('feedback.suggestImprovementBtn')}</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="feedback-title"
                  className="block text-xs font-medium text-zinc-400 mb-1.5"
                >
                  {t('feedback.shortSummaryLabel')}
                </label>
                <input
                  id="feedback-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setSubmitError(null);
                    setTitle(e.target.value.slice(0, 80));
                  }}
                  maxLength={80}
                  placeholder={
                    category === 'bug'
                      ? t('feedback.bugPlaceholder')
                      : t('feedback.improvementPlaceholder')
                  }
                  className="w-full px-3.5 py-2.5 rounded-md bg-[#070709] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="feedback-desc"
                    className="block text-xs font-medium text-zinc-400"
                  >
                    {t('feedback.detailsLabel')}
                  </label>
                  <span className="text-[11px] font-mono text-zinc-600">
                    {description.length}/1000
                  </span>
                </div>
                <textarea
                  id="feedback-desc"
                  value={description}
                  onChange={(e) => {
                    setSubmitError(null);
                    setDescription(e.target.value.slice(0, 1000));
                  }}
                  maxLength={1000}
                  rows={4}
                  placeholder={t('feedback.detailsPlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-md bg-[#070709] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 resize-none"
                />
              </div>

              {submitError && <p className="text-xs text-red-400">{submitError}</p>}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{submitting ? t('feedback.sending') : t('feedback.send')}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
