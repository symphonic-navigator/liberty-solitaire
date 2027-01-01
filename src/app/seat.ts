const NAME = 'liberty-solitaire/seat'

/** There is one seat for all windows of the game. Who sits plays; a closed or crashed window frees it by itself. */
export class Seat {
  private stand: (() => void) | undefined

  /** `lost`: another window took the seat. */
  constructor(private readonly lost: () => void) {}

  /** Takes the seat, from another window only if `firmly`. False if that one keeps it. */
  take(firmly: boolean): Promise<boolean> {
    return new Promise((answer) => {
      // A window that sits already would only take the seat from itself.
      if (this.stand) return answer(true)
      const sit = (lock: Lock | null) => {
        answer(!!lock)
        return lock ? new Promise<void>((stand) => (this.stand = stand)) : undefined
      }
      const left = () => {
        if (this.stand) {
          this.stand = undefined
          this.lost()
        } else answer(true) // No locks here. Then there is no guard, but there is a game.
      }
      try {
        navigator.locks.request(NAME, firmly ? { steal: true } : { ifAvailable: true }, sit).catch(left)
      } catch {
        left()
      }
    })
  }
}
