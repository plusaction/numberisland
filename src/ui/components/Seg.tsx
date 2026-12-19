/** One labelled row of choice keys (settings and the grown-up menu). */
import { audio } from '../../infra/audio/audio';

export function Seg<T extends string | number | boolean>({
  label,
  value,
  options,
  onPick,
  testid,
}: {
  label: string;
  value: T;
  options: readonly { v: T; name: string }[];
  onPick(v: T): void;
  testid: string;
}) {
  return (
    <div className="sheet-row">
      <span>{label}</span>
      <fieldset className="seg" aria-label={label} data-testid={testid}>
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            aria-pressed={value === o.v}
            className={`seg-btn ${value === o.v ? 'seg-on' : ''}`}
            onClick={() => {
              onPick(o.v);
              audio.play('ui.tap');
            }}
          >
            {o.name}
          </button>
        ))}
      </fieldset>
    </div>
  );
}
