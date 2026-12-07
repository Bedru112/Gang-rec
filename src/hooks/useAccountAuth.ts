import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuthProvidersAvailability,
  OAuthProvider,
  SavedAccountProfile,
} from '../types/room';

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

  authTokenRef.current = authToken;
  localSnapshotRef.current = localSnapshot;
  onRestoreRef.current = onRestoreAccount;
  onNoticeRef.current = onNotice;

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
    async (tokenOverride?: string | null, silent = true) => {
      const snap = localSnapshotRef.current;
      try {
        setSyncing(true);
        const res = await fetch('/api/account/sync', {
          method: 'PUT',
          credentials: 'include',
          headers: buildHeaders(tokenOverride),
          body: JSON.stringify({
            nick: snap.nick.trim() || 'Convidado',
            avatar: snap.avatar,
            bio: snap.bio ? snap.bio.trim() || null : null,
            appearOffline: snap.appearOffline,
            isAppOwner: snap.isAppOwner,
            friendCodes: snap.friendCodes,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { account?: SavedAccountProfile | null };
        if (data.account) {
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
          headers: buildHeaders(options?.tokenOverride),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { account?: SavedAccountProfile | null };
        if (!data.account) {
          setAccount(null);
          return;
        }

        if (options?.isNewAccount) {
          const synced = await syncAccountNow(options.tokenOverride, true);
          if (synced) {
            setAccount(synced);
          } else {
            setAccount(data.account);
          }
          if (options.provider) {
            onNoticeRef.current(
              `Conta conectada e salva com ${options.provider === 'google' ? 'Google' : 'Discord'}!`
            );
          }
          return;
        }

        setAccount(data.account);
        if (options?.restoreOnLoad) {
          onRestoreRef.current(data.account);
          if (options.provider) {
            onNoticeRef.current(
              `Conta ${data.account.userCode} carregada via ${options.provider === 'google' ? 'Google' : 'Discord'}!`
            );
          }
        }
      } catch {
        // Ignore fetch errors
      }
    },
    [buildHeaders, syncAccountNow]
  );

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const originParam = encodeURIComponent(window.location.origin);
        const [provRes, meRes] = await Promise.all([
          fetch(`/api/auth/providers?origin=${originParam}`),
          fetch('/api/account/me', {
            credentials: 'include',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          }),
        ]);
        if (!cancelled && provRes.ok) {
          const provData = (await provRes.json()) as AuthProvidersAvailability;
          setProviders(provData);
        }
        if (!cancelled && meRes.ok) {
          const meData = (await meRes.json()) as { account?: SavedAccountProfile | null };
          if (meData.account) {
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
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      const data = event.data as {
        type?: string;
        provider?: OAuthProvider;
        token?: string;
        isNewAccount?: boolean;
        message?: string;
      } | null;

      if (!data || typeof data !== 'object') return;

      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        setConnectingProvider(null);
        if (typeof data.token === 'string' && data.token) {
          setAuthToken(data.token);
        }
        void fetchCurrentAccount({
          tokenOverride: typeof data.token === 'string' ? data.token : null,
          restoreOnLoad: !data.isNewAccount,
          isNewAccount: Boolean(data.isNewAccount),
          provider: data.provider,
        });
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        setConnectingProvider(null);
        onNoticeRef.current(data.message || 'Não foi possível concluir o login.');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [fetchCurrentAccount]);

  // Debounced auto-sync whenever profile or friends change while logged in
  useEffect(() => {
    if (!account) return;
    const payloadHash = JSON.stringify({
      nick: localSnapshot.nick.trim() || 'Convidado',
      avatar: localSnapshot.avatar,
      bio: localSnapshot.bio ? localSnapshot.bio.trim() || null : null,
      appearOffline: localSnapshot.appearOffline,
      isAppOwner: localSnapshot.isAppOwner,
      friendCodes: localSnapshot.friendCodes,
    });
    if (payloadHash === lastSyncedHashRef.current) return;

    const timer = window.setTimeout(() => {
      lastSyncedHashRef.current = payloadHash;
      void syncAccountNow(undefined, true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [account, localSnapshot, syncAccountNow]);

  const connectWithProvider = useCallback(async (provider: OAuthProvider) => {
    try {
      setConnectingProvider(provider);
      setSetupPrompt(null);
      const originParam = encodeURIComponent(window.location.origin);
      const codeParam = encodeURIComponent(localSnapshotRef.current.userCode);
      const res = await fetch(
        `/api/auth/${provider}/url?origin=${originParam}&userCode=${codeParam}`,
        {
          credentials: 'include',
          headers: buildHeaders(),
        }
      );
      const data = (await res.json()) as {
        url?: string;
        configured?: boolean;
        redirectUri?: string;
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

      const popup = window.open(
        data.url,
        'gangrec_oauth_popup',
        'width=520,height=680,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        setConnectingProvider(null);
        onNoticeRef.current(
          'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente de novo.'
        );
      }
    } catch {
      setConnectingProvider(null);
      onNoticeRef.current('Erro ao iniciar login. Tente novamente.');
    }
  }, [buildHeaders]);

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
    setAuthToken(null);
    setAccount(null);
    onNoticeRef.current('Você desconectou a conta salva. Seus dados locais continuam intactos.');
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
