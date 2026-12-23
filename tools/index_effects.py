"""개발 서버 전용 기술 연출 색인과 누락 자료 표를 만든다."""
import csv
import json
import struct
from pathlib import Path

project = Path(__file__).resolve().parents[1]
root = project / 'assets/effects'
rows = json.loads((root / '기술별_연결.json').read_text(encoding='utf8'))
with (project / 'assets/reference/리소스목록.csv').open(encoding='utf-8-sig') as f:
    refs = {r['출처 경로'].partition('/')[2]: r['프로젝트 경로'] for r in csv.DictReader(f)}

paths = {}
moves = {}
sizes = {}
issues = {}
groups = {}
for row in rows:
    num = row['번호']
    label = f"{num} {row['기술']}"
    keys = [row['기본연출'], *row['추가연출']]
    moves[num] = keys
    images, sounds, blanks = set(), set(), False
    frames = {}
    for key in keys:
        data = json.loads((root / 'battle-anims' / (key + '.json')).read_text(encoding='utf8'))
        for clip in data if isinstance(data, list) else [data]:
            graphic = clip.get('graphic')
            if graphic:
                images.add(graphic)
                frames.setdefault(graphic, set()).update(
                    cell['graphicFrame'] for frame in clip['frames'] for cell in frame if cell['target'] == 2
                )
            for events in clip['frameTimedEvents'].values():
                for event in events:
                    name = event['resourceName']
                    if event['eventType'] == 'AnimTimedSoundEvent':
                        if name:
                            sounds.add(name)
                        else:
                            blanks = True
                    if event['eventType'] == 'AnimTimedAddBgEvent' and name:
                        images.add(name)
    def flag(title):
        groups.setdefault(title, []).append(label)
    if not row['전용']:
        flag('전용 연출 없이 공통 연출 사용')
    if not images:
        flag('별도 이미지 지정 없음')
    if not sounds:
        flag('전용 음원 지정 없음')
    elif blanks:
        flag('음원이 있으나 일부 소리 이벤트의 파일명은 비어 있음')
    for file in sorted(['images/battle_anims/' + s + '.png' for s in images] +
                       ['audio/battle_anims/' + s for s in sounds]):
        path = root / file
        if not path.is_file():
            path = project / refs.get(file, '')
            if not path.is_file():
                issues.setdefault(file, []).append(label)
                continue
            paths[file] = '/' + path.relative_to(project).as_posix()
        if file.startswith('images') and file not in sizes:
            with path.open('rb') as f:
                sizes[file] = struct.unpack('>II', f.read(24)[16:24])

    for graphic, indices in frames.items():
        dims = sizes.get('images/battle_anims/' + graphic + '.png')
        if not dims or not indices:
            continue
        w, h = dims
        if max(indices) >= ((w+95)//96)*((h+95)//96):
            flag('시트 밖의 프레임을 첫 프레임으로 대체')
        elif max(indices) >= (w//96)*(h//96):
            flag('시트 가장자리의 불완전한 프레임을 남은 영역만 사용')

print(len(moves), len(paths), len(issues), [(k,len(v)) for k,v in groups.items()])
(root / 'playback.json').write_text(json.dumps(dict(moves=moves,paths=paths), ensure_ascii=False,indent=1)+'\n', encoding='utf8')
report = ['# 기술 연출 · 로컬 파일 대조', '',
          f"전체 {len(moves)}개 기술의 기본·준비·변형 연출을 합산했다. [기존 미포함 목록](미포함_파일.md)과 달리 참고자료에서 보완한 파일 {len(paths)}개를 포함한다.",
          '', f"지정된 경로에서 찾지 못한 파일은 {len(issues)}개다. 파일 존재 기준이며 브라우저 재생 검증과는 구분한다.", '']
report.extend([
    '## 실제 적용한 대체 연출', '',
    '- 156 슬립 모드, 267 필드 호출, 290 지형공명은 원본 프레임 수가 0이다. 각각 회복, 집중, 타격 연출과 해당 음원을 사용한다.',
    '- 851 속성해방과 883 빙설 지대는 기존 연결표의 공통 연출인 셸즈 어택과 꼬리 살랑을 사용한다.',
    '- 45, 46, 304, 336, 574는 포효음, 119, 383, 756은 능력 상승음, 803은 타격음을 사용한다.',
    '- 13 진공의 칼날의 준비 동작에 바람 소리를 추가했다. 747 비상식량은 양쪽이 적군 시점의 씹는 소리를 공유한다.',
    '- 이미지 지정이 없는 경우에도 캐릭터 자체의 이동, 크기, 투명도 등 원본 프레임 정보는 재생한다.',
    '- 파일명이 비어 있는 일부 소리 이벤트는 생략하고, 파일명이 지정된 소리는 그대로 사용한다.',
    '', '개발 서버에서 [기술 연출 미리보기](http://localhost:5173/?effects=1)로 진영과 연출 종류를 선택할 수 있다.',
    '기술의 전투 규칙 구현 여부와 연출 등록 여부는 별개다.', ''
])
for file, labels in issues.items():
    report.append(f"- {file} — {', '.join(labels)}")
for title, entries in groups.items():
    report.extend(['', f'## {title} · {len(entries)}개', '', *['- ' + entry for entry in entries]])
(root / '연출_점검.md').write_text('\n'.join(report)+'\n', encoding='utf8')
