import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
await mkdir('output/submission', { recursive: true });
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const tracked=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const inputs=tracked.filter(file=>!file.startsWith('.env') || file==='.env.example');
const manifest={generatedAt:new Date().toISOString(),sourceCommit:sha,repository:'https://github.com/studentnoname/galpi-weekly-workspace',firebaseProject:'galpi-weekly-20261116',remaining:['지정 Claude 검토','Authentication 초기화 및 실제 계정 검증','JCloud 배포와 실제 장치 확인','교수 열람 권한·학번·LMS 제출'],sourceFiles:inputs};
await writeFile('output/submission/manifest.json',JSON.stringify(manifest,null,2));
// Python stdlib creates a portable ZIP without including credentials, caches or node_modules.
const python=`
import json, zipfile
from pathlib import Path
root=Path.cwd()
manifest=json.loads(Path('output/submission/manifest.json').read_text(encoding='utf8'))
target=Path('output/submission/galpi-submission.zip')
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
    for item in manifest['sourceFiles']:
        p=root/item
        if p.is_file(): archive.write(p,'source/'+item)
    for folder in ['dist','output/pdf','output/screenshots','output/test-results','output/demo']:
        for p in (root/folder).rglob('*'):
            if p.is_file() and '/raw/' not in p.as_posix(): archive.write(p,p.relative_to(root).as_posix())
    archive.write('output/submission/manifest.json','manifest.json')
print(target.resolve())
`;
const result=spawnSync('python',['-X','utf8','-c',python],{stdio:'inherit'});
if(result.status!==0) process.exit(result.status??1);
console.log(`Source commit: ${sha}`);
