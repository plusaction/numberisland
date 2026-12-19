# v2 장면 검사 결함표 (자동 생성 — `pnpm audit:scenes` → `pnpm audit:report`)

장면 297개 · 결함 **18개** · 기준: 숫자 글자 높이 폰 ≥ 28px/그 밖 ≥ 24px, 숫자끼리 겹침 ≤ 25%, 가림·화면 밖·HUD 밑 없음, 오류 없음.

| 놀이 | small | overlap | occluded | offscreen | target-off | target-hud | label-hud | error | 합 |
|---|---|---|---|---|---|---|---|---|---|
| bee | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| fishing | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| kangaroo | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 2 |
| race | 0 | 0 | 8 | 0 | 0 | 0 | 5 | 0 | 13 |

## 결함 목록

| 놀이 | 맵 | 화면 | 때 | 종류 | 내용 |
|---|---|---|---|---|---|
| bee | 5 | desktop | start | occluded | "59" behind map-life:SphereGeometry |
| fishing | 4 | tablet | later | overlap | "70" × "80" 47% |
| fishing | 5 | tablet | later | overlap | "13" × "5" 66% |
| kangaroo | 2 | tablet | start | occluded | "0" behind Mesh:SphereGeometry |
| kangaroo | 4 | desktop | start | occluded | "0" behind Mesh:SphereGeometry |
| race | 1 | desktop | start | label-hud | "1" under hud-top |
| race | 1 | phone | later | occluded | "3" behind Mesh:RoundedBoxGeometry |
| race | 1 | tablet | later | occluded | "3" behind Mesh:RoundedBoxGeometry |
| race | 2 | desktop | start | label-hud | "1" under hud-top |
| race | 2 | phone | later | occluded | "3" behind Mesh:RoundedBoxGeometry |
| race | 2 | tablet | later | occluded | "3" behind Mesh:RoundedBoxGeometry |
| race | 3 | desktop | start | label-hud | "1" under hud-top |
| race | 3 | tablet | later | occluded | "3" behind Mesh:RoundedBoxGeometry |
| race | 4 | desktop | start | label-hud | "1" under hud-top |
| race | 4 | phone | later | occluded | "3" behind Mesh:RoundedBoxGeometry |
| race | 4 | tablet | later | occluded | "3" behind Mesh:RoundedBoxGeometry |
| race | 5 | desktop | start | label-hud | "1" under hud-top |
| race | 5 | tablet | later | occluded | "3" behind Mesh:RoundedBoxGeometry |
