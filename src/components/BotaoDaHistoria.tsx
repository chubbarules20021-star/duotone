import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { abrirHistoriaDoAno } from './HistoriaDoAno';

/**
 * "Watch your 2026": a entrada da story do ano no Year in review (iPhone e PC).
 * Uma placa de metal escovado, a mesma das respostas e do "Share" da story, e
 * não uma pílula.
 */
export function BotaoDaHistoria({ ano, style }: { ano: number; style?: object }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Watch your ${ano}`} onPress={() => abrirHistoriaDoAno(ano)}
      style={({ pressed, hovered }: any) => [estilos.placa, style, pressed && { transform: [{ scale: 0.98 }] }, hovered && { opacity: 0.94 }]}>
      <LinearGradient colors={['#dfe1e6', '#b3b6be', '#8f929b', '#c8cad1']} locations={[0, 0.46, 0.54, 1]} style={StyleSheet.absoluteFill} />
      <View style={estilos.aresta} pointerEvents="none" />
      <Ionicons name="play" size={15} color="#121318" />
      <Text style={estilos.texto}>Watch your {ano}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  placa: {
    height: 50, borderRadius: 14, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 6 },
  },
  aresta: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.7)', borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.3)' },
  texto: { color: '#121318', fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
});
