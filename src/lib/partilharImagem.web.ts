import { avisarFeito } from './avisoDeRemocao';

/**
 * A imagem da story do ano no PC: uma transferência, como a exportação da
 * biblioteca (lib/guardarExportacao.web.ts). No iPhone é a folha de partilha.
 */
export async function partilharImagem(dataUrl: string, nome: string): Promise<void> {
  const blob = await (await fetch(dataUrl)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revogar só depois do clique: revogar antes cancela a própria transferência.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  avisarFeito('Image saved', nome);
}
