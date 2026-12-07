export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;

export function createInput(canvas) {
  const held = new Set();
  const gameKeys = new Set([
    "KeyW", "KeyA", "KeyS", "KeyD",
    "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight",
    "Space", "Enter", "KeyX", "KeyP", "Escape",
    "ShiftLeft", "ShiftRight"
  ]);

  let actions = 0;
  let pointerX = 640;
  let pointerY = 360;

  function onKeyDown(event) {
    if (!gameKeys.has(event.code)) return;
    event.preventDefault();

    if (event.repeat || held.has(event.code)) return;
    held.add(event.code);

    switch (event.code) {
      case "Space":
        actions |= ACTION_PASS | ACTION_CONFIRM;
        break;
      case "Enter":
        actions |= ACTION_CONFIRM;
        break;
      case "KeyX":
        actions |= ACTION_SHOOT;
        break;
      case "KeyP":
      case "Escape":
        actions |= ACTION_PAUSE;
        break;
    }
  }

  function onKeyUp(event) {
    if (!gameKeys.has(event.code)) return;
    event.preventDefault();
    held.delete(event.code);
  }

  function onBlur() {
    held.clear();
  }

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    pointerX = ((event.clientX - rect.left) / rect.width) * 1280;
    pointerY = ((event.clientY - rect.top) / rect.height) * 720;
  }

  function onPointerDown(event) {
    event.preventDefault();
    updatePointer(event);
    actions |= ACTION_SHOOT;
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  canvas.addEventListener("pointermove", updatePointer);
  canvas.addEventListener("pointerdown", onPointerDown);

  return {
    direction() {
      const left = held.has("KeyA") || held.has("ArrowLeft");
      const right = held.has("KeyD") || held.has("ArrowRight");
      const up = held.has("KeyW") || held.has("ArrowUp");
      const down = held.has("KeyS") || held.has("ArrowDown");

      const x = Number(right) - Number(left);
      const y = Number(down) - Number(up);
      const length = Math.hypot(x, y);

      return length ? { x: x / length, y: y / length } : { x: 0, y: 0 };
    },

    sprintHeld() {
      return held.has("ShiftLeft") || held.has("ShiftRight");
    },

    pointer() {
      return { x: pointerX, y: pointerY };
    },

    takeActions() {
      const result = actions;
      actions = 0;
      return result;
    },

    destroy() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      canvas.removeEventListener("pointermove", updatePointer);
      canvas.removeEventListener("pointerdown", onPointerDown);
      held.clear();
      actions = 0;
    }
  };
}
