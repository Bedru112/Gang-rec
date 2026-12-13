import { useCallback, useEffect, useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Inbox,
  Lightbulb,
  Loader2,
  Reply,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import type {
  AnyAppTheme,
  BugReportItem,
  InboxUpdateItem,
  ReportCategory,
} from '../types/room';
import { OwnerName } from './OwnerName';

export interface FeedbackInboxItem extends BugReportItem {
  isMine?: boolean;
}

interface FeedbackModalProps {
  isOpen: boolean;
  initialTab?: 'submit' | 'inbox';
  authorNick: string;
  authorUserCode: string;
  theme: AnyAppTheme;
  roomId?: string | null;
  isAppOwner: boolean;
  authToken?: string | null;
  clearedAt?: number;
  onClearInbox?: (clearedAt: number) => void;
  onInboxSeen?: (latestAt: number) => void;
  onClose: () => void;
}

export function FeedbackModal({
  isOpen,
  initialTab = 'submit',
  authorNick,
  authorUserCode,
  theme,
  roomId = null,
  isAppOwner,
  authToken = null,
  clearedAt = 0,
  onClearInbox,
  onInboxSeen,
  onClose,
}: FeedbackModalProps) {
  const { language, t } = useI18n();
  const [tab, setTab] = useState<'submit' | 'inbox'>(initialTab);
  const [category, setCategory] = useState<ReportCategory>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const [updates, setUpdates] = useState<InboxUpdateItem[]>([]);
  const [reports, setReports] = useState<FeedbackInboxItem[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [showClearedHistory, setShowClearedHistory] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyPublic, setReplyPublic] = useState(true);
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  const dateLocale =
    language === 'en' ? 'en-US' : language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'pt-BR';

  const loadInbox = useCallback(async () => {
    setLoadingReports(true);
    setInboxError(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const inboxRes = await fetch(
        `/api/reports/inbox?userCode=${encodeURIComponent(authorUserCode || '')}`,
        {
          credentials: 'include',
          headers,
        }
      );
      const inboxData = (await inboxRes.json().catch(() => null)) as {
        updates?: InboxUpdateItem[];
        items?: FeedbackInboxItem[];
        latestActivityAt?: number;
        error?: string;
      } | null;

      if (!inboxRes.ok) {
        setInboxError(inboxData?.error || t('feedback.loadError'));
        return;
      }

      const loadedUpdates = Array.isArray(inboxData?.updates) ? inboxData.updates : [];
      let loadedReports: FeedbackInboxItem[] = Array.isArray(inboxData?.items)
        ? inboxData.items
        : [];
      let latestAt = typeof inboxData?.latestActivityAt === 'number' ? inboxData.latestActivityAt : 0;

      if (isAppOwner) {
        const ownerRes = await fetch('/api/reports', {
          credentials: 'include',
          headers,
        });
        const ownerData = (await ownerRes.json().catch(() => null)) as {
          reports?: BugReportItem[];
        } | null;
        if (ownerRes.ok && Array.isArray(ownerData?.reports)) {
          const cleanCode = (authorUserCode || '').trim().toUpperCase();
          loadedReports = ownerData.reports.map((r) => ({
            ...r,
            isMine: Boolean(cleanCode && r.authorUserCode.toUpperCase() === cleanCode),
          }));
          for (const r of loadedReports) {
            latestAt = Math.max(latestAt, r.createdAt, r.ownerReplyAt ?? 0);
          }
        }
      }

      setUpdates(loadedUpdates);
      setReports(loadedReports);
      if (latestAt > 0) {
        onInboxSeen?.(latestAt);
      }
    } catch {
      setInboxError(t('feedback.loadError'));
    } finally {
      setLoadingReports(false);
    }
  }, [authToken, authorUserCode, isAppOwner, onInboxSeen, t]);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setReplyingId(null);
      setReplyError(null);
      setShowClearedHistory(false);
    }
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (isOpen && tab === 'inbox') {
      void loadInbox();
    }
  }, [isOpen, tab, loadInbox]);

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

  const handleOpenReplyEditor = (item: FeedbackInboxItem) => {
    if (replyingId === item.id) {
      setReplyingId(null);
      setReplyError(null);
      return;
    }
    setReplyingId(item.id);
    setReplyText(item.ownerReply || '');
    setReplyPublic(item.isPublicReply !== false);
    setReplyError(null);
  };

  const handleSendReply = async (reportId: string) => {
    const clean = replyText.trim();
    if (clean.length < 2) {
      setReplyError(t('feedback.replyTooShort'));
      return;
    }
    setSendingReply(true);
    setReplyError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}/reply`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          reply: clean,
          isPublicReply: replyPublic,
          ownerNick: authorNick || 'Dono',
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        report?: BugReportItem;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok || !data.report) {
        setReplyError(data?.error || t('feedback.replyFailed'));
        return;
      }

      setReports((prev) =>
        prev.map((item) =>
          item.id === reportId
            ? {
                ...item,
                ...data.report,
              }
            : item
        )
      );
      setReplyingId(null);
      setReplyText('');
    } catch {
      setReplyError(t('feedback.networkError'));
    } finally {
      setSendingReply(false);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!isAppOwner || deletingId) return;
    setDeletingId(reportId);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers,
      });
      if (res.ok) {
        setReports((prev) => prev.filter((item) => item.id !== reportId));
        if (replyingId === reportId) {
          setReplyingId(null);
        }
      }
    } catch {
      // ignore
    } finally {
      setDeletingId(null);
    }
  };

  const visibleUpdates = showClearedHistory
    ? updates
    : updates.filter((upd) => upd.createdAt > clearedAt);
  const visibleReports = showClearedHistory
    ? reports
    : reports.filter((item) => Math.max(item.ownerReplyAt ?? 0, item.createdAt) > clearedAt);
  const hiddenByClearCount =
    updates.length - visibleUpdates.length + (reports.length - visibleReports.length);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88dvh] rounded-lg bg-[#0D0E13] border border-zinc-800 shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-800/80 bg-[#0A0B0F] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              {tab === 'inbox' ? (
                <Inbox className="w-4 h-4 text-emerald-400" />
              ) : (
                <Bug className="w-4 h-4 text-amber-400" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="text-base font-display font-bold text-white truncate"
              >
                {tab === 'inbox' ? t('feedback.inboxTitle') : t('feedback.title')}
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {tab === 'inbox' ? t('feedback.inboxSubtitle') : t('feedback.subtitle')}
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

        {/* Always-available tabs: Enviar relato & Caixa de entrada */}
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
            <span>{isAppOwner ? t('feedback.tabInboxOwner') : t('feedback.tabInboxPublic')}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'inbox' ? (
            <div className="space-y-5">
              {loadingReports ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('feedback.loading')}</span>
                </div>
              ) : inboxError ? (
                <div className="p-4 rounded-md bg-red-950/30 border border-red-900/50 text-xs text-red-300">
                  {inboxError}
                </div>
              ) : (
                <>
                  {(visibleUpdates.length > 0 || visibleReports.length > 0 || hiddenByClearCount > 0) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-zinc-800/70">
                      <div className="flex items-center gap-2">
                        {hiddenByClearCount > 0 && !showClearedHistory && (
                          <button
                            type="button"
                            onClick={() => setShowClearedHistory(true)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-[11px] font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{t('feedback.showOlder', { count: hiddenByClearCount })}</span>
                          </button>
                        )}
                      </div>
                      {onClearInbox && (visibleUpdates.length > 0 || visibleReports.length > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowClearedHistory(false);
                            onClearInbox(Date.now());
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-[11px] font-medium text-zinc-300 hover:text-red-300 hover:border-red-500/40 transition-colors ml-auto"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{t('feedback.clearInbox')}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Recent Updates */}
                  {visibleUpdates.length > 0 && (
                    <section className="space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{t('feedback.updatesHeading')}</span>
                      </div>
                      <div className="space-y-2">
                        {visibleUpdates.map((upd) => (
                          <div
                            key={upd.id}
                            className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              {upd.tag && (
                                <span className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 text-[10px] font-semibold">
                                  {upd.tag}
                                </span>
                              )}
                              <span className="text-[11px] font-mono text-zinc-500 ml-auto">
                                {new Date(upd.createdAt).toLocaleDateString(dateLocale, {
                                  day: '2-digit',
                                  month: '2-digit',
                                })}
                              </span>
                            </div>
                            <h3 className="text-sm font-semibold text-white">{upd.title}</h3>
                            <p className="text-xs text-zinc-300 leading-relaxed">
                              {upd.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Answered Suggestions & User Reports */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-200">
                        {isAppOwner
                          ? t('feedback.allReportsHeading')
                          : t('feedback.repliesHeading')}
                      </span>
                      <span className="text-[11px] font-mono text-zinc-500">
                        {visibleReports.length}
                      </span>
                    </div>

                    {visibleReports.length === 0 ? (
                      <div className="py-6 text-center rounded-md bg-[#070709] border border-zinc-800/80 text-xs text-zinc-500">
                        {hiddenByClearCount > 0 && visibleUpdates.length === 0
                          ? t('feedback.inboxClearedEmpty')
                          : t('feedback.empty')}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {visibleReports.map((item) => (
                          <div
                            key={item.id}
                            className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[11px] font-semibold ${
                                    item.category === 'bug' ? 'text-red-400' : 'text-emerald-400'
                                  }`}
                                >
                                  {item.category === 'bug'
                                    ? t('feedback.bugBadge')
                                    : t('feedback.improvementBadge')}
                                </span>
                                {item.isMine && (
                                  <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200 text-[10px] font-medium">
                                    {t('feedback.yoursBadge')}
                                  </span>
                                )}
                                {isAppOwner && item.ownerReply && item.isPublicReply === false && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-700/40 text-amber-300 text-[10px] font-medium">
                                    {t('feedback.privateReplyBadge')}
                                  </span>
                                )}
                              </div>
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

                            <div className="text-[11px] text-zinc-500 flex flex-wrap items-center justify-between gap-2">
                              <span>
                                {item.authorNick}
                                {item.authorUserCode ? (
                                  <>
                                    {' '}
                                    · <span className="font-mono">{item.authorUserCode}</span>
                                  </>
                                ) : null}
                                {isAppOwner ? ` · ${t('feedback.themeLabel')} ${item.theme}` : ''}
                                {isAppOwner && item.roomId
                                  ? ` · ${t('feedback.roomLabel')} ${item.roomId}`
                                  : ''}
                              </span>

                              {isAppOwner && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReplyEditor(item)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[11px] font-semibold text-white hover:bg-zinc-800 transition-colors"
                                  >
                                    <Reply className="w-3 h-3" />
                                    <span>
                                      {item.ownerReply
                                        ? t('feedback.editReplyBtn')
                                        : t('feedback.replyBtn')}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingId === item.id}
                                    onClick={() => void handleDeleteReport(item.id)}
                                    title={t('feedback.deleteReport')}
                                    aria-label={t('feedback.deleteReport')}
                                    className="p-1.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-300 hover:border-red-500/40 disabled:opacity-50 transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {item.ownerReply && (
                              <div className="mt-2 p-2.5 rounded-md bg-zinc-900/80 border border-zinc-700/70 space-y-1">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <OwnerName
                                    nick={item.ownerReplyNick || 'Dono'}
                                    isAppOwner={true}
                                    className="text-xs font-semibold"
                                  />
                                  {item.ownerReplyAt && (
                                    <span className="font-mono text-zinc-500">
                                      {new Date(item.ownerReplyAt).toLocaleString(dateLocale, {
                                        day: '2-digit',
                                        month: '2-digit',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                                  {item.ownerReply}
                                </p>
                              </div>
                            )}

                            {isAppOwner && replyingId === item.id && (
                              <div className="mt-2 p-3 rounded-md bg-zinc-950 border border-zinc-700 space-y-2.5">
                                <textarea
                                  value={replyText}
                                  onChange={(e) => {
                                    setReplyError(null);
                                    setReplyText(e.target.value.slice(0, 1000));
                                  }}
                                  rows={3}
                                  maxLength={1000}
                                  placeholder={t('feedback.replyPlaceholder')}
                                  className="w-full px-3 py-2 rounded-md bg-[#0A0B0F] border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 resize-none"
                                />
                                <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={replyPublic}
                                    onChange={(e) => setReplyPublic(e.target.checked)}
                                    className="accent-white rounded"
                                  />
                                  <span>{t('feedback.publicReplyLabel')}</span>
                                </label>
                                {replyError && (
                                  <p className="text-[11px] text-red-400">{replyError}</p>
                                )}
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setReplyingId(null)}
                                    className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white"
                                  >
                                    {t('common.cancel')}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={sendingReply}
                                    onClick={() => void handleSendReply(item.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded bg-white text-black text-[11px] font-semibold hover:bg-zinc-200 disabled:opacity-50"
                                  >
                                    {sendingReply && <Loader2 className="w-3 h-3 animate-spin" />}
                                    <span>{t('feedback.sendReplyBtn')}</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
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
