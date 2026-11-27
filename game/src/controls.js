// controls.js — the pilot's hands: keyboard in, intent out.
// One job: turn held keys into the flight model's input shape.
// Pitch convention: pulling (ArrowDown / S) is pitch -1, which the
// flight model reads as nose-up — a stick, not a yoke switch.

export function createControls() {
  const keys = new Set();
  let enabled = true;

  const down = (e) => {
    if (!enabled) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  };
  const up = (e) => keys.delete(e.code);
  const blur = () => keys.clear();
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);

  const held = (...codes) => codes.some((c) => keys.has(c));

  return {
    setEnabled(v) { enabled = v; if (!v) keys.clear(); },
    // One-shot queries for menu keys are read by main.js's own
    // listener; this is the continuous flight intent.
    intent() {
      let pitch = 0;
      if (held("ArrowDown", "KeyS")) pitch -= 1;
      if (held("ArrowUp", "KeyW")) pitch += 1;
      let roll = 0;
      if (held("ArrowLeft", "KeyA")) roll -= 1;
      if (held("ArrowRight", "KeyD")) roll += 1;
      let throttleDelta = 0;
      if (held("ShiftLeft", "ShiftRight", "KeyR")) throttleDelta += 0.55;
      if (held("ControlLeft", "KeyF")) throttleDelta -= 0.7;
      return { pitch, roll, throttleDelta };
    },
    held,
  };
}
