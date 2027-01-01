// Makes the sounds beside the game, so that no card ever stumbles over them.
import { render, type Sound } from './synth'

export interface Order { readonly sound: Sound; readonly version: number }
export interface Delivery extends Order { readonly samples: Float32Array<ArrayBuffer> }

addEventListener('message', ({ data }: MessageEvent<readonly Order[]>) => {
  for (const { sound, version } of data) {
    const samples = new Float32Array(render(sound, version))
    const delivery: Delivery = { sound, version, samples }
    postMessage(delivery, { transfer: [samples.buffer] })
  }
})
