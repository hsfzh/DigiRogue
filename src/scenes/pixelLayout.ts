// 배경 좌표는 320×132를 유지하고, 캐릭터는 실제 화면 픽셀 단위로 배치한다.
export function pixelLayout(width: number, height: number, player: boolean) {
  const xScale = width / 320;
  const yScale = height / 132;
  return {
    x: Math.round((player ? 100 : 236) * xScale),
    y: Math.round((player ? 137 : 75) * yScale),
    scale: Math.max(1, Math.round(Math.min(xScale, yScale) * (player ? 1.86 : 1.42))),
  };
}
