import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { clsx } from "clsx";

/* ------------------------------------------------------------------ marca (provisória) */

/**
 * Marca PROVISÓRIA da Afterme: monograma geométrico + palavra.
 * O "a" é um arco que segue além do círculo, a ideia de continuidade de "O trabalho continua."
 * O logotipo definitivo deve ser desenhado por um designer de marca.
 */
export function AftermeMark({ size = 24, title }: { size?: number; title?: string }) {
  return (
    <svg className="am-logo__mark" width={size} height={size} viewBox="0 0 24 24" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect width="24" height="24" rx="7" fill="currentColor" />
      <path d="M15.6 16.4V11.3a3.6 3.6 0 1 0-1.05 2.55" fill="none" stroke="var(--am-surface, #fff)" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="18.6" cy="16.4" r="1.6" fill="var(--am-brand, #c2461a)" />
    </svg>
  );
}

export function Logo({ href, size = "md", className }: { href?: string; size?: "md" | "lg"; className?: string }) {
  const content = <><AftermeMark size={size === "lg" ? 30 : 24} /><span className="am-logo__word">afterme</span></>;
  const classes = clsx("am-logo", size === "lg" && "am-logo--lg", className);
  return href ? <Link href={href} className={classes} aria-label="Afterme, página inicial">{content}</Link> : <span className={classes} role="img" aria-label="Afterme">{content}</span>;
}

/* ------------------------------------------------------------------ avatar */

export type AvatarStatus = "working" | "waiting" | "blocked" | "idle";
const STATUS_LABEL: Record<AvatarStatus, string> = { working: "trabalhando", waiting: "aguardando", blocked: "com erro", idle: "disponível" };

export interface AvatarProps {
  name: string;
  src?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  shape?: "circle" | "square";
  status?: AvatarStatus;
  /** Marca o avatar como espaço reservado de um retrato oficial ainda não entregue (texto da dica). */
  placeholder?: string;
  className?: string;
}

const PIXELS = { xs: 24, sm: 28, md: 36, lg: 48, xl: 72 } as const;

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function Avatar({ name, src, size = "md", shape = "circle", status, placeholder, className }: AvatarProps) {
  return (
    <span
      className={clsx("am-avatar", size !== "md" && `am-avatar--${size}`, shape === "square" && "am-avatar--square", placeholder && "am-avatar--placeholder", className)}
      role="img"
      aria-label={status ? `${name}, ${STATUS_LABEL[status]}` : name}
      title={placeholder}
      data-portrait={placeholder ? "placeholder" : undefined}
    >
      {src ? <Image className="am-avatar__image" src={src} alt="" fill sizes={`${PIXELS[size] * 2}px`} /> : <span aria-hidden="true">{initialsOf(name)}</span>}
      {status && <span className={clsx("am-avatar__status", status !== "idle" && `am-avatar__status--${status}`)} aria-hidden="true" />}
    </span>
  );
}

/* ------------------------------------------------------------------ estado vazio */

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="am-empty">
      {icon && <span className="am-empty__icon" aria-hidden="true">{icon}</span>}
      <p className="am-empty__title">{title}</p>
      {description && <p className="am-empty__description">{description}</p>}
      {action && <div className="am-empty__action">{action}</div>}
    </div>
  );
}
