export function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6D2B79F5) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RNG {
  constructor(seed) {
    this.next = mulberry32(seed);
  }

  range(a, b) {
    return a + this.next() * (b - a);
  }

  int(a, b) {
    return a + Math.floor(this.next() * (b - a + 1));
  }

  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
}
