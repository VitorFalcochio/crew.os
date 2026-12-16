"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { clsx } from "clsx";
import { X } from "lucide-react";
import { IconButton } from "./button";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Ações (ex.: Cancelar / Confirmar). Coloque a ação principal por último. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Fecha ao clicar fora. Desative em fluxos com dados não salvos. */
  dismissible?: boolean;
  className?: string;
}

/**
 * Modal baseado no <dialog> nativo: foco preso, Esc, fundo inerte e retorno do foco
 * ao elemento anterior vêm do navegador.
 */
export function Modal({ open, onClose, title, description, children, footer, size = "md", dismissible = true, className }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={clsx("am-modal", size !== "md" && `am-modal--${size}`, className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={() => { if (open) onClose(); }}
      onCancel={(event) => { event.preventDefault(); if (dismissible) onClose(); }}
      onClick={(event) => { if (dismissible && event.target === event.currentTarget) onClose(); }}
    >
      {open && (
        <div className="am-modal__panel">
          <div className="am-modal__header">
            <div>
              <h2 id={titleId} className="am-modal__title">{title}</h2>
              {description && <p id={descriptionId} className="am-modal__description">{description}</p>}
            </div>
            <IconButton label="Fechar" icon={<X />} size="sm" onClick={onClose} />
          </div>
          {children && <div className="am-modal__body">{children}</div>}
          {footer && <div className="am-modal__footer">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
