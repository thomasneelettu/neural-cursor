import type { Kind } from "../lib/decoders";
export const NAMES: Record<Kind, string> = { ridge: "Ridge", kalman: "Kalman", gru: "GRU" };
export default function Picker({ id, value, set }: { id: string; value: Kind; set: (k: Kind) => void }) {
  return (
    <fieldset aria-label="Decoder">
      {(Object.keys(NAMES) as Kind[]).map((k) => (
        <label key={k}><input type="radio" name={id} checked={value === k} onChange={() => set(k)} /><span>{NAMES[k]}</span></label>
      ))}
    </fieldset>
  );
}
