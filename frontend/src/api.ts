/**
 * 公网版 API 客户端：自动管理浏览器持久化玩家身份凭证（支持 ?as= 多标签页独立测试）
 */
const TOKEN_STORAGE_KEY = 'hongshu_llk_player_token';
const NICKNAME_STORAGE_KEY = 'hongshu_llk_player_nickname';

function createClientTabId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return (
    'tab_' +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  );
}

const CLIENT_TAB_ID = createClientTabId();

export function getClientTabId(): string {
  return CLIENT_TAB_ID;
}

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
    'X-Client-Tab': CLIENT_TAB_ID,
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

export async function apiPost<T>(
  path: string,
  body: Record<string, unknown> = {},
  keepalive = false
): Promise<T> {
  const res = await fetch(`./api/${path}`, {
    method: 'POST',
    headers: {
      ...authHeaders(),
      'Content-Type': 'application/json',
    },
    credentials: 'same-origin',
    keepalive,
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `操作失败 (${res.status})`);
  }
  return data as T;
}

export function sendLeaveBeacon(): void {
  const token = getPlayerToken();
  const url = `./api/leave-all?token=${encodeURIComponent(token)}&tabId=${encodeURIComponent(
    CLIENT_TAB_ID
  )}`;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(url, '');
    }
  } catch {
    // ignore
  }
  try {
    fetch(url, {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'same-origin',
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore
  }
}

export function buildWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const pathname = window.location.pathname.endsWith('/')
    ? window.location.pathname
    : `${window.location.pathname}/`;
  const u = new URL(`${proto}//${window.location.host}${pathname}api/ws`);
  u.searchParams.set('token', getPlayerToken());
  u.searchParams.set('tabId', CLIENT_TAB_ID);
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
