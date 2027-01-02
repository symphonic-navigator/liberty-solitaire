import type { PageProps } from './Menu'
import { Choice } from './Choice'
import { SPEEDS } from '../motion'

export function Comfort({ game, state: { settings }, t }: PageProps) {
  const finger = matchMedia('(pointer: coarse)').matches
  return (
    <>
      <Choice title={t.moveBy} name={t.moveBy} value={settings.oneClick ?? finger} onChoose={(oneClick) => game.change({ oneClick })}
        options={[{ value: false, text: finger ? t.byDragFinger : t.byDrag }, { value: true, text: finger ? t.byTap : t.byClick }]} />
      <p className="text-sm">{finger ? t.tapNote : t.moveNote}</p>
      <Choice title={t.speed} name={t.speed} across={3} value={settings.speed} onChoose={(speed) => game.change({ speed })}
        options={SPEEDS.map((value) => ({ value, text: t.speeds[value] }))} />
      <Choice title={t.side} name={t.side} value={settings.leftHanded} onChoose={(leftHanded) => game.change({ leftHanded })}
        options={[{ value: false, text: t.rightHanded }, { value: true, text: t.leftHanded }]} />
      <Choice title={t.contrast} name={t.contrast} value={settings.highContrast} onChoose={(highContrast) => game.change({ highContrast })}
        options={[{ value: false, text: t.asSystem }, { value: true, text: t.highContrast }]} />
      <Choice title={t.counters} name={t.counters} value={settings.counters} onChoose={(counters) => game.change({ counters })}
        options={[{ value: false, text: t.hidden }, { value: true, text: t.visible }]} />
    </>
  )
}
