import { cn } from '@/lib/cn';
import { EmptyState } from './table';

/**
 * A full-width, per-record block — identity, fields and the badge all wrap together in one line
 * (2+ lines only if the viewport is too narrow to fit them), then actions on their own line
 * below — instead of a wide horizontally-scrolling table row. Two rows per record covers it on
 * anything wider than a phone. Originally mobile-only (used inside a `md:hidden` wrapper
 * alongside a `hidden md:block` <Table>); also used, unwrapped, as the sole layout for tables
 * too wide to read comfortably even on desktop.
 */

export interface MobileCardField<T> {
  label: string;
  value: (row: T) => React.ReactNode;
  hide?: (row: T) => boolean;
}

interface MobileCardListProps<T> {
  rows: T[];
  keyField: (row: T, index: number) => string | number;
  title: (row: T) => React.ReactNode;
  subtitle?: (row: T) => React.ReactNode;
  badge?: (row: T) => React.ReactNode;
  fields?: MobileCardField<T>[];
  actions?: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  emptyMessage: string;
}

export function MobileCardList<T>({
  rows,
  keyField,
  title,
  subtitle,
  badge,
  fields = [],
  actions,
  onRowClick,
  emptyMessage,
}: MobileCardListProps<T>) {
  if (rows.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  const visibleFields = fields;

  return (
    <div className="divide-y divide-slate-100">
      {rows.map((row, index) => {
        const fieldsToShow = visibleFields.filter((f) => !f.hide?.(row));
        return (
          <div
            key={keyField(row, index)}
            className={cn('flex flex-col gap-2 p-4', onRowClick && 'cursor-pointer hover:bg-slate-50 active:bg-slate-100')}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
          >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <div className="min-w-0 shrink-0">
                <div className="truncate font-medium text-slate-900">{title(row)}</div>
                {subtitle?.(row) != null && <div className="truncate text-xs text-slate-500">{subtitle(row)}</div>}
              </div>
              {fieldsToShow.map((field, i) => (
                <div key={i} className="min-w-0 shrink-0">
                  <div className="text-xs text-slate-400">{field.label}</div>
                  <div className="truncate text-sm text-slate-700">{field.value(row)}</div>
                </div>
              ))}
              {badge && <div className="ml-auto shrink-0">{badge(row)}</div>}
            </div>
            {actions && (
              <div className="flex items-center gap-3 pt-1" onClick={(e) => e.stopPropagation()}>
                {actions(row)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
