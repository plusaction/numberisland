/**
 * Plain-text maths ("7 + 5 = 12", "3 < 8") with each sign in its bright colour (D63) — the same colours as
 * the sentence tiles and the 3D signs, never dark ink. Digits and everything else keep the text colour.
 */
const SIGN_CLASS: Record<string, string> = {
  '-': 'gt-op--minus',
  '−': 'gt-op--minus',
  '+': 'gt-op--plus',
  '=': 'gt-op--eq',
  '<': 'gt-op--cmp',
  '>': 'gt-op--cmp',
};

export function MathText({ text }: { text: string }) {
  const parts = text.split(/([−+=<>]|(?<=\s)-(?=\s))/u);
  return (
    <>
      {parts.map((p, i) => {
        const cls = SIGN_CLASS[p];
        return cls ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: pieces of one fixed string
          <span key={i} className={cls}>
            {p === '-' ? '−' : p}
          </span>
        ) : (
          p
        );
      })}
    </>
  );
}
