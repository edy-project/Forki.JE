import type { RuntimeSupabaseConfig } from './runtimeConfig';

export interface SupabaseAdminSessionUser {
  uid: string;
  email: string;
  displayName: string;
  active: boolean;
  isRoot?: boolean;
}

type SessionListener = (user: SupabaseAdminSessionUser | null) => void;

let activeConfig: RuntimeSupabaseConfig | null = null;
// Session token is held strictly in JS memory (never persisted to localStorage/sessionStorage).
let sessionToken: string | null = null;
let currentAdmin: SupabaseAdminSessionUser | null = null;
const listeners = new Set<SessionListener>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener(currentAdmin);
  }
}

export function configureSupabaseClient(config: RuntimeSupabaseConfig): void {
  activeConfig = config;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(activeConfig?.supabaseUrl && activeConfig?.supabaseAnonKey);
}

export function getSupabaseConfig(): RuntimeSupabaseConfig | null {
  return activeConfig;
}

export function getSupabaseSessionToken(): string | null {
  return sessionToken;
}

export function getSupabaseCurrentAdmin(): SupabaseAdminSessionUser | null {
  return currentAdmin;
}

export function subscribeSupabaseAdmin(listener: SessionListener): () => void {
  listeners.add(listener);
  listener(currentAdmin);
  return () => {
    listeners.delete(listener);
  };
}

export async function callSupabaseRpc<T>(
  functionName: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  if (!activeConfig) {
    throw new Error('Konfigurasi Supabase belum aktif.');
  }
  const url = `${activeConfig.supabaseUrl}/rest/v1/rpc/${encodeURIComponent(functionName)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: activeConfig.supabaseAnonKey,
      Authorization: `Bearer ${activeConfig.supabaseAnonKey}`,
    },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    let message = `Permintaan Supabase gagal (${response.status}).`;
    try {
      const payload = (await response.json()) as { message?: string; error?: string; hint?: string };
      message = payload.message || payload.error || message;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export async function supabaseAdminLogin(
  username: string,
  password: string
): Promise<SupabaseAdminSessionUser> {
  const result = await callSupabaseRpc<{
    token: string;
    admin: SupabaseAdminSessionUser;
  }>('forki_admin_login', {
    p_username: username.trim().toLowerCase(),
    p_password: password,
  });

  if (!result?.token || !result?.admin) {
    throw new Error('Respons login Supabase tidak valid.');
  }
  sessionToken = result.token;
  currentAdmin = result.admin;
  notifyListeners();
  return result.admin;
}

export async function supabaseAdminLogout(): Promise<void> {
  const token = sessionToken;
  sessionToken = null;
  currentAdmin = null;
  notifyListeners();
  if (token && activeConfig) {
    await callSupabaseRpc('forki_admin_logout', { p_token: token }).catch(() => undefined);
  }
}

export async function supabaseAdminChangePassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (!sessionToken) {
    throw new Error('Silakan masuk sebagai Admin terlebih dahulu.');
  }
  await callSupabaseRpc('forki_admin_change_password', {
    p_token: sessionToken,
    p_current_password: currentPassword,
    p_new_password: newPassword,
  });
}

export function requireSupabaseAdminToken(): string {
  if (!sessionToken) {
    throw new Error('Silakan masuk sebagai Admin terlebih dahulu.');
  }
  return sessionToken;
}
