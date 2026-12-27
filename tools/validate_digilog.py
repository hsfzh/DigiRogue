"""DigiRogue 폴더에서 python tools/validate_digilog.py 로 실행한다."""
import json
import re
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return (ROOT / name).read_text(encoding="utf-8-sig")


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def dataset(name, key):
    rows = json.loads(read(name))
    result = {x[key]: x for x in rows}
    require(len(result) == len(rows), f"{name} 중복 ID")
    return result


def table(name):
    for line in read(name).split("## 부록")[0].splitlines():
        cells = [cell.strip() for cell in line.strip("|").split("|")]
        if len(cells) > 2 and cells[1].startswith(chr(96)):
            yield cells[1].strip(chr(96)), cells


def check_subject(d):
    """단일 주체로 명시한 문장의 반대편 지시를 잡는다. 반동·양측 효과는 별도 검증한다."""
    i = d["번호"]
    text = d["원본효과"]
    target = d["대상"]
    if target in {"자신", "자신과 아군", "자신 또는 인접 아군"}:
        require(not re.match(r"상대(?:의 |에게 )(?:공격|방어|특공|특방|스피드|명중|회피|독|잠듦|화상|마비)", text),
                f"{i} 대상 {target}과 효과 주체 불일치")
    if target in {"인접한 한 마리", "인접한 적", "인접한 적 전체"} and d["분류"] == "변화":
        require(not re.fullmatch(r"자신의 [가-힣·]+ [0-9]+단계 (상승|하락)", text), f"{i} 자기 변화 대상 확인")
    if i == 336:
        require(target == "자신과 아군" and text == "자신과 전장 아군의 공격 1단계 상승"
                and "자신의 공격을 1단계" in d["표시용설명안"], "336번은 자기 진영 공격 +1")


def main():
    species = dataset("data/디지로그_종별_기술_습득표.json", "종ID")
    moves = dataset("data/디지로그_기술_효과.json", "번호")
    names = dataset("data/디지로그_기술명.json", "번호")
    anim = dataset("assets/effects/기술별_연결.json", "번호")
    stats = dict(table("docs/디지로그_종별_데이터.md"))
    routes = dict(table("docs/digilog-route-analysis.md"))
    sprite_dir = ROOT / "assets" / "digimon"
    for name in ("forest", "meadow", "night"):
        with (ROOT / "assets" / "backgrounds" / (name + ".png")).open("rb") as fp:
            require(fp.read(8) == bytes.fromhex("89504e470d0a1a0a"), f"{name} 배경 오류")
    effect_dir = ROOT / "assets" / "effects"
    animations = json.loads(read("assets/effects/연출별_파일.json"))
    required = set(animations)
    for entry in animations.values():
        required.update(entry["보유"])
    for name in sorted(required):
        require((effect_dir / name).is_file(), f"연출 파일 누락 {name}")
    folders = {p.name for p in sprite_dir.iterdir() if p.is_dir()}
    forms = dataset("data/extraForms.json", "id")
    require(not forms.keys() & species.keys(), "추가 폼 ID 중복")
    require(species.keys() == stats.keys() == routes.keys() and folders == species.keys() | forms.keys(), "종 ID 집합 불일치")
    require(len(moves) == 824 and moves.keys() == anim.keys() == names.keys(), "기술 번호 불일치")
    html = read("previews/디지로그_종별_기술_습득표.html")

    def embedded(key):
        return json.JSONDecoder().raw_decode(html.split("const " + key + "=", 1)[1])[0]

    require(embedded("db") == list(species.values()), "검색표와 습득표 불일치")
    effects, pp = embedded("moveEffects"), embedded("maxPP")
    doc = read("docs/디지로그_기술_효과.md")
    lines = {int(m[1]): m[0] for m in re.finditer(r"^\| \[(\d+)\].*$", doc, re.M)}
    for i, d in moves.items():
        require(all(d[k] == anim[i][k] for k in ("기술", "원본ID", "분류", "타입", "대상", "PP")), f"{i} 연결 불일치")
        require(d["기술"] == names[i]["기술명"] and pp[str(i)] == d["PP"] > 0, f"{i} 이름 또는 PP 불일치")
        require(d["원본효과"] in lines[i] and effects[str(i)] == [d[k] for k in
                ("원본효과", "조정안", "원본주의", "등록위치", "기존기술명")], f"{i} 효과 문서 불일치")
        check_subject(d)

    lookup = {v[0]: k for k, v in routes.items()}
    require(len(lookup) == len(routes), "진화 결과 이름 중복")
    edges = {}
    for k, row in routes.items():
        edges[k] = {lookup[v] for v in row[3].split(" · ")} if int(row[2]) else set()
        require(len(edges[k]) == int(row[2]) and "armagemon" not in edges[k], f"{k} 후보 오류")
    require(edges["plotmon"] == {"tailmon", "nefertimon"} and edges["gomamon"] == {"ikkakumon"}, "신규 진화 경로 오류")
    require(edges["nefertimon"] == {"angewomon", "tyilinmon", "mihiramon"}, "네페르티몬 완전체 후보 오류")
    for k, form in forms.items():
        require(form["from"] in edges and form["name"] not in lookup, f"{k} 진화 경로 오류")
        lookup[form["name"]] = k
        edges[form["from"]].add(k)
        edges[k] = set()
        levels, skills = zip(*form["learn"])
        require(list(levels[:4]) == [1,1,3,5] and sorted(levels) == list(levels) and levels[-1] <= 100,
                f"{k} 레벨 순서")
        require(len(set(skills)) == len(skills) and set(skills) <= moves.keys(), f"{k} 습득 기술 오류")
        require(sum(form["base"].values()) in (736, 748), f"{k} 초궁극체 능력치 오류")
    for k in folders:
        for file in ("idle_01", "idle_02", "secret"):
            with (sprite_dir / k / (file + ".png")).open("rb") as fp:
                head = fp.read(24)
            require(head[:8] == bytes.fromhex("89504e470d0a1a0a") and struct.unpack(">II",head[16:]) == (72,72), f"{k} 도트 오류")
    for k, d in species.items():
        row = stats[k]
        require(row[4:6] == [d["속성"], d["타입"]] and sum(map(int, row[6:12])) == int(row[12]), f"{k} 능력치 오류")
        ms = d["습득표"]
        levels = [m["레벨"] for m in ms]
        require(levels[:4] == [1,1,3,5] and levels == sorted(levels) and levels[-1] <= 100, f"{k} 레벨 순서")
        require(len(ms) == len({m["번호"] for m in ms}), f"{k} 중복 기술")
        for m in ms:
            move = moves[m["번호"]]
            require([m["기술ID"], m["기술명"], m["기술타입"], m["분류"]] ==
                    [move["원본ID"], move["기술"], move["타입"], move["분류"]], f"{k} 습득 기술 불일치")
        for level in range(1,101):
            slots = [m for m in ms if m["레벨"] <= level][-4:]
            require(any(m["기술타입"] == d["타입"] and m["분류"] != "변화" for m in slots),
                    f"{k} 레벨 {level} 대표 공격기 없음")

    parts = read("docs/digilog-route-analysis.md").split('<a id="stage-')
    valid = {k for k,d in species.items() if d["구분"] != "최종 보스"}
    valid.update(forms)
    starts = {k for k in valid if chr(96)+k+chr(96) in parts[1]}
    joins = []
    for line in read("docs/디지로그_기획서.md").splitlines():
        if " | ↔ | " not in line and " | → | " not in line:
            continue
        a, way, b, c = line.strip("| ").split(" | ")
        joins.append((lookup[a], lookup[b], lookup[c]))
        if way == "↔":
            joins.append((lookup[b], lookup[a], lookup[c]))
    count = sum(map(len,edges.values()))
    for a,b,c in joins:
        require(c in edges[a], f"{a} 조그레스 연결 오류")
        edges[a].discard(c)
    reach = starts.copy()
    while True:
        new = set().union(*(edges[k] for k in reach))
        new.update(c for a,b,c in joins if a in reach and b in reach)
        new = (new & valid) - reach
        if not new:
            break
        reach.update(new)
    require(valid == reach, f"도달 불가 종 변경 {valid - reach}")
    require({m["번호"] for k in reach & species.keys() for m in species[k]["습득표"]} == moves.keys(), "수집 가능한 종의 기술 누락")
    print(f"검증 통과 · {len(folders)}종 · 진화 {count}개 · 성장기 {len(starts)}종 · 획득 경로 {len(reach)}종")
    print(f"기술 {len(moves)}개 · 습득 {sum(len(d['습득표']) for d in species.values()) + sum(len(f['learn']) for f in forms.values())}건")


if __name__ == "__main__":
    main()
