// 브라우저는 같은 주소의 움직이는 그림을 곧바로 다시 띄우면 마지막 장면에 멈춰 있음 → 받아 둔 파일로 매번 새 주소를 만듦
const files = new Map<string, Blob>();
let last = '';

export function replayUri(uri: string) {
  const f = files.get(uri);
  if (!f) {
    fetch(uri).then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b) files.set(uri, b); }).catch(() => {});
    return uri; // 첫 재생은 원래 주소로 (받는 건 다음 재생용, 브라우저 캐시를 같이 씀)
  }
  if (last) URL.revokeObjectURL(last);
  last = URL.createObjectURL(f);
  return last;
}
