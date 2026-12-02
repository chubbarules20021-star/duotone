/**
 * O selo ao lado do nome no perfil (30/11, pedido do João): "OG", para os amigos
 * que ele escolheu. Vem no `get_social_profile` (supabase/selos-do-perfil.sql) e
 * só ele o dá, no SQL Editor; a app só o mostra.
 *
 * Só se mostra o que tem a forma de um selo (curto, maiúsculas e algarismos): o
 * servidor já o obriga, e isto é a mesma regra do lado de cá, para um valor
 * estranho nunca chegar ao ecrã. Sem imports: `scripts/test-selo-do-perfil.ts`.
 */
/**
 * A coroa da conta do João (1/12): o selo com este valor desenha uma coroa na
 * moeda, e não as letras. Cabe na regra do servidor (`^[A-Z0-9]{1,6}$`).
 */
export const SELO_DA_COROA = 'CROWN';

export function seloDoPerfil(p: { selo?: string | null } | null | undefined): string | null {
  const s = typeof p?.selo === 'string' ? p.selo.trim() : '';
  return /^[A-Z0-9]{1,6}$/.test(s) ? s : null;
}
