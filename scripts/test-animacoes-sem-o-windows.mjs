/**
 * As animações do PC não dependem das definições do Windows (pedido do João, 2/12).
 *
 * Com "Efeitos de animação" desligado (Acessibilidade › Efeitos visuais), o Chromium
 * do WebView2 punha a página em `prefers-reduced-motion: reduce` e a app parava as
 * animações (CSS, `useReducedMotion`, `AccessibilityInfo` do RNW), e a roda do rato
 * deixava de deslizar. Os argumentos do WebView2 passam por cima disso. Visto a 2/12
 * no Edge (o mesmo Chromium): `--force-prefers-reduced-motion` põe `matches` a true,
 * o `--force-prefers-no-reduced-motion` a false.
 *
 * Aqui só se lê o Rust como texto: o principal e o mini partilham a pasta do WebView2
 * e TÊM de usar os mesmos argumentos (os dois pelo `webview::ARGUMENTOS`).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const webview = ler('desktop/src/webview.rs');
const argumentos = webview.match(/pub const ARGUMENTOS: &str = "([^"]*)";/)?.[1] ?? '';
assert.match(argumentos, /(^| )--force-prefers-no-reduced-motion( |$)/, 'as animações não seguem o "reduzir movimento" do Windows');
assert.match(argumentos, /(^| )--enable-smooth-scrolling( |$)/, 'a roda do rato desliza sempre');
assert.doesNotMatch(argumentos, /--force-prefers-reduced-motion/, 'nunca o contrário');
assert.match(argumentos, /--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,HardwareMediaKeyHandling/,
  'os de omissão do wry e o da sessão de média continuam');

assert.match(ler('desktop/src/main.rs'), /\.additional_browser_args\(webview::ARGUMENTOS\)/, 'a janela principal usa-os');
assert.match(ler('desktop/src/mini.rs'), /\.additional_browser_args\(crate::webview::ARGUMENTOS\)/, 'o mini usa os mesmos (a mesma pasta)');

console.log('Animações do PC: o WebView2 ignora o "reduzir movimento" e o deslizar do Windows, nas duas janelas.');
