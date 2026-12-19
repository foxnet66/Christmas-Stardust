export class Quality {
  tier: number
  private total = 0
  private samples = 0
  private fast = 0
  private slow = 0
  private wait = 2
  constructor(
    public mobile: boolean,
    lowPower: boolean,
  ) {
    this.tier = lowPower ? 0 : mobile ? 1 : 2
  }
  // Hysteresis avoids oscillating between two render-target sizes.
  sample(seconds: number) {
    if (seconds <= 0) return false
    seconds = Math.min(seconds, 0.5)
    if (this.wait > 0) {
      this.wait -= seconds
      return false
    }
    this.total += seconds
    this.samples++
    if (this.total < 1.1) return false
    const fps = this.samples / this.total
    this.fast = fps > (this.mobile ? 50 : 57) ? this.fast + 1 : 0
    this.slow = fps < (this.mobile ? 27 : 43) ? this.slow + 1 : 0
    this.samples = this.total = 0
    if ((this.slow >= 2 && this.tier > 0) || (this.fast >= 7 && this.tier < 2)) {
      this.tier += this.slow >= 2 ? -1 : 1
      this.wait = 4
      this.fast = this.slow = 0
      return true
    }
    return false
  }
}
