import type {Stats} from '../content/catalog';
import {axes,labels} from '../battle/individual';

export const ivChart=(stats:Stats)=>radar(stats,'개체값',31,'#70f8ae','#a2ffd1');
// 종마다 같은 축을 사용해야 형태와 크기를 비교할 수 있다.
export const baseChart=(stats:Stats)=>radar(stats,'종족값',180,'#5abaff','#a7dfff');

function radar(stats:Stats,title:string,max:number,fill:string,stroke:string){
  const point=(i:number,r:number)=>{
    const angle=Math.PI*i/3;
    return [165+r*Math.sin(angle),131-r*Math.cos(angle)].map(n=>Number(n.toFixed(2)));
  };
  const ring=(r:number)=>axes.map((_,i)=>point(i,r).join(',')).join(' ');
  const label=axes.map(k=>labels[k]+' '+stats[k]).join(', ');
  return `<svg class="iv-chart" viewBox="0 0 330 265" role="img" aria-label="${title} ${label}">
    <polygon points="${ring(82)}" fill="#142841" stroke="#a9c8e5" stroke-width="3"/>
    ${[.25,.5,.75].map(x=>`<polygon points="${ring(82*x)}" fill="none" stroke="#395573"/>`).join('')}
    ${axes.map((_,i)=>`<polyline points="165,131 ${point(i,82)}" stroke="#6d8ca6"/>`).join('')}
    <polygon points="${axes.map((k,i)=>point(i,82*stats[k]/max)).join(' ')}" fill="${fill}" fill-opacity=".55" stroke="${stroke}" stroke-width="2"/>
    ${axes.map((k,i)=>{
      const [x,y]=point(i,82*stats[k]/max);
      const [tx,ty]=point(i,i%3===0?108:137);
      return `<circle cx="${x}" cy="${y}" r="3" fill="${stroke}"/>
      <text x="${tx}" y="${ty!-3}" text-anchor="middle" fill="white" font-size="14">${labels[k]}
        <tspan x="${tx}" dy="19" fill="${stats[k]===max?'#ffdb78':stroke}" font-size="17">${stats[k]}</tspan>
      </text>`;
    }).join('')}</svg>`;
}
