import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { clsx } from "clsx";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

export interface TableProps extends HTMLAttributes<HTMLTableElement> {
  /** Título acessível da tabela (visível). Use `captionHidden` para esconder visualmente. */
  caption?: ReactNode;
  captionHidden?: boolean;
  hover?: boolean;
  compact?: boolean;
  /** Altura máxima com rolagem e cabeçalho fixo. */
  maxHeight?: number | string;
}

export function Table({ caption, captionHidden, hover = true, compact, maxHeight, className, children, ...props }: TableProps) {
  return (
    <div className="am-table-wrap" style={maxHeight ? { maxHeight, overflowY: "auto" } : undefined}>
      <table className={clsx("am-table", hover && "am-table--hover", compact && "am-table--compact", className)} {...props}>
        {caption && <caption className={captionHidden ? "am-sr-only" : undefined}>{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export const TableHead = (props: HTMLAttributes<HTMLTableSectionElement>) => <thead {...props} />;
export const TableBody = (props: HTMLAttributes<HTMLTableSectionElement>) => <tbody {...props} />;
export const TableRow = (props: HTMLAttributes<HTMLTableRowElement>) => <tr {...props} />;

export type SortDirection = "ascending" | "descending" | "none";

export interface TableHeaderCellProps extends ThHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
  /** Torna o cabeçalho ordenável: mostra o estado e chama onSort. */
  sort?: SortDirection;
  onSort?: () => void;
}

export function TableHeaderCell({ numeric, sort, onSort, className, children, scope = "col", ...props }: TableHeaderCellProps) {
  const Icon = sort === "ascending" ? ArrowUp : sort === "descending" ? ArrowDown : ArrowUpDown;
  return (
    <th scope={scope} aria-sort={sort} className={clsx(numeric && "am-cell--numeric", className)} {...props}>
      {onSort ? <button type="button" className="am-table__sort" onClick={onSort}>{children}<Icon aria-hidden="true" /></button> : children}
    </th>
  );
}

export interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> { numeric?: boolean; muted?: boolean }

export function TableCell({ numeric, muted, className, ...props }: TableCellProps) {
  return <td className={clsx(numeric && "am-cell--numeric", muted && "am-cell--muted", className)} {...props} />;
}

/** Linha única para tabelas sem dados. Nunca preencha com números de exemplo. */
export function TableEmpty({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return <tr><td className="am-table__empty" colSpan={colSpan}>{children}</td></tr>;
}
