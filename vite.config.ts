import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (command === 'build' && env.VITE_USE_EMULATORS !== 'true') {
    const required = ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID'];
    const missing = required.filter((key) => !env[`VITE_FIREBASE_${key}`]);
    if (missing.length)
      throw new Error(`Firebase production configuration missing: ${missing.join(', ')}`);
  }
  return {
    plugins: [react()],
    server: { port: 5173, strictPort: true },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            if (!id.includes('node_modules')) return;
            if (id.includes('@firebase/firestore')) return 'firebase-firestore';
            if (id.includes('@firebase/auth')) return 'firebase-auth';
            if (id.includes('firebase')) return 'firebase-core';
          },
        },
      },
    },
  };
});
