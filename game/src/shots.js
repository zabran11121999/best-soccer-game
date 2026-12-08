// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot that
// chases the ball, passes when closed down and shoots in range, so every
// frame is what a short real game looks like and the same seed always gives
// the same frame. The goal scene stages the ball crossing the line so the
// GOAL banner and the jumping crowd are in the picture.
import { EVENT_GOAL_HOME, EVENT_GOAL_AWAY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { MATCH_SECONDS, STEP } from './config.js';

const PLAY_SECONDS = 24;
const GOAL_SECONDS = 30;
const END_SECONDS = MATCH_SECONDS + 2;

function autopilot(world) {
  const state = world.state;
  const ctrl = state.controlled;
  const ball = state.ball;
  const carrier = state.carrier;
  const input = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, aim: { x: 1200, y: 376 } };
  if (carrier === ctrl) {
    const goalDist = Math.hypot(1200 - ctrl.x, 376 - ctrl.y);
    const nearestFoe = state.away.reduce((best, foe) => {
      const d = Math.hypot(foe.x - ctrl.x, foe.y - ctrl.y);
      return !best || d < best.d ? { foe, d } : best;
    }, null);
    const foeDist = nearestFoe ? nearestFoe.d : 999;
    if (goalDist < 280) {
      // In range: shoot for a corner, away from the keeper's centre bias.
      input.shoot = true;
      input.aim = { x: 1200, y: ctrl.y > 376 ? 330 : 422 };
    } else if (foeDist < 45) {
      // Only pass when a defender is right on top of the carrier; passing
      // earlier just ping-pongs the ball around midfield.
      input.pass = true;
    } else {
      // Dribble upfield, veering away from a closing defender instead of
      // running straight into him and losing the ball.
      const veer = nearestFoe && foeDist < 140 ? (ctrl.y < nearestFoe.foe.y ? -0.6 : 0.6) : 0;
      input.move = { x: 1, y: (ctrl.y > 430 ? -0.4 : ctrl.y < 320 ? 0.4 : 0) + veer };
      input.sprint = true;
    }
    return input;
  }
  const dx = ball.x - ctrl.x;
  const dy = ball.y - ctrl.y;
  const dist = Math.hypot(dx, dy) || 1;
  input.move = { x: dx / dist, y: dy / dist };
  input.sprint = dist > 120;
  return input;
}

function playFor(world, seconds) {
  // Play the full stretch, through goals and celebrations: the clock
  // only runs in open play, so a goal pause does not cut the scene short.
  for (let i = 0; i < seconds / STEP; i += 1) {
    world.step(STEP, autopilot(world));
    if (world.state.phase === 'over') break;
  }
}

// Set `world` to the named scene and return the screen to draw and the best
// result to show. Unknown names stage the title scene.
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    playFor(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: [0, 0] };
  }
  if (name === 'goal') {
    // Play until Harbor score, then let the celebration banner show.
    for (let i = 0; i < GOAL_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, autopilot(world));
      if (events & EVENT_GOAL_HOME) break;
      if (world.state.phase === 'over') break;
    }
    if (world.state.phase !== 'goal') {
      // The autopilot did not score in time: stage a goal directly through
      // the real rules with a close-range shot into the far corner, where
      // the keeper (biased toward the centre of his goal) cannot reach it.
      world.reset();
      world.state.clock = 67.0;
      const carrier = world.state.home[3];
      world.state.carrier = carrier;
      carrier.x = 1100;
      carrier.y = 350;
      carrier.faceX = 1;
      carrier.faceY = 0;
      world.state.ball.x = 1123;
      world.state.ball.y = 350;
      world.step(STEP, { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: true, aim: { x: 1200, y: 330 } });
      for (let i = 0; i < 40; i += 1) {
        world.step(STEP, { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, aim: { x: 1200, y: 330 } });
        if (world.state.phase === 'goal') break;
      }
    }
    return { screen: SCREEN_PLAY, best: [1, 0] };
  }
  if (name === 'end') {
    // Play the whole match through, however many celebrations interrupt
    // it; the autopilot shoots, so the final score is usually not 0-0.
    for (let i = 0; i < 240 / STEP; i += 1) {
      world.step(STEP, autopilot(world));
      if (world.state.phase === 'over') break;
    }
    return { screen: SCREEN_OVER, best: world.state.score.slice() };
  }
  // Title scene: kickoff formation, exactly as reset leaves it. No
  // attract play beforehand — the old version let everyone drift to the
  // centre, so the cover showed a clump instead of two teams in shape.
  return { screen: SCREEN_TITLE, best: [0, 0] };
}
