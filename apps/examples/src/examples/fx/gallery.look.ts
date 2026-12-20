/**
 * Every ready-made effect, on the client's side: the presets (`PRESET_FX`) and the links (`LINK_FX`) in a list, each
 * played on this screen alone with `client.fx.play`. How each is played follows what it is: a missile is flown at the
 * footman and lands with its `impact`, a trail is carried round him, a link reaches from him to the archer, the rest
 * play on him and follow him
 */
import type { FxHandle, GameClientApi } from '@v12-engine/client'
import { PRESET_FX } from '@v12-engine/client/common'
import { button, type ExampleLook, readout, select, slider, toggle } from '../../shell/look'
import { STAGE } from './gallery'
import { aim, everyFrame, idsOf } from './stage'
import { UNIT } from '../common/units'
import { linkNames } from '../common/drawn'

/** The links (`LINK_FX`), as the renderer drawing them has them (`../common/drawn.ts`) */
const LINK_FX = linkNames()

/** Every effect there is to play, in the order the docs list them: fire, smoke, explosions, earth, magic, water, blood, links */
const NAMES = [...Object.keys(PRESET_FX), ...Object.keys(LINK_FX)]

/** What the card has chosen, and what plays */
const chosen = { name: 'explosion', scale: 1, oneAtATime: true }
let playing: FxHandle[] = []
/** Missiles on their way: the effect, where it is, where it goes */
let flights: { handle: FxHandle; at: { x: number; y: number; z: number }; to: { x: number; y: number; z: number } }[] = []
/** Trails carried round the footman: the effect, and how long it has gone round */
let rounds: { handle: FxHandle; age: number }[] = []

/** Plays an effect the way it is made to be seen */
function play(client: GameClientApi, name: string): void {
	const [footman] = idsOf(client, UNIT.footman)
	const [archer] = idsOf(client, UNIT.archer)
	if (footman === undefined) return
	if (chosen.oneAtATime) stopAll()
	const def = client.fx.get(name)
	const tags = def?.tags ?? []
	const scale = chosen.scale
	const ground = (x: number, z: number) => client.session.terrain.heightAt(x, z)
	if (name in LINK_FX) {
		// drawn between two: from the footman toward the archer, both ends followed as they move
		// a link of a chain lasts its `time` (0.4 s): longer here, to be seen
		playing.push(client.fx.play(name, { on: footman, toward: archer, scale, ...(name === 'chain' && { params: { time: 1.5 } }) }))
	} else if (tags.includes('projectile')) {
		// a missile: flown from the thrower's spot at the footman, landing with what its `impact` knob names
		const { thrower, target } = STAGE
		const at = { x: thrower.x, y: ground(thrower.x, thrower.z) + 1.4, z: thrower.z }
		const handle = client.fx.play(name, { at, scale })
		flights.push({ handle, at, to: { x: target.x, y: ground(target.x, target.z) + 1.1, z: target.z } })
		playing.push(handle)
	} else if (tags.includes('trail')) {
		// left behind what moves: carried round the footman, so what it leaves shows
		const handle = client.fx.play(name, { at: { x: STAGE.target.x + 3, z: STAGE.target.z }, scale })
		rounds.push({ handle, age: 0 })
		playing.push(handle)
	} else {
		playing.push(client.fx.play(name, { on: footman, scale }))
	}
}

/** Stops every effect played here, letting what is alive of each fade */
function stopAll(): void {
	for (const handle of playing) handle.stop({ mode: 'fade', fade: 0.4 })
	playing = []
	flights = []
	rounds = []
}

/** Moves what flies and what goes round, a frame's worth */
function step(client: GameClientApi, dt: number): void {
	flights = flights.filter((flight) => {
		const { at, to, handle } = flight
		if (!handle.alive) return false
		const left = Math.hypot(to.x - at.x, to.y - at.y, to.z - at.z)
		const move = 14 * dt
		if (left <= move) {
			// landed: what it was carrying lets its trail finish, and its impact goes off where it struck
			handle.stop()
			const impact = handle.params.impact
			if (typeof impact === 'string' && impact)
				playing.push(
					client.fx.play(impact, { at: { x: to.x, z: to.z }, params: { size: Number(handle.params.impactSize ?? 1) }, scale: chosen.scale })
				)
			return false
		}
		at.x += ((to.x - at.x) / left) * move
		at.y += ((to.y - at.y) / left) * move
		at.z += ((to.z - at.z) / left) * move
		handle.move({ at: { ...at } })
		return true
	})
	rounds = rounds.filter((round) => {
		round.age += dt
		if (!round.handle.alive) return false
		if (round.age > 5) {
			round.handle.stop()
			return false
		}
		const angle = round.age * 1.4
		round.handle.move({ at: { x: STAGE.target.x + Math.cos(angle) * 3, z: STAGE.target.z + Math.sin(angle) * 3 } })
		return true
	})
}

/** Plays every effect in turn, one each `seconds`, until stopped */
let tour: number | undefined
function playAll(client: GameClientApi, seconds = 3): void {
	if (tour !== undefined) window.clearInterval(tour)
	let next = 0
	const one = () => {
		if (next >= NAMES.length) {
			window.clearInterval(tour)
			tour = undefined
			return
		}
		chosen.name = NAMES[next++]!
		play(client, chosen.name)
	}
	one()
	tour = window.setInterval(one, seconds * 1000)
}

export const galleryLook: ExampleLook = {
	controls: [
		select(
			'Effect',
			NAMES,
			chosen.name,
			(client, name) => {
				chosen.name = name
				play(client, name)
			},
			'One of the ready-made effects: choosing it plays it in the middle of the stage'
		),
		button('Play', (client) => play(client, chosen.name), 'Plays the chosen effect again'),
		button('Play them all', (client) => playAll(client), 'Every effect in turn, three seconds each'),
		button(
			'Stop',
			() => {
				if (tour !== undefined) window.clearInterval(tour)
				tour = undefined
				stopAll()
			},
			'Stops what plays: what is alive of it fades'
		),
		slider(
			'Scale',
			{ min: 0.25, max: 3, step: 0.05, value: chosen.scale },
			(_client, value) => (chosen.scale = value),
			'How big the next one plays (`FxPlay.scale`): press Play to see it'
		),
		toggle('One at a time', chosen.oneAtATime, (_client, on) => (chosen.oneAtATime = on), 'On: each play stops the one before; off, they pile up'),
		readout(
			'Playing',
			(client) => {
				const stats = client.fx.stats()
				return `${tour !== undefined ? chosen.name : playing.some((each) => each.alive) ? chosen.name : '–'} · ${stats.particles} particles, ${stats.lights} lights`
			},
			'What plays now, and how many particles and lights every effect on screen holds'
		)
	],
	ready: (client) => {
		aim(client, { x: 25, z: 24.5 }, 20, 0.62)
		const stop = everyFrame(client, (dt) => step(client, dt))
		// a first one, so the stage is not empty
		window.setTimeout(() => play(client, chosen.name), 300)
		return () => {
			stop()
			if (tour !== undefined) window.clearInterval(tour)
			tour = undefined
			stopAll()
		}
	}
}
