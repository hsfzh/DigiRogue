// node tools/run-balance.mjs 횟수 시작번호 모드목록(쉼표 구분)
// UI와 동일한 전투 엔진을 사용한다. 난수 결과를 미리 보거나 재시도하지 않는다.
import {createServer} from 'vite'
const v=await createServer({optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,hmr:false,ws:false},appType:'custom'})
const load=name=>v.ssrLoadModule('/src/battle/'+name+'.ts')
const {starters,addStarter,enter,advance,prepare,canScan,takeTurn,members,lead}=await load('tower')
const {options,evolve,setMove}=await load('evolution')
const {choices,canSwitch}=await load('turn')
const {previewFactor,currentMove,accuracy}=await load('power')
const {claimEvolutionReward,claim,usable,use,equip,isGear,goods,buy,learnedMoves,scanners,amount,partyLimit}=await load('loot')
const {visit,rest,leave}=await load('rooms')
const {regionOptions}=await load('encounters')
const {rarity}=await v.ssrLoadModule('/src/content/rarity.ts')
const {species,move}=await v.ssrLoadModule('/src/content/catalog.ts')
const pools=[0,1,2,3].map(i=>starters.filter(f=>f.stage===i))
const best=(list,value)=>list.reduce((a,x)=>value(x)>value(a)?x:a)
const weak=new Set([12,32,90,120,138,153,173,206,252,255,264,283,329,387,389,485,515,546,562,682,704,798,801,805,809,851,873,892,909,918])
function strength(f,m){
  if(m.category==='변화')return 0
  const stat=m.category==='물리'?f.attack:f.spAttack
  return Math.min(140,m.power>0?m.power:35)*stat/Math.max(1,f.attack,f.spAttack)*(m.type===f.type?1.5:1)*(weak.has(m.id)?.12:1)
}
function learn(r,f,i){
  if(!f.hp)return
  const value=t=>t.pp?strength(f,move(t.id))*Math.min(1,(move(t.id).accuracy<0?100:move(t.id).accuracy)/100):0
  const rest=learnedMoves(f).filter(t=>!f.slots.some(x=>x.id===t.id)&&t.pp)
  if(!rest.length)return
  const skill=best(rest,value),slot=best(f.slots,t=>-value(t))
  if(value(skill)>value(slot)+10)setMove(r,i,f.slots.indexOf(slot),skill.id)
}
function maintain(save,stats){
  const r=save.run,party=members(r.battle),safe=r.phase==='거점'
  if(r.evolutionReward)claimEvolutionReward(r,party.some(f=>options(r,f).some(o=>o.kind==='버스트 진화'))?1:0)
  if(safe){
    const down=party.findIndex(f=>!f.hp)
    rest(r,down)
  }
  const shop=goods(r).filter(g=>g.min<=r.floor)
  function purchase(k){
    if(shop.some(g=>g.name===k&&g.price<=r.bits)&&r.market.stock[k]&&!amount(r,k))buy(r,k)
  }
  const patch=shop.find(g=>g.name.endsWith('패치')).name
  for(const [i,f] of party.entries()){
    if(!f.hp){
      if(safe||party.filter(p=>p.hp).length<3)purchase('복구 키트')
      if(usable(r,'복구 키트',f))use(r,'복구 키트',i)
    }
    if(f.hp&&f.hp/f.maxHp<(safe?.85:i===0?.72:.45)){
      if(!i||safe)purchase(patch)
      for(const k of ['완전 복구 디스크',patch,'좋은 패치','기본 패치']){
        if(usable(r,k,f)){use(r,k,i);break}
      }
    }
  }
  if(party.length<partyLimit&&!scanners.some(k=>amount(r,k)))purchase(shop.filter(g=>scanners.includes(g.name)).at(-1).name)
  prepare(r)
  for(const [i,f] of party.entries()){
    if(!f.hp)continue
    const link=!r.rookie&&options(r,f).filter(o=>!o.reason&&(!o.partner||r.chips))
      .sort((a,b)=>species(b.id).stage-species(a.id).stage||rarity(species(b.id))-rarity(species(a.id)))[0]
    if(link){evolve(save,i,link.id);stats.evo++}
    if(link||r.growth||safe||!i)learn(r,members(r.battle)[i],i)
  }
  const units=members(r.battle)
  const rank=f=>f.hp?(f.hp/f.maxHp+.85)*Math.max(f.attack,f.spAttack)*Math.sqrt(f.speed):0
  const i=units.indexOf(best(units,rank))
  if(i&&rank(units[i])>rank(units[0])*1.15)lead(r,i-1)
  if(!safe){
    const cards=r.market.cards
    const value=c=>c.rank+(/경험치|학습 플러그인|불굴|재생|자동 복구|백업 시스템/.test(c.name)?3:0)+(isGear(c.name)?1:0)
    const card=best(cards,value)
    claim(r,cards.indexOf(card))
    if(isGear(card.name)){
      const i=units.findIndex(f=>f.hp&&!f.plugins?.includes(card.name))
      if(i>=0)equip(r,card.name,i)
    }
    if(usable(r,'레벨업 데이터',units[0]))use(r,'레벨업 데이터',0)
  }
}
function run(i,mode,stats){
  let seed=(Math.imul(i,2654435761)>>>0)||1
  function pick(a){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return a[Math.floor(seed/4294967296*a.length)]
  }
  const stage=({champion:1,perfect:2,mega:3})[mode]??0
  const rank=['common','rare','hero','legend'].indexOf(mode)
  const first=mode==='agumon'?'agumon':pick(rank<0?pools[stage]:pools[3].filter(f=>rarity(f)===rank)).id
  stats.starters.add(first)
  const save={version:1,unlocked:[first]}
  addStarter(save,first,false,(Math.imul(i,13943)>>>0)||1)
  const r=save.run
  r.rookie=mode==='challenge'
  if(mode==='party'||r.rookie){
    for(let k=1;k<3;k++){
      const id=pick(pools[0].filter(f=>!save.unlocked.includes(f.id))).id
      save.unlocked.push(id)
      addStarter(save,id)
    }
  }
  enter(r)
  for(let step=0;step<2500;step++){
    const b=r.battle,f=b.player,n=r.floor,e=b.enemy
    if(r.phase==='패배')return n
    if(r.phase==='클리어')return 101
    if(r.phase==='선택'){
      visit(r,n%10===9?'안전 거점':'일반전')
      continue
    }
    if(r.phase==='정비'||r.phase==='거점'){
      if(r.scanReport){delete r.scanReport;stats.scans++}
      const safe=r.phase==='거점'
      maintain(save,stats)
      if(safe)leave(r)
      else advance(r,n%10===0?pick(regionOptions(b.seed,r.region)):undefined)
      continue
    }
    if(r.phase!=='전투')throw Error(r.phase)
    if(b.turn===1&&f.hp&&n%10===0){
      const t=stats.boss[n]??=[0,0,0,0]
      t[0]++;t[1]+=f.level;t[2]+=e.level;t[3]+=members(b).filter(p=>p.hp).length
    }
    const swaps=b.playerBench.map((p,j)=>j).filter(j=>canSwitch(b,j))
    function fit(j){
      const p=b.playerBench[j]
      return Math.max(0,...p.slots.filter(t=>t.pp).map(t=>strength(p,move(t.id))*(previewFactor(b,p,e,move(t.id))??0)))*(p.hp/p.maxHp+.5)*p.level
    }
    if(!f.hp||b.pivot){takeTurn(save,{switchTo:best(swaps,fit)});continue}
    if(b.turn>100){stats.stalls++;return n}
    const scanner=scanners.findLast(k=>amount(r,k))
    if(scanner&&members(b).length<partyLimit&&canScan(r)&&
      (e.hp<=e.maxHp*.55||n===2||n===4||n===6||n===11||r.failures)){
      takeTurn(save,{scanner});continue
    }
    const scores=choices(f,b).map(id=>{
      const m=currentMove(b,f,e,id),acc=accuracy(b,f,e,m)
      return {id,score:strength(f,m)*(previewFactor(b,f,e,m)??0)*(acc<0?1:Math.min(1,acc/100))}
    })
    const attack=best(scores,t=>t.score)
    if(swaps.length&&b.turn<=2&&attack.score<40&&fit(best(swaps,fit))>attack.score*f.level*2)
      takeTurn(save,{switchTo:best(swaps,fit)})
    else takeTurn(save,attack.id)
  }
  throw Error('반복 한도')
}
const [count='100',start='1',groups='solo,party,champion,perfect,mega,challenge,agumon']=process.argv.slice(2)
try{
  for(const mode of groups.split(',')){
    const stats={starters:new Set(),boss:{},evo:0,scans:0,stalls:0},hist={}
    const time=Date.now()
    for(let i=+start;i<+start+Number(count);i++){
      try{const n=run(i,mode,stats);hist[n]=(hist[n]??0)+1}
      catch(e){console.error(mode,i);throw e}
    }
    if(+count>=100&&mode!=='agumon'&&stats.starters.size<2)throw Error('시작 파트너 추첨 확인 필요')
    console.log(JSON.stringify({mode,count:+count,start:+start,hist,...stats,starters:stats.starters.size,ms:Date.now()-time}))
  }
}finally{await v.close()}
