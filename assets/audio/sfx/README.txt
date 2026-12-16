NDS ROM WAV SFX Override Folder (Pokémon MODE v7)
=================================================
1. Copy or rename any .wav files you like from ChaosPurple_Assets/sfx/ into this folder using standard cue names:
   - launch.wav       (Move / Ball throw launch)
   - hit.wav          (Normal / Super hit impact)
   - crit.wav         (Critical hit impact)
   - faint.wav        (Pokemon fainted)
   - victory.wav      (Battle win / Level up)
   - heal.wav         (Potion / Pokemon Center / Buff)
   - ball_absorb.wav  (Pokemon absorbed into Pokeball)
   - ball_shake.wav   (Pokeball shake "ding")
   - ball_caught.wav  (Catch success chime)
   - ball_break.wav   (Pokemon broke out of ball)
   - wrong.wav        (Quiet incorrect-answer cue)

2. Add the filename (without .wav) to manifest.json, for example:
   ["launch", "hit", "crit", "ball_shake", "ball_caught", "wrong"]

3. Any cue not listed in manifest.json automatically falls back to the built-in Web Audio synthesizer with zero 404 errors.
