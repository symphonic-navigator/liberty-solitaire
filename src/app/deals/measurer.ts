import { kindOf } from '../games'
import type { Question } from './measure'

addEventListener('message', ({ data: { game, deal, mode } }: MessageEvent<Question>) => postMessage(kindOf(game).levelOf(deal, mode)))
