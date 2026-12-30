# CURRICULUM_VERIFY — 교과 정렬 확인표

> 자동 생성: `pnpm curriculum:verify` (원본: `src/domain/curriculum/curriculum.ts`). 직접 수정하지 마세요.
> **부모/교사 확인 방법**: 아이 교과서(출판사·개정 연도)의 차례와 아래 "학기·내용"을 대조하고, 맨 아래 서명란에 결과를 적어 주세요(QUALITY96 E2b).

| 레벨 | 밴드 | 학기 | 내용 | 스킬 | 수 범위 | 받아올림 | 표현 | 확인 상태 | 근거·메모 | 생성 예시 |
|---|---|---|---|---|---|---|---|---|---|---|
| L0_1 | 0 | 1-1 | 9 이내 덧셈·뺄셈, 가르기·모으기 | COMPOSE_10, ADD_NOCARRY, SUB_NOBORROW, MISSING_TERM, COMPARE_EXPR | ≤9 | none | dots, tenframe, numberline | ✅ confirmed | 1-1 덧셈과 뺄셈 단원: 합이 9 이하, 한 자리 수 뺄셈, 가르기·모으기 | 5 + 3 = 8<br>3 + 2 = 5<br>8 − 1 = 7<br>□ + 0 = 8 → □=8<br>6+1 vs 4 → 7 |
| A1 | A | 1-2 | 100까지의 수: 자릿값·뛰어 세기·크기 비교 | PLACE_VALUE, SKIP_COUNT, COMPARE_EXPR | ≤100 | none | blocks, numberline, tenframe | ✅ confirmed | 1-2 "100까지의 수" 단원(십·일, 뛰어 세기, 크기 비교) | 50 + 4 = 54<br>70, 60, 50, □, 30 → 40<br>86 vs 26 → 86 |
| A2 | A | 1-2 | 20 이내 받아올림 덧셈·받아내림 뺄셈 (10 만들기) | ADD_CARRY, SUB_BORROW, COMPOSE_10, MISSING_TERM | ≤20 | always | tenframe, dots, numberline | 🟡 partial | 1-2 "덧셈과 뺄셈(2)/(3)": 10 만들기, (몇)+(몇)=(십몇), (십몇)-(몇)=(몇). 출판사별 배열 확인 필요 | 7 + 5 = 12<br>14 − 9 = 5<br>6 + 7 + 4 = 17<br>□ − 8 = 5 → □=13 |
| A3 | A | 1-2 | (두 자리) ± (한 자리) | ADD_NOCARRY, SUB_NOBORROW | ≤99 | none | blocks, numberline, column | 🟡 partial | 1-2 두 자리 수 덧셈·뺄셈. 받아올림 포함 여부는 출판사별 확인 필요 | 92 + 2 = 94<br>65 − 2 = 63 |
| A4 | A | 1-2 | (두 자리) ± (두 자리), 받아올림·내림 없음 | ADD_NOCARRY, SUB_NOBORROW, MISSING_TERM, ESTIMATE_CLOSE | ≤99 | none | blocks, column, numberline | 🟡 partial | 1-2 "덧셈과 뺄셈(1)": (몇십몇)±(몇십몇) 받아올림 없음 | 24 + 52 = 76<br>96 − 73 = 23<br>16 + □ = 38 → □=22<br>19+40 vs 42+31 (목표 56) → 59 |
| A5 | A | 2-1 | (두 자리) ± (두 자리), 받아올림·내림 있음, 세로셈 | ADD_CARRY, SUB_BORROW | ≤99 | always | column, blocks | 🟡 partial | 일부 자료에서 1-2 포함, 다른 판에서는 2-1 "덧셈과 뺄셈" 단원. 교과서 대조 필요 | 14 + 67 = 81<br>97 − 88 = 9 |
| A6 | A | 1-2 | 세 수 덧셈·뺄셈, □ 채우기, 짧은 문장제 | THREE_TERM, MISSING_TERM, WORD, COMPARE_EXPR | ≤99 | none | dots, numberline, blocks | 🟡 partial | 1-2 세 수의 덧셈과 뺄셈(한 자리 수), □가 있는 식. 문장제는 교과서 활동 수준으로 가정 | 1 + 3 + 1 = 5<br>55 − □ = 53 → □=2<br>34 − 2 = 32<br>40 vs 35+4 → 40 |
| B1 | B | 2-1 | 세 자리 수: 자릿값·크기 비교·뛰어 세기 | PLACE_VALUE, SKIP_COUNT, COMPARE_EXPR | ≤999 | none | blocks, numberline | ✅ confirmed | 2-1 "세 자리 수" 단원(백·십·일, 뛰어 세기, 크기 비교) | 932의 십의 자리 → 3<br>92, □, 94, 95, 96 → 93<br>908 vs 980 → 980 |
| B2 | B | 2-1 | (두 자리) + (두 자리), 합이 세 자리 (받아올림) | ADD_CARRY | ≤198 | always | column, blocks | 🟠 assumed | 2-1 "덧셈과 뺄셈" 단원으로 가정 | 76 + 64 = 140 |
| B3 | B | 2-1 | 받아내림 뺄셈 완성, 세 수 계산 | SUB_BORROW, THREE_TERM | ≤199 | always | column, blocks, numberline | 🟠 assumed | 2-1 "덧셈과 뺄셈" 단원(받아내림, 세 수의 계산)으로 가정 | 66 − 38 = 28<br>57 + 82 + 44 = 183 |
| B4 | B | 2-1 | 덧셈과 뺄셈의 관계, □ 구하기 | RELATION, MISSING_TERM, ESTIMATE_CLOSE | ≤199 | some | numberline, blocks | 🟡 partial | 2-1 "덧셈과 뺄셈" 단원의 관계·□ 구하기 차시 | 141 − 84 = 57<br>□ − 69 = 21 → □=90<br>42+51 vs 199-94 (목표 110) → 105 |
| B5 | B | 2-1 | 문장제, 같은 수 여러 번 더하기 | WORD, REPEATED_ADD | ≤199 | some | dots, blocks, numberline | 🟠 assumed | 2-1 "곱셈" 단원 도입(묶어 세기, 몇의 몇 배)로 가정 | 34 + 41 = 75<br>9 + 9 + 9 = 27 |
| C1 | C | 2-2 | 네 자리 수: 자릿값·뛰어 세기 | PLACE_VALUE, SKIP_COUNT, COMPARE_EXPR | ≤9999 | none | blocks, numberline | ✅ confirmed | 2-2 "네 자리 수" 단원 | 7000 + 700 + 60 + 2 = 7762<br>1300, 1400, 1500, □, 1700 → 1600<br>5947 vs 5847 → 5947 |
| C2 | C | 2-2 | 네 자리 수 범위의 몇백·몇십 덧셈·뺄셈 | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, SUB_BORROW | ≤9999 | some | blocks, column | 🟠 assumed | 2-2 네 자리 수 뛰어 세기와 연계한 몇백 단위 계산으로 가정 | 7400 + 80 = 7480<br>2610 + 800 = 3410<br>7620 − 200 = 7420<br>2390 − 600 = 1790 |
| C3 | C | 2-2 | (세 자리) ± (두 자리), 받아올림·내림 포함 | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, SUB_BORROW, MISSING_TERM | ≤999 | some | column, blocks, numberline | 🟠 assumed | 교과 근거 약함(3-1 단원 일부). 2-2 확장으로 가정 — 대조 필요 | 554 + 33 = 587<br>91 + 313 = 404<br>552 − 41 = 511<br>575 − 80 = 495<br>□ − 65 = 754 → □=819 |
| C4 | C | 3-1 | [선행·도전] (세 자리) ± (세 자리) | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, SUB_BORROW | ≤1998 | some | column, blocks | ⭐ 선행(교과 초과) | 3-1 "덧셈과 뺄셈" 단원 내용(교과 초과 선행). 부모가 끌 수 있음 | 757 + 200 = 957<br>401 + 816 = 1217<br>484 − 324 = 160<br>674 − 638 = 36 |
| C5 | C | 2-2 | 혼합 세 수, 문장제, 반복 덧셈·뛰어 세기(2~9) | THREE_TERM, WORD, REPEATED_ADD, SKIP_COUNT | ≤999 | some | numberline, dots, column | 🟠 assumed | 2-2 "곱셈구구" 단원과 연계한 뛰어 세기·반복 덧셈으로 가정 | 28 + 29 + 79 = 136<br>574 + 47 = 621<br>7 + 7 + 7 + 7 = 28<br>24, 30, 36, 42, □ → 48 |

## 숫자 단계 ①~⑤ (섬에서 고르는 하나의 난이도, D61·D78)

> 놀이는 모두 섬에서 고른 단계의 모양으로만 문제를 냅니다(자릿수가 단계를 벗어나지 않음). 받아올림·내림은 두 번 연속 맞히면 절반쯤 섞이고, 틀리면 다시 빠집니다. 자주 하는 실수가 받아올림·내림이면 3번째와 6번째 문제에서는 기다리지 않고 냅니다(D140). 두 번 연속 첫 시도 오답이면 같은 단계의 가장 쉬운 모양(D80). ④⑤는 진도보다 높은 레벨을 쓰지 않습니다(7.5). 진도 설정이 1학년이면 ③까지, 2-1이면 ④, 2-2면 ⑤까지 보입니다.

| 단계 | 진도 | 받아올림 없음: 원천 | 예시 | 받아올림·내림: 원천 | 예시 | 교과 메모 |
|---|---|---|---|---|---|---|
| ① 한 자리 | 1-1~ | L0_1 ADD_NOCARRY, L0_1 SUB_NOBORROW, L0_1 MISSING_TERM, L0_1 COMPOSE_10, L0_1 COMPARE_EXPR, A6 THREE_TERM | 3 + 2 = 5<br>9 − 8 = 1<br>0 + □ = 7 | A2 ADD_CARRY, A2 COMPOSE_10 | 8 + 5 = 13<br>3 + □ = 10 | 1-1 9 이내 + / −. 받아올림은 1-2 "(몇)+(몇)=(십몇)"(A2) — 잘 맞히면 섞임 |
| ② 두 자리와 한 자리 | 1-2~ | A3 ADD_NOCARRY, A3 SUB_NOBORROW | 22 + 6 = 28<br>87 − 4 = 83 | A3 ADD_CARRY, A3 SUB_BORROW, A2 SUB_BORROW | 55 + 9 = 64<br>41 − 7 = 34<br>11 − 2 = 9 | 받아올림 없는 (두 자리)±(한 자리)는 1-2. **받아올림 있는 27+5·32−8은 2-1 내용** — D61: 단계 안에서 잘 맞히면 섞고, 틀리면 빠짐 |
| ③ 두 자리끼리 | 1-2~ | A4 ADD_NOCARRY, A4 SUB_NOBORROW, A4 MISSING_TERM | 41 + 21 = 62<br>78 − 77 = 1<br>44 − □ = 13 | A5 ADD_CARRY, A5 SUB_BORROW | 15 + 68 = 83<br>32 − 16 = 16 | 받아올림 없는 (두 자리)±(두 자리)는 1-2 "덧셈과 뺄셈(1)". **받아올림 있는 38+24(A5)는 2-1** — D61로 ③ 안에 둠(진도 1-2라도 잘 맞히면 나옴) |
| ④ 세 자리 | 2-1~ | B1 ADD_NOCARRY, B1 SUB_NOBORROW, C3 ADD_NOCARRY, C3 SUB_NOBORROW | 300 + 400 = 700<br>700 − 500 = 200<br>71 + 706 = 777 | B2 ADD_CARRY, B3 SUB_BORROW, B4 MISSING_TERM, C3 ADD_CARRY, C3 SUB_BORROW | 23 + 99 = 122<br>192 − 63 = 129<br>179 − □ = 117 | 진도 2-1부터 열림(D78). 2-1: 받아올림 없음 = 세 자리 수의 몇십·몇백 뛰어 세기(B1), 받아올림 = 합이 세 자리인 (두 자리)+(두 자리)(B2)와 그 뺄셈·□(B3·B4). **(세 자리)±(두 자리)(C3, 교과 근거 약함)는 진도 2-2일 때만** 섞임(7.5) |
| ⑤ 네 자리 | 2-2 | C2 ADD_NOCARRY, C2 SUB_NOBORROW | 2100 + 200 = 2300<br>4680 − 50 = 4630 | C2 ADD_CARRY, C2 SUB_BORROW | 5870 + 90 = 5960<br>7920 − 70 = 7850 | 진도 2-2에서만 열림(D78). 2-2 "네 자리 수"의 몇백·몇십 덧셈·뺄셈(C2, 가정) |

### 모든 놀이에 걸리는 규칙 (D110·D111, `tests/unit/curriculum-review.test.ts`가 24놀이의 실제 문제로 검사)

- 1학년 진도의 세 수: 부호는 한 가지(더하기만 또는 빼기만), 합이 9를 넘으면 두 수가 10이 되는 짝이 꼭 있음. 섞인 세 수(8 + 5 − 3)는 2-1부터.
- 103 − 66처럼 십의 자리가 비어 백에서 빌려 오는 빼기는 어느 놀이에도 나오지 않음(3-1 내용).
- 받아올림 없는 문제에는 비눗방울·저울의 다른 쪽 식에도 받아올림이 없음(10 가르기만 예외).
- 힌트의 시범 문제는 본 문제와 부호가 같고 받아올림·내림이 더 많지 않음. 한 판에 같은 문제가 두 번 나오지 않고, 다음 판은 바로 앞 두 판의 문제를 피함.
- 첫 화면의 배치 놀이도 같은 규칙: 부호가 섞인 세 수와 103 − 67 꼴은 내지 않음.
- 조개 가족은 진도가 1학년이면 단계 ③에서도 받아올림이 없음(식의 관계와 받아올림을 한꺼번에 묻지 않음, D61의 예외). 2-1부터 섞임.
- ④⑤의 받아올림 없는 문제는 몇백과 몇십을 한 번만 골라 고르게 냄. 몇백끼리(300 + 400)만 이어지지 않음(`tests/unit/first-questions.test.ts`).
- **두 번째 답**(꿀벌·폭탄·슬라임·저울, V3.1): 물은 문제와 같은 규칙을 지킴. 자릿수가 같고, 몇십·몇백 문제의 짝은 몇십·몇백이고, 받아올림·내림이 더 많지 않고, 103 − 66 꼴이 아님. 1학년 진도의 세 수는 모두 한 자리이고, 합이 9를 넘으면 10이 되는 짝이 있음. 저울은 추 하나로도, 작은 추 둘로도 맞출 수 있음(`tests/unit/curriculum-review.test.ts`).
- **맞는 길이 하나 더**(v4.0, D141): 개구리·로켓은 두 번에 나눠 감. 나눈 수는 원래 수와 같은 자리로 나누고(8 + 5 → 2, 3 · 8200 − 900 → 200, 700 · 27 + 15 → 10, 5) 10을 거치면 두 장이 같아지는 8 + 4 같은 문제는 한 길만 둠. 기차는 같은 수를 원래 식만큼 쉬운 두 수로 나눠 실음. 물고기 떼는 더하기 이야기에 5 + 8도 맞음(빼기 이야기에도 뒤집힌 짝이 똑같이 나와 부호를 알려 주지 않음).
- **이렇게도 풀 수 있어**(v4.0, D142): 결과 화면의 그림. 10 먼저, 몇십 먼저, 쌍둥이 수, 이어 세기, 10이 되는 둘. "더 더하고 되돌리기"(57 + 18 = 57 + 20 − 2)는 2-1부터, 받아올림·내림이 있을 때만.
- **교과서로 확인할 것**: 1학년 진도에서도 단계 ③을 고르면 24 + 37 같은 받아올림이 나옴(사용자 결정 D61). 132 − 47, 네 자리 ±몇백·몇십, 718 − 91 꼴.

### 놀이별 단계 상한

> 섬에서 ④⑤를 골라도 상한이 ③인 놀이는 ③으로 냅니다. "기록하는 스킬"은 숙달도와 오늘의 추천에 쓰입니다.

| 놀이 | 상한 | 기록하는 스킬 |
|---|---|---|
| 폭탄 해체반 | ⑤ | ADD_CARRY, SUB_BORROW, PLACE_VALUE, THREE_TERM |
| 좀비 숫자 막기 | ③ | SUB_NOBORROW, SUB_BORROW, ADD_NOCARRY |
| 숫자 낚시 | ⑤ | ADD_CARRY, SUB_BORROW, MISSING_TERM |
| 슬라임 합체 | ⑤ | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, COMPOSE_10 |
| 이상한 자물쇠 방탈출 | ③ | MISSING_TERM, ADD_CARRY, THREE_TERM |
| 피자 가게 | ③ | ADD_CARRY, SUB_BORROW, RELATION |
| 숫자 카드 배틀 | ⑤ | ADD_CARRY, SUB_NOBORROW, COMPARE_EXPR |
| 정답 달리기 레이스 | ⑤ | ADD_CARRY, SUB_BORROW, SKIP_COUNT |
| 개구리 징검다리 | ③ | SKIP_COUNT, COMPOSE_10, MISSING_TERM |
| 시소 저울 | ③ | RELATION, MISSING_TERM, ADD_CARRY |
| 과일 가게 10상자 | ③ | PLACE_VALUE, ADD_CARRY, SUB_BORROW |
| 비눗방울 공방 | ③ | COMPARE_EXPR, ADD_NOCARRY, SUB_NOBORROW |
| 무지개 기차 | ③ | SKIP_COUNT, PLACE_VALUE |
| 꿀벌 꽃길 | ③ | THREE_TERM, COMPOSE_10, ADD_CARRY |
| 블록 성 쌓기 | ③ | PLACE_VALUE, MISSING_TERM |
| 로켓 착륙 | ⑤ | SUB_NOBORROW, SUB_BORROW, THREE_TERM |
| 숫자 엘리베이터 | ⑤ | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, SUB_BORROW, MISSING_TERM |
| 동전 시장 | ⑤ | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, SUB_BORROW, MISSING_TERM |
| 캥거루 뛰어 세기 | ⑤ | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, SUB_BORROW, MISSING_TERM |
| 택배 배달 | ⑤ | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, SUB_BORROW |
| 문어 계산대 | ③ | THREE_TERM, COMPOSE_10, ADD_CARRY |
| 조개 가족 | ③ | RELATION, MISSING_TERM |
| 물고기 떼 길 | ⑤ | WORD, ADD_CARRY, SUB_BORROW |
| 잠수함 깊이 | ④ | ADD_NOCARRY, ADD_CARRY, SUB_NOBORROW, SUB_BORROW |

## 사람 확인 (E2b)

| 날짜 | 확인자 | 교과서(출판사/연도) | 일치하지 않는 레벨 | 메모 |
|---|---|---|---|---|
|  |  |  |  |  |
