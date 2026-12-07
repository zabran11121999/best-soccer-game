export const FIELD = {
  width: 1280,
  height: 720,
  hudHeight: 64,
};

export const PITCH = {
  x: 80,
  y: 96,
  width: 1120,
  height: 560,
  left: 80,
  right: 1200,
  top: 96,
  bottom: 656,
};

export const GOAL = {
  mouthTop: 300,
  mouthBottom: 420,
  depth: 28,
};

export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;

export const TEAMS = [
  {
    name: "Harbor FC",
    abbreviation: "HAR",
    color: "#d43d2a",
    attacks: 1,
  },
  {
    name: "Northvale",
    abbreviation: "NOR",
    color: "#2563eb",
    attacks: -1,
  },
];

export const PLAYER = {
  radius: 13,
  baseSpeed: 210,
  sprintSpeed: 300,
  staminaMax: 100,
  sprintDrain: 28,
  regen: 12,
};

export const BALL = {
  radius: 8,
  passSpeed: 520,
  shotSpeed: 760,
  maxSpeed: 900,
};

export const PALETTE = {
  grass: "#267a45",
  grassLight: "#2c8950",
  grassDark: "#216c3c",
  line: "#f0f5e9",
  crowd: "#253449",
  crowdLight: "#52647a",
  crowdDark: "#172234",
};

export const FONT = '"Trebuchet MS", Arial, sans-serif';
export const BEST_KEY = "harbor-cup.best";
