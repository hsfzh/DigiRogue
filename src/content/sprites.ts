export const spriteFrames=['idle_01','idle_02','secret'] as const;

export function spriteUrl(id:string,frame:typeof spriteFrames[number]){
  return import.meta.env.BASE_URL+'assets/digimon/'+id+'/'+frame+'.png';
}
