/**
 * What the game's films are made with. A film is worked out whole from its own clock, every frame: where each actor stands and which
 * moment of which clip it shows, where the camera is, how the picture is graded. Nothing in it remembers the frame before, so a film can
 * be started at any second (`/?opening&t=95`), slowed, or frozen, and looks the same.
 *
 * **Say what happens, and the kit shows all of it.** A film says who speaks, who strikes whom, who casts what at whom; the mouths, looks,
 * gestures, streaks, sparks, blood, sounds and falls come with it, each as whoever it is has them in the game. A clip that is only played
 * (`actor.play`) brings nothing but itself: for a blow or a spell always take `strike`, `cast` or `fight`.
 *
 * ```ts
 * export const gate: Cinematic = async (cut, params) => {
 * 	const film = makeFilm(cut, { seconds: 40, from: Number(params?.t ?? 0) })
 * 	quietSkip(film)
 * 	const [ashka, orsen, guards, raiders] = await Promise.all([
 * 		film.actor(looks.cinderhart.model as ModelDef, { at: { x: 40, z: 52 }, facing: 0, owner: ENEMY }), // the model says who she is
 * 		film.actor(looks.tidesworn.model as ModelDef, { at: { x: 40, z: 56 }, facing: Math.PI, owner: PLAYER }),
 * 		film.crowd(looks.shoalguard.model as ModelDef, scattered({ x: 44, z: 60 }, 8, 3, 7), { facing: Math.PI, owner: PLAYER }),
 * 		film.crowd(looks.shardrunner.model as ModelDef, scattered({ x: 44, z: 48 }, 8, 3, 9), { facing: 0, owner: ENEMY })
 * 	])
 * 	for (const who of [ashka, orsen, ...guards, ...raiders]) who.play(0, 'Idle_A', { loop: true, from: who.seed * 9 })
 *
 * 	// a conversation: each line as long as it takes to read, cut by what it gives back
 * 	const said = talk(film, 1, [
 * 		[ashka, 'You said the sea would never reach this gate.'],
 * 		[orsen, 'It never did. We carried it here.', { gesture: 'lookDown' }],
 * 		[ashka, 'Then carry it back!', { gesture: ['point', 'fist'], after: 0.1 }]
 * 	])
 * 	film.close(said[0][0], said[1][0], ashka, { past: orsen }) // her face, from the side she speaks to
 * 	film.close(said[1][0], said[2][0], orsen, { past: ashka, size: 'face' })
 * 	film.shot(said[2][0], 14, { x: 40, z: 54, h: 1.8, distance: 9, yaw: 80, pitch: 6, lens: 30 }, { of: [ashka, orsen], to: { distance: 7 } })
 *
 * 	// a fight, and a blow in slow motion: 15 is when it lands
 * 	film.fight(guards, raiders, 12, 30, { falls: [3, 6] })
 * 	film.pace([14.6, 16, 0.3])
 * 	film.strike(orsen, ashka, 15, { guard: true })
 * 	film.strike(ashka, orsen, 17.5, { heavy: true })
 *
 * 	// a spell: 21 is when it goes off
 * 	const wave = film.cast(orsen, 'highwater', ashka, 21, { kills: raiders.slice(0, 3) })
 * 	film.shot(14, wave.begins, { x: 40, z: 54, h: 1.5, distance: 8, yaw: 90, pitch: 5, lens: 34 }, { of: [ashka, orsen], handheld: 0.2 })
 * 	film.shot(wave.begins, 30, { on: orsen, h: 1.6, distance: 12, yaw: 200, pitch: 12, lens: 34 })
 *
 * 	film.grade(8, { saturation: 0.5, exposure: 0.9 }, 2)
 * 	film.fade(38, 40, 0, 1)
 * 	await film.warm([0, 14]) // behind black, a few frames of each place it cuts to: no cut waits for its ground or its people
 * 	await film.play()
 * }
 * ```
 *
 * **Two clocks.** The *film's* seconds are what the audience sits through: shots, lines, music, and everything asked of the film (`film.…`,
 * `line`, `talk`, `sound`, `title`). The *world's* seconds are what the actors live through: everything asked of an actor (`actor.walk`, `play`,
 * `face`, `lift`). `film.pace` (or `film.sync`) ties the two together, and that is all slow motion is, and a blow's hit-stop too (the world
 * standing still for a few frames). `film.world(second of the film)` is the world's second, `film.filmed(world)` the other way. Say `pace`
 * before what is timed by it. A film with no slow motion has one clock.
 *
 * **Speech** (`line`, `talk`). Who speaks is an actor, or a speaker's id: then whoever in the film is of that type; nobody, and it is a voice from
 * outside the picture. By itself: the mouth goes with the words; the speaker looks at whom they name, else at who spoke before, and turns if
 * their back is to them; the hands do what goes with the words; the others look round, some nod, one shouted at draws back. Say otherwise
 * in `LineHow`: `to`, `gesture` (one or several, `false` for none), `loud`, `unheard`, `seconds`, `after`. Gestures: `point`, `openHand`,
 * `bothHands`, `fist`, `stop`, `waveAway`, `ownBreast`, `shrug`, `shakeHead`, `nod`, `leanIn`, `lookDown`, `lookAway`; or any clip of
 * acting by its name without `Talk_`. The mouth goes over any clip: they speak kneeling, dying, carrying somebody. A line of 20 words takes about
 * 7.5 s: two short lines are better than a long one, and a cut on who hears it better than a third second of who says it.
 *
 * **Acting.** Any clip of the model can be named in `actor.play(at, clip, how)`, several for the first it has: `['Kneel_Down', 'Hit_A']`.
 * `then` is what they go on with, over and over. The clips made for films (kneeling, begging, carrying a body; all of them in `packages/folk/art/ACTING.md`)
 * come with the model `acting('tidesworn')`, most of them for empty hands: `acting('tidesworn', { armed: false })`. Who holds nothing rests in
 * `Free_Idle` by itself, and every walk of theirs goes as fast as its feet do: `walk(3, [there], { clip: 'Refugee_Walk_1' })`. Two who touch each other stand
 * as `beside` says, and a hero and a villager are drawn nearer in size for that shot: `evened('cinderhart', 'salt_villager_1')` gives the `scale` of
 * each, for `film.actor` and for `beside`. Who was killed (`strike` with `kill`, `fight`'s `falls`) stays down whatever is written for later.
 *
 * **Blows** (`film.strike`): the second it *lands*; the swing begins as long before as its clip needs, a shot as long as it flies. Stand them
 * as far apart as they reach (`reachOf(who, whom)`). **Spells** (`film.cast`): an ability's id from `packages/folk` (`heroes.ts`, `races.ts`,
 * `dreadmarrow.ts`), the second it *goes off*; it hits the foes in its way. **Crowds** (`film.fight`): they run to each other,
 * strike in their own time, and fall as told; have them stand 6 to 10 m apart at its beginning. Owners matter: foes are those of another one.
 *
 * **Nothing stands before a face.** For each shot the kit takes out of the picture what is between its camera and the people it is of, from its first
 * frame to its last: trees, scenery, buildings, high grass, the game's units, others of the film, also who stands beside the picture and holds a hammer
 * into it. Whom it is of: who it is `on`, `of: […]`, who speaks in
 * it, else who stands where it looks. `keep: […]` lets a shoulder stay at the edge; `of: []` leaves everything, for a picture of the land.
 * `film.close(from, until, who, { past, size })` finds the place of a close shot by itself. `film.without(from, until, things)` has scenery of the
 * map gone for a span of the film, over all its shots: a gate whose place an actor takes, to open.
 *
 * **The set** (`dress`): every shot near somebody is lit for itself (a key light, and a stronger one from behind that draws their edges), sharp on them
 * and soft behind, held by a hand, with something in the air: `dress(film, { key: '#ffd0a0', rim: '#9fb8ff', air: 'spray' })`, once for each place.
 *
 * **Check it** before you call it done: `node scripts/film-check.mjs <film>` from `apps/oathbone` plays it, says of each shot what is wrong
 * (seconds no shot is there for; somebody out of the frame, or behind a hill; a mouth nobody sees; an attack that is only a clip), and leaves a sheet of pictures. Then look at it.
 *
 * Angles here are in degrees (a camera's yaw and pitch; an actor's facing is the engine's radians as the maps have them), places in
 * cells, `h` metres over the ground. A camera with `yaw` 0 looks north (up the map, +z), so it sees the face of who faces π.
 *
 * In `kit/`: the film itself (`film.ts`), who is in it (`actor.ts`, `looks.ts`), what they say and how (`talk.ts`, `words.ts`, `acting.ts`), what they
 * do to each other (`strikes.ts`, `melee.ts`, `casts.ts`, `effects.ts`), what stands in the way (`sight.ts`), how it is lit and seen (`set.ts`), what lies loose and is kicked (`loose.ts`, `tumble.ts`), the small things beside (`things.ts`)
 */
export { Actor, type ClipPlay } from './kit/actor'
export { GESTURES, type Regard } from './kit/acting'
export type { CastHow } from './kit/casts'
export { Film, type Grade, makeFilm, type ShotLook, type View } from './kit/film'
export { Loose, LooseActor, type LooseKind, type LooseThing, type Push, type Pusher } from './kit/loose'
export type { Fight } from './kit/melee'
export { hurt, reachOf, type StrikeHow, swingsOf } from './kit/strikes'
export { type Air, type Dress, dress } from './kit/set'
export { chance, type Ease, scattered } from './kit/sums'
export { type Line, line, type LineHow, talk } from './kit/talk'
export { blow, quietSkip, sound, title } from './kit/things'
export { readingTime } from './kit/words'
