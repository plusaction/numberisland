import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../src/domain/curriculum/curriculum';
import { feedbackFor } from '../../src/domain/edu/feedback';
import { generateQuestion } from '../../src/domain/edu/generate';
import { MISCONCEPTIONS, type MisconceptionTag, type Question } from '../../src/domain/edu/types';
import { createRng } from '../../src/domain/rng/rng';
import { FeedbackOverlay } from '../../src/ui/hints/FeedbackOverlay';

const draw = (q: Question, given: number, tag: MisconceptionTag) =>
  renderToStaticMarkup(createElement(FeedbackOverlay, { q, given, tag }));

/** Every tagged wrong choice the generator offers, for plain two-number sums. */
const slips: { q: Question; given: number; tag: MisconceptionTag }[] = CURRICULUM.flatMap((level) => {
  const rng = createRng(`feedback-${level.id}`);
  return Array.from({ length: 120 }, () => generateQuestion({ level: level.id, rng })).flatMap((q) =>
    q.form === 'EXPR' && q.operands.length === 2
      ? Object.entries(q.misconceptionMap).map(([v, tag]) => ({ q, given: Number(v), tag }))
      : [],
  );
});

const texts = (html: string) => [...html.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1] as string);
const of = (tag: MisconceptionTag) => slips.filter((s) => s.tag === tag);

describe('[E3] 오답 그림 설명이 실제로 그려진다 (여섯 가지 실수, 진짜 문제로)', () => {
  it('every kind of slip comes up in real questions and names its own picture', () => {
    for (const tag of MISCONCEPTIONS) {
      expect(of(tag).length, tag).toBeGreaterThan(20);
      for (const s of of(tag))
        expect(draw(s.q, s.given, tag)).toContain(`data-anim="${feedbackFor(tag).animation}"`);
    }
  });

  it('forgot the carry / turned the borrow round: the column shows that very mark, the result stays empty', () => {
    for (const [tag, mark] of [
      ['CARRY_FORGOTTEN', '·1'],
      ['BORROW_REVERSED', '+10'],
    ] as const)
      for (const s of of(tag)) {
        const html = draw(s.q, s.given, tag);
        expect(texts(html), s.q.id).toContain(mark);
        // one empty box per column, and no digit in the colour of a written result
        expect(html.match(/stroke-dasharray="5 4"/g)?.length ?? 0).toBe(
          String(Math.max(...s.q.operands, s.q.answer)).length,
        );
        expect(html).not.toMatch(/<text[^>]*fill="#22a654"/);
      }
  });

  it('ten or one off: the line starts at what the child said and points the right way, the end stays "?"', () => {
    for (const tag of ['OFF_BY_TEN', 'OFF_BY_ONE'] as const)
      for (const s of of(tag)) {
        const [from, hop, end] = texts(draw(s.q, s.given, tag));
        expect(from, s.q.id).toBe(String(s.given));
        expect(hop).toBe(s.given < s.q.answer ? '+?' : '−?');
        expect(end).toBe('?');
      }
  });

  it('plus read as minus: the right sign, big', () => {
    for (const s of of('OP_CONFUSED')) {
      const html = draw(s.q, s.given, 'OP_CONFUSED').replace(/<[^>]*>/g, '');
      expect(html, s.q.id).toContain(s.q.ops[0] === '+' ? '+' : '−');
      expect(html).not.toContain(s.q.ops[0] === '+' ? '−' : '+');
    }
  });
});
