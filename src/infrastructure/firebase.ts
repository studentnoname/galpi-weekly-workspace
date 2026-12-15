import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { createAuthErrorChain } from './auth-error-chain';
import type { AuthPort } from '../application/ports';
const configured = Boolean(import.meta.env.VITE_FIREBASE_PROJECT_ID);
export const emulatorMode =
  import.meta.env.VITE_USE_EMULATORS === 'true' || (import.meta.env.DEV && !configured);
if (!emulatorMode && !configured) throw new Error('Firebase production configuration is missing.');
const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'demo-weekly-workspace.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-weekly-workspace',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:123456789:web:demo',
});
export const auth = getAuth(app);
export const db = getFirestore(app);
if (emulatorMode) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
const authErrors = createAuthErrorChain();
export class FirebaseAuthAdapter implements AuthPort {
  subscribe: AuthPort['subscribe'] = (next) =>
    onAuthStateChanged(auth, (user) => next(user ? { uid: user.uid, email: user.email } : null));
  async signIn(email: string, password: string) {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      throw authErrors.handle((error as { code?: string }).code);
    }
  }
  async signOut() {
    await signOut(auth);
  }
}
