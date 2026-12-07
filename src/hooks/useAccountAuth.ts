import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuthProvidersAvailability,
  OAuthProvider,
  SavedAccountProfile,
} from '../types/room';

const OAUTH_CHANNEL_NAME = 'gangrec_oauth_channel';

interface LocalSnapshot {
  userCode: string;
  nick: string;
  avatar: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  friendCodes: string[];
}

interface UseAccountAuthOptions {
  localSnapshot: LocalSnapshot;
  onRestoreAccount: (account: SavedAccountProfile) => void;
  onNotice: (message: string) => void;
}

export interface OAuthSetupPrompt {
  provider: OAuthProvider;
  redirectUri: string;
}

interface OAuthPopupMessage {
  type?: string;
  provider?: OAuthProvider;
  token?: string;
  isNewAccount?: boolean;
  message?: string;
}

function buildSnapshotHash(data: {
  nick: string;
  avatar: string | null;
  bio: string | null;
  appearOffline: boolean;
  isAppOwner: boolean;
  friendCodes: string[];
}) {
  return JSON.stringify({
    nick: data.nick.trim() || 'Convidado',
    avatar: data.avatar,
    bio: data.bio ? data.bio.trim() || null : null,
    appearOffline: data.appearOffline,
    isAppOwner: data.isAppOwner,
    friendCodes: data.friendCodes,
  });
}

function isRunningInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function useAccountAuth({
  localSnapshot,
  onRestoreAccount,
  onNotice,
}: UseAccountAuthOptions) {
  const [account, setAccount] = useState<SavedAccountProfile | null>(null);
  const [providers, setProviders] = useState<AuthProvidersAvailability | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [connectingProvider, setConnectingProvider] = useState<OAuthProvider | null>(null);
  const [setupPrompt, setSetupPrompt] = useState<OAuthSetupPrompt | null>(null);

  const authTokenRef = useRef<string | null>(authToken);
  const localSnapshotRef = useRef(localSnapshot);
  const onRestoreRef = useRef(onRestoreAccount);
  const onNoticeRef = useRef(onNotice);
  const lastSyncedHashRef = useRef<string>('');
  const lastHandledTokenRef = useRef<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const activePollIdRef = useRef<string | null>(null);
  const connectingProviderRef = useRef<OAuthProvider | null>(connectingProvider);

  authTokenRef.current = authToken;
  localSnapshotRef.current = localSnapshot;
  onRestoreRef.current = onRestoreAccount;
  onNoticeRef.current = onNotice;
  connectingProviderRef.current = connectingProvider;

  const buildHeaders = useCallback((tokenOverride?: string | null): HeadersInit => {
    const token = tokenOverride ?? authTokenRef.current;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, []);

  const syncAccountNow = useCallback(
    async (tokenOverride?: string | null, silent = true, nickFallback?: string) => {
      const snap = localSnapshotRef.current;
      const resolvedNick = snap.nick.trim() || nickFallback?.trim() || 'Convidado';
      try {
        setSyncing(true);
        const res = await fetch('/api/account/sync', {
          method: 'PUT',
          credentials: 'include',
          headers: buildHeaders(tokenOverride),
          body: JSON.stringify({
            nick: resolvedNick,
            avatar: snap.avatar,
            bio: snap.bio ? snap.bio.trim() || null : null,
            appearOffline: snap.appearOffline,
            isAppOwner: snap.isAppOwner,
            friendCodes: snap.friendCodes,
          }),
        });
        if (!res.ok) {
          if (res.status === 409 && !silent) {
            const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
            onNoticeRef.current(
              errJson?.error || 'Esse nome de usuário já está em uso. Escolha outro.'
            );
          }
          return null;
        }
        const data = (await res.json()) as { account?: SavedAccountProfile | null };
        if (data.account) {
          lastSyncedHashRef.current = buildSnapshotHash(data.account);
          setAccount(data.account);
          if (!silent) {
            onNoticeRef.current('Conta sincronizada na nuvem com sucesso.');
          }
          return data.account;
        }
      } catch {
        // Ignore network errors during background sync
      } finally {
        setSyncing(false);
      }
      return null;
    },
    [buildHeaders]
  );

  const finalizeAuthenticatedAccount = useCallback(
    async (
      loadedAccount: SavedAccountProfile,
      options: {
        tokenOverride?: string | null;
        isNewAccount?: boolean;
        restoreOnLoad?: boolean;
        showNotice?: boolean;
      }
    ) => {
      if (options.isNewAccount) {
        const snap = localSnapshotRef.current;
        const serverNick = loadedAccount.nick?.trim() || '';
        const shouldAdoptDiscordNick =
          !snap.nick.trim() && Boolean(serverNick) && serverNick !== 'Convidado';
        const synced = await syncAccountNow(
          options.tokenOverride,
          true,
          shouldAdoptDiscordNick ? serverNick : undefined
        );
        const finalAccount = synced ?? loadedAccount;
        lastSyncedHashRef.current = buildSnapshotHash(finalAccount);
        setAccount(finalAccount);
        if (shouldAdoptDiscordNick || !synced) {
          onRestoreRef.current({
            ...finalAccount,
            friendCodes: snap.friendCodes,
            avatar: snap.avatar ?? finalAccount.avatar,
            bio: snap.bio ?? finalAccount.bio,
            appearOffline: snap.appearOffline,
            isAppOwner: snap.isAppOwner,
          });
        }
        if (options.showNotice) {
          onNoticeRef.current('Conta criada e salva no seu Discord!');
        }
        return finalAccount;
      }

      lastSyncedHashRef.current = buildSnapshotHash(loadedAccount);
      setAccount(loadedAccount);
      if (options.restoreOnLoad) {
        onRestoreRef.current(loadedAccount);
        if (options.showNotice) {
          onNoticeRef.current(`Conta ${loadedAccount.userCode} restaurada via Discord!`);
        }
      }
      return loadedAccount;
    },
    [syncAccountNow]
  );

  const fetchCurrentAccount = useCallback(
    async (options?: {
      tokenOverride?: string | null;
      restoreOnLoad?: boolean;
      isNewAccount?: boolean;
      provider?: OAuthProvider;
    }) => {
      try {
        const res = await fetch('/api/account/me', {
          credentials: 'include',
          cache: 'no-store',
          headers: buildHeaders(options?.tokenOverride),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { account?: SavedAccountProfile | null };
        if (!data.account) {
          setAccount(null);
          return null;
        }
        return await finalizeAuthenticatedAccount(data.account, {
          tokenOverride: options?.tokenOverride,
          isNewAccount: options?.isNewAccount,
          restoreOnLoad: options?.restoreOnLoad,
          showNotice: Boolean(options?.provider),
        });
      } catch {
        return null;
      }
    },
    [buildHeaders, finalizeAuthenticatedAccount]
  );

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const url = new URL(window.location.href);
        const normalizedPath = url.pathname.replace(/\/+$/, '');
        const isDiscordCallbackPath = normalizedPath === '/auth/discord/callback';
        const oauthCode = isDiscordCallbackPath ? url.searchParams.get('code') : null;
        const oauthState = isDiscordCallbackPath ? url.searchParams.get('state') : null;
        const oauthError = isDiscordCallbackPath ? url.searchParams.get('error') : null;

        const authError = url.searchParams.get('auth_error');
        const authCode = url.searchParams.get('auth_code');
        if (authError || authCode || isDiscordCallbackPath) {
          if (isDiscordCallbackPath) {
            window.history.replaceState({}, '', `${url.origin}/`);
          } else {
            url.searchParams.delete('auth_error');
            url.searchParams.delete('auth_code');
            window.history.replaceState({}, '', url.toString());
          }
        }

        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          navigator.serviceWorker
            .getRegistrations()
            .then((regs) => {
              regs.forEach((reg) => {
                void reg.update().catch(() => {});
              });
            })
            .catch(() => {});
        }

        if (oauthError && !cancelled) {
          onNoticeRef.current('A autorização no Discord foi cancelada.');
        } else if (authError && !cancelled) {
          onNoticeRef.current(authError);
        }

        const originParam = encodeURIComponent(window.location.origin);
        const provPromise = fetch(`/api/auth/providers?origin=${originParam}`);

        if (oauthCode && oauthState) {
          const completeRes = await fetch('/api/auth/complete', {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ code: oauthCode, state: oauthState }),
          });
          if (!cancelled && completeRes.ok) {
            const completeData = (await completeRes.json()) as {
              account?: SavedAccountProfile;
              token?: string;
              isNewAccount?: boolean;
            };
            if (completeData.token) {
              lastHandledTokenRef.current = completeData.token;
              setAuthToken(completeData.token);
            }
            if (completeData.account) {
              await finalizeAuthenticatedAccount(completeData.account, {
                tokenOverride: completeData.token || null,
                isNewAccount: Boolean(completeData.isNewAccount),
                restoreOnLoad: !completeData.isNewAccount,
                showNotice: true,
              });
            }
          } else if (!cancelled) {
            const errJson = (await completeRes.json().catch(() => null)) as { error?: string } | null;
            onNoticeRef.current(errJson?.error || 'Não foi possível finalizar o login com Discord.');
          }
          const provRes = await provPromise;
          if (!cancelled && provRes.ok) {
            setProviders((await provRes.json()) as AuthProvidersAvailability);
          }
          return;
        }

        if (authCode) {
          const exchangeRes = await fetch('/api/auth/exchange', {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({ code: authCode }),
          });
          if (!cancelled && exchangeRes.ok) {
            const exData = (await exchangeRes.json()) as {
              account?: SavedAccountProfile;
              token?: string;
              isNewAccount?: boolean;
            };
            if (exData.token) {
              lastHandledTokenRef.current = exData.token;
              setAuthToken(exData.token);
            }
            if (exData.account) {
              await finalizeAuthenticatedAccount(exData.account, {
                tokenOverride: exData.token || null,
                isNewAccount: Boolean(exData.isNewAccount),
                restoreOnLoad: !exData.isNewAccount,
                showNotice: true,
              });
            }
          } else if (!cancelled) {
            const errJson = (await exchangeRes.json().catch(() => null)) as { error?: string } | null;
            onNoticeRef.current(errJson?.error || 'Não foi possível finalizar o login com Discord.');
          }
          const provRes = await provPromise;
          if (!cancelled && provRes.ok) {
            setProviders((await provRes.json()) as AuthProvidersAvailability);
          }
          return;
        }

        const [provRes, meRes] = await Promise.all([
          provPromise,
          fetch('/api/account/me', {
            credentials: 'include',
            cache: 'no-store',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          }),
        ]);
        if (!cancelled && provRes.ok) {
          setProviders((await provRes.json()) as AuthProvidersAvailability);
        }
        if (!cancelled && meRes.ok) {
          const meData = (await meRes.json()) as { account?: SavedAccountProfile | null };
          if (meData.account) {
            lastSyncedHashRef.current = buildSnapshotHash(meData.account);
            setAccount(meData.account);
            onRestoreRef.current(meData.account);
          }
        }
      } catch {
        // Ignore initialization errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [finalizeAuthenticatedAccount]);

  const handleOAuthPayload = useCallback(
    (data: OAuthPopupMessage | null) => {
      if (!data || typeof data !== 'object') return;

      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        const incomingToken = typeof data.token === 'string' && data.token ? data.token : null;
        if (incomingToken && lastHandledTokenRef.current === incomingToken) {
          return;
        }
        if (incomingToken) {
          lastHandledTokenRef.current = incomingToken;
          setAuthToken(incomingToken);
        }
        activePollIdRef.current = null;
        popupRef.current = null;
        setConnectingProvider(null);
        void fetchCurrentAccount({
          tokenOverride: incomingToken,
          restoreOnLoad: !data.isNewAccount,
          isNewAccount: Boolean(data.isNewAccount),
          provider: data.provider || 'discord',
        });
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        activePollIdRef.current = null;
        popupRef.current = null;
        setConnectingProvider(null);
        onNoticeRef.current(data.message || 'Não foi possível concluir o login.');
      }
    },
    [fetchCurrentAccount]
  );

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      handleOAuthPayload(event.data as OAuthPopupMessage | null);
    };

    window.addEventListener('message', handleMessage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(OAUTH_CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent) => {
          handleOAuthPayload(event.data as OAuthPopupMessage | null);
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('message', handleMessage);
      channel?.close();
    };
  }, [handleOAuthPayload]);

  // Popup polling fallback when running embedded inside iframe
  useEffect(() => {
    if (!connectingProvider) return;

    let cancelled = false;
    let closedTicks = 0;

    const pollOnce = async () => {
      const pollId = activePollIdRef.current;
      if (pollId) {
        try {
          const res = await fetch(`/api/auth/poll/${encodeURIComponent(pollId)}`, {
            credentials: 'include',
            cache: 'no-store',
          });
          if (!cancelled && res.ok) {
            const data = (await res.json()) as {
              completed?: boolean;
              provider?: OAuthProvider;
              token?: string;
              isNewAccount?: boolean;
            };
            if (data.completed && data.token) {
              handleOAuthPayload({
                type: 'OAUTH_AUTH_SUCCESS',
                provider: data.provider || 'discord',
                token: data.token,
                isNewAccount: Boolean(data.isNewAccount),
              });
              return;
            }
          }
        } catch {
          // ignore transient poll errors
        }
      }

      const popup = popupRef.current;
      if (popup && popup.closed) {
        closedTicks += 1;
        if (closedTicks >= 3 && !cancelled) {
          const activeProvider = connectingProviderRef.current;
          activePollIdRef.current = null;
          popupRef.current = null;
          setConnectingProvider(null);
          if (activeProvider) {
            await fetchCurrentAccount({
              restoreOnLoad: true,
              provider: activeProvider,
            });
          }
        }
      }
    };

    const timer = window.setInterval(() => {
      void pollOnce();
    }, 900);

    const onWindowFocus = () => {
      void pollOnce();
    };

    window.addEventListener('focus', onWindowFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [connectingProvider, fetchCurrentAccount, handleOAuthPayload]);

  // Debounced auto-sync whenever profile or friends change while logged in
  useEffect(() => {
    if (!account) return;
    const payloadHash = buildSnapshotHash(localSnapshot);
    if (payloadHash === lastSyncedHashRef.current) return;

    const timer = window.setTimeout(() => {
      lastSyncedHashRef.current = payloadHash;
      void syncAccountNow(undefined, true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [account, localSnapshot, syncAccountNow]);

  const connectWithProvider = useCallback(
    async (provider: OAuthProvider) => {
      try {
        setConnectingProvider(provider);
        setSetupPrompt(null);
        const inIframe = isRunningInIframe();
        const originParam = encodeURIComponent(window.location.origin);
        const codeParam = encodeURIComponent(localSnapshotRef.current.userCode);
        const modeParam = inIframe ? 'popup' : 'redirect';
        const res = await fetch(
          `/api/auth/${provider}/url?origin=${originParam}&userCode=${codeParam}&mode=${modeParam}`,
          {
            credentials: 'include',
            cache: 'no-store',
            headers: buildHeaders(),
          }
        );
        const data = (await res.json()) as {
          url?: string;
          configured?: boolean;
          redirectUri?: string;
          pollId?: string;
          flowMode?: 'redirect' | 'popup';
          error?: string;
        };

        if (!res.ok || !data.url) {
          setConnectingProvider(null);
          if (data.configured === false && data.redirectUri) {
            setSetupPrompt({ provider, redirectUri: data.redirectUri });
          } else {
            onNoticeRef.current(data.error || 'Login indisponível no momento.');
          }
          return;
        }

        if (!inIframe) {
          window.location.assign(data.url);
          return;
        }

        activePollIdRef.current = data.pollId || null;
        const popup = window.open(
          data.url,
          'gangrec_oauth_popup',
          'width=520,height=680,menubar=no,toolbar=no,status=no'
        );
        if (!popup) {
          activePollIdRef.current = null;
          setConnectingProvider(null);
          onNoticeRef.current(
            'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente de novo.'
          );
          return;
        }
        popupRef.current = popup;
      } catch {
        activePollIdRef.current = null;
        setConnectingProvider(null);
        onNoticeRef.current('Erro ao iniciar login. Tente novamente.');
      }
    },
    [buildHeaders]
  );

  const logoutAccount = useCallback(async () => {
    try {
      await fetch('/api/account/logout', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(),
      });
    } catch {
      // ignore
    }
    activePollIdRef.current = null;
    lastHandledTokenRef.current = null;
    setAuthToken(null);
    setAccount(null);
    onNoticeRef.current('Você saiu da conta salva.');
  }, [buildHeaders]);

  const deleteSavedAccount = useCallback(async () => {
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        credentials: 'include',
        headers: buildHeaders(),
      });
      if (!res.ok) {
        onNoticeRef.current('Não foi possível excluir a conta salva no servidor.');
        return false;
      }
      activePollIdRef.current = null;
      lastHandledTokenRef.current = null;
      setAuthToken(null);
      setAccount(null);
      onNoticeRef.current('Conta salva removida do servidor conforme a LGPD.');
      return true;
    } catch {
      onNoticeRef.current('Erro de conexão ao excluir conta salva.');
      return false;
    }
  }, [buildHeaders]);

  return {
    account,
    providers,
    loading,
    syncing,
    connectingProvider,
    setupPrompt,
    dismissSetupPrompt: () => setSetupPrompt(null),
    connectWithProvider,
    syncAccountNow: () => syncAccountNow(undefined, false),
    logoutAccount,
    deleteSavedAccount,
  };
}
