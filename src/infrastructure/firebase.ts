import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { AppError } from '../domain/model';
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
export class FirebaseAuthAdapter implements AuthPort {
  subscribe: AuthPort['subscribe'] = (next) =>
    onAuthStateChanged(auth, (user) => next(user ? { uid: user.uid, email: user.email } : null));
  async signIn(email: string, password: string) {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'auth/network-request-failed')
        throw new AppError('연결하지 못했어요. 네트워크 상태를 확인해 주세요.', 'network');
      if (code === 'auth/too-many-requests')
        throw new AppError('잠시 후 다시 시도해 주세요.', 'auth');
      throw new AppError('이메일 또는 비밀번호가 맞지 않아요', 'auth');
    }
  }
  async signOut() {
    await signOut(auth);
  }
}
