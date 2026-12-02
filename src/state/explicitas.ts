import { create } from 'zustand';
import { getPermitirExplicitas, setPermitirExplicitas } from '../lib/prefs';
import { definirPermitirExplicitas } from '../lib/explicitas';

/**
 * "Allow explicit content" (1/12): a store das Definições (iPhone e PC) e a
 * ponte para quem aplica a opção (`lib/explicitas.ts`, lido pela pesquisa, pela
 * importação, pelo Radio e pelas misturas). Lida no arranque (App.tsx), para o
 * primeiro lote do Radio já a respeitar.
 */
export const usePermitirExplicitas = create<{ permitir: boolean }>(() => ({ permitir: true }));

let lido = false;

/** Lê a opção guardada, uma vez. */
export function lerPermitirExplicitas(): void {
  if (lido) return;
  lido = true;
  void getPermitirExplicitas()
    .then((permitir) => {
      definirPermitirExplicitas(permitir);
      usePermitirExplicitas.setState({ permitir });
    })
    .catch(() => {});
}

/** Muda a opção: vale já para a próxima pesquisa, importação e lote do Radio. */
export function permitirExplicitas(permitir: boolean): void {
  lido = true;
  definirPermitirExplicitas(permitir);
  usePermitirExplicitas.setState({ permitir });
  void setPermitirExplicitas(permitir);
}
