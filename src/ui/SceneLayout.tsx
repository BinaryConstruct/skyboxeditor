import { useState } from 'react';
import { applyLayout, type Layout } from '../core/composition';
import type { Layer } from '../core/layers';
import { CheckField, SliderField } from './controls';

export function SceneLayout({ layers, apply }: { layers: Layer[]; apply: (layers: Layer[]) => void }) {
  const first =
    layers.find(
      (l) => !l.fixedSeed && !l.locked && (l.type === 'points' || (l.type === 'volumetric' && l.sculpted)),
    ) ?? layers.find((l) => l.autoPlace);
  const [draft, setDraft] = useState<Partial<Layout>>({});
  const [move, setMove] = useState<boolean>();
  const layout: Layout = {
    roll: first?.roll ?? 0,
    tilt: first?.tilt ?? 0,
    quietLon: first?.quietLon ?? 0,
    quietLat: first?.quietLat ?? 0,
    quietRadius: first?.quietRadius ?? 0,
    ...draft,
  };
  return (
    <details
      className="variations"
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          setDraft({});
          setMove(undefined);
        }
      }}
    >
      <summary>Scene composition</summary>
      <small>
        Align unlocked star fields and sculpted gas. Locked objects and fixed seeds stay in place.
      </small>
      {(
        [
          ['roll', 'Plane roll', -180, 180],
          ['tilt', 'Plane tilt', -90, 90],
          ['quietLon', 'Quiet longitude', -180, 180],
          ['quietLat', 'Quiet latitude', -90, 90],
          ['quietRadius', 'Quiet radius', 0, 170],
        ] as const
      ).map(([key, label, min, max]) => (
        <SliderField
          key={key}
          label={label + ' °'}
          min={min}
          max={max}
          step={1}
          value={layout[key]}
          onChange={(v) => setDraft({ ...draft, [key]: v })}
        />
      ))}
      <CheckField
        label="Place unlocked landmarks on apply and reroll"
        value={move ?? layers.some((l) => l.autoPlace && !l.locked && !l.fixedSeed)}
        onChange={setMove}
      />
      <button
        onClick={() => {
          apply(applyLayout(layers, layout, move));
          setDraft({});
          setMove(undefined);
        }}
      >
        Apply composition
      </button>
    </details>
  );
}
