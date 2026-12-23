"""전투에서 사용하는 기술별 판정 태그를 원본 데이터에서 추출한다."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
rows = json.loads((root / 'data/디지로그_기술_효과.json').read_text(encoding='utf8'))
tags = {}
for row in rows:
    for tag in row['효과처리'] + row['등록태그']:
        tags.setdefault(tag.removesuffix('Attr'), []).append(row['번호'])
keys = """HighCrit CritOnly StatusEffect Flinch MultiHit Confuse Recharge Trap Recoil HitHeal Protect
AlwaysHitMinimize OneHitKO IgnoreOpponentStatStages MissEffect SemiInvulnerable
반사 가능|비접촉|회복기|분신 무시|소리|방어 관통|중력 제한|접촉|가루|타격별 명중 판정""".splitlines()
selected = [*keys[0].split(), *keys[1].split(), *keys[2].split('|')]
data = {k:tags[k] for k in selected}
(root / 'src/battle/tags.json').write_text(json.dumps(data,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
