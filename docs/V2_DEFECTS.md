# v2 장면 검사 결함표 (자동 생성 — `pnpm audit:scenes` → `pnpm audit:report`)

장면 242개 · 결함 **143개** · 기준: 숫자 글자 높이 폰 ≥ 28px/그 밖 ≥ 24px, 숫자끼리 겹침 ≤ 25%, 가림·화면 밖·HUD 밑 없음, 오류 없음.

| 놀이 | small | overlap | occluded | offscreen | target-off | target-hud | label-hud | error | 합 |
|---|---|---|---|---|---|---|---|---|---|
| coins | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20 |
| elevator | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 20 |
| fishing | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| kangaroo | 85 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 85 |
| race | 0 | 0 | 10 | 5 | 0 | 0 | 0 | 0 | 15 |
| zombie | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 2 |

## 결함 목록

| 놀이 | 맵 | 화면 | 때 | 종류 | 내용 |
|---|---|---|---|---|---|
| coins | 1 | phone | start | small | "10" 25px < 28px |
| coins | 1 | phone | start | small | "1" 25px < 28px |
| coins | 1 | phone | later | small | "10" 25px < 28px |
| coins | 1 | phone | later | small | "1" 25px < 28px |
| coins | 2 | phone | start | small | "10" 25px < 28px |
| coins | 2 | phone | start | small | "1" 25px < 28px |
| coins | 2 | phone | later | small | "10" 25px < 28px |
| coins | 2 | phone | later | small | "1" 25px < 28px |
| coins | 3 | phone | start | small | "10" 25px < 28px |
| coins | 3 | phone | start | small | "1" 25px < 28px |
| coins | 3 | phone | later | small | "10" 25px < 28px |
| coins | 3 | phone | later | small | "1" 25px < 28px |
| coins | 4 | phone | start | small | "10" 25px < 28px |
| coins | 4 | phone | start | small | "1" 25px < 28px |
| coins | 4 | phone | later | small | "10" 25px < 28px |
| coins | 4 | phone | later | small | "1" 25px < 28px |
| coins | 5 | phone | start | small | "10" 25px < 28px |
| coins | 5 | phone | start | small | "1" 25px < 28px |
| coins | 5 | phone | later | small | "10" 25px < 28px |
| coins | 5 | phone | later | small | "1" 25px < 28px |
| elevator | 1 | phone | start | small | "+10" 27px < 28px |
| elevator | 1 | phone | start | small | "+1" 27px < 28px |
| elevator | 1 | phone | later | small | "+10" 27px < 28px |
| elevator | 1 | phone | later | small | "+1" 27px < 28px |
| elevator | 2 | phone | start | small | "+10" 27px < 28px |
| elevator | 2 | phone | start | small | "+1" 27px < 28px |
| elevator | 2 | phone | later | small | "+10" 27px < 28px |
| elevator | 2 | phone | later | small | "+1" 27px < 28px |
| elevator | 3 | phone | start | small | "+10" 27px < 28px |
| elevator | 3 | phone | start | small | "+1" 27px < 28px |
| elevator | 3 | phone | later | small | "+10" 27px < 28px |
| elevator | 3 | phone | later | small | "+1" 27px < 28px |
| elevator | 4 | phone | start | small | "+10" 27px < 28px |
| elevator | 4 | phone | start | small | "+1" 27px < 28px |
| elevator | 4 | phone | later | small | "+10" 27px < 28px |
| elevator | 4 | phone | later | small | "+1" 27px < 28px |
| elevator | 5 | phone | start | small | "+10" 27px < 28px |
| elevator | 5 | phone | start | small | "+1" 27px < 28px |
| elevator | 5 | phone | later | small | "+10" 27px < 28px |
| elevator | 5 | phone | later | small | "+1" 27px < 28px |
| fishing | 4 | tablet | later | overlap | "3" × "17" 38% |
| kangaroo | 1 | phone | start | small | "16" 22px < 28px |
| kangaroo | 1 | phone | start | small | "17" 22px < 28px |
| kangaroo | 1 | phone | start | small | "20" 22px < 28px |
| kangaroo | 1 | phone | start | small | "21" 22px < 28px |
| kangaroo | 1 | phone | start | small | "+10" 28px < 28px |
| kangaroo | 1 | phone | start | small | "+1" 28px < 28px |
| kangaroo | 1 | phone | start | small | "-10" 26px < 28px |
| kangaroo | 1 | phone | start | small | "-1" 26px < 28px |
| kangaroo | 1 | phone | later | small | "95" 22px < 28px |
| kangaroo | 1 | phone | later | small | "96" 22px < 28px |
| kangaroo | 1 | phone | later | small | "99" 22px < 28px |
| kangaroo | 1 | phone | later | small | "100" 22px < 28px |
| kangaroo | 1 | phone | later | small | "+10" 28px < 28px |
| kangaroo | 1 | phone | later | small | "+1" 28px < 28px |
| kangaroo | 1 | phone | later | small | "-10" 26px < 28px |
| kangaroo | 1 | phone | later | small | "-1" 26px < 28px |
| kangaroo | 2 | phone | start | small | "85" 22px < 28px |
| kangaroo | 2 | phone | start | small | "86" 22px < 28px |
| kangaroo | 2 | phone | start | small | "87" 22px < 28px |
| kangaroo | 2 | phone | start | small | "88" 22px < 28px |
| kangaroo | 2 | phone | start | small | "+10" 28px < 28px |
| kangaroo | 2 | phone | start | small | "+1" 28px < 28px |
| kangaroo | 2 | phone | start | small | "-10" 26px < 28px |
| kangaroo | 2 | phone | start | small | "-1" 26px < 28px |
| kangaroo | 2 | phone | later | small | "51" 22px < 28px |
| kangaroo | 2 | phone | later | small | "52" 22px < 28px |
| kangaroo | 2 | phone | later | small | "53" 22px < 28px |
| kangaroo | 2 | phone | later | small | "54" 22px < 28px |
| kangaroo | 2 | phone | later | small | "55" 22px < 28px |
| kangaroo | 2 | phone | later | small | "56" 22px < 28px |
| kangaroo | 2 | phone | later | small | "57" 22px < 28px |
| kangaroo | 2 | phone | later | small | "+10" 28px < 28px |
| kangaroo | 2 | phone | later | small | "+1" 28px < 28px |
| kangaroo | 2 | phone | later | small | "-10" 26px < 28px |
| kangaroo | 2 | phone | later | small | "-1" 26px < 28px |
| kangaroo | 3 | phone | start | small | "62" 22px < 28px |
| kangaroo | 3 | phone | start | small | "63" 22px < 28px |
| kangaroo | 3 | phone | start | small | "64" 22px < 28px |
| kangaroo | 3 | phone | start | small | "65" 22px < 28px |
| kangaroo | 3 | phone | start | small | "66" 22px < 28px |
| kangaroo | 3 | phone | start | small | "+10" 28px < 28px |
| kangaroo | 3 | phone | start | small | "+1" 28px < 28px |
| kangaroo | 3 | phone | start | small | "-10" 26px < 28px |
| kangaroo | 3 | phone | start | small | "-1" 26px < 28px |
| kangaroo | 3 | phone | later | small | "38" 22px < 28px |
| kangaroo | 3 | phone | later | small | "39" 22px < 28px |
| kangaroo | 3 | phone | later | small | "42" 22px < 28px |
| kangaroo | 3 | phone | later | small | "43" 22px < 28px |
| kangaroo | 3 | phone | later | small | "+10" 28px < 28px |
| kangaroo | 3 | phone | later | small | "+1" 28px < 28px |
| kangaroo | 3 | phone | later | small | "-10" 26px < 28px |
| kangaroo | 3 | phone | later | small | "-1" 26px < 28px |
| kangaroo | 4 | phone | start | small | "82" 22px < 28px |
| kangaroo | 4 | phone | start | small | "84" 22px < 28px |
| kangaroo | 4 | phone | start | small | "85" 22px < 28px |
| kangaroo | 4 | phone | start | small | "86" 22px < 28px |
| kangaroo | 4 | phone | start | small | "+10" 28px < 28px |
| kangaroo | 4 | phone | start | small | "+1" 28px < 28px |
| kangaroo | 4 | phone | start | small | "-10" 26px < 28px |
| kangaroo | 4 | phone | start | small | "-1" 26px < 28px |
| kangaroo | 4 | phone | later | small | "9" 22px < 28px |
| kangaroo | 4 | phone | later | small | "11" 22px < 28px |
| kangaroo | 4 | phone | later | small | "12" 22px < 28px |
| kangaroo | 4 | phone | later | small | "14" 22px < 28px |
| kangaroo | 4 | phone | later | small | "+10" 28px < 28px |
| kangaroo | 4 | phone | later | small | "+1" 28px < 28px |
| kangaroo | 4 | phone | later | small | "-10" 26px < 28px |
| kangaroo | 4 | phone | later | small | "-1" 26px < 28px |
| kangaroo | 5 | phone | start | small | "50" 22px < 28px |
| kangaroo | 5 | phone | start | small | "51" 22px < 28px |
| kangaroo | 5 | phone | start | small | "53" 22px < 28px |
| kangaroo | 5 | phone | start | small | "55" 22px < 28px |
| kangaroo | 5 | phone | start | small | "+10" 28px < 28px |
| kangaroo | 5 | phone | start | small | "+1" 28px < 28px |
| kangaroo | 5 | phone | start | small | "-10" 26px < 28px |
| kangaroo | 5 | phone | start | small | "-1" 26px < 28px |
| kangaroo | 5 | phone | later | small | "41" 22px < 28px |
| kangaroo | 5 | phone | later | small | "42" 22px < 28px |
| kangaroo | 5 | phone | later | small | "43" 22px < 28px |
| kangaroo | 5 | phone | later | small | "44" 22px < 28px |
| kangaroo | 5 | phone | later | small | "45" 22px < 28px |
| kangaroo | 5 | phone | later | small | "+10" 28px < 28px |
| kangaroo | 5 | phone | later | small | "+1" 28px < 28px |
| kangaroo | 5 | phone | later | small | "-10" 26px < 28px |
| kangaroo | 5 | phone | later | small | "-1" 26px < 28px |
| race | 1 | desktop | start | offscreen | "1" |
| race | 1 | phone | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 1 | tablet | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 2 | desktop | start | offscreen | "1" |
| race | 2 | phone | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 2 | tablet | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 3 | desktop | start | offscreen | "1" |
| race | 3 | phone | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 3 | tablet | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 4 | desktop | start | offscreen | "1" |
| race | 4 | phone | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 4 | tablet | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 5 | desktop | start | offscreen | "1" |
| race | 5 | phone | start | occluded | "1" behind Mesh:SphereGeometry |
| race | 5 | tablet | start | occluded | "1" behind Mesh:SphereGeometry |
| zombie | 3 | tablet | later | label-hud | "4" under hud-top |
| zombie | 4 | tablet | later | label-hud | "25" under hud-top |
