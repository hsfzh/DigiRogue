// 이번 실행에만 적용한다. 새로 열면 계정별 대기 기록을 정상적으로 비교한다.
export let offlineMode = false;

export function setOfflineMode(enabled: boolean) {
  offlineMode = enabled;
}

export function isOffline() {
  return offlineMode || globalThis.navigator?.onLine === false;
}
