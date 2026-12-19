"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function safeMessageURL(value: string) {
  if (/[\u0000-\u0020\\]/.test(value)) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (/^\/(?!\/)/.test(value) || value.startsWith("#")) return value;
  return "";
}

/** Same parser for partial streams and recovered history; no raw HTML or remote images. */
export function MessageMarkdown({ text }: { text: string }) {
  return <div className="am-chat-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml
    allowedElements={["p", "strong", "em", "del", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "table", "thead", "tbody", "tr", "th", "td", "a", "pre", "code", "hr", "blockquote", "br"]}
    urlTransform={safeMessageURL}
    components={{
      a: ({ href, children }) => href ? <a href={href} {...(/^https?:/.test(href) && { target: "_blank", rel: "noopener noreferrer nofollow" })}>{children}</a> : <span>{children}</span>,
      table: ({ children }) => <div className="am-chat-markdown__table" tabIndex={0} role="region" aria-label="Tabela da resposta"><table>{children}</table></div>,
    }}>{text}</ReactMarkdown></div>;
}
