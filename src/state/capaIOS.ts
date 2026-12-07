import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { hapticSelection } from '../lib/haptics';
import { interpretarEstiloDaCapa, type EstiloDaCapaIOS } from '../lib/capaFlutuante3D';

const KEY = 'pref:artworkStyleIOS';
const LEGACY_KEY = 'pref:glitchModeIOS';
let loading: Promise<void> | null = null;
let revision = 0;
let writing = Promise.resolve();
export const useCapaIOS = create<{
  style: EstiloDaCapaIOS;
  loaded: boolean;
  setStyle: (style: EstiloDaCapaIOS) => void;
}>((set, get) => ({
  style: 'simple',
  loaded: false,
  setStyle: style => {
    if (get().style === style && get().loaded) return;
    revision++;
    hapticSelection();
    set({ style, loaded: true });
    writing = writing.then(() => AsyncStorage.setItem(KEY, style)).catch(() => {});
  },
}));
export function loadCapaIOS(): Promise<void> {
  if (!loading) {
    const started = revision;
    loading = Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(LEGACY_KEY), AsyncStorage.getItem('pref:studio-v18:art')]).then(async ([value, legacy, studio]) => {
      if (started !== revision) return;
      const style = studio && value ? interpretarEstiloDaCapa(value, legacy) : 'simple';
      if (!studio) {
        if (value) await AsyncStorage.setItem('pref:studio-v18:previous-art', value);
        if (started !== revision) return;
        await AsyncStorage.setItem(KEY, style);
        await AsyncStorage.setItem('pref:studio-v18:art', '1');
      }
      if (started !== revision) return;
      useCapaIOS.setState({ style, loaded: true });
      // Grava já a migração para não depender para sempre da chave do glitch.
      if (value !== style) writing = writing.then(() => AsyncStorage.setItem(KEY, style)).catch(() => {});
    }).catch(() => {
      if (started === revision) useCapaIOS.setState({ loaded: true });
    });
  }
  return loading;
}
