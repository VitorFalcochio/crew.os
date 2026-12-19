"use client";

/** Arquivos entregues na conversa: nome, tipo, ver e baixar. O acesso é conferido no servidor a cada pedido. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Eye, FileSpreadsheet, FileText, ImageIcon, Mail } from "lucide-react";
import { Button, buttonClassName } from "@/design-system/components/button";
import { Modal } from "@/design-system/components/modal";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/design-system/components/table";
import type { Sheet } from "@/features/artifacts/xlsx";
import type { BlockOf } from "@/features/interactive-ui/contracts";

type File = BlockOf<"artifact">["files"][number];
const ICON = { spreadsheet: FileSpreadsheet, pdf: FileText, image: ImageIcon, "email-draft": Mail, text: FileText };
const TYPE = { spreadsheet: "Planilha Excel", pdf: "PDF", image: "Imagem PNG", "email-draft": "Rascunho de e-mail", text: "Texto" };
const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

export function ArtifactFiles({ block }: { block: BlockOf<"artifact"> }) {
  const [viewing, setViewing] = useState<File>();
  return (
    <>
      <ul className="aiui-files" aria-label="Arquivos produzidos">
        {block.files.map((file) => {
          const Icon = ICON[file.kind];
          const stored = file.href.startsWith("/api/artifacts/");
          return (
            <li key={file.fileId} data-kind={file.kind}>
              <span className="aiui-files__icon" aria-hidden="true"><Icon size={17} /></span>
              <span className="aiui-files__name"><strong title={file.name}>{file.name}</strong><small>{TYPE[file.kind]}{file.size ? ` · ${size(file.size)}` : ""}</small></span>
              <span className="aiui-files__actions">
                {stored ? <>
                  <Button size="sm" variant="ghost" aria-label={`Ver ${file.name}`} onClick={() => setViewing(file)}><Eye size={14} aria-hidden="true" />Ver</Button>
                  <a className={buttonClassName({ size: "sm", variant: "ghost" })} href={`${file.href}?download=1`} download={file.name} aria-label={`Baixar ${file.name}`}><Download size={14} aria-hidden="true" />Baixar</a>
                </> : <Link className={buttonClassName({ size: "sm", variant: "ghost" })} href={file.href}>Abrir</Link>}
              </span>
            </li>
          );
        })}
      </ul>
      <Modal
        open={Boolean(viewing)} onClose={() => setViewing(undefined)} size="lg" className="aiui-viewer" title={viewing?.name ?? ""}
        footer={viewing && <a className={buttonClassName({ size: "sm" })} href={`${viewing.href}?download=1`} download={viewing.name}><Download size={14} aria-hidden="true" />Baixar</a>}
      >
        {viewing && <Viewer key={viewing.fileId} file={viewing} />}
      </Modal>
    </>
  );
}

function Viewer({ file }: { file: File }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [sheets, setSheets] = useState<Sheet[]>([]);

  // Confere antes de exibir: um arquivo apagado ou sem acesso vira aviso, não um quadro vazio.
  useEffect(() => {
    const abort = new AbortController();
    fetch(`${file.href}?preview=1`, { cache: "no-store", signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setSheets((await response.json() as { sheets: Sheet[] }).sheets);
        setStatus("ready");
      })
      .catch(() => { if (!abort.signal.aborted) setStatus("error"); });
    return () => abort.abort();
  }, [file.href]);

  if (status === "loading") return <p className="aiui-viewer__note" role="status">Abrindo…</p>;
  if (status === "error") return <p className="aiui-viewer__note" role="alert">Não foi possível abrir este arquivo. Ele pode ter sido removido, ou a sua sessão terminou.</p>;
  // eslint-disable-next-line @next/next/no-img-element -- arquivo privado, servido com a sessão do usuário
  if (file.kind === "image") return <img className="aiui-viewer__image" src={file.href} alt={file.name} />;
  if (file.kind === "pdf") return <iframe className="aiui-viewer__pdf" src={file.href} title={file.name} />;
  return <>{sheets.map((sheet) => <SheetPreview key={sheet.name} sheet={sheet} />)}</>;
}

const PREVIEW_ROWS = 100;
function cellText(value: string | number | null, type?: string) {
  if (value === null || value === "") return "—";
  if (typeof value === "number") return type === "currency" ? value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : value.toLocaleString("pt-BR");
  return type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-").reverse().join("/") : value;
}

function SheetPreview({ sheet }: { sheet: Sheet }) {
  const numeric = (type?: string) => type === "currency" || type === "number";
  return (
    <section className="aiui-viewer__sheet" aria-label={sheet.name}>
      <div className="am-block__scroll" tabIndex={0} role="region" aria-label={`${sheet.name}, tabela`}>
        <Table caption={sheet.name} compact hover={false}>
          <TableHead><TableRow>{sheet.columns.map((column, index) => <TableHeaderCell key={index} numeric={numeric(column.type)}>{column.label}</TableHeaderCell>)}</TableRow></TableHead>
          <TableBody>{sheet.rows.map((row, r) => <TableRow key={r}>{sheet.columns.map((column, c) => <TableCell key={c} numeric={numeric(column.type)}>{cellText(row[c] ?? null, column.type)}</TableCell>)}</TableRow>)}</TableBody>
        </Table>
      </div>
      {sheet.rows.length >= PREVIEW_ROWS && <p className="aiui-viewer__note">Mostrando as primeiras {PREVIEW_ROWS} linhas. Baixe para ver tudo.</p>}
    </section>
  );
}
