import { CM_PATTERN, measures } from "../domain/measures";

export function MeasureFields({ values }: { values?: Record<string, unknown> | null }) {
  return measures.map(({ key, label, unit, placeholder }) => (
    <label key={key}>
      {label}
      <input name={key} defaultValue={String(values?.[key] ?? "")} placeholder={placeholder} maxLength={unit ? 6 : 20} autoComplete="off"
        {...(unit ? { inputMode: "decimal" as const, pattern: CM_PATTERN, title: "Use só números, como 72 ou 72,5" } : {})} />
    </label>
  ));
}
