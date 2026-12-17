/**
 * Cabeçalho de página do painel (Afterme). Usado pelas páginas internas; mesma API de antes.
 * Estilos em src/components/shell/shell.css (`.am-page-header`).
 */
export function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return (
    <header className="am-page-header">
      <div className="am-page-header__text">
        <p className="am-page-header__eyebrow">{eyebrow}</p>
        <h1 className="am-page-header__title">{title}</h1>
        <p className="am-page-header__description">{description}</p>
      </div>
      {action && <div className="am-page-header__actions">{action}</div>}
    </header>
  );
}
