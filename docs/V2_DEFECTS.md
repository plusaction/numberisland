# v2 장면 검사 결함표 (자동 생성 — `pnpm audit:scenes` → `pnpm audit:report`)

장면 240개 · 결함 **86개** · 기준: 숫자 글자 높이 폰 ≥ 28px/그 밖 ≥ 24px, 숫자끼리 겹침 ≤ 25%, 가림·화면 밖·HUD 밑 없음, 오류 없음.

| 놀이 | small | overlap | occluded | offscreen | target-off | target-hud | label-hud | error | 합 |
|---|---|---|---|---|---|---|---|---|---|
| bomb | 0 | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 2 |
| castle | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| escape | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 10 |
| fishing | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| frog | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| pizza | 14 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 15 |
| race | 1 | 0 | 25 | 5 | 0 | 0 | 4 | 0 | 35 |
| scale | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| train | 0 | 0 | 0 | 18 | 0 | 0 | 0 | 0 | 18 |

## 결함 목록

| 놀이 | 맵 | 화면 | 때 | 종류 | 내용 |
|---|---|---|---|---|---|
| bomb | 2 | tablet | later | occluded | "26" behind particles-cpu |
| bomb | 5 | tablet | later | occluded | "20" behind particles-cpu |
| castle | 2 | tablet | start | occluded | "76" behind particles-cpu |
| escape | 1 | phone | start | small | "?" 28px < 28px |
| escape | 1 | phone | later | small | "?" 28px < 28px |
| escape | 2 | phone | start | small | "?" 28px < 28px |
| escape | 2 | phone | later | small | "?" 28px < 28px |
| escape | 3 | phone | start | small | "?" 28px < 28px |
| escape | 3 | phone | later | small | "?" 28px < 28px |
| escape | 4 | phone | start | small | "?" 28px < 28px |
| escape | 4 | phone | later | small | "?" 28px < 28px |
| escape | 5 | phone | start | small | "?" 28px < 28px |
| escape | 5 | phone | later | small | "?" 28px < 28px |
| fishing | 2 | tablet | later | overlap | "57" × "5" 27% |
| fishing | 4 | desktop | later | overlap | "12" × "3" 49% |
| fishing | 4 | tablet | later | overlap | "3" × "53" 29% |
| frog | 5 | tablet | later | occluded | "52" behind particles-cpu |
| pizza | 1 | phone | start | small | "5" 28px < 28px |
| pizza | 1 | phone | start | small | "91" 28px < 28px |
| pizza | 2 | phone | start | small | "41" 28px < 28px |
| pizza | 2 | phone | start | small | "3" 28px < 28px |
| pizza | 2 | phone | later | small | "1" 28px < 28px |
| pizza | 2 | phone | later | small | "41" 28px < 28px |
| pizza | 3 | phone | start | small | "25" 28px < 28px |
| pizza | 3 | phone | start | small | "3" 28px < 28px |
| pizza | 3 | tablet | start | occluded | "+" behind particles-cpu |
| pizza | 4 | phone | start | small | "63" 28px < 28px |
| pizza | 4 | phone | start | small | "1" 28px < 28px |
| pizza | 4 | phone | later | small | "5" 28px < 28px |
| pizza | 5 | phone | start | small | "2" 28px < 28px |
| pizza | 5 | phone | start | small | "93" 28px < 28px |
| pizza | 5 | phone | later | small | "5" 28px < 28px |
| race | 1 | desktop | start | offscreen | "1" |
| race | 1 | desktop | later | occluded | "2" behind stage-race |
| race | 1 | desktop | later | label-hud | "2" under hud-top |
| race | 1 | phone | start | occluded | "1" behind stage-race |
| race | 1 | phone | later | occluded | "2" behind stage-race |
| race | 1 | tablet | start | occluded | "1" behind stage-race |
| race | 1 | tablet | later | occluded | "2" behind stage-race |
| race | 2 | desktop | start | offscreen | "1" |
| race | 2 | desktop | later | occluded | "2" behind stage-race |
| race | 2 | desktop | later | label-hud | "2" under hud-top |
| race | 2 | phone | start | occluded | "1" behind stage-race |
| race | 2 | phone | later | occluded | "2" behind stage-race |
| race | 2 | tablet | start | occluded | "1" behind stage-race |
| race | 2 | tablet | later | occluded | "2" behind stage-race |
| race | 3 | desktop | start | offscreen | "1" |
| race | 3 | desktop | later | occluded | "3" behind race-fans:SphereGeometry |
| race | 3 | phone | start | occluded | "1" behind race-fans:SphereGeometry |
| race | 3 | phone | later | small | "4" 25px < 28px |
| race | 3 | phone | later | occluded | "4" behind race-fans:SphereGeometry |
| race | 3 | tablet | start | occluded | "1" behind stage-race |
| race | 3 | tablet | later | occluded | "2" behind stage-race |
| race | 4 | desktop | start | offscreen | "1" |
| race | 4 | desktop | later | occluded | "2" behind stage-race |
| race | 4 | desktop | later | label-hud | "2" under hud-top |
| race | 4 | phone | start | occluded | "1" behind stage-race |
| race | 4 | phone | later | occluded | "2" behind stage-race |
| race | 4 | tablet | start | occluded | "1" behind stage-race |
| race | 4 | tablet | later | occluded | "2" behind stage-race |
| race | 5 | desktop | start | offscreen | "1" |
| race | 5 | desktop | later | occluded | "2" behind stage-race |
| race | 5 | desktop | later | label-hud | "2" under hud-top |
| race | 5 | phone | start | occluded | "1" behind stage-race |
| race | 5 | phone | later | occluded | "2" behind stage-race |
| race | 5 | tablet | start | occluded | "1" behind stage-race |
| race | 5 | tablet | later | occluded | "2" behind stage-race |
| scale | 2 | desktop | later | occluded | "6" behind particles-cpu |
| train | 1 | desktop | later | offscreen | "84" |
| train | 1 | desktop | later | offscreen | "77" |
| train | 1 | tablet | later | offscreen | "66" |
| train | 1 | tablet | later | offscreen | "63" |
| train | 2 | desktop | later | offscreen | "69" |
| train | 2 | desktop | later | offscreen | "66" |
| train | 2 | tablet | later | offscreen | "62" |
| train | 2 | tablet | later | offscreen | "59" |
| train | 3 | tablet | later | offscreen | "75" |
| train | 3 | tablet | later | offscreen | "77" |
| train | 4 | desktop | later | offscreen | "16" |
| train | 4 | desktop | later | offscreen | "13" |
| train | 4 | tablet | later | offscreen | "20" |
| train | 4 | tablet | later | offscreen | "22" |
| train | 5 | desktop | later | offscreen | "58" |
| train | 5 | desktop | later | offscreen | "61" |
| train | 5 | tablet | later | offscreen | "80" |
| train | 5 | tablet | later | offscreen | "77" |
