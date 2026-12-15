import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, stat, writeFile } from 'node:fs/promises';
await mkdir('output/submission', { recursive: true });
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const tracked = execFileSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
  { encoding: 'utf8' },
)
  .split('\0')
  .filter(Boolean);
const candidates = [...new Set(tracked)].filter(
  (file) => (!file.startsWith('.env') || file === '.env.example') && !/\.(pem|key)$/i.test(file),
);
const inputs = [];
for (const file of candidates) {
  try {
    if ((await stat(file)).isFile()) inputs.push(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
const manifest = {
  generatedAt: new Date().toISOString(),
  status: 'prepared-for-lms',
  sourceCommit: sha,
  workingTreeDirty: Boolean(
    execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim(),
  ),
  repository: 'https://github.com/studentnoname/galpi-weekly-workspace',
  firebaseProject: 'galpi-weekly-20261116',
  remaining: [
    '현재 상태는 docs/WORK_STATUS.md 확인',
    '준비된 채점용 이메일 계정 정보를 LMS로 전달하고 채점 기간 유지',
    '이름·학번·팀 구성은 사용자 요청으로 미표기; 최종 LMS 제출은 사용자 확인',
  ],
  sourceFiles: inputs,
};
await writeFile('output/submission/manifest.json', JSON.stringify(manifest, null, 2));
// Python stdlib creates a portable ZIP without including credentials, caches or node_modules.
const python = `
import json, zipfile
from pathlib import Path
root=Path.cwd()
manifest=json.loads(Path('output/submission/manifest.json').read_text(encoding='utf8'))
target=Path('output/submission/galpi-submission.zip')
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
    for item in manifest['sourceFiles']:
        p=root/item
        if p.is_file(): archive.write(p,'source/'+item)
    for folder in ['dist','output/pdf','output/screenshots','output/test-results','output/video']:
        for p in (root/folder).rglob('*'):
            if p.is_file() and '/raw/' not in p.as_posix(): archive.write(p,p.relative_to(root).as_posix())
    archive.write('output/submission/manifest.json','manifest.json')
print(target.resolve())
`;
const result = spawnSync('python', ['-X', 'utf8', '-c', python], { stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(`Source commit: ${sha}`);
