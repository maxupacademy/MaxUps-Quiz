# Pokémon MODE — NDS Skill VFX GIF Folder (`assets/vfx/`)

Place exported pixel-art skill GIF animations here using lowercase snake_case filenames matching the move name:

Examples:
- `thunderbolt.gif`
- `flamethrower.gif`
- `hydro_pump.gif`
- `shadow_ball.gif`
- `aura_sphere.gif`
- `razor_leaf.gif`
- `solar_beam.gif`
- `ice_beam.gif`
- `earthquake.gif`
- `psychic.gif`
- `ember.gif`
- `water_gun.gif`
- `vine_whip.gif`
- `dragon_breath.gif`
- `swords_dance.gif`

List each available GIF filename in manifest.json as a JSON array, for example ["hydro_pump.gif"].

The battle renderer checks the GIF manifest first. When there is no registered GIF or the image fails to load, it draws the Canvas timeline from showdown-anims.json. Timeline keys use lower-case letters and digits without separators. move-motion.js adds move-specific timing, trajectories and overlays. Unknown moves use a related family, status, type or style when available. CSS bursts are the last fallback.

When updating the effect library, update the service worker cache version. Keep the move-motion.js URL in index.html and sw.js in sync.
