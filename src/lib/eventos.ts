import { AppState, Platform } from 'react-native';
import { supabase } from './supabase';
import { APP_VERSION } from './buildInfo';
import { souAdministrador } from '../api/painelDeSaude';

/**
 * Os eventos que o servidor guarda de quem não é administrador
 * (`supabase/caber-no-plano-gratis.sql`, `filtrar_eventos_de_fora`): a
 * abertura da app e o que está partido. Os outros deitava-os fora à chegada,
 * mas cada lote era um pedido à API, e com a app pública uma conta mandava 17
 * por hora (11/11). Agora nem saem do aparelho. A lista tem de ser a mesma do
 * SQL (`test-menos-logs.ts` confere-o).
 */
export const EVENTOS_QUE_O_SERVIDOR_GUARDA: ReadonlySet<string> = new Set([
  'app_aberta', 'arranque',
  'erro_js', 'crash', 'bloqueio',
  'faixa_falhou', 'desistiu_de_arrancar', 'extracao_bloqueada', 'fim_encravado',
  'entrega_falhada', 'caiu_no_embed', 'caiu_no_hls', 'opus_recusado',
  'jam_entrada_falhou',
]);
/** Até se saber que a conta é administradora, só saem os que o servidor guarda. */
let soOsQueOServidorGuarda = true;

/**
 * Eventos, para deixar de adivinhar.
 *
 * A app não tinha nenhuma medição. Quando a reprodução partiu, a única fonte de
 * verdade foi uma screenshot — e isso levou a corrigir a coisa errada pelo
 * menos uma vez. Isto existe para responder a perguntas concretas: quantas
 * faixas falham a resolver, quantas caem no embed, quanto tempo demora a
 * primeira nota, que ecrãs ninguém abre.
 *
 * **Não guarda conteúdo.** Contagens e etiquetas curtas: "falhou a resolver,
 * tipo X", nunca o que a pessoa estava a ouvir, pesquisou ou escreveu. Quem
 * mexer nisto a seguir tem de manter essa linha.
 *
 * **Não tem relógio.** Junta em memória e envia quando o lote enche ou quando a
 * app sai de primeiro plano. Um temporizador a acordar a app para mandar
 * telemetria seria exactamente o que se andou a tirar daqui.
 */

export type NomeDeEvento =
  | 'app_aberta'
  | 'ecra_aberto'
  | 'faixa_iniciada'
  | 'primeira_nota'
  | 'faixa_falhou'
  | 'caiu_no_embed'
  /** O download progressivo foi cortado e a faixa passou para o HLS. */
  | 'caiu_no_hls'
  /** O motor recusou o Opus de uma faixa, ou o WebM não se converteu: recuou para AAC. */
  | 'opus_recusado'
  | 'fim_encravado'
  | 'entrega_falhada'
  | 'trocou_para_ficheiro'
  /** Nunca arrancou e nada avancou: o watchdog deu a tentativa por perdida. */
  | 'desistiu_de_arrancar'
  /** Três faixas diferentes seguidas bloqueadas pelo YouTube: apareceu o aviso
   * de que a música vai parar com o ecrã bloqueado. Ver `lib/saudeDaReproducao.ts`. */
  | 'extracao_bloqueada'
  /** A barra de separadores do sistema (28/11): as vistas que o UIKit montou, uma vez
   * por arranque. Só sai do aparelho do administrador (não está na lista do servidor). */
  | 'barra_do_sistema'
  | 'pesquisa_feita'
  | 'faixa_guardada'
  | 'playlist_criada'
  | 'partilha_enviada'
  | 'jam_iniciado'
  | 'discord_join_recebido'
  | 'jam_entrada_concluida'
  | 'jam_entrada_falhou'
  | 'tempo_ate_ready_ms'
  | 'musica_do_dia_escolhida'
  | 'recomendacao_mostrada'
  | 'recomendacao_tocada'
  | 'recomendacao_guardada'
  | 'recomendacao_saltada'
  /** O indicador do leitor ligou ou desligou a escuta privada. */
  | 'escuta_privada_alterada'
  // --- a app a ver-se a si própria (ver lib/saudeDaApp.ts) ---
  /** Uma exceção de JS: num ecrã (que mostrou "Reload"), global ou fatal. */
  | 'erro_js'
  /** A app morreu: crash nativo, sessão interrompida à frente, renderer do PC. */
  | 'crash'
  /** A app ficou presa (MetricKit no iPhone, `unresponsive` no PC). */
  | 'bloqueio'
  /** Do início do processo até a abertura sair: o arranque a frio. */
  | 'arranque'
  /** Quanto demorou a resolução do YouTube, e com que cliente. */
  | 'resolvedor'
  /** Um download acabou (bem, mal ou cancelado): tempo, bocados, tamanho. */
  | 'download_terminado'
  /** Carregou em seguinte (ou noutra música) antes de a faixa dar som. */
  | 'saltou_antes_do_som'
  // O JavaScript preso meio segundo ou mais com a app à frente (1/10,
  // state/folego.ts): o atraso do botão de pausa, com o que estava a crescer.
  | 'js_lento'
  // Um período em segundo plano (1/10, state/energiaEmSegundoPlano.ts): o CPU,
  // por grupo de threads, a bateria e o estado térmico. Só números.
  | 'segundo_plano'
  // O mesmo com a app à frente (3/10), de 5 em 5 minutos.
  | 'primeiro_plano'
  // Uma abertura do leitor do iPhone que se viu lenta (30/11,
  // state/medicaoDaAbertura.ts): só tempos em ms e o caminho, até 5 por sessão.
  | 'abertura_lenta';

type Evento = { nome: NomeDeEvento; dados: Record<string, string | number | boolean>; em: string };

/** Acima disto envia-se sem esperar pelo segundo plano. */
const LOTE = 20;
/** Um limite duro, para uma sessão longa sem rede não crescer sem fim. */
const MAXIMO = 200;

let utilizador: string | null = null;
let porEnviar: Evento[] = [];
/**
 * O que aconteceu antes de a sessão ser lida: o arranque, os crashes da
 * abertura anterior. Entram na conta que abrir a seguir, e morrem com a app
 * se ninguém entrar.
 */
const ANTES_DA_CONTA = 20;
let antesDaConta: Evento[] = [];
/** Depois de uma saída de conta já não se guarda nada: seria de outra pessoa. */
let jaHouveConta = false;
let aEnviar = false;
let desligar: (() => void) | null = null;

async function enviar(): Promise<void> {
  if (!utilizador || aEnviar || !porEnviar.length) return;
  const lote = soOsQueOServidorGuarda
    ? porEnviar.filter((e) => EVENTOS_QUE_O_SERVIDOR_GUARDA.has(e.nome))
    : porEnviar;
  porEnviar = [];
  // Nada que o servidor guarde: não se faz o pedido.
  if (!lote.length) return;
  aEnviar = true;
  try {
    const { error } = await supabase.from('app_events').insert(
      lote.map((e) => ({
        user_id: utilizador,
        nome: e.nome,
        dados: e.dados,
        plataforma: Platform.OS,
        versao: APP_VERSION,
        em: e.em,
      })),
    );
    // Sem rede, ou sem a migração aplicada: devolve-se à fila para a próxima.
    if (error) porEnviar = [...lote, ...porEnviar].slice(-MAXIMO);
  } catch {
    porEnviar = [...lote, ...porEnviar].slice(-MAXIMO);
  } finally {
    aEnviar = false;
  }
}

/** Regista um acontecimento. Nunca lança, e nunca espera. */
export function registar(nome: NomeDeEvento, dados: Record<string, string | number | boolean> = {}): void {
  const evento = { nome, dados, em: new Date().toISOString() };
  if (!utilizador) {
    if (!jaHouveConta) antesDaConta = [...antesDaConta, evento].slice(-ANTES_DA_CONTA);
    return;
  }
  porEnviar.push(evento);
  if (porEnviar.length > MAXIMO) porEnviar = porEnviar.slice(-MAXIMO);
  if (porEnviar.length >= LOTE) void enviar();
}

/** Liga a medição a uma sessão. Devolve o `parar`. */
export function iniciarEventos(userId: string): () => void {
  utilizador = userId;
  jaHouveConta = true;
  soOsQueOServidorGuarda = true;
  // O João (administrador) continua a mandar tudo: é o painel de saúde dele.
  // E a abertura segue logo a seguir (27/11), em vez de esperar que a janela se
  // esconda: é dela que sai a versão no perfil (supabase/versoes-no-perfil.sql),
  // e o PC fica aberto dias. Um pedido por abertura da app; só depois de se saber
  // o filtro, para os eventos de antes não se perderem nele.
  void souAdministrador(userId).then((sim) => { if (utilizador === userId) { soOsQueOServidorGuarda = !sim; void enviar(); } });
  porEnviar = [...porEnviar, ...antesDaConta];
  antesDaConta = [];
  registar('app_aberta');

  const aoMudarDeEstado = (estado: string) => { if (estado !== 'active') void enviar(); };
  const sub = AppState.addEventListener('change', aoMudarDeEstado);
  const naWeb = Platform.OS === 'web' && typeof document !== 'undefined';
  const aoEsconder = () => { if (document.visibilityState === 'hidden') void enviar(); };
  if (naWeb) document.addEventListener('visibilitychange', aoEsconder);
  desligar = () => {
    sub.remove();
    if (naWeb) document.removeEventListener('visibilitychange', aoEsconder);
  };

  return () => {
    void enviar();
    desligar?.();
    desligar = null;
    utilizador = null;
    porEnviar = [];
  };
}
