export const input = {
  keys: new Set(),
  mouseX: 0,
  mouseY: 0,
  clicked: false,

  init(canvas) {
    const onKeyDown = (e) => this.keys.add(e.code);
    const onKeyUp = (e) => this.keys.delete(e.code);
    const onClick = (e) => {
      const rect = canvas.getBoundingClientRect();
      this.clicked = true;
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousedown', onClick);
  },

  isDown(code) {
    return this.keys.has(code);
  },

  takeClick() {
    const c = this.clicked;
    this.clicked = false;
    return c;
  },
};
