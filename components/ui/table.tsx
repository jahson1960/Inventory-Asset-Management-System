import { cn } from '@/lib/cn';

/**
 * `fitContainer` keeps the table within its container's width instead of forcing a horizontal
 * scrollbar. It needs `table-layout: fixed`, not just dropping `min-w-max` — with the browser
 * default `table-layout: auto`, unbreakable content (an email address, a row of action links
 * with no wrap) still grows the table past `width: 100%` regardless of truncate/max-w classes on
 * a cell, because auto layout sizes columns from content first and only treats `width` as a
 * floor. Fixed layout sizes columns from the header row instead, so give each `<Th>` a `w-[n%]`
 * there, add `truncate` (plus a `max-w-*`, since `truncate` alone doesn't shrink a cell, only
 * clips once something else has) to any `<Td>` whose content can run long, and `flex-wrap` to a
 * cell's inner flex row (e.g. action links) so it wraps onto a second line within its column
 * instead of overflowing it. Omit `fitContainer` for a table that genuinely needs every column
 * at its natural width — the default (scrolling) behavior is unchanged.
 */
export function Table({ children, fitContainer }: { children: React.ReactNode; fitContainer?: boolean }) {
  return (
    <div className={cn(!fitContainer && 'overflow-x-auto')}>
      <table className={cn('w-full text-left text-sm', fitContainer ? 'table-fixed' : 'min-w-max')}>{children}</table>
    </div>
  );
}

export function Thead({ children }: { children: React.ReactNode }) {
  return <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">{children}</thead>;
}

export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn('px-4 py-2.5 font-medium', className)}>{children}</th>;
}

export function Tbody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-slate-100">{children}</tbody>;
}

export function Tr({
  children,
  className,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <tr className={cn('hover:bg-slate-50', className)} onClick={onClick}>
      {children}
    </tr>
  );
}

export function Td({
  children,
  className,
  colSpan,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  colSpan?: number;
  onClick?: (event: React.MouseEvent<HTMLTableCellElement>) => void;
}) {
  return (
    <td className={cn('px-4 py-2.5 text-slate-700', className)} colSpan={colSpan} onClick={onClick}>
      {children}
    </td>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="px-4 py-10 text-center text-sm text-slate-500">{message}</p>;
}
