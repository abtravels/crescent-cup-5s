// Crescent Cup 5s — keyboard and mouse state.
// The game polls this object once per frame. Fresh key presses (pass,
// pause, restart, switch) are read by main.js through its own listener;
// this module only tracks what is currently held down.

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyX', 'KeyZ', 'Space', 'ShiftLeft', 'ShiftRight',
  'KeyP', 'KeyR', 'KeyM', 'KeyQ', 'Enter',
]);

export const input = {
  keys: new Set(),
  mouseX: 0,
  mouseY: 0,
  clicked: false,

  init(canvas) {
    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('mousemove', (e) => {
      this.mouseX = e.offsetX;
      this.mouseY = e.offsetY;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouseX = e.offsetX;
      this.mouseY = e.offsetY;
      this.clicked = true;
    });
  },

  isDown(code) {
    return this.keys.has(code);
  },

  // Returns true once per click, then clears the flag.
  takeClick() {
    const wasClicked = this.clicked;
    this.clicked = false;
    return wasClicked;
  },
};
