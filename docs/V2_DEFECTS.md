# v2 장면 검사 결함표 (자동 생성 — `pnpm audit:scenes` → `pnpm audit:report`)

장면 240개 · 결함 **498개** · 기준: 숫자 글자 높이 폰 ≥ 28px/그 밖 ≥ 24px, 숫자끼리 겹침 ≤ 25%, 가림·화면 밖·HUD 밑 없음, 오류 없음.

| 놀이 | small | overlap | occluded | offscreen | target-off | target-hud | label-hud | error | 합 |
|---|---|---|---|---|---|---|---|---|---|
| bee | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| cardbattle | 30 | 0 | 90 | 0 | 0 | 0 | 0 | 0 | 120 |
| escape | 50 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50 |
| fishing | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 4 |
| frog | 90 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 90 |
| pizza | 25 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 26 |
| race | 41 | 45 | 80 | 10 | 0 | 0 | 10 | 0 | 186 |
| scale | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| slime | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| train | 0 | 0 | 1 | 16 | 0 | 0 | 0 | 0 | 17 |
| zombie | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 2 |

## 결함 목록

| 놀이 | 맵 | 화면 | 때 | 종류 | 내용 |
|---|---|---|---|---|---|
| bee | 5 | desktop | start | occluded | "68" behind map-life |
| cardbattle | 1 | desktop | start | occluded | "9" behind Mesh |
| cardbattle | 1 | desktop | start | occluded | "9" behind Mesh |
| cardbattle | 1 | desktop | start | occluded | "6" behind Mesh |
| cardbattle | 1 | desktop | later | occluded | "14" behind Mesh |
| cardbattle | 1 | desktop | later | occluded | "34" behind Mesh |
| cardbattle | 1 | desktop | later | occluded | "86" behind Mesh |
| cardbattle | 1 | phone | start | small | "15" 21px < 28px |
| cardbattle | 1 | phone | start | occluded | "15" behind Mesh |
| cardbattle | 1 | phone | start | small | "18" 21px < 28px |
| cardbattle | 1 | phone | start | occluded | "18" behind Mesh |
| cardbattle | 1 | phone | start | small | "37" 21px < 28px |
| cardbattle | 1 | phone | start | occluded | "37" behind Mesh |
| cardbattle | 1 | phone | later | small | "18" 21px < 28px |
| cardbattle | 1 | phone | later | occluded | "18" behind Mesh |
| cardbattle | 1 | phone | later | small | "73" 21px < 28px |
| cardbattle | 1 | phone | later | occluded | "73" behind Mesh |
| cardbattle | 1 | phone | later | small | "7" 21px < 28px |
| cardbattle | 1 | phone | later | occluded | "7" behind Mesh |
| cardbattle | 1 | tablet | start | occluded | "46" behind Mesh |
| cardbattle | 1 | tablet | start | occluded | "17" behind Mesh |
| cardbattle | 1 | tablet | start | occluded | "25" behind Mesh |
| cardbattle | 1 | tablet | later | occluded | "38" behind Mesh |
| cardbattle | 1 | tablet | later | occluded | "48" behind Mesh |
| cardbattle | 1 | tablet | later | occluded | "6" behind Mesh |
| cardbattle | 2 | desktop | start | occluded | "52" behind Mesh |
| cardbattle | 2 | desktop | start | occluded | "13" behind Mesh |
| cardbattle | 2 | desktop | start | occluded | "10" behind Mesh |
| cardbattle | 2 | desktop | later | occluded | "14" behind particles-cpu |
| cardbattle | 2 | desktop | later | occluded | "48" behind Mesh |
| cardbattle | 2 | desktop | later | occluded | "32" behind Mesh |
| cardbattle | 2 | phone | start | small | "15" 21px < 28px |
| cardbattle | 2 | phone | start | occluded | "15" behind Mesh |
| cardbattle | 2 | phone | start | small | "1" 21px < 28px |
| cardbattle | 2 | phone | start | occluded | "1" behind Mesh |
| cardbattle | 2 | phone | start | small | "15" 21px < 28px |
| cardbattle | 2 | phone | start | occluded | "15" behind Mesh |
| cardbattle | 2 | phone | later | small | "30" 21px < 28px |
| cardbattle | 2 | phone | later | occluded | "30" behind Mesh |
| cardbattle | 2 | phone | later | small | "28" 21px < 28px |
| cardbattle | 2 | phone | later | occluded | "28" behind Mesh |
| cardbattle | 2 | phone | later | small | "41" 21px < 28px |
| cardbattle | 2 | phone | later | occluded | "41" behind Mesh |
| cardbattle | 2 | tablet | start | occluded | "80" behind Mesh |
| cardbattle | 2 | tablet | start | occluded | "19" behind Mesh |
| cardbattle | 2 | tablet | start | occluded | "51" behind Mesh |
| cardbattle | 2 | tablet | later | occluded | "37" behind Mesh |
| cardbattle | 2 | tablet | later | occluded | "48" behind Mesh |
| cardbattle | 2 | tablet | later | occluded | "16" behind Mesh |
| cardbattle | 3 | desktop | start | occluded | "72" behind Mesh |
| cardbattle | 3 | desktop | start | occluded | "59" behind Mesh |
| cardbattle | 3 | desktop | start | occluded | "18" behind Mesh |
| cardbattle | 3 | desktop | later | occluded | "7" behind Mesh |
| cardbattle | 3 | desktop | later | occluded | "23" behind Mesh |
| cardbattle | 3 | desktop | later | occluded | "14" behind Mesh |
| cardbattle | 3 | phone | start | small | "33" 21px < 28px |
| cardbattle | 3 | phone | start | occluded | "33" behind Mesh |
| cardbattle | 3 | phone | start | small | "33" 21px < 28px |
| cardbattle | 3 | phone | start | occluded | "33" behind Mesh |
| cardbattle | 3 | phone | start | small | "25" 21px < 28px |
| cardbattle | 3 | phone | start | occluded | "25" behind Mesh |
| cardbattle | 3 | phone | later | small | "79" 21px < 28px |
| cardbattle | 3 | phone | later | occluded | "79" behind Mesh |
| cardbattle | 3 | phone | later | small | "59" 21px < 28px |
| cardbattle | 3 | phone | later | occluded | "59" behind Mesh |
| cardbattle | 3 | phone | later | small | "6" 21px < 28px |
| cardbattle | 3 | phone | later | occluded | "6" behind Mesh |
| cardbattle | 3 | tablet | start | occluded | "2" behind Mesh |
| cardbattle | 3 | tablet | start | occluded | "5" behind Mesh |
| cardbattle | 3 | tablet | start | occluded | "46" behind Mesh |
| cardbattle | 3 | tablet | later | occluded | "43" behind Mesh |
| cardbattle | 3 | tablet | later | occluded | "21" behind Mesh |
| cardbattle | 3 | tablet | later | occluded | "43" behind Mesh |
| cardbattle | 4 | desktop | start | occluded | "1" behind Mesh |
| cardbattle | 4 | desktop | start | occluded | "19" behind Mesh |
| cardbattle | 4 | desktop | start | occluded | "58" behind Mesh |
| cardbattle | 4 | desktop | later | occluded | "49" behind Mesh |
| cardbattle | 4 | desktop | later | occluded | "61" behind Mesh |
| cardbattle | 4 | desktop | later | occluded | "18" behind Mesh |
| cardbattle | 4 | phone | start | small | "22" 21px < 28px |
| cardbattle | 4 | phone | start | occluded | "22" behind Mesh |
| cardbattle | 4 | phone | start | small | "15" 21px < 28px |
| cardbattle | 4 | phone | start | occluded | "15" behind Mesh |
| cardbattle | 4 | phone | start | small | "44" 21px < 28px |
| cardbattle | 4 | phone | start | occluded | "44" behind Mesh |
| cardbattle | 4 | phone | later | small | "32" 21px < 28px |
| cardbattle | 4 | phone | later | occluded | "32" behind Mesh |
| cardbattle | 4 | phone | later | small | "7" 21px < 28px |
| cardbattle | 4 | phone | later | occluded | "7" behind Mesh |
| cardbattle | 4 | phone | later | small | "35" 21px < 28px |
| cardbattle | 4 | phone | later | occluded | "35" behind Mesh |
| cardbattle | 4 | tablet | start | occluded | "63" behind Mesh |
| cardbattle | 4 | tablet | start | occluded | "49" behind Mesh |
| cardbattle | 4 | tablet | start | occluded | "21" behind Mesh |
| cardbattle | 4 | tablet | later | occluded | "11" behind Mesh |
| cardbattle | 4 | tablet | later | occluded | "1" behind Mesh |
| cardbattle | 4 | tablet | later | occluded | "24" behind Mesh |
| cardbattle | 5 | desktop | start | occluded | "9" behind Mesh |
| cardbattle | 5 | desktop | start | occluded | "1" behind Mesh |
| cardbattle | 5 | desktop | start | occluded | "15" behind Mesh |
| cardbattle | 5 | desktop | later | occluded | "7" behind Mesh |
| cardbattle | 5 | desktop | later | occluded | "12" behind Mesh |
| cardbattle | 5 | desktop | later | occluded | "2" behind Mesh |
| cardbattle | 5 | phone | start | small | "1" 21px < 28px |
| cardbattle | 5 | phone | start | occluded | "1" behind Mesh |
| cardbattle | 5 | phone | start | small | "81" 21px < 28px |
| cardbattle | 5 | phone | start | occluded | "81" behind Mesh |
| cardbattle | 5 | phone | start | small | "86" 21px < 28px |
| cardbattle | 5 | phone | start | occluded | "86" behind Mesh |
| cardbattle | 5 | phone | later | small | "5" 21px < 28px |
| cardbattle | 5 | phone | later | occluded | "5" behind Mesh |
| cardbattle | 5 | phone | later | small | "8" 21px < 28px |
| cardbattle | 5 | phone | later | occluded | "8" behind Mesh |
| cardbattle | 5 | phone | later | small | "22" 21px < 28px |
| cardbattle | 5 | phone | later | occluded | "22" behind Mesh |
| cardbattle | 5 | tablet | start | occluded | "40" behind Mesh |
| cardbattle | 5 | tablet | start | occluded | "14" behind Mesh |
| cardbattle | 5 | tablet | start | occluded | "38" behind Mesh |
| cardbattle | 5 | tablet | later | occluded | "15" behind Mesh |
| cardbattle | 5 | tablet | later | occluded | "13" behind Mesh |
| cardbattle | 5 | tablet | later | occluded | "30" behind Mesh |
| escape | 1 | phone | start | small | "?" 21px < 28px |
| escape | 1 | phone | start | small | "?" 21px < 28px |
| escape | 1 | phone | start | small | "?" 21px < 28px |
| escape | 1 | phone | start | small | "?" 24px < 28px |
| escape | 1 | phone | start | small | "?" 24px < 28px |
| escape | 1 | phone | later | small | "?" 21px < 28px |
| escape | 1 | phone | later | small | "?" 21px < 28px |
| escape | 1 | phone | later | small | "?" 21px < 28px |
| escape | 1 | phone | later | small | "?" 24px < 28px |
| escape | 1 | phone | later | small | "?" 24px < 28px |
| escape | 2 | phone | start | small | "?" 21px < 28px |
| escape | 2 | phone | start | small | "?" 21px < 28px |
| escape | 2 | phone | start | small | "?" 21px < 28px |
| escape | 2 | phone | start | small | "?" 24px < 28px |
| escape | 2 | phone | start | small | "?" 24px < 28px |
| escape | 2 | phone | later | small | "?" 21px < 28px |
| escape | 2 | phone | later | small | "?" 21px < 28px |
| escape | 2 | phone | later | small | "?" 21px < 28px |
| escape | 2 | phone | later | small | "?" 24px < 28px |
| escape | 2 | phone | later | small | "?" 24px < 28px |
| escape | 3 | phone | start | small | "?" 21px < 28px |
| escape | 3 | phone | start | small | "?" 21px < 28px |
| escape | 3 | phone | start | small | "?" 21px < 28px |
| escape | 3 | phone | start | small | "?" 24px < 28px |
| escape | 3 | phone | start | small | "?" 24px < 28px |
| escape | 3 | phone | later | small | "?" 21px < 28px |
| escape | 3 | phone | later | small | "?" 21px < 28px |
| escape | 3 | phone | later | small | "?" 21px < 28px |
| escape | 3 | phone | later | small | "?" 24px < 28px |
| escape | 3 | phone | later | small | "?" 24px < 28px |
| escape | 4 | phone | start | small | "?" 21px < 28px |
| escape | 4 | phone | start | small | "?" 21px < 28px |
| escape | 4 | phone | start | small | "?" 21px < 28px |
| escape | 4 | phone | start | small | "?" 24px < 28px |
| escape | 4 | phone | start | small | "?" 24px < 28px |
| escape | 4 | phone | later | small | "?" 21px < 28px |
| escape | 4 | phone | later | small | "?" 21px < 28px |
| escape | 4 | phone | later | small | "?" 21px < 28px |
| escape | 4 | phone | later | small | "?" 24px < 28px |
| escape | 4 | phone | later | small | "?" 24px < 28px |
| escape | 5 | phone | start | small | "?" 21px < 28px |
| escape | 5 | phone | start | small | "?" 21px < 28px |
| escape | 5 | phone | start | small | "?" 21px < 28px |
| escape | 5 | phone | start | small | "?" 24px < 28px |
| escape | 5 | phone | start | small | "?" 24px < 28px |
| escape | 5 | phone | later | small | "?" 21px < 28px |
| escape | 5 | phone | later | small | "?" 21px < 28px |
| escape | 5 | phone | later | small | "?" 21px < 28px |
| escape | 5 | phone | later | small | "?" 24px < 28px |
| escape | 5 | phone | later | small | "?" 24px < 28px |
| fishing | 1 | phone | later | overlap | "20" × "3" 41% |
| fishing | 4 | tablet | later | overlap | "80" × "81" 29% |
| fishing | 5 | phone | later | overlap | "5" × "19" 28% |
| fishing | 5 | tablet | later | overlap | "40" × "1" 38% |
| frog | 1 | phone | later | small | "72" 26px < 28px |
| frog | 1 | phone | later | small | "74" 26px < 28px |
| frog | 1 | phone | later | small | "75" 26px < 28px |
| frog | 2 | phone | later | small | "24" 21px < 28px |
| frog | 2 | phone | later | small | "25" 22px < 28px |
| frog | 2 | phone | later | small | "26" 21px < 28px |
| frog | 2 | phone | later | small | "27" 21px < 28px |
| frog | 2 | phone | later | small | "28" 21px < 28px |
| frog | 2 | phone | later | small | "29" 22px < 28px |
| frog | 2 | phone | later | small | "30" 25px < 28px |
| frog | 2 | phone | later | small | "31" 22px < 28px |
| frog | 2 | phone | later | small | "32" 22px < 28px |
| frog | 2 | phone | later | small | "33" 22px < 28px |
| frog | 2 | phone | later | small | "34" 23px < 28px |
| frog | 2 | phone | later | small | "35" 23px < 28px |
| frog | 2 | phone | later | small | "36" 23px < 28px |
| frog | 2 | phone | later | small | "37" 23px < 28px |
| frog | 3 | phone | start | small | "12" 21px < 28px |
| frog | 3 | phone | start | small | "13" 21px < 28px |
| frog | 3 | phone | start | small | "14" 21px < 28px |
| frog | 3 | phone | start | small | "15" 21px < 28px |
| frog | 3 | phone | start | small | "16" 21px < 28px |
| frog | 3 | phone | start | small | "17" 22px < 28px |
| frog | 3 | phone | start | small | "18" 22px < 28px |
| frog | 3 | phone | start | small | "19" 22px < 28px |
| frog | 3 | phone | start | small | "20" 25px < 28px |
| frog | 3 | phone | start | small | "21" 22px < 28px |
| frog | 3 | phone | start | small | "22" 23px < 28px |
| frog | 3 | phone | start | small | "23" 23px < 28px |
| frog | 3 | phone | start | small | "24" 23px < 28px |
| frog | 3 | phone | start | small | "25" 25px < 28px |
| frog | 3 | phone | start | small | "26" 23px < 28px |
| frog | 3 | phone | later | small | "64" 21px < 28px |
| frog | 3 | phone | later | small | "65" 22px < 28px |
| frog | 3 | phone | later | small | "66" 21px < 28px |
| frog | 3 | phone | later | small | "67" 21px < 28px |
| frog | 3 | phone | later | small | "68" 21px < 28px |
| frog | 3 | phone | later | small | "69" 22px < 28px |
| frog | 3 | phone | later | small | "70" 25px < 28px |
| frog | 3 | phone | later | small | "71" 22px < 28px |
| frog | 3 | phone | later | small | "72" 22px < 28px |
| frog | 3 | phone | later | small | "73" 22px < 28px |
| frog | 3 | phone | later | small | "74" 23px < 28px |
| frog | 3 | phone | later | small | "75" 23px < 28px |
| frog | 3 | phone | later | small | "76" 23px < 28px |
| frog | 3 | phone | later | small | "77" 23px < 28px |
| frog | 4 | phone | start | small | "85" 21px < 28px |
| frog | 4 | phone | start | small | "86" 22px < 28px |
| frog | 4 | phone | start | small | "87" 21px < 28px |
| frog | 4 | phone | start | small | "88" 21px < 28px |
| frog | 4 | phone | start | small | "89" 21px < 28px |
| frog | 4 | phone | start | small | "90" 25px < 28px |
| frog | 4 | phone | start | small | "91" 22px < 28px |
| frog | 4 | phone | start | small | "92" 22px < 28px |
| frog | 4 | phone | start | small | "93" 22px < 28px |
| frog | 4 | phone | start | small | "94" 22px < 28px |
| frog | 4 | phone | start | small | "95" 23px < 28px |
| frog | 4 | phone | start | small | "96" 23px < 28px |
| frog | 4 | phone | start | small | "97" 23px < 28px |
| frog | 4 | phone | start | small | "98" 23px < 28px |
| frog | 4 | phone | start | small | "99" 23px < 28px |
| frog | 4 | phone | later | small | "84" 21px < 28px |
| frog | 4 | phone | later | small | "85" 21px < 28px |
| frog | 4 | phone | later | small | "86" 21px < 28px |
| frog | 4 | phone | later | small | "87" 21px < 28px |
| frog | 4 | phone | later | small | "88" 21px < 28px |
| frog | 4 | phone | later | small | "89" 22px < 28px |
| frog | 4 | phone | later | small | "90" 25px < 28px |
| frog | 4 | phone | later | small | "91" 22px < 28px |
| frog | 4 | phone | later | small | "92" 22px < 28px |
| frog | 4 | phone | later | small | "93" 22px < 28px |
| frog | 4 | phone | later | small | "94" 23px < 28px |
| frog | 4 | phone | later | small | "95" 23px < 28px |
| frog | 4 | phone | later | small | "96" 23px < 28px |
| frog | 4 | phone | later | small | "97" 25px < 28px |
| frog | 4 | phone | later | small | "98" 23px < 28px |
| frog | 5 | phone | start | small | "59" 21px < 28px |
| frog | 5 | phone | start | small | "60" 24px < 28px |
| frog | 5 | phone | start | small | "61" 21px < 28px |
| frog | 5 | phone | start | small | "62" 21px < 28px |
| frog | 5 | phone | start | small | "63" 21px < 28px |
| frog | 5 | phone | start | small | "64" 22px < 28px |
| frog | 5 | phone | start | small | "65" 22px < 28px |
| frog | 5 | phone | start | small | "66" 22px < 28px |
| frog | 5 | phone | start | small | "67" 22px < 28px |
| frog | 5 | phone | start | small | "68" 22px < 28px |
| frog | 5 | phone | start | small | "69" 23px < 28px |
| frog | 5 | phone | start | small | "70" 26px < 28px |
| frog | 5 | phone | start | small | "71" 25px < 28px |
| frog | 5 | phone | start | small | "72" 23px < 28px |
| pizza | 1 | phone | start | occluded | "★" behind map-life |
| pizza | 1 | phone | start | small | "55" 20px < 28px |
| pizza | 1 | phone | start | small | "2" 20px < 28px |
| pizza | 1 | phone | start | small | "?" 21px < 28px |
| pizza | 1 | phone | later | small | "2" 20px < 28px |
| pizza | 1 | phone | later | small | "29" 21px < 28px |
| pizza | 2 | phone | start | small | "64" 20px < 28px |
| pizza | 2 | phone | start | small | "1" 20px < 28px |
| pizza | 2 | phone | start | small | "?" 21px < 28px |
| pizza | 2 | phone | later | small | "4" 20px < 28px |
| pizza | 2 | phone | later | small | "57" 21px < 28px |
| pizza | 3 | phone | start | small | "32" 20px < 28px |
| pizza | 3 | phone | start | small | "4" 20px < 28px |
| pizza | 3 | phone | start | small | "?" 21px < 28px |
| pizza | 3 | phone | later | small | "7" 20px < 28px |
| pizza | 3 | phone | later | small | "18" 21px < 28px |
| pizza | 4 | phone | start | small | "30" 20px < 28px |
| pizza | 4 | phone | start | small | "6" 20px < 28px |
| pizza | 4 | phone | start | small | "?" 21px < 28px |
| pizza | 4 | phone | later | small | "5" 20px < 28px |
| pizza | 4 | phone | later | small | "79" 21px < 28px |
| pizza | 5 | phone | start | small | "2" 20px < 28px |
| pizza | 5 | phone | start | small | "81" 20px < 28px |
| pizza | 5 | phone | start | small | "?" 21px < 28px |
| pizza | 5 | phone | later | small | "1" 20px < 28px |
| pizza | 5 | phone | later | small | "67" 21px < 28px |
| race | 1 | desktop | start | small | "3" 21px < 24px |
| race | 1 | desktop | start | occluded | "3" behind stage-race |
| race | 1 | desktop | start | label-hud | "3" under hud-top |
| race | 1 | desktop | start | offscreen | "1" |
| race | 1 | desktop | start | offscreen | "2" |
| race | 1 | desktop | later | occluded | "3" behind stage-race |
| race | 1 | desktop | later | overlap | "3" × "4" 47% |
| race | 1 | desktop | later | overlap | "3" × "2" 81% |
| race | 1 | desktop | later | occluded | "4" behind stage-race |
| race | 1 | desktop | later | occluded | "2" behind stage-race |
| race | 1 | desktop | later | label-hud | "2" under hud-top |
| race | 1 | phone | start | small | "3" 10px < 28px |
| race | 1 | phone | start | occluded | "3" behind stage-race |
| race | 1 | phone | start | overlap | "3" × "1" 47% |
| race | 1 | phone | start | overlap | "3" × "2" 71% |
| race | 1 | phone | start | small | "1" 19px < 28px |
| race | 1 | phone | start | occluded | "1" behind stage-race |
| race | 1 | phone | start | small | "2" 13px < 28px |
| race | 1 | phone | start | occluded | "2" behind stage-race |
| race | 1 | phone | later | small | "3" 18px < 28px |
| race | 1 | phone | later | occluded | "3" behind stage-race |
| race | 1 | phone | later | overlap | "3" × "4" 87% |
| race | 1 | phone | later | small | "4" 12px < 28px |
| race | 1 | phone | later | occluded | "4" behind stage-race |
| race | 1 | phone | later | occluded | "2" behind stage-race |
| race | 1 | tablet | start | small | "3" 20px < 24px |
| race | 1 | tablet | start | occluded | "3" behind stage-race |
| race | 1 | tablet | start | overlap | "3" × "1" 65% |
| race | 1 | tablet | start | overlap | "3" × "2" 64% |
| race | 1 | tablet | start | occluded | "1" behind stage-race |
| race | 1 | tablet | start | occluded | "2" behind stage-race |
| race | 1 | tablet | later | occluded | "3" behind stage-race |
| race | 1 | tablet | later | overlap | "3" × "4" 100% |
| race | 1 | tablet | later | overlap | "3" × "2" 35% |
| race | 1 | tablet | later | small | "4" 23px < 24px |
| race | 1 | tablet | later | occluded | "4" behind stage-race |
| race | 1 | tablet | later | occluded | "2" behind stage-race |
| race | 2 | desktop | start | small | "3" 21px < 24px |
| race | 2 | desktop | start | occluded | "3" behind stage-race |
| race | 2 | desktop | start | label-hud | "3" under hud-top |
| race | 2 | desktop | start | offscreen | "1" |
| race | 2 | desktop | start | offscreen | "2" |
| race | 2 | desktop | later | occluded | "3" behind stage-race |
| race | 2 | desktop | later | overlap | "3" × "4" 47% |
| race | 2 | desktop | later | overlap | "3" × "2" 81% |
| race | 2 | desktop | later | occluded | "4" behind stage-race |
| race | 2 | desktop | later | occluded | "2" behind stage-race |
| race | 2 | desktop | later | label-hud | "2" under hud-top |
| race | 2 | phone | start | small | "3" 10px < 28px |
| race | 2 | phone | start | occluded | "3" behind stage-race |
| race | 2 | phone | start | overlap | "3" × "1" 30% |
| race | 2 | phone | start | overlap | "3" × "2" 77% |
| race | 2 | phone | start | small | "1" 20px < 28px |
| race | 2 | phone | start | occluded | "1" behind stage-race |
| race | 2 | phone | start | small | "2" 13px < 28px |
| race | 2 | phone | start | occluded | "2" behind stage-race |
| race | 2 | phone | later | small | "3" 19px < 28px |
| race | 2 | phone | later | occluded | "3" behind stage-race |
| race | 2 | phone | later | overlap | "3" × "4" 84% |
| race | 2 | phone | later | small | "4" 13px < 28px |
| race | 2 | phone | later | occluded | "4" behind stage-race |
| race | 2 | phone | later | occluded | "2" behind stage-race |
| race | 2 | tablet | start | small | "3" 20px < 24px |
| race | 2 | tablet | start | occluded | "3" behind stage-race |
| race | 2 | tablet | start | overlap | "3" × "1" 75% |
| race | 2 | tablet | start | overlap | "3" × "2" 60% |
| race | 2 | tablet | start | occluded | "1" behind stage-race |
| race | 2 | tablet | start | overlap | "1" × "2" 27% |
| race | 2 | tablet | start | occluded | "2" behind stage-race |
| race | 2 | tablet | later | occluded | "3" behind stage-race |
| race | 2 | tablet | later | overlap | "3" × "4" 100% |
| race | 2 | tablet | later | overlap | "3" × "2" 38% |
| race | 2 | tablet | later | small | "4" 23px < 24px |
| race | 2 | tablet | later | occluded | "4" behind stage-race |
| race | 2 | tablet | later | occluded | "2" behind stage-race |
| race | 3 | desktop | start | small | "3" 21px < 24px |
| race | 3 | desktop | start | occluded | "3" behind stage-race |
| race | 3 | desktop | start | label-hud | "3" under hud-top |
| race | 3 | desktop | start | offscreen | "1" |
| race | 3 | desktop | start | offscreen | "2" |
| race | 3 | desktop | later | occluded | "3" behind stage-race |
| race | 3 | desktop | later | overlap | "3" × "4" 47% |
| race | 3 | desktop | later | overlap | "3" × "2" 81% |
| race | 3 | desktop | later | occluded | "4" behind stage-race |
| race | 3 | desktop | later | occluded | "2" behind stage-race |
| race | 3 | desktop | later | label-hud | "2" under hud-top |
| race | 3 | phone | start | small | "3" 10px < 28px |
| race | 3 | phone | start | occluded | "3" behind stage-race |
| race | 3 | phone | start | overlap | "3" × "2" 82% |
| race | 3 | phone | start | small | "1" 20px < 28px |
| race | 3 | phone | start | occluded | "1" behind stage-race |
| race | 3 | phone | start | small | "2" 14px < 28px |
| race | 3 | phone | start | occluded | "2" behind stage-race |
| race | 3 | phone | later | small | "3" 19px < 28px |
| race | 3 | phone | later | occluded | "3" behind stage-race |
| race | 3 | phone | later | overlap | "3" × "4" 82% |
| race | 3 | phone | later | small | "4" 13px < 28px |
| race | 3 | phone | later | occluded | "4" behind stage-race |
| race | 3 | phone | later | occluded | "2" behind stage-race |
| race | 3 | tablet | start | small | "3" 20px < 24px |
| race | 3 | tablet | start | occluded | "3" behind stage-race |
| race | 3 | tablet | start | overlap | "3" × "1" 65% |
| race | 3 | tablet | start | overlap | "3" × "2" 64% |
| race | 3 | tablet | start | occluded | "1" behind stage-race |
| race | 3 | tablet | start | occluded | "2" behind stage-race |
| race | 3 | tablet | later | occluded | "3" behind stage-race |
| race | 3 | tablet | later | overlap | "3" × "4" 100% |
| race | 3 | tablet | later | overlap | "3" × "2" 35% |
| race | 3 | tablet | later | small | "4" 23px < 24px |
| race | 3 | tablet | later | occluded | "4" behind stage-race |
| race | 3 | tablet | later | occluded | "2" behind stage-race |
| race | 4 | desktop | start | small | "3" 21px < 24px |
| race | 4 | desktop | start | occluded | "3" behind stage-race |
| race | 4 | desktop | start | label-hud | "3" under hud-top |
| race | 4 | desktop | start | offscreen | "1" |
| race | 4 | desktop | start | offscreen | "2" |
| race | 4 | desktop | later | occluded | "3" behind stage-race |
| race | 4 | desktop | later | overlap | "3" × "4" 47% |
| race | 4 | desktop | later | overlap | "3" × "2" 81% |
| race | 4 | desktop | later | occluded | "4" behind stage-race |
| race | 4 | desktop | later | occluded | "2" behind stage-race |
| race | 4 | desktop | later | label-hud | "2" under hud-top |
| race | 4 | phone | start | small | "3" 10px < 28px |
| race | 4 | phone | start | occluded | "3" behind stage-race |
| race | 4 | phone | start | overlap | "3" × "2" 80% |
| race | 4 | phone | start | small | "1" 20px < 28px |
| race | 4 | phone | start | occluded | "1" behind stage-race |
| race | 4 | phone | start | small | "2" 13px < 28px |
| race | 4 | phone | start | occluded | "2" behind stage-race |
| race | 4 | phone | later | small | "3" 19px < 28px |
| race | 4 | phone | later | occluded | "3" behind stage-race |
| race | 4 | phone | later | overlap | "3" × "4" 84% |
| race | 4 | phone | later | small | "4" 13px < 28px |
| race | 4 | phone | later | occluded | "4" behind stage-race |
| race | 4 | phone | later | occluded | "2" behind stage-race |
| race | 4 | tablet | start | small | "3" 20px < 24px |
| race | 4 | tablet | start | occluded | "3" behind stage-race |
| race | 4 | tablet | start | overlap | "3" × "1" 65% |
| race | 4 | tablet | start | overlap | "3" × "2" 64% |
| race | 4 | tablet | start | occluded | "1" behind stage-race |
| race | 4 | tablet | start | occluded | "2" behind stage-race |
| race | 4 | tablet | later | occluded | "3" behind stage-race |
| race | 4 | tablet | later | overlap | "3" × "4" 100% |
| race | 4 | tablet | later | overlap | "3" × "2" 29% |
| race | 4 | tablet | later | small | "4" 23px < 24px |
| race | 4 | tablet | later | occluded | "4" behind stage-race |
| race | 4 | tablet | later | occluded | "2" behind stage-race |
| race | 5 | desktop | start | small | "3" 21px < 24px |
| race | 5 | desktop | start | occluded | "3" behind stage-race |
| race | 5 | desktop | start | label-hud | "3" under hud-top |
| race | 5 | desktop | start | offscreen | "1" |
| race | 5 | desktop | start | offscreen | "2" |
| race | 5 | desktop | later | occluded | "3" behind stage-race |
| race | 5 | desktop | later | overlap | "3" × "4" 47% |
| race | 5 | desktop | later | overlap | "3" × "2" 81% |
| race | 5 | desktop | later | occluded | "4" behind stage-race |
| race | 5 | desktop | later | occluded | "2" behind stage-race |
| race | 5 | desktop | later | label-hud | "2" under hud-top |
| race | 5 | phone | start | small | "3" 10px < 28px |
| race | 5 | phone | start | occluded | "3" behind stage-race |
| race | 5 | phone | start | overlap | "3" × "2" 84% |
| race | 5 | phone | start | small | "1" 21px < 28px |
| race | 5 | phone | start | occluded | "1" behind stage-race |
| race | 5 | phone | start | small | "2" 14px < 28px |
| race | 5 | phone | start | occluded | "2" behind stage-race |
| race | 5 | phone | later | small | "3" 19px < 28px |
| race | 5 | phone | later | occluded | "3" behind stage-race |
| race | 5 | phone | later | overlap | "3" × "4" 81% |
| race | 5 | phone | later | small | "4" 13px < 28px |
| race | 5 | phone | later | occluded | "4" behind stage-race |
| race | 5 | phone | later | overlap | "4" × "5" 27% |
| race | 5 | phone | later | small | "5" 10px < 28px |
| race | 5 | phone | later | occluded | "5" behind stage-race |
| race | 5 | tablet | start | small | "3" 20px < 24px |
| race | 5 | tablet | start | occluded | "3" behind stage-race |
| race | 5 | tablet | start | overlap | "3" × "1" 76% |
| race | 5 | tablet | start | overlap | "3" × "2" 60% |
| race | 5 | tablet | start | occluded | "1" behind stage-race |
| race | 5 | tablet | start | overlap | "1" × "2" 28% |
| race | 5 | tablet | start | occluded | "2" behind stage-race |
| race | 5 | tablet | later | occluded | "3" behind stage-race |
| race | 5 | tablet | later | overlap | "3" × "4" 100% |
| race | 5 | tablet | later | overlap | "3" × "2" 38% |
| race | 5 | tablet | later | small | "4" 23px < 24px |
| race | 5 | tablet | later | occluded | "4" behind stage-race |
| race | 5 | tablet | later | occluded | "2" behind stage-race |
| scale | 2 | desktop | later | occluded | "2" behind particles-cpu |
| slime | 1 | desktop | later | occluded | "-9" behind map-life |
| train | 1 | desktop | later | offscreen | "73" |
| train | 1 | desktop | later | offscreen | "67" |
| train | 1 | tablet | later | offscreen | "18" |
| train | 2 | desktop | later | offscreen | "84" |
| train | 2 | desktop | later | offscreen | "77" |
| train | 2 | desktop | later | occluded | "?" behind Mesh |
| train | 2 | tablet | later | offscreen | "38" |
| train | 3 | desktop | later | offscreen | "7" |
| train | 3 | desktop | later | offscreen | "10" |
| train | 3 | tablet | later | offscreen | "14" |
| train | 4 | desktop | later | offscreen | "39" |
| train | 4 | desktop | later | offscreen | "35" |
| train | 4 | tablet | later | offscreen | "44" |
| train | 5 | desktop | later | offscreen | "45" |
| train | 5 | desktop | later | offscreen | "43" |
| train | 5 | tablet | later | offscreen | "43" |
| train | 5 | tablet | later | offscreen | "51" |
| zombie | 2 | phone | later | label-hud | "10" under goal |
| zombie | 4 | phone | start | label-hud | "19" under goal |
