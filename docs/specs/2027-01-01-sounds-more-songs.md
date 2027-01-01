# Sounds and more songs

Status: **approved by Chris, 2027-01-01.**

Marks: **[D]** decided by Chris, **[P]** proposed by Lyra in the notes, **[C]** Claude's call in this spec. All but [D] is open to
change. Builds on [music and lift doors](2027-01-01-music-doors-lost-games.md).

## Why

The cards are silent, and two songs in turns wear thin within an evening. Afterwards **every card should feel like a thing in your hand, and
building the towers should be audible.** It would be a failure if the sounds got on anybody's nerves after the third game. So they are
short, quiet and never quite the same twice.

## What you hear

| When | Sound |
|---|---|
| a card is picked up | a light tick |
| a card is put down, or flies back | a soft, dry snap; a run ripples, card by card |
| drawing; turning the stock over | a slide; a riffle |
| a face-down card turns over | a crisp flip |
| dealing | 28 quiet ticks, one for each card, in time with the picture |
| **a card goes to its foundation** | **a synth note, higher with each floor of the tower** |
| a tower is complete | a full chord |
| undo, redo | the card sounds, quieter, without notes |
| a hint; no hint in sight | two small bell tones; one muted one |
| the game is lost | a low hum winds down while the windows go dark |
| the lift doors | the bell when the needle arrives, then the doors roll; they also roll when they close |
| the launch | a deep rumble for each tower that ignites, quieter while Four Towers plays |

All of this is [C].

- **The towers play music.** Each house has its own tone colour. The notes come from a scale of five that never quarrel (F, G, A,
  C, D), moved into the key of the song that is playing: measured, the songs lie in different keys. When auto-resolve speeds up, they
  run together into a sequencer arpeggio, in the vein of Tangerine Dream.
- **Silent on purpose:** moving the cursor, buttons, menus. Putting a card where it doesn't fit brings no buzzer.
- Sounds never tell more than the picture does.

## Three more songs

They play during the game, in the style decided in the notes: 1920s jazz and sequencers, equally loud. [D for the style] Each brings a mood and
lead instruments that the first ones don't have. Names and ideas are [C]:

| Song | Mood | Tempo | Leads |
|---|---|---|---|
| Night Mail to Saturn | mysterious, on the move | 118 | violin, celesta, sequencer like wheels on rails |
| Mezzanine Moon | calm, warm, late | 88 | tenor saxophone, Mellotron strings |
| Comet Club | cheeky, dancing | 126 | banjo, clarinet, hot trumpet, Moog bass |

- I make **two takes of each**, and Chris picks by ear. That costs about 10,800 credits; about 139,000 are left until mid-January.
- First Flight still opens the evening. After that all five come in random order, and none returns before the others have played. [P for the
  random order] That is about ten minutes without a repeat, instead of four.
- All are brought to the same loudness, only Four Towers stays a little louder for the launch. Each passes into the next as today.
- A song is loaded only shortly before its turn, so the game starts no slower than now.

## Settings

```
  Music: Volume    [=========o------]
  Sounds: Volume   [======o---------]
```

- Two separate volumes, and each at 0 is off. [P] The note button and M still switch the music only. [C]
- Sounds are on from the start, except for players who have switched the music off: they wanted quiet and get it. [C]
- Sounds stop where the music stops: in a hidden window, and when another window plays. They work with the music off. [C]

## Ways to make the sounds

| | For | Against |
|---|---|---|
| **Made by code, like the cards** (chosen) [C] | under MPL like the rest; nothing to download; every sound slightly different; the synth notes are real synthesis | the card sounds take the most work to sound like paper |
| ElevenLabs Sound Effects | quick, natural; next to no credits | its [terms](https://elevenlabs.io/sound-effects-terms) (18.12.2026) forbid offering sounds "as isolated audio files" or sublicensing them alone. Files in a public repository come close to that. They would need their own notice, and an answer from ElevenLabs first |
| Free recordings (CC0) | real cards | sounds like many other games; can't follow the towers |

If the card sounds made by code don't convince Chris, free recordings replace just those.

Inside, one part decides which sounds a change of the table calls for, and knows nothing of audio. Another makes and plays them. So the first
can be tested without a loudspeaker. No new library.

## In this order

1. **A private listening page** with all sounds and the six takes. I can measure sounds, but not hear them, so Chris's ear decides here.
2. Build what he picked into the game, with a private preview.
3. Merging, and replacing the public artifact, need his yes.

## Done when

1. Tests first: each kind of move calls for the right sounds, and undo for no notes; in the order of songs none comes back too early.
2. The recorded full game runs in a browser with sounds on, without errors, and as smoothly as before.
3. With sounds at 0 nothing is played; a hidden or closed window is silent. Old settings are kept.
4. Loudness measured: no sound is louder than the music at the same setting, and quick series of sounds don't distort.
5. Texts in all five languages; README and the notice for the music are up to date.

## Not in this round

Rumble, sounds to choose from, a list of songs to pick from, a soundtrack download.
