"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { clsx } from "clsx";

export interface TabItem { value: string; label: string; content: ReactNode; count?: number }

export interface TabsProps {
  items: TabItem[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  label: string;
  className?: string;
}

/** Abas acessíveis (padrão WAI-ARIA): setas, Home/End e tabindex móvel. */
export function Tabs({ items, defaultValue, value, onValueChange, label, className }: TabsProps) {
  const [internal, setInternal] = useState(defaultValue ?? items[0]?.value);
  const current = value ?? internal;
  const baseId = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (next: string) => { if (value === undefined) setInternal(next); onValueChange?.(next); };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = items.length - 1;
    const target = event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (target === null) return;
    event.preventDefault();
    refs.current[target]?.focus();
    select(items[target].value);
  };

  return (
    <div className={clsx("am-tabs", className)}>
      <div role="tablist" aria-label={label} className="am-tabs__list">
        {items.map((item, index) => {
          const selected = item.value === current;
          return (
            <button
              key={item.value}
              ref={(node) => { refs.current[index] = node; }}
              role="tab"
              type="button"
              id={`${baseId}-tab-${item.value}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.value}`}
              tabIndex={selected ? 0 : -1}
              className="am-tabs__tab"
              onClick={() => select(item.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {item.label}
              {typeof item.count === "number" && <span className="am-tabs__count">{item.count}</span>}
            </button>
          );
        })}
      </div>
      {items.map((item) => (
        <div key={item.value} role="tabpanel" id={`${baseId}-panel-${item.value}`} aria-labelledby={`${baseId}-tab-${item.value}`} hidden={item.value !== current} tabIndex={0} className="am-tabs__panel">
          {item.value === current && item.content}
        </div>
      ))}
    </div>
  );
}
