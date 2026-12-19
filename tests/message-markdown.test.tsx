import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageMarkdown, safeMessageURL } from "../src/components/conversation/message-markdown";
const render=(text:string)=>renderToStaticMarkup(<MessageMarkdown text={text}/>);
test("Markdown: formatação completa, literais e prefixos de streaming usam o mesmo parser",()=>{
  const text="# Resumo\n\n**Saldo** e *projeção*. Literal: \\*asterisco\\*.\n\n1. Conferir\n2. Aprovar\n\n- Valor\n- Data\n\n| Item | Valor |\n|---|---:|\n| Boleto | R$ 10 |\n\n[Original](/api/artifacts/123)\n\n```js\nconst x = '*';\n```\n\n---";
  const html=render(text);for(const tag of ["h1","strong","em","ol","ul","table","a","pre","code","hr"])assert.match(html,new RegExp(`<${tag}[ >/]`));
  assert.match(html,/Literal: \*asterisco\*/);assert.match(html,/noopener|href="\/api\/artifacts/);
  for(let i=1;i<text.length;i+=13)assert.ok(render(text.slice(0,i)));
  assert.equal(render(text),html);
});
test("Markdown: nenhum HTML, script, imagem remota ou protocolo executável é aceito",()=>{
  const html=render('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[click](javascript:alert) [data](data:text/html,bad) ![track](https://evil.test/pixel)\n\n**Seguro**');
  assert.doesNotMatch(html,/<script|<img|onerror|href="javascript|href="data:/i);assert.match(html,/<strong>Seguro<\/strong>/);
  for(const url of ["javascript:alert(1)","//evil.test","/\\evil.test","data:text/html,x","\nhttps://evil.test"])assert.equal(safeMessageURL(url),"");
});
