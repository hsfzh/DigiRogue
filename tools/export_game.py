"""로컬 기획표와 검증된 기술 자료에서 게임용 데이터만 추출한다."""
import json
import sys
import re
from balance import balance
from validate_digilog import ROOT, dataset, read, table


# 원자료는 출처 대조용으로 보존한다. 고유 필살기를 제외하고 행동, 효과, 타입을 쉽게 알 수 있는 이름을 우선한다.
PREFERRED = set(map(int, """
1 2 3 4 5 7 8 9 10 11 12 13 14 15 16 17 18 19 20 22 23 24 25 26 27 28 29 30 31 32 33 34 36 38 39 40 42 43 44 45 46 47 48 50 51
54 55 56 57 59 61 62 64 65 67 68 69 70 71 72 73 74 75 76 77 78 79 81 82 83 84 85 86 87 88 89 90 91 92 93 94 97 98 99 100
102 103 104 105 106 107 108 109 110 111 112 113 114 115 116 118 119 120 122 124 127 128 129 130 131 132 133 136 137 138 139 141 143 144 147 148 150 151 152 153 154 156 157 161 163 164 165 166 167 168 169 170 171 173 174 177 179 180 181 182 183 184 187 188 189 191 192 193 194 195 196 197 199 200
201 202 203 205 206 207 210 211 212 214 219 220 221 223 224 225 226 227 228 229 231 232 233 234 235 236 238 239 240 241 242 243 245 246 247 248 249 250 252 254 257 258 261 263 264 268 269 273 275 276 279 280 281 282 283 284 286 288 290 291 293 297 299 301 303 304 305 307 308 309 311 313 314 315 317 318 319 320 323 325 328 329 330 331 332 333 334 337 339 340 344 345 347 348 349 350 351 352 353 355 356 360 361 366 369 370 371 376 377 381 383 389 390 392 393 394 396 398 399
400 401 402 403 404 406 407 409 410 411 412 414 416 417 418 419 420 421 422 423 424 425 432 433 435 436 437 439 442 444 446 447 452 453 454 455 456 457 459 460 461 464 467 468 469 473 474 477 479 482 483 485 486 488 490 492 499 501 503 504 505 508 510 513 515 517 521 523 524 525 526 528 530 533 534 542 546 548 549 551 552 556 558 559 564 565 566 572 573 574 575 577 580 581 584 585 586 588 594 595 596 598
601 604 605 611 613 617 618 619 620 662 665 668 669 675 678 680 682 691 692 694 706 709 712 717 718 742 748 751 776 780 784 791 799 800 803 807 810 812 813 814 817 818 820 821 822 823 831 837 843 846 847 848 849 853 857 861 863 864 865 867 870 872 874 880 882 883 884 886 888 889 891 894 895 905 911 916 918
""".split()))
SPACED = {82:"용의 분노", 113:"빛의 장막", 195:"멸망의 노래", 225:"용의 숨결", 349:"용의 춤", 406:"용의 파동", 459:"시간의 포효", 483:"나비 춤", 837:"승리의 춤"}

KO = "한 번에 상대를 기절시킨다. 자신보다 레벨이 높은 상대와 보스에게는 통하지 않는다."
ROLL = "최대 5턴 연속으로 공격한다. 명중할 때마다 위력이 2배가 되며 빗나가면 멈춘다."
TYPE = "자신과 같은 타입으로 공격한다. 무속성이면 기술 본래의 타입을 쓴다."
SPIKES = "다음 턴이 끝나거나 상대가 교체될 때 한 번, 땅에 닿은 상대에게 최대 HP의 ⅛ 피해를 준다."
ROCK = "다음 턴이 끝나거나 상대가 교체될 때 한 번, 최대 HP의 ⅛에 바위 상성을 곱한 피해를 준다."
LOCK = "다음 턴이 끝날 때까지 양쪽 모두 교체하거나 스피드를 올릴 수 없다."
TEXT = {
    118:"무작위로 기술 하나를 사용한다.", 156:"HP를 전부 회복하고 잠든다.",
    168:"30% 확률로 상대의 열매를 빼앗는다. 이미 열매를 지니고 있으면 빼앗지 못한다.",
    343:"30% 확률로 상대의 열매를 빼앗는다. 이미 열매를 지니고 있으면 빼앗지 못한다.",
    214:"잠든 동안 자신이 아는 다른 기술 하나를 무작위로 사용한다.",
    282:"상대가 열매를 지녔다면 위력이 1.5배가 되고 열매 하나를 떨어뜨린다.",
    365:"상대가 장착한 열매 하나를 빼앗아 먹는다.", 450:"상대가 장착한 열매 하나를 빼앗아 먹는다.",
    481:"상대에게 불꽃을 튀겨 공격한다.", 510:"상대가 장착한 열매 하나를 태워 없앤다.",
    512:"장착한 열매가 없으면 위력이 2배, 있으면 1.8배가 된다.",
    562:"열매를 먹은 후에만 사용할 수 있다.", 567:"상대에게 고스트 타입을 추가한다.", 571:"상대에게 풀 타입을 추가한다.",
    747:"장착한 열매 하나를 먹고 방어를 2단계 올린다.", 752:"양쪽이 각자 장착한 열매 하나를 먹는다.",
    854:"이번 전투에서 기절한 동료 한 마리당 위력이 50씩 오른다.",

    6:"명중하면 이번 층의 기본 보수가 20% 늘어난다. 보수 보너스는 가장 큰 하나만 받는다.",
    12:KO, 32:KO, 90:KO+" 땅속의 상대도 맞힐 수 있다.", 329:KO+" 얼음 타입에게는 효과가 없다.",
    57:"잠수 중인 상대에게는 위력이 2배가 된다.", 59:"10% 확률로 얼린다. 눈이나 싸라기눈이 내리면 반드시 명중한다.",
    86:"전기가 통하는 상대를 마비시킨다.", 113:"5턴 동안 받는 특수 공격 피해를 절반으로 줄인다.",
    115:"5턴 동안 받는 물리 공격 피해를 절반으로 줄인다.",
    144:"교체할 때까지 상대의 HP를 제외한 능력치와 타입, 기술을 복사한다.",
    150:"제자리에서 뛰어오른다. 아무 효과도 없다.", 166:"상대가 마지막으로 사용한 기술을 복사해 이번 도전에서 쓸 수 있다.",
    191:SPIKES, 194:"다음 행동 전에 상대의 공격으로 기절하면 상대도 기절한다. 보스에게는 통하지 않는다.",
    195:"3턴 뒤 양쪽 모두 기절한다. 교체하면 벗어난다. 보스전에서는 쓸 수 없다.",
    205:ROLL, 301:ROLL, 208:"자신의 최대 HP의 절반을 회복한다.",
    213:"2턴 동안 상대를 매혹해 매 행동마다 25% 확률로 움직이지 못하게 한다.",
    215:"파티 전체의 상태 이상을 치료한다.", 312:"파티 전체의 상태 이상을 치료한다.",
    220:"양쪽의 현재 HP를 더해 절반씩 나눈다. 보스전에서는 쓸 수 없다.",
    267:"지형에 따라 전기, 풀, 페어리, 에스퍼 타입의 공격을 한다. 지형이 없으면 노말 타입으로 공격한다.",
    274:"대기 중인 동료의 기술 하나를 무작위로 사용한다.",
    283:"상대의 HP가 더 많으면 자신의 현재 HP까지 깎는다. 보스에게는 통하지 않는다.",
    291:"물속에 숨어 대부분의 공격을 피하고 다음 턴에 공격한다.",
    336:"자신의 공격을 1단계 올린다.", 349:"자신의 공격과 스피드를 1단계씩 올린다.",
    355:"최대 HP의 절반을 회복한다. 이번 턴에는 비행 타입을 잃는다.",
    367:"자신의 능력치 하나를 무작위로 2단계 올린다.", 380:"3턴 동안 상대의 능력치 상승을 막는다.",
    445:"상대의 특수공격을 2단계 낮춘다.", 446:ROCK, 449:TYPE, 546:TYPE, 718:TYPE,
    469:"이번 턴에 광역 공격을 막는다.", 477:"3턴 동안 상대를 공중에 띄운다. 일격기를 제외한 기술이 반드시 명중한다.",
    493:"3턴 동안 상대의 능력 단계 변화량이 2배가 된다.", 505:"자신의 최대 HP의 절반을 회복한다.",
    515:"자신의 남은 HP만큼 피해를 주고 기절한다. 보스에게는 최대 HP의 ¼까지만 피해를 준다.",
    573:"물 타입에게도 2배의 피해를 준다.", 587:LOCK, 746:LOCK, 594:"연속으로 2~5회 공격한다.",
    602:"같은 타입의 대기 동료가 살아 있으면 자신의 방어와 특수방어가 1단계씩 오른다.",
    603:"이번 층의 기본 보수가 30% 늘어난다. 보수 보너스는 가장 큰 하나만 받는다.",
    606:"이번 층의 기본 보수가 20% 늘어난다. 보수 보너스는 가장 큰 하나만 받는다.",
    666:"자신의 최대 HP의 절반을 회복한다. 풀 지형에서는 ⅔를 회복한다.",
    674:"같은 타입의 대기 동료가 살아 있으면 자신의 공격과 특수공격이 1단계씩 오른다.",
    676:"꽃가루를 터뜨려 상대를 공격한다.", 682:"불꽃 타입일 때만 쓸 수 있다. 공격 후 불꽃 타입을 잃는다.",
    687:"상대가 이미 행동했다면 3턴 동안 상대의 능력치 상승을 막는다.",
    689:"상대가 마지막으로 쓴 기술을 한 번 더 쓰게 한다.",
    744:"상대의 레벨이 층 상한을 넘을수록 위력이 최대 2배까지 오른다.",
    801:"물리와 특수 중 더 큰 피해를 줄 수 있는 쪽으로 공격한다. 상대를 독에 걸리게 할 수 있다.",
    809:"상대가 열매를 지니고 있어야 공격할 수 있다.",
    830:ROCK, 845:SPIKES, 873:"자신과 같은 타입으로 공격하고 상대의 방벽을 없앤다.",
    874:"자신의 특수공격이 2단계 떨어진다. 명중하면 이번 층의 기본 보수가 20% 늘어난다.",
    892:"전기 타입일 때만 쓸 수 있다. 공격 후 전기 타입을 잃는다.",
    904:"자신과 같은 타입으로 공격한다. 급소에 맞기 쉽다.", 906:"응축한 에너지를 터뜨려 상대에게 특수 피해를 준다.",
    920:"드래곤 타입으로 사용하면 페어리 타입에게도 1배의 피해를 준다.",
}


def display_moves(moves):
    names = dataset("data/디지로그_기술명.json", "번호")
    signatures = set(map(int, re.findall(r"^\| (\d+) \| .*https:", read("docs/디지로그_기술명_대응표.md"), re.M)))
    used = {m["name"].replace(" ", "") for m in moves}
    for m in moves:
        i = m["id"]
        original = names[i]["기존기술명"]
        if i in PREFERRED and i not in signatures and original.replace(" ", "") not in used:
            m["name"] = SPACED.get(i, original)
            used.add(original.replace(" ", ""))
        m["description"] = TEXT.get(i, m["description"].split(" — ")[-1])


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
    # 원본 카드의 단계와 별개로 게임에서만 지정한 초궁극체
    for key in ("omegamon", "omegamon-zwart", "susanoomon", "ragnalordmon", "imperialdramon-paladin-mode"):
        stages[key] = 4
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
    display_moves(moves)
    balance(species, moves, source)
    # 카드 원자료와 기존 능력치·기술 배분은 유지하고 플레이용 경로만 바꾼다.
    burst = {
        "shinegreymon": "shinegreymon-burst-mode",
        "miragegaogamon": "miragegaogamon-burst-mode",
        "rosemon": "rosemon-burst-mode",
        "ravmon": "ravmon-burst-mode",
        "dukemon": "dukemon-crimson-mode",
        "beelzebumon": "beelzebumon-blast-mode",
        "shoutmon-dx": "shoutmon-x7",
    }
    x_forms = {"dukemon-x": "dukemon", "sakuyamon-x": "sakuyamon"}
    promoted = set(burst.values()) | set(x_forms) | {"armagemon"}
    for row in species:
        # 기존 완전체 경로를 기본형으로 연결한다. 이미 있는 후보는 중복 추가하지 않는다.
        old_links = row["links"]
        row["links"] = [link for link in old_links if link["id"] not in promoted]
        for form, base in x_forms.items():
            if any(link["id"] == form for link in old_links) and not any(link["id"] == base for link in row["links"]):
                row["links"].append(dict(id=base, partner=None))
            if row["id"] == base:
                row["links"].append(dict(id=form, partner=None))
        if row["id"] in burst:
            row["links"].append(dict(id=burst[row["id"]], partner=None))
        if row["id"] in promoted:
            row.update(stage=4, starter=False, starterCost=99)
    # 추가 폼은 원본 카드 자동 배분 이후에 지정한 능력치와 습득표를 적용한다.
    parents = {row["id"]: row for row in species}
    for form in dataset("data/extraForms.json", "id").values():
        parents[form.pop("from")]["links"].append(dict(id=form["id"], partner=None))
        form["learn"] = [dict(level=level, id=skill) for level, skill in form["learn"]]
        species.append(dict(**form, stage=4, starter=False, starterCost=99, boss=False, links=[]))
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
