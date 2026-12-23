import type {Stats} from '../content/catalog';
import {axes,labels} from '../battle/individual';

export function ivChart(iv:Stats){
  const point=(i:number,r:number)=>{
    const angle=Math.PI*i/3;
    return [165+r*Math.sin(angle),131-r*Math.cos(angle)].map(n=>Number(n.toFixed(2)));
  };
  const ring=(r:number)=>axes.map((_,i)=>point(i,r).join(',')).join(' ');
  const label=axes.map(k=>labels[k]+' '+iv[k]).join(', ');
  return `<svg class="iv-chart" viewBox="0 0 330 265" role="img" aria-label="${label}">
    <polygon points="${ring(82)}" fill="#142841" stroke="#a9c8e5" stroke-width="3"/>
    ${[.25,.5,.75].map(x=>`<polygon points="${ring(82*x)}" fill="none" stroke="#395573"/>`).join('')}
    ${axes.map((_,i)=>`<polyline points="165,131 ${point(i,82)}" stroke="#6d8ca6"/>`).join('')}
    <polygon points="${axes.map((k,i)=>point(i,82*iv[k]/31)).join(' ')}" fill="#70f8ae" fill-opacity=".55" stroke="#a2ffd1" stroke-width="2"/>
    ${axes.map((k,i)=>{
      const [x,y]=point(i,82*iv[k]/31);
      const [tx,ty]=point(i,i%3===0?108:137);
      return `<circle cx="${x}" cy="${y}" r="3" fill="#c7ffe4"/>
      <text x="${tx}" y="${ty!-3}" text-anchor="middle" fill="white" font-size="14">${labels[k]}
        <tspan x="${tx}" dy="19" fill="${iv[k]===31?'#ffdb78':'#95ffcf'}" font-size="17">${iv[k]}</tspan>
      </text>`;
    }).join('')}</svg>`;
}
