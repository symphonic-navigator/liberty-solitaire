import { LANGUAGE_NAMES, LANGUAGES } from '../languages'
import { Choice } from './Choice'
import type { PageProps } from './Menu'

export function SoundAndLanguage({ game, state: { settings }, t, sounds }: PageProps) {
  return (
    <>
      <label className="mb-1 block font-semibold" htmlFor="volume">{t.music}: {t.volume}</label>
      <input
        id="volume" type="range" min="0" max="100" className="mb-4 h-11 w-full accent-gold"
        value={settings.music ? Math.round(settings.volume * 100) : 0}
        onChange={(e) => game.change({ music: e.target.value !== '0', ...(e.target.value !== '0' && { volume: Number(e.target.value) / 100 }) })}
      />
      <label className="mb-1 block font-semibold" htmlFor="sounds">{t.sounds}: {t.volume}</label>
      <input
        id="sounds" type="range" min="0" max="100" className="h-11 w-full accent-gold"
        value={Math.round(settings.sounds * 100)}
        onChange={(e) => {
          const volume = Number(e.target.value) / 100
          game.change({ sounds: volume })
          // Heard at once, so that nobody has to guess.
          sounds.set(volume)
          sounds.play([{ sound: 'put' }])
        }}
      />
      <Choice title={t.language} name={t.language} across={3} value={settings.language} onChoose={(language) => game.change({ language })}
        options={[{ value: null, text: t.system }, ...LANGUAGES.map((value) => ({ value, text: LANGUAGE_NAMES[value] }))]} />
    </>
  )
}
