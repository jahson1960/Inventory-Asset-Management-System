import type { CustomFieldDefinition } from '@/lib/types';
import { Field, Input, Label, Select, Textarea } from '@/components/ui/input';
import { Required, SectionHeader } from '@/components/ui/form-section';

/** Renders one input per category custom field definition, keyed by fieldId. Shared between the
 *  asset create and edit forms so both stay in sync with however admins configure fields (type,
 *  required-ness, position) for the selected category. */
export function CustomFieldInputs({
  sectionNumber,
  definitions,
  values,
  onChange,
}: {
  sectionNumber: number;
  definitions: CustomFieldDefinition[];
  values: Record<string, string>;
  onChange: (fieldId: string, value: string) => void;
}) {
  if (definitions.length === 0) return null;

  return (
    <div className="mt-6 border-t border-slate-100 pt-6">
      <SectionHeader number={sectionNumber} title="Custom Fields" description="Additional details specific to this category." />
      {definitions.map((def) => (
        <Field key={def.id}>
          <Label htmlFor={`cf-${def.id}`}>
            {def.label} {def.required && <Required />}
          </Label>
          <CustomFieldControl def={def} value={values[def.id] ?? ''} onChange={(v) => onChange(def.id, v)} />
        </Field>
      ))}
    </div>
  );
}

function CustomFieldControl({
  def,
  value,
  onChange,
}: {
  def: CustomFieldDefinition;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `cf-${def.id}`;
  switch (def.fieldType) {
    case 'TEXTAREA':
      return <Textarea id={id} rows={2} required={def.required} value={value} onChange={(e) => onChange(e.target.value)} />;
    case 'NUMBER':
      return <Input id={id} type="number" required={def.required} value={value} onChange={(e) => onChange(e.target.value)} />;
    case 'DATE':
      return <Input id={id} type="date" required={def.required} value={value} onChange={(e) => onChange(e.target.value)} />;
    case 'BOOLEAN':
      return (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={value === 'true'} onChange={(e) => onChange(e.target.checked ? 'true' : 'false')} />
          Yes
        </label>
      );
    case 'SELECT':
      return (
        <Select id={id} required={def.required} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select…</option>
          {(def.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </Select>
      );
    default:
      return <Input id={id} type="text" required={def.required} value={value} onChange={(e) => onChange(e.target.value)} />;
  }
}
