import {acceptsCubeSwipe,cubeDirection,cubeProgress,cubeDestination} from '../lib/lyricsCubeGesture';
import React, {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Animated,PanResponder,Platform,StyleSheet,View} from 'react-native';
import { Image as ImagemDaCapa } from 'expo-image';
import {useReducedMotion} from '../hooks/useReducedMotion';
import type {Track} from '../types';
import {LyricsView} from './LyricsView';
import {LinearGradient} from 'expo-linear-gradient';
import {CAPA_FLUTUANTE,geometriaDaLateral,LATERAIS,type Lateral} from '../lib/capaFlutuante3D';
import type {PoseDaCapa3D} from './CapaFlutuante3D';
import type {AnimacaoDaMontagem} from '../hooks/useMontagemDaCapa';
import {desfoqueLeve} from '../lib/capaGrande';
import { QuadrosNativos } from '../../modules/duotone-capa';
import type { QuadrosDaCamada, QuadrosDaPassagem } from '../lib/ocultacao';

type Props={track:Track;size:number;artwork?:string|null;front:React.ReactNode;showLyrics:boolean;onChange:(open:boolean)=>void;
  /**
   * Avisa quem monta o cubo de que ele esta a virar -- durante o arrasto do
   * dedo E durante a mola que o assenta.
   *
   * Existe por causa da sombra da capa no leitor. Ela vive numa placa POR TRAS
   * do cubo, e uma placa nao roda: a meio da volta a perspectiva encolhe a
   * face que se ve, e um canto da placa espreitava por tras dela. Com este
   * aviso, quem a desenha apaga-a enquanto o cubo se mexe.
   *
   * Opcional: quem nao a passar nao paga nada, e e por isso que a pagina do PC
   * fica exactamente como estava.
   */
  aoRodar?:(aRodar:boolean)=>void;
  /**
   * O raio das faces. A capa 3D do iPhone usa cantos quase retos
   * (lib/capaFlutuante3D.ts): num objeto com espessura, um canto largo lê-se
   * como plástico. Sem ele fica o de sempre.
   */
  raio?:number;
  /**
   * A face da capa sem fundo (o Poster do iPhone, 16/11): a capa é o fundo da
   * página, e o quadrado só se vê quando roda para as letras. Sem o véu escuro
   * da frente, que ali seria um quadrado preto a rodar.
   */
  frenteTransparente?:boolean;
  /**
   * A pose da capa 3D do iPhone (CapaFlutuante3D). Com ela, o cubo desenha-se
   * como uma CAIXA de seis faces -- a capa, as letras no verso e quatro laterais
   * com a própria capa -- e o gesto vira a caixa inteira 180° em vez de rodar um
   * cubo de 90°. Sem ela (o PC, o modo Simple) fica exatamente como era.
   */
  pose3D?:PoseDaCapa3D|null;
  /**
   * O leitor aberto (25/10). A capa fica montada com ele fechado, e aí as
   * letras não: liam a linha a cada verso, com o ecrã apagado. Montam-se de
   * novo `LETRAS_DEPOIS_MS` depois de ele abrir, já com a abertura acabada.
   */
  aVista?:boolean;
  /**
   * A Ocultação nas laterais da capa 3D (26/11, `useOcultacao` no leitor): a capa
   * que sai, enquanto passa, e a opacidade nativa dela. Sem isto (o Poster, o
   * PC), as laterais trocam com a frente, como sempre.
   */
  velhaDasLaterais?:string|null;
  opacidadeDaVelha?:Animated.AnimatedInterpolation<number>|null;
  /** O escuro do disco em cada lateral (29/11), da `useOcultacao`. */
  sombrasDasLaterais?:Partial<Record<Lateral,Animated.AnimatedAddition<number>>>|null;
  /**
   * A passagem no Core Animation (29/11, A8): a velha e o escuro de cada lateral
   * em vistas nativas, no mesmo relógio do disco. Com ela, as duas de cima não
   * se usam; `null` (um binário sem a vista, ou o Poster) fica como era.
   */
  quadrosDasLaterais?:QuadrosDaPassagem|null};
// Translação Z equivalente, também nos motores nativos que só expõem X e Y.
/** Quanto as letras esperam pela faixa: o fim da abertura e do recuo do skip. */
const LETRAS_DEPOIS_MS=900;
const depth=(z:number)=>[{rotateY:'90deg'},{translateX:-z},{rotateY:'-90deg'}];

/** Onde está uma peça da montagem (0 longe, 1 no sítio), com o recuo se for a que está presa. */
const posicaoDaPeca=(m:AnimacaoDaMontagem,i:number)=>Animated.subtract(m.pecas[i],m.recuos[i]);
/** A peça a chegar ao sítio ao longo da sua normal: a `distancia` quando está longe, 0 no sítio. */
const chegar=(m:AnimacaoDaMontagem|null,i:number,distancia:number)=>m
  ?[{rotateY:'90deg'},{translateX:posicaoDaPeca(m,i).interpolate({inputRange:[0,1],outputRange:[-distancia,0]})},{rotateY:'-90deg'}]
  :[];

/**
 * Uma lateral da caixa 3D: a faixa da capa junto àquela borda, espelhada para a
 * borda continuar pela aresta, com um véu que escurece para trás. Vira com a
 * face: começa pela mesma pose e o mesmo pivô.
 *
 * SEM grão, de propósito: vista de lado, a lateral espreme o mosaico de 60 pt em
 * poucos píxeis, e o grão só se lia como uma névoa clara -- metade das arestas
 * esbranquiçadas (14/9). A outra metade era a emenda com a face: por isso fica
 * `recuoDasLaterais` para dentro.
 *
 * É rasterizada: o conteúdo não muda, e assim a GPU compõe um bitmap por
 * fotograma da flutuação em vez de recorte, degradê e mosaicos. A transformação
 * 3D continua a animar por cima dele.
 */
/** O escuro nativo de uma lateral em repouso: preto, sem se ver (a passagem mostra-o). */
const SOMBRA_NATIVA=[StyleSheet.absoluteFill,{backgroundColor:'#000',opacity:0}];

const LateralDaCaixa=React.memo(function LateralDaCaixa({lado,size,pose3D,virar,artwork,velha=null,opacidadeDaVelha=null,sombra=null,quadrosDaVelha=null,quadrosDaSombra=null}:{lado:Lateral;size:number;pose3D:PoseDaCapa3D;
  virar:Animated.AnimatedInterpolation<string>|string;artwork?:string|null;
  /**
   * A capa que sai na Ocultação (27/11), por cima da nova DENTRO desta camada,
   * com a opacidade nativa da velha da frente: apaga-se na totalidade. Numa cópia
   * da lateral por cima (a b7b8d32) nunca se via: o Core Animation ordena pela
   * profundidade as camadas irmãs com 3D, e duas no mesmo plano empatam -- ganhava
   * a de baixo, já com a capa nova (o vídeo do João, 27/11: as laterais trocavam
   * no primeiro fotograma do skip). Dentro de uma camada vale a ordem dos filhos.
   */
  velha?:string|null;opacidadeDaVelha?:Animated.AnimatedInterpolation<number>|null;
  /**
   * O escuro do disco nesta lateral (29/11, o eclipse sincronizado com as laterais):
   * nativo, da mesma fase do disco. Dentro da camada, como a velha: por cima da capa
   * na ordem dos filhos. A lateral rasteriza-se outra vez a cada fotograma só durante
   * a passagem (~0,8 s), e é uma tira fina.
   */
  sombra?:Animated.AnimatedAddition<number>|null;
  /** A velha e o escuro no Core Animation (A8): em vez das duas de cima. */
  quadrosDaVelha?:QuadrosDaCamada|null;quadrosDaSombra?:QuadrosDaCamada|null}){
  const t=pose3D.espessura;
  const g=geometriaDaLateral(lado,size,t);
  const meio=size/2-CAPA_FLUTUANTE.recuoDasLaterais;
  const colocar=lado==='esquerda'?[{translateX:-meio},{rotateY:'-90deg'}]
    :lado==='direita'?[{translateX:meio},{rotateY:'90deg'}]
    :lado==='cima'?[{translateY:-meio},{rotateX:'90deg'}]
    :[{translateY:meio},{rotateX:'-90deg'}];
  const veu:[string,string]=[`rgba(0,0,0,${g.veu.frente})`,`rgba(0,0,0,${g.veu.tras})`];
  const m=pose3D.montagem;
  // A esquerda encaixa com o 1.º bocado e a de baixo com o 2.º. A de cima e a da
  // direita FECHAM a caixa: sem a face, via-se o interior delas antes de a capa
  // encaixar (João, 29/9). Aparecem no contacto, já no sítio, e a face tapa-as.
  const fechaACaixa=lado==='direita'||lado==='cima';
  const grupo=lado==='esquerda'?0:1;
  // Guardado entre desenhos: a lateral redesenha-se a cada faixa (a capa muda),
  // e um nó animado novo era religar o grafo nativo no instante do skip (2/10).
  const estilo=useMemo(()=>{
    const base=!m?pose3D.pose:fechaACaixa?Animated.multiply(pose3D.pose,m.fecho):Animated.multiply(pose3D.pose,m.opacidades[grupo]);
    return {position:'absolute' as const,left:g.left,top:g.top,width:g.largura,height:g.altura,
    overflow:'hidden' as const,backfaceVisibility:'hidden' as const,
    opacity:base,
    transform:[...pose3D.postura,...depth(-t/2),{rotateY:virar},...colocar,...(fechaACaixa?[]:chegar(m,grupo,0.26*size))]};},
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lado,size,pose3D,virar,m,t]);
  const sitio={position:'absolute' as const,left:g.imagem.x,top:g.imagem.y,width:size,height:size};
  // Guardado entre desenhos, como o `estilo`: no skip a lateral redesenha-se (a
  // capa nova), e um estilo animado novo era ligar outro nó a meio da passagem.
  const estiloDaVelha=useMemo(()=>opacidadeDaVelha?[sitio,{opacity:opacidadeDaVelha}]:null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [g.imagem.x,g.imagem.y,size,opacidadeDaVelha]);
  // Guardado entre desenhos, como a velha.
  const estiloDaSombra=useMemo(()=>sombra?[StyleSheet.absoluteFill,{backgroundColor:'#000',opacity:sombra}]:null,[sombra]);
  // No Core Animation (A8): em repouso a opacidade 0 do estilo, e a passagem por cima.
  const velhaNativa=!!(QuadrosNativos&&quadrosDaVelha);
  const estiloDaVelhaNativa=useMemo(()=>[sitio,{opacity:0}],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [g.imagem.x,g.imagem.y,size]);
  return <Animated.View pointerEvents="none" shouldRasterizeIOS style={estilo}>
    <View style={{width:g.largura,height:g.altura,overflow:'hidden',transform:[g.espelho==='x'?{scaleX:-1}:{scaleY:-1}]}}>
      {artwork?<ImagemDaCapa source={{uri:artwork}} cachePolicy="memory-disk" contentFit="cover" style={sitio} />:null}
      {/* A opacidade só muda na totalidade (de 1 para 0): a lateral rasteriza-se
          outra vez uma vez por skip. Sem achatar: o motor nativo anima esta vista. */}
      {velha&&velhaNativa&&QuadrosNativos?<QuadrosNativos quadros={quadrosDaVelha} pointerEvents="none" style={estiloDaVelhaNativa}>
        <ImagemDaCapa source={{uri:velha}} cachePolicy="memory-disk" contentFit="cover" style={StyleSheet.absoluteFill} />
      </QuadrosNativos>
      :velha&&estiloDaVelha?<Animated.View collapsable={false} style={estiloDaVelha}>
        <ImagemDaCapa source={{uri:velha}} cachePolicy="memory-disk" contentFit="cover" style={StyleSheet.absoluteFill} />
      </Animated.View>:null}
      {QuadrosNativos&&quadrosDaSombra?<QuadrosNativos quadros={quadrosDaSombra} pointerEvents="none" style={SOMBRA_NATIVA} />
        :sombra&&estiloDaSombra?<Animated.View collapsable={false} pointerEvents="none" style={estiloDaSombra} />:null}
    </View>
    <LinearGradient colors={veu} start={g.degrade.start} end={g.degrade.end} style={StyleSheet.absoluteFill} />
  </Animated.View>;
});

/** Duas faces do mesmo cubo. O motor de áudio vive fora destas transformações. */
export function ArtworkLyricsCube({track,size,artwork,front,showLyrics,onChange,aoRodar,raio=20,pose3D,aVista=true,frenteTransparente=false,velhaDasLaterais=null,opacidadeDaVelha=null,sombrasDasLaterais=null,quadrosDasLaterais=null}:Props){
  const reduced=useReducedMotion();
  const progress=useRef(new Animated.Value(showLyrics?1:0)).current;
  // Já nasce na face pedida. Uma mola 0 -> 0 marcava o cubo como a rodar e
  // montava as letras no primeiro fotograma da abertura. Também evita repetir
  // a mola do gesto quando o onChange chega às props.
  const destinoDaVolta=useRef<number|null>(showLyrics?1:0);
  const [direction,setDirection]=useState(1);
  const [moving,setMoving]=useState(false);
  // O `moving` ja existia para calar as letras a meio da volta; agora tambem
  // sai para fora. Num efeito e nao nas chamadas ao `setMoving`, para o aviso
  // sair uma vez por MUDANCA e nao uma vez por chamada.
  const aoRodarRef=useRef(aoRodar);aoRodarRef.current=aoRodar;
  // As letras TROCAM de faixa um pouco depois da faixa (2/10): são dezenas de
  // linhas, cada uma medida, e desmontar as da anterior e montar as da nova no
  // instante do skip caía em cima da abertura do leitor e do recuo -- o "encrava
  // ao trocar de música". Até lá ficam as da anterior, no verso, que não se vê.
  // Quem as está a ver, ou começa a rodar a capa, tem as novas logo.
  const chaveDasLetras=`${track.source}:${track.sourceId}`;
  const [letrasGuardadas,setLetras]=useState<{chave:string;track:Track}|null>(showLyrics?{chave:chaveDasLetras,track}:null);
  const letras=showLyrics||moving?{chave:chaveDasLetras,track}:aVista?letrasGuardadas:null;
  const atrasadas=letrasGuardadas?.chave!==chaveDasLetras;
  // Fechado (25/10): largam-se as guardadas, e ao abrir voltam com o atraso.
  useEffect(()=>{if(!aVista&&!showLyrics)setLetras(null);},[aVista,showLyrics]);
  useEffect(()=>{
    if(!atrasadas||(!aVista&&!showLyrics&&!moving))return;
    if(showLyrics||moving){setLetras({chave:chaveDasLetras,track});return;}
    const t=setTimeout(()=>setLetras({chave:chaveDasLetras,track}),LETRAS_DEPOIS_MS);
    return()=>clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[chaveDasLetras,atrasadas,showLyrics,moving,aVista]);
  useEffect(()=>{aoRodarRef.current?.(moving);},[moving]);
  const cubeRef=useRef<any>(null);
  const latest=useRef({showLyrics,onChange,size,reduced});latest.current={showLyrics,onChange,size,reduced};
  const gesture=useRef({start:0,direction:1});
  const webGesture=useRef({pointer:-1,x:0,y:0,time:0,active:false,start:0,direction:1});
  const alive=useRef(true);
  // Ao sair, diz que ja nao esta a rodar. Sem isto, fechar o leitor a meio de
  // uma volta deixava o aviso presa em `true` -- e a sombra da capa nao voltava
  // a aparecer da proxima vez que se abrisse.
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;progress.stopAnimation();aoRodarRef.current?.(false);};},[progress]);
  const settle=useCallback((value:number)=>{
    if(destinoDaVolta.current===value&&!latest.current.reduced)return;
    destinoDaVolta.current=value;
    progress.stopAnimation();
    if(latest.current.reduced){progress.setValue(value);setMoving(false);return;}
    setMoving(true);
    Animated.spring(progress,{toValue:value,stiffness:230,damping:27,mass:1,useNativeDriver:true}).start(({finished})=>{if(finished&&alive.current)setMoving(false);});
  },[progress]);
  useEffect(()=>{settle(showLyrics?1:0);},[showLyrics,reduced,settle]);
  const querGesto=(_:unknown,g:{dx:number;dy:number})=>{
      if(!acceptsCubeSwipe(g.dx,g.dy))return false;
      // O PanResponder repõe dx a zero ANTES de chamar Grant.
      gesture.current={start:latest.current.showLyrics?1:0,direction:cubeDirection(latest.current.showLyrics,g.dx)};
      return true;
  };
  const responder=useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponderCapture:querGesto,
    // No browser, o ScrollView das letras pode responder antes da fase de
    // captura. A fase normal dá ao cubo a mesma decisão para arrastos laterais.
    onMoveShouldSetPanResponder:querGesto,
    onPanResponderGrant:()=>{
      destinoDaVolta.current=null;
      progress.stopAnimation();setDirection(gesture.current.direction);setMoving(true);
    },
    onPanResponderMove:(_,g)=>{
      const {start,direction:dir}=gesture.current;
      if(!latest.current.reduced)progress.setValue(cubeProgress(start,g.dx,latest.current.size,dir));
    },
    onPanResponderRelease:(_,g)=>{
      const {start,direction:dir}=gesture.current;
      const go=cubeDestination(start,g.dx,g.vx,latest.current.size,dir);
      latest.current.onChange(go);settle(go?1:0);
    },
    onPanResponderTerminationRequest:()=>false,
    onPanResponderTerminate:()=>settle(latest.current.showLyrics?1:0),
  }),[progress,settle]);
  // No Windows, um Pressable das letras pode tornar-se responder logo no
  // pointer-down. Um listener DOM em captura observa primeiro a direção:
  // vertical continua no ScrollView; horizontal passa para o cubo. O ref é
  // usado porque React Native Web não encaminha consistentemente as props
  // onPointer*Capture de View para o elemento DOM.
  useEffect(()=>{
    if(Platform.OS!=='web')return;
    const element=cubeRef.current as HTMLElement|null;
    if(!element?.addEventListener)return;
    const down=(event:PointerEvent)=>{
      if(event.button!==0)return;
      webGesture.current={pointer:event.pointerId,x:event.clientX,y:event.clientY,time:Date.now(),active:false,start:latest.current.showLyrics?1:0,direction:1};
    };
    const move=(event:PointerEvent)=>{
      const g=webGesture.current;if(g.pointer<0||g.pointer!==event.pointerId)return;
      const dx=event.clientX-g.x,dy=event.clientY-g.y;
      if(!g.active){
        if(!acceptsCubeSwipe(dx,dy))return;
        g.active=true;g.direction=cubeDirection(latest.current.showLyrics,dx);
        destinoDaVolta.current=null;
        progress.stopAnimation();setDirection(g.direction);setMoving(true);
        element.setPointerCapture?.(g.pointer);
      }
      event.preventDefault();event.stopPropagation();
      if(!latest.current.reduced)progress.setValue(cubeProgress(g.start,dx,latest.current.size,g.direction));
    };
    const finish=(event:PointerEvent)=>{
      const g=webGesture.current;if(g.pointer<0||g.pointer!==event.pointerId)return;
      const dx=event.clientX-g.x;webGesture.current.pointer=-1;
      if(!g.active)return;
      event.preventDefault();event.stopPropagation();
      const go=cubeDestination(g.start,dx,dx/Math.max(1,Date.now()-g.time),latest.current.size,g.direction);
      latest.current.onChange(go);settle(go?1:0);
    };
    const cancel=()=>{const active=webGesture.current.active;webGesture.current.pointer=-1;if(active)settle(latest.current.showLyrics?1:0);};
    element.addEventListener('pointerdown',down,true);element.addEventListener('pointermove',move,true);
    element.addEventListener('pointerup',finish,true);element.addEventListener('pointercancel',cancel,true);
    return()=>{element.removeEventListener('pointerdown',down,true);element.removeEventListener('pointermove',move,true);
      element.removeEventListener('pointerup',finish,true);element.removeEventListener('pointercancel',cancel,true);};
  },[progress,settle]);
  // As transformações e véus das faces, guardados entre desenhos (2/10). Eram
  // refeitos a cada desenho -- e o cubo redesenha-se a cada faixa nova --, e um
  // nó animado novo é religar o grafo do motor nativo das seis faces no
  // instante do skip, em cima do recuo.
  const m=pose3D?.montagem??null;
  const nos=useMemo(()=>{
    const radius=size/2;
    const rotation=progress.interpolate({inputRange:[0,1],outputRange:['0deg',`${-direction*90}deg`]});
    const base=[{perspective:size*3},...depth(-radius),{rotateY:rotation}];
    const frontStyle=reduced?{opacity:showLyrics?0:1}:{transform:[...base,...depth(radius)]};
    const lyricsStyle=reduced?{opacity:showLyrics?1:0}:{transform:[...base,{rotateY:`${direction*90}deg`},...depth(radius)]};
    // A caixa 3D VIRA inteira: 180° à volta do plano médio da espessura, com as
    // letras no verso, e pousa na mesma pose. O pivô é o meio da espessura --
    // senão a caixa avançava para quem vê a meio da volta.
    const espessura=pose3D?.espessura??0;
    const virar=progress.interpolate({inputRange:[0,1],outputRange:['0deg',`${-direction*180}deg`]});
    const pivo=pose3D?[...pose3D.postura,...depth(-espessura/2),{rotateY:virar}]:[];
    // A montagem com o download (useMontagemDaCapa): a face chega ao sítio ao longo
    // da normal e só pousa com a faixa pronta. O verso não se monta: quem está a
    // ler as letras não pode perdê-las a cada música.
    const transformDaFace=pose3D?(reduced?[...pose3D.postura]:[...pivo,...depth(espessura/2)]):[];
    const frontStyle3D=pose3D?(reduced?{opacity:showLyrics?0:(m?m.opacidades[2]:1),transform:[...pose3D.postura]}:{opacity:m?m.opacidades[2]:1,transform:[...transformDaFace,...chegar(m,2,0.5*size)]}):null;
    const lyricsStyle3D=pose3D?(reduced?{opacity:showLyrics?1:0,transform:[...pose3D.postura]}:{transform:[...pivo,...depth(-espessura/2),{rotateY:'180deg'}]}):null;
    return {
      frontStyle, lyricsStyle, virar, transformDaFace, frontStyle3D, lyricsStyle3D,
      veuDaFrente:progress.interpolate({inputRange:[0,1],outputRange:[0,0.35]}),
      veuDoVerso:progress.interpolate({inputRange:[0,1],outputRange:[0.4,0]}),
      luz:m?[
        {translateX:m.luz.fase.interpolate({inputRange:[0,0.25,0.5,0.75,1],outputRange:[0,size,size,0,0]})},
        {translateY:m.luz.fase.interpolate({inputRange:[0,0.25,0.5,0.75,1],outputRange:[0,0,size,size,0]})},
      ]:[],
    };
  },[progress,direction,size,reduced,showLyrics,pose3D,m]);
  const {frontStyle,lyricsStyle,virar,transformDaFace,frontStyle3D,lyricsStyle3D}=nos;
  // O verso desfoca a miniatura pequena, não a capa grande (ver desfoqueLeve).
  const verso=desfoqueLeve(artwork,28);
  return <View ref={cubeRef} {...(Platform.OS==='web'?{}:responder.panHandlers)} testID="artwork-lyrics-cube"
    accessible={!showLyrics} accessibilityLabel={showLyrics?'Lyrics':'Album artwork'}
    role={Platform.OS==='web'?'group':undefined} accessibilityRole={Platform.OS==='web'?undefined:'adjustable'}
    accessibilityValue={{text:showLyrics?'Lyrics':'Artwork'}}
    accessibilityActions={[{name:'activate',label:showLyrics?'Show artwork':'Show lyrics'},{name:'increment',label:'Turn artwork'},{name:'decrement',label:'Turn artwork'}]}
    onAccessibilityAction={()=>onChange(!showLyrics)} onAccessibilityEscape={()=>onChange(false)}
    {...(Platform.OS==='web'?{tabIndex:0,onKeyDown:(event:any)=>{
      if(event.target!==event.currentTarget)return;
      if(['ArrowLeft','ArrowRight','Enter',' '].includes(event.key)){event.preventDefault();onChange(!showLyrics);}
      else if(event.key==='Escape'&&showLyrics){event.preventDefault();onChange(false);}
    }}:{})} style={[{width:size,height:size},Platform.OS==='web'&&({touchAction:'pan-y',userSelect:'none'} as any)]}>
    {/* Cada lateral leva por cima a capa que sai (26/11, dentro dela a 27/11): fica
        no skip, como a da frente, e a Ocultação apaga-a na totalidade com a mesma
        opacidade nativa. Nada corre em JavaScript a meio da passagem. Em repouso é
        a mesma imagem da de baixo, apagada. */}
    {pose3D?LATERAIS.map((l)=><LateralDaCaixa key={l.lado} lado={l.lado} size={size} pose3D={pose3D} virar={reduced?'0deg':virar} artwork={artwork} velha={velhaDasLaterais??artwork} opacidadeDaVelha={opacidadeDaVelha} sombra={sombrasDasLaterais?.[l.lado]??null}
          quadrosDaVelha={quadrosDasLaterais?.velha??null} quadrosDaSombra={quadrosDasLaterais?.sombras[l.lado]??null} />):null}
    {/* O lugar da face antes de ela pousar, e a luz que lhe dá a volta enquanto
        ainda não há download. Ver lib/montagemDaCapa.ts. */}
    {m?<Animated.View pointerEvents="none" style={[styles.fantasma,{borderRadius:raio,opacity:m.contorno,transform:transformDaFace}]} />:null}
    {m?<Animated.View pointerEvents="none" style={[styles.espera,{transform:transformDaFace}]}>
      <Animated.View style={[styles.luz,{opacity:m.luz.opacidade,transform:nos.luz}]} />
    </Animated.View>:null}
    <Animated.View pointerEvents="none" aria-hidden={showLyrics} accessibilityElementsHidden={showLyrics} importantForAccessibility={showLyrics?'no-hide-descendants':'auto'} style={[styles.face,{borderRadius:raio},frenteTransparente&&styles.semFundo,frontStyle3D??frontStyle]}>
      {front}
      {frenteTransparente?null:<Animated.View style={[StyleSheet.absoluteFill,{backgroundColor:'#000',opacity:nos.veuDaFrente}]} />}
    </Animated.View>
    <Animated.View pointerEvents={showLyrics&&!moving?'auto':'none'} aria-hidden={!showLyrics} accessibilityElementsHidden={!showLyrics} importantForAccessibility={showLyrics?'auto':'no-hide-descendants'} style={[styles.face,{borderRadius:raio},lyricsStyle3D??lyricsStyle]}>
      {verso?<ImagemDaCapa source={{uri:verso.uri}} cachePolicy="memory-disk" contentFit="cover" blurRadius={verso.raio} style={[StyleSheet.absoluteFill,{opacity:0.6,transform:[{scale:1.12}]}]} />:null}
      <View style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(8,8,15,0.5)'}]} />
      {/* As letras recomeçam por faixa; o cubo à volta delas fica montado. */}
      {letras?<LyricsView key={letras.chave} track={letras.track} visible={aVista&&showLyrics&&!moving} />:null}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#000',opacity:nos.veuDoVerso}]} />
    </Animated.View>
  </View>;
}
const styles=StyleSheet.create({
  semFundo:{backgroundColor:'transparent'},
  face:{position:'absolute',top:0,bottom:0,left:0,right:0,backgroundColor:'#16161d',borderRadius:20,overflow:'hidden',backfaceVisibility:'hidden'},
  fantasma:{position:'absolute',top:0,bottom:0,left:0,right:0,borderWidth:1,borderColor:'rgba(255,255,255,0.9)',backgroundColor:'rgba(255,255,255,0.05)',backfaceVisibility:'hidden'},
  espera:{position:'absolute',top:0,bottom:0,left:0,right:0,backfaceVisibility:'hidden'},
  luz:{position:'absolute',left:-3.5,top:-3.5,width:7,height:7,borderRadius:3.5,backgroundColor:'#fff',shadowColor:'#fff',shadowOpacity:0.8,shadowRadius:6,shadowOffset:{width:0,height:0}},
});
