# Cory AI · LivLiv avatar

The public avatar package is stored at `assets/livliv/1215-1074c5.livliv`.

## Expressions and reactions

The exported model currently registers one artwork expression: `smile`. Cory AI uses the documented LivLiv Player facial parameters (`browLY`, `browRY`, `eyeLOpen`, `eyeROpen`, `eyeBallX`, `angleZ`, and `smile`) through a player driver to animate additional conversational reactions:

- happy: smile and relaxed raised brows
- surprised: raised brows and widened eyes, with a hop
- shy: side glance and head tilt
- sad: lowered brows and softened eyes
- angry: lowered brows and a shake
- curious: side glance and head tilt

These are procedural facial poses, not additional artwork expressions or newly drawn textures. The model's original `Smile` artwork remains unchanged.

## Player

The site uses `@livliv-dev/player@0.7.2`. The avatar package is served from this repository rather than loaded from a LivLiv API endpoint.
