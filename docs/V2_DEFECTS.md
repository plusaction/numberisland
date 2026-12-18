# v2 장면 검사 결함표 (자동 생성 — `pnpm audit:scenes` → `pnpm audit:report`)

장면 84개 · 결함 **354개** · 기준: 숫자 글자 높이 폰 ≥ 28px/그 밖 ≥ 24px, 숫자끼리 겹침 ≤ 25%, 가림·화면 밖·HUD 밑 없음, 오류 없음.

| 놀이 | small | overlap | occluded | offscreen | target-off | target-hud | label-hud | error | 합 |
|---|---|---|---|---|---|---|---|---|---|
| cardbattle | 30 | 0 | 30 | 0 | 0 | 0 | 0 | 0 | 60 |
| escape | 50 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50 |
| fishing | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| frog | 90 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 90 |
| pizza | 80 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 81 |
| race | 26 | 13 | 30 | 0 | 0 | 0 | 0 | 0 | 69 |
| zombie | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 2 |

## 결함 목록

| 놀이 | 맵 | 화면 | 때 | 종류 | 내용 |
|---|---|---|---|---|---|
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
| fishing | 5 | phone | later | overlap | "5" × "19" 28% |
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
| pizza | 1 | phone | start | small | "★" 14px < 28px |
| pizza | 1 | phone | start | small | "★" 14px < 28px |
| pizza | 1 | phone | start | occluded | "★" behind map-life |
| pizza | 1 | phone | start | small | "★" 14px < 28px |
| pizza | 1 | phone | start | small | "★" 14px < 28px |
| pizza | 1 | phone | start | small | "★" 14px < 28px |
| pizza | 1 | phone | start | small | "55" 20px < 28px |
| pizza | 1 | phone | start | small | "2" 20px < 28px |
| pizza | 1 | phone | start | small | "+" 22px < 28px |
| pizza | 1 | phone | start | small | "?" 21px < 28px |
| pizza | 1 | phone | later | small | "★" 17px < 28px |
| pizza | 1 | phone | later | small | "★" 14px < 28px |
| pizza | 1 | phone | later | small | "★" 14px < 28px |
| pizza | 1 | phone | later | small | "★" 14px < 28px |
| pizza | 1 | phone | later | small | "★" 14px < 28px |
| pizza | 1 | phone | later | small | "2" 20px < 28px |
| pizza | 1 | phone | later | small | "29" 21px < 28px |
| pizza | 2 | phone | start | small | "★" 14px < 28px |
| pizza | 2 | phone | start | small | "★" 14px < 28px |
| pizza | 2 | phone | start | small | "★" 14px < 28px |
| pizza | 2 | phone | start | small | "★" 14px < 28px |
| pizza | 2 | phone | start | small | "★" 14px < 28px |
| pizza | 2 | phone | start | small | "64" 20px < 28px |
| pizza | 2 | phone | start | small | "1" 20px < 28px |
| pizza | 2 | phone | start | small | "+" 22px < 28px |
| pizza | 2 | phone | start | small | "?" 21px < 28px |
| pizza | 2 | phone | later | small | "★" 17px < 28px |
| pizza | 2 | phone | later | small | "★" 14px < 28px |
| pizza | 2 | phone | later | small | "★" 14px < 28px |
| pizza | 2 | phone | later | small | "★" 14px < 28px |
| pizza | 2 | phone | later | small | "★" 14px < 28px |
| pizza | 2 | phone | later | small | "4" 20px < 28px |
| pizza | 2 | phone | later | small | "57" 21px < 28px |
| pizza | 3 | phone | start | small | "★" 14px < 28px |
| pizza | 3 | phone | start | small | "★" 14px < 28px |
| pizza | 3 | phone | start | small | "★" 14px < 28px |
| pizza | 3 | phone | start | small | "★" 14px < 28px |
| pizza | 3 | phone | start | small | "★" 14px < 28px |
| pizza | 3 | phone | start | small | "32" 20px < 28px |
| pizza | 3 | phone | start | small | "4" 20px < 28px |
| pizza | 3 | phone | start | small | "+" 22px < 28px |
| pizza | 3 | phone | start | small | "?" 21px < 28px |
| pizza | 3 | phone | later | small | "★" 17px < 28px |
| pizza | 3 | phone | later | small | "★" 14px < 28px |
| pizza | 3 | phone | later | small | "★" 14px < 28px |
| pizza | 3 | phone | later | small | "★" 14px < 28px |
| pizza | 3 | phone | later | small | "★" 14px < 28px |
| pizza | 3 | phone | later | small | "7" 20px < 28px |
| pizza | 3 | phone | later | small | "18" 21px < 28px |
| pizza | 4 | phone | start | small | "★" 14px < 28px |
| pizza | 4 | phone | start | small | "★" 14px < 28px |
| pizza | 4 | phone | start | small | "★" 14px < 28px |
| pizza | 4 | phone | start | small | "★" 14px < 28px |
| pizza | 4 | phone | start | small | "★" 14px < 28px |
| pizza | 4 | phone | start | small | "30" 20px < 28px |
| pizza | 4 | phone | start | small | "6" 20px < 28px |
| pizza | 4 | phone | start | small | "+" 22px < 28px |
| pizza | 4 | phone | start | small | "?" 21px < 28px |
| pizza | 4 | phone | later | small | "★" 17px < 28px |
| pizza | 4 | phone | later | small | "★" 14px < 28px |
| pizza | 4 | phone | later | small | "★" 14px < 28px |
| pizza | 4 | phone | later | small | "★" 14px < 28px |
| pizza | 4 | phone | later | small | "★" 14px < 28px |
| pizza | 4 | phone | later | small | "5" 20px < 28px |
| pizza | 4 | phone | later | small | "79" 21px < 28px |
| pizza | 5 | phone | start | small | "★" 14px < 28px |
| pizza | 5 | phone | start | small | "★" 14px < 28px |
| pizza | 5 | phone | start | small | "★" 14px < 28px |
| pizza | 5 | phone | start | small | "★" 14px < 28px |
| pizza | 5 | phone | start | small | "★" 14px < 28px |
| pizza | 5 | phone | start | small | "2" 20px < 28px |
| pizza | 5 | phone | start | small | "81" 20px < 28px |
| pizza | 5 | phone | start | small | "+" 22px < 28px |
| pizza | 5 | phone | start | small | "?" 21px < 28px |
| pizza | 5 | phone | later | small | "★" 17px < 28px |
| pizza | 5 | phone | later | small | "★" 14px < 28px |
| pizza | 5 | phone | later | small | "★" 14px < 28px |
| pizza | 5 | phone | later | small | "★" 14px < 28px |
| pizza | 5 | phone | later | small | "★" 14px < 28px |
| pizza | 5 | phone | later | small | "1" 20px < 28px |
| pizza | 5 | phone | later | small | "67" 21px < 28px |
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
| zombie | 2 | phone | later | label-hud | "10" under goal |
| zombie | 4 | phone | start | label-hud | "19" under goal |
