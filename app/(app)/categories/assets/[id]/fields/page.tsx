'use client';

import { use, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useApi } from '@/hooks/use-api';
import { api, ApiError } from '@/lib/api-client';
import type { AssetCategory, CustomFieldDefinition, CustomFieldType } from '@/lib/types';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Table, Thead, Tbody, Tr, Th, Td, EmptyState } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Field, Input, Label, Select, Textarea } from '@/components/ui/input';
import { ErrorAlert } from '@/components/ui/alert';
import { PageLoading } from '@/components/ui/spinner';
import { RequirePermission } from '@/components/require-permission';
import { useConfirm } from '@/components/ui/confirm-dialog';

const FIELD_TYPES: CustomFieldType[] = ['TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'BOOLEAN', 'SELECT'];
const FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  TEXT: 'Text',
  TEXTAREA: 'Long text',
  NUMBER: 'Number',
  DATE: 'Date',
  BOOLEAN: 'Yes / No',
  SELECT: 'Dropdown',
};

const PERMISSION = 'assetCategories.manage';

export default function CategoryCustomFieldsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: categoryId } = use(params);
  const { data: category, loading: categoryLoading, error: categoryError } = useApi<AssetCategory>(`/asset-categories/${categoryId}`);
  const {
    data: fields,
    loading: fieldsLoading,
    error: fieldsError,
    refetch,
  } = useApi<CustomFieldDefinition[]>(`/asset-categories/${categoryId}/custom-fields`);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomFieldDefinition | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const confirm = useConfirm();

  const loading = categoryLoading || fieldsLoading;
  const error = categoryError ?? fieldsError;

  async function move(index: number, direction: -1 | 1) {
    if (!fields) return;
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    const reordered = [...fields];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setReordering(true);
    setActionError(null);
    try {
      await api.patch(`/asset-categories/${categoryId}/custom-fields/reorder`, {
        orderedIds: reordered.map((f) => f.id),
      });
      refetch();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to reorder fields');
    } finally {
      setReordering(false);
    }
  }

  async function onDelete(field: CustomFieldDefinition) {
    const ok = await confirm({
      title: `Delete "${field.label}"?`,
      message: 'This also permanently deletes any values already stored for this field on assets in this category.',
      tone: 'danger',
    });
    if (!ok) return;
    setActionError(null);
    try {
      await api.del(`/custom-fields/${field.id}`);
      refetch();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to delete field');
    }
  }

  if (loading) return <PageLoading />;
  if (error || !category) return <ErrorAlert message={error ?? 'Category not found'} />;

  return (
    <div>
      <PageHeader
        title={`Custom Fields — ${category.name}`}
        description="Additional fields collected when registering or editing an asset in this category. Use the arrows to control the order they appear in."
        action={
          <div className="flex items-center gap-2">
            <Link href="/categories/assets">
              <Button variant="secondary">Back to categories</Button>
            </Link>
            <RequirePermission permission={PERMISSION}>
              <Button
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
              >
                New Field
              </Button>
            </RequirePermission>
          </div>
        }
      />

      {actionError && <ErrorAlert message={actionError} />}

      <Card>
        {!fields || fields.length === 0 ? (
          <EmptyState message="No custom fields yet for this category." />
        ) : (
          <Table>
            <Thead>
              <Tr>
                <Th>Order</Th>
                <Th>Label</Th>
                <Th>Type</Th>
                <Th>Required</Th>
                <Th>Options</Th>
                <Th />
              </Tr>
            </Thead>
            <Tbody>
              {fields.map((f, index) => (
                <Tr key={f.id}>
                  <Td>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={reordering || index === 0}
                        onClick={() => move(index, -1)}
                        className="rounded px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        aria-label="Move up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={reordering || index === fields.length - 1}
                        onClick={() => move(index, 1)}
                        className="rounded px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        aria-label="Move down"
                      >
                        ↓
                      </button>
                    </div>
                  </Td>
                  <Td className="font-medium text-slate-900">{f.label}</Td>
                  <Td>{FIELD_TYPE_LABELS[f.fieldType]}</Td>
                  <Td>
                    <Badge tone={f.required ? 'amber' : 'neutral'}>{f.required ? 'Required' : 'Optional'}</Badge>
                  </Td>
                  <Td className="max-w-xs truncate text-slate-500">{f.fieldType === 'SELECT' ? (f.options ?? []).join(', ') : '—'}</Td>
                  <Td>
                    <RequirePermission permission={PERMISSION}>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => {
                            setEditing(f);
                            setModalOpen(true);
                          }}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          Edit
                        </button>
                        <button onClick={() => onDelete(f)} className="text-xs font-medium text-red-600 hover:text-red-800">
                          Delete
                        </button>
                      </div>
                    </RequirePermission>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Card>

      <CustomFieldFormModal
        key={editing?.id ?? 'new'}
        open={modalOpen}
        categoryId={categoryId}
        field={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          refetch();
        }}
      />
    </div>
  );
}

function CustomFieldFormModal({
  open,
  categoryId,
  field,
  onClose,
  onSaved,
}: {
  open: boolean;
  categoryId: string;
  field: CustomFieldDefinition | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [label, setLabel] = useState(field?.label ?? '');
  const [fieldType, setFieldType] = useState<CustomFieldType>(field?.fieldType ?? 'TEXT');
  const [optionsText, setOptionsText] = useState((field?.options ?? []).join('\n'));
  const [required, setRequired] = useState(field?.required ?? false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const confirm = useConfirm();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ok = await confirm({ title: field ? 'Save changes to this field?' : 'Create this field?' });
    if (!ok) return;
    setSubmitting(true);
    setError(null);
    try {
      const options = optionsText
        .split('\n')
        .map((o) => o.trim())
        .filter(Boolean);
      const payload = { label, fieldType, required, options: fieldType === 'SELECT' ? options : undefined };
      if (field) {
        await api.patch(`/custom-fields/${field.id}`, payload);
      } else {
        await api.post(`/asset-categories/${categoryId}/custom-fields`, payload);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save field');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={field ? 'Edit Custom Field' : 'New Custom Field'}>
      {error && <ErrorAlert message={error} />}
      <form onSubmit={onSubmit}>
        <Field>
          <Label htmlFor="label" required>Label</Label>
          <Input id="label" required value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <Field>
          <Label htmlFor="fieldType" required>Type</Label>
          <Select id="fieldType" required value={fieldType} onChange={(e) => setFieldType(e.target.value as CustomFieldType)}>
            {FIELD_TYPES.map((t) => (
              <option key={t} value={t}>
                {FIELD_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        {fieldType === 'SELECT' && (
          <Field>
            <Label htmlFor="options" required>Options (one per line)</Label>
            <Textarea id="options" rows={4} required value={optionsText} onChange={(e) => setOptionsText(e.target.value)} />
          </Field>
        )}
        <label className="mb-4 flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
          Required when registering or editing an asset in this category
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
