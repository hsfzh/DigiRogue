import { tiers } from '../battle/eggs';
import '../styles/eggDraw.css';

const colors=['#78e6c1','#67bbff','#df97ff','#ffcd51'];
const patterns=[
  'M3 7h2v2H3zM8 5h2v2H8zM7 10h2v2H7z',
  'M1 7h2v1h2v1h2V8h2V7h2v2H9v1H7v1H5v-1H3V9H1z',
  'M6 4l4 4-4 4-4-4zM6 6L4 8l2 2 2-2z',
  'M5 4h2v2h3v2H8v3L6 9l-2 2V8H2V6h3z',
];
export function eggArt(tier:number){
  return `<svg class="shell" viewBox="0 0 12 14" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#071329" d="M4 0h4v1h1v1h1v2h1v2h1v5h-1v1h-1v1H8v1H4v-1H2v-1H1v-1H0V6h1V4h1V2h1V1h1z"/>
    <path fill="${colors[tier]}" d="M4 1h4v1h1v2h1v2h1v5h-1v1H8v1H4v-1H2v-1H1V6h1V4h1V2h1z"/>
    <path fill="#eefaff" d="M4 1h4v1h1v2h1v5H9v2H7v1H4v-1H2V6h1V4h1z"/>
    <path fill="${colors[tier]}" stroke="#19395b" stroke-width=".45" fill-rule="evenodd" d="${patterns[tier]}"/>
    <path fill="white" d="M4 2h2v1H5v2H3V4h1z"/></svg>`;
}

export function dispenser(draw?:number){
  const capsules=[0,1,2,0,3,1,0,1,2];
  return `<div class="dispenser" aria-hidden="true">
    <div class="dome">${capsules.map((tier,i)=>`<i style="--i:${i}">${eggArt(tier)}</i>`).join('')}</div>
    <div class="console"><b>◆ ◆ ◆</b><i></i></div><div class="outlet">${draw===undefined?'':eggArt(draw)}</div>
  </div>`;
}

export function reveal(stages:number[]){
  return `<div class="drawing">
    ${dispenser(stages[0])}
    <div class="egg-results ${stages.length===1?'single':''}">
    ${stages.map((tier,i)=>`<div class="egg-prize" style="--tone:${colors[tier]};--wait:${750+180*i}ms">
      ${eggArt(tier)}<b>${tiers[tier]}</b></div>`).join('')}
    </div>
  </div>`;
}
