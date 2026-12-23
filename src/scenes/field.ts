import type Phaser from 'phaser';

// 320×132 전장. 각 단의 명암과 발판은 논리 픽셀에 맞춰 그린다.
export function drawField(g: Phaser.GameObjects.Graphics) {
  function rect(x: number, y: number, w: number, h: number, color: number) {
    g.fillStyle(color).fillRect(x, y, w, h);
  }
  const bands = [
    [0,0x585d86],[11,0x4f507b],[13,0x585d86],[17,0x51527d],[20,0x585d86],
    [22,0x50507b],[38,0x46476f],[41,0x50507b],[43,0x46476f],
    [49,0x394f33],[51,0x334830],[64,0x394f33],[66,0x334830],
    [69,0x394f33],[71,0x334830],[77,0x445b3c],[79,0x394f33],
    [88,0x445b3c],[90,0x394f33],[93,0x445b3c],[96,0x394f33],[98,0x445b3c],
    [106,0x394f33],[108,0x445b3c],[130,0x4a6340],
  ] as const;
  for (const [y,c] of bands) rect(0,y,320,132-y,c);
  function patch(cx: number, cy: number, scale: number) {
    function oval(dx:number, dy:number, rx:number, ry:number, color:number) {
      for (let row = -ry; row <= ry; row++) {
        const half = Math.round(rx * Math.sqrt(1 - (row / ry) ** 2));
        rect(cx + (dx-half)*scale, cy + (dy+row)*scale, (2*half+1)*scale, scale, color);
      }
    }
    oval(0,0,61,15,0x273228);
    oval(0,-3,58,14,0x394831);
    for (let i = 0; i < 36; i++) {
      const x = Math.round(60 * Math.cos(i * Math.PI / 18));
      const y = Math.round(13 * Math.sin(i * Math.PI / 18));
      const height = 4 + (i * 13 % 7);
      for (let j = 0; j < height; j++) {
        const dx = Math.sign(x) * Math.floor(j * .65);
        rect(cx + (x+dx)*scale,cy + (y-j)*scale,(2 + Math.floor((height-j)/2))*scale,scale,
          i < 18 ? 0x293626 : 0x32422b);
      }
    }
    oval(0,-4,55,11,0x46563a);
    oval(0,-1,27,5,0x263325);
    for (const [x,y,r] of [[-43,-4,8],[42,-7,6],[36,-3,3]] as const) {
      oval(x,y,r,Math.ceil(r*.56),0x342e32);
      oval(x,y-2,r-1,Math.ceil(r*.55),0x62565e);
      oval(x-1,y-3,r-2,Math.floor(r*.5),0x84747d);
      oval(x+1,y-5,2,1,0x9a888e);
    }
  }
  patch(236,74,1);
  patch(91,148,2);
}
