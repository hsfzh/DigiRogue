import { move } from '../content/catalog';
import { SemiInvulnerable } from '../battle/tags.json';

export function hiddenDuringCharge(charge: number) {
  return SemiInvulnerable.includes(charge);
}

// 원본에서 사용자 동작을 상대 슬롯에만 기록한 기술. 입자 기준점은 동작과 별개다.
const opponentMotion = new Set([
  96,97,100,104,110,150,151,159,160,203,226,234,235,287,288,322,339,347,349,
  379,393,397,461,483,508,526,673,
]);
const opponentParticles = new Set([100,275,349]);

export function placeSelfEffect<T extends {target:number;x:number;y:number}>(
  id: number, frames: T[][], actorSlot: number,
): T[][] {
  if (move(id).target !== '자신') return frames;
  const motion = opponentMotion.has(id) ? 1 : actorSlot;
  const particles = opponentParticles.has(id) ? 1 : actorSlot;
  return frames.map(row => row.flatMap(cell => {
    const unit = cell.target < 2;
    if (unit && cell.target !== motion) return [];
    const shift = actorSlot - (unit ? motion : particles);
    if (!shift) return [cell];
    // 두 슬롯의 원점은 (0, 0), (128, -64). 상대적인 동작과 잔상은 유지한다.
    return [{ ...cell, target: unit ? actorSlot : cell.target,
      x: cell.x + 128 * shift, y: cell.y - 64 * shift }];
  }));
}
