# Plan: sounds and more songs

Spec: [sounds and more songs](../specs/2027-01-01-sounds-more-songs.md). Each task starts with a failing test.

1. **Synth** (`src/app/sound/synth.ts`). Computes the samples of every sound. Tests: no clicks, no sound too loud, notes climb.
2. **Cues** (`src/app/sound/cues.ts`). From two states of the game to the sounds between them. Knows nothing of audio.
3. **Player** (`src/app/sound/player.ts`). Volume, versions, sounds that wait for the browser's permission, silence behind doors.
4. **Songs** (`src/app/songs.ts`, `jukebox.ts`). Five songs in random order, one loudness, each with its key and its end.
5. **Settings, table, doors, launch, menu**, five languages.
6. **Browser test** of a full game with sounds, loudness measured, README, notice, pull request.
