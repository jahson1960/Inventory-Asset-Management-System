import { cn } from '@/lib/cn';
import { EmptyState } from './table';

/**
 * A full-width, per-record block — identity, fields and the badge on one grid row, actions below
 * — instead of a wide horizontally-scrolling table row. Every record uses the same fixed
 * `gridTemplateColumns` (title width fixed, each field an equal share, badge pinned to a fixed
 * width), so a field lands at the same horizontal position on every row regardless of how wide
 * that particular row's own content is — the alignment a table gives you for free, without the
 * horizontal scrolling. A hidden field (via `hide`) still reserves its column rather than being
 * omitted, so hiding it on some rows can't throw off the alignment on the rest. Originally
 * mobile-only (used inside a `md:hidden` wrapper alongside a `hidden md:block` <Table>); also
 * used, unwrapped, as the sole layout for tables too wide to read comfortably even on desktop.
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

  const gridTemplateColumns = [
    'minmax(0,14rem)',
    ...fields.map(() => 'minmax(0,1fr)'),
    ...(badge ? ['minmax(0,6rem)'] : []),
  ].join(' ');

  return (
    <div className="divide-y divide-slate-100">
      {rows.map((row, index) => (
        <div
          key={keyField(row, index)}
          className={cn('p-4', onRowClick && 'cursor-pointer hover:bg-slate-50 active:bg-slate-100')}
          onClick={onRowClick ? () => onRowClick(row) : undefined}
        >
          <div className="grid items-center gap-x-4 gap-y-1" style={{ gridTemplateColumns }}>
            <div className="min-w-0">
              <div className="truncate font-medium text-slate-900">{title(row)}</div>
              {subtitle?.(row) != null && <div className="truncate text-xs text-slate-500">{subtitle(row)}</div>}
            </div>
            {fields.map((field, i) => (
              <div key={i} className="min-w-0">
                {!field.hide?.(row) && (
                  <>
                    <div className="text-xs text-slate-400">{field.label}</div>
                    <div className="truncate text-sm text-slate-700">{field.value(row)}</div>
                  </>
                )}
              </div>
            ))}
            {badge && <div className="min-w-0 justify-self-end">{badge(row)}</div>}
          </div>
          {actions && (
            <div className="mt-1.5 flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
              {actions(row)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
