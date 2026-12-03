/**
 * O AutoMix no PC (29/11) -- src/lib/automixNoPc.ts: as curvas para o relógio do
 * Web Audio, o arranque calado da que entra e o acerto da fase.
 *
 * node --experimental-strip-types --import ./scripts/registar-resolver.mjs scripts/test-automix-no-pc.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ACERTO_ATE_S, acertoDaEntrada, arranqueDaEntrada, AVANCO_CALADO_S, curvasDoAutomix, DESISTIR_A_VISTA_S, esperadaDaEntrada,
  PASSO_DAS_CURVAS_S, passoDaRampa, PUXAO_A_VISTA, PUXAO_CALADA, SALTO_CALADA_S, taxaDaDobra, TOLERANCIA_DA_FASE_S,
} from '../src/lib/automixNoPc.ts';
import { estadoDaPassagem, ganhosComPassagem, planoDoAutomix, preparacaoDaCurva } from '../src/lib/automix.ts';
import type { Ritmo } from '../src/lib/ritmo.ts';

let falhas = 0;
function caso(nome: string, f: () => void) {
  try { f(); console.log(`  ok - ${nome}`); } catch (e) { falhas++; console.log(`  FALHOU - ${nome}: ${(e as Error).message}`); }
}
const ler = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

function ritmo(bpm: number, desde: number, ate: number, somS: number, confianca = 10, batidaS?: number): Ritmo {
  const periodoS = 60 / bpm;
  const temposFortesS: number[] = [];
  for (let x = desde; x <= ate; x += periodoS * 4) temposFortesS.push(x);
  return { bpm, periodoS, confianca, temposFortesS, somS, ...(batidaS != null ? { batidaS } : {}) };
}
const base = { fimMusicalS: 197, duracaoSaiS: 200, suaveS: 6 };
const naBatida = planoDoAutomix({ sai: ritmo(140, 155.2, 197, 197), entra: ritmo(140, 0.35, 40, 0.3), ...base })!;

console.log('\nas curvas para o relógio do Web Audio');
caso('na batida: as duas vozes, dez cortes cada, de 10 em 10 ms, até ao fim da passagem', () => {
  assert.equal(naBatida.tipo, 'batida');
  const c = curvasDoAutomix(naBatida, -preparacaoDaCurva(naBatida.curva));
  assert.equal(c.ateS, naBatida.duracaoS);
  const n = c.sai.volume.length;
  assert.equal(c.entra.volume.length, n);
  assert.equal(c.sai.cortes.length, 10);
  assert.ok(c.entra.cortes.every((x) => x.length === n));
  assert.ok(Math.abs((c.ateS - c.deS) / (n - 1) - PASSO_DAS_CURVAS_S) < PASSO_DAS_CURVAS_S * 0.05, 'o passo');
});
caso('cada ponto é o estadoDaPassagem do iPhone, com os pesos por banda de sempre', () => {
  const c = curvasDoAutomix(naBatida, 0);
  const n = c.sai.volume.length;
  for (const i of [0, Math.floor(n / 3), Math.floor(n / 2), n - 1]) {
    const t = c.deS + ((c.ateS - c.deS) * i) / (n - 1);
    const e = estadoDaPassagem(naBatida.curva, t);
    assert.ok(Math.abs(c.sai.volume[i]! - e.volSai) < 1e-6, `vol sai em ${t}`);
    assert.ok(Math.abs(c.entra.volume[i]! - e.volEntra) < 1e-6, `vol entra em ${t}`);
    const gs = ganhosComPassagem(new Array(10).fill(0), e.gravesSai, e.mediosSai, e.agudosSai);
    const ge = ganhosComPassagem(new Array(10).fill(0), e.gravesEntra, e.mediosEntra, e.agudosEntra);
    for (let b = 0; b < 10; b++) {
      assert.ok(Math.abs(c.sai.cortes[b]![i]! - gs[b]!) < 1e-4, `corte ${b} da que sai em ${t}`);
      assert.ok(Math.abs(c.entra.cortes[b]![i]! - ge[b]!) < 1e-4, `corte ${b} da que entra em ${t}`);
    }
  }
});
caso('antes do instante marcado a que entra está calada (ela arranca mais cedo, sem som)', () => {
  const c = curvasDoAutomix(naBatida, -1);
  const n = c.entra.volume.length;
  for (let i = 0; i < n; i++) {
    const t = c.deS + ((c.ateS - c.deS) * i) / (n - 1);
    if (t < 0) assert.equal(c.entra.volume[i], 0, `em ${t}`);
  }
  // Um corte no "um" entra cheia logo no instante: o 0 a seguir à preparação calada.
  const corte = planoDoAutomix({
    sai: ritmo(140, 155.2, 197, 197, 10, 197), entra: ritmo(100, 0.4, 40, 0.3, 10, 0.4), ...base,
  });
  if (corte) {
    const cc = curvasDoAutomix(corte, -0.5);
    assert.equal(cc.entra.volume[0], 0);
  }
});
caso('a que sai acaba calada, e a que entra acaba sem cortes', () => {
  const c = curvasDoAutomix(naBatida, 0);
  const n = c.sai.volume.length;
  assert.ok(c.sai.volume[n - 1]! < 0.02, `sai ${c.sai.volume[n - 1]}`);
  assert.ok(c.entra.volume[n - 1]! > 0.98, `entra ${c.entra.volume[n - 1]}`);
  for (let b = 0; b < 10; b++) assert.ok(Math.abs(c.entra.cortes[b]![n - 1]!) < 0.05, `banda ${b}`);
});
caso('agendada atrasada: começa de onde a passagem já vai, nunca antes da preparação', () => {
  const tarde = curvasDoAutomix(naBatida, 1.5);
  assert.ok(Math.abs(tarde.deS - 1.5) < 1e-9);
  const cedo = curvasDoAutomix(naBatida, -999);
  assert.ok(Math.abs(cedo.deS + preparacaoDaCurva(naBatida.curva)) < 1e-9);
  const depois = curvasDoAutomix(naBatida, naBatida.duracaoS + 5);
  assert.ok(depois.deS < depois.ateS && depois.sai.volume.length >= 2, 'sempre uma curva válida');
});

console.log('\na entrada: calada antes, e a fase acertada');
caso('até 1 s antes, no ponto dela que chega ao entraEmS no instante', () => {
  const a = arranqueDaEntrada({ entraEmS: 12.4 }, 1);
  assert.equal(a.avancoS, AVANCO_CALADO_S);
  assert.ok(Math.abs(a.posicaoS - 11.4) < 1e-9);
  const lenta = arranqueDaEntrada({ entraEmS: 12.4 }, 0.8);
  assert.ok(Math.abs(lenta.posicaoS + lenta.avancoS * 0.8 - 12.4) < 1e-9, 'à velocidade dela');
  const doZero = arranqueDaEntrada({ entraEmS: 0 }, 1);
  assert.deepEqual(doZero, { avancoS: 0, posicaoS: 0 });
  const quase = arranqueDaEntrada({ entraEmS: 0.35 }, 1);
  assert.ok(Math.abs(quase.avancoS - 0.35) < 1e-9 && quase.posicaoS === 0);
});
caso('a esperada: a que sai no instante dá o entraEmS, e depois anda à velocidade de cada uma', () => {
  const p = { entraEmS: 0.35, inicioS: 180 };
  assert.ok(Math.abs(esperadaDaEntrada(p, 180, 1, 1) - 0.35) < 1e-12);
  assert.ok(Math.abs(esperadaDaEntrada(p, 182, 1, 1) - 2.35) < 1e-12);
  // A que sai a 1,25x: 2 s dela são 1,6 s reais; a que entra a 0,96x anda 1,536 s.
  assert.ok(Math.abs(esperadaDaEntrada(p, 182, 1.25, 0.96) - (0.35 + 1.6 * 0.96)) < 1e-12);
  assert.ok(esperadaDaEntrada(p, 179, 1, 1) < 0.35, 'antes do instante, antes do entraEmS');
});
caso('o acerto: certo, puxão, salto calado, e desistir à vista', () => {
  assert.equal(acertoDaEntrada(0.003, false).certo, true);
  const adiantada = acertoDaEntrada(0.02, false);
  assert.ok(adiantada.taxa < 1 && adiantada.taxa >= 1 - PUXAO_A_VISTA, 'adiantada abranda');
  const atrasada = acertoDaEntrada(-0.02, true);
  assert.ok(atrasada.taxa > 1 && atrasada.taxa <= 1 + PUXAO_CALADA, 'atrasada acelera');
  assert.equal(acertoDaEntrada(-0.04, false).taxa, 1 + PUXAO_A_VISTA, 'à vista nunca mais do que 2 %');
  assert.equal(acertoDaEntrada(SALTO_CALADA_S + 0.01, true).saltar, true);
  assert.equal(acertoDaEntrada(SALTO_CALADA_S + 0.01, false).saltar, false, 'à vista não salta');
  assert.equal(acertoDaEntrada(DESISTIR_A_VISTA_S + 0.01, false).desistir, true);
  assert.equal(acertoDaEntrada(Number.NaN, false).desistir, true);
  assert.ok(TOLERANCIA_DA_FASE_S <= 0.006 && ACERTO_ATE_S >= 2);
});
caso('simulado: um arranque 45 ms atrasado fica certo antes do instante, calado', () => {
  // A que entra arranca com 45 ms de atraso; cada passo de 40 ms acerta pela regra.
  let erro = -0.045, t = -AVANCO_CALADO_S, taxa = 1;
  while (t < 0) {
    const a = acertoDaEntrada(erro, true);
    if (a.saltar) erro = 0.004; else taxa = a.taxa;
    erro += (taxa - 1) * 0.04;
    t += 0.04;
  }
  assert.ok(Math.abs(erro) < 0.008, `erro no instante ${erro}`);
});

console.log('\na dobra e a rampa da velocidade');
caso('a dobra em três passos, a um quarto, a meio e a três quartos', () => {
  assert.equal(taxaDaDobra(2, 1, 0.1, 4), 1, 'o primeiro quarto não mexe');
  assert.ok(Math.abs(taxaDaDobra(2, 1, 1.1, 4) - Math.pow(2, 2 / 3 / 12)) < 1e-12);
  assert.ok(Math.abs(taxaDaDobra(-2, 1.1, 3.9, 4) - 1.1 * Math.pow(2, -2 / 12)) < 1e-12);
  assert.equal(taxaDaDobra(0, 1.2, 3, 4), 1.2);
});
caso('a rampa: linear, e no fim exatamente no alvo', () => {
  assert.equal(passoDaRampa(0.96, 1, 0, 8000), 0.96);
  assert.ok(Math.abs(passoDaRampa(0.96, 1, 4000, 8000) - 0.98) < 1e-12);
  assert.equal(passoDaRampa(0.96, 1, 9000, 8000), 1);
});

console.log('\no motor do PC liga-o');
caso('a análise lê o ficheiro em disco e o motor agenda no relógio do áudio', () => {
  const r = ler('src/desktop/automixNoPc.web.ts');
  assert.match(r, /new OfflineAudioContext\(1, 1, TAXA_DA_ANALISE\)/);
  assert.match(r, /energiasComCroma\(/);
  assert.match(r, /setValueCurveAtTime\(/);
  const m = ler('src/desktop/motorDeAudio.web.tsx');
  assert.match(m, /definirLeitorDasJanelas\(lerJanelasNoPc\)/);
  assert.match(m, /planoDoAutomix\(\{/);
  assert.match(m, /deveAgendar\(a\.plano, posicao\)/);
  // Cada voz com os seus dez cortes, por baixo do EQ da pessoa.
  assert.match(m, /fader\.connect\(cortes\[0\]\);\n\s+cortes\[cortes\.length - 1\]\.connect\(filtros\[0\]\);/);
  // A análise da que sai só lê do disco (sem pedidos a mais ao googlevideo), salvo à última hora.
  assert.match(m, /audioNaCache\(de\)/);
  const g = ler('src/lib/ritmoGuardado.ts');
  assert.match(g, /if \(!temAutomixNativo && leitorDasJanelas\) \{\n\s+\(\{ inicio, fim \} = await leitorDasJanelas\(id, uri\)\);/);
});

// A leitura do ritmo no PC (2/12): o ficheiro descodificado, as duas janelas do Swift
// e as notas aos bocados, com o `fetch` e o `OfflineAudioContext` do browser a fingir.
{
  const TAXA = 48000;
  const duracaoS = 120;
  const total = TAXA * duracaoS;
  // Dois canais: um bombo a 120 BPM (graves) e uma nota de 440 Hz que vai e vem.
  const esq = new Float32Array(total), dir = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const t = i / TAXA;
    const naBatida = (t % 0.5) < 0.06 ? Math.sin(2 * Math.PI * 60 * t) * (1 - (t % 0.5) / 0.06) : 0;
    const nota = 0.2 * Math.sin(2 * Math.PI * 440 * t);
    esq[i] = 0.6 * naBatida + nota;
    dir[i] = 0.4 * naBatida + nota;
  }
  const buffer = { sampleRate: TAXA, length: total, numberOfChannels: 2, getChannelData: (c: number) => (c ? dir : esq) };
  const pedidos: string[] = [];
  (globalThis as any).fetch = async (url: string) => {
    pedidos.push(url);
    return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) };
  };
  (globalThis as any).OfflineAudioContext = class {
    async decodeAudioData() { return buffer; }
  };
  const web = await import('../src/desktop/automixNoPc.web.ts');
  const { energiasComCroma } = await import('../src/lib/cromaDaJanela.ts');
  try {
    const { inicio, fim } = await web.lerJanelasNoPc('abc', '/audio/abc');
    assert.deepEqual(pedidos, ['/audio/abc'], 'lê o caminho que lhe dão, uma vez');
    const mono = (de: number, ate: number) => {
      const m = new Float32Array(ate - de);
      for (let i = 0; i < m.length; i++) m[i] = (esq[de + i] + dir[de + i]) / 2;
      return m;
    };
    const esperadoInicio = energiasComCroma(mono(0, 40 * TAXA), TAXA, 0);
    const esperadoFim = energiasComCroma(mono(total - 45 * TAXA, total), TAXA, duracaoS - 45);
    assert.ok(inicio && fim, 'as duas janelas');
    assert.equal(inicio!.inicioS, 0);
    assert.ok(Math.abs(fim!.inicioS - (duracaoS - 45)) < 1e-9, `o fim começa aos ${fim!.inicioS}`);
    assert.deepEqual(inicio!.graves, esperadoInicio.graves, 'as mesmas energias do energiasComCroma');
    assert.deepEqual(fim!.total, esperadoFim.total);
    // As notas aos bocados dão o mesmo que de uma vez.
    for (let k = 0; k < 12; k++) {
      assert.ok(Math.abs(inicio!.croma![k]! - esperadoInicio.croma![k]!) < 1e-9, `nota ${k}`);
      assert.ok(Math.abs(fim!.croma![k]! - esperadoFim.croma![k]!) < 1e-9, `nota ${k} no fim`);
    }
    assert.equal(inicio!.croma!.indexOf(1), 9, 'a nota mais forte é o lá (440 Hz)');
    // Uma faixa curta demais (menos de 8 s) não tem janelas.
    (globalThis as any).OfflineAudioContext = class { async decodeAudioData() { return { ...buffer, length: TAXA * 5 }; } };
    const curta = await web.lerJanelasNoPc('c', '/audio/c');
    assert.equal(curta.inicio, null);
    assert.equal(curta.fim, null);
    // As janelas são as do ritmoGuardado.
    const g = ler('src/lib/ritmoGuardado.ts');
    assert.match(g, new RegExp(`export const JANELA_DO_INICIO_S = ${web.JANELA_DO_INICIO_S};`));
    assert.match(g, new RegExp(`export const JANELA_DO_FIM_S = ${web.JANELA_DO_FIM_S};`));
    console.log('  ok - a leitura dá as energias e as notas do Swift, nas mesmas janelas');
  } catch (e) {
    falhas++;
    console.log(`  FALHOU - a leitura do ritmo no PC: ${(e as Error).message}`);
  }
}

caso('o motor faz a passagem e as Definições do PC mostram a opção (2/12)', () => {
  const m = ler('src/desktop/motorDeAudio.web.tsx');
  // A duração da passagem é a do AutoMix, e a seguinte prepara-se mais cedo.
  assert.match(m, /const fade = duracaoDaPassagem\(\{ automix: st\.automix, crossfadeSegundos: st\.crossfadeSegundos \?\? 0 \}\);/);
  assert.match(m, /devePrepararSeguinte\(c, avanco\)/);
  // O AutoMix antes do crossfade, e a passagem dele a cada timeupdate.
  assert.match(m, /if \(seguinte && st\.automix && c\.temFaixaSeguinte && !c\.repeatUma && !c\.mesmoDisco && automixTrata\(seguinte, posicao, duracao, fade\)\) return;\n\s+if \(seguinte && deveComecarCrossfade\(c\)\)/);
  assert.match(m, /if \(passagem\?\.automix\) \{ cuidarDoAutomix\(passagem\.automix, posicao, c\.repeatUma\); return; \}/);
  // As curvas das duas vozes de uma vez, no relógio do áudio; a que entra arranca calada.
  assert.match(m, /agendarCurvas\(sai, curvas\.sai, quando, segundos\);\n\s+agendarCurvas\(entra, curvas\.entra, quando, segundos\);/);
  assert.match(m, /automix: \{ plano, instante, arrancaEm: instante - avancoS,/);
  // A fase acerta-se só até ACERTO_ATE_S, e desfazer limpa os cortes e a dobra.
  assert.match(m, /if \(p\.arrancou && !p\.desistiu && decorrido <= ACERTO_ATE_S\)/);
  assert.match(m, /desfazerAutomixNasVozes\(p\?\.automix\);/);
  // Depois de uma passagem na batida a velocidade volta numa rampa, e o efeito da velocidade não a corta.
  assert.match(m, /rampaRef\.current = \{ id, de: e\.audio\.playbackRate, para: alvo, inicio: performance\.now\(\) \};/);
  assert.match(m, /if \(rampa && rampa\.inicio > 0 && rampa\.id === ativa\(g\)\.id\) rampa\.para = velocidade;/);
  // A seguinte da Jam ou de quem se segue não passa por aqui (o `emSala` sai antes).
  assert.ok(m.indexOf('if (emSala())') < m.indexOf('automixTrata(seguinte, posicao'));
  // As Definições: a opção só com o motor só de áudio, guardada como no iPhone.
  const d = ler('src/desktop/paginas/SettingsPage.web.tsx');
  assert.match(d, /\{haMotorSoDeAudio\(\) \? \(\n\s+<ToggleLine label=\{ROTULOS\.automix\}/);
  assert.match(d, /onChange=\{\(v\) => \{ usePlayer\.setState\(\{ automix: v \}\); void setAutomix\(v\); \}\}/);
  assert.match(d, /automix: efeitoDoAutomix\(\{ ligado: automix, crossfadeS: crossfade, aPoupar: false \}\),/);
  assert.match(ler('src/i18n/fr.ts'), /"Blend songs like a DJ, on the beat when the tempos match\.":/);
});

if (falhas) { console.log(`\n${falhas} caso(s) falharam.`); process.exit(1); }
console.log('\nO AutoMix no PC: todos os casos passaram.');
