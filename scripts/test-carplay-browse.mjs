import assert from 'node:assert/strict';
import {carPlayPage,browseArtwork} from '../src/lib/carPlayBrowse.ts';
for (const limit of [2,3,5,12,100]) {
  let offset=0, covered=[], iterations=0;
  do {
    const p=carPlayPage(257,limit,offset);
    assert.ok(p.end>p.start);
    assert.ok(p.end-p.start+Number(p.previous!==null)+Number(p.next!==null)<=limit);
    for(let i=p.start;i<p.end;i++) covered.push(i);
    if(p.next===null) break;
    offset=p.next;
    assert.ok(++iterations<300);
  } while(true);
  assert.deepEqual(covered,Array.from({length:257},(_,i)=>i));
}
assert.deepEqual(carPlayPage(0,12),{start:0,end:0,previous:null,next:null});
assert.equal(carPlayPage(10,1).next,null);
const primary='https://lh3.googleusercontent.com/a=w1200-h1200';
const fallback='https://i.ytimg.com/vi/abc/mqdefault.jpg';
assert.deepEqual(browseArtwork(primary,[primary,'https://i.ytimg.com/vi/abc/maxresdefault.jpg','https://i.ytimg.com/vi/abc/hq720.jpg',fallback]),['https://lh3.googleusercontent.com/a=w480-h480','https://i.ytimg.com/vi/abc/maxresdefault.jpg',fallback]);
assert.deepEqual(browseArtwork(null,['http://insecure.example/a']),[]);
console.log('CarPlay pagination and artwork checks passed');
