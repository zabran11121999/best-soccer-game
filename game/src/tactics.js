// Formation spots and passing choices. Pure functions over plain data:
// no drawing, no browser, no randomness here, so the world can reuse them
// for both teams and the screenshot autopilot can reuse them too.
// A team of five: role 0 is the keeper, 1-2 defenders, 3-4 forwards.
// Home spots are given for a team attacking right; away mirrors them.
import { PITCH } from './config.js';

const HOME_SPOTS = [
  { x: 0.09, y: 0.5 }, // keeper
  { x: 0.3, y: 0.28 }, // left back
  { x: 0.3, y: 0.72 }, // right back
  { x: 0.55, y: 0.32 }, // forward
  { x: 0.55, y: 0.68 }, // forward
];

// Where a player should stand: its formation spot, pulled part-way toward
// the ball so the shape stays compact instead of spread across the pitch.
export function formationSpot(role, attackDir, ballX, ballY) {
  const base = HOME_SPOTS[role] ?? HOME_SPOTS[4];
  const fx = attackDir > 0 ? base.x : 1 - base.x;
  const spotX = PITCH.left + fx * PITCH.width;
  const spotY = PITCH.top + base.y * PITCH.height;
  const pull = role === 0 ? 0.08 : 0.35;
  return {
    x: spotX + (ballX - spotX) * pull,
    y: spotY + (ballY - spotY) * pull,
  };
}

// The teammate most worth passing to: ahead of the carrier, in the rough
// direction of play, and not standing next to an opponent.
export function choosePassTarget(teammates, carrier, dirX, dirY, opponents) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier) continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30) continue;
    const ahead = (dx * dirX + dy * dirY) / dist;
    let nearestFoe = Infinity;
    for (const foe of opponents) {
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - mate.x, foe.y - mate.y));
    }
    const score = ahead * 2 + Math.min(nearestFoe, 220) / 220 - dist / 1400;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function nearestPlayer(players, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    const dist = Math.hypot(player.x - x, player.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

// A defender's mark: the opponent closest to the ball, chased only while
// the ball is on our half, so defenders do not all sprint upfield.
export function pressingTarget(defenders, ballX, ballY, attackDir) {
  const ownHalf = attackDir > 0 ? ballX < 640 : ballX > 640;
  if (!ownHalf) return null;
  return nearestPlayer(defenders, ballX, ballY);
}
