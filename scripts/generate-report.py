"""Build the report from actual source documentation and verification artifacts."""
from pathlib import Path
from xml.sax.saxutils import escape
import json
import re
import textwrap
from datetime import datetime, timezone, timedelta
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle, Image, KeepTogether
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Polygon

ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'output/pdf/galpi-report.pdf'
OUT.parent.mkdir(parents=True,exist_ok=True)
font_dir=Path('C:/Windows/Fonts')
if (font_dir/'malgun.ttf').exists():
    pdfmetrics.registerFont(TTFont('KR',str(font_dir/'malgun.ttf')))
    pdfmetrics.registerFont(TTFont('KR-Bold',str(font_dir/'malgunbd.ttf')))
else:
    # Linux CI/report regeneration: install Noto Sans KR TTF and set REPORT_FONT.
    import os
    custom=os.environ.get('REPORT_FONT')
    if not custom: raise SystemExit('Set REPORT_FONT to a Korean TrueType font on this system.')
    pdfmetrics.registerFont(TTFont('KR',custom));pdfmetrics.registerFont(TTFont('KR-Bold',custom))
pdfmetrics.registerFontFamily('KR',normal='KR',bold='KR-Bold',italic='KR',boldItalic='KR-Bold')
INK=colors.HexColor('#15171C');BLUE=colors.HexColor('#1D3FCC');GRAY=colors.HexColor('#646B62');LINE=colors.HexColor('#D8DAD2');PAPER=colors.HexColor('#F5F5F0')
WIDTH=A4[0]-88
styles={
 'body':ParagraphStyle('body',fontName='KR',fontSize=9.2,leading=15.5,textColor=INK,spaceAfter=8,wordWrap='CJK'),
 'small':ParagraphStyle('small',fontName='KR',fontSize=8,leading=13,textColor=GRAY,spaceAfter=7,wordWrap='CJK'),
 'h1':ParagraphStyle('h1',fontName='KR-Bold',fontSize=23,leading=34,textColor=INK,spaceBefore=4,spaceAfter=19,wordWrap='CJK'),
 'h2':ParagraphStyle('h2',fontName='KR-Bold',fontSize=13,leading=22,textColor=INK,spaceBefore=17,spaceAfter=9,wordWrap='CJK',keepWithNext=True),
 'h3':ParagraphStyle('h3',fontName='KR-Bold',fontSize=11,leading=18,textColor=BLUE,spaceBefore=13,spaceAfter=7,wordWrap='CJK',keepWithNext=True),
 'eyebrow':ParagraphStyle('eyebrow',fontName='KR',fontSize=8,leading=13,textColor=BLUE,spaceAfter=10,tracking=1.3),
 'code':ParagraphStyle('code',fontName='KR',fontSize=7.4,leading=12,textColor=INK,backColor=colors.HexColor('#EDEFE7'),borderPadding=10,spaceBefore=7,spaceAfter=12,wordWrap='CJK'),
 'cell':ParagraphStyle('cell',fontName='KR',fontSize=7.7,leading=12.5,textColor=INK,wordWrap='CJK'),
 'cellhead':ParagraphStyle('cellhead',fontName='KR-Bold',fontSize=7.7,leading=12.5,textColor=colors.white,wordWrap='CJK'),
 'cover':ParagraphStyle('cover',fontName='KR-Bold',fontSize=56,leading=75,textColor=INK,spaceAfter=27),
}
story=[]
def clean(text):
    text=text.replace('<br/>','\n')
    text=re.sub(r'\[([^\]]+)\]\(([^)]+)\)',r'\1 (\2)',text)
    text=text.replace('`','')
    text=escape(text).replace('\n','<br/>')
    text=re.sub(r'\*\*(.+?)\*\*',r'<b>\1</b>',text)
    return text
def p(text,kind='body'): return Paragraph(clean(text),styles[kind])
def heading(label,title): story.extend([p(label,'eyebrow'),p(title,'h1')])
def picture(path,width=None,height=None):
    from PIL import Image as PILImage
    with PILImage.open(path) as im: w,h=im.size
    scale=min((width or WIDTH)/w,(height or 10000)/h)
    return Image(str(path),width=w*scale,height=h*scale,hAlign='LEFT')
def diagram(labels):
    d=Drawing(WIDTH,73);gap=13;n=len(labels);box=(WIDTH-gap*(n-1))/n
    for i,label in enumerate(labels):
        x=i*(box+gap);d.add(Rect(x,22,box,39,fillColor=PAPER,strokeColor=BLUE if i==1 else LINE,strokeWidth=.8))
        lines=textwrap.wrap(label,26)
        for j,line in enumerate(lines[:2]):d.add(String(x+box/2,44-j*12,line,fontName='KR',fontSize=7.8,textAnchor='middle',fillColor=INK))
        if i<n-1:
            d.add(Line(x+box+2,41,x+box+gap-2,41,strokeColor=BLUE,strokeWidth=.8))
            d.add(Polygon([x+box+gap-2,41,x+box+gap-6,44,x+box+gap-6,38],fillColor=BLUE,strokeColor=BLUE))
    return d
def markdown(text,skip_title=False):
    lines=text.splitlines();i=0
    while i<len(lines):
        line=lines[i].strip()
        if not line: i+=1;continue
        if line.startswith('```'):
            mode=line[3:];code=[];i+=1
            while i<len(lines) and not lines[i].startswith('```'):code.append(lines[i]);i+=1
            if mode=='mermaid': story.append(diagram(['화면 / Command','Repository / Rules','Firestore / 구독','Facade / 화면']))
            else:
                for part in range(0,len(code),14):
                    # Paragraph wraps long paths/commands rather than clipping them.
                    story.append(Paragraph('<br/>'.join(escape(s).replace(' ','&#160;') for s in code[part:part+14]),styles['code']))
            i+=1;continue
        if line.startswith('|'):
            rows=[]
            while i<len(lines) and lines[i].strip().startswith('|'):
                cells=[v.strip() for v in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r'[:\- ]+',v) for v in cells):rows.append(cells)
                i+=1
            count=max(map(len,rows));weights={2:[.25,.75],3:[.22,.38,.4],4:[.14,.3,.3,.26],5:[.11,.25,.22,.27,.15]}.get(count,[1/count]*count)
            table=Table([[p(cell,'cellhead' if r==0 else 'cell') for cell in row] for r,row in enumerate(rows)],colWidths=[WIDTH*w for w in weights],repeatRows=1,hAlign='LEFT')
            table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),INK),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),9),('RIGHTPADDING',(0,0),(-1,-1),9),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8),('LINEBELOW',(0,1),(-1,-1),.5,LINE),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,PAPER])]))
            story.extend([table,Spacer(1,12)]);continue
        if line.startswith('# '):
            if not skip_title:story.append(p(line[2:],'h1'))
        elif line.startswith('## '):story.append(p(line[3:],'h2'))
        elif line.startswith('### '):story.append(p(line[4:],'h3'))
        else:
            if line.startswith('- [ ]'):line='□ '+line[5:].strip()
            elif line.startswith('- '):line='• '+line[2:]
            story.append(p(line))
        i+=1

def page(canvas,doc):
    canvas.saveState();canvas.setStrokeColor(LINE);canvas.line(44,44,A4[0]-44,44)
    canvas.setFont('KR',7);canvas.setFillColor(GRAY);canvas.drawString(44,29,'갈피 / 초급프로젝트 구현·검증 보고서')
    canvas.drawRightString(A4[0]-44,29,f'{doc.page:02d}')
    if doc.page>1:canvas.drawString(44,A4[1]-27,'GALPI / WEEKLY PLANS & DAILY STEPS')
    canvas.restoreState()

now=datetime.now(timezone(timedelta(hours=9))).strftime('%Y.%m.%d')
story.extend([Spacer(1,58),p('TERM PROJECT / IMPLEMENTATION & VERIFICATION','eyebrow'),Spacer(1,27),p('갈피.','cover'),p('주간 계획과<br/>일일 작업 관리','h1'),Spacer(1,20),p('React + TypeScript / Firebase Authentication / Cloud Firestore','small'),Spacer(1,35),diagram(['주간 계획','오늘 작업','수정·완료','변경 이력']),Spacer(1,28),p(f'요구사항 기준: v1.4 (2026.11.16) / 작성일: {now}'),p('구현·자동화 검사·실제 Claude 사후 검토·JCloud 배포를 수행한 보고서 초안입니다. 실제 장치 확인, 제출자 정보, 제출 SHA 확정과 영상·LMS 제출은 남아 있습니다.'),p('이름: 미입력 / 학번: 미입력 / 팀 구성: 미입력','small'),PageBreak()])
heading('01 / SERVICE & SCOPE','서비스와 확인된 결과')
story.append(p('해야 할 일과 해결 방법을 주간 기준으로 정리하고, 최근 과거 기록을 참고해 오늘 작업을 직접 작성하는 개인용 웹서비스입니다. 최신 본문은 목록에, 이전 본문과 변경 시각은 이력에 보존합니다.'))
story.append(diagram(['로그인 / UID 경계','주간 계획 / 6색','일일 작업 / revision','이력 / 보관함']))
for text in ['이메일·비밀번호 로그인과 오늘 작업 유무에 따른 첫 화면 분기','월~일 달력·제목·해결 방법·중복 없는 6색과 보관','선택적 계획 연결·직접 완료·완료 상태를 유지하는 본문 수정','원자적 변경 이력·공백 포함 90자 초과 펼치기·최근 기록 읽기','두 세션 실시간 연동·revision 충돌·실패 입력 보존과 재시도','PC·휴대폰·태블릿 크기의 아이콘·키보드·접근성 검사']:story.append(p('• '+text))
counts=[]
for name in ['unit','rules']:
    data=json.loads((ROOT/f'output/test-results/{name}.json').read_text(encoding='utf8'));counts.append((name,data.get('numPassedTests'),data.get('numFailedTests')))
e2e=json.loads((ROOT/'output/test-results/e2e.json').read_text(encoding='utf8'));counts.append(('E2E',e2e['stats']['expected'],e2e['stats']['unexpected']))
markdown('| 검증 | 통과 | 실패 |\n| --- | --- | --- |\n'+'\n'.join(f'| {name} | {passed} | {failed} |' for name,passed,failed in counts))
live_counts={}
for name,key in [('cloud','results'),('cloud-jcloud','results'),('jcloud-required-only','checks')]:
    data=json.loads((ROOT/f'output/test-results/{name}.json').read_text(encoding='utf-8-sig'))
    if data.get('status')!='passed': raise SystemExit(f'{name}: latest verification did not pass')
    live_counts[name]=len(data[key])
story.append(p(f"TypeScript·Vite 프로덕션 빌드 통과. 기존 실제 Firebase 연결 {live_counts['cloud']}단계, 최신 JCloud 외부 프런트엔드 연결 {live_counts['cloud-jcloud']}단계, 최종 외부 화면 검사 {live_counts['jcloud-required-only']}개를 통과했습니다. 각 단계는 테스트 케이스 개수와 구분합니다."))
story.append(p('Claude Opus 5.5로 전체 정적 검토 2회와 추가 집중 검토를 수행했습니다. FR-01~09·디자인 패턴 8종과 달력 접근성 후속 수정은 최종 정적 판정 pass입니다. 원래 기능별 순차 검토 대신 사후 검토를 수행한 절차상의 차이는 유지합니다.'))
story.append(p('근거: output/test-results/verification.json, cloud.json, cloud-jcloud.json, jcloud-required-only.json 및 docs/reviews/의 실제 검토 응답. 실제 휴대폰·태블릿 검사는 미완료입니다.','small'))
story.append(p('초기 범위 제외: 알림, 외부 캘린더 연동, 공유·협업, 오프라인 편집.','small'))
story.append(p('새 프로젝트이므로 패턴별 적용 전후는 대안 구조와 현재 구현을 비교한 것입니다. 기존 앱을 리팩터링한 이력을 뜻하지 않습니다.','small'))
story.append(PageBreak())
heading('02 / INTERFACE','실행 화면과 반응형 구성')
story.append(p('Firebase 에뮬레이터의 테스트 전용 계정과 예시 기록으로 실행한 화면입니다. 아래 기능 화면을 JCloud 실사용 데이터라고 주장하지 않습니다. JCloud 실제 연결은 별도의 실행 결과 JSON으로 검증했습니다.'))
story.append(picture(ROOT/'output/screenshots/today-desktop.png',height=515));story.append(p('오늘 작업: 날짜 → 이번 주 막대 → 열린 참고 패널 → 작성 → 색상 그룹 목록.','small'));story.append(PageBreak())
heading('02 / INTERFACE','주간 계획과 휴대폰 화면')
left=[picture(ROOT/'output/screenshots/weekly-desktop.png',width=325,height=270),Spacer(1,17),p('주간 계획: 제목·해결 방법과 고유 색상, 달력·수정·보관 아이콘.','small'),picture(ROOT/'output/screenshots/history-desktop.png',width=325,height=245),p('변경 이력: 최신순 시각과 전·후 본문, 90자 초과만 펼치기.','small')]
right=[picture(ROOT/'output/screenshots/today-mobile.png',width=145,height=550),p('390px 휴대폰 크기 / 하단 메뉴','small')]
visual=Table([[left,right]],colWidths=[350,WIDTH-350]);visual.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),8)]));story.append(visual);story.append(PageBreak())
heading('03 / ARCHITECTURE','계층·데이터·권한 설계')
arch=(ROOT/'docs/ARCHITECTURE.md').read_text(encoding='utf8')
markdown(arch.split('## 디자인 패턴 8종')[0],skip_title=True)
story.append(PageBreak())
patterns=arch.split('## 디자인 패턴 8종')[1].split('참고:')[0]
relations=[['Command / 화면','WorkspaceRepository','Firestore / Memory'],['로그인 화면','AuthPort / Adapter','Firebase Auth'],['Firestore 저장','onSnapshot 콜백','React / Facade'],['입력 이벤트','CommandExecutor','Command / Repository'],['기능 명령','LoggingRepository','실제 Repository'],['Task / Command','상태 객체','허용 / 거절'],['Facade','DateRangeStrategy','Weekly / Past'],['구독 스냅샷','WorkspaceFacade','화면 모델']]
excerpts=[
 ('src/application/ports.ts','export interface WorkspaceRepository',12),
 ('src/infrastructure/firebase.ts','async signIn(',15),
 ('src/infrastructure/firestore-repository.ts','const stopPlans = onSnapshot',14),
 ('src/application/commands.ts','export class EditTaskCommand',14),
 ('src/infrastructure/logging-repository.ts','private async run',15),
 ('src/domain/task-state.ts','class ArchivedState',11),
 ('src/domain/dates.ts','export class WeeklyRange',13),
 ('src/application/workspace-facade.ts','  compose(',14),
]
for i,block in enumerate(re.split(r'(?m)^### ',patterns)[1:]):
    title,*body=block.splitlines();heading(f'04 / DESIGN PATTERNS {i+1:02d} / 08',title)
    story.append(diagram(relations[i]));markdown('\n'.join(body))
    source,needle,length=excerpts[i]
    source_lines=(ROOT/source).read_text(encoding='utf8').splitlines()
    start=next(j for j,line in enumerate(source_lines) if needle in line)
    story.append(p('핵심 코드 · 실제 구현 발췌','h3'))
    story.append(p(f'{source}:{start+1}','small'))
    story.append(Paragraph('<br/>'.join(escape(s).replace(' ','&#160;') for s in source_lines[start:start+length]),styles['code']))
    story.append(PageBreak())
heading('05 / ACCEPTANCE','검증 시나리오와 실제 결과')
markdown((ROOT/'docs/ACCEPTANCE.md').read_text(encoding='utf8'),skip_title=True)
story.append(PageBreak())
heading('06 / DEVELOPMENT','개발·수정·AI 사용 기록')
markdown((ROOT/'docs/DEVELOPMENT_LOG.md').read_text(encoding='utf8'),skip_title=True)
story.append(PageBreak())
heading('07 / DEPLOYMENT','실제 리소스와 남은 확인')
for line in [
 'GitHub 공개 저장소: https://github.com/studentnoname/galpi-weekly-workspace . 최신 구현은 feature/complete-workspace 브랜치와 PR #3에서 확인합니다.',
 'Firebase 프로젝트: galpi-weekly-20261116 / 웹 앱: Galpi Web',
 'Cloud Firestore: 서울 asia-northeast3 Standard, 무료 할당 데이터베이스. Security Rules와 인덱스 배포 완료.',
 'Authentication: 이메일·비밀번호 인증을 사용합니다. Google 로그인은 필수 기능만 유지하라는 요청으로 제거했습니다. 실제 실행 근거는 docs/FIREBASE_VERIFICATION.md를 따릅니다.',
 'JCloud: http://s.jedutools.io:21145/ . 현재 사용 중인 Nginx 정적 배포만 유지합니다. 배포 검증과 한계는 docs/DEPLOYMENT.md와 docs/WORK_STATUS.md를 따릅니다.',
 '외부 검토: Claude의 실제 검토 결과와 지적 반영 여부는 docs/reviews/ 및 docs/WORK_STATUS.md를 따릅니다. 기능별 검토 전 다음 기능을 제작한 원래의 절차 위반을 소급하여 준수했다고 기록하지 않습니다.',
 '저장소는 로그인 없이 열람 가능합니다. 채점용 이메일 계정은 별도 생성·인증 확인했으며 로그인 정보는 비공개 로컬 파일에서 LMS로 전달합니다. 실제 장치·학번·팀 구성·LMS 제출·영상 업로드는 별도 확인이 필요합니다.',
]:story.append(p('• '+line))
story.append(p('JCloud 최종 로그인 화면','h2'))
story.append(picture(ROOT/'output/screenshots/required-only-login-desktop.png',height=120))
story.append(p('최종 외부 화면 검사에서 캡처한 이메일·비밀번호 로그인 화면. 비밀번호와 사용자 데이터는 포함하지 않았습니다.','small'))
story.append(p('실행·재현: README.md / 배포 절차: docs/DEPLOYMENT.md / 제출 입력안: docs/SUBMISSION.md / 코드 검토 자료: docs/reviews/','small'))
story.append(p('참고 자료','h2'))
for line in ['제공된 기능명세 weekly_task_requirements_v1.4.pdf (9쪽). 인용된 별도 Term Project 안내문과 원본 UI 시안은 독립 대조하지 못했습니다.','Firebase Transactions: https://firebase.google.com/docs/firestore/manage-data/transactions','Firebase Rules: https://firebase.google.com/docs/rules/manage-deploy','Vite: https://vite.dev/guide/','Identity Toolkit Config API: https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/updateConfig','라이브러리와 AI 사용 범위는 docs/DEVELOPMENT_LOG.md에 기록했습니다.']:story.append(p(line,'small'))
story.append(p('제출 마감: 2026.12.18 23:59 한국 시간. 기록된 실제 결과를 확인하고 남은 항목을 완료한 뒤 제출하세요.','small'))
doc=SimpleDocTemplate(str(OUT),pagesize=A4,rightMargin=44,leftMargin=44,topMargin=48,bottomMargin=62,title='갈피 - 초급프로젝트 구현·검증 보고서',author='Codex 지원 제작 / 본인 정보 확인 필요')
doc.build(story,onFirstPage=page,onLaterPages=page)
print(OUT)
