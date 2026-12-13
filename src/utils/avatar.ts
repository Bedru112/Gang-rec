const PERMANENT_CODE_STORAGE_KEY = 'gangrec_permanent_code_v1';

export function setPermanentUserCode(code: string): string {
  const normalized = normalizeUserCode(code);
  if (normalized.length >= 4) {
    try {
      localStorage.setItem(PERMANENT_CODE_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage error
    }
    return normalized;
  }
  return getOrCreatePermanentUserCode();
}

export function generateFreshUserCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `GR-${suffix}`;
}

export function getOrCreatePermanentUserCode(): string {
  try {
    const existing = localStorage.getItem(PERMANENT_CODE_STORAGE_KEY);
    if (existing && /^GR-[A-Z0-9]{6}$/.test(existing)) {
      return existing;
    }
  } catch {
    // Ignore storage error
  }

  const code = generateFreshUserCode();

  try {
    localStorage.setItem(PERMANENT_CODE_STORAGE_KEY, code);
  } catch {
    // Ignore storage error
  }
  return code;
}

export function normalizeUserCode(raw: string): string {
  const alnum = raw
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 14);
  if (/^(GR|GH|HE)[A-Z0-9]+$/.test(alnum) && alnum.length > 2) {
    return `${alnum.slice(0, 2)}-${alnum.slice(2)}`;
  }
  return alnum;
}

export function resizeImageToDataUrl(file: File, maxSize = 112): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erro ao processar imagem.'));
          return;
        }

        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;

        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, maxSize, maxSize);
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, maxSize, maxSize);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.76);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export interface BannerPresetOption {
  id: string;
  label: string;
  gradient: string;
}

export const BANNER_PRESETS: BannerPresetOption[] = [
  {
    id: 'preset:midnight',
    label: 'Obsidian',
    gradient: 'linear-gradient(135deg, #090d16 0%, #172554 55%, #0f172a 100%)',
  },
  {
    id: 'preset:vice',
    label: 'Vice Sunset',
    gradient: 'linear-gradient(135deg, #2e1065 0%, #be185d 52%, #fb7185 100%)',
  },
  {
    id: 'preset:crimson',
    label: 'Carmesim',
    gradient: 'linear-gradient(135deg, #1b0509 0%, #7f1d1d 55%, #dc2626 100%)',
  },
  {
    id: 'preset:cyber',
    label: 'Cyber Neon',
    gradient: 'linear-gradient(135deg, #040814 0%, #0e7490 52%, #00f0ff 100%)',
  },
  {
    id: 'preset:emerald',
    label: 'Esmeralda',
    gradient: 'linear-gradient(135deg, #051610 0%, #065f46 55%, #10b981 100%)',
  },
  {
    id: 'preset:gold',
    label: 'Tactical Ops',
    gradient: 'linear-gradient(135deg, #0a162b 0%, #1d4ed8 55%, #facc15 100%)',
  },
  {
    id: 'preset:sunset',
    label: 'Fogo Laranja',
    gradient: 'linear-gradient(135deg, #1a0b04 0%, #9a3412 52%, #f97316 100%)',
  },
  {
    id: 'preset:ocean',
    label: 'Azul Profundo',
    gradient: 'linear-gradient(135deg, #050c1a 0%, #1e40af 55%, #38bdf8 100%)',
  },
];

export function sanitizeHexColor(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

export const NAME_COLOR_SWATCHES = [
  '#f87171', // vermelho
  '#fb923c', // laranja
  '#facc15', // amarelo
  '#4ade80', // verde
  '#22d3ee', // ciano
  '#60a5fa', // azul
  '#c084fc', // roxo
  '#f472b6', // rosa
  '#ffffff', // branco
  '#fbbf24', // dourado
];

const PUBLIC_NAME_COLOR_SET = new Set(NAME_COLOR_SWATCHES);

export function sanitizePublicNameColor(value: string | null | undefined): string | null {
  const hex = sanitizeHexColor(value);
  if (!hex) return null;
  return PUBLIC_NAME_COLOR_SET.has(hex) ? hex : null;
}

export function getBannerStyle(banner: string | null | undefined): {
  background?: string;
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
} {
  if (!banner || typeof banner !== 'string') {
    return {
      background: 'linear-gradient(135deg, #11131b 0%, #1e1b38 55%, #0f172a 100%)',
    };
  }
  const trimmed = banner.trim();
  const preset = BANNER_PRESETS.find((p) => p.id === trimmed);
  if (preset) {
    return { background: preset.gradient };
  }
  const hex = sanitizeHexColor(trimmed);
  if (hex) {
    return { background: hex };
  }
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return {
      backgroundImage: `url("${trimmed}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  return {
    background: 'linear-gradient(135deg, #11131b 0%, #1e1b38 55%, #0f172a 100%)',
  };
}

export function resizeBannerToDataUrl(
  file: File,
  targetWidth = 720,
  targetHeight = 220
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o banner.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido para o banner.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erro ao processar banner.'));
          return;
        }

        const targetRatio = targetWidth / targetHeight;
        const imgRatio = img.width / img.height;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (imgRatio > targetRatio) {
          sw = img.height * targetRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / targetRatio;
          sy = (img.height - sh) / 2;
        }

        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `GANG-${suffix}`;
}

export function extractRoomCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  try {
    const maybeUrl = trimmed.startsWith('http')
      ? new URL(trimmed)
      : trimmed.includes('?sala=') || trimmed.includes('/sala/')
        ? new URL(trimmed, window.location.origin)
        : null;

    if (maybeUrl) {
      const param = maybeUrl.searchParams.get('sala') || maybeUrl.searchParams.get('room');
      if (param) {
        return param.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
      }
      const pathMatch = maybeUrl.pathname.match(/\/(?:sala|room)\/([A-Za-z0-9_-]+)/i);
      if (pathMatch?.[1]) {
        return pathMatch[1].trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
      }
    }
  } catch {
    // Fallback to raw code parsing
  }

  return trimmed.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
}

const CUSTOM_INVITE_BASE_STORAGE_KEY = 'gangrec_custom_invite_base_v1';

export function normalizeInviteBaseUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath === '/' ? '' : cleanPath}`;
  } catch {
    return null;
  }
}

export function getCustomInviteBaseUrl(): string {
  try {
    const raw = localStorage.getItem(CUSTOM_INVITE_BASE_STORAGE_KEY);
    if (!raw) return '';
    return normalizeInviteBaseUrl(raw) ?? '';
  } catch {
    return '';
  }
}

export function setCustomInviteBaseUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(CUSTOM_INVITE_BASE_STORAGE_KEY);
    } catch {
      // ignore
    }
    return '';
  }
  const normalized = normalizeInviteBaseUrl(trimmed);
  if (!normalized) {
    throw new Error('Link inválido. Use algo como https://seusite.com');
  }
  try {
    localStorage.setItem(CUSTOM_INVITE_BASE_STORAGE_KEY, normalized);
  } catch {
    // ignore
  }
  return normalized;
}

export function getPublicAppBaseUrl(
  serverAppUrl?: string,
  customBaseUrl?: string
): string {
  const custom =
    customBaseUrl !== undefined
      ? normalizeInviteBaseUrl(customBaseUrl)
      : normalizeInviteBaseUrl(getCustomInviteBaseUrl());
  if (custom) {
    return custom;
  }

  const origin = window.location.origin;
  if (
    serverAppUrl &&
    serverAppUrl.startsWith('http') &&
    !serverAppUrl.includes('aistudio.google.com')
  ) {
    const normalizedServer = serverAppUrl.replace('://ais-dev-', '://ais-pre-').replace(/\/+$/, '');
    if (origin.includes('ais-dev-') || origin.includes('aistudio.google.com')) {
      return normalizedServer;
    }
    return normalizedServer;
  }

  if (origin.includes('://ais-dev-')) {
    return origin.replace('://ais-dev-', '://ais-pre-');
  }

  return origin;
}

export function buildInviteUrl(
  roomId: string,
  serverAppUrl?: string,
  customBaseUrl?: string
): string {
  const base = getPublicAppBaseUrl(serverAppUrl, customBaseUrl);
  const url = new URL(base);
  if (url.pathname === '/' || !url.pathname) {
    url.pathname = '/';
  }
  url.search = '';
  url.searchParams.set('sala', roomId);
  return url.toString();
}

export function buildCurrentOriginRoomUrl(roomId: string): string {
  const url = new URL(window.location.origin);
  url.pathname = '/';
  url.search = '';
  url.searchParams.set('sala', roomId);
  return url.toString();
}

export function getInitials(nick: string): string {
  const parts = nick.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export async function checkNickAvailability(
  nick: string,
  userCode: string,
  isQuickAccount = false
): Promise<{ available: boolean; error?: string }> {
  const trimmed = nick.trim();
  if (!trimmed) {
    return { available: false, error: 'Digite seu nick antes de continuar.' };
  }
  if (trimmed.toLowerCase() === 'convidado') {
    return { available: true };
  }
  if (trimmed.toLowerCase() === 'gang ghost') {
    return isQuickAccount
      ? { available: true }
      : { available: false, error: 'O nome "gang ghost" é exclusivo da conta rápida.' };
  }
  try {
    const params = new URLSearchParams({
      nick: trimmed,
      userCode,
    });
    const res = await fetch(`/api/profile/check-nick?${params.toString()}`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return { available: true };
    const data = (await res.json()) as { available?: boolean; error?: string };
    return {
      available: data.available !== false,
      error: data.error,
    };
  } catch {
    return { available: true };
  }
}
