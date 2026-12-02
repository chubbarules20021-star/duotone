const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function ambiente(os = 'ios', estado = 'active') {
  let agora = 10_000, proximo = 0;
  const intervalos = new Map(), prazos = new Map(), ouvintes = new Set(), web = new Set();
  const AppState = {
    currentState: estado,
    addEventListener: (_, fn) => { ouvintes.add(fn); return { remove: () => ouvintes.delete(fn) }; },
  };
  const document = {
    visibilityState: 'visible',
    addEventListener: (_, fn) => web.add(fn),
    removeEventListener: (_, fn) => web.delete(fn),
  };
  const globals = {
    Date: class extends Date { static now() { return agora; } }, document, console, AbortController,
    setInterval: (fn, ms) => { const id = ++proximo; intervalos.set(id, { fn, ms }); return id; },
    clearInterval: id => intervalos.delete(id),
    setTimeout: (fn, ms) => { const id = ++proximo; prazos.set(id, { fn, ms }); return id; },
    clearTimeout: id => prazos.delete(id),
  };
  function carregar(nome, mocks = {}) {
    const module = { exports: {} };
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', nome), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    vm.runInNewContext(code, { ...globals, module, exports: module.exports, require: id => {
      if (id in mocks) return mocks[id];
      throw Error('Import inesperado: ' + id);
    } }, { filename: nome });
    return module.exports;
  }
  const rn = { AppState, Platform: { OS: os } };
  const visibilidade = carregar('src/lib/appVisibility.ts', { 'react-native': rn });
  return {
    carregar, rn, visibilidade, intervalos, prazos, ouvintes, web,
    avancar: ms => { agora += ms; },
    estado: estado => { AppState.currentState = estado; for (const fn of [...ouvintes]) fn(estado); },
    janela: estado => { document.visibilityState = estado; for (const fn of [...web]) fn(); },
    bater: ms => { for (const [id, t] of [...intervalos]) if (t.ms === ms && intervalos.has(id)) t.fn(); },
    vencer: ms => { for (const [id, t] of [...prazos]) if (t.ms === ms && prazos.has(id)) { prazos.delete(id); t.fn(); } },
  };
}
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
function store(inicial) {
  let estado = inicial;
  const ouvintes = new Set();
  return {
    getState: () => estado,
    subscribe: fn => { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    mudar: patch => { const anterior = estado; estado = { ...estado, ...patch }; for (const fn of [...ouvintes]) fn(estado, anterior); },
    ouvintes,
  };
}

async function main() {
  // O temporizador desaparece de facto, incluindo no PC com AppState active.
  for (const os of ['ios', 'web']) {
    const a = ambiente(os);
    let tiques = 0;
    const parar = a.visibilidade.intervaloComAppVisivel(() => tiques++, 1000);
    a.bater(1000); assert.equal(tiques, 1);
    if (os === 'web') a.janela('hidden'); else a.estado('inactive');
    assert.equal(a.intervalos.size, 0, 'esconder remove o temporizador');
    a.bater(1000); assert.equal(tiques, 1);
    if (os === 'web') a.janela('visible'); else a.estado('active');
    a.estado('active'); assert.equal(a.intervalos.size, 1, 'voltar não duplica o relógio');
    a.bater(1000); assert.equal(tiques, 2);
    parar(); assert.equal(a.intervalos.size + a.ouvintes.size + a.web.size, 0);
    a.estado('active'); assert.equal(a.intervalos.size, 0, 'limpeza definitiva');
  }
  {
    const a = ambiente('ios', 'background');
    const parar = a.visibilidade.intervaloComAppVisivel(() => {}, 1000);
    assert.equal(a.intervalos.size, 0, 'montar em segundo plano não arma relógios');
    a.estado('active'); assert.equal(a.intervalos.size, 1); parar();
  }

  // Ciclo de vida real do publicador: CC, bloqueio e dois relógios de batimento.
  {
    const a = ambiente(), publicados = [], falhar = [];
    const player = store({ current: { sourceId: 'song' }, isPlaying: true, playbackConfirmed: true,
      buffering: false, error: null, positionMs: 0, positionAt: 10_000, playbackRate: 1,
      durationMs: 180_000, upcomingQueue: () => [] });
    const { iniciarPresenca } = a.carregar('src/lib/presenceSync.ts', {
      'react-native': a.rn, './appVisibility': a.visibilidade,
      './inatividadeDoSistema': { segundosSemInteracao: async () => 0 },
      './presencaAtiva': a.carregar('src/lib/presencaAtiva.ts'),
      'expo-crypto': { randomUUID: () => 'session' }, './deviceIdentity': { getDeviceId: async () => 'phone' },
      './supabase': { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
        // A pergunta pela validade longa (marcas_em_falta) não é uma publicação.
        // O `.abortSignal` é o limite de tempo de cada publicação (20/10).
        rpc: (nome, dados) => {
          const resposta = (async () => {
            if (nome !== 'publish_social_presence') return {};
            publicados.push(dados);
            return falhar.length ? { error: { message: falhar.shift() } } : {};
          })();
          resposta.abortSignal = () => resposta;
          return resposta;
        } } },
      '../state/player': { usePlayer: player, ganhosEmVigor: () => Array(10).fill(0) },
      './escutaAoVivo': { emitirEscutaAoVivo: () => ({ mudou() {}, parar: async () => {} }) },
      './presencaAoVivo': { declararPresencaAoVivo: () => ({ declarar() {}, aoVivo: () => false, parar: async () => {} }), estadoParaDeclarar: (o) => o },
      '../state/seguirAmigo': { ritmoDeQuemSigo: () => null, useSeguirAmigo: store({ ritmo: null }) },
      '../state/privacidade': { garantirPrivacidade: async () => {}, usePrivacidade: store({ privada: false }) },
      '../state/ouvirJuntos': { useOuvirJuntos: store({ sessao: null }) },
      './seguirAmigo': { proximasParaAPresenca: x => x, posicaoProjetada: x => x.positionMs },
    });
    const parar = iniciarPresenca('me'); await flush(); assert.equal(publicados.length, 1);
    a.estado('inactive'); a.estado('active'); await flush();
    assert.equal(publicados.length, 1, 'Centro de Controlo não publica presença');
    a.estado('inactive'); a.estado('background'); await flush();
    assert.equal(publicados.length, 2); assert.equal(publicados.at(-1).p_active, false);
    a.avancar(75_000); player.mudar({ positionMs: 75_000, positionAt: 85_000 });
    a.bater(60_000); await flush();
    assert.equal(publicados.length, 3, 'timeUpdate e intervalo só dão um batimento');
    assert.ok(publicados.at(-1).p_track, 'continua a anunciar música com o ecrã bloqueado');
    a.estado('active'); await flush(); assert.equal(publicados.length, 4);
    assert.equal(publicados.at(-1).p_active, true);
    // Uma publicação que falha tenta outra vez aos 15 s e aos 60 s, e pára aí
    // (20/10): antes ficava por anunciar até ao batimento seguinte, 10 min.
    falhar.push('Network request failed', 'Network request failed', 'Network request failed');
    player.mudar({ current: { sourceId: 'outra' } }); a.vencer(1500); await flush();
    assert.equal(publicados.length, 5); assert.equal(publicados.at(-1).p_track.sourceId, 'outra');
    a.vencer(15_000); await flush(); assert.equal(publicados.length, 6, 'primeira nova tentativa');
    a.vencer(60_000); await flush(); assert.equal(publicados.length, 7, 'segunda nova tentativa');
    a.vencer(15_000); a.vencer(60_000); await flush(); assert.equal(publicados.length, 7, 'e não mais do que duas');
    // Um sucesso repõe a conta: a falha seguinte volta a ter as duas.
    player.mudar({ current: { sourceId: 'mais-uma' } }); a.vencer(1500); await flush();
    assert.equal(publicados.length, 8);
    falhar.push('timeout'); player.mudar({ current: { sourceId: 'e-outra' } }); a.vencer(1500); await flush();
    a.vencer(15_000); await flush(); assert.equal(publicados.length, 10, 'depois de um sucesso, volta a tentar');
    parar(); await flush(); assert.equal(publicados.at(-1).p_end, true);
    assert.equal(a.intervalos.size + a.ouvintes.size + player.ouvintes.size, 0);
  }

  // O hook da capa deixa de animar/olhar para downloads escondido e atualiza ao voltar.
  {
    const a = ambiente(), efeitos = [], downloads = new Set();
    let emDisco = false, animacoes = 0, paragens = 0;
    class Value {
      setValue() {} interpolate() { return new Value(); } stopAnimation() { paragens++; }
    }
    const animation = () => ({ start() { animacoes++; }, stop() { paragens++; } });
    const Animated = { Value, timing: animation, loop: animation, sequence: animation, delay: animation,
      add: () => new Value(), multiply: () => new Value(), divide: () => new Value() };
    const Easing = { in: x => x, out: x => x, inOut: x => x, cubic: x => x, quad: x => x, linear: x => x };
    const player = store({ current: { sourceId: 'song' }, activeBackend: 'resolving', buffering: true });
    const { useMontagemDaCapa } = a.carregar('src/hooks/useMontagemDaCapa.ts', {
      react: { useEffect: fn => efeitos.push(fn), useMemo: fn => fn(), useRef: x => ({ current: x }), useState: x => [x, () => {}] },
      'react-native': { ...a.rn, Animated, Easing }, '../lib/appVisibility': a.visibilidade,
      '../lib/arranqueDaFaixa': { arranqueAtual: () => ({ videoId: 'song', pedidoEm: 10_000 }) },
      '../lib/montagemDaCapa': a.carregar('src/lib/montagemDaCapa.ts'),
      '../lib/recuoDoEncaixe': a.carregar('src/lib/recuoDoEncaixe.ts'),
      '../lib/youtubeCache': { cachedAudioFile: () => emDisco ? { exists: true } : null,
        estadoDoDownload: () => null, ouvirDownloads: fn => { downloads.add(fn); return () => downloads.delete(fn); } },
      '../state/player': { usePlayer: player }, '../state/fluidez': { pedirFluidez() {} }, './useReducedMotion': { useReducedMotion: () => false },
    });
    useMontagemDaCapa('song', true); const limpar = efeitos[0]();
    assert.equal(a.intervalos.size, 1); assert.ok(animacoes > 0);
    a.estado('background'); assert.equal(a.intervalos.size, 0); assert.ok(paragens > 0);
    const antes = animacoes; emDisco = true;
    for (const fn of downloads) fn();
    assert.equal(animacoes, antes, 'download escondido não volta a iniciar animações');
    a.estado('active'); assert.ok(animacoes > antes, 'capa reflete o download concluído ao voltar');
    assert.equal(a.intervalos.size + a.ouvintes.size + downloads.size + player.ouvintes.size, 0,
      'capa pronta larga o relógio e as subscrições');
    limpar();
  }

  // Cada atualização social lê a inbox uma vez, sem perder a retoma após bloqueio.
  {
    const a = ambiente(), handlers = new Map(); let inboxCalls = 0;
    const channel = { on(_, filtro, fn) { handlers.set(filtro.table, fn); return this; }, subscribe() { return this; } };
    const social = a.carregar('src/state/social.ts', {
      zustand: require('zustand'), 'react-native': a.rn,
      // O "o que mudou?" (11/11) responde sempre "mudou": o comportamento de antes.
      '../lib/oQueMudou': { verificarMudancas: async () => ({ mudou: true, confirmar() {} }) },
      '../api/social': { getFriendships: async () => [], getGrupos: async () => [],
        getInboxItems: async () => { inboxCalls++; return []; }, lerConversasVistas: async () => ({}), marcarConversaVista: async () => {} },
      '../lib/prefs': { getChatsVistos: async () => ({}), marcarChatVisto: async () => ({}) },
      '../lib/supabase': { supabase: { rpc: async () => ({ data: null }), channel: () => channel, removeChannel: async () => {} } },
      '../lib/socialPresence': { estadoDaPresenca: () => ({}) }, '../lib/presencaAoVivo': { ouvirPresencasAoVivo: () => ({ atualizar() {}, pausar() {}, retomar() {}, parar() {} }), presencaDoEstado: () => null }, '../lib/social': a.carregar('src/lib/social.ts'),
      '../lib/profileMedia': { clearProfileMediaCache() {} }, '../api/profiles': { getSocialConversations: async () => [] },
      '../lib/appVisibility': a.visibilidade, '../lib/inAppNotifications': a.carregar('src/lib/inAppNotifications.ts'),
      '../lib/recuperacaoDaInbox': a.carregar('src/lib/recuperacaoDaInbox.ts'),
      '../lib/socialActivity': a.carregar('src/lib/socialActivity.ts'),
      '../api/conversationPreviews': { getConversationPreviews: async () => ({ activity: {}, previews: {}, complete: true }) },
      './connectivity': { useConnectivity: { getState: () => ({ offline: false }) } },
    });
    const parar = social.iniciarSocial('me'); await flush(); assert.equal(inboxCalls, 1);
    handlers.get('shared_items')({ eventType: 'INSERT' }); await flush();
    assert.equal(inboxCalls, 1, 'aviso aguarda o agrupamento de eventos');
    a.vencer(100); await flush();
    assert.equal(inboxCalls, 2, 'aviso relê uma vez');
    a.estado('background'); await flush(); assert.equal(a.intervalos.size, 0);
    a.estado('active'); await flush(); assert.equal(inboxCalls, 3, 'retoma relê uma vez');
    assert.equal(a.intervalos.size, 3);
    parar(); assert.equal(a.intervalos.size + a.ouvintes.size, 0);
  }

  // Leituras dos aparelhos: CC recente não lê; um bloqueio real relê sempre,
  // mesmo curto, pois um aviso pode ter sido perdido com o iPhone suspenso.
  for (const hook of ['connect', 'handoff']) {
    const a = ambiente(), efeitos = []; let leituras = 0, estadoDoCanal;
    const react = { useEffect: fn => efeitos.push(fn), useCallback: fn => fn,
      useRef: x => ({ current: x }), useState: x => [x, () => {}] };
    const player = store({ current: null, isPlaying: false });
    const usePlayer = Object.assign(fn => fn(player.getState()), player);
    const sessao = a.carregar('src/lib/handoff.ts');
    if (hook === 'connect') {
      const connect = a.carregar('src/lib/connectSync.ts', {
        react, 'react-native': a.rn, './appVisibility': a.visibilidade,
        '../state/player': { usePlayer }, './deviceIdentity': { getDeviceId: async () => 'phone' },
        '../api/playerSessions': {}, './sessionSync': {},
        './duotoneConnect': a.carregar('src/lib/duotoneConnect.ts', { './handoff': sessao }),
        '../api/comandosDeAparelho': {
          limparPedidosVelhos: async () => {}, pedidosParaMim: async () => { leituras++; return []; },
          ouvirPedidos: (_, __, estado) => { estadoDoCanal = estado; estado(true); return () => {}; },
        },
      });
      connect.useComandosDoAparelho('me');
    } else {
      const handoff = a.carregar('src/lib/sessionSync.ts', {
        react, 'react-native': a.rn, './appVisibility': a.visibilidade, './handoff': sessao,
        '../state/player': { usePlayer }, './deviceIdentity': { getDeviceId: async () => 'phone' },
        '../state/outroAparelho': { useOutroAparelho: Object.assign((fn) => fn({ vistos: [] }), { setState() {}, getState: () => ({ vistos: [] }) }), verOAviso() {}, useMostrarOutroAparelho: (fn) => fn({ mostrar: true }), lerMostrarOutroAparelho() {} },
        '../api/playerSessions': { fetchOtherSessionsLeves: async () => { leituras++; return []; }, temAvisosLeves: () => true, haOutrosAparelhos: () => null },
        './supabase': { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
          channel: () => ({ on() { return this; }, subscribe(fn) { estadoDoCanal = estado => fn(estado ? 'SUBSCRIBED' : 'CLOSED'); fn('SUBSCRIBED'); return this; } }),
          removeChannel: async () => {},
        } },
      });
      handoff.useHandoffSession();
    }
    const limpezas = efeitos.map(fn => fn()); await flush();
    assert.equal(leituras, 1, `${hook}: uma leitura no arranque`);
    a.estado('inactive'); a.estado('active'); await flush();
    assert.equal(leituras, 1, `${hook}: Centro de Controlo não relê`);
    a.estado('background'); assert.equal(a.intervalos.size, 0);
    a.estado('active'); await flush();
    assert.equal(leituras, 2, `${hook}: bloqueio curto relê imediatamente`);
    estadoDoCanal(false); a.estado('inactive'); a.estado('active'); await flush();
    assert.equal(leituras, 3, `${hook}: sem Realtime relê sempre ao voltar`);
    for (const limpar of limpezas) limpar?.();
    assert.equal(a.intervalos.size + a.ouvintes.size, 0);
  }
  // O handoff no PC (17/10, logs do Supabase): a janela escondida não suspende
  // nada, por isso voltar a ela (o alt-tab de um jogo) só relê se chegou um
  // aviso entretanto; e a leitura de segurança é de 30 em 30 min com o canal.
  {
    const a = ambiente('web'), efeitos = []; let leituras = 0, estadoDoCanal, aviso;
    const react = { useEffect: fn => efeitos.push(fn), useCallback: fn => fn,
      useRef: x => ({ current: x }), useState: x => [x, () => {}] };
    const player = store({ current: null, isPlaying: false });
    const usePlayer = Object.assign(fn => fn(player.getState()), player);
    const handoff = a.carregar('src/lib/sessionSync.ts', {
      react, 'react-native': a.rn, './appVisibility': a.visibilidade, './handoff': a.carregar('src/lib/handoff.ts'),
      '../state/player': { usePlayer }, './deviceIdentity': { getDeviceId: async () => 'pc' },
      '../state/outroAparelho': { useOutroAparelho: Object.assign((fn) => fn({ vistos: [] }), { setState() {}, getState: () => ({ vistos: [] }) }), verOAviso() {}, useMostrarOutroAparelho: (fn) => fn({ mostrar: true }), lerMostrarOutroAparelho() {} },
      '../api/playerSessions': { fetchOtherSessionsLeves: async () => { leituras++; return []; }, temAvisosLeves: () => true, haOutrosAparelhos: () => null },
      './supabase': { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
        channel: () => ({ on(_, __, fn) { aviso = fn; return this; }, subscribe(fn) { estadoDoCanal = estado => fn(estado ? 'SUBSCRIBED' : 'CLOSED'); fn('SUBSCRIBED'); return this; } }),
        removeChannel: async () => {},
      } },
    });
    handoff.useHandoffSession();
    const limpezas = efeitos.map(fn => fn()); await flush();
    assert.equal(leituras, 1, 'PC: uma leitura no arranque');
    a.avancar(2 * 60_000); a.janela('hidden'); a.janela('visible'); await flush();
    assert.equal(leituras, 1, 'PC: voltar à janela sem aviso nenhum não relê');
    a.janela('hidden'); aviso({ new: { device_id: 'iphone' } }); a.vencer(400); await flush();
    assert.equal(leituras, 1, 'PC: o aviso com a janela escondida espera');
    a.janela('visible'); await flush();
    assert.equal(leituras, 2, 'PC: e lê-se ao voltar');
    aviso({ new: { device_id: 'pc' } }); a.vencer(400); await flush();
    assert.equal(leituras, 2, 'as escritas deste aparelho não fazem reler');
    a.avancar(5 * 60_000); a.bater(60_000); await flush();
    assert.equal(leituras, 2, 'com o canal, a segurança já não é de 5 em 5 min');
    a.avancar(26 * 60_000); a.bater(60_000); await flush();
    assert.equal(leituras, 3, 'é de 30 em 30');
    estadoDoCanal(false); await flush();
    a.avancar(5 * 60_000); a.bater(60_000); await flush();
    assert.equal(leituras, 4, 'sem o canal, de 5 em 5');
    for (const limpar of limpezas) limpar?.();
  }
  console.log('Poupança em segundo plano: temporizadores, capa, presença e leituras da inbox passaram.');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
