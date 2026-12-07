// The match itself: players, ball, goals, clock and stamina. No drawing and
// no browser in it. step() advances one fixed step and returns what happened
// as bit flags, so the caller can play sounds and change screens without the
// world knowing about them. Harbor FC (team 0) attacks right, Northvale
// (team 1) attacks left; each side is a keeper plus two defenders and two
// forwards. The human controls Harbor's player nearest the ball.
import { BALL, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';
import { choosePassTarget, formationSpot, nearestPlayer } from './tactics.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_SHOT = 4;
export const EVENT_PASS = 8;
export const EVENT_FULLTIME = 16;
export const EVENT_TACKLE = 32;

const CROSSBAR = 46;
const GOAL_PAUSE = 2.6;
const NUMBERS = [1, 4, 5, 9, 11];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let role = 0; role < 5; role += 1) {
      players.push({
        team, role, num: NUMBERS[role],
        x: 640, y: 360, vx: 0, vy: 0,
        stamina: PLAYER.staminaMax, sprinting: false,
        faceX: TEAMS[team].attacks, faceY: 0,
      });
    }
  }
  const home = players.filter((p) => p.team === 0);
  const away = players.filter((p) => p.team === 1);
  const ball = { x: 640, y: 360, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: 0 };
  const state = {
    players, home, away, ball,
    score: [0, 0], clock: 0, phase: 'play',
    phaseTimer: 0, goalTeam: -1, crowd: 0,
    controlled: home[3], carrier: null, shots: [0, 0], passes: [0, 0],
    shotBy: null, shotClock: -9, passClock: -9,
  };

  function placeForKickoff(kickTeam) {
    for (const p of players) {
      const spot = formationSpot(p.role, TEAMS[p.team].attacks, 640, 360);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.faceX = TEAMS[p.team].attacks;
      p.faceY = 0;
    }
    const kicker = players.find((p) => p.team === kickTeam && p.role === 3);
    kicker.x = 640 - TEAMS[kickTeam].attacks * 26;
    kicker.y = 360;
    ball.x = 640;
    ball.y = 360;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.lastTouch = kickTeam;
    state.carrier = kicker;
  }

  function reset() {
    state.score = [0, 0];
    state.clock = 0;
    state.phase = 'play';
    state.phaseTimer = 0;
    state.goalTeam = -1;
    state.crowd = 0;
    state.shots = [0, 0];
    state.passes = [0, 0];
    state.passClock = -9;
    state.shotClock = -9;
    state.shotBy = null;
    for (const p of players) p.stamina = PLAYER.staminaMax;
    placeForKickoff(0);
    state.controlled = home[3];
  }

  function goalCentreX(team) {
    return TEAMS[team].attacks > 0 ? PITCH.right : PITCH.left;
  }

  function moveToward(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      p.vx = 0;
      p.vy = 0;
      return;
    }
    p.vx = (dx / dist) * speed;
    p.vy = (dy / dist) * speed;
    p.faceX = dx / dist;
    p.faceY = dy / dist;
  }

  function applyStamina(p, sprinting, dt) {
    p.sprinting = sprinting && p.stamina > 1;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.regen * dt);
  }

  function speedOf(p, sprinting) {
    const base = sprinting ? PLAYER.sprintSpeed : PLAYER.baseSpeed;
    return p.stamina < 20 ? base * 0.72 : base;
  }

  function passBall(carrier) {
    // One pass per 0.6 s: the ball has to travel before anyone passes again,
    // or two teammates ping-pong it between themselves forever.
    if (state.clock - (state.passClock ?? -9) < 0.6) return false;
    const mates = carrier.team === 0 ? home : away;
    const foes = carrier.team === 0 ? away : home;
    const dirX = TEAMS[carrier.team].attacks;
    const target = choosePassTarget(mates, carrier, dirX, carrier.faceY, foes);
    if (!target) return false;
    const dx = target.x - ball.x;
    const dy = target.y - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    const lead = Math.min(0.35, dist / BALL.passSpeed);
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const ddx = tx - ball.x;
    const ddy = ty - ball.y;
    const dd = Math.hypot(ddx, ddy) || 1;
    ball.vx = (ddx / dd) * BALL.passSpeed;
    ball.vy = (ddy / dd) * BALL.passSpeed;
    ball.vz = 0;
    ball.lastTouch = carrier.team;
    state.passes[carrier.team] += 1;
    state.passClock = state.clock;
    state.carrier = null;
    return true;
  }

  function shootBall(carrier, aimX, aimY, power = 1) {
    const dx = aimX - ball.x;
    const dy = aimY - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Even a good strike spreads a little: goals have to be earned.
    const spread = (random() - 0.5) * 0.14;
    const cos = Math.cos(spread);
    const sin = Math.sin(spread);
    const ux = (dx / dist) * cos - (dy / dist) * sin;
    const uy = (dx / dist) * sin + (dy / dist) * cos;
    const speed = Math.min(BALL.shotSpeed * (0.7 + 0.3 * power), BALL.maxSpeed);
    ball.vx = ux * speed;
    ball.vy = uy * speed;
    ball.vz = 150 + 90 * power;
    ball.lastTouch = carrier.team;
    state.shots[carrier.team] += 1;
    state.shotBy = carrier;
    state.shotClock = state.clock;
    state.carrier = null;
    return true;
  }

  function keeperSpot(p) {
    const gx = p.team === 0 ? PITCH.left + 26 : PITCH.right - 26;
    // Biased toward the centre of the goal: a keeper who stands exactly on
    // the ball's line would save every straight shot, so corner shots beat him.
    const gy = clamp(ball.y * 0.6 + 376 * 0.4, GOAL.mouthTop - 30, GOAL.mouthBottom + 30);
    return { x: gx, y: gy };
  }

  function aiDecide(p, dt, events) {
    const mates = p.team === 0 ? home : away;
    const foes = p.team === 0 ? away : home;
    const isCarrier = state.carrier === p;
    if (p.role === 0) {
      // A keeper who catches the ball distributes it to a defender
      // instead of standing on it for the rest of the match.
      if (state.carrier === p) {
        if (passBall(p)) return events | EVENT_PASS;
        moveToward(p, PITCH.left + 120, 376, PLAYER.baseSpeed, dt);
        applyStamina(p, false, dt);
        return events;
      }
      const spot = keeperSpot(p);
      const looseNear = !state.carrier && Math.hypot(ball.x - p.x, ball.y - p.y) < 150;
      const shotFlight = !state.carrier && Math.hypot(ball.vx, ball.vy) > 500
        && ball.lastTouch !== p.team
        && ((p.team === 0 && ball.vx < 0) || (p.team === 1 && ball.vx > 0));
      if (looseNear) moveToward(p, ball.x, ball.y, PLAYER.baseSpeed * 1.05, dt);
      else if (shotFlight) {
        // Dive at where the ball will cross the line, after a short
        // reaction delay during which the keeper barely moves.
        const react = state.clock - (state.shotClock ?? -9) < 0.22 ? 0.35 : 1;
        const t = Math.abs((spot.x - ball.x) / (ball.vx || 1));
        const crossY = clamp(ball.y + ball.vy * t, GOAL.mouthTop - 10, GOAL.mouthBottom + 10);
        moveToward(p, spot.x, crossY, PLAYER.baseSpeed * 0.75 * react, dt);
      } else moveToward(p, spot.x, spot.y, PLAYER.baseSpeed * 1.15, dt);
      applyStamina(p, false, dt);
      return events;
    }
    if (isCarrier) {
      // Away carriers (and Harbor carriers nobody controls) dribble upfield,
      // pass when closed down, shoot when in range.
      const gx = goalCentreX(p.team);
      const goalDist = Math.hypot(gx - p.x, 360 - p.y);
      const nearestFoe = nearestPlayer(foes, p.x, p.y);
      const foeDist = nearestFoe ? Math.hypot(nearestFoe.x - p.x, nearestFoe.y - p.y) : 999;
      if (goalDist < 320 && foeDist > 25) {
        shootBall(p, gx, 360 + (random() - 0.5) * 70, 0.9);
        return events | EVENT_SHOT;
      }
      if (foeDist < 32 && random() < STEP * 1.5) {
        if (passBall(p)) return events | EVENT_PASS;
      }
      // Dribble upfield, veering around a defender who gets too close
      // instead of running straight into him.
      const veer = foeDist < 80 && nearestFoe ? (p.y < nearestFoe.y ? -1 : 1) : 0;
      const tx = p.x + TEAMS[p.team].attacks * 120;
      const ty = clamp(360 + (p.y - 360) * 0.6 + veer * 110, PITCH.top + 30, PITCH.bottom - 30);
      moveToward(p, tx, ty, speedOf(p, false), dt);
      applyStamina(p, false, dt);
      return events;
    }
    if (state.carrier && state.carrier.team === p.team) {
      const spot = formationSpot(p.role, TEAMS[p.team].attacks, ball.x, ball.y);
      moveToward(p, spot.x, spot.y, PLAYER.baseSpeed * 0.85, dt);
      applyStamina(p, false, dt);
      return events;
    }
    if (!state.carrier) {
      const mine = nearestPlayer(mates, ball.x, ball.y);
      if (mine === p) {
        moveToward(p, ball.x, ball.y, speedOf(p, true), dt);
        applyStamina(p, true, dt);
      } else {
        const spot = formationSpot(p.role, TEAMS[p.team].attacks, ball.x, ball.y);
        moveToward(p, spot.x, spot.y, PLAYER.baseSpeed * 0.85, dt);
        applyStamina(p, false, dt);
      }
      return events;
    }
    // Defending: the closest outfielder presses the carrier, aiming at a
    // point ahead of him to cut the lane; the rest hold shape.
    const outfield = mates.filter((m) => m.role !== 0);
    const sorted = [...outfield].sort((a, b) =>
      Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    const pressers = sorted.slice(0, 1);
    if (pressers.includes(p)) {
      const aheadX = ball.x + (state.carrier ? state.carrier.vx * 0.22 : 0);
      const aheadY = ball.y + (state.carrier ? state.carrier.vy * 0.22 : 0);
      // Press at normal pace, not a sprint: a dribbler who starts ahead
      // can beat the press, so defending is positioning, not teleporting.
      moveToward(p, aheadX, aheadY, speedOf(p, false), dt);
      applyStamina(p, false, dt);
    } else {
      const spot = formationSpot(p.role, TEAMS[p.team].attacks, ball.x, ball.y);
      moveToward(p, spot.x, spot.y, PLAYER.baseSpeed * 0.85, dt);
      applyStamina(p, false, dt);
    }
    return events;
  }

  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.01 && dist < PLAYER.radius * 2) {
          const push = (PLAYER.radius * 2 - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
    for (const p of players) {
      p.x = clamp(p.x, PITCH.left + 10, PITCH.right - 10);
      p.y = clamp(p.y, PITCH.top + 10, PITCH.bottom - 10);
    }
  }

  function stepBall(dt) {
    if (state.carrier) {
      const c = state.carrier;
      ball.x = c.x + c.faceX * (PLAYER.radius + BALL.radius + 2);
      ball.y = c.y + c.faceY * (PLAYER.radius + BALL.radius + 2);
      ball.z = 0;
      ball.vx = c.vx;
      ball.vy = c.vy;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= 950 * dt;
    if (ball.z < 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 70 ? -ball.vz * 0.45 : 0;
      ball.vx *= 0.86;
      ball.vy *= 0.86;
    }
    const drag = Math.exp(-0.55 * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }
    // Goal mouths first: a low ball crossing the line inside the mouth scores.
    const inMouth = ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom && ball.z < CROSSBAR;
    if (ball.x < PITCH.left - GOAL.depth) {
      if (inMouth) return EVENT_GOAL_AWAY;
      ball.x = PITCH.left - GOAL.depth;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > PITCH.right + GOAL.depth) {
      if (inMouth) return EVENT_GOAL_HOME;
      ball.x = PITCH.right + GOAL.depth;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    if (ball.x < PITCH.left) {
      if (!inMouth) {
        ball.x = PITCH.left;
        ball.vx = Math.abs(ball.vx) * 0.55;
      }
    }
    if (ball.x > PITCH.right) {
      if (!inMouth) {
        ball.x = PITCH.right;
        ball.vx = -Math.abs(ball.vx) * 0.55;
      }
    }
    if (ball.y < PITCH.top) {
      ball.y = PITCH.top;
      ball.vy = Math.abs(ball.vy) * 0.55;
    }
    if (ball.y > PITCH.bottom) {
      ball.y = PITCH.bottom;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    // Bodies block the ball: a keeper catches a strike he gets behind,
    // anyone else deflects it. Without this, every shot on target scores.
    if (ball.z < 30) {
      for (const p of players) {
        if (p === state.carrier) continue;
        const dx = ball.x - p.x;
        const dy = ball.y - p.y;
        const dist = Math.hypot(dx, dy);
        const speed = Math.hypot(ball.vx, ball.vy);
        if (dist < PLAYER.radius + BALL.radius + 2 && speed > 420) {
          if (p.role === 0 && speed < 780) {
            state.carrier = p;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.x = p.x + p.faceX * (PLAYER.radius + BALL.radius + 2);
            ball.y = p.y + p.faceY * (PLAYER.radius + BALL.radius + 2);
          } else {
            const nx = dist > 0.01 ? dx / dist : 1;
            const ny = dist > 0.01 ? dy / dist : 0;
            const dot = ball.vx * nx + ball.vy * ny;
            ball.vx = (ball.vx - 2 * dot * nx) * 0.45 + (random() - 0.5) * 120;
            ball.vy = (ball.vy - 2 * dot * ny) * 0.45 + (random() - 0.5) * 120;
            ball.x = p.x + nx * (PLAYER.radius + BALL.radius + 3);
            ball.y = p.y + ny * (PLAYER.radius + BALL.radius + 3);
          }
          break;
        }
      }
    }
    return 0;
  }

  function tryPickup() {
    if (state.carrier || ball.z > 26) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 420) return;
    const near = nearestPlayer(players, ball.x, ball.y);
    // The shooter cannot instantly win his own blocked shot back: half a
    // second for the rebound to belong to anyone.
    if (near === state.shotBy && state.clock - (state.shotClock ?? -9) < 0.6) return;
    if (near && Math.hypot(near.x - ball.x, near.y - ball.y) < PLAYER.radius + BALL.radius + 6) {
      state.carrier = near;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
    }
  }

  function tryTackle() {
    if (!state.carrier || ball.z > 0) return 0;
    const carrier = state.carrier;
    const foes = carrier.team === 0 ? away : home;
    for (const foe of foes) {
      if (foe.role === 0) continue;
      const dist = Math.hypot(foe.x - carrier.x, foe.y - carrier.y);
      if (dist < PLAYER.radius * 2 && random() < STEP * 0.8) {
        ball.vx = (random() - 0.5) * 260;
        ball.vy = (random() - 0.5) * 260;
        ball.vz = 0;
        state.carrier = null;
        return EVENT_TACKLE;
      }
    }
    return 0;
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    state.phase = 'goal';
    state.phaseTimer = GOAL_PAUSE;
    state.crowd = 1;
    state.carrier = null;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.x = team === 0 ? PITCH.right + GOAL.depth - 6 : PITCH.left - GOAL.depth + 6;
    ball.y = 360;
    ball.z = 0;
  }

  // input: { move: {x,y}, sprint: bool, pass: bool, shoot: bool, aim: {x,y} }
  function step(dt, input) {
    let events = 0;
    if (state.phase === 'over') return 0;
    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      state.crowd = Math.max(0.4, state.crowd - dt * 0.25);
      if (state.phaseTimer <= 0) {
        state.phase = 'play';
        placeForKickoff(state.goalTeam === 0 ? 1 : 0);
      }
      return 0;
    }
    state.clock += dt;
    state.crowd = Math.max(0, state.crowd - dt * 0.22);
    if (state.clock >= MATCH_SECONDS) {
      state.clock = MATCH_SECONDS;
      state.phase = 'over';
      return EVENT_FULLTIME;
    }

    // Human control: Harbor's nearest outfielder to the ball, with
    // hysteresis so control does not flicker between two equally near
    // players. The keeper is never auto-controlled: pulling him off his
    // line to chase the ball would leave the goal empty.
    const outfield = home.filter((p) => p.role !== 0);
    const nearest = nearestPlayer(outfield, ball.x, ball.y);
    const current = state.controlled;
    if (nearest && current) {
      const dNear = Math.hypot(nearest.x - ball.x, nearest.y - ball.y);
      const dCur = Math.hypot(current.x - ball.x, current.y - ball.y);
      if (nearest !== current && dNear + 60 < dCur) state.controlled = nearest;
    } else if (nearest) {
      state.controlled = nearest;
    }

    const ctrl = state.controlled;
    const sprinting = input.sprint && (input.move.x !== 0 || input.move.y !== 0);
    applyStamina(ctrl, sprinting, dt);
    const speed = speedOf(ctrl, sprinting);
    ctrl.vx = input.move.x * speed;
    ctrl.vy = input.move.y * speed;
    if (input.move.x !== 0 || input.move.y !== 0) {
      const len = Math.hypot(input.move.x, input.move.y) || 1;
      ctrl.faceX = input.move.x / len;
      ctrl.faceY = input.move.y / len;
    }
    if (state.carrier === ctrl) {
      if (input.pass && passBall(ctrl)) events |= EVENT_PASS;
      else if (input.shoot) {
        const aimX = input.aim ? input.aim.x : goalCentreX(0);
        const aimY = input.aim ? input.aim.y : 360;
        shootBall(ctrl, aimX, aimY, 1);
        events |= EVENT_SHOT;
        state.crowd = Math.min(1, state.crowd + 0.25);
      }
    }

    for (const p of players) {
      if (p === ctrl) continue;
      events |= aiDecide(p, dt, 0);
    }

    for (const p of players) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    separatePlayers();
    const goalEvent = stepBall(dt);
    if (goalEvent === EVENT_GOAL_HOME) {
      scoreGoal(0);
      return events | EVENT_GOAL_HOME;
    }
    if (goalEvent === EVENT_GOAL_AWAY) {
      scoreGoal(1);
      return events | EVENT_GOAL_AWAY;
    }
    tryPickup();
    events |= tryTackle();
    return events;
  }

  reset();
  return { state, reset, step, placeForKickoff };
}
