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


# PokeAPI 전국도감 1~1025 기본형의 총합 구간별 변동계수 10~90 백분위.
# 양 끝은 극단적인 수치를 피하도록 제한한다.
SPREAD = [
    [.09,.135,.177,.206,.229,.260,.288,.337,.394,.467,.49],
    [.09,.137,.176,.201,.225,.248,.270,.300,.351,.424,.47],
    [.09,.153,.195,.216,.236,.253,.281,.300,.338,.407,.46],
    [.09,.139,.157,.168,.184,.211,.225,.244,.308,.417,.44],
]


# 원자료의 유형과 도감 설정을 바탕으로 지정한 내구형. 같은 계열이라도 무장과 역할이 다르면 구분한다.
# 방패 계열, 갑각·등껍질, 암석·중장갑
ARMOR = set("""
루도몬 티아루도몬 라이지루도몬 브리웨루드라몬 아르마몬 황금아르마몬 쉘몬
모노크로몬 토타몬 쥬드몬 디지타몬 고그마몬 록몬 메탈에테몬 블래스트몬
헤비레오몬 매그너몬 타이런트캅테리몬 트리케라몬
""".split())
# 성광·치유, 주술·결계, 영체·환상, 반사와 봉인
WARD = set("""
럭스몬 쿠다몬 모르포몬 플롯트몬 파닥몬 루나몬 팅커몬
가트몬 엔젤몬 피드몬 네페르티몬 페가수스몬 시사몬 구미호몬 요우코몬
위자몬 후디에몬 고스몬 머큐레몬 레파몬 라나몬 아이스데블몬 페어리몬
레키스몬 데블몬 도베르몬 진바앙고라몬 웬디몬 시드라몬
세피로트몬 와이즈몬 홀리엔젤몬 엔젤우몬 아르케엔젤몬 도사몬 도우몬
테티스몬 릴리몬 라일라몬 세이렌몬 인어몬 크레세몬 오보로몬 팬텀몬
안티라몬 안티라몬(데바) 미이라몬 묘티스몬 에오스몬(완전체) 메피스몬
토우몬 마쿠라몬 비가라몬 네오데블몬 치린몬 피콜몬 펠레스몬
세라피몬 마린엔젤몬 케루비몬(선) 케루비몬(악) 에이션트와이즈몬 샤카몬
쿠즈하몬 쿠즈하몬:무녀모드 샤크라몬 샤크라몬:무녀모드 아누비스몬 파라오몬
홀리드라몬 페닉스몬 에이션트머메이몬 안피몬 로터스몬 디아나몬 로제몬
라플레시몬 에이션트스핑크스몬 헥세블라우몬 미타마몬 플레시오몬
""".split())


def guard_shape(shape, name):
    name = name.replace(" ", "")
    if name not in ARMOR and name not in WARD:
        return
    axis = 2 if name in ARMOR else 4
    # 지키는 능력과 HP에 투자하고 기동력에 비용을 둔다. 주력 공격의 분류는 보존한다.
    shape[5] = min(shape[5]-.12, .10)
    shape[0] = max(.04, min(.22,shape[0]+.09))
    shape[axis] = max(.36,shape[axis]+.16,max(shape)+.09)

def specialize(species, moves, source):
    from statistics import pstdev
    from collections import defaultdict
    groups = defaultdict(list)
    unknown = (ARMOR | WARD) - {f["name"].replace(" ", "") for f in species}
    if unknown or ARMOR & WARD:
        raise ValueError(("내구형 지정 오류", unknown, ARMOR & WARD))
    for f in species:
        if f["boss"]:
            continue
        base = f["base"]
        total = sum(base.values())
        mean = total / 6
        # 원전 필살기의 실제 게임 분류를 우선하고 자속, 위력, 초반 습득기를 반영한다.
        weight = [0., 0.]
        signature = [0., 0.]
        for entry in source[f["id"]]["습득표"]:
            m = moves[entry["번호"]]
            if m["category"] == "변화":
                continue
            i = int(m["category"] == SPECIAL)
            value = min(130, max(40, m["power"])) / 80
            if m["type"] == f["type"]:
                value *= 1.5
            weight[i] += value * (1.2 if entry["레벨"] <= 5 else 1)
            if entry["선정근거"] == "필살기":
                signature[i] += value
        def bias(pair):
            return (pair[0]-pair[1]) / max(.01, sum(pair))
        style = (base["attack"]-base["spAttack"]) / mean
        lean = .48 * style + .52 * bias(weight)
        if any(signature):
            lean = .72 * bias(signature) + .28 * lean
        # 양쪽에 필살기가 있으면 부공격도 실용적인 범위에 남긴다.
        if all(signature):
            lean *= .55
        if abs(lean) < .14:
            lean = 0
        shape = [v/mean-1 for v in base.values()]
        center = (shape[1]+shape[3])/2
        gap = 0 if not lean else (.08 + .24 * abs(lean)) * (1 if lean > 0 else -1)
        shape[1], shape[3] = center+gap, center-gap
        # 기존의 기동형과 체력형이 공격력 분화에 묻히지 않게 한다.
        kit = [moves[t["id"]] for t in f["learn"]]
        sustain = any("회복" in m["description"] and m["category"]=="변화" for m in kit)
        quick = any(m["priority"]>0 and m["category"]!="변화" for m in kit)
        if shape[0] >= 0:
            shape[0] *= 1.3
            if sustain:
                shape[0] += .075
        if shape[5] >= 0:
            shape[5] *= 1.45
            if quick:
                shape[5] += .075
        guard_shape(shape, f["name"])
        offset = sum(shape)/6
        shape = [x-offset for x in shape]
        bucket = sum(total >= n for n in (370,480,570))
        groups[bucket].append((pstdev(shape), f["id"], shape, base, total))
    for bucket, rows in groups.items():
        curve = SPREAD[bucket]
        for rank, (spread, key, shape, base, total) in enumerate(sorted(rows)):
            pos = (rank+.5)*10/len(rows)
            k = int(pos)
            target = curve[k]+(curve[k+1]-curve[k])*(pos-k)
            mean = total / 6
            # 도합을 보존하면서 상한과 하한을 벗어난 부분은 다른 능력치로 배분한다.
            raw = [mean*(1+x*target/max(.001,spread)) for x in shape]
            lo, hi = round(mean*.32), min(180,round(mean*2.05))
            def clamp(x):
                return max(lo,min(hi,x))
            values = [clamp(round(x)) for x in raw]
            while sum(values) != total:
                step = 1 if sum(values)<total else -1
                choices = [i for i in range(6) if (i not in (1,3) or shape[1]!=shape[3])
                           and lo <= values[i]+step <= hi]
                values[max(choices,key=lambda i: step*(raw[i]-values[i]))] += step
            if sum(values) != total or not lo <= min(values) <= max(values) <= hi:
                raise ValueError(("종족값 범위", key, values))
            base.update(zip(base,values))


# 게임용 부속성. 공식 속성과 카드 원자료는 보존한다.
PARTNER_TYPES = {
    # 성장기
    "monodramon": "격투", "ryudamon": "격투", "gumdramon": "격투",
    "vorvomon": "바위", "gazimon": "독", "espimon": "고스트",
    "jazamon": "비행", "ukkomon": "에스퍼", "lunamon": "물",
    "angoramon": "에스퍼", "sangomon": "바위",
    # 성숙기
    "mercuremon": "에스퍼", "filmon": "전기", "starmon": "에스퍼",
    "damemon": "독", "snatchmon": "독", "ballistamon": "전기",
    "shoutmon-x4": "노말", "hoverespimon": "고스트", "duskmon": "고스트",
    "wendimon": "격투", "publimon": "에스퍼", "porcupamon": "독",
    "saberdramon": "고스트", "deltamon": "전기", "darktyranomon": "땅",
    "strikedramon": "격투", "coredramon-green": "땅", "shellmon": "바위",
    "gesomon": "독", "ebidramon": "벌레", "lavorvomon": "바위",
    "youkomon": "에스퍼", "kyubimon": "고스트", "tyranomon": "땅",
    "pegasmon": "페어리", "fairimon": "페어리", "tailmon": "페어리",
    # 완전체
    "kumbhiramon": "페어리", "sephirothmon": "에스퍼", "superstarmon": "에스퍼",
    "pajiramon": "에스퍼", "loaderleomon": "땅", "locomon": "땅",
    "tankdramon": "땅", "caturamon": "바위", "rebellimon": "바위",
    "shootmon": "노말", "bigmamemon": "노말", "mamemon": "노말",
    "stiffilmon": "격투", "jaegerdorulumon": "격투", "atlurballistamon": "전기",
    "rapidmon": "전기", "rizegreymon": "불꽃", "megalogrowmon-orange": "불꽃",
    "giromon": "전기", "kongoumon": "벌레", "metallifekuwagamon": "벌레",
    "valvemon": "땅", "gigadramon": "독", "lamortmon": "격투",
    "darksuperstarmon": "에스퍼", "bastemon": "에스퍼", "lucemon-falldown-mode": "페어리",
    "marindevimon": "독", "raihimon": "격투", "fumamon": "고스트",
    "kaiserleomon": "전기", "anomalocarimon": "바위", "gusokumon": "벌레",
    "sirenmon": "노말", "omegashoutmon": "노말", "mastertyranomon": "땅",
    # 초궁극체: 왕룡검, 성검의 정화, 검과 방패의 근접전, 태양, 소멸의 안개
    "alphamon-ouryuken": "드래곤", "imperialdramon-paladin-mode": "페어리",
    "ragnalordmon": "격투", "gracenovamon": "불꽃", "proximamon": "고스트",
    # 지각 변동, 굴착 장비, 육중한 돌진과 고대 광물
    "ultimatebrachiomon": "땅", "heavyleomon": "땅", "grandlocomon": "땅",
    "dinorexmon": "땅", "ancientvolcamon": "바위", "granddracumon": "바위",
    "cannondramon": "바위",
    # 수중 포격, 해상 전투와 냉기 무장
    "aegisdramon": "물", "gigaseadramon": "물", "cthyllamon": "물",
    "metalgarurumon-black": "얼음", "zdgarurumon": "얼음",
    # 탄환, 음파, 전자포와 공중 기동
    "magnakidmon": "노말", "gundramon": "노말", "metaletemon": "노말",
    "shoutmon-dx": "노말", "zekegreymon": "전기", "cherubimon-vice": "전기",
    "rusttyranomon": "전기", "magnagarurumon": "비행", "brigadramon": "비행",
    # 독성 물질, 망령, 환술, 식물
    "devitamamon": "독", "donedevimon": "독", "platinumnumemon": "독",
    "deathmon": "고스트", "arcturusmon": "고스트", "piemon": "에스퍼", "plutomon": "에스퍼",
    "lotusmon": "풀", "noblepumpmon": "풀",
    # 근접전과 성스러운 에너지
    "shroudmon": "격투", "justimon-critical-arm": "격투",
    "lordknightmon": "페어리", "magnamon": "페어리",
    "shoutmon-x7": "불꽃",
}


# 초궁극체의 공격·특수공격 사이에서만 이동하는 값. 양수는 물리, 음수는 특수 우세.
ULTIMATE_ATTACK_SHIFT = {
    "ragnalordmon": 27, "examon": 25, "omegamon-zwart": 18,
    "tyrantkabuterimon": 22, "gracenovamon": -27,
}


def balance(species, skills, source):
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
    # 기존 초반 자속기와 습득 순서를 먼저 확보한 뒤 새 공격 성향에서 부족한 기술을 보완한다.
    for f in species:
        if not f["boss"]:
            tune_learn(f, moves)
    specialize(species, moves, source)
    for f in species:
        if not f["boss"]:
            tune_learn(f, moves)
    # 기존 종족값과 습득 기술을 확정한 뒤 새 자속 공격기만 보완한다.
    for f in species:
        if f["id"] in PARTNER_TYPES:
            f["type"] = PARTNER_TYPES[f["id"]]
            tune_learn(f, moves)
    # 양쪽 공격 분류의 습득 기술은 모두 유지한다.
    for f in species:
        if f["stage"] == 4 and f["id"] in ULTIMATE_ATTACK_SHIFT:
            shift = ULTIMATE_ATTACK_SHIFT[f["id"]]
            f["base"]["attack"] += shift
            f["base"]["spAttack"] -= shift
    refine_learnsets(species, moves, source)


# 주력 자속기와 보조 타점을 조정한다. 원전 필살기, 시작 네 칸, 연구 보상,
# 다른 종이 배우지 않는 기술은 교체 대상에서 제외한다.
COVERAGE = {
    "노말": ("격투", "악"), "불꽃": ("땅", "바위"), "물": ("얼음", "풀"),
    "전기": ("얼음", "강철"), "풀": ("독", "땅"), "얼음": ("물", "땅"),
    "격투": ("바위", "악"), "독": ("악", "땅"), "땅": ("바위", "얼음"),
    "비행": ("격투", "땅"), "에스퍼": ("페어리", "격투"), "벌레": ("비행", "악"),
    "바위": ("땅", "격투"), "드래곤": ("불꽃", "강철"), "고스트": ("독", "페어리"),
    "악": ("독", "강철"), "강철": ("땅", "전기"), "페어리": ("에스퍼", "불꽃"),
}


def refine_learnsets(species, moves, source):
    from collections import Counter
    uses = Counter(x["id"] for f in species for x in f["learn"])
    pool = [m for m in moves.values() if m["id"] not in EXCLUDE
            and m["category"] in (PHYSICAL, SPECIAL) and 35 <= m["power"] <= 130]
    for f in species:
        table, kind, stats = f["learn"], f["type"], f["base"]
        final = table[-1]["id"]
        seed = crc32(f["id"].encode())
        diff = stats["attack"] - stats["spAttack"]
        styles = [PHYSICAL] if diff > 0 else [SPECIAL] if diff < 0 else [PHYSICAL, SPECIAL]
        protected = {t["번호"] for t in source[f["id"]]["습득표"] if t["선정근거"] == "필살기"}
        protected.update(t["id"] for t in table[:4] + table[-1:])
        known = {t["id"] for t in table}

        def attack(m):
            return m["category"] in (PHYSICAL, SPECIAL) and m["id"] != 165

        def primary(m):
            return m["type"] == kind and m["category"] in styles and m["power"] > 0 and m["id"] not in EXCLUDE

        def choose(types, categories, target, low=40, high=120):
            options = [m for m in pool if m["type"] in types and m["category"] in categories
                       and m["id"] not in known and low <= m["power"] <= high]
            return min(options, key=lambda m: (abs(m["power"]-target),
                       crc32(str(m["id"]).encode(), seed)), default=None)

        def assign(entry, skill, level):
            if entry:
                uses[entry["id"]] -= 1
                known.remove(entry["id"])
                entry["id"] = skill
            else:
                insert_skill(table, level, skill)
            known.add(skill)
            uses[skill] += 1

        # 주력기 위력 구간을 확보하고 과도하게 늦은 기술을 앞당긴다.
        for low, high, start, end in [(60, 79, 10, 20), (80, 95, 25, 40), (90, 110, 45, 60)]:
            present = [x for x in table if start <= x["level"] <= end and primary(moves[x["id"]])
                       and low <= moves[x["id"]]["power"] <= high]
            if present:
                protected.add(present[0]["id"])
                continue
            candidates = [x for x in table if x["level"] > end and x["id"] != final
                          and primary(moves[x["id"]]) and low <= moves[x["id"]]["power"] <= high]
            target = start + seed % (end-start+1)
            if candidates:
                entry = min(candidates, key=lambda x:x["level"])
                protected.add(entry["id"])
                table.remove(entry)
                insert_skill(table, target, entry["id"])
            else:
                skill = choose([kind], styles, (low+high)//2, low, high)
                if not skill and not any(x["level"] <= end and primary(moves[x["id"]])
                                         and moves[x["id"]]["power"] >= low for x in table):
                    skill = choose([kind], styles, high, low, min(130, high+20))
                if skill:
                    protected.add(skill["id"])
                    assign(None, skill["id"], target)
            table.sort(key=lambda x:x["level"])

        # 후반에는 고위력기 또는 기존 주력기 중 강한 한 가지를 남긴다.
        late = [x for x in table if x["level"] >= 65 and primary(moves[x["id"]])
                and moves[x["id"]]["power"] >= 80]
        if late:
            protected.add(late[-1]["id"])
        else:
            target = 66 + seed % 15
            skill = choose([kind], styles, 110, 80, 130)
            if skill:
                protected.add(skill["id"])
                assign(None, skill["id"], target)
            else:
                spare = [x for x in table if x["id"] not in protected and primary(moves[x["id"]])
                         and moves[x["id"]]["power"] >= 80]
                if spare:
                    entry = max(spare, key=lambda x:moves[x["id"]]["power"])
                    protected.add(entry["id"])
                    table.remove(entry)
                    insert_skill(table, target, entry["id"])
        table.sort(key=lambda x:x["level"])

        # 같은 타입에 공격기가 몰리면 약점을 보완하고, 반대 성향의 중복기는 주력기로 바꾼다.
        for _ in range(12):
            attacks = [x for x in table if attack(moves[x["id"]])]
            counts = Counter(moves[x["id"]]["type"] for x in attacks)
            own = counts[kind]
            main = sum(moves[x["id"]]["category"] in styles for x in attacks if moves[x["id"]]["type"] == kind)
            categories = Counter(moves[x["id"]]["category"] for x in attacks if primary(moves[x["id"]]))
            missing = min(styles, key=lambda c: categories[c])
            other = max(v for k, v in counts.items() if k != kind) if len(counts)>1 else 0
            need = own*10 < len(attacks)*4 or other > own or categories[missing] < 4
            skew = main*10 < own*7
            if not need and not skew and own*100 <= len(attacks)*55:
                break
            coverage = not need and own*100 > len(attacks)*55
            candidates = []
            for x in attacks:
                mid = x["id"]
                m = moves[mid]
                if mid in protected or uses[mid] <= 1:
                    continue
                if coverage or (skew and not need):
                    if skew and m["category"] in styles:
                        continue
                    if m["type"] != kind or (primary(m) and categories[m["category"]] <= 4):
                        continue
                elif m["type"] == kind:
                    continue
                candidates.append(x)
            slot = max(candidates, key=lambda x: (counts[moves[x["id"]]["type"]],
                       moves[x["id"]]["category"] not in styles, x["level"]), default=None)
            level = slot["level"] if slot else 35
            types = COVERAGE[kind] if coverage else [kind]
            target = min(110, 50+level)
            skill = choose(types, [missing], target, 35, min(130, target+20))
            if not skill and need and main*10 >= (own+1)*7:
                skill = choose(types, [PHYSICAL, SPECIAL], target, 35, 130)
            if not skill and slot and (need or skew) and not coverage:
                # 기술 풀이 작은 속성은 중복 타점만 줄인다.
                table.remove(slot)
                known.remove(slot["id"])
                uses[slot["id"]] -= 1
                continue
            if not skill:
                break
            if coverage and slot and (own-1)*10 < len(attacks)*4:
                slot = None
            if not slot and coverage:
                level = 45 + (seed + len(table)*13) % 34
            assign(slot, skill["id"], level)

        # 특화형은 공격 성향과 타입에 맞는 강화기를, 물리·쌍두 드래곤은 용의 춤을 배운다.
        buff = None
        if kind == "드래곤" and diff >= 0:
            buff = 349
        elif diff > 0 and not known.intersection({14, 336, 339, 349, 468, 526}):
            if kind in ("강철", "벌레", "비행", "악", "풀"):
                buff = 14
            elif kind in ("격투", "바위", "땅"):
                buff = 339
        elif diff < 0 and not known.intersection({347, 417, 483, 526}):
            if kind in ("악", "고스트", "독"):
                buff = 417
            elif kind in ("에스퍼", "페어리", "드래곤"):
                buff = 347
            elif kind == "벌레":
                buff = 483
        if buff and buff not in known:
            assign(None, buff, 30 + seed % 16)
        table.sort(key=lambda x:x["level"])
