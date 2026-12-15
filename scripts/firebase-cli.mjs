import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const env = { ...process.env };
if (process.platform === 'win32') {
  const portable = join(env.LOCALAPPDATA ?? '', 'CodexTools', 'jdk21');
  if (!env.JAVA_HOME && existsSync(join(portable, 'bin', 'java.exe'))) env.JAVA_HOME = portable;
  if (env.JAVA_HOME) env.Path = join(env.JAVA_HOME, 'bin') + ';' + (env.Path ?? env.PATH ?? '');
}
const child = spawn(
  process.execPath,
  ['node_modules/firebase-tools/lib/bin/firebase.js', ...process.argv.slice(2)],
  { stdio: 'inherit', env },
);
child.on('exit', (code) => process.exit(code ?? 1));
child.on('error', (error) => {
  console.error(error.message);
  process.exit(1);
});
