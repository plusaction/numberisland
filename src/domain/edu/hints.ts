/** 4-step hint plan (SPEC §9.5): visual → strategy → column steps → demo + retry with different numbers. */
import { type LevelSpec, termRank } from '../curriculum/curriculum';
import type { Rng } from '../rng/rng';
import { columnSteps, digitAt, digitCount, partials } from './arith';
import { type Core, generateCoreAvoiding, mathKey } from './core';
import { borrowsAcrossZero, gradeOneThree } from './steps';
import type { ColumnStep, HintStep, Op, StepCalc, StrategyId, WorkedExample } from './types';
import { chooseRepresentation, visualFor } from './visual';

/** Two numbers that make a round one: 8 + 2, 29 + 1. */
const roundPair = (x: number, y: number) => x > 0 && y > 0 && (x + y) % 10 === 0;

function placeParts(n: number): number[] {
  const parts: number[] = [];
  for (let p = digitCount(n) - 1; p >= 0; p--) parts.push(digitAt(n, p) * 10 ** p);
  return parts;
}

export function strategyFor(core: Core): { strategy: StrategyId; parts: number[] } {
  const [a = 0, b = 0] = core.operands;
  const op = core.ops[0] as Op | undefined;
  switch (core.skill) {
    case 'ADD_CARRY':
    case 'ADD_NOCARRY': {
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      if (small === 0) return { strategy: 'ZERO_SAME', parts: [a, b] };
      if (core.skill === 'ADD_CARRY' && small < 10) {
        const need = 10 - (big % 10);
        // 8 + 2 stops right at the ten: count up to it; 12 + 8 joins the ones first
        if (need === small)
          return small <= 5
            ? { strategy: 'COUNT_ON', parts: [big, small] }
            : { strategy: 'MAKE_TEN', parts: [big % 10, small, big - (big % 10)] };
        return { strategy: 'MAKE_TEN', parts: [big, need, small - need] };
      }
      if (small % 10 === 0 && big % 10 === 0) return { strategy: 'UNIT_COUNT', parts: [a, b] };
      if (small <= 3 || big < 10) return { strategy: 'COUNT_ON', parts: [big, small] };
      return { strategy: 'PLACE_SPLIT', parts: [...placeParts(a), ...placeParts(b)] };
    }
    case 'SUB_BORROW':
    case 'SUB_NOBORROW': {
      if (b === 0 || a === b) return { strategy: 'ZERO_SAME', parts: [a, b] };
      if (a % 10 === 0 && b % 10 === 0) return { strategy: 'UNIT_COUNT', parts: [a, b] };
      if (a <= 10) return { strategy: 'COUNT_ON', parts: a - b < b ? [b, a - b] : [a, -b] };
      if (core.skill === 'SUB_BORROW' && b < 10) {
        const ones = a % 10;
        return { strategy: 'SPLIT_SUBTRAHEND', parts: [a, ones, b - ones] };
      }
      if (b <= 3) return { strategy: 'COUNT_ON', parts: [a, -b] };
      if (borrowsAnywhere(a, b)) return { strategy: 'SPLIT_SUBTRAHEND', parts: [a, b] };
      return { strategy: 'PLACE_SPLIT', parts: [...placeParts(a), ...placeParts(b)] };
    }
    case 'COMPOSE_10':
      return { strategy: 'MAKE_TEN', parts: core.operands.slice() };
    case 'MISSING_TERM':
    case 'RELATION': {
      // parts = [x, y, sign] read as "x ± y = ?" — the inverse calculation that finds □
      const mi = core.missingIndex ?? 1;
      if (mi === -1) return { strategy: 'INVERSE_OP', parts: [a, b, op === '+' ? 1 : -1] }; // a ± b = □
      if (op === '+') return { strategy: 'INVERSE_OP', parts: [core.result, mi === 0 ? b : a, -1] }; // a + □ = c → c − a
      if (mi === 1) return { strategy: 'INVERSE_OP', parts: [a, core.result, -1] }; // a − □ = c → a − c
      return { strategy: 'INVERSE_OP', parts: [core.result, b, 1] }; // □ − b = c → c + b
    }
    case 'SKIP_COUNT':
      return { strategy: 'JUMP_STEP', parts: [core.target ?? 1] };
    case 'REPEATED_ADD':
      return { strategy: 'GROUP_SAME', parts: [a, core.operands.length] };
    case 'PLACE_VALUE':
      return { strategy: 'PLACE_SPLIT', parts: placeParts(core.result) };
    case 'COMPARE_EXPR':
    case 'ESTIMATE_CLOSE':
      return { strategy: 'JUMP_STEP', parts: core.items?.map((i) => i.value) ?? [] };
    case 'THREE_TERM': {
      // any two of them: with only + the order is free (7 + 5 + 3)
      const tenPair = core.operands.some((v, i) => core.operands.some((w, j) => j > i && roundPair(v, w)));
      if (tenPair && core.ops.every((o) => o === '+'))
        return { strategy: 'MAKE_TEN', parts: core.operands.slice() };
      return { strategy: 'LEFT_TO_RIGHT', parts: core.operands.slice() };
    }
    case 'WORD':
      if (core.word === 'GROUPS') return { strategy: 'GROUP_SAME', parts: [a, core.operands.length] };
      // the sum inside the story, told the way a plain one is (not the sum itself over again)
      if (op === '+')
        return strategyFor({ ...core, skill: (a % 10) + (b % 10) >= 10 ? 'ADD_CARRY' : 'ADD_NOCARRY' });
      return strategyFor({ ...core, skill: a % 10 < b % 10 ? 'SUB_BORROW' : 'SUB_NOBORROW' });
  }
}

/** One place at a time: "40 + 20  ·  7 + 3"; a borrow keeps the number whole: "52 − 30 = 22 → 22 − 5". */
function placeLine(a: number, b: number, op: Op): string {
  if (op === '-' && borrowsAnywhere(a, b)) {
    const ones = b % 10;
    const rest = b - ones;
    if (rest > 0 && ones > 0) return `${a} − ${rest} = ${a - rest} → ${a - rest} − ${ones}`;
    // 115 − 30: the ones wait
    const wait = a % 10;
    return wait > 0 ? `${a - wait} − ${b} = ${a - wait - b} → ${a - wait - b} + ${wait}` : `${a} − ${b}`;
  }
  const out: string[] = [];
  for (let p = Math.max(digitCount(a), digitCount(b)) - 1; p >= 0; p--) {
    const x = digitAt(a, p) * 10 ** p;
    const y = digitAt(b, p) * 10 ** p;
    if (x && y) out.push(`${x} ${op === '-' ? '−' : '+'} ${y}`);
    else if (x || y) out.push(String(x || y));
  }
  return out.join('  ·  ');
}
const borrowsAnywhere = (a: number, b: number): boolean => {
  for (let p = 0; p < digitCount(b); p++) if (digitAt(a, p) < digitAt(b, p)) return true;
  return false;
};

/** The line a child reads on hint step 2. Every "=" in it is true (V3 7.3: it said "27 + 3 = 10"). */
export function strategyLine(
  q: Pick<Core, 'operands' | 'ops' | 'form' | 'skill'>,
  step: { strategy: StrategyId; parts: readonly number[] },
): string {
  const p = step.parts;
  const [a = 0, b = 0] = p;
  switch (step.strategy) {
    case 'MAKE_TEN': {
      if (q.operands.length === 3) {
        // the pair that makes ten goes first, wherever it stands: 6 + 7 + 4 → 6 + 4
        const pair = [
          [0, 1, 2],
          [1, 2, 0],
          [0, 2, 1],
        ].find(([i = 0, j = 0]) => roundPair(q.operands[i] ?? 0, q.operands[j] ?? 0)) ?? [0, 1, 2];
        const [x = 0, y = 0, z = 0] = pair.map((i) => q.operands[i] ?? 0);
        return `${x} + ${y} = ${x + y} → ${x + y} + ${z}`;
      }
      return p.length >= 3 ? `${a} + ${b} = ${a + b} → ${a + b} + ${p[2]}` : `${a} + ${10 - a} = 10`;
    }
    case 'ZERO_SAME':
      // 9 + 0: nothing comes; 6 − 6: everything goes
      return a === b ? `${a} → 0` : `${Math.max(a, b)} → ${Math.max(a, b)}`;
    case 'LEFT_TO_RIGHT': {
      const [x = 0, y = 0, z = 0] = p;
      const [o1, o2] = q.ops;
      const mid = o1 === '-' ? x - y : x + y;
      return `${x} ${o1 === '-' ? '−' : '+'} ${y} = ${mid} → ${mid} ${o2 === '-' ? '−' : '+'} ${z}`;
    }
    case 'UNIT_COUNT': {
      // 700 − 100 → 7 − 1, with the zeros waiting: "7 − 1 → □00"
      let zeros = 1;
      while (a % 10 ** (zeros + 1) === 0 && b % 10 ** (zeros + 1) === 0) zeros++;
      const unit = 10 ** zeros;
      return `${a / unit} ${q.ops[0] === '-' ? '−' : '+'} ${b / unit} → □${'0'.repeat(zeros)}`;
    }
    case 'SPLIT_SUBTRAHEND': {
      if (p.length < 3) return placeLine(a, b, '-');
      if (b > 0) return `${a} − ${b} − ${p[2]}`;
      // 30 − 8: take it from one of the tens
      const less = p[2] ?? 0;
      return a > 10 ? `10 − ${less} = ${10 - less} → ${a - 10} + ${10 - less}` : `${a} − ${less}`;
    }
    case 'PLACE_SPLIT':
      return q.form === 'PLACE' || q.operands.length !== 2
        ? p.join(' + ')
        : placeLine(q.operands[0] ?? 0, q.operands[1] ?? 0, q.ops[0] as Op);
    case 'COUNT_ON':
      return Array.from({ length: Math.abs(b) + 1 }, (_, i) => a + (b >= 0 ? i : -i)).join(' → ');
    case 'INVERSE_OP':
      return `${a} ${(p[2] ?? -1) < 0 ? '−' : '+'} ${b} = ?`;
    case 'JUMP_STEP':
      return p.length === 1 ? `${a > 0 ? '+' : ''}${a}` : p.join('  ·  ');
    case 'GROUP_SAME':
      return `${a} × ${b}`;
  }
}

/** The single two-number computation the child actually performs. */
export function coreComputation(core: Core): { a: number; b: number; op: Op } {
  const [a = 0, b = 0] = core.operands;
  const op = (core.ops[0] ?? '+') as Op;
  switch (core.form) {
    case 'MISSING':
    case 'SPLIT': {
      const mi = core.missingIndex ?? 1;
      if (mi === -1) return { a, b, op };
      if (op === '+') return { a: core.result, b: mi === 0 ? b : a, op: '-' };
      return mi === 0 ? { a: core.result, b, op: '+' } : { a, b: core.result, op: '-' };
    }
    case 'SEQUENCE': {
      const step = core.target ?? 1;
      const prevIdx = (core.missingIndex ?? 1) - 1;
      const prev = core.operands[prevIdx] ?? 0;
      return step >= 0 ? { a: prev, b: step, op: '+' } : { a: prev, b: -step, op: '-' };
    }
    case 'COMPARE':
    case 'CLOSEST': {
      const [x = 0, y = 0] = core.items?.map((i) => i.value) ?? [];
      return x >= y ? { a: x, b: y, op: '-' } : { a: y, b: x, op: '-' };
    }
    case 'PLACE':
      return { a: core.result, b: 0, op: '+' };
    default:
      return { a, b, op };
  }
}

const calc = (a: number, b: number, op: Op): StepCalc => ({
  mode: 'column',
  a,
  b,
  op,
  columns: columnSteps(a, b, op),
});

function digitColumns(x: number, y: number): ColumnStep[] {
  const places = Math.max(digitCount(x), digitCount(y));
  const cols: ColumnStep[] = [];
  for (let p = 0; p < places; p++) {
    cols.push({ place: p, top: digitAt(x, p), bottom: digitAt(y, p), carryIn: 0, digit: 0, carryOut: 0 });
  }
  return cols;
}

/** Step-3 calculations that fit each question form (every term, place-value compare, place build). */
export function stepCalcs(core: Core): StepCalc[] {
  switch (core.form) {
    case 'EXPR':
    case 'WORD': {
      const parts = partials(core.operands, core.ops);
      const out: StepCalc[] = [];
      let acc = core.operands[0] ?? 0;
      core.ops.forEach((op, i) => {
        out.push(calc(acc, core.operands[i + 1] ?? 0, op));
        acc = parts[i] ?? acc;
      });
      return out;
    }
    case 'COMPARE': {
      const [x = 0, y = 0] = core.items?.map((i) => i.value) ?? [];
      return [{ mode: 'compare', a: x, b: y, op: '-', columns: digitColumns(x, y) }];
    }
    case 'CLOSEST': {
      const t = core.target ?? 0;
      return (core.items ?? []).map((it) =>
        it.value >= t ? calc(it.value, t, '-') : calc(t, it.value, '-'),
      );
    }
    case 'PLACE': {
      const n = core.target === undefined ? core.answer : (core.operands[0] ?? 0);
      return [{ mode: 'place', a: n, b: 0, op: '+', columns: digitColumns(n, 0) }];
    }
    default: {
      const { a, b, op } = coreComputation(core);
      return [calc(a, b, op)];
    }
  }
}

/** Demo and retry must be the same kind of problem: same form, template, blank position and length. */
export function sameShape(a: Core, b: Core): boolean {
  const blank = (c: Core) =>
    c.missingIndex === undefined ? 'n' : c.missingIndex < 0 ? 'r' : `o${c.missingIndex}`;
  return (
    a.form === b.form &&
    a.word === b.word &&
    blank(a) === blank(b) &&
    a.ops.length === b.ops.length &&
    (a.target === undefined) === (b.target === undefined)
  );
}

function toExample(c: Core): WorkedExample {
  const ex: WorkedExample = { operands: c.operands, ops: c.ops, answer: c.answer, form: c.form };
  if (c.missingIndex !== undefined) ex.missingIndex = c.missingIndex;
  return ex;
}

/** "13 − 5 = 8" told as an addition: "8 + 5 = 13" (🐚 addition families). */
function asAddition(c: Core): Core {
  const [whole = 0, part = 0] = c.operands;
  if (c.missingIndex !== -1 || c.ops[0] !== '-') return c;
  const rest = whole - part;
  return {
    ...c,
    operands: [rest, part],
    ops: ['+'],
    answer: whole,
    result: whole,
    given: { operands: [whole, part], ops: ['-'], answer: rest, form: 'EXPR' },
  };
}

/** How many tens (hundreds …) are made or broken on the way — what makes one sum harder than its twin. */
export function countCarries(c: Pick<Core, 'operands' | 'ops'>): number {
  let acc = c.operands[0] ?? 0;
  let n = 0;
  c.ops.forEach((op, i) => {
    const b = c.operands[i + 1] ?? 0;
    let hold = 0;
    for (let p = 0; p < 5; p++) {
      const x = digitAt(acc, p);
      const y = digitAt(b, p) + hold;
      hold = (op === '-' ? x < y : x + y >= 10) ? 1 : 0;
      n += hold;
    }
    acc = op === '-' ? acc - b : acc + b;
  });
  return n;
}

export function buildHintPlan(
  core: Core,
  level: LevelSpec,
  rng: Rng,
  exclude: ReadonlySet<string>,
): HintStep[] {
  const representation = chooseRepresentation(level, core, rng);
  const avoid = new Set(exclude);
  avoid.add(mathKey(core));
  // "different numbers" = the child must see other numbers, not just a reworded expression
  const sig = (c: Core) => `${c.operands.join(',')}|${c.ops.join('')}`;
  // …and never a harder kind than the question's own: the same signs, grade 1's three numbers, no 103 − 66
  const grade1 = termRank(level.term) < termRank('2-1');
  const three = (c: Core) => c.operands.length !== 3 || c.form !== 'EXPR' || gradeOneThree(c);
  const hole = (c: Core) => c.ops[0] === '-' && borrowsAcrossZero(c.operands[0] ?? 0, c.operands[1] ?? 0);
  // the generator only makes subtraction families; an addition one is the same fact seen from the other side
  const turn = core.skill === 'RELATION' && core.ops[0] === '+' ? asAddition : (c: Core) => c;
  const like = (raw: Core, most: number) => {
    const c = turn(raw);
    return (
      sameShape(c, core) &&
      sig(c) !== sig(core) &&
      c.ops.join() === core.ops.join() &&
      countCarries(c) <= most &&
      (!grade1 || !three(core) || three(c)) &&
      (hole(core) || !hole(c))
    );
  };
  // no harder than the question — or, where the level hardly makes such numbers, at least other numbers
  const made = (seed: string, not: Core) => {
    for (const most of [countCarries(core), 9]) {
      const ok = (c: Core) => like(c, most) && sig(turn(c)) !== sig(not);
      const c = generateCoreAvoiding(level.id, core.skill, rng.fork(`${seed}${most}`), avoid, 300, ok);
      if (c) return turn(c);
    }
    return not;
  };
  const demoCore = made('demo', core);
  avoid.add(mathKey(demoCore));
  const retryCore = made('retry', demoCore);
  return [
    { level: 1, kind: 'visual', visual: visualFor(core, representation) },
    { level: 2, kind: 'strategy', ...strategyFor(core) },
    { level: 3, kind: 'steps', calcs: stepCalcs(core) },
    { level: 4, kind: 'demo', example: toExample(demoCore), retry: toExample(retryCore) },
  ];
}
