import vaccine from '../../assets/icons/vaccine.svg';
import data from '../../assets/icons/data.svg';
import virus from '../../assets/icons/virus.svg';

// 작은 칸에서도 식별되는 날개, 양방향 화살표, 물음표 문양.
const mark=(d:string)=>'data:image/svg+xml,'+encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" shape-rendering="crispEdges"><path fill="white" d="'+d+'"/></svg>');
const attributes: Record<string, [string, string]> = {
  프리: ['#258e9e',mark('M0 1h2v1h2v2h2V2h2V1h2v3H8v1H6v1h3v1H7v1H6v1H4V8H3V7H1V6h3V5H2V4H0z')],
  배리어블: ['#8b61bd',mark('M1 2h5V0h1v1h1v1h1v1h1v1H9v1H8V4H1zM9 8H4v2H3V9H2V8H1V7H0V6h1V5h1v1h7z')],
  불명: ['#696b85',mark('M2 0h6v1h1v4H7v1H6v1H4V5h1V4h2V2H3v2H1V1h1zM4 8h2v2H4z')],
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
  물: ['#478ac7','M5 0h2v2h1v2h1v1h1v2h1v2h-1v1H9v1H3v-1H2V9H1V7h1V5h1V4h1V2h1zM3 7v2h2V8H4V7z'],
  전기: ['#c29831','M5 0h5L7 5h4l-8 7 2-5H1z'],
  풀: ['#5a9d4a','M9 1h2v6H9v2H7v1H4v1H1V6h1V4h2V3h2V2h3zM3 9h1V8h1V7h1V6h1V5h1V4H7v1H6v1H5v1H4v1H3z'],
  드래곤: ['#6554bd','M2 0h2v2h4V1h2v3H9v2h2v3H6V8H4v2h4v1H1V7h1V5h1V3H2zM5 4v1h2V4z'],
  악: ['#544c68','M4 1h4v1h2v2h1v4h-1v2H8v1H4v-1H2V8H1V4h1V2h2zM5 2v1h2v2h1v2H7v2H5v1h3V9h1V8h1V4H9V3H8V2z'],
  페어리: ['#ca719f','M5 0h2v3h2v2h3v2H9v2H7v3H5V9H3V7H0V5h3V3h2zM5 5v2h2V5z'],
  격투: ['#b84f45','M1 4h2V2h2v3h1V1h2v4h1V2h2v7H9v2H4V9H2V7H1z'],
  고스트: ['#665692','M3 1h6v1h1v2h1v7H9V9H7v2H5V9H3v2H1V4h1V2h1zM3 4v2h2V4zM7 4v2h2V4z'],
  땅: ['#b88956','M0 10l4-8h2l4 8zM7 2h2l3 8h-1z'],
  얼음: ['#479fae','M5 0h2v4h2V2h2v2H9v1H7v2h2v1h2v2H9V8H7v4H5V8H3v2H1V8h2V7h2V5H3V4H1V2h2v2h2z'],
  독: ['#9c55a5','M3 1h6v1h2v6H9v2H7V8H5v2H3V8H1V2h2zM3 4v2h2V4zM7 4v2h2V4z'],
  에스퍼: ['#d65f86','M2 1h8v1h1v7H9V3H3v6h4V7H5V5h3v6H2v-1H1V2h1z'],
  바위: ['#9e8d55','M1 5h2V3h2V1h4v2h2v6H9v2H1zM3 6v3h1V7h2V5h2V3H7v1H5v2z'],
  강철: ['#668497','M3 1h6l3 5-3 5H3L0 6zM4 4v4h4V4z'],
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
