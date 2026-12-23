import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../src/domain/curriculum/curriculum';
import { beeModule } from '../../src/stages/bee/index';
import { bombModule } from '../../src/stages/bomb/index';
import { bubbleModule } from '../../src/stages/bubble/index';
import { cardModule } from '../../src/stages/cardbattle/index';
import { castleModule } from '../../src/stages/castle/index';
import { coinsModule } from '../../src/stages/coins/index';
import { elevatorModule } from '../../src/stages/elevator/index';
import { escapeModule } from '../../src/stages/escape/index';
import { fishingModule } from '../../src/stages/fishing/index';
import { frogModule } from '../../src/stages/frog/index';
import { fruitModule } from '../../src/stages/fruit/index';
import { kangarooModule } from '../../src/stages/kangaroo/index';
import { octopusModule } from '../../src/stages/octopus/index';
import { parcelModule } from '../../src/stages/parcel/index';
import { pizzaModule } from '../../src/stages/pizza/index';
import { raceModule } from '../../src/stages/race/index';
import { rocketModule } from '../../src/stages/rocket/index';
import { scaleModule } from '../../src/stages/scale/index';
import { shellsModule } from '../../src/stages/shells/index';
import { shoalModule } from '../../src/stages/shoal/index';
import { slimeModule } from '../../src/stages/slime/index';
import { submarineModule } from '../../src/stages/submarine/index';
import { trainModule } from '../../src/stages/train/index';
import { zombieModule } from '../../src/stages/zombie/index';

/** Every round, started at every curriculum level, can be finished by following the solution (no dead puzzles). */
const MODULES = [
  ['fishing', fishingModule],
  ['bomb', bombModule],
  ['slime', slimeModule],
  ['escape', escapeModule],
  ['cardbattle', cardModule],
  ['pizza', pizzaModule],
  ['race', raceModule],
  ['zombie', zombieModule],
  ['frog', frogModule],
  ['scale', scaleModule],
  ['fruit', fruitModule],
  ['bubble', bubbleModule],
  ['train', trainModule],
  ['bee', beeModule],
  ['castle', castleModule],
  ['rocket', rocketModule],
  ['elevator', elevatorModule],
  ['coins', coinsModule],
  ['kangaroo', kangarooModule],
  ['parcel', parcelModule],
  ['octopus', octopusModule],
  ['shells', shellsModule],
  ['shoal', shoalModule],
  ['submarine', submarineModule],
] as const;

for (const [name, mod] of MODULES) {
  describe(`[G1:${name}] 모든 레벨에서 끝까지 풀 수 있음`, () => {
    it('solution play finishes every round (17 levels × 12 seeds × 3 difficulty shifts)', () => {
      for (const level of CURRICULUM) {
        for (let seed = 0; seed < 12; seed++) {
          for (const shift of [-1, 0, 1] as const) {
            // biome-ignore lint/suspicious/noExplicitAny: heterogenous module list
            const m = mod as any;
            let s = m.rules.init(`fin-${level.id}-${seed}-${shift}`, level.id, { shift });
            let tick = 0;
            while (s.phase !== 'done' && tick < 30_000) {
              // the stage's own phase table says when the child may act
              const acts = m.phases[s.phase]?.input ? m.solution(s) : [];
              if (s.phase === 'play')
                expect(acts.length, `${level.id}/${seed}/${shift} puzzle ${s.core.index}`).toBeGreaterThan(0);
              s = m.rules.step(s, { tick: ++tick, actions: acts });
            }
            expect(s.phase).toBe('done');
            expect(s.core.wrong).toBe(0);
          }
        }
      }
    });
  });
}

describe('[E4] 힌트 4단계 후 다른 숫자로 재도전 (스테이지)', () => {
  for (const [name, mod] of MODULES) {
    it(`${name}: after 4 hints, retry swaps in a same-kind puzzle with new numbers and nothing is auto-solved`, () => {
      // biome-ignore lint/suspicious/noExplicitAny: heterogenous module list
      const m = mod as any;
      for (let seed = 0; seed < 20; seed++) {
        let s = m.rules.init(`retry-${seed}`, 'A3');
        const before = s.core.asked.question;
        let tick = 0;
        // stages with an entry cut (escape) take input once it is over
        while (s.phase !== 'play' && tick < 600) s = m.rules.step(s, { tick: ++tick, actions: [] });
        for (let i = 0; i < 4; i++) s = m.rules.step(s, { tick: ++tick, actions: [m.hintAction] });
        s = m.rules.step(s, { tick: ++tick, actions: [m.retryAction] });
        const after = s.core.asked.question;
        expect(after.key).not.toBe(before.key);
        expect(after.form).toBe(before.form);
        expect(after.skill).toBe(before.skill);
        // a new puzzle, not a solved one (some stages replay their short entry show first)
        expect(m.hud(s).success).toBe(false);
        expect(s.core.correct).toBe(0);
        expect(s.core.hintsUsed).toBe(4);
      }
    });
  }
});
