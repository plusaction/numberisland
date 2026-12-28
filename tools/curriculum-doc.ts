import { CURRICULUM, levelSpec } from '../src/domain/curriculum/curriculum';
import { generateQuestion } from '../src/domain/edu/generate';
import {
  fitsStep,
  maxStepForTerm,
  NUMBER_STEPS,
  type NumberStep,
  STEP_SOURCES,
  type StepSource,
} from '../src/domain/edu/steps';
import type { Question } from '../src/domain/edu/types';
import { createRng } from '../src/domain/rng/rng';
import { STAGE_SKILLS } from '../src/domain/stage/catalog';
import { STAGE_IDS, STAGE_STEP_CAP } from '../src/domain/stage/types';
import { ko } from '../src/i18n/ko';

const STATUS: Record<string, string> = {
  confirmed: '✅ confirmed',
  partial: '🟡 partial',
  assumed: '🟠 assumed',
  advanced: '⭐ 선행(교과 초과)',
};

function sample(levelId: (typeof CURRICULUM)[number]['id']): string {
  const rng = createRng(`doc-${levelId}`);
  const out: string[] = [];
  // one example per skill so the parent sees every kind of problem in the level
  for (const skill of levelSpec(levelId).skills) {
    const q = generateQuestion({ level: levelId, skill, rng });
    const ops = q.ops;
    let text: string;
    if (q.form === 'COMPARE' || q.form === 'CLOSEST') {
      text =
        q.choices.map((c) => c.display ?? String(c.value)).join(' vs ') +
        (q.target !== undefined ? ` (목표 ${q.target})` : '') +
        ` → ${q.answer}`;
    } else if (q.form === 'SEQUENCE') {
      text = `${q.operands.map((v, k) => (k === q.missingIndex ? '□' : String(v))).join(', ')} → ${q.answer}`;
    } else if (q.form === 'PLACE' && q.target !== undefined) {
      text = `${q.operands[0]}의 ${['일', '십', '백', '천'][q.target]}의 자리 → ${q.answer}`;
    } else {
      const terms = q.operands.map((v, k) => (k === q.missingIndex ? '□' : String(v)));
      const expr = terms.map((t, k) => (k === 0 ? t : `${ops[k - 1] === '-' ? '−' : '+'} ${t}`)).join(' ');
      text =
        q.missingIndex !== undefined && q.missingIndex >= 0
          ? `${expr} = ${q.result} → □=${q.answer}`
          : `${expr} = ${q.answer}`;
    }
    out.push(text);
  }
  return out.join('<br>');
}

function exprText(q: Question): string {
  const terms = q.operands.map((v, k) => (k === q.missingIndex ? '□' : String(v)));
  const expr = terms.map((t, k) => (k === 0 ? t : `${q.ops[k - 1] === '-' ? '−' : '+'} ${t}`)).join(' ');
  return q.missingIndex !== undefined && q.missingIndex >= 0
    ? `${expr} = ${q.result}`
    : `${expr} = ${q.answer}`;
}

/** A few questions of one tier of a step, exactly as the stages draw them (shape-checked). */
function stepSamples(step: NumberStep, tier: readonly StepSource[], seed: string, n = 3): string {
  const rng = createRng(seed);
  const out: string[] = [];
  for (const src of tier) {
    for (let i = 0; i < 30 && out.length < n; i++) {
      const q = generateQuestion({ level: src.level, skill: src.skill, rng, forceSkill: src.force ?? false });
      if (q.skill === src.skill && fitsStep(q, step)) {
        out.push(exprText(q));
        break;
      }
    }
  }
  return out.join('<br>');
}

const TERM_OF: Record<NumberStep, string> = { 1: '1-1~', 2: '1-2~', 3: '1-2~', 4: '2-1~', 5: '2-2' };
/** Where each step's carrying sits in the textbook, and the decisions behind it. */
const STEP_NOTE: Record<NumberStep, string> = {
  1: '1-1 9 이내 + / −. 받아올림은 1-2 "(몇)+(몇)=(십몇)"(A2) — 잘 맞히면 섞임',
  2: '받아올림 없는 (두 자리)±(한 자리)는 1-2. **받아올림 있는 27+5·32−8은 2-1 내용** — D61: 단계 안에서 잘 맞히면 섞고, 틀리면 빠짐',
  3: '받아올림 없는 (두 자리)±(두 자리)는 1-2 "덧셈과 뺄셈(1)". **받아올림 있는 38+24(A5)는 2-1** — D61로 ③ 안에 둠(진도 1-2라도 잘 맞히면 나옴)',
  4: '진도 2-1부터 열림(D78). 2-1: 받아올림 없음 = 세 자리 수의 몇십·몇백 뛰어 세기(B1), 받아올림 = 합이 세 자리인 (두 자리)+(두 자리)(B2)와 그 뺄셈·□(B3·B4). **(세 자리)±(두 자리)(C3, 교과 근거 약함)는 진도 2-2일 때만** 섞임(7.5)',
  5: '진도 2-2에서만 열림(D78). 2-2 "네 자리 수"의 몇백·몇십 덧셈·뺄셈(C2, 가정)',
};

function renderSteps(): string[] {
  const rows = NUMBER_STEPS.map((step) => {
    const src = STEP_SOURCES[step];
    const levels = (t: readonly StepSource[]) =>
      [...new Set(t.map((x) => `${x.level} ${x.skill}`))].join(', ');
    return `| ${'①②③④⑤'[step - 1]} ${ko.hub.stepNames[step - 1]} | ${TERM_OF[step]} | ${levels(src.easy)} | ${stepSamples(step, src.easy, `step-${step}-easy`)} | ${levels(src.carry)} | ${stepSamples(step, src.carry, `step-${step}-carry`)} | ${STEP_NOTE[step]} |`;
  });
  return [
    '## 숫자 단계 ①~⑤ (섬에서 고르는 하나의 난이도, D61·D78)',
    '',
    `> 놀이는 모두 섬에서 고른 단계의 모양으로만 문제를 냅니다(자릿수가 단계를 벗어나지 않음). 받아올림·내림은 두 번 연속 맞히면 절반쯤 섞이고, 틀리면 다시 빠집니다. 자주 하는 실수가 받아올림·내림이면 4번째와 7번째 문제에서는 기다리지 않고 냅니다(D140). 두 번 연속 첫 시도 오답이면 같은 단계의 가장 쉬운 모양(D80). ④⑤는 진도보다 높은 레벨을 쓰지 않습니다(7.5). 진도 설정이 1학년이면 ${'①②③④⑤'[maxStepForTerm('1-2') - 1]}까지, 2-1이면 ${'①②③④⑤'[maxStepForTerm('2-1') - 1]}, 2-2면 ${'①②③④⑤'[maxStepForTerm('2-2') - 1]}까지 보입니다.`,
    '',
    '| 단계 | 진도 | 받아올림 없음: 원천 | 예시 | 받아올림·내림: 원천 | 예시 | 교과 메모 |',
    '|---|---|---|---|---|---|---|',
    ...rows,
    '',
    '### 모든 놀이에 걸리는 규칙 (D110·D111, `tests/unit/curriculum-review.test.ts`가 24놀이의 실제 문제로 검사)',
    '',
    '- 1학년 진도의 세 수: 부호는 한 가지(더하기만 또는 빼기만), 합이 9를 넘으면 두 수가 10이 되는 짝이 꼭 있음. 섞인 세 수(8 + 5 − 3)는 2-1부터.',
    '- 103 − 66처럼 십의 자리가 비어 백에서 빌려 오는 빼기는 어느 놀이에도 나오지 않음(3-1 내용).',
    '- 받아올림 없는 문제에는 비눗방울·저울의 다른 쪽 식에도 받아올림이 없음(10 가르기만 예외).',
    '- 힌트의 시범 문제는 본 문제와 부호가 같고 받아올림·내림이 더 많지 않음. 한 판에 같은 문제가 두 번 나오지 않고, 다음 판은 바로 앞 두 판의 문제를 피함.',
    '- 첫 화면의 배치 놀이도 같은 규칙: 부호가 섞인 세 수와 103 − 67 꼴은 내지 않음.',
    '- 조개 가족은 진도가 1학년이면 단계 ③에서도 받아올림이 없음(식의 관계와 받아올림을 한꺼번에 묻지 않음, D61의 예외). 2-1부터 섞임.',
    '- ④⑤의 받아올림 없는 문제는 몇백과 몇십을 한 번만 골라 고르게 냄. 몇백끼리(300 + 400)만 이어지지 않음(`tests/unit/first-questions.test.ts`).',
    '- **두 번째 답**(꿀벌·폭탄·슬라임·저울, V3.1): 물은 문제와 같은 규칙을 지킴. 자릿수가 같고, 몇십·몇백 문제의 짝은 몇십·몇백이고, 받아올림·내림이 더 많지 않고, 103 − 66 꼴이 아님. 1학년 진도의 세 수는 모두 한 자리이고, 합이 9를 넘으면 10이 되는 짝이 있음. 저울은 추 하나로도, 작은 추 둘로도 맞출 수 있음(`tests/unit/curriculum-review.test.ts`).',
    '- **맞는 길이 하나 더**(v4.0, D141): 개구리·로켓은 두 번에 나눠 감. 나눈 수는 원래 수와 같은 자리로 나누고(8 + 5 → 2, 3 · 8200 − 900 → 200, 700 · 27 + 15 → 10, 5) 10을 거치면 두 장이 같아지는 8 + 4 같은 문제는 한 길만 둠. 기차는 같은 수를 원래 식만큼 쉬운 두 수로 나눠 실음. 물고기 떼는 더하기 이야기에 5 + 8도 맞음(빼기 이야기에도 뒤집힌 짝이 똑같이 나와 부호를 알려 주지 않음).',
    '- **이렇게도 풀 수 있어**(v4.0, D142): 결과 화면의 그림. 10 먼저, 몇십 먼저, 쌍둥이 수, 이어 세기, 10이 되는 둘. "더 더하고 되돌리기"(57 + 18 = 57 + 20 − 2)는 2-1부터, 받아올림·내림이 있을 때만.',
    '- **교과서로 확인할 것**: 1학년 진도에서도 단계 ③을 고르면 24 + 37 같은 받아올림이 나옴(사용자 결정 D61). 132 − 47, 네 자리 ±몇백·몇십, 718 − 91 꼴.',
    '',
    ...renderStages(),
  ];
}

/** 7.5: which steps each stage plays (a stage built for tens and ones stops at ③) and what it records. */
function renderStages(): string[] {
  return [
    '### 놀이별 단계 상한',
    '',
    '> 섬에서 ④⑤를 골라도 상한이 ③인 놀이는 ③으로 냅니다. "기록하는 스킬"은 숙달도와 오늘의 추천에 쓰입니다.',
    '',
    '| 놀이 | 상한 | 기록하는 스킬 |',
    '|---|---|---|',
    ...STAGE_IDS.map(
      (id) =>
        `| ${ko.stages[id].name} | ${'①②③④⑤'[STAGE_STEP_CAP[id] - 1]} | ${STAGE_SKILLS[id].join(', ')} |`,
    ),
    '',
  ];
}

export function renderCurriculumDoc(): string {
  const rows = CURRICULUM.map(
    (l) =>
      `| ${l.id} | ${l.band} | ${l.term} | ${l.title} | ${l.skills.join(', ')} | ≤${l.max} | ${l.carry} | ${l.representations.join(', ')} | ${STATUS[l.verified]} | ${l.evidence} | ${sample(l.id)} |`,
  );
  return [
    '# CURRICULUM_VERIFY — 교과 정렬 확인표',
    '',
    '> 자동 생성: `pnpm curriculum:verify` (원본: `src/domain/curriculum/curriculum.ts`). 직접 수정하지 마세요.',
    '> **부모/교사 확인 방법**: 아이 교과서(출판사·개정 연도)의 차례와 아래 "학기·내용"을 대조하고, 맨 아래 서명란에 결과를 적어 주세요(QUALITY96 E2b).',
    '',
    '| 레벨 | 밴드 | 학기 | 내용 | 스킬 | 수 범위 | 받아올림 | 표현 | 확인 상태 | 근거·메모 | 생성 예시 |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
    ...renderSteps(),
    '## 사람 확인 (E2b)',
    '',
    '| 날짜 | 확인자 | 교과서(출판사/연도) | 일치하지 않는 레벨 | 메모 |',
    '|---|---|---|---|---|',
    '|  |  |  |  |  |',
    '',
  ].join('\n');
}
