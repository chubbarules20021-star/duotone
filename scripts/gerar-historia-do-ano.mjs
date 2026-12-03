/**
 * Gera src/wrapped/historiaDoAno.gerado.ts a partir de src/wrapped/historia.html.
 *
 * A story do ano ("Your 2026") é uma página HTML com WebGL. O iPhone mostra-a
 * numa WebView e o PC num iframe, e nenhum dos dois pode ir buscar as fontes à
 * rede (a app abre igual sem rede): por isso as três fontes vão embutidas em
 * base64, e a página inteira fica numa string que o bundle leva.
 *
 * Correr depois de mexer na página:  node scripts/gerar-historia-do-ano.mjs
 * O scripts/test-historia-do-ano.mjs falha se o gerado ficar para trás.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FONTE = join(raiz, 'src/wrapped/historia.html');
const DESTINO = join(raiz, 'src/wrapped/historiaDoAno.gerado.ts');

/** A página pronta para a app: as fontes embutidas, sem um único pedido à rede. */
export function paginaEmbutida(html) {
  return html.replace(/url\('\.\.\/\.\.\/assets\/fonts\/([a-z0-9-]+\.woff2)'\)/g, (_, nome) => {
    const b64 = readFileSync(join(raiz, 'assets/fonts', nome)).toString('base64');
    return `url(data:font/woff2;base64,${b64})`;
  });
}

export function modulo(html) {
  // Um clone com CRLF (o CI do Windows) dá o mesmo módulo que um com LF.
  html = html.replace(/\r\n/g, '\n');
  const sha = createHash('sha1').update(html).digest('hex').slice(0, 12);
  return [
    '// GERADO por scripts/gerar-historia-do-ano.mjs a partir de src/wrapped/historia.html.',
    '// Não editar à mão: mexer na página e correr o gerador outra vez.',
    `export const ORIGEM_DA_HISTORIA = '${sha}';`,
    `export const HISTORIA_DO_ANO_HTML: string = ${JSON.stringify(paginaEmbutida(html))};`,
    '',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = readFileSync(FONTE, 'utf8');
  const texto = modulo(html);
  writeFileSync(DESTINO, texto);
  console.log(`historiaDoAno.gerado.ts: ${(texto.length / 1024).toFixed(0)} KB`);
}
