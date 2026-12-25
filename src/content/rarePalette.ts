import colors from './rareColors.json';

// 첫 색은 무채색 부위, 나머지는 원본 색상각(도)과 대체할 중간색이다.
const palettes:Record<string,string[]>=colors;
export function applyPalette(rgba:Uint8ClampedArray,id:string){
  const row=palettes[id];
  if(!row)return;
  const [metal,...tones]=row.map(entry=>{
    const [angle,hex]=entry.split(':');
    return {angle:Number(angle),rgb:parseInt(hex??entry,16)};
  });
  const cache=new Map<number,number>();
  for(let i=0;i<rgba.length;i+=4){
    const r=rgba[i]!,g=rgba[i+1]!,b=rgba[i+2]!;
    const hi=Math.max(r,g,b),lo=Math.min(r,g,b),delta=hi-lo;
    if(!rgba[i+3]||hi<=24||lo>=248)continue;
    const key=r<<16|g<<8|b;
    let result=cache.get(key);
    if(result===undefined){
      // 워그레이몬은 노란 갑옷만 재배색하고 금속과 피부는 원본을 유지한다.
      if(id==='wargreymon'&&delta<=16)continue;
      let tone=metal!;
      if(delta>16){
        const hue=(360+60*(hi===r?(g-b)/delta:hi===g?2+(b-r)/delta:4+(r-g)/delta))%360;
        if(id==='wargreymon'&&(hue<42||hue>66))continue;
        let nearest=Infinity;
        for(const candidate of tones){
          const distance=Math.abs((candidate.angle-hue+540)%360-180);
          if(distance<nearest){tone=candidate;nearest=distance;}
        }
      }
      // 원본 명도에 따라 검정 → 지정색 → 흰색을 보간한다.
      const middle=r+g+b-hi-lo;
      // 채도가 높은 노랑과 주황도 서로 다른 음영으로 남긴다.
      const light=(hi+lo)/510+(middle-(hi+lo)/2)/1000;
      const channel=(shift:number)=>{
        const mid=(tone.rgb>>shift)&255;
        return Math.round(light<.5?mid*2*light:255-(255-mid)*2*(1-light));
      };
      result=channel(16)<<16|channel(8)<<8|channel(0);
      cache.set(key,result);
    }
    rgba[i]=result>>16;
    rgba[i+1]=(result>>8)&255;
    rgba[i+2]=result&255;
  }
}

export function rareFrame(source:HTMLImageElement|HTMLCanvasElement,id:string){
  const canvas=document.createElement('canvas');
  canvas.width=source instanceof HTMLImageElement?source.naturalWidth:source.width;
  canvas.height=source instanceof HTMLImageElement?source.naturalHeight:source.height;
  const ctx=canvas.getContext('2d')!;
  ctx.drawImage(source,0,0);
  const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
  applyPalette(frame.data,id);
  ctx.putImageData(frame,0,0);
  return canvas;
}
