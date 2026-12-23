import vaccine from '../../assets/icons/vaccine.svg';
import data from '../../assets/icons/data.svg';
import virus from '../../assets/icons/virus.svg';

const attributes: Record<string, [string, string]> = {
  백신: ['#3984ac', vaccine],
  데이터: ['#348668', data],
  바이러스: ['#b34d66', virus],
};
// 12×12 픽셀 문양. HUD의 두 칸은 종 속성과 기술 타입을 구분한다.
const icons: Record<string, [string, string]> = {
  불꽃: ['#ec743c','M5 0h2v2h2v3h1V4h1v5h-1v1H9v1H7V8H6V6H5v2H4v3H2V9H1V6h1V4h1v1h1V3h1z'],
  노말: ['#a49b8e','M4 1h4v1h2v2h1v4h-1v2H8v1H4v-1H2V8H1V4h1V2h2z M5 3v1H4v1H3v2h1v1h1v1h2V8h1V7h1V5H8V4H7V3z'],
  벌레: ['#b1bd42','M3 1h1v1h4V1h1v2h1v1h1v4h-1v1H9V6H8v4H7v1H5v-1H4V6H3v3H2V8H1V4h1V3h1z M3 4v1h2V4z M7 4v1h2V4z M5 7v1h2V7z'],
  비행: ['#a5afee','M2 11V6h1V4h1V3h2V2h5v1h-1v1H9v1H7v1h2v1H8v1H6v1H4v2z'],
  물리: ['#ae4737','M0 6h3L2 2l3 2L6 0l1 4 4-2-2 3 3 1-3 1 2 3-4-2-1 4-1-4-4 2 2-3z'],
  특수: ['#6276ac','M0 4h2V3h2V2h4v1h2v1h2v4h-2v1H8v1H4V9H2V8H0z M1 5v2h2v1h1v1h4V8h1V7h2V5H9V4H8V3H4v1H3v1z M4 5h1V4h2v1h1v2H7v1H5V7H4z'],
  변화: ['#89878e','M3 1h6v1h1v1h1v6h-1v1H9v1H3v-1H2V9H1V3h1V2h1z M3 3v6h6V3z M5 5h2v2H5z'],
};

export function badge(name: string) {
  const attribute = attributes[name];
  if (attribute) {
    const [background, src] = attribute;
    return `<span class="badge attribute" style="color:${background}">
      <svg aria-hidden="true" viewBox="0 0 20 12" shape-rendering="crispEdges">
        <path fill="#212121" d="M5 0H20V3H19V5H18V7H17V9H16V11H15V12H0V9H1V7H2V5H3V3H4V1H5Z"/>
        <path fill="currentColor" d="M5 1H19V3H18V5H17V7H16V9H15V11H1V9H2V7H3V5H4V3H5Z"/>
      </svg><img alt="${name}" src="${src}"></span>`;
  }
  const [color, path] = icons[name] ?? ['#8c8d9f','M3 3h6v6H3z'];
  return `<span class="badge" role="img" aria-label="${name}" style="background:${color}">
    <svg viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges">
      <path fill="white" fill-rule="evenodd" d="${path}"/>
    </svg></span>`;
}
