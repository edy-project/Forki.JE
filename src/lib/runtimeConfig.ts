export interface RuntimeFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
  rootAdminEmail?: string;
}

export interface RuntimeSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export type BackendMode = 'firebase' | 'supabase';

export interface ResolvedRuntimeConfig {
  mode: BackendMode;
  firebaseConfig: RuntimeFirebaseConfig;
  supabaseConfig: RuntimeSupabaseConfig | null;
  source: 'supabase-external' | 'firebase-external' | 'firebase-bundled';
  rootAdminEmail: string;
}

const PLACEHOLDER_PATTERNS = [
  /^isi_/i,
  /^nama-project/i,
  /^your[_-]/i,
  /xxxxxxxx/i,
  /^1234567890$/,
  /^emailanda@gmail\.com$/i,
  /^replace[_-]/i,
  /^ganti[_-]/i,
  /https:\/\/xxxxxxxx/i,
  /^sb_publishable_xxxx/i,
];

function isNonEmptyRealValue(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function isValidSupabaseUrl(value: unknown): value is string {
  if (!isNonEmptyRealValue(value)) return false;
  const trimmed = value.trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidEmail(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * Resolves runtime backend configuration from optional `./config.json`.
 * Priority:
 *  1. Supabase (`supabaseUrl` + `supabaseAnonKey`) for plug-and-play self-hosting
 *  2. Custom Firebase config (`apiKey`, `authDomain`, `projectId`, `appId`)
 *  3. Bundled AI Studio Firebase config fallback
 */
export function resolveRuntimeConfig(
  externalJson: unknown,
  fallbackFirebaseConfig: RuntimeFirebaseConfig,
  fallbackRootAdminEmail: string
): ResolvedRuntimeConfig {
  if (!externalJson || typeof externalJson !== 'object' || Array.isArray(externalJson)) {
    return {
      mode: 'firebase',
      firebaseConfig: fallbackFirebaseConfig,
      supabaseConfig: null,
      source: 'firebase-bundled',
      rootAdminEmail: fallbackRootAdminEmail,
    };
  }

  const candidate = externalJson as Record<string, unknown>;

  // 1. Supabase self-hosted mode (preferred plug-and-play kit)
  if (isValidSupabaseUrl(candidate.supabaseUrl) && isNonEmptyRealValue(candidate.supabaseAnonKey)) {
    return {
      mode: 'supabase',
      firebaseConfig: fallbackFirebaseConfig,
      supabaseConfig: {
        supabaseUrl: candidate.supabaseUrl.trim().replace(/\/+$/, ''),
        supabaseAnonKey: candidate.supabaseAnonKey.trim(),
      },
      source: 'supabase-external',
      rootAdminEmail: fallbackRootAdminEmail,
    };
  }

  // 2. External Firebase mode
  const apiKey = candidate.apiKey;
  const authDomain = candidate.authDomain;
  const projectId = candidate.projectId;
  const appId = candidate.appId;

  const hasRequiredFirebaseFields =
    isNonEmptyRealValue(apiKey) &&
    isNonEmptyRealValue(authDomain) &&
    isNonEmptyRealValue(projectId) &&
    isNonEmptyRealValue(appId);

  if (hasRequiredFirebaseFields) {
    const rawDbId =
      typeof candidate.firestoreDatabaseId === 'string'
        ? candidate.firestoreDatabaseId.trim()
        : '';
    const firestoreDatabaseId =
      rawDbId && !PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(rawDbId))
        ? rawDbId
        : '(default)';

    const rootAdminEmail = isValidEmail(candidate.rootAdminEmail)
      ? candidate.rootAdminEmail.trim().toLowerCase()
      : fallbackRootAdminEmail;

    return {
      mode: 'firebase',
      firebaseConfig: {
        apiKey: apiKey.trim(),
        authDomain: authDomain.trim(),
        projectId: projectId.trim(),
        appId: appId.trim(),
        firestoreDatabaseId,
        ...(isNonEmptyRealValue(candidate.storageBucket)
          ? { storageBucket: candidate.storageBucket.trim() }
          : {}),
        ...(isNonEmptyRealValue(candidate.messagingSenderId)
          ? { messagingSenderId: candidate.messagingSenderId.trim() }
          : {}),
        ...(typeof candidate.measurementId === 'string' && candidate.measurementId.trim()
          ? { measurementId: candidate.measurementId.trim() }
          : {}),
      },
      supabaseConfig: null,
      source: 'firebase-external',
      rootAdminEmail,
    };
  }

  return {
    mode: 'firebase',
    firebaseConfig: fallbackFirebaseConfig,
    supabaseConfig: null,
    source: 'firebase-bundled',
    rootAdminEmail: fallbackRootAdminEmail,
  };
}

/**
 * Generates the plug-and-play Supabase `config.json` template.
 */
export function buildSupabaseConfigJsonTemplate(): string {
  return JSON.stringify(
    {
      supabaseUrl: 'https://xxxxxxxxxxxx.supabase.co',
      supabaseAnonKey: 'sb_publishable_xxxxxxxxxxxxxxxxxxxxxxxx',
    },
    null,
    2
  );
}

/**
 * Generates a self-hostable Firebase `config.json` template string.
 */
export function buildConfigJsonTemplate(rootAdminEmail?: string): string {
  const cleanEmail =
    rootAdminEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rootAdminEmail.trim())
      ? rootAdminEmail.trim().toLowerCase()
      : 'emailanda@gmail.com';

  return JSON.stringify(
    {
      apiKey: 'ISI_DARI_FIREBASE_PROJECT_SETTINGS',
      authDomain: 'nama-project.firebaseapp.com',
      projectId: 'nama-project',
      storageBucket: 'nama-project.firebasestorage.app',
      messagingSenderId: '1234567890',
      appId: '1:1234567890:web:xxxxxxxxxxxxxxxx',
      firestoreDatabaseId: '(default)',
      rootAdminEmail: cleanEmail,
    },
    null,
    2
  );
}

/**
 * Customizes a copy of the project's `firestore.rules` for self-hosting by
 * replacing the default root admin email with the installer's email.
 */
export function buildSelfHostFirestoreRules(
  rawRules: string,
  defaultRootAdminEmail: string,
  targetRootAdminEmail?: string
): string {
  const cleanTarget =
    targetRootAdminEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetRootAdminEmail.trim())
      ? targetRootAdminEmail.trim().toLowerCase()
      : 'emailanda@gmail.com';

  const escapedDefault = defaultRootAdminEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return rawRules.replace(new RegExp(escapedDefault, 'g'), cleanTarget);
}
