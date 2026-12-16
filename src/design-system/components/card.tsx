import type { HTMLAttributes, ReactNode } from "react";
import { clsx } from "clsx";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "flat" | "sunken";
  /** Realça ao passar o mouse. Use quando o card inteiro for clicável. */
  interactive?: boolean;
}

export function Card({ variant = "default", interactive, className, ...props }: CardProps) {
  return <div className={clsx("am-card", variant !== "default" && `am-card--${variant}`, interactive && "am-card--interactive", className)} {...props} />;
}

export interface CardHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title: ReactNode;
  description?: ReactNode;
  /** Ações à direita (botão, menu, badge). */
  actions?: ReactNode;
  /** Nível do título; padrão h3. */
  as?: "h2" | "h3" | "h4";
}

export function CardHeader({ title, description, actions, as: Heading = "h3", className, ...props }: CardHeaderProps) {
  return (
    <div className={clsx("am-card__header", className)} {...props}>
      <div>
        <Heading className="am-card__title">{title}</Heading>
        {description && <p className="am-card__description">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("am-card__body", className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("am-card__footer", className)} {...props} />;
}
