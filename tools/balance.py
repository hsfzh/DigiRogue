"""원자료의 ID와 진화 경로를 유지하면서 플레이용 분류, 공격 성향, 습득 시점을 맞춘다."""
from zlib import crc32

PHYSICAL, SPECIAL = "물리", "특수"

# 정규 기술 수가 20개 미만인 두 타입은 노말 공격기 중 소재가 어울리는 기술을 옮긴다.
RETYPED = {"바위": (70, 131, 431), "페어리": (3, 121, 245, 265)}
CATEGORY = {
    SPECIAL: (
        233, 395, 509, 794, 843, 878, 899,  # 격투
        131, 157, 317, 350, 439, 479, 591,  # 바위
        328, 614, 615, 616,  # 땅
        690, 731,  # 비행
        42, 141, 454, 806,  # 벌레
        662, 854,  # 고스트
        185, 621, 845, 897,  # 악
        443, 544, 677, 782,  # 강철
    ),
    PHYSICAL: (500, 840, 855, 888, 577, 605, 740),
}

# 개체별 무장과 전투 방식이 명확한 경우만 성향을 바꾼다. 명시하지 않은 종은 원래 배분을 유지한다.
PHYSICAL_NAMES = """
링스몬 티라노몬 데드메라몬 가이오몬 빅토리그레이몬 에이션트그레이몬
기자몬 가재드라몬 다이버몬 스콜피오몬 스콜피오몬(X항체) 피라니몬 넵튠몬
코쿠와몬 펄스몬 벌크몬 블리츠몬 라이노캅테리몬 뇌신몬 카즈치몬 저스티몬:블리츠암
수리몬 알볼몬 길리두몬 브라키몬 페탈드라몬 피스트몬
블루우가몬 프리지몬 가름몬 맘몬 블리자몬 다이노타이거몬
코스파이더몬 규우키몬 산티라몬 전갈몬 푸쿠몬
레나몬 도사몬 샤크라몬(X항체) 프록시마몬
매드레오몬 데크스도루그레몬 마타돌몬 스컬벌키몬 오보로몬 데크스도루고라몬 스컬맘몬
팅커몬 플롯트몬 엑스티라노몬 퍼펫몬 푸치몬 홀리엔젤몬
"""
SPECIAL_NAMES = """
보코몬 테리어몬 무스몬 시사몬 마쿠라몬 에테몬
스트라비몬 고릴라몬 아수라몬 안티라몬(데바) 라센몬 미라쥬가오가몬:버스트모드 반쵸릴리몬
샌드리자몬 그로트몬 쟈가몬 토우몬
모르포몬 아기벌몬 후디에몬 에오스몬(완전체) 자미엘몬 시바몬 타이런트캅테리몬
달팽이워매몬 웨즌감마몬 고그마몬 블래스트몬 에이션트스핑크스몬
마지라몬 메가드라몬 오메가샤우트몬 키메라몬 메기드라몬 황제드라몬:드래곤모드
임프몬 파스코몬 데블몬 블랙버드라몬 퍼블리몬 네오데블몬 루체몬:폴다운모드
마린데블몬 메탈그레이몬(바이러스종) 메피스몬 바알몬 펠레스몬 데스몬 데스몬(흑)
무르무크스몬 베리얼묘티스몬 케루비몬(악) 피에몬
벰몬 에스피몬 쟈자몬 코만드라몬 가르고몬 머큐레몬 메일버드라몬 스내치몬
하이코만드라몬 호버에스피몬 기가드라몬 디스트로몬 라이즈그레이몬 래피드몬
메가로그라우몬(황) 메탈그레이몬:알타라우스모드 메탈그레이몬(2010) 메탈그레이몬(백신종)
메탈콩알몬 메탈티라노몬 빅콩알몬 세피로트몬 슛몬 쟈자리히몬 카고드라몬 콩알몬
탱크드라몬 건드라몬 라그나몬 러스트티라노몬 매그너가루몬 매그너키드몬
메디벌듀크몬 메탈릭드라몬 세인트가르고몬 이지스드라몬
지드가루몬 카오스드라몬 캐논드라몬 파워드라몬
"""
MIXED_NAMES = """
앙고라몬 가트몬 디지타몬 킹에테몬
시드라몬 잠수몬 데블시드라몬 드라고몬 스플래시몬 테티스몬
텐타몬 번개드라몬 테슬라젤리몬 스사노오몬 펜리루가몬:타케미카즈치
팔몬 아르고몬 아야타라몬 로제몬 에이션트트로이몬
레키스몬 베오울프몬 크레세몬 에이션트가루몬
가오몬 레오몬 바우트몬 안티라몬 미라쥬가오가몬 아킬레우스몬
스파이더몬 아라크네몬 히드라몬
황금아르마몬 그라운드라몬 기가스몬
페가수스몬 가루다몬 윙드라몬 듀크몬:크림슨모드
도우몬 샤크라몬 쿠즈하몬 그레이스노바몬
스팅몬 다이노몬 아트라캅테리몬(레드) 헤라클레스캅테리몬
록몬 쥬드몬 스피노몬
그라우몬 지오그레이몬 카노바이스몬 시리우스몬 엑자몬
드라큐몬 스컬그레이몬 팬텀몬 아누비스몬
아구몬(흑) 그레이몬(청) 더스크몬 메탈가루몬(흑) 베르제브몬 오메가몬즈왈트 카오스듀크몬
루도몬 톱니몬 바리스타몬 샤우트몬X4 스타몬 실즈드라몬 메가로그라우몬
사이버드라몬(2010) 슈퍼스타몬 안드로몬 워가루몬:사지타리우스모드
듀크몬 듀크몬(X항체) 매그너몬 브리웨루드라몬 샤우트몬DX 샤우트몬x7 알파몬 오메가몬 황제드라몬:팔라딘모드
루나몬 쿠다몬 엔젤몬 치린몬 래피드몬(아머체) 홀리드라몬
"""

def tune_stats(rows):
    names = {f["name"].replace(" ", ""): f for f in rows}
    assigned = set()
    for ratio, group in [(0.57, PHYSICAL_NAMES), (0.43, SPECIAL_NAMES), (0.5, MIXED_NAMES)]:
        for name in group.split():
            if name in assigned:
                raise ValueError("성향 중복 " + name)
            assigned.add(name)
            stats = names[name]["base"]
            total = stats["attack"] + stats["spAttack"]
            if ratio == .5 and total % 2:
                stats["speed"] += 1
                total -= 1
            stats["attack"] = round(total * ratio)
            stats["spAttack"] = total - stats["attack"]


# 초반에는 준비 턴, 고정 피해, 반동, 필드·상태 의존 기술을 피한다.
OPENERS = {
    "노말": ((1, 33, 10, 98), (497, 496, 129)),
    "불꽃": ((488, 172), (52, 510)), "물": ((453, 857), (55, 145, 886)),
    "전기": ((729, 209), (84, 451, 351)), "풀": ((670, 785, 22), (72, 345)),
    "얼음": ((420, 423), (181, 196)), "격투": ((2, 183, 27), (410, 395)),
    "독": ((305, 342, 839), (51, 491, 499)), "땅": ((523, 125), (341, 426)),
    "비행": ((64, 17, 332), (16, 314)), "에스퍼": ((531,), (93, 60)),
    "벌레": ((210, 884, 565), (522, 318)), "바위": ((88, 709), (317, 479)),
    "드래곤": ((784, 525), (239, 225)), "고스트": ((425, 325, 310), (466, 844)),
    "악": ((44, 693, 372), (555, 185)), "강철": ((418, 232), (443, 429)),
    "페어리": ((577, 3), (574, 584)),
}
# 발동 조건이 까다롭거나 위력 표기와 실제 피해가 다른 기술은 기본 4종에 산입하지 않는다.
EXCLUDE = {12, 32, 90, 138, 165, 173, 206, 217, 237, 252, 264, 283, 311, 329,
           387, 389, 449, 485, 500, 515, 546, 562, 610, 660, 682, 686, 704, 718, 722,
           783, 798, 801, 805, 809, 851, 873, 892, 904, 906, 909, 918}


def insert_skill(table, target, mid):
    occupied = {x["level"] for x in table}
    level = min((n for n in range(6, 90) if n not in occupied),
                key=lambda n: (abs(n - target), n))
    table.append(dict(level=level, id=mid))


def tune_learn(f, moves):
    table = f["learn"]
    kind = f["type"]
    stats = f["base"]
    physical = stats["attack"] >= stats["spAttack"]
    special = stats["attack"] <= stats["spAttack"]
    seed = crc32(f["id"].encode())
    final = table[-1]["id"]
    taken = set()
    for index, (category, needed) in enumerate([(PHYSICAL, physical), (SPECIAL, special)]):
        if not needed:
            continue
        options = OPENERS[kind][index]
        for mid in options:
            if (moves[mid]["type"], moves[mid]["category"]) != (kind, category):
                raise ValueError((kind, mid))
        # 희귀 개체와 연구 보상의 마지막 기술은 그대로 남겨 둔다.
        options = [mid for mid in options if mid != final]
        if not options:
            options = [m["id"] for m in moves.values() if m["id"] != final and
                       m["type"] == kind and m["category"] == category and
                       35 <= m["power"] <= 75 and m["id"] not in EXCLUDE]
        starter = next((x for x in table if x["id"] in options), None)
        if not starter or starter["level"] > 5:
            # 네 칸을 유지하고 교체된 기술은 이후에 다시 배울 수 있게 한다.
            available = [x for x in reversed(table[:4]) if x["id"] not in taken
                         and moves[x["id"]]["category"] != "변화"]
            slot = next((x for x in available if moves[x["id"]]["type"] != kind), available[0])
            if starter:
                slot["id"], starter["id"] = starter["id"], slot["id"]
            else:
                insert_skill(table, 13 + index * 2, slot["id"])
                slot["id"] = options[seed % len(options)]
            starter = slot
        taken.add(starter["id"])

        known = {x["id"] for x in table}
        candidates = [m for m in moves.values() if m["type"] == kind and m["category"] == category
                      and m["id"] not in EXCLUDE and 0 < m["power"] <= 140]
        # 주력 기술은 입문기, 중위력, 고위력을 포함한다.
        def add(pool, level):
            choices = [m["id"] for m in pool if m["id"] not in known]
            if not choices:
                raise ValueError((kind, category, level))
            mid = choices[(seed + level) % len(choices)]
            insert_skill(table, level + index, mid)
            known.add(mid)

        for low, high, level in [(65, 85, 27), (90, 140, 58)]:
            pool = [m for m in candidates if low <= m["power"] <= high]
            if not any(m["id"] in known for m in pool):
                add(pool, level)
        for level in (41, 19, 72):
            if sum(m["id"] in known for m in candidates) >= 4:
                break
            add([m for m in candidates if 40 <= m["power"] <= (85 if level == 19 else 110)], level)
    table.sort(key=lambda x: x["level"])


def balance(species, skills):
    moves = {m["id"]: m for m in skills}
    for kind, ids in RETYPED.items():
        for mid in ids:
            moves[mid]["type"] = kind
    for category, ids in CATEGORY.items():
        for mid in ids:
            m = moves[mid]
            m["category"] = category
            defense = "특수방어" if category == SPECIAL else "방어"
            for previous in ("특수방어", "방어"):
                m["description"] = m["description"].replace("상대의 " + previous + "를 기준으로", "상대의 " + defense + "를 기준으로")
    # 공격·특수공격 재배분으로 기존 스타팅 비용까지 바뀌지 않게 한다.
    for f in species:
        peak = max(f["base"].values())
        f["starterCost"] = (2 + (peak >= 75), 4 + (peak >= 100), 6 + (peak >= 120),
                            8 + (peak >= 130) + (peak >= 155), 99)[f["stage"]]
    tune_stats(species)
    for f in species:
        if not f["boss"]:
            tune_learn(f, moves)
