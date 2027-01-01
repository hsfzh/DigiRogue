import { stage, scaled, type Fighter } from './rules';
import { move } from '../content/catalog';
import type { Battle } from './turn';

export const stages = ['attackStage', 'defenseStage', 'spAttackStage', 'spDefenseStage',
  'speedStage', 'accuracyStage', 'evasionStage'] as const;
type Stat = typeof stages[number];
export const names = ['공격', '방어', '특공', '특방', '스피드', '명중', '회피'];
export const neutral = { attackStage: 0, defenseStage: 0, spAttackStage: 0, spDefenseStage: 0,
  speedStage: 0, accuracyStage: 0, evasionStage: 0 };
export function change(f: Fighter, key: Stat, amount: number, external = false) {
  if (amount > 0 && f.effects.suppress || amount < 0 && external && f.team.mist) return false;
  const value = stage(f[key] + amount * (f.effects.simple ? 2 : 1));
  if (value === f[key]) return false;
  if (value > f[key]) f.effects.raised = 1;
  else f.effects.lowered = 1;
  f[key] = value;
  return true;
}

const changes = new Map<number, { own: boolean; stat: Stat; amount: number }[]>();
function register(own: boolean, stats: Stat[], amount: number, ids: number[]) {
  for (const id of ids) {
    const list = changes.get(id) ?? [];
    for (const stat of stats) list.push({ own, stat, amount });
    changes.set(id, list);
  }
}
const [atk, def, spa, spd, spe, acc, eva] = stages;
const all = stages.slice(0, 5);
register(true,[atk],2,[14]);
register(true,[atk],1,[96,159,232,309,336,508,612]);
register(true,[def],1,[106,110,111,211,828]);
register(true,[def],2,[112,151,334,591,747,842]);
register(true,[def],3,[538]);
register(true,[def],-1,[504,621,691,799]);
register(true,[spa],1,[451,552,832,871]);
register(true,[spa],2,[417]);
register(true,[spa],3,[294]);
register(true,[spa],-2,[315,354,434,437,705,874]);
register(true,[spd],1,[268]);
register(true,[spd],2,[133]);
register(true,[spe],1,[229,488,783,799,840,872,885]);
register(true,[spe],2,[97,397,475,508]);
register(true,[spe],-1,[359,665]);
register(true,[spe],-2,[859]);
register(true,[eva],1,[104]);
register(true,[eva],2,[107]);
register(true,[atk,def],-1,[276]);
register(true,[def,spd],-1,[370,620,838,890]);
register(true,[def,spd,spe],-1,[557]);
register(true,[spd],-1,[504]);
register(true,[atk,def],1,[339]);
register(true,[atk,spe],1,[349,882]);
register(true,[atk,acc],1,[468]);
register(true,[atk,def,acc],1,[489]);
register(true,[atk,def,spe],1,[837]);
register(true,[atk,spa],1,[526,674]);
register(true,[def,spd],1,[322,455,602]);
register(true,[spa,spd],1,[347,850]);
register(true,[spa,spd,spe],1,[483]);
register(true,[spa,spd,spe],2,[601]);
register(true,[atk,spa,spe],2,[504,868]);
register(true,all,1,[246,318,466,748,775]);
register(false,[atk],-1,[45,62,583,589,608,668,679,688,784,831,841,886]);
register(false,[atk],-2,[204,297]);
register(false,[atk],2,[207,858]);
register(false,[def],-1,[39,43,231,242,249,306,534,680,708,710,788,823,843]);
register(false,[def],-2,[103,858]);
register(false,[spa],1,[260]);
register(false,[spa],-1,[296,522,555,585,590,595,789,806]);
register(false,[spa],-2,[445,598]);
register(false,[spd],-1,[51,94,247,295,405,411,412,414,430,787]);
register(false,[spd],-2,[313,319,465,491,855]);
register(false,[spe],-1,[61,132,145,196,317,341,490,523,527,549,749,778,846,884]);
register(false,[spe],-2,[81,178,184,672]);
register(false,[acc],-1,[28,108,134,148,189,190,330,426,429,536,539]);
register(false,[eva],-1,[432]);
register(false,[eva],-2,[230]);
register(false,[atk,def],-1,[321]);
register(false,[atk,spa],-1,[568,575,715]);
register(false,[atk,spa],-2,[262]);
register(false,[atk,spa],2,[777]);
register(false,[atk,spa,spe],-1,[599]);

export function grounded(f: Fighter, field: Battle['field']) {
  return !!(field.gravity || f.effects.grounded || f.effects.root ||
    ((f.type !== '비행' || f.effects.roost) && f.extraType!=='비행' && !f.effects.float));
}

export function boost(id: number, a: Fighter, b: Fighter, state: Battle, draw: (n:number)=>number, blocked=false) {
  if (id===851 && a.stellar) { change(a,atk,-1); change(a,spa,-1); }
  if (id===856 && a.commander) change(a,a.commander,1);
  if (id === 599 && b.status !== '독' && b.status !== '맹독') return;
  if (id === 563 || id === 579) {
    for (const f of [a,b]) if (f.type === '풀') {
      if (id === 579) change(f,def,1);
      else if (grounded(f,state.field)) { change(f,atk,1); change(f,spa,1); }
    }
  }
  if (id === 74) for (const stat of [atk,spa]) change(a,stat,state.weather === '쾌청' ? 2 : 1);
  if (id === 367) {
    const possible = stages.filter(s => a[s] < 6);
    if (possible.length) change(a,possible[draw(possible.length)]!,2);
  }
  if (id === 114 || id === 739) Object.assign(a,neutral);
  if (!blocked && [114,739,499].includes(id)) Object.assign(b,neutral);
  if (id === 272 || id === 494) {
    const highest = id === 272;
    const src = highest ? b : a, dest = highest ? a : b;
    const stat = [...stages].sort((x,y) => (src[y]-src[x]) * (highest ? 1 : -1))[0]!;
    if (highest ? src[stat] > Math.max(0,dest[stat]) : src[stat] < Math.min(0,dest[stat])) dest[stat] = src[stat];
  }
  for (const stat of stages) {
    if (id === 576) b[stat] = -b[stat];
    if (id === 244 || (id === 867 && b[stat] > Math.max(0,a[stat]))) a[stat] = b[stat];
    if (id === 391 || ([285,384].includes(id) && (stat === atk || stat === spa)) ||
        (id === 385 && (stat === def || stat === spd))) [a[stat],b[stat]] = [b[stat],a[stat]];
  }
  if (id === 668 && b.attackStage > -6 && !a.effects.healBlock)
    a.hp = Math.min(a.maxHp,a.hp+Math.floor(scaled(b.attack,b.attackStage)));
  const list = changes.get(id);
  if (!list) return;
  const chance = id === 843 ? 50 : move(id).chance;
  if (chance > 0 && chance < 100 && draw(100) >= chance) return;
  for (const entry of list) {
    if (blocked && !entry.own && entry.amount<0) continue;
    change(entry.own ? a : b,entry.stat,entry.amount,!entry.own);
  }
}
