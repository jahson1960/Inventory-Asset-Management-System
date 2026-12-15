'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useApi } from '@/hooks/use-api';
import { usePaginatedApi } from '@/hooks/use-paginated-api';
import { api, ApiError } from '@/lib/api-client';
import { useAuth } from '@/contexts/auth-context';
import type { AssetAssignment, DisplaySettingsRecord } from '@/lib/types';
import { ASSIGNMENT_STATUS_LABELS, ASSIGNMENT_STATUS_TONE } from '@/lib/assignment-status';
import { fetchAllForExport } from '@/lib/export-table';
import { PageHeader } from '@/components/ui/page-header';
import { ExportMenu } from '@/components/ui/export-menu';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useDepartmentOptions, useUserOptions, useAssetCategoryOptions } from '@/hooks/use-filter-options';
import { ErrorAlert } from '@/components/ui/alert';
import { PageLoading } from '@/components/ui/spinner';
import { RequirePermission } from '@/components/require-permission';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { ExpandableList } from '@/components/ui/expandable-list';
import { useListViewMode } from '@/hooks/use-list-view-mode';
import { ViewModeToggle } from '@/components/ui/view-mode-toggle';
import { Pagination } from '@/components/ui/pagination';
import { ReturnAssetModal } from '@/components/return-asset-modal';

const STATUS_FILTERS = [
  { value: 'active', label: 'Currently assigned' },
  { value: 'RETURN_PENDING', label: 'Return pending' },
  { value: 'RETURNED', label: 'Returned' },
  { value: '', label: 'All' },
] as const;

export default function AssignmentsPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState<string>('active');
  const [categoryId, setCategoryId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [staffId, setStaffId] = useState('');
  const { data: displaySettings } = useApi<DisplaySettingsRecord>('/settings/display');
  const pageSize = displaySettings?.pageSize ?? 25;
  const adminDefault = displaySettings?.cardViewLists.includes('assignments') ? 'CARD' : 'TABLE';
  const [mode, setMode] = useListViewMode('assignments', adminDefault);
  const categoryOptions = useAssetCategoryOptions();
  const departmentOptions = useDepartmentOptions();
  const userOptions = useUserOptions();
  const {
    items: assignments,
    total,
    page,
    setPage,
    totalPages,
    loading,
    error,
    refetch,
  } = usePaginatedApi<AssetAssignment>('/assignments', pageSize, {
    status: status === 'active' || status === '' ? undefined : status,
    excludeReturned: status === 'active' ? true : undefined,
    categoryId: categoryId || undefined,
    departmentId: departmentId || undefined,
    staffId: staffId || undefined,
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const [returningAssignment, setReturningAssignment] = useState<AssetAssignment | null>(null);
  const confirm = useConfirm();

  async function onAcknowledge(id: string) {
    const ok = await confirm({
      title: 'Acknowledge receipt of this asset?',
      message: "Confirms you've received it and the record is accurate.",
    });
    if (!ok) return;
    setActionError(null);
    try {
      await api.post(`/assignments/${id}/acknowledge`, {});
      refetch();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to acknowledge assignment');
    }
  }

  async function onRequestReturn(id: string) {
    const ok = await confirm({
      title: 'Request to return this asset?',
      message: 'A custodian or branch admin will be notified to confirm the return.',
    });
    if (!ok) return;
    setActionError(null);
    try {
      await api.post(`/assignments/${id}/request-return`, {});
      refetch();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to request return');
    }
  }

  function renderActions(a: AssetAssignment) {
    const isOwnAssignment = Boolean(user && a.staffId === user.id);
    if (a.status === 'RETURNED') return null;
    return (
      <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
        {isOwnAssignment && !a.acknowledged && (
          <button onClick={() => onAcknowledge(a.id)} className="text-xs font-medium text-gold-dark hover:text-gold-dark/80">
            Acknowledge
          </button>
        )}
        {a.status === 'ACTIVE' && isOwnAssignment && (
          <button onClick={() => onRequestReturn(a.id)} className="text-xs font-medium text-slate-600 hover:text-slate-900">
            Request Return
          </button>
        )}
        {(a.status === 'ACTIVE' || a.status === 'RETURN_PENDING') && (
          <RequirePermission permission="assignments.manage">
            <button
              onClick={() => setReturningAssignment(a)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {a.status === 'RETURN_PENDING' ? 'Confirm Return' : 'Return'}
            </button>
          </RequirePermission>
        )}
      </div>
    );
  }

  const exportColumns = [
    { header: 'Asset', value: (a: AssetAssignment) => a.asset?.name ?? a.assetId },
    { header: 'Staff', value: (a: AssetAssignment) => (a.staff ? `${a.staff.firstName} ${a.staff.lastName}` : a.staffId) },
    { header: 'Department', value: (a: AssetAssignment) => a.staff?.department?.name ?? '' },
    { header: 'Assigned', value: (a: AssetAssignment) => new Date(a.assignedAt).toLocaleDateString() },
    { header: 'Assigned by', value: (a: AssetAssignment) => (a.assignedBy ? `${a.assignedBy.firstName} ${a.assignedBy.lastName}` : '') },
    { header: 'Returned', value: (a: AssetAssignment) => (a.returnedAt ? new Date(a.returnedAt).toLocaleDateString() : '') },
    { header: 'Returned by', value: (a: AssetAssignment) => (a.returnedBy ? `${a.returnedBy.firstName} ${a.returnedBy.lastName}` : '') },
    { header: 'Acknowledged', value: (a: AssetAssignment) => (a.acknowledged ? 'Yes' : 'Pending') },
    { header: 'Status', value: (a: AssetAssignment) => ASSIGNMENT_STATUS_LABELS[a.status] },
  ];

  return (
    <div>
      <PageHeader
        title="Assignments"
        description="Permanent asset assignments across the organization."
        action={
          <div className="flex items-center gap-2">
            <ViewModeToggle mode={mode} onChange={setMode} />
            <ExportMenu
              filename="assignments"
              columns={exportColumns}
              fetchRows={() =>
                fetchAllForExport<AssetAssignment>('/assignments', {
                  status: status === 'active' || status === '' ? undefined : status,
                  excludeReturned: status === 'active' ? true : undefined,
                  categoryId: categoryId || undefined,
                  departmentId: departmentId || undefined,
                  staffId: staffId || undefined,
                })
              }
            />
          </div>
        }
      />

      <div className="mb-2 grid grid-cols-2 gap-2">
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS_FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2">
        <SearchableSelect
          value={categoryId}
          onChange={setCategoryId}
          options={categoryOptions}
          placeholder="All categories"
          searchPlaceholder="Search categories…"
        />
        <SearchableSelect
          value={departmentId}
          onChange={setDepartmentId}
          options={departmentOptions}
          placeholder="All departments"
          searchPlaceholder="Search departments…"
        />
        <SearchableSelect
          value={staffId}
          onChange={setStaffId}
          options={userOptions}
          placeholder="All staff"
          searchPlaceholder="Search people…"
        />
      </div>

      {actionError && <ErrorAlert message={actionError} />}

      {loading ? (
        <PageLoading />
      ) : error ? (
        <ErrorAlert message={error} />
      ) : (
        <>
          <ExpandableList<AssetAssignment>
            items={assignments}
            mode={mode}
            getRowKey={(a) => a.id}
            emptyMessage="No assignments found."
            viewFullHref={(a) => `/assets/${a.assetId}`}
            columns={[
              {
                header: 'Asset',
                render: (a) => (
                  <Link href={`/assets/${a.assetId}`} className="font-medium text-slate-900 hover:underline">
                    {a.asset?.name ?? a.assetId}
                  </Link>
                ),
              },
              {
                header: 'Staff',
                render: (a) => (a.staff ? `${a.staff.firstName} ${a.staff.lastName}` : a.staffId),
              },
              { header: 'Department', render: (a) => a.staff?.department?.name ?? '—' },
              {
                header: 'Assigned',
                render: (a) => (
                  <>
                    <div>{new Date(a.assignedAt).toLocaleDateString()}</div>
                    {a.assignedBy && (
                      <div className="text-xs text-slate-500">by {a.assignedBy.firstName} {a.assignedBy.lastName}</div>
                    )}
                  </>
                ),
              },
              {
                header: 'Returned',
                render: (a) =>
                  a.returnedAt ? (
                    <>
                      <div>{new Date(a.returnedAt).toLocaleDateString()}</div>
                      {a.returnedBy && (
                        <div className="text-xs text-slate-500">by {a.returnedBy.firstName} {a.returnedBy.lastName}</div>
                      )}
                    </>
                  ) : (
                    '—'
                  ),
              },
              {
                header: 'Acknowledged',
                render: (a) => <Badge tone={a.acknowledged ? 'green' : 'amber'}>{a.acknowledged ? 'Yes' : 'Pending'}</Badge>,
              },
              {
                header: 'Status',
                render: (a) => <Badge tone={ASSIGNMENT_STATUS_TONE[a.status]}>{ASSIGNMENT_STATUS_LABELS[a.status]}</Badge>,
              },
              { header: '', render: renderActions },
            ]}
            renderCard={(a) => (
              <div className="space-y-1">
                <p className="font-medium text-slate-900">{a.asset?.name ?? a.assetId}</p>
                <p className="text-xs text-slate-500">{a.staff ? `${a.staff.firstName} ${a.staff.lastName}` : a.staffId}</p>
                <p className="text-xs text-slate-500">{a.staff?.department?.name ?? '—'}</p>
                <p className="text-xs text-slate-500">
                  {new Date(a.assignedAt).toLocaleDateString()}
                  {a.assignedBy && ` by ${a.assignedBy.firstName} ${a.assignedBy.lastName}`}
                </p>
                {a.returnedAt && (
                  <p className="text-xs text-slate-500">
                    Returned {new Date(a.returnedAt).toLocaleDateString()}
                    {a.returnedBy && ` by ${a.returnedBy.firstName} ${a.returnedBy.lastName}`}
                  </p>
                )}
                <Badge tone={ASSIGNMENT_STATUS_TONE[a.status]}>{ASSIGNMENT_STATUS_LABELS[a.status]}</Badge>
                {renderActions(a) && <div className="pt-1">{renderActions(a)}</div>}
              </div>
            )}
            renderExpanded={(a) => (
              <div className="space-y-1.5 text-sm">
                <ExpandedRow label="Asset" value={a.asset?.name ?? a.assetId} />
                <ExpandedRow label="Staff" value={a.staff ? `${a.staff.firstName} ${a.staff.lastName}` : a.staffId} />
                <ExpandedRow label="Department" value={a.staff?.department?.name ?? '—'} />
                <ExpandedRow
                  label="Assigned"
                  value={`${new Date(a.assignedAt).toLocaleDateString()}${a.assignedBy ? ` by ${a.assignedBy.firstName} ${a.assignedBy.lastName}` : ''}`}
                />
                {a.returnedAt && (
                  <ExpandedRow
                    label="Returned"
                    value={`${new Date(a.returnedAt).toLocaleDateString()}${a.returnedBy ? ` by ${a.returnedBy.firstName} ${a.returnedBy.lastName}` : ''}`}
                  />
                )}
                <ExpandedRow label="Acknowledged" value={a.acknowledged ? 'Yes' : 'Pending'} />
                <ExpandedRow label="Status" value={ASSIGNMENT_STATUS_LABELS[a.status]} />
              </div>
            )}
          />
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </>
      )}

      <ReturnAssetModal
        assignment={returningAssignment}
        onClose={() => setReturningAssignment(null)}
        onReturned={refetch}
      />
    </div>
  );
}

function ExpandedRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">{value}</span>
    </div>
  );
}
