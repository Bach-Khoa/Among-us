import { useId } from 'react';

export type Mood = 'chao' | 'ngai' | 'vui' | 'anui' | 'canh' | 'ngu';

/** Linh vật Búp, vẽ lại đúng như bản demo. */
function draw(st: Mood, k: string, cup: boolean) {
    const ink='#22352A',fur='#A6DC9C',fur2='#5FA867',belly='#EEF9E4',ear='#7CC48E',str='#5FA867';
  let eyes='',mouth=`<path d="M54 77q3 3.5 6 0q3 3.5 6 0" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`,blush=.55,extra='',paw='',brow='';
  const dot=(x:number,y:number,r=4.6)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${ink}"/><circle cx="${x+1.6}" cy="${y-1.7}" r="${r*.35}" fill="#fff"/>`;
  const arcU=(x:number,y:number)=>`<path d="M${x-5.5} ${y+1.5}q5.5-7 11 0" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  const arcD=(x:number,y:number)=>`<path d="M${x-5.5} ${y-1}q5.5 5 11 0" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  const raised=`<g transform="rotate(-35 102 56)"><path d="M102 40c9 6 9 18 0 24c-9-6-9-18 0-24z" fill="${fur}" stroke="${fur2}" stroke-width="2"/><path d="M102 44v17" stroke="${fur2}" stroke-width="1.5" stroke-linecap="round"/></g>`;
  if(st==='chao'){eyes=dot(46,66)+dot(74,66);paw=raised;mouth=`<path d="M54 76q3 3.5 6 0q3 3.5 6 0" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M56 80q4 5 8 0z" fill="#E86B5E"/>`}
  if(st==='vui'){eyes=arcU(46,66)+arcU(74,66);mouth=`<path d="M52 75q8 10 16 0z" fill="#E86B5E" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>`;blush=.75;extra=`<path d="M18 40l3-6M14 50l-6-1M102 30l2-6M108 40l6-2" stroke="#7CC48E" stroke-width="2.6" stroke-linecap="round"/>`}
  if(st==='ngai'){eyes=dot(43,68,4)+dot(71,68,4);mouth=`<path d="M55 79q2.5-2 5 0t5 0" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>`;blush=1;extra=`<path d="M33 73l4-3M37 75l4-3M79 73l4-3M83 75l4-3" stroke="#D9594C" stroke-width="1.6" stroke-linecap="round"/><path d="M92 36q3 5 0 8q-3-3 0-8z" fill="#9FD3F0"/>`}
  if(st==='anui'){eyes=arcD(46,65)+arcD(74,65);brow=`<path d="M40 56l9-2M80 56l-9-2" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`;extra=`<path d="M60 104s-11-6.5-11-14a6 6 0 0 1 11-3.4A6 6 0 0 1 71 90c0 7.5-11 14-11 14z" fill="#FF8F75" stroke="#E0624D" stroke-width="2"/>`}
  if(st==='canh'){eyes=dot(46,66,6)+dot(74,66,6);brow=`<path d="M38 55l11 3M82 55l-11 3" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;mouth=`<ellipse cx="60" cy="79" rx="3.5" ry="4" fill="${ink}"/>`;blush=.25;extra=`<g transform="translate(84 76)"><path d="M14 0l13 5v9c0 8-6 13-13 15C7 27 1 22 1 14V5z" fill="#1D6B87" stroke="#fff" stroke-width="2"/><path d="M14 8v8M14 20h.01" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>`}
  if(st==='ngu'){eyes=`<path d="M40 67q6 4 12 0M68 67q6 4 12 0" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;mouth=`<ellipse cx="60" cy="78" rx="2.5" ry="2" fill="${ink}"/>`;extra=`<text x="88" y="38" font-family="Be Vietnam Pro,sans-serif" font-weight="800" font-size="15" fill="#5FA867">z</text><text x="98" y="26" font-family="Be Vietnam Pro,sans-serif" font-weight="800" font-size="11" fill="#5FA867">z</text>`}
  const tea=cup?`<g transform="translate(78 70)"><path d="M2 8h22l-3 26H5z" fill="#F3E2CC" stroke="#8A5A3C" stroke-width="2" stroke-linejoin="round"/><path d="M3 18h20" stroke="#C79A73" stroke-width="5"/><circle cx="9" cy="29" r="2" fill="#3A2630"/><circle cx="15" cy="30" r="2" fill="#3A2630"/><circle cx="12" cy="26" r="2" fill="#3A2630"/><path d="M0 8h26" stroke="#8A5A3C" stroke-width="3" stroke-linecap="round"/><path d="M16 8l4-10" stroke="#FF8F75" stroke-width="3" stroke-linecap="round"/></g>`:'';
  return `  <defs><radialGradient id="${k}" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#D4F2C6"/><stop offset="1" stop-color="${fur}"/></radialGradient></defs>
  <ellipse cx="60" cy="112" rx="34" ry="5" fill="rgba(20,50,30,.14)"/>
  <path d="M60 22q-3-10 4-16" fill="none" stroke="#6B8F4E" stroke-width="4" stroke-linecap="round"/>
  <path d="M64 8c10-6 22-2 26 6c-10 5-21 3-26-6z" fill="${ear}" stroke="${fur2}" stroke-width="2" stroke-linejoin="round"/><path d="M66 9q10 1 20 5" fill="none" stroke="${fur2}" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M60 20C88 30 106 56 103 82C100 102 82 110 60 110C38 110 20 102 17 82C14 56 32 30 60 20Z" fill="url(#${k})" stroke="${fur2}" stroke-width="2.5" stroke-linejoin="round"/>
  <ellipse cx="60" cy="90" rx="24" ry="15" fill="${belly}"/>
  <path d="M60 26v20M60 34l-8-6M60 34l8-6M60 42l-10-6M60 42l10-6" fill="none" stroke="${str}" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>
  <ellipse cx="36" cy="77" rx="7" ry="4.5" fill="#F49C8F" opacity="${blush}"/><ellipse cx="84" cy="77" rx="7" ry="4.5" fill="#F49C8F" opacity="${blush}"/>
  ${brow}${eyes}${mouth}
  <ellipse cx="46" cy="106" rx="9" ry="6" fill="${fur}" stroke="${fur2}" stroke-width="2"/><ellipse cx="74" cy="106" rx="9" ry="6" fill="${fur}" stroke="${fur2}" stroke-width="2"/>
  ${paw}${extra}${tea}`;
}

export function Bup({ mood = 'chao', size = 120, cup = false }: { mood?: Mood; size?: number; cup?: boolean }) {
  const id = 'bup' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" dangerouslySetInnerHTML={{ __html: draw(mood, id, cup) }} />;
}
