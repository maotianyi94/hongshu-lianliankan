/**
 * 公网版 API 客户端：自动管理浏览器持久化玩家身份凭证（支持 ?as= 多标签页独立测试）
 */
const TOKEN_STORAGE_KEY = 'hongshu_llk_player_token';
const NICKNAME_STORAGE_KEY = 'hongshu_llk_player_nickname';

function randomToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return (
    'tk_' +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function getPlayerToken(): string {
  const params = new URLSearchParams(window.location.search);
  const asSlot = params.get('as');
  if (asSlot) {
    const cleanSlot = asSlot.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || '1';
    return `slot_token_${cleanSlot}`;
  }

  let token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token || token.length < 8) {
    token = randomToken();
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
  return token;
}

export function getSavedNickname(): string {
  const params = new URLSearchParams(window.location.search);
  const asSlot = params.get('as');
  if (asSlot) {
    return sessionStorage.getItem(`${NICKNAME_STORAGE_KEY}_${asSlot}`) || '';
  }
  return localStorage.getItem(NICKNAME_STORAGE_KEY) || '';
}

export function saveNicknameLocally(nickname: string) {
  const clean = nickname.trim().slice(0, 18);
  const params = new URLSearchParams(window.location.search);
  const asSlot = params.get('as');
  if (asSlot) {
    sessionStorage.setItem(`${NICKNAME_STORAGE_KEY}_${asSlot}`, clean);
  } else {
    localStorage.setItem(NICKNAME_STORAGE_KEY, clean);
  }
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Player-Token': getPlayerToken(),
  };
  const savedName = getSavedNickname();
  if (savedName) {
    headers['X-Player-Name'] = encodeURIComponent(savedName);
  }
  return headers;
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`./api/${path}`, {
    method: 'GET',
    headers: authHeaders(),
    credentials: 'same-origin',
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export async function apiPost<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`./api/${path}`, {
    method: 'POST',
    headers: {
      ...authHeaders(),
      'Content-Type': 'application/json',
    },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `操作失败 (${res.status})`);
  }
  return data as T;
}

export function buildWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const pathname = window.location.pathname.endsWith('/')
    ? window.location.pathname
    : `${window.location.pathname}/`;
  const u = new URL(`${proto}//${window.location.host}${pathname}api/ws`);
  u.searchParams.set('token', getPlayerToken());
  const savedName = getSavedNickname();
  if (savedName) u.searchParams.set('name', savedName);
  return u.toString();
}

export function buildTableShareUrl(tableId: number, game: 'llk' | 'qqt' = 'llk'): string {
  const url = new URL(window.location.href);
  if (game === 'qqt') {
    url.searchParams.set('game', 'qqt');
  } else {
    url.searchParams.delete('game');
  }
  url.searchParams.set('table', String(tableId));
  url.searchParams.delete('as');
  return url.toString();
}
