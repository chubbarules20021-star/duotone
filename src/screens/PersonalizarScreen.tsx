import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image as ImagemRN, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { EscolherIconeDaApp } from '../components/EscolherIconeDaApp';
import { temLiquidGlass, Vidro } from '../components/Vidro';
import { comAlfa } from '../lib/doca';
import type { Track } from '../types';
import { Grupo, Linha, LinhaAlta, LinhaInterruptor } from '../components/ListaAgrupada';
import { Deslizador } from '../components/Deslizador';
import { SeletorDeTexto } from '../components/SeletorDeTexto';
import { MenuFlutuante, type Ancora } from '../components/MenuFlutuante';
import type { PlayerAction } from '../components/PlayerActionsSheet';
import { PromptSheet } from '../components/PromptSheet';
import { ShareFriendSheet } from '../components/ShareFriendSheet';
import { avisarFeito, avisarRemocao } from '../lib/avisoDeRemocao';
import { chaveDoAspeto, MAXIMO_DE_PRESETS, MAXIMO_DO_NOME, nomeDoPreset, nomeSugerido, type PresetDaAparencia } from '../lib/presetsDaAparencia';
import { usePresetsDaAparencia } from '../state/presetsDaAparencia';
import { medirNoEcra } from '../state/vooDoQuadrado';
import { Screen, useCabecalhoQueEncolhe } from '../components/Screen';
import {
  BOTOES_DO_LEITOR, degradesDoPoster, emCinzento, ESTILOS_DA_CAPA, fonteDosTitulos, MAXIMO_DE_BOTOES, NOMES_DAS_SECOES, NOMES_DOS_BOTOES, olhoDaOrigem, tamanhoDasLetras, TEMAS, veuDoLeitor,
  type Aparencia, type BotaoDoLeitor, type EstiloDaCapa, type SecaoDaHome,
} from '../lib/aparencia';
import { capaParaLista } from '../lib/capaDoEcraBloqueado';
import { CAPA_FLUTUANTE, ondaSeno } from '../lib/capaFlutuante3D';
import { LINHAS_DE_EXEMPLO, linhasDaLetraNaPrevia } from '../lib/letraDaPrevia';
import { LADO_DO_PLAY, MARGEM_DA_CAPA, RAIO_DA_CAPA, TETO_DA_CAPA } from '../lib/medidasDoLeitor';
import { appEstaVisivel, ouvirVisibilidade } from '../lib/appVisibility';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { lyricsCacheKey, useLyrics } from '../state/lyrics';
import { displayArtist, tituloNoLeitor } from '../lib/artistName';
import { rotuloDaOrigem } from '../lib/origemDaFila';
import { raioDosCantosDoEcra } from '../lib/gaveta';
import { MUSICA_NO_VIDRO, VIDRO_DA_BASE } from '../lib/vidroDaBase';
import { FundoEmGradiente } from '../components/FundoEmGradiente';
import { useCorDoAmbiente } from '../hooks/useCorDoAmbiente';
import { useFotoDoPoster } from '../hooks/useFotoDoPoster';
import { fotoPequena } from '../lib/fotosDoPoster';
import { hapticSelection } from '../lib/haptics';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { COR_DO_ICONE_NO_METAL, NoMetal } from '../components/DiscoDeMetal';
import { useAparencia, useTemaDaAparencia } from '../state/aparencia';
import { useCapaIOS } from '../state/capaIOS';
import { usePlayer } from '../state/player';
import { useTheme } from '../state/theme';
import { colors, radii, spacing } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Personalizar'>;

/** A vinheta do fundo com a capa 3D, a mesma do leitor. */
const VINHETA_DA_CAPA_3D = require('../../assets/capa3d-vinheta.png');

/** As escolhas que abrem um menu: os nomes e os valores, pela mesma ordem. */
const ESCOLHAS = {
  fundoApp: { rotulo: 'Background', icone: 'contrast-outline', nomes: ['Dark', 'OLED black'], valores: ['dark', 'oled'] },
  listas: { rotulo: 'Lists', icone: 'list-outline', nomes: ['Comfortable', 'Compact'], valores: ['comfortable', 'compact'] },
  titulos: { rotulo: 'Titles', icone: 'text-outline', nomes: ['Default', 'Serif', 'Mono'], valores: ['padrao', 'serif', 'mono'] },
  topo: { rotulo: 'Top', icone: 'albums-outline', nomes: ['Duotone', 'Playing from'], valores: ['marca', 'origem'] },
  titulo: { rotulo: 'Title', icone: 'reorder-three-outline', nomes: ['Centred', 'Left'], valores: ['centro', 'esquerda'] },
  barra: { rotulo: 'Progress bar', icone: 'remove-outline', nomes: ['Thin', 'Thick'], valores: ['fina', 'grossa'] },
  play: { rotulo: 'Play button', icone: 'play-circle-outline', nomes: ['Metal', 'Filled', 'Ring', 'Icon'], valores: ['metal', 'cheio', 'anel', 'icone'] },
  controlos: { rotulo: 'Controls', icone: 'color-palette-outline', nomes: ['Accent colour', 'White'], valores: ['destaque', 'branco'] },
  posterImagem: { rotulo: 'Poster image', icone: 'person-outline', nomes: ['Artist photos', 'Artwork'], valores: ['artista', 'capa'] },
  fundoLeitor: {
    rotulo: 'Background', icone: 'image-outline',
    nomes: ['Blurred artwork', 'Artwork colour', 'Gradient', 'Black'], valores: ['capa', 'cor', 'gradiente', 'preto'],
  },
  brilho: { rotulo: 'Background brightness', icone: 'sunny-outline', nomes: ['Darker', 'Dark', 'Default', 'Light', 'Lighter'], valores: [10, 30, 50, 70, 90] },
  tamanhoDasLetras: { rotulo: 'Text size', icone: 'text-outline', nomes: ['Small', 'Medium', 'Large'], valores: ['p', 'm', 'g'] },
} as const;
type ChaveDeEscolha = keyof typeof ESCOLHAS;

const ICONES_DOS_BOTOES: Record<BotaoDoLeitor, keyof typeof Ionicons.glyphMap> = {
  fila: 'list-outline', visibilidade: 'eye-outline', eq: 'options-outline',
  partilhar: 'share-outline', letras: 'chatbox-ellipses-outline',
  temporizador: 'moon-outline', radio: 'radio-outline', playlist: 'albums-outline',
  descarregar: 'arrow-down-circle-outline', carro: 'car-sport-outline',
};

/**
 * "Customise" (10/10, docs/PLANO-PERSONALIZACAO-IOS.md, fases 1 e 2): os temas
 * prontos e cada opção à mão, com o leitor em pequeno no topo a mudar com
 * elas. As escolhas são da store (`state/aparencia.ts`); o estilo da capa é o
 * das Definições (`state/capaIOS.ts`), e está nos dois sítios. O destaque
 * continua só nas Definições.
 */
export function PersonalizarScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const cab = useCabecalhoQueEncolhe();
  const ap = useAparencia(useShallow((s) => ({
    fundoApp: s.fundoApp, listas: s.listas, rotulos: s.rotulos, topo: s.topo, titulo: s.titulo, barra: s.barra,
    play: s.play, metalNoPlay: s.metalNoPlay, controlos: s.controlos, posterImagem: s.posterImagem, posterMono: s.posterMono, botoes: s.botoes, flutuar: s.flutuar, fundoLeitor: s.fundoLeitor, brilho: s.brilho,
    titulos: s.titulos, tamanhoDasLetras: s.tamanhoDasLetras, abrirNasLetras: s.abrirNasLetras, molaNaLetra: s.molaNaLetra,
    vidro: s.vidro, vidroDeOrigem: s.vidroDeOrigem, opacidadeDoVidro: s.opacidadeDoVidro, desfocadoDoVidro: s.desfocadoDoVidro, fundoDaMusica: s.fundoDaMusica,
    secoesDaHome: s.secoesDaHome, escondidasDaHome: s.escondidasDaHome,
  })));
  const capa = useCapaIOS((s) => s.style);
  // A pré-visualização ao vivo (27/11): acende o ecrã a que a última opção mexida diz
  // respeito, e à direita mostra a Home ou a Playlist (as listas). Vê-se pela
  // aparência que mudou, e não por cada linha: assim apanha também os temas e os presets.
  const [foco, setFoco] = useState<EcraDaPrevia>('np');
  const [direita, setDireita] = useState<'home' | 'lista'>('home');
  const anterior = useRef(ap);
  useEffect(() => {
    const mudou = (Object.keys(ap) as (keyof typeof ap)[]).find((k) => ap[k] !== anterior.current[k]);
    anterior.current = ap;
    const f = mudou ? ecraDaOpcao(mudou) : null;
    if (f) { setFoco(f); if (f === 'home' || f === 'lista') setDireita(f); }
  }, [ap]);
  const capaAntes = useRef(capa);
  useEffect(() => { if (capaAntes.current !== capa) { capaAntes.current = capa; setFoco('np'); } }, [capa]);
  const tema = useTemaDaAparencia();
  const { mudar, escolherTema, alternarBotao, alternarSecao, moverSecao } = useAparencia.getState();

  // Os presets (26/11, `lib/presetsDaAparencia.ts`): o aspeto de agora com um nome.
  const presets = usePresetsDaAparencia((s) => s.presets);
  useEffect(() => { void usePresetsDaAparencia.getState().carregar(); }, []);
  const aspeto = useAparencia((s) => chaveDoAspeto(s, capa));
  const emUso = presets.find((p) => chaveDoAspeto(p.aparencia, p.capa) === aspeto)?.id ?? null;
  const cheioDePresets = presets.length >= MAXIMO_DE_PRESETS;
  /** A caixa do nome: um preset novo (`id` null) ou mudar o nome de um. */
  const [nomear, setNomear] = useState<{ id: string | null; inicial: string } | null>(null);
  const [menuDoPreset, setMenuDoPreset] = useState<{ id: string; ancora: Ancora | null } | null>(null);
  /** O preset a mandar a amigos pelo chat (28/11): a folha de sempre do "Send to friends". */
  const [aPartilhar, setAPartilhar] = useState<PresetDaAparencia | null>(null);
  /** O que o menu de um preset faz depois de fechar (a caixa do nome é outro Modal). */
  const depoisDoMenu = useRef<(() => void) | null>(null);
  /**
   * Cada preset mede-se pela sua vista, e não pelo `currentTarget` do toque longo
   * (27/11, depois da 7.2.8: segurar fechava a app). O toque longo chega por um
   * temporizador com o evento do toque, e o React já lhe pôs o `currentTarget` a
   * null: o `measureInWindow` de null rebentava.
   */
  const vistasDosPresets = useRef(new Map<string, View>());
  const segurarPreset = (id: string) => () => {
    hapticSelection();
    void medirNoEcra(vistasDosPresets.current.get(id) ?? null).then((ancora) => setMenuDoPreset({ id, ancora }));
  };
  const accoesDoPreset: PlayerAction[] = (() => {
    const p = menuDoPreset ? presets.find((x) => x.id === menuDoPreset.id) : undefined;
    if (!p) return [];
    const { atualizar, apagar } = usePresetsDaAparencia.getState();
    const fechar = (depois?: () => void) => { depoisDoMenu.current = depois ?? null; setMenuDoPreset(null); };
    return [
      // Mandar a amigos (28/11): chega à conversa como um cartão, e quem o recebe vê-o, usa-o ou guarda-o.
      { label: 'Send to friends', icon: 'paper-plane-outline', onPress: () => fechar(() => setAPartilhar(p)) },
      { label: 'Rename', icon: 'pencil-outline', onPress: () => fechar(() => setNomear({ id: p.id, inicial: p.nome })), inicioDeGrupo: true },
      {
        label: 'Update to current look', icon: 'refresh-outline', disabled: emUso === p.id,
        onPress: () => fechar(() => { atualizar(p.id); avisarFeito('Preset updated', p.nome); }),
      },
      {
        label: 'Delete preset', icon: 'trash-outline', destructive: true, inicioDeGrupo: true,
        onPress: () => fechar(() => {
          const repor = apagar(p.id);
          if (repor) avisarRemocao({ texto: 'Preset deleted', detalhe: p.nome, desfazer: repor });
        }),
      },
    ];
  })();

  const [menu, setMenu] = useState<{ chave: ChaveDeEscolha; ancora: Ancora } | null>(null);
  const [menuDaCapa, setMenuDaCapa] = useState<Ancora | null>(null);
  const [menuDaSecao, setMenuDaSecao] = useState<{ secao: SecaoDaHome; ancora: Ancora } | null>(null);
  const abrir = (chave: ChaveDeEscolha) => (ancora: Ancora) => setMenu({ chave, ancora });
  const indiceDe = (chave: ChaveDeEscolha) => {
    const valores = ESCOLHAS[chave].valores as readonly (string | number)[];
    const atual = ap[chave] as string | number;
    if (chave === 'brilho') {
      // O mais perto (um brilho guardado à mão pode não ser um dos cinco).
      let melhor = 0;
      valores.forEach((v, i) => { if (Math.abs(Number(v) - Number(atual)) < Math.abs(Number(valores[melhor]) - Number(atual))) melhor = i; });
      return melhor;
    }
    return Math.max(0, valores.indexOf(atual));
  };
  const valorDe = (chave: ChaveDeEscolha) => ESCOLHAS[chave].nomes[indiceDe(chave)];
  const accoes: PlayerAction[] = menu
    ? ESCOLHAS[menu.chave].nomes.map((nome, i) => ({
      label: nome,
      icon: 'checkmark',
      escolhida: i === indiceDe(menu.chave),
      onPress: () => {
        hapticSelection();
        mudar(menu.chave as keyof Aparencia, ESCOLHAS[menu.chave].valores[i] as never);
        setMenu(null);
      },
    }))
    : [];
  const accoesDaCapa: PlayerAction[] = ESTILOS_DA_CAPA.map((e) => ({
    label: e.nome,
    icon: 'checkmark',
    escolhida: e.valor === capa,
    onPress: () => {
      useCapaIOS.getState().setStyle(e.valor);
      setMenuDaCapa(null);
    },
  }));
  // Uma secção da Home: mostrar ou esconder, e mudar de lugar. Sem arrastar:
  // as linhas competem com o deslizar da página (a regra das listas).
  const accoesDaSecao: PlayerAction[] = (() => {
    if (!menuDaSecao) return [];
    const { secao } = menuDaSecao;
    const i = ap.secoesDaHome.indexOf(secao);
    const escondida = ap.escondidasDaHome.includes(secao);
    const fazer = (f: () => void) => () => { hapticSelection(); f(); setMenuDaSecao(null); };
    return [
      { label: escondida ? 'Show on Home' : 'Hide from Home', icon: escondida ? 'eye-outline' : 'eye-off-outline', onPress: fazer(() => alternarSecao(secao)) },
      { label: 'Move to top', icon: 'arrow-up-circle-outline', disabled: i <= 0, onPress: fazer(() => moverSecao(secao, 'topo')), inicioDeGrupo: true },
      { label: 'Move up', icon: 'arrow-up', disabled: i <= 0, onPress: fazer(() => moverSecao(secao, 'cima')) },
      { label: 'Move down', icon: 'arrow-down', disabled: i >= ap.secoesDaHome.length - 1, onPress: fazer(() => moverSecao(secao, 'baixo')) },
    ];
  })();
  const nomeDaCapa = ESTILOS_DA_CAPA.find((e) => e.valor === capa)?.nome ?? null;
  const linha = (chave: ChaveDeEscolha) => (
    <Linha icone={ESCOLHAS[chave].icone} rotulo={ESCOLHAS[chave].rotulo} valor={valorDe(chave)} chevron aoTocar={abrir(chave)} />
  );
  const cheio = ap.botoes.length >= MAXIMO_DE_BOTOES;

  return (
    <Screen title="Customise" onBack={() => navigation.goBack()} encolhe={cab}
      // Presa por baixo do título (27/11): as opções rolam por baixo dela.
      fixo={<PreviaAoVivo ap={ap} capa={capa} foco={foco} direita={direita}
        aoEscolher={(e) => { hapticSelection(); setDireita(e); setFoco(e); }} />}>
      <MenuFlutuante visivel={!!menu} ancora={menu?.ancora ?? null} accoes={accoes} aoFechar={() => setMenu(null)} />
      <MenuFlutuante visivel={!!menuDaCapa} ancora={menuDaCapa} accoes={accoesDaCapa} aoFechar={() => setMenuDaCapa(null)} />
      <MenuFlutuante visivel={!!menuDaSecao} ancora={menuDaSecao?.ancora ?? null} accoes={accoesDaSecao} aoFechar={() => setMenuDaSecao(null)} />
      <MenuFlutuante
        visivel={!!menuDoPreset}
        ancora={menuDoPreset?.ancora ?? null}
        titulo={presets.find((p) => p.id === menuDoPreset?.id)?.nome}
        accoes={accoesDoPreset}
        aoFechar={() => setMenuDoPreset(null)}
        aoFechado={() => { const f = depoisDoMenu.current; depoisDoMenu.current = null; f?.(); }}
      />
      <ShareFriendSheet visible={!!aPartilhar} itemType="preset" item={aPartilhar} onClose={() => setAPartilhar(null)} />
      <PromptSheet
        visible={!!nomear}
        title={nomear?.id ? 'Rename preset' : 'Save preset'}
        placeholder="Name"
        initialValue={nomear?.inicial}
        submitLabel={nomear?.id ? 'Rename' : 'Save'}
        onClose={() => setNomear(null)}
        onSubmit={(nome) => {
          const { guardarAtual, renomear } = usePresetsDaAparencia.getState();
          if (nomear?.id) renomear(nomear.id, nome);
          else { guardarAtual(nome); avisarFeito('Preset saved', nomeDoPreset(nome)); }
          setNomear(null);
        }}
      />
      <Animated.ScrollView
        style={{ flex: 1 }}
        onScroll={cab.onScroll}
        scrollEventThrottle={cab.scrollEventThrottle}
        scrollIndicatorInsets={{ top: cab.espaco }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: cab.espaco, paddingBottom: insets.bottom + 48, gap: spacing.xl }}
      >
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={styles.tituloDosTemas}>THEMES</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filaDosTemas} contentContainerStyle={{ alignItems: 'flex-end' }}>
            {TEMAS.map((t) => (
              <Pressable
                key={t.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: tema === t.id }}
                onPress={() => { hapticSelection(); escolherTema(t.id); }}
                style={[styles.tema, tema === t.id && styles.temaEscolhido]}
              >
                <Text style={[styles.nomeDoTema, tema === t.id && { color: colors.text }]}>{t.nome}</Text>
                <View style={[styles.luzDoTema, tema !== t.id && styles.luzApagada]} />
              </Pressable>
            ))}
            {/* Os presets guardados: tocar põe o aspeto, segurar abre o menu. */}
            {presets.map((p) => (
              <Pressable
                key={p.id}
                ref={(v) => { if (v) vistasDosPresets.current.set(p.id, v); else vistasDosPresets.current.delete(p.id); }}
                accessibilityRole="radio"
                accessibilityState={{ selected: emUso === p.id }}
                accessibilityHint="Hold for options"
                onPress={() => { hapticSelection(); usePresetsDaAparencia.getState().aplicar(p.id); }}
                onLongPress={segurarPreset(p.id)}
                delayLongPress={350}
                style={[styles.tema, styles.temaComIcone, emUso === p.id && styles.temaEscolhido]}
              >
                <Ionicons name="bookmark" size={12} color={emUso === p.id ? colors.text : colors.textTertiary} />
                <Text numberOfLines={1} style={[styles.nomeDoTema, emUso === p.id && { color: colors.text }]}>{p.nome}</Text>
                <View style={[styles.luzDoTema, emUso !== p.id && styles.luzApagada]} />
              </Pressable>
            ))}
            {tema === 'custom' && !emUso ? (
              <View accessibilityRole="radio" accessibilityState={{ selected: true }} style={[styles.tema, styles.temaEscolhido]}>
                <Text style={[styles.nomeDoTema, { color: colors.text }]}>Custom</Text>
                <View style={styles.luzDoTema} />
              </View>
            ) : null}
            {!emUso && !cheioDePresets ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save as preset"
                onPress={() => { hapticSelection(); setNomear({ id: null, inicial: nomeSugerido(presets) }); }}
                style={({ pressed }) => [styles.tema, styles.temaComIcone, styles.temaNovo, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="add" size={15} color={colors.textSecondary} />
                <Text style={styles.nomeDoTema}>Save</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          <Text style={styles.notaDosTemas}>
            {presets.length ? 'Save the look you have now. Hold a preset to send it to friends, rename, update or delete it.' : 'Save the look you have now as a preset.'}
          </Text>
        </View>

        <Grupo titulo="App" rodape={[
          ap.fundoDaMusica ? "The artwork's colour washes the top of each page, and changes with the music." : null,
          'The accent colour is in Settings → Appearance.',
        ]}>
          {/* O Liquid Glass do iOS 26 (27/11): só aparece onde o vidro existe. */}
          {temLiquidGlass ? (
            <LinhaInterruptor icone="water-outline" rotulo="Liquid Glass" valor={ap.vidro} aoMudar={(v) => mudar('vidro', v)} />
          ) : null}
          {/* A opacidade do vidro (28/11, pedido do João: "uma barra de ajuste de
              opacidade"): 0 é o vidro limpo, 100 uma cápsula escura. Só com ele ligado. */}
          {temLiquidGlass && ap.vidro ? (
            <LinhaAlta icone="contrast-outline" rotulo="Glass opacity">
              <Deslizador valor={ap.opacidadeDoVidro} rotulo="Glass opacity" formatar={(v) => `${v}%`}
                aoMudar={(v) => mudar('opacidadeDoVidro', v)} />
            </LinhaAlta>
          ) : null}
          {/* O desfocado por baixo do vidro (28/11, o João: "faz uma draggable bar para
              ajustar o blur"): 0 é o vidro limpo, 100 o desfocado inteiro da 7.3.4. */}
          {temLiquidGlass && ap.vidro ? (
            <LinhaAlta icone="aperture-outline" rotulo="Glass blur">
              <Deslizador valor={ap.desfocadoDoVidro} rotulo="Glass blur" formatar={(v) => `${v}%`}
                aoMudar={(v) => mudar('desfocadoDoVidro', v)} />
            </LinhaAlta>
          ) : null}
          <LinhaInterruptor icone="color-fill-outline" rotulo="Background follows the song" valor={ap.fundoDaMusica} aoMudar={(v) => mudar('fundoDaMusica', v)} />
          {linha('fundoApp')}
          {linha('listas')}
          {linha('titulos')}
          <LinhaInterruptor icone="pricetag-outline" rotulo="Tab bar labels" valor={ap.rotulos} aoMudar={(v) => mudar('rotulos', v)} />
        </Grupo>

        {/* O ícone da app (26/11, item 9 do plano): só com o módulo na build. */}
        <EscolherIconeDaApp />

        <Grupo titulo="Now Playing" rodape={capa === 'poster' ? (ap.posterImagem === 'artista'
          ? 'A different photo of the artist for each song, while there are photos. Without them, the artwork.'
          : 'The artwork is the background and fades into its own colour.')
          : capa === 'floating' && !ap.flutuar ? 'The 3D artwork stays still.' : null}>
          <Linha icone="square-outline" rotulo="Artwork" valor={nomeDaCapa} chevron aoTocar={setMenuDaCapa} />
          {capa === 'poster' ? linha('posterImagem') : null}
          {capa === 'poster' ? (
            <LinhaInterruptor icone="film-outline" rotulo="Black and white" valor={ap.posterMono} aoMudar={(v) => mudar('posterMono', v)} />
          ) : null}
          {linha('topo')}
          {linha('titulo')}
          {linha('barra')}
          {linha('play')}
          {linha('controlos')}
          {capa === 'floating' ? (
            <LinhaInterruptor icone="cube-outline" rotulo="Float" valor={ap.flutuar} aoMudar={(v) => mudar('flutuar', v)} />
          ) : null}
          {/* Com o Poster o fundo é a capa: o fundo e o brilho não se aplicam. */}
          {capa !== 'poster' ? linha('fundoLeitor') : null}
          {capa !== 'poster' && ap.fundoLeitor !== 'preto' ? linha('brilho') : null}
        </Grupo>

        <Grupo titulo="Lyrics" rodape={ap.abrirNasLetras ? 'Now Playing opens on the lyrics when the song has them.' : null}>
          {linha('tamanhoDasLetras')}
          <LinhaInterruptor icone="chatbox-ellipses-outline" rotulo="Open on lyrics" valor={ap.abrirNasLetras} aoMudar={(v) => mudar('abrirNasLetras', v)} />
          {/* A letra com mola (25/11, item 4 do plano): quem a lê é o `LyricsView`. */}
          <LinhaInterruptor icone="water-outline" rotulo="Flowing lyrics" valor={ap.molaNaLetra} aoMudar={(v) => mudar('molaNaLetra', v)} />
        </Grupo>

        <Grupo titulo="Buttons below" rodape={`Up to ${MAXIMO_DE_BOTOES}, in the order you turn them on.`}>
          {BOTOES_DO_LEITOR.map((b) => (
            <LinhaInterruptor
              key={b}
              icone={ICONES_DOS_BOTOES[b]}
              rotulo={NOMES_DOS_BOTOES[b]}
              valor={ap.botoes.includes(b)}
              desativada={cheio && !ap.botoes.includes(b)}
              aoMudar={() => { hapticSelection(); alternarBotao(b); }}
            />
          ))}
        </Grupo>

        <Grupo titulo="Home" rodape="Tap a section to hide it or move it.">
          {ap.secoesDaHome.map((secao) => {
            const escondida = ap.escondidasDaHome.includes(secao);
            return (
              <Linha
                key={secao}
                icone={escondida ? 'eye-off-outline' : 'eye-outline'}
                rotulo={NOMES_DAS_SECOES[secao]}
                valor={escondida ? 'Hidden' : null}
                chevron
                aoTocar={(ancora) => setMenuDaSecao({ secao, ancora })}
              />
            );
          })}
        </Grupo>

        <Text style={styles.nota}>Saved on this iPhone.</Text>
      </Animated.ScrollView>
    </Screen>
  );
}

/**
 * As medidas do ecrã de verdade, para as prévias se desenharem à escala da app
 * (28/11, D da análise do iPhone): antes eram uma maquete de 200 × 360 (1,8; um
 * iPhone tem ~2,17) com números próprios, e foram ficando para trás à medida que a
 * app mudou. Agora desenham-se em W × H com as medidas da app, e a moldura encolhe.
 */
type Medidas = { W: number; H: number; topo: number; fundo: number; raio: number };
const MedidasDaPrevia = createContext<Medidas>({ W: 393, H: 852, topo: 59, fundo: 34, raio: 55 });
/** A altura das molduras no ecrã: a largura sai da proporção do iPhone. */
const ALTURA_DA_MOLDURA = 270;

/**
 * O leitor à escala, a seguir as escolhas: o fundo, o topo (com a origem real), a
 * capa (Simple, Full, Floating 3D, Poster), o título com o coração e as reticências,
 * a barra, os controlos na cor escolhida e os botões de baixo com os nomes. Com a
 * música que está a tocar, ou um quadrado da cor do destaque.
 */
function PreviaDoLeitor({ ap, capa, faixa, naLetra = false }: { ap: Aparencia; capa: EstiloDaCapa; faixa: Track | null; naLetra?: boolean }) {
  const { W, H, topo, raio } = useContext(MedidasDaPrevia);
  const arte = faixa?.artworkUrl ?? null;
  // O título limpo, como o leitor o mostra (o cru é o do vídeo: "Artista - Música ...").
  const titulo = faixa ? tituloNoLeitor(faixa) : null;
  const artista = faixa ? displayArtist(faixa) : null;
  const corDoTema = useTheme((s) => s.theme.color);
  const corDosControlos = ap.controlos === 'branco' ? colors.text : corDoTema;
  const veu = veuDoLeitor(ap.brilho);
  const uri = arte ? capaParaLista(arte) : null;
  const poster = capa === 'poster';
  // A mesma foto que o leitor vai mostrar para esta música (a escolha fica guardada).
  const foto = useFotoDoPoster(poster && ap.posterImagem === 'artista' ? faixa : null);
  const imagemDoPoster = foto ?? uri;
  const tomLido = useCorDoAmbiente(poster ? (foto ? fotoPequena(foto) : uri) : null) ?? colors.bg;
  const tom = ap.posterMono ? emCinzento(tomLido) : tomLido;
  // A origem real do que toca, como o topo do leitor ("Playing from …").
  const origemDaFila = usePlayer((s) => s.origemDaFila);
  const origem = rotuloDaOrigem(origemDaFila, { sugerida: false, doRadio: false });
  const aoCentro = ap.titulo === 'centro';

  // As medidas do PlayerRoot (`lib/medidasDoLeitor.ts`): a capa W − 48 (no máximo
  // 42 % da altura), 20 de ar por cima dela; a Full ocupa a largura toda. O resto,
  // pelas frações do leitor num iPhone 17 Pro (o título a 64 %, a barra a 72,5 %,
  // os controlos a 82,5 %, os botões a 93 %).
  const ladoDaCapa = capa === 'full' ? W : Math.min(W - MARGEM_DA_CAPA, H * TETO_DA_CAPA);
  // A capa 3D a flutuar como no leitor, a 60 Hz e só com a Customise à frente.
  const flutuacao = useFlutuacaoDaPrevia(capa === 'floating' && ap.flutuar && !naLetra);
  const topoDaCapa = topo + 44 + (capa === 'full' ? 0 : 20);
  const yTitulo = H * 0.64;
  const yBarra = H * 0.725;
  const yControlos = H * 0.825;
  const yBotoes = H * 0.93;
  const grossa = ap.barra === 'grossa';

  const play = (() => {
    if (ap.play === 'metal') {
      return <NoMetal ligado lado={LADO_DO_PLAY} aTocar><Ionicons name="pause" size={26} color={COR_DO_ICONE_NO_METAL} /></NoMetal>;
    }
    if (ap.play === 'icone') return <Ionicons name="pause" size={44} color={colors.text} />;
    return (
      <View style={[styles.playDoLeitor, ap.play === 'anel'
        ? { borderWidth: 2, borderColor: corDosControlos, backgroundColor: 'transparent' } : { backgroundColor: colors.text }]}>
        <Ionicons name="pause" size={26} color={ap.play === 'cheio' ? colors.bg : colors.text} />
      </View>
    );
  })();

  return (
    <View style={{ width: W, height: H }} accessible accessibilityLabel="Preview of Now Playing">
      <View style={[StyleSheet.absoluteFill, { borderRadius: raio, overflow: 'hidden', borderCurve: 'continuous' }]}>
        {poster ? <PosterEmPequeno uri={imagemDoPoster} tom={tom} mono={ap.posterMono} altura={yTitulo - 24} /> : <>
          {ap.fundoLeitor === 'gradiente' ? <FundoEmGradiente uri={uri} animar />
            : ap.fundoLeitor === 'preto' || !uri ? <View style={[StyleSheet.absoluteFill, { backgroundColor: ap.fundoLeitor === 'preto' ? '#000' : '#1a1a22' }]} />
            : <Image source={{ uri }} style={StyleSheet.absoluteFill} blurRadius={ap.fundoLeitor === 'cor' ? 80 : 40} contentFit="cover" />}
          {ap.fundoLeitor !== 'preto' ? (
            <LinearGradient colors={['rgba(6,6,8,0.30)', 'rgba(6,6,8,0.72)', 'rgba(6,6,8,0.95)']} locations={[0, 0.55, 1]}
              style={[StyleSheet.absoluteFill, { opacity: veu.opacidadeDoVeu }]} />
          ) : null}
          {veu.escurecer > 0 && ap.fundoLeitor !== 'preto' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: veu.escurecer }]} /> : null}
          {capa === 'floating' ? <ImagemRN source={VINHETA_DA_CAPA_3D} resizeMode="stretch" style={StyleSheet.absoluteFill} /> : null}
        </>}

        {/* O topo: o minimizar, a marca ou de onde vem, e o fechar. */}
        <View style={[styles.topoDoLeitor, { top: topo }]}>
          <Ionicons name="chevron-down" size={26} color={colors.text} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            {ap.topo === 'origem' ? (
              <View style={{ alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <ImagemRN source={require('../../assets/auth-logo.png')} style={{ width: 13, height: 13 }} resizeMode="contain" />
                  <Text style={styles.olhoDoLeitor}>{olhoDaOrigem(origem?.antes ?? 'Playing from')}</Text>
                </View>
                <Text numberOfLines={1} style={styles.origemDoLeitor}>{origem?.nome ?? 'Liked Songs'}</Text>
              </View>
            ) : (
              <View style={{ alignItems: 'center', gap: 3 }}>
                <ImagemRN source={require('../../assets/auth-logo.png')} style={{ width: 22, height: 22 }} resizeMode="contain" />
                <Text style={styles.marcaDoLeitor}>DUOTONE</Text>
              </View>
            )}
          </View>
          <Ionicons name="close" size={24} color={colors.text} />
        </View>

        {/* A capa, ou o verso dela com a letra (as opções das Lyrics). */}
        {naLetra ? (
          <View style={{ position: 'absolute', top: topoDaCapa, left: (W - ladoDaCapa) / 2, width: ladoDaCapa, height: ladoDaCapa }}>
            <VersoDaLetra lado={ladoDaCapa} raio={capa === 'full' ? 0 : capa === 'floating' ? 4 : RAIO_DA_CAPA}
              uri={uri} tamanho={ap.tamanhoDasLetras} faixa={faixa} />
          </View>
        ) : poster ? null : (
          <Animated.View style={{ position: 'absolute', top: topoDaCapa, left: (W - ladoDaCapa) / 2, width: ladoDaCapa, height: ladoDaCapa, transform: flutuacao }}>
            {capa === 'floating' ? (
              // A caixa 3D: a espessura à esquerda e em baixo (as arestas), e a face por cima.
              <View style={[StyleSheet.absoluteFill, styles.caixaDaCapa]}>
                <View style={[StyleSheet.absoluteFill, styles.arestaDaCapa]} />
                {uri ? <Image source={{ uri }} style={[StyleSheet.absoluteFill, { borderRadius: 4 }]} contentFit="cover" />
                  : <View style={[StyleSheet.absoluteFill, { borderRadius: 4, backgroundColor: corDoTema }]} />}
              </View>
            ) : uri ? <Image source={{ uri }} style={[StyleSheet.absoluteFill, { borderRadius: capa === 'full' ? 0 : RAIO_DA_CAPA }]} contentFit="cover" />
              : <View style={[StyleSheet.absoluteFill, { borderRadius: capa === 'full' ? 0 : RAIO_DA_CAPA, backgroundColor: corDoTema }]} />}
          </Animated.View>
        )}

        {/* O título e o artista, com o coração e as reticências (à esquerda, os dois à direita). */}
        <View style={[styles.linhaDoTitulo, { top: yTitulo - 26 }]}>
          {aoCentro ? <Ionicons name="heart" size={26} color={corDosControlos} /> : null}
          <View style={{ flex: 1, minWidth: 0, alignItems: aoCentro ? 'center' : 'flex-start' }}>
            <Text numberOfLines={1} style={[styles.tituloDoLeitor, fonteDosTitulos(ap.titulos)]}>{titulo ?? 'Song title'}</Text>
            <Text numberOfLines={1} style={styles.artistaDoLeitor}>{artista ?? 'Artist'}</Text>
          </View>
          {aoCentro ? null : <Ionicons name="heart" size={26} color={corDosControlos} />}
          <Ionicons name="ellipsis-horizontal" size={24} color={corDosControlos} />
        </View>

        {/* A barra, branca como a do leitor, com os tempos por baixo. */}
        <View style={[styles.barraDoLeitor, { top: yBarra, height: grossa ? 8 : 4, borderRadius: grossa ? 4 : 2 }]}>
          <View style={[styles.feitoDoLeitor, { borderRadius: grossa ? 4 : 2 }]} />
        </View>
        <View style={[styles.temposDoLeitor, { top: yBarra + (grossa ? 16 : 12) }]}>
          <Text style={styles.tempoDoLeitor}>1:02</Text>
          <Text style={styles.tempoDoLeitor}>-2:11</Text>
        </View>

        {/* Os controlos: o shuffle e o repeat na cor escolhida, o play do estilo escolhido. */}
        {([['shuffle', 0.12, 22, corDosControlos], ['play-skip-back', 0.3, 30, colors.text], ['play-skip-forward', 0.7, 30, colors.text], ['repeat', 0.88, 22, corDosControlos]] as const).map(([icone, x, tamanho, cor]) => (
          <View key={icone} style={{ position: 'absolute', top: yControlos - tamanho / 2, left: W * x - tamanho / 2 }}>
            <Ionicons name={icone} size={tamanho} color={cor} />
          </View>
        ))}
        <View style={{ position: 'absolute', top: yControlos - LADO_DO_PLAY / 2, left: W / 2 - LADO_DO_PLAY / 2, width: LADO_DO_PLAY, height: LADO_DO_PLAY, alignItems: 'center', justifyContent: 'center' }}>
          {play}
        </View>

      </View>
      {/* Os botões de baixo soltos, com e sem o Liquid Glass (e61b1e53: a cápsula de vidro à volta deles saiu). */}
      {/* Os botões de baixo, com o nome por baixo de cada um. */}
        <View style={[styles.botoesDoLeitor, { top: yBotoes - 18, left: W * 0.18, right: W * 0.18 }]}>
          {ap.botoes.map((b) => (
            <View key={b} style={{ alignItems: 'center', gap: 4, minWidth: 56 }}>
              <Ionicons name={ICONES_DOS_BOTOES[b]} size={22} color={colors.textSecondary} />
              <Text numberOfLines={1} style={styles.nomeDoBotao}>{NOMES_DOS_BOTOES[b]}</Text>
            </View>
          ))}
        </View>
    </View>
  );
}

const SENO_DA_PREVIA = ondaSeno();

/**
 * O "Float" na prévia (D, 28/11): a mesma subida e descida da capa do leitor
 * (`CAPA_FLUTUANTE`: a amplitude e o ciclo), à escala. A deriva (as inclinações)
 * fica de fora: a prévia não leva 3D a sério, que no iPhone escondia a metade de
 * trás (11/10). Sem pedir os 120 Hz (é um ciclo que nunca pára), e parada com
 * Reduzir movimento, com a app escondida e com a Customise por baixo de outra página.
 */
function useFlutuacaoDaPrevia(ligada: boolean) {
  const focada = useIsFocused();
  const reduzido = useReducedMotion();
  const [visivel, setVisivel] = useState(appEstaVisivel());
  useEffect(() => ouvirVisibilidade(setVisivel), []);
  const fase = useRef(new Animated.Value(0)).current;
  const anda = ligada && focada && !reduzido && visivel;
  useEffect(() => {
    fase.setValue(0);
    if (!anda) return undefined;
    // Uma volta de 0 a 1 em ciclo, e a onda sai da interpolação (como no leitor:
    // o loop recomeça no valor com que nasceu, e a onda vale o mesmo em 0 e em 1).
    const a = Animated.loop(Animated.timing(fase, { toValue: 1, duration: CAPA_FLUTUANTE.cicloMs, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [anda, fase]);
  return useMemo(() => [
    { translateY: fase.interpolate({ inputRange: SENO_DA_PREVIA.inputRange, outputRange: SENO_DA_PREVIA.outputRange.map((v) => v * CAPA_FLUTUANTE.amplitude) }) },
  ], [fase]);
}

/**
 * O verso da capa com a letra, como o leitor o mostra quando se vira (D, 28/11):
 * a capa desfocada por trás, o véu, e três linhas no tamanho escolhido, a que toca
 * acesa e as outras a 40 %, com a de agora a 28 % da altura (o `LyricsView`). A
 * letra da música quando já está em memória; senão, as de exemplo.
 */
function VersoDaLetra({ lado, raio, uri, tamanho, faixa }: {
  lado: number; raio: number; uri: string | null; tamanho: Aparencia['tamanhoDasLetras']; faixa: Track | null;
}) {
  const chave = faixa ? lyricsCacheKey(faixa) : null;
  const entrada = useLyrics((s) => (chave ? s.entries[chave] : undefined));
  // A posição de quando se abriu, sem a seguir: a prévia não se redesenha a cada segundo.
  const linhas = useMemo(
    () => linhasDaLetraNaPrevia(entrada, usePlayer.getState().positionMs) ?? LINHAS_DE_EXEMPLO,
    [entrada],
  );
  const t = tamanhoDasLetras(tamanho).linha;
  // O LyricsView: 22 por cima e 16 por baixo, e a linha de agora a 28 % do resto.
  const alturaDaLetra = lado - 22 - 16;
  const topo = 22 + alturaDaLetra * 0.28 - (t.lineHeight + 18);
  return (
    <View style={[StyleSheet.absoluteFill, styles.versoDaLetra, { borderRadius: raio }]}>
      {uri ? <Image source={{ uri }} blurRadius={30} contentFit="cover" style={[StyleSheet.absoluteFill, { opacity: 0.6, transform: [{ scale: 1.12 }] }]} /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,8,15,0.5)' }]} />
      <View style={{ position: 'absolute', left: 24, right: 24, top: topo }}>
        {linhas.map((linha, i) => (
          <Text key={i} numberOfLines={2} style={[styles.linhaDaLetra, t, { opacity: i === 1 ? 1 : 0.4 }]}>{linha}</Text>
        ))}
      </View>
    </View>
  );
}

/** `letra`: o leitor virado para o verso da capa (as opções das Lyrics). */
export type EcraDaPrevia = 'np' | 'letra' | 'home' | 'lista';

/** Que ecrã mostra o que uma opção muda. As da letra viram o leitor para o verso (D, 28/11). */
function ecraDaOpcao(k: keyof Aparencia): EcraDaPrevia | null {
  if (k === 'listas') return 'lista';
  if (k === 'fundoApp' || k === 'rotulos' || k === 'vidro' || k === 'opacidadeDoVidro' || k === 'desfocadoDoVidro' || k === 'fundoDaMusica' || k === 'secoesDaHome' || k === 'escondidasDaHome') return 'home';
  if (k === 'tamanhoDasLetras' || k === 'abrirNasLetras' || k === 'molaNaLetra') return 'letra';
  return 'np';
}

/**
 * A app ao vivo, presa em cima da Customise (27/11, `docs/personalizar-ao-vivo-maquete.html`,
 * aprovada pelo João). Dois ecrãs lado a lado: o Now Playing e a Home ou a Playlist,
 * desenhados com as escolhas de agora e a música que toca. Acende-se o que a última
 * opção mexeu. "Next song" passa pelas próximas da fila (`upcomingQueue`) só aqui,
 * sem mudar a música: é para ver a cor seguir a capa.
 */
export function PreviaAoVivo({ ap, capa, foco, direita, aoEscolher }: {
  ap: Aparencia; capa: EstiloDaCapa; foco: EcraDaPrevia; direita: 'home' | 'lista'; aoEscolher: (e: 'home' | 'lista') => void;
}) {
  const atual = usePlayer((s) => s.current);
  const [indice, setIndice] = useState(0);
  const chaveDaAtual = atual ? `${atual.source}:${atual.sourceId}` : '';
  const faixas = useMemo(() => {
    const seguintes = usePlayer.getState().upcomingQueue().slice(0, 4).map((p) => p.track);
    return [atual, ...seguintes].filter((t): t is Track => !!t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- muda com a música que toca
  }, [chaveDaAtual]);
  useEffect(() => { setIndice(0); }, [chaveDaAtual]);
  const faixa = faixas.length ? faixas[indice % faixas.length]! : null;
  return (
    // Os toques passam pelas molduras até às opções por baixo (28/11, E19 da análise
    // do iPhone): presa no `fixo`, a prévia ocupa quase metade do ecrã, e um dedo
    // que pousasse nela não rolava a página. Só o seletor e o "Next song" tocam.
    <View style={styles.aoVivo} pointerEvents="box-none">
      <View style={styles.molduras} pointerEvents="none">
        <MolduraDaPrevia acesa={foco === 'np' || foco === 'letra'}><PreviaDoLeitor ap={ap} capa={capa} faixa={faixa} naLetra={foco === 'letra'} /></MolduraDaPrevia>
        <MolduraDaPrevia acesa={foco === 'home' || foco === 'lista'}><PreviaDaApp ap={ap} ecra={direita} faixa={faixa} faixas={faixas} /></MolduraDaPrevia>
      </View>
      {/* O ecrã da direita: o seletor em texto (28/11, E6); o "Next song" é uma ação. */}
      <View style={styles.chipsDaPrevia} pointerEvents="box-none">
        <SeletorDeTexto tamanho="pequeno" rotulo="Preview"
          opcoes={[{ id: 'home', label: 'Home' }, { id: 'lista', label: 'Playlist' }] as const}
          valor={direita} aoEscolher={aoEscolher} />
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: faixas.length < 2 }} disabled={faixas.length < 2}
          onPress={() => { hapticSelection(); setIndice((i) => i + 1); }} hitSlop={8}
          style={[styles.proximaDaPrevia, faixas.length < 2 && { opacity: 0.4 }]}>
          <Text style={styles.textoDaProxima}>Next song ›</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Uma moldura com a proporção do iPhone, e o ecrã de verdade (W × H) encolhido lá
 * dentro (28/11, D da análise do iPhone). O anel diz qual dos dois mudou. Sem
 * `overflow`: cada prévia recorta os seus fundos nos cantos do ecrã, e o vidro fica
 * fora do recorte (cortado, perde o rebordo).
 */
function MolduraDaPrevia({ acesa, children }: { acesa: boolean; children: React.ReactNode }) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const escala = ALTURA_DA_MOLDURA / H;
  const raio = raioDosCantosDoEcra(W, insets.bottom);
  const medidas = useMemo(() => ({ W, H, topo: insets.top, fundo: insets.bottom, raio }), [W, H, insets.top, insets.bottom, raio]);
  return (
    <View style={[styles.moldura, { width: Math.round(W * escala) + 3, height: ALTURA_DA_MOLDURA + 3, borderRadius: raio * escala + 1.5 }, acesa && styles.molduraAcesa]}>
      <View style={{ position: 'absolute', left: 1.5, top: 1.5, width: W, height: H, transform: [{ scale: escala }], transformOrigin: 'top left' }}>
        <MedidasDaPrevia.Provider value={medidas}>{children}</MedidasDaPrevia.Provider>
      </View>
    </View>
  );
}

/** Os separadores da barra de baixo, pela ordem da app, com os nomes que se veem. */
const SEPARADORES_DA_PREVIA = [
  { icone: 'home', nome: 'Home' }, { icone: 'heart', nome: 'Songs' }, { icone: 'mic', nome: 'Artists' },
  { icone: 'albums', nome: 'Playlists' }, { icone: 'person', nome: 'Profile' },
] as const;

/**
 * A Home ou a Playlist à escala: o fundo da app (escuro, OLED, e a cor da música),
 * o título com a letra escolhida, as secções da Home pela ordem escolhida (sem as
 * escondidas), as linhas confortáveis ou compactas, e a base: o mini com a capa, o
 * título e o artista, o coração, o play e o seguinte, e os separadores com ou sem
 * nomes. Com o Liquid Glass, as duas cápsulas soltas da app (a dos separadores, com
 * a do escolhido, e a da música por cima), fora do recorte.
 */
function PreviaDaApp({ ap, ecra, faixa, faixas }: { ap: Aparencia; ecra: 'home' | 'lista'; faixa: Track | null; faixas: Track[] }) {
  const { W, H, topo, fundo, raio } = useContext(MedidasDaPrevia);
  const uri = faixa?.artworkUrl ? capaParaLista(faixa.artworkUrl) : null;
  const corDaMusica = useCorDoAmbiente(ap.fundoDaMusica ? uri : null);
  const corDoTema = useTheme((s) => s.theme.color);
  const capas = faixas.length ? faixas : [];
  const capaDe = (i: number) => {
    const t = capas.length ? capas[i % capas.length] : null;
    return t?.artworkUrl ? capaParaLista(t.artworkUrl) : null;
  };
  const quadrado = (i: number, lado: number, raioDoQuadrado: number) => {
    const u = capaDe(i);
    return u ? <Image key={i} source={{ uri: u }} style={{ width: lado, height: lado, borderRadius: raioDoQuadrado }} contentFit="cover" />
      : <View key={i} style={{ width: lado, height: lado, borderRadius: raioDoQuadrado, backgroundColor: colors.surfaceHigh }} />;
  };
  const compacta = ap.listas === 'compact';
  const vidro = ap.vidro && temLiquidGlass;
  const escolhido = ecra === 'home' ? 0 : 1;
  const seccoes = ap.secoesDaHome.filter((s) => !ap.escondidasDaHome.includes(s));
  const titulo = faixa ? tituloNoLeitor(faixa) : 'Song title';
  const artista = faixa ? displayArtist(faixa) : 'Artist';
  const playDoMini = (lado: number) => (ap.play === 'metal'
    ? <NoMetal ligado lado={lado} aTocar><Ionicons name="pause" size={lado * 0.45} color={COR_DO_ICONE_NO_METAL} /></NoMetal>
    : <Ionicons name="pause" size={24} color={colors.text} />);

  // As secções da Home, cada uma com a forma que tem na app.
  const seccao = (s: SecaoDaHome, i: number) => {
    if (s === 'voltar') {
      return (
        <View key={s} style={{ gap: 10 }}>
          <Text style={styles.seccaoDaApp}>{NOMES_DAS_SECOES[s]}</Text>
          {[0, 1].map((linha) => (
            <View key={linha} style={{ flexDirection: 'row', gap: 10 }}>
              {[0, 1].map((col) => (
                <View key={col} style={styles.atalhoDaApp}>
                  {quadrado(linha * 2 + col, 52, 6)}
                  <Text numberOfLines={2} style={styles.atalhoTexto}>{linha === 0 && col === 0 ? 'Liked Songs' : faixas[linha * 2 + col] ? tituloNoLeitor(faixas[linha * 2 + col]!) : 'Mix'}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      );
    }
    if (s === 'misturaDoDia') {
      return (
        <View key={s} style={styles.cartaoDaApp}>
          {quadrado(i, 148, 10)}
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.cartaoTitulo}>Your Daily mix</Text>
            <Text numberOfLines={3} style={styles.cartaoLegenda}>{faixas.slice(0, 3).map((t) => displayArtist(t)).join(', ') || 'Your artists'}</Text>
          </View>
        </View>
      );
    }
    return (
      <View key={s} style={{ gap: 10 }}>
        <Text style={styles.seccaoDaApp}>{NOMES_DAS_SECOES[s]}</Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {[0, 1, 2].map((k) => <View key={k} style={{ gap: 6 }}>{quadrado(i + k, 120, 8)}<View style={styles.legendaFalsa} /></View>)}
        </View>
      </View>
    );
  };

  return (
    <View style={{ width: W, height: H }} accessible accessibilityLabel={ecra === 'home' ? 'Preview of Home' : 'Preview of a playlist'}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: raio, overflow: 'hidden', borderCurve: 'continuous' }]}>
        {ap.fundoApp === 'dark' ? (
          <Image source={require('../../assets/login_bg.png')} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={12} />
        ) : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: ap.fundoApp === 'oled' ? '#000' : 'rgba(6,6,8,0.88)' }]} />
        {corDaMusica ? (
          <LinearGradient colors={[comAlfa(corDaMusica, 0.55), comAlfa(corDaMusica, 0.22), comAlfa(corDaMusica, 0)]}
            locations={[0, 0.28, 0.6]} style={StyleSheet.absoluteFill} />
        ) : null}

        {/* O cabeçalho, com o título grande na letra escolhida. */}
        <View style={[styles.cabecaDaApp, { top: topo + 8 }]}>
          {ecra === 'home' ? <Ionicons name="browsers-outline" size={22} color={colors.text} /> : null}
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[styles.tituloDaApp, fonteDosTitulos(ap.titulos)]}>{ecra === 'home' ? 'Home' : 'Liked Songs'}</Text>
            {ecra === 'lista' ? <Text style={styles.subtituloDaApp}>{`${Math.max(faixas.length, 11)} saved songs`}</Text> : null}
          </View>
          <Ionicons name="search-outline" size={22} color={colors.text} />
        </View>

        {ecra === 'home' ? (
          <View style={{ position: 'absolute', top: topo + 64, left: 20, right: 20, gap: 22 }}>
            <View style={styles.pesquisaDaApp}>
              <Ionicons name="search" size={16} color={colors.textTertiary} />
              <Text style={styles.pesquisaTexto}>Songs, artists, playlists…</Text>
            </View>
            {seccoes.slice(0, 4).map(seccao)}
          </View>
        ) : (
          <View style={{ position: 'absolute', top: topo + 96, left: 0, right: 0, gap: 4 }}>
            {/* O play de metal e o shuffle num círculo, como a app (E7). */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 24, marginBottom: 14 }}>
              <NoMetal ligado lado={60} aTocar={false}><Ionicons name="play" size={26} color={COR_DO_ICONE_NO_METAL} /></NoMetal>
              <View style={styles.shuffleDaApp}><Ionicons name="shuffle" size={20} color={colors.text} /></View>
            </View>
            {Array.from({ length: 12 }, (_, i) => {
              const t = capas.length ? capas[i % capas.length] : null;
              return (
                <View key={i} style={[styles.linhaDaApp, { height: compacta ? 56 : 68 }]}>
                  {quadrado(i, compacta ? 40 : 52, 6)}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.linhaTitulo}>{t ? tituloNoLeitor(t) : 'Song title'}</Text>
                    <Text numberOfLines={1} style={styles.linhaArtista}>{t ? displayArtist(t) : 'Artist'}</Text>
                  </View>
                  <Text style={styles.linhaDuracao}>3:14</Text>
                  <Ionicons name="ellipsis-horizontal" size={18} color={colors.textSecondary} />
                </View>
              );
            })}
          </View>
        )}

        {/* Sem o vidro: a base escura de sempre, com o mini e os separadores. */}
        {vidro ? null : (
          <View style={[styles.baseDaApp, { height: 64 + 50 + fundo }]}>
            <View style={styles.miniDaApp}>
              {quadrado(0, 40, 6)}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={styles.linhaTitulo}>{titulo}</Text>
                <Text numberOfLines={1} style={styles.linhaArtista}>{artista}</Text>
              </View>
              <Ionicons name="heart" size={22} color={corDoTema} />
              {playDoMini(34)}
              <Ionicons name="play-skip-forward" size={22} color={colors.text} />
            </View>
            <View style={styles.separadoresDaApp}>
              {SEPARADORES_DA_PREVIA.map((sep, i) => (
                <View key={sep.icone} style={styles.separadorDaApp}>
                  <Ionicons name={i === escolhido ? sep.icone : (`${sep.icone}-outline` as any)} size={24} color={i === escolhido ? corDoTema : colors.textSecondary} />
                  {ap.rotulos ? <Text style={[styles.nomeDoSeparador, { color: i === escolhido ? corDoTema : colors.textSecondary }]}>{sep.nome}</Text> : null}
                </View>
              ))}
            </View>
          </View>
        )}
      </View>

      {/* Com o Liquid Glass: a cápsula dos separadores (com a do escolhido) e a da
          música por cima, soltas, como na app (`VIDRO_DA_BASE`, `MUSICA_NO_VIDRO`). */}
      {vidro ? <>
        <Vidro style={{ position: 'absolute', left: VIDRO_DA_BASE.margem, right: VIDRO_DA_BASE.margem, bottom: VIDRO_DA_BASE.fundo,
          height: VIDRO_DA_BASE.altura, borderRadius: VIDRO_DA_BASE.altura / 2 }}>
          <View style={styles.separadoresNoVidro}>
            {SEPARADORES_DA_PREVIA.map((sep, i) => (
              <View key={sep.icone} style={[styles.separadorNoVidro, i === escolhido && styles.escolhidoNoVidro]}>
                <Ionicons name={i === escolhido ? sep.icone : (`${sep.icone}-outline` as any)} size={22} color={colors.text} />
                {ap.rotulos ? <Text style={styles.nomeNoVidro}>{sep.nome}</Text> : null}
              </View>
            ))}
          </View>
        </Vidro>
        <Vidro style={{ position: 'absolute', left: MUSICA_NO_VIDRO.margem, right: MUSICA_NO_VIDRO.margem,
          bottom: VIDRO_DA_BASE.fundo + VIDRO_DA_BASE.altura + 8, height: MUSICA_NO_VIDRO.altura, borderRadius: MUSICA_NO_VIDRO.altura / 2 }}>
          <View style={[styles.miniNoVidro, { paddingLeft: MUSICA_NO_VIDRO.dentro }]}>
            {quadrado(0, MUSICA_NO_VIDRO.capa, MUSICA_NO_VIDRO.raioDaCapa)}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={styles.linhaTitulo}>{titulo}</Text>
              <Text numberOfLines={1} style={styles.linhaArtista}>{artista}</Text>
            </View>
            {playDoMini(32)}
            <Ionicons name="play-skip-forward" size={22} color={colors.text} />
          </View>
        </Vidro>
      </> : null}
    </View>
  );
}

/** O Poster à escala: a imagem até ao título, a dissolver-se na cor dela (`FundoDoPoster`). */
function PosterEmPequeno({ uri, tom, mono, altura }: { uri: string | null; tom: string; mono: boolean; altura: number }) {
  const d = degradesDoPoster(tom);
  const caixa = { position: 'absolute' as const, top: 0, left: 0, right: 0, height: altura };
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: tom }]}>
      {uri ? <Image source={{ uri }} style={caixa} contentFit="cover" /> : null}
      {mono && uri ? <View style={[caixa, styles.semCor]} /> : null}
      <LinearGradient colors={d.topo.cores} locations={d.topo.paragens} style={caixa} />
      <LinearGradient colors={d.baixo.cores} locations={d.baixo.paragens} style={caixa} />
      {mono ? <ImagemRN source={require('../../assets/grao-do-poster.png')} resizeMode="repeat" style={caixa} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tituloDosTemas: { fontSize: 13, fontWeight: '600', color: colors.textTertiary, letterSpacing: 0.4, marginLeft: spacing.lg },
  // Os temas e os presets: texto com a linha de luz por baixo do escolhido (28/11,
  // E6 da análise do iPhone), o seletor da gaveta; eram pílulas.
  tema: { height: 40, justifyContent: 'center', marginRight: 14 },
  temaEscolhido: {},
  temaComIcone: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 220 },
  luzDoTema: {
    position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, borderRadius: 1, backgroundColor: '#E9EAEE',
    shadowColor: '#E9EAEE', shadowOpacity: 0.6, shadowRadius: 5, shadowOffset: { width: 0, height: 0 },
  },
  luzApagada: { opacity: 0 },
  // O "Save": tracejado, para se ler como uma ação e não como mais um tema.
  temaNovo: {
    height: 32, alignSelf: 'center', paddingHorizontal: 12, borderRadius: radii.pill, borderCurve: 'continuous',
    borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong,
  },
  filaDosTemas: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(233,234,238,0.12)' },
  notaDosTemas: { fontSize: 12, color: colors.textTertiary, marginLeft: spacing.lg, marginRight: spacing.lg },
  nomeDoTema: { fontSize: 15, fontWeight: '700', color: '#A5A6AB' },
  nota: { fontSize: 12, color: colors.textTertiary, textAlign: 'center' },
  // A pré-visualização ao vivo (27/11): dois ecrãs a 3/4, e os chips por baixo.
  aoVivo: { paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.sm, backgroundColor: colors.bg },
  molduras: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md },
  // A moldura: o tamanho e o raio vêm do ecrã (MolduraDaPrevia); sem overflow (o vidro).
  moldura: { borderCurve: 'continuous', borderWidth: 1.5, borderColor: colors.border },
  molduraAcesa: { borderColor: colors.text },
  chipsDaPrevia: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 18 },
  proximaDaPrevia: { height: 30, justifyContent: 'center' },
  textoDaProxima: { fontSize: 14, fontWeight: '600', color: '#A5A6AB' },
  semCor: { backgroundColor: '#808080', mixBlendMode: 'saturation' },
  // O leitor à escala (D, 28/11): as medidas do PlayerRoot.
  topoDoLeitor: { position: 'absolute', left: 16, right: 16, height: 44, flexDirection: 'row', alignItems: 'center' },
  marcaDoLeitor: { fontSize: 11, fontWeight: '600', letterSpacing: 2.6, color: colors.text },
  olhoDoLeitor: { fontSize: 11, fontWeight: '600', letterSpacing: 0.8, color: colors.textSecondary, textTransform: 'uppercase' },
  origemDoLeitor: { fontSize: 14, fontWeight: '700', color: colors.text, maxWidth: 220 },
  caixaDaCapa: { shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: 16 }, transform: [{ skewY: '-4deg' }, { scaleX: 0.95 }] },
  arestaDaCapa: { borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.6)', transform: [{ translateX: -9 }, { translateY: 9 }] },
  linhaDoTitulo: { position: 'absolute', left: 24, right: 24, height: 52, flexDirection: 'row', alignItems: 'center', gap: 14 },
  tituloDoLeitor: { fontSize: 22, fontWeight: '700', color: colors.text },
  artistaDoLeitor: { fontSize: 15, color: colors.textSecondary, marginTop: 2 },
  barraDoLeitor: { position: 'absolute', left: 24, right: 24, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  // Branca, como a do leitor (ProgressBar): a cor do destaque não lhe chega.
  feitoDoLeitor: { width: '40%', height: '100%', backgroundColor: colors.text },
  temposDoLeitor: { position: 'absolute', left: 24, right: 24, flexDirection: 'row', justifyContent: 'space-between' },
  tempoDoLeitor: { fontSize: 12, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
  playDoLeitor: { width: LADO_DO_PLAY, height: LADO_DO_PLAY, borderRadius: LADO_DO_PLAY / 2, alignItems: 'center', justifyContent: 'center' },
  // O verso da capa (ArtworkLyricsCube e LyricsView): o fundo, o véu e as linhas.
  versoDaLetra: { backgroundColor: '#16161d', overflow: 'hidden' },
  linhaDaLetra: { color: '#fff', fontWeight: '700', paddingVertical: 9 },
  botoesDoLeitor: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center' },
  nomeDoBotao: { fontSize: 11, fontWeight: '600', color: colors.textTertiary },
  // A app à escala (D, 28/11).
  cabecaDaApp: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tituloDaApp: { fontSize: 32, fontWeight: '800', color: colors.text },
  subtituloDaApp: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  pesquisaDaApp: { height: 40, borderRadius: radii.md, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  pesquisaTexto: { fontSize: 15, color: colors.textTertiary },
  seccaoDaApp: { fontSize: 20, fontWeight: '700', color: colors.text },
  atalhoDaApp: { flex: 1, height: 52, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 10 },
  atalhoTexto: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.text },
  cartaoDaApp: { height: 180, borderRadius: radii.lg, backgroundColor: colors.surfaceHigh, flexDirection: 'row', gap: 12, padding: 16 },
  cartaoTitulo: { fontSize: 22, fontWeight: '800', color: '#fff' },
  cartaoLegenda: { fontSize: 12, color: 'rgba(255,255,255,0.78)' },
  legendaFalsa: { width: 80, height: 10, borderRadius: 5, backgroundColor: colors.surfaceHigh },
  shuffleDaApp: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
  linhaDaApp: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  linhaTitulo: { fontSize: 16, fontWeight: '600', color: colors.text },
  linhaArtista: { fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  linhaDuracao: { fontSize: 13, color: colors.textTertiary, fontVariant: ['tabular-nums'] },
  baseDaApp: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,20,26,0.94)',
    borderTopLeftRadius: 24, borderTopRightRadius: 24, borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)',
  },
  miniDaApp: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  separadoresDaApp: { height: 50, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  separadorDaApp: { alignItems: 'center', gap: 2, minWidth: 60 },
  nomeDoSeparador: { fontSize: 11, fontWeight: '600' },
  separadoresNoVidro: { flex: 1, flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 4 },
  separadorNoVidro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1, marginVertical: 5, marginHorizontal: 2, borderRadius: 26 },
  escolhidoNoVidro: { backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  nomeNoVidro: { fontSize: 11, fontWeight: '600', color: colors.text },
  miniNoVidro: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 16 },
});
