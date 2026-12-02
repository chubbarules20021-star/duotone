import React,{memo,useEffect,useRef} from 'react';
import {Animated,Pressable,StyleSheet} from 'react-native';
import type {Track} from '../types';

/**
 * Uma linha da letra sincronizada, no iPhone (o verso da capa, 🔒): a ativa
 * acende e as outras ficam a 40 %, como sempre. Os tons e a risca do refrão são
 * só do PC, no par `LinhaDaLetra.web.tsx`.
 */
export type EstadoDaLinha='passada'|'ativa'|'seguinte'|'futura';
export type PropsDaLinha={
  visible:boolean;text:string;timeMs:number;
  index:number;estado:EstadoDaLinha;
  /** A linha onde o refrão começa (a risca do PC). */
  refrao:boolean;
  onPress:(timeMs:number)=>void;onLayout:(index:number,y:number)=>void;reduced:boolean;
  tamanho:{fontSize:number;lineHeight:number};
};

export const LinhaDaLetra=memo(function LinhaDaLetra({text,timeMs,index,estado,onPress,onLayout,reduced,visible,tamanho}:PropsDaLinha){
  const active=estado==='ativa';
  const targetOpacity=active?1:estado==='seguinte'?0.68:estado==='passada'?0.32:0.45;
  const opacity=useRef(new Animated.Value(targetOpacity)).current;
  useEffect(()=>{const animation=Animated.timing(opacity,{toValue:targetOpacity,duration:reduced?0:300,useNativeDriver:true});animation.start();return()=>animation.stop();},[targetOpacity,reduced]);
  return <Pressable disabled={!visible} onLayout={e=>onLayout(index,e.nativeEvent.layout.y)} accessibilityRole="button" accessibilityLabel={text?`Play from: ${text}`:'Instrumental break'} accessibilityState={{selected:active}} onPress={()=>onPress(timeMs)} style={styles.line}>
    <Animated.Text style={[styles.words,tamanho,{opacity},active&&{textShadowColor:'rgba(255,255,255,0.24)',textShadowRadius:10,textShadowOffset:{width:0,height:0}}]}>{text||'♪'}</Animated.Text>
  </Pressable>;
});

/** No iPhone não há risca do refrão na letra: nunca nenhuma linha. */
export function useLinhaDoRefrao(_track:Track,_tempos:readonly number[]):number{return -1;}

const styles=StyleSheet.create({
  line:{paddingVertical:12},words:{color:'#fff',fontSize:23,lineHeight:31,fontWeight:'700'},
});
