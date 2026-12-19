import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

function login(popup, redirect) {
  const source = readFileSync(new URL('../lib/firebase/auth-actions.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  }}).outputText;
  const deps = {
    'firebase/auth': { GoogleAuthProvider: class {}, signInWithPopup: popup, signInWithRedirect: redirect },
    './client': { auth: () => ({}) },
    '@/lib/log': { warn() {} },
  };
  const actions = {};
  new Function('exports', 'require', code)(actions, id => deps[id]);
  return actions;
}

test('Google popup success and explicit same-tab sign-in each start only one flow', async () => {
  const calls = [];
  const actions = login(() => calls.push('popup'), () => calls.push('redirect'));
  await actions.signInWithGoogle();
  await actions.signInWithGoogle(true);
  assert.deepEqual(calls, ['popup', 'redirect']);
});

test('a blocked popup falls back to a redirect and a failed redirect surfaces an error', async () => {
  const actions = login(() => { throw { code: 'auth/popup-blocked' }; },
    () => { throw { code: 'auth/network-request-failed' }; });
  await assert.rejects(actions.signInWithGoogle(), e => /connection/.test(actions.signInMessage(e)));
});

test('closing Google sign-in does not force a redirect or silently swallow cancellation', async () => {
  const actions = login(() => { throw { code: 'auth/popup-closed-by-user' }; }, () => assert.fail());
  await assert.rejects(actions.signInWithGoogle(), e => /canceled/.test(actions.signInMessage(e)));
});
