/** One-time setup for the explicitly selected new project, using existing Firebase CLI login.
 * Tokens stay in process memory. No service account or long-lived credential is created.
 */
import { getGlobalDefaultAccount, getAccessToken } from 'firebase-tools/lib/auth.js';
import { writeFile } from 'node:fs/promises';
const project = 'galpi-weekly-20261116';
const account = getGlobalDefaultAccount();
if (!account) throw new Error('Run firebase login first.');
const token = await getAccessToken(account.tokens.refresh_token, [
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/firebase',
]);
const headers = {
  Authorization: `Bearer ${token.access_token}`,
  'Content-Type': 'application/json',
};
async function api(url, method = 'GET', data) {
  const response = await fetch(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(`${response.status}: ${result.error?.message ?? 'Cloud API error'}`);
  return result;
}
const mode = process.argv[2];
if (mode === 'enable') {
  const result = await api(
    `https://serviceusage.googleapis.com/v1/projects/${project}/services:batchEnable`,
    'POST',
    {
      serviceIds: [
        'firestore.googleapis.com',
        'identitytoolkit.googleapis.com',
        'securetoken.googleapis.com',
        'firebaserules.googleapis.com',
      ],
    },
  );
  console.log(JSON.stringify({ operation: result.name, done: result.done ?? false }));
} else if (mode === 'auth') {
  const result = await api(
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config?updateMask=signIn.email.enabled,signIn.email.passwordRequired`,
    'PATCH',
    {
      name: `projects/${project}/config`,
      signIn: { email: { enabled: true, passwordRequired: true } },
    },
  );
  console.log(JSON.stringify({ project: result.name, emailPasswordEnabled: result.signIn?.email }));
} else if (mode === 'status') {
  const result = await api(
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`,
  );
  console.log(JSON.stringify({ project: result.name, signIn: result.signIn?.email }));
} else if (mode === 'config') {
  const result = await api(
    `https://firebase.googleapis.com/v1beta1/projects/${project}/webApps/1:569345078210:web:c09a81b4df39e3d5df1c5b/config`,
  );
  await writeFile(
    '.env.production.local',
    [
      'VITE_USE_EMULATORS=false',
      `VITE_FIREBASE_API_KEY=${result.apiKey}`,
      `VITE_FIREBASE_AUTH_DOMAIN=${result.authDomain}`,
      `VITE_FIREBASE_PROJECT_ID=${result.projectId}`,
      `VITE_FIREBASE_APP_ID=${result.appId}`,
      '',
    ].join('\n'),
  );
  console.log(
    `Production web config saved to ignored .env.production.local for ${result.projectId}.`,
  );
} else throw new Error('Usage: node scripts/cloud-setup.mjs enable|auth|status|config');
