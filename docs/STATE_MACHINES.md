# 상태 머신 (자동 생성 — 직접 고치지 말 것)

`pnpm machines:doc`이 코드의 전이표에서 이 문서를 만든다(`tools/machines-doc.ts`). 표를 고치면 문서·테스트가 따라온다.

- 정의: `src/domain/fsm.ts`(도구), `src/application/machines.ts`(화면·세션), 각 `src/stages/<id>/rules.ts`의 `*_PHASES`(스테이지 단계).
- 강제: `store.go()`는 화면 머신에 없는 이동을 거부, `tests/replay/phases.test.ts`는 놀이 중 일어난 모든 단계 전이가 표에 있는지 확인, `tests/unit/machines.test.ts`는 화면·세션 머신.

## 에이전트·테스트용 빠른 조회

| 무엇 | 어디서 |
|---|---|
| 지금 화면, 갈 수 있는 다음 화면, 스테이지 단계 | 브라우저 콘솔 `__game.snapshot()` |
| 스테이지가 지금 입력을 받는가 | `__stage.info().acceptsInput` (= 단계 표의 `input` + 튜토리얼 잠금 아님) |
| 세션 상태(튜토리얼/놀이/힌트/끝) | DOM `[data-testid=stage]`의 `data-session` 속성 |
| 한 문제 풀기(같은 입력 경로) | `__stage.solveOne()` — `acceptsInput`일 때만 효과 |

## 1. 화면 흐름 (`SCREENS`)

```mermaid
stateDiagram-v2
  [*] --> boot
  boot --> welcome: profile.none
  boot --> placement: profile.new
  boot --> hub: profile.placed
  welcome --> placement: profile.new
  placement --> hub: placement.done
  hub --> intro: stage.pick
  intro --> hub: back
  intro --> stage: stage.start
  stage --> hub: back
  stage --> result: round.finish
  stage --> stage: again
  result --> hub: back
  result --> stage: again
```

## 2. 스테이지 세션 (`SESSION`)

한 스테이지 안에서의 진행: 무언 튜토리얼 → 놀이 ↔ 힌트 → 끝. 예전의 `tutorial`·`hintOpen`·`locked`·`paused` 불리언을 대신한다.

```mermaid
stateDiagram-v2
  [*] --> playing
  tutorial --> playing: start
  tutorial --> tutorial: start.tutorial
  tutorial --> playing: tutorial.done
  tutorial --> finished: round.done
  playing --> playing: start
  playing --> tutorial: start.tutorial
  playing --> hint: hint.open
  playing --> finished: round.done
  hint --> playing: start
  hint --> tutorial: start.tutorial
  hint --> playing: hint.close
  hint --> finished: round.done
  finished --> playing: start
  finished --> tutorial: start.tutorial
```

| 상태 | 입력 잠금 | 시뮬레이션 멈춤(실시간 스테이지) | 힌트 창 |
|---|---|---|---|
| tutorial | 예 | — | — |
| playing | — | — | — |
| hint | — | 예 | 예 |
| finished | 예 | — | — |

## 3. 스테이지 단계

`입력` = 아이의 답을 받는 단계, `연출` = 정해진 틱 뒤 스스로 끝나는 단계.

### ① 폭탄 해체반 (`bomb`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> defuse
  play --> puff
  defuse --> play
  defuse --> done
  puff --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | defuse, puff | cut the wires whose numbers make the target |
| defuse | — | 예 | play, done | right wires: the bomb turns into a gift |
| puff | — | 예 | play | wrong wires: a silly puff, the wires come back |
| done | — | — | — | round over |

### ② 좀비 숫자 막기 (`zombie`)

```mermaid
stateDiagram-v2
  [*] --> wave
  wave --> play
  play --> hit
  play --> nope
  play --> knock
  hit --> play
  hit --> pop
  nope --> play
  pop --> play
  pop --> wave
  pop --> done
  knock --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| wave | — | 예 | play | a new group arrives at the gate |
| play | 예 | — | hit, nope, knock | play a card on the balloon |
| hit | — | 예 | play, pop | the card lands, the number changes |
| nope | — | 예 | play | refused card (would go below 0) |
| pop | — | 예 | play, wave, done | exactly 0: the balloon pops |
| knock | — | 예 | play | the zombie bumps the door and hops back |
| done | — | — | — | round over |

### 🐸 개구리 징검다리 (`frog`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> hop
  play --> part
  play --> oops
  hop --> play
  hop --> done
  part --> play
  oops --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | hop, part, oops | pick the jump card that lands on the target pad |
| hop | — | 예 | play, done | right card: the frog hops there, counting |
| part | — | 예 | play | half a way: the frog waits on the pad between, another card closes it |
| oops | — | 예 | play | wrong card: lands on another pad, swims back |
| done | — | — | — | round over |

### ⚖️ 시소 저울 (`scale`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> level
  play --> tip
  level --> play
  level --> done
  tip --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | level, tip | put the weight (or two small ones) that makes both pans the same |
| level | — | 예 | play, done | right weight: the beam swings flat, "같다!" |
| tip | — | 예 | play | wrong weight: the beam leans, the weight hops back |
| done | — | — | — | round over |

### 🍎 과일 가게 10상자 (`fruit`)

```mermaid
stateDiagram-v2
  [*] --> arrive
  arrive --> pack
  arrive --> give
  arrive --> play
  pack --> packing
  pack --> arrive
  packing --> pack
  packing --> play
  packing --> give
  give --> play
  play --> sold
  play --> oops
  play --> arrive
  sold --> arrive
  sold --> done
  oops --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| arrive | — | 예 | pack, give, play | the order comes in: crates and loose apples onto the counter |
| pack | 예 | — | packing, arrive | pack ten loose apples into a crate (+) / open a crate (−) |
| packing | — | 예 | pack, play, give | ten apples hop into / out of a crate |
| give | — | 예 | play | the customer takes the apples they asked for |
| play | 예 | — | sold, oops, arrive | pick the price tag with how many apples there are |
| sold | — | 예 | arrive, done | right tag: ding, happy customer |
| oops | — | 예 | play | wrong tag: a puzzled "음?", pick again |
| done | — | — | — | round over |

### 🫧 비눗방울 공방 (`bubble`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> pop
  play --> wobble
  pop --> play
  pop --> done
  wobble --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | pop, wobble | tap the bubble that holds more, or the twin bubble when both are the same |
| pop | — | 예 | play, done | right: the bigger bubble pops into rainbow drops |
| wobble | — | 예 | play | wrong: both bubbles show their values and wobble |
| done | — | — | — | round over |

### 🚂 무지개 기차 (`train`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> go
  play --> clunk
  go --> play
  go --> done
  clunk --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | go, clunk | hook the car whose number keeps the equal jumps into the gap |
| go | — | 예 | play, done | right: the train toots and rolls away |
| clunk | — | 예 | play | wrong: the car clunks back to the siding, the sentence shows the jump it needs |
| done | — | — | — | round over |

### 🐝 꿀벌 꽃길 (`bee`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> fly
  play --> buzz
  fly --> play
  fly --> done
  buzz --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | fly, buzz | tap the flowers whose numbers make the hive number (tap again to let one go) |
| fly | — | 예 | play, done | right: the bee flies the nectar home |
| buzz | — | 예 | play | wrong: the flowers shake, the sentence shows what they make |
| done | — | — | — | round over |

### 🏰 블록 성 쌓기 (`castle`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> raise
  play --> tumble
  raise --> play
  raise --> done
  tumble --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | raise, tumble | put ten-bars and single blocks on (or take them off), then press 완성! |
| raise | — | 예 | play, done | right: the flag rises with fireworks |
| tumble | — | 예 | play | wrong: the top blocks wobble, the sentence says what the tower is; building goes on from there |
| done | — | — | — | round over |

### 🚀 로켓 착륙 (`rocket`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> land
  play --> part
  play --> hover
  land --> play
  land --> done
  part --> play
  hover --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | land, part, hover | pick the card that brings the rocket down onto the pad |
| land | — | 예 | play, done | right: the rocket counts down the scale and lands |
| part | — | 예 | play | half a way: the rocket waits at the height between, another stop closes it |
| hover | — | 예 | play | wrong: it stops in mid-air, shows where it is, floats back up |
| done | — | — | — | round over |

### 🏢 숫자 엘리베이터 (`elevator`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> arrive
  play --> oops
  arrive --> play
  arrive --> done
  oops --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | arrive, oops | ride with the place keys, ring the bell |
| arrive | — | 예 | play, done | right floor: doors open, friend hops out |
| oops | — | 예 | play | wrong floor: a silly floor, the lift stays |
| done | — | — | — | round over |

### 💰 동전 시장 (`coins`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> paid
  play --> oops
  paid --> play
  paid --> done
  oops --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | paid, oops | coins on the tray, then pay |
| paid | — | 예 | play, done | right tray: wrapped and rung up |
| oops | — | 예 | play | wrong tray: counted out, handed back |
| done | — | — | — | round over |

### 🦘 캥거루 뛰어 세기 (`kangaroo`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> land
  play --> oops
  land --> play
  land --> done
  oops --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | land, oops | hop along the line, then "여기!" |
| land | — | 예 | play, done | right spot: cheer, the baby waves |
| oops | — | 예 | play | wrong spot: reads the number, stays there |
| done | — | — | — | round over |

### 📦 택배 배달 (`parcel`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> sent
  play --> oops
  sent --> play
  sent --> done
  oops --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | sent, oops | fill the boxes ones first, then "배달!" |
| sent | — | 예 | play, done | right: the truck drives off |
| oops | — | 예 | play | wrong: honk, the parcels stay to fix |
| done | — | — | — | round over |

### 🐙 문어 계산대 (`octopus`)

```mermaid
stateDiagram-v2
  [*] --> pick
  pick --> part
  part --> pick
  part --> join
  part --> ink
  join --> last
  last --> sold
  last --> ink
  last --> pick
  sold --> pick
  sold --> done
  ink --> part
  ink --> last
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| pick | 예 | — | part | choose the two baskets that go together first |
| part | 예 | — | pick, join, ink | what do the two make? |
| join | — | 예 | last | right: the two baskets slide together |
| last | 예 | — | sold, ink, pick | and with the last basket? |
| sold | — | 예 | pick, done | right: wrapped, the octopus waves |
| ink | — | 예 | part, last | wrong: a puff of ink, the same sum again |
| done | — | — | — | round over |

### 🐚 조개 가족 (`shells`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> first
  play --> family
  play --> spit
  play --> twice
  first --> play
  family --> play
  family --> done
  spit --> play
  twice --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | first, family, spit, twice | pearls into the sentence, first pearl first; the third one checks it |
| first | — | 예 | play | one true sentence: it goes up on the shell |
| family | — | 예 | play, done | both sentences: the family is whole |
| spit | — | 예 | play | not true: the shell spits the pearls back |
| twice | — | 예 | play | the same sentence again: never a miss |
| done | — | — | — | round over |

### 🐠 물고기 떼 길 (`shoal`)

```mermaid
stateDiagram-v2
  [*] --> pick
  pick --> told
  pick --> lost
  told --> last
  last --> home
  last --> lost
  home --> pick
  home --> done
  lost --> pick
  lost --> last
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| pick | 예 | — | told, lost | the story is read; which sentence tells it? |
| told | — | 예 | last | the right sentence: the shoals act it out |
| last | 예 | — | home, lost | the gates carry numbers: which is the answer? |
| home | — | 예 | pick, done | home through the right gate |
| lost | — | 예 | pick, last | a wrong gate: lost and back again |
| done | — | — | — | round over |

### 🤿 잠수함 깊이 (`submarine`)

```mermaid
stateDiagram-v2
  [*] --> pick
  pick --> dive
  dive --> play
  play --> found
  play --> silly
  found --> pick
  found --> done
  silly --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| pick | 예 | — | dive | which lamp is the answer close to? (never a miss) |
| dive | — | 예 | play | down to the lamp |
| play | 예 | — | found, silly | −10 −1 +1 +10 to the exact depth, then light |
| found | — | 예 | pick, done | the friend of that depth |
| silly | — | 예 | play | somebody else says hello; the submarine stays |
| done | — | — | — | round over |

### ③ 숫자 낚시 (`fishing`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> hook
  play --> bounce
  play --> done
  hook --> reel
  reel --> play
  reel --> done
  bounce --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | hook, bounce, done | pick the fish (two for a sum / difference); after a catch a second pair may be offered |
| hook | 예 | — | reel | right catch on the line: wind the reel (taps, never timed) |
| reel | — | 예 | play, done | the catch flies into the bucket |
| bounce | — | 예 | play | wrong pick: the fish puff up and bounce back |
| done | — | — | — | round over |

### ④ 슬라임 합체 (`slime`)

```mermaid
stateDiagram-v2
  [*] --> play
  play --> win
  win --> play
  win --> done
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| play | 예 | — | win | merge / split slimes to make the target (undo any time) |
| win | — | 예 | play, done | target made: the slimes celebrate |
| done | — | — | — | round over |

### ⑤ 이상한 자물쇠 방탈출 (`escape`)

```mermaid
stateDiagram-v2
  [*] --> enter
  enter --> play
  play --> open
  play --> jam
  open --> enter
  open --> done
  jam --> play
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| enter | — | 예 | play | room cut: the camera swoops in (hints may already be asked) |
| play | 예 | — | open, jam | open the "?" things, then press a lock key |
| open | — | 예 | enter, done | right key: the door opens |
| jam | — | 예 | play | wrong key: the lock rattles, that key dims |
| done | — | — | — | round over |

### ⑥ 피자 가게 (`pizza`)

```mermaid
stateDiagram-v2
  [*] --> enter
  enter --> play
  play --> serve
  play --> jam
  jam --> play
  serve --> enter
  serve --> done
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| enter | — | 예 | play | the customer walks in |
| play | 예 | — | serve, jam | press the pizza key with the answer |
| jam | — | 예 | play | wrong key: the oven puffs / the box spills |
| serve | — | 예 | enter, done | bake or pack, hand over, high-five |
| done | — | — | — | round over |

### ⑦ 숫자 카드 배틀 (`cardbattle`)

```mermaid
stateDiagram-v2
  [*] --> deal
  deal --> play
  play --> reveal
  reveal --> deal
  reveal --> done
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| deal | — | 예 | play | cards fly in |
| play | 예 | — | reveal | pick two cards and + / −, then play |
| reveal | — | 예 | deal, done | both plays are compared on the number line |
| done | — | — | — | match over |

### ⑧ 정답 달리기 레이스 (`race`)

```mermaid
stateDiagram-v2
  [*] --> start
  start --> play
  play --> boost
  play --> slip
  play --> finish
  boost --> play
  boost --> finish
  slip --> play
  finish --> done
  done --> [*]
```

| 단계 | 입력 | 연출 | 다음 | 설명 |
|---|---|---|---|---|
| start | — | 예 | play | start lights |
| play | 예 | — | boost, slip, finish | cruising: pick one of the four answers |
| boost | — | 예 | play, finish | right answer: a square (or two) forward |
| slip | — | 예 | play | wrong answer: one second on a banana peel |
| finish | — | 예 | done | across the line |
| done | — | — | — | race over |

## 4. 일부러 암묵적으로 둔 작은 머신

표로 만들면 코드만 늘고 얻는 것이 적어 그대로 둔 것들(찾을 수 있게 목록만 남김):

| 무엇 | 어디 | 상태 | 그대로 둔 이유 |
|---|---|---|---|
| 섬 드래그 | `src/scenes/island/island.ts` | 없음 → 눌림 → 끄는 중 | 한 함수 안의 지역 상태 3개, e2e로 검증 |
| 장면 연출 타이머 | 각 `scene.ts`의 `xxxT`(−1 = 꺼짐), `once()` | 꺼짐 ↔ 재생 중 | 판정과 무관한 장식(P5), 프레임마다 스스로 끝남 |
| 힌트 사다리 | `RoundCore.puzzleHints` 0→4, 4에서 닫으면 새 숫자 | 0..4 | 숫자 하나로 충분, E4 테스트가 지킴 |
| 말풍선 | `SayBubble` 큰 글씨 → 7초 뒤 작게 | 큼 ↔ 작음 | 컴포넌트 지역 상태 |
| 렌더러 | `WorldHost`/`RenderWorld` WebGPU → WebGL2 폴백 → 장치 손실 복구 → 치명 오류 | 4 | 브라우저 이벤트 주도, e2e `engine.spec`이 검증 |
| 저장 | `createSaver` 한가함 → 대기(디바운스) → 저장 중 | 3 | infra 내부, 단위 테스트 있음 |
| 적응 엔진 | `adaptive.ts` 승급/강등/구조 모드 | 레벨 × 연속 기록 | 이미 순수 함수 + 속성 테스트 |
