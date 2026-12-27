import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSelfHostFirestoreRules,
  buildSupabaseConfigJsonTemplate,
  resolveRuntimeConfig,
  type RuntimeFirebaseConfig,
} from './runtimeConfig.ts';

const BUNDLED: RuntimeFirebaseConfig = {
  projectId: 'bundled-proj',
  appId: '1:111:web:aaa',
  apiKey: 'bundled-key',
  authDomain: 'bundled-proj.firebaseapp.com',
  firestoreDatabaseId: 'bundled-db',
};

test('falls back to bundled Firebase config when external config is null or template placeholder', () => {
  const resNull = resolveRuntimeConfig(null, BUNDLED, 'root@example.com');
  assert.equal(resNull.mode, 'firebase');
  assert.equal(resNull.source, 'firebase-bundled');
  assert.equal(resNull.firebaseConfig.projectId, 'bundled-proj');

  const supabaseTemplate = JSON.parse(buildSupabaseConfigJsonTemplate());
  const resPlaceholder = resolveRuntimeConfig(supabaseTemplate, BUNDLED, 'root@example.com');
  assert.equal(resPlaceholder.mode, 'firebase');
  assert.equal(resPlaceholder.source, 'firebase-bundled');
});

test('switches to Supabase mode when valid supabaseUrl and supabaseAnonKey are present', () => {
  const external = {
    supabaseUrl: 'https://abcdef123456.supabase.co/',
    supabaseAnonKey: 'sb_publishable_real_public_key_999',
  };

  const res = resolveRuntimeConfig(external, BUNDLED, 'root@example.com');
  assert.equal(res.mode, 'supabase');
  assert.equal(res.source, 'supabase-external');
  assert.equal(res.supabaseConfig?.supabaseUrl, 'https://abcdef123456.supabase.co');
  assert.equal(res.supabaseConfig?.supabaseAnonKey, 'sb_publishable_real_public_key_999');
});

test('switches to external Firebase mode when custom Firebase keys are provided', () => {
  const external = {
    apiKey: 'AIzaSyCustomRealKey123456',
    authDomain: 'forki-salatiga.firebaseapp.com',
    projectId: 'forki-salatiga',
    appId: '1:999888777:web:abc123def456',
    rootAdminEmail: 'Admin.Salatiga@gmail.com',
  };

  const res = resolveRuntimeConfig(external, BUNDLED, 'root@example.com');
  assert.equal(res.mode, 'firebase');
  assert.equal(res.source, 'firebase-external');
  assert.equal(res.firebaseConfig.projectId, 'forki-salatiga');
  assert.equal(res.firebaseConfig.firestoreDatabaseId, '(default)');
  assert.equal(res.rootAdminEmail, 'admin.salatiga@gmail.com');
});

test('buildSelfHostFirestoreRules replaces default root admin email cleanly', () => {
  const sampleRules = `function isRootAdmin() { return request.auth.token.email == 'leptop.b480@gmail.com'; }`;
  const updated = buildSelfHostFirestoreRules(
    sampleRules,
    'leptop.b480@gmail.com',
    'ketua.forki@gmail.com'
  );
  assert.ok(updated.includes("'ketua.forki@gmail.com'"));
  assert.ok(!updated.includes('leptop.b480@gmail.com'));
});
