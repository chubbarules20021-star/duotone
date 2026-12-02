import {supabase} from '../lib/supabase';
import {normalizar,type AjusteDaFaixa,type MemoriaDeAjustes} from '../lib/equalizer';
import {idDaPlataforma,idNoServidor} from '../lib/eqDaPlataforma';

/**
 * A linha do padrão (`padrao:global`, só a velocidade padrão) é uma para as
 * duas plataformas; as das faixas são de cada uma (15/11, lib/eqDaPlataforma.ts).
 */
const eDoPadrao=(source:unknown)=>source==='padrao';
/**
 * A linha do corte (1/12, o início e o fim de uma música, lib/corteDaFaixa.ts)
 * também é das duas: a intro de uma música é a mesma no iPhone e no PC. O
 * `source_id` diz de que faixa é (`youtube:<id>`), sem o `pc~`.
 */
const eDoCorte=(source:unknown)=>source==='corte';

/** A linha é da outra plataforma: o aviso do Realtime não relê nada por ela. */
export function eDaOutraPlataforma(row:{source?:unknown;source_id?:unknown}|null|undefined):boolean{
  return !!row&&typeof row.source_id==='string'&&!eDoPadrao(row.source)&&!eDoCorte(row.source)&&idDaPlataforma(row.source_id)===null;
}

const msOuNull=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?Math.round(v):null;

/** Uma linha do `user_track_adjustments` (lida, ou trazida por um aviso do Realtime). */
export function linhaDoAjuste(row:{source?:unknown;source_id?:unknown;rate?:unknown;gains?:unknown;start_ms?:unknown;end_ms?:unknown;seen_at?:unknown}|null|undefined):[string,AjusteDaFaixa]|null{
  if(!row||typeof row.source!=='string'||typeof row.source_id!=='string'||!row.source||!row.source_id)return null;
  const id=eDoPadrao(row.source)||eDoCorte(row.source)?row.source_id:idDaPlataforma(row.source_id);
  if(!id)return null; // da outra plataforma
  const visto=Date.parse(String(row.seen_at??''));if(!Number.isFinite(visto))return null;
  if(eDoCorte(row.source)){
    const inicioMs=msOuNull(row.start_ms),fimMs=msOuNull(row.end_ms);
    if(inicioMs===null&&fimMs===null)return null;
    return [`${row.source}:${id}`,{rate:null,ganhos:null,inicioMs,fimMs,visto}];
  }
  return [`${row.source}:${id}`,{rate:typeof row.rate==='number'?row.rate:null,ganhos:row.gains?normalizar(row.gains as any):null,visto}];
}

/**
 * A base de dados já tem as colunas do corte (`supabase/inicio-e-fim.sql`)?
 * `undefined` até se saber. Sem elas a leitura volta às colunas de sempre e os
 * cortes ficam só neste aparelho: o EQ e a velocidade não podem parar por isso.
 */
let colunasDoCorte:boolean|undefined;
const COLUNAS='source,source_id,rate,gains,seen_at';
const colunaEmFalta=(e:{code?:string})=>e.code==='42703';

/**
 * Leitura paginada e limitada à conta cuja sincronização está em curso.
 *
 * Com `desde` (ms), só as linhas editadas a partir daí (11/11, egress): o
 * `seen_at` é a hora da edição. Era a tabela inteira a cada edição -- duas
 * vezes -- e a cada regresso à app: 47 leituras numa hora, numa só conta.
 *
 * As colunas do corte (1/12) pedem-se enquanto a base as tiver; um 42703 (a
 * migração por correr) relê sem elas e não volta a pedi-las nesta sessão.
 */
export async function lerAjustesRemotos(userId:string,desde:number|null=null):Promise<MemoriaDeAjustes> {
  const result:MemoriaDeAjustes={};
  for(let offset=0;;offset+=1000){
    const pedir=(colunas:string)=>{
      let pedido=supabase.from('user_track_adjustments').select(colunas).eq('user_id',userId);
      if(desde!==null)pedido=pedido.gte('seen_at',new Date(desde).toISOString());
      return pedido.order('source').order('source_id').range(offset,offset+999);
    };
    let {data,error}=await pedir(colunasDoCorte===false?COLUNAS:`${COLUNAS},start_ms,end_ms`);
    if(error&&colunasDoCorte!==false&&colunaEmFalta(error)){
      colunasDoCorte=false;
      ({data,error}=await pedir(COLUNAS));
    }else if(!error&&colunasDoCorte===undefined)colunasDoCorte=true;
    if(error)throw error;
    for(const row of (data??[]) as any[]){
      const linha=linhaDoAjuste(row);if(linha)result[linha[0]]=linha[1];
    }
    if(!data||data.length<1000)break;
  }
  return result;
}

/** `undefined` até se saber; `false` se a base de dados não tem a função. */
let funcaoDoAjuste:boolean|undefined;
/** A função com o início e o fim (`inicio-e-fim.sql`): `false` se ainda não correu. */
let funcaoDoCorte:boolean|undefined;
const funcaoEmFalta=(e:{code?:string})=>e.code==='PGRST202'||e.code==='42883';

/** Inserir sem substituir; atualizar só se a edição for mais recente.
 * Dois pedidos fora de ordem nunca fazem regressar um preset antigo.
 * Repor 1×/Flat é uma escolha explícita: conservar a data impede que um
 * aparelho offline ressuscite a configuração anterior depois de um DELETE.
 */
export async function guardarAjusteRemoto(userId:string,chave:string,ajuste:AjusteDaFaixa):Promise<void> {
  const at=chave.indexOf(':');if(at<1||at===chave.length-1)throw Error('Invalid track');
  const source=chave.slice(0,at),id=chave.slice(at+1);
  // O corte (1/12) vai sempre pela função de sete argumentos. Sem a migração
  // fica só neste aparelho, em silêncio: atirar aqui prendia na fila, atrás
  // dele, as edições de EQ que viessem depois.
  if(eDoCorte(source)){
    if(funcaoDoCorte===false||colunasDoCorte===false)return;
    const {error}=await supabase.rpc('guardar_ajuste_da_faixa',{p_source:source,p_source_id:id,
      p_rate:null,p_gains:null,p_seen_at:new Date(ajuste.visto).toISOString(),
      p_start_ms:msOuNull(ajuste.inicioMs),p_end_ms:msOuNull(ajuste.fimMs)});
    if(!error){funcaoDoCorte=true;return;}
    if(funcaoEmFalta(error)){funcaoDoCorte=false;return;}
    throw error;
  }
  const value={user_id:userId,source,source_id:eDoPadrao(source)?id:idNoServidor(id),
    rate:ajuste.rate,gains:ajuste.ganhos,seen_at:new Date(ajuste.visto).toISOString()};
  // Um só comando, com a mesma regra (supabase/escritas-atomicas.sql). A
  // função escreve pela sessão (auth.uid()), e quem chama passa sempre o
  // utilizador da sessão. Sem a migração, os dois pedidos de sempre.
  if(funcaoDoAjuste!==false){
    const {error}=await supabase.rpc('guardar_ajuste_da_faixa',{p_source:value.source,p_source_id:value.source_id,
      p_rate:value.rate,p_gains:value.gains,p_seen_at:value.seen_at});
    if(!error){funcaoDoAjuste=true;return;}
    if(!funcaoEmFalta(error))throw error;
    funcaoDoAjuste=false;
  }
  const inserted=await supabase.from('user_track_adjustments').upsert(value,{onConflict:'user_id,source,source_id',ignoreDuplicates:true});
  if(inserted.error)throw inserted.error;
  const updated=await supabase.from('user_track_adjustments').update(value)
    .eq('user_id',userId).eq('source',value.source).eq('source_id',value.source_id).lt('seen_at',value.seen_at);
  if(updated.error)throw updated.error;
}
