# How abilities look in The Red Centuries

One file a lane (`top`, `jungle`, `middle`, `bottom`, `support`), one for the items, one for what everybody uses (`shared`). Each exports two lists:

- `effects`: what is drawn, by name. Names begin with the hero: `aldrec:keelcut`, an item's with `item:`.
- `spells`: which effects an ability or a state plays and when, by the ability's or the state's id.

`index.ts` puts them together. Write only in your own file. What has no look there gets one from `fallback.ts` by what it does (a bolt, a circle, a cone, a rush, on oneself), so nothing is ever a bare rectangle; what you write takes its place.

```ts
effects['aldrec:keelcut'] = once(...sweep(of, 4.2, 2.8), ...after(0.12, fan(of, 4.2, 2.8, 0.5)))
spells.keelcut = spell(of.body, SLICE, { winds: 'aldrec:gather', cast: 'aldrec:keelcut', hits: 'aldrec:cut' })
spells['rc.drowning'] = wears(of.body, 'aldrec:drowning', 'aldrec:letgo')
```

## When an effect is played

All in `Options` (`style.ts`), all turned the way the ability is aimed (+z is ahead). `winds` in the hand and `stirs` round the feet while it is cast; `cast` as it goes off; `flies` on what it sends, `flies2` on what the game sends later in its name (a wave on its way back); `strike` where that arrives; `hits` on each one it hurts; `tie` and `line` between two; `rushes` and `lands` for a dash; `zone`, `over`, `waits` for ground that lasts or is about to burst; `worn`, `gone`, `bond` for states, and `faces` on each of the two of a bond, turned to the other. `quiet`: its ground is not marked. The marks on the ground (the aim, the warning, a zone's edge) are made from the ability itself: do not draw them.

## The parts

`parts.ts`, over the folk's (`packages/folk/src/effects/parts.ts`, all exported from it too). Colours: `PALETTES.<hero>` from `colors.ts`.

- Blows: `sweep`, `fan`, `stab`, `clawed`, `impact`, `slashed`, `dusted`, `shock`, `flare`, `sparks`
- Along the ground: `surge`, `furrowed`. Between two: `beam`, `tied`. In the air: `missile`
- Bits: `motes`, `moting`, `feathers`, `shards`, `drops`
- On somebody: `dome`, `closes`, `breaks`, `halo`, `beams`, `stronger`, `over` (a sign above the head), `arrows`, `mends`
- Whole states: `st:stunned`, `silenced`, `feared`, `charmed`, `marked`, `slowed`, `chilled`, `hasted`, `rooted`, `chained`, `airborne`, `burning`, `poisoned`, `bleeding`, `wounded`, `exposed`, `shielded`, `hardened`, `stronger`, `magic`, `mending`, `unseen`, `untouchable`

Pictures: `own('<name>')` is the folk's, `mine('<name>')` this mode's. New ones are painted by `art/centuries/spell_pictures.py` (its head says how to run it).

## What is good enough

1. It can be told in a small picture whose ability it is and what it did. One strong shape, in the hero's own colour and material; the rest is small.
2. It has four moments: a wind-up, the main shape, what it does to whoever it hits, a fade. The main shape is there within a tenth of a second and gone within half of one, unless the ability lasts.
3. The area drawn is the area hit, to the cell. Take the numbers from `heroes/`.
4. Heroes stay readable: nothing opaque over them for longer than a blow, no wide white.
5. A state is seen on the biggest hero and does not hide the smallest. Effects on somebody are made for one 2.2 high and drawn up to 1.6 times that; those on the ground are as large as they say, and a hero's breast is at `BREAST` there. Bits that come off a body need `front: BEFORE`, or `before(…)`: a hero is wide, and hides them.
6. Painted bands and glows before clouds of bits. At most 250 particles and 2 lights; an ultimate 500 and 3.
7. Colours go through a tone curve that greys them: a main shape wants `hot(color, 1.3)` or more.

## Trying one

With the dev server running, from `apps/oathbone`:

```sh
node scripts/fx.mjs aldrec keelcut /tmp/fx              # six moments of it, in one picture, and what it cost
node scripts/fx.mjs aldrec all /tmp/fx 0.2,0.4,0.8      # all of the hero's, at these moments
WEAR=rc.drowning node scripts/fx.mjs aldrec x /tmp/fx   # a state, on the enemy
BY=enemy AGAINST=aldrec node scripts/fx.mjs tidesworn keelcut /tmp/fx   # as the other side sees it
AIM=1 AT=0.3 node scripts/fx.mjs aldrec keelcut /tmp/fx # the aim
SHOW=st:stunned,rc:crit node scripts/fx.mjs aldrec x /tmp/fx   # effects by name, one sheet
```

The head of the script has the rest (`ZOOM`, `SIZE`, `PRE`, `TWICE`, `RUN`). The page's clock stands still between the pictures, so they are exact.
