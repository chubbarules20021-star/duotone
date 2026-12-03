import React, {useEffect,useRef} from 'react';
import {Share} from 'react-native';
import {displayArtist,tituloDaFaixa} from '../lib/artistName';
type Props={visible:boolean;itemType:'playlist'|'track'|'album'|'preset';item:any;onClose:()=>void};
export function ShareFriendSheet({visible,itemType,item,onClose}:Props){
  const opened=useRef(false);
  const close=useRef(onClose);close.current=onClose;
  useEffect(()=>{
    if(!visible){opened.current=false;return;}
    if(opened.current||!item)return;
    opened.current=true;
    const title=itemType==='track'?tituloDaFaixa(item):String(item.name??item.nome??item.title??item.titulo??(itemType==='album'?'Album':itemType==='preset'?'Preset':'Playlist'));
    const artist=itemType==='track'?displayArtist(item):itemType==='album'?String(item.artista??item.artist??''):'';
    const url=itemType==='track'&&item.source==='youtube'&&/^[\w-]{11}$/.test(item.sourceId)?'https://www.youtube.com/watch?v='+item.sourceId:'';
    void Share.share({message:[title,artist,url].filter(Boolean).join('\n')}).catch(()=>{}).finally(()=>close.current());
  },[visible,itemType,item]);
  return null;
}
