// 외곽선의 검정과 거의 검은 픽셀, 완전 투명 픽셀은 원본을 보존한다.
export function invertPalette(rgba:Uint8ClampedArray){
  for(let i=0;i<rgba.length;i+=4){
    const r=rgba[i]!,g=rgba[i+1]!,b=rgba[i+2]!;
    if(!rgba[i+3]||Math.max(r,g,b)<=24)continue;
    rgba[i]=255-r;
    rgba[i+1]=255-g;
    rgba[i+2]=255-b;
  }
}

export function rareFrame(source:HTMLImageElement|HTMLCanvasElement){
  const canvas=document.createElement('canvas');
  canvas.width=source instanceof HTMLImageElement?source.naturalWidth:source.width;
  canvas.height=source instanceof HTMLImageElement?source.naturalHeight:source.height;
  const ctx=canvas.getContext('2d')!;
  ctx.drawImage(source,0,0);
  const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
  invertPalette(frame.data);
  ctx.putImageData(frame,0,0);
  return canvas;
}
