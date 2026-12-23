"""로컬 기획표와 검증된 기술 자료에서 게임용 데이터만 추출한다."""
import json
import sys
from validate_digilog import ROOT, dataset, read, table


def export():
    routes = dict(table("docs/digilog-route-analysis.md"))
    stats = dict(table("docs/디지로그_종별_데이터.md"))
    source = dataset("data/디지로그_종별_기술_습득표.json", "종ID")
    ids = {row[0]: key for key, row in routes.items()}
    plan = read("docs/디지로그_기획서.md")
    partners = {key: {} for key in routes}
    for line in plan.splitlines():
        if " | ↔ | " in line or " | → | " in line:
            a, direction, b, result = line.strip("| ").split(" | ")
            partners[ids[a]][ids[result]] = ids[b]
            if direction == "↔":
                partners[ids[b]][ids[result]] = ids[a]

    sections = read("docs/digilog-route-analysis.md").split('<a id="stage-')[1:]
    stages = {key: int(section[0]) for section in sections for key in routes if f"`{key}`" in section}
    stages["omegamon"] = 4  # 기획서 6.2의 별도 지정 초궁극체
    species = []
    for key, row in routes.items():
        entry = source[key]
        targets = row[3].split(" · ") if int(row[2]) else []
        species.append(dict(
            id=key, name=row[0], stage=stages[key], starter=stages[key] < 4, attribute=entry["속성"], type=entry["타입"],
            boss=entry["구분"] == "최종 보스",
            base=dict(zip(("hp", "attack", "defense", "spAttack", "spDefense", "speed"),
                          map(int, stats[key][6:12]), strict=True)),
            links=[dict(id=ids[t], partner=partners[key].get(ids[t])) for t in targets],
            learn=[dict(level=m["레벨"], id=m["번호"]) for m in entry["습득표"]]
        ))

    moves = [dict(id=m["번호"], name=m["기술"], type=m["타입"], category=m["분류"],
                  power=m["위력"], accuracy=m["명중"], priority=m["우선도"],
                  pp=m["PP"], chance=m["확률"], target=m["대상"], description=m["표시용설명안"])
             for m in dataset("data/디지로그_기술_효과.json", "번호").values()]
    chart = {}
    section = plan.split("#### 기술 타입 배율")[1].split("#### 피해 처리 순서")[0]
    for line in section.splitlines():
        if not line.startswith("| ") or line.startswith("| 기술 타입"):
            continue
        attack, *columns = line.strip("| ").split(" | ")
        chart[attack] = {t: multiplier for column, multiplier in zip(columns, (2, 0.5, 0), strict=True)
                         for t in column.split("·") if t != "—"}
    return dict(species=species, moves=moves, chart=chart, finalBoss="armagemon")


if __name__ == "__main__":
    path = ROOT / "data/game.json"
    content = json.dumps(export(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        if not path.exists() or path.read_text(encoding="utf8") != content:
            sys.exit("게임 데이터가 달라졌습니다. npm run content 명령으로 갱신하세요.")
    else:
        path.write_text(content, encoding="utf8")
