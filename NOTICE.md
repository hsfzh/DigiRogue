# 디지로그 출처 및 라이선스

이 문서는 디지로그에서 사용하는 외부 자료의 출처와 원본에 기재된 조건을 정리한다. 디지로그 자체 코드에 별도의 공개 라이선스를 부여하지 않는다. 파일별 권리 표기와 예외는 각 원본의 선언을 확인한다.

## 웹 빌드

빌드하면 [배포용 고지](public/licenses/NOTICE.txt)와 라이선스 원문이 `dist/licenses/`로 복사된다. 결과물과 함께 이 폴더를 유지한다.

| 구성 요소 | 사용 범위 | 저작권 표시 및 원문 |
|---|---|---|
| [Phaser 3.90.0](https://github.com/phaserjs/phaser/tree/v3.90.0) | 게임 엔진 | © 2024 Richard Davey, Phaser Studio Inc. · [MIT](public/licenses/Phaser.txt) |
| [EventEmitter3 5.0.4](https://github.com/primus/eventemitter3) | Phaser의 이벤트 처리 | © 2014 Arnout Kazemier · [MIT](public/licenses/EventEmitter3.txt) |
| [갈무리 2.40.3](https://github.com/quiple/galmuri) | Galmuri11 Bold WOFF2 | © 2019–2025 Lee Minseo · [SIL OFL 1.1](public/licenses/Galmuri.txt) |

기술 824개의 판정과 설명은 Pagefault Games 및 기여자의 [PokéRogue 기술 정의](https://github.com/pagefaultgames/pokerogue/blob/0f62edea4f7fc1e42cff5148c882f153eb3def8c/src/data/moves/move.ts)를 참고했다. [기술 효과 데이터](data/디지로그_기술_효과.json)의 등록위치에 원본 행을 기록했다. 디지로그용 기술명, 설명, 단식 전투 규칙을 반영하고 [판정 태그](src/battle/tags.json)와 [게임 데이터](data/game.json)를 추출했다. 원본 코드의 라이선스는 [AGPL-3.0-only](public/licenses/AGPL-3.0-only.txt)다. [디지로그 소스와 변경 이력](https://github.com/hsfzh/DigiRogue)

## 그래픽과 음향

웹 빌드에는 디지몬 도트, 배경, 상태창, 아이템 아이콘, 기술 연출과 효과음을 포함한다. 배포용 고지와 원본 라이선스를 함께 제공한다. Git 저장소에 있는 파일의 공개 범위는 웹 빌드와 별개다.

- **디지몬 도트와 배경**　[도트](assets/digimon/)는 [kongtaehun/digimon-assets-VB](https://github.com/kongtaehun/digimon-assets-VB)와 사용자 제공 자료를 바탕으로 정리했다. 종마다 두 자세와 실루엣을 사용한다. [배경](assets/backgrounds/)과 캐릭터 도트 전체의 재배포 허용 여부는 확인되지 않았다. [속성 아이콘](assets/icons/)은 제공된 참고 이미지에 맞춰 픽셀 형태로 조정했다. 디지몬 관련 명칭·캐릭터·원화의 권리는 각 권리자에게 있다.
- **기술 연출**　[PokéRogue Assets 원본](https://github.com/pagefaultgames/pokerogue-assets/tree/09e17de735942cf90b23cb90bcb0968df123a9e8)에서 선별한 연출·시트·효과음에 [재생 색인](assets/effects/playback.json)을 추가했다. [최상위 선언](assets/effects/REUSE.toml), [연출](assets/effects/battle-anims/REUSE.toml), [이미지](assets/effects/images/REUSE.toml), [음향](assets/effects/audio/REUSE.toml), [원문 모음](assets/effects/LICENSES/)을 함께 확인한다.
- **전투 UI, 상점 아이콘, 추가 효과음과 번역 자료**　[추가 자료 고지](assets/reference/NOTICE.txt)와 [파일별 출처 목록](assets/reference/리소스목록.csv)에 경로·해시·원본 선언이 있다. [PokéRogue Assets](https://github.com/pagefaultgames/pokerogue-assets/tree/ee649f71e41f51cb9243d6573f8b8e78720bf91b)와 [PokéRogue Locales](https://github.com/pagefaultgames/pokerogue-locales/tree/8e37a7558afab6c6c63c1ab715b0b0e44b9ff642)의 [애셋 선언](assets/reference/pokerogue-assets/REUSE.toml)과 [번역 라이선스](assets/reference/pokerogue-locales/LICENSE)를 구분한다.

### 원본 제작자 및 파일별 예외

- Pagefault Games와 기여자들은 [원본 안내](assets/effects/README.md)에 코드 AGPL-3.0-only, 일반 창작 애셋·문서 CC BY-NC-SA 4.0, 일부 파일 CC0-1.0 및 예외를 구분해 두었다. 이 구분을 모든 파일에 일괄 적용하지 않는다.
- The Pokémon Reborn Team 및 개별 제작자들의 [재사용 안내](assets/effects/LICENSES/LicenseRef-POKEMON-REBORN.txt)는 제작자 표시와 혐오·불관용 확산 목적의 사용 금지를 명시한다.
- Gen 8 Animation Project의 StCooler, DarrylBD99, WolfPP, ardicoozer, riddlemeree, Drake Baku에게 연출 제작 크레딧을 표기한다. 해당 [CC BY-NC-SA 4.0](assets/effects/LICENSES/CC-BY-NC-SA-4.0.txt) 자료는 저작자 표시·비영리·동일조건변경허락 조건을 확인한다.
- [개별 라이선스 원문](assets/reference/pokerogue-assets/LICENSES/)의 LicenseRef-FAIR-USE, LicenseRef-NO-REUSE, 원본 미기재 항목은 재사용 허가가 확인된 자료로 취급하지 않는다. 프로젝트 전체의 배포 권한은 이 문서로 보장되지 않는다.
