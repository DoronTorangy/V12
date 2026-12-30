/**
 * How kingdoms fall, as it is seen and heard (`game/lib/fall.ts` is what happens): the smoke and the flames of each house for as long as it
 * burns, the dust, the crash and the shake as it comes down, the smoke of what is left, the alarm bell, and the short look the camera
 * takes at the great ones.
 *
 * A whole district burns at once here, so the nearest to the view have all of it (flames, sparks, a light of their own) and those off the
 * screen only their smoke, or nothing. The camera's look is never the player's to fight with: it goes only to what is out of sight, comes
 * back within some five seconds, and ends the moment a key or a button is pressed
 */
import type { FxHandle, GameClientApi, GameFramePhase, LightHandle, SoundLoop } from '@v12-engine/client'
import { bellTolls, fallNow, type FallStep, fallStep } from '../game/lib/fall'

/** Seconds between two sortings of the fires by how near they are */
const EVERY = 0.4
/** How many burn with flames and sparks, and how far from the view; past that they smoke, and past `smoke` they do not */
const FULL = { most: 18, reach: 55, smoke: 90 }
/** Seconds until one that was ended for the budget (`FxBudget`: a battle has its own) is lit again */
const AGAIN = 5
const LIGHTS = 8
/** Seconds a ruin smokes, at least and at most, and how many do at once */
const SMOULDERS = { from: 50, to: 130, most: 24 }
/** From how high on something is great */
const GREAT = 9
const BELL = { reach: 260, volume: 0.9 }
const LOOK = { far: 17, there: 0.9, before: 1.2, stays: 1.4, back: 1.1 }

interface Fire {
	step: FallStep
	kind: 'smokes' | 'burns' | 'ruin'
	until: number
	fx?: FxHandle
	full?: boolean
	/** When it was last lit */
	lit?: number
	/** A ruin with a low fire left in it: of what burned as it fell */
	embers?: boolean
}

const volumeOf = ([wide, high, deep]: readonly number[]) => Math.min(1, 0.45 + (wide * high * deep) / 500)

class Fallen {
	private readonly fires = new Map<number, Fire>()
	/** What burned as it began to fall */
	private readonly burned = new Set<number>()
	private readonly lights: { light: LightHandle; of?: number }[] = []
	private readonly loops: SoundLoop[] = []
	private clock = 0
	private since = 0
	/** The camera is away, looking: from where, until when, and whether it is on its way home */
	private look?: { from: { x: number; z: number }; to: { x: number; z: number }; begins: number; until: number; gone: boolean }

	private warmed = false

	constructor(private readonly client: GameClientApi) {
		client.on(fallStep, (step) => this.take(step))
		client.on(fallNow, ({ steps }) => steps.forEach((step) => this.stand(step, step.step === 'burning' ? 'burns' : 'smokes')))
		client.on(bellTolls, ({ x, z, last }) => {
			const { sounds, camera } = client
			// (a bell is heard over the whole country: from its side, never out of hearing)
			const [dx, dz] = [x - camera.focus.x, z - camera.focus.z]
			const far = Math.hypot(dx, dz)
			const near = Math.min(1, 24 / Math.max(far, 1))
			const at = { x: camera.focus.x + dx * near, z: camera.focus.z + dz * near }
			sounds.play(last ? 'bell-falls' : 'town-bell', at, BELL.volume * Math.max(0.3, 1 - far / BELL.reach))
		})
	}

	/** The player did something: the view is theirs */
	touched(): void {
		if (this.look?.gone) this.home(0.35)
	}

	/**
	 * Has the fire's pictures read as the game begins: read when the first house burns, they come a while after its
	 * smoke. (Played where the camera looks, as what is out of sight is not made, and stopped before anything of it is there)
	 */
	private warm(): void {
		const { fx, camera } = this.client
		this.warmed = true
		for (const name of ['house-burns', 'ruin-smokes'])
			fx.play(name, { at: { x: camera.focus.x, z: camera.focus.z }, params: { wide: 1, high: 1, deep: 1 } }).stop()
	}

	frame(dt: number): void {
		if (!this.warmed) this.warm()
		this.clock += dt
		this.since += dt
		this.watch()
		if (this.since < EVERY) return
		this.since = 0
		this.sort()
	}

	private stand(step: FallStep, kind: Fire['kind'], lasts = Infinity, embers = true): void {
		const had = this.fires.get(step.id)
		if (had?.kind === kind) return
		had?.fx?.stop({ fade: 0.6 })
		this.fires.set(step.id, { step, kind, until: this.clock + lasts, embers })
		// at once, not at the next sorting: what is seen to break is seen to smoke
		this.since = EVERY
	}

	private take(step: FallStep): void {
		const { client } = this
		const { x, z, size, id } = step
		const at = { x, z }
		const loud = volumeOf(size)
		const great = size[1] >= GREAT
		const params = { wide: size[0], high: size[1], deep: size[2] }
		switch (step.step) {
			case 'cracked':
				client.sounds.play('house-cracks', at, loud)
				return this.stand(step, 'smokes')
			case 'burning':
				client.sounds.play('house-cracks', at, loud)
				return this.stand(step, 'burns')
			case 'groans':
				client.sounds.play(great ? 'great-groans' : 'house-cracks', at, loud)
				client.camera.shake(x, z, great ? 0.22 : 0.08)
				if (step.look) this.turnTo(step)
				return
			case 'falling': {
				const burned = this.fires.get(id)
				burned?.fx?.stop({ fade: 0.8 })
				this.fires.delete(id)
				if (burned?.kind === 'burns') this.burned.add(id)
				client.sounds.play(step.how === 'slide' ? 'great-slides' : great ? 'great-falls' : 'house-falls', at, great ? 1 : loud)
				client.fx.play('house-dust', { at, rotation: step.yaw, params: { ...params, sparks: burned?.kind === 'burns' }, overFog: false })
				this.splash(step)
				client.camera.shake(x, z, great ? 0.7 : 0.26)
				return
			}
			case 'down': {
				// what topples strikes the ground where it falls, not where it stood
				if (step.how === 'topple' && step.to) {
					const [dx, dz] = [step.to.x - x, step.to.z - z]
					const far = Math.max(Math.hypot(dx, dz), 0.1)
					for (const share of [0.35, 0.75]) {
						const spot = { x: x + (dx / far) * size[1] * share, z: z + (dz / far) * size[1] * share }
						client.fx.play('house-dust', { at: spot, params: { wide: size[0], deep: size[2], high: size[1] * 0.4, sparks: false } })
					}
					client.camera.shake(x, z, great ? 1 : 0.3)
				}
				if (step.how === 'slide' || step.how === 'sink') return
				// what burned smokes for long; of the rest the dust settles
				const burned = this.burned.delete(id)
				this.stand(step, 'ruin', burned ? SMOULDERS.from + ((id * 37) % (SMOULDERS.to - SMOULDERS.from)) : 7, burned)
			}
		}
	}

	/** What goes into the water throws it up: where it slides to a while after it goes, where it sinks at once */
	private splash({ x, z, yaw, size, how, to }: FallStep): void {
		if (how !== 'slide' && how !== 'sink') return
		const { terrain } = this.client.session
		let at = { x, z }
		if (how === 'slide' && to) {
			const share = Math.min(1, size[0] / Math.max(Math.hypot(to.x - x, to.z - z), 0.1))
			at = { x: x + (to.x - x) * share, z: z + (to.z - z) * share }
		}
		if (!terrain.water[Math.floor(at.z) * terrain.width + Math.floor(at.x)]) return
		const params = { wide: size[0], high: size[1], deep: size[2], wait: how === 'slide' ? 1.1 : 0.2 }
		this.client.fx.play('house-splash', { at, rotation: yaw, params, overFog: false })
	}

	/** Which have all of it, which only smoke, which are too far to be seen at all; the lights and the roar of the nearest */
	private sort(): void {
		const { client, fires } = this
		const { focus } = client.camera
		for (const [id, fire] of fires)
			if (this.clock > fire.until) {
				fire.fx?.stop({ fade: 3 })
				fires.delete(id)
			}
		const near = [...fires.values()]
			.map((fire) => ({ fire, far: Math.hypot(fire.step.x - focus.x, fire.step.z - focus.z) }))
			.sort((a, b) => a.far - b.far)
		let burning = 0
		let ruins = 0
		for (const { fire, far } of near) {
			const { step, kind } = fire
			// (what has it keeps it a little further off than what has not: no fire blinks at the edge)
			const slack = fire.fx ? 1.15 : 1
			const seen = far < FULL.smoke * slack && (kind !== 'ruin' || ruins++ < SMOULDERS.most)
			const full = kind === 'burns' && far < FULL.reach * (fire.full ? 1.15 : 1) && burning++ < FULL.most
			if (seen && fire.fx && fire.full === full && (fire.fx.alive || this.clock < (fire.lit ?? 0) + AGAIN)) continue
			if (!seen && !fire.fx) continue
			fire.lit = this.clock
			fire.fx?.stop({ fade: 0.8 })
			fire.full = full
			const params = {
				wide: step.size[0],
				high: step.size[1],
				deep: step.size[2],
				...(kind === 'burns' && { flames: full, side: step.id & 1 ? 1 : -1, off: ((step.id * 7) % 11) / 10 }),
				...(kind === 'ruin' && { fire: fire.embers })
			}
			const name = { smokes: 'house-smokes', burns: 'house-burns', ruin: 'ruin-smokes' }[kind]
			fire.fx = seen ? client.fx.play(name, { at: { x: step.x, z: step.z }, rotation: step.yaw, params }) : undefined
		}
		const flames = near.filter(({ fire }) => fire.kind === 'burns')
		this.shine(flames.slice(0, LIGHTS).flatMap(({ fire, far }) => (far < 45 ? [fire.step] : [])))
		// the two nearest are heard as fires, the rest as one far roar
		const roar = flames.reduce((sum, { far }) => sum + Math.max(0, 1 - far / 42) ** 2, 0)
		if (!this.loops.length && roar > 0) this.loops.push(client.sounds.loop('house-burns', 'effects'))
		this.loops[0]?.volume(Math.min(0.9, roar * 0.55))
	}

	private shine(steps: FallStep[]): void {
		const wanted = new Set(steps.map(({ id }) => id))
		for (const lamp of this.lights)
			if (lamp.of !== undefined && !wanted.has(lamp.of)) {
				lamp.of = undefined
				lamp.light.set({ on: false })
			}
		for (const { id, x, z, yaw, size } of steps) {
			if (this.lights.some(({ of }) => of === id)) continue
			// (before its door, not in it: so its own front, the street and the walls across are lit by it)
			const out = size[2] / 2 + 1.4
			const def = { x: x + Math.sin(yaw) * out, z: z + Math.cos(yaw) * out, y: size[1] * 0.6, range: 10 + size[1], on: true }
			const free = this.lights.find(({ of }) => of === undefined)
			if (free) {
				free.of = id
				free.light.set(def)
			} else {
				const light = this.client.lights.add({ ...def, color: [1, 0.5, 0.18], intensity: 2.3, when: 'always', flicker: { amount: 0.35, speed: 1.4 } })
				this.lights.push({ light, of: id })
			}
		}
	}

	// ---- the camera's look

	private turnTo({ x, z, lasts = 3 }: FallStep): void {
		const { camera } = this.client
		if (this.look || this.client.ui.cinematic() || Math.hypot(x - camera.focus.x, z - camera.focus.z) < LOOK.far) return
		const begins = this.clock + Math.max(0, lasts - LOOK.before - LOOK.there)
		this.look = { from: { ...camera.focus }, to: { x, z }, begins, until: begins + LOOK.there + LOOK.before + LOOK.stays + 1.2, gone: false }
	}

	private watch(): void {
		const { look } = this
		if (!look) return
		const { camera, ui } = this.client
		if (ui.cinematic()) return void (this.look = undefined)
		if (!look.gone && this.clock >= look.begins) {
			look.from = { x: camera.focus.x, z: camera.focus.z }
			look.gone = true
			camera.panTo(look.to, LOOK.there, 'inOutCubic')
		} else if (look.gone && this.clock >= look.until) this.home(LOOK.back)
		// (scrolled away by the player: theirs from here on)
		else if (look.gone && !camera.panning && Math.hypot(camera.focus.x - look.to.x, camera.focus.z - look.to.z) > 6) this.look = undefined
	}

	private home(seconds: number): void {
		const { look } = this
		this.look = undefined
		if (look) this.client.camera.panTo(look.from, seconds, 'inOutCubic')
	}
}

export function fallenPhase(): GameFramePhase {
	const playing = new WeakMap<GameClientApi, Fallen>()
	let now: Fallen | undefined
	for (const touch of ['keydown', 'pointerdown', 'wheel']) window.addEventListener(touch, () => now?.touched(), { passive: true })
	return {
		name: 'fallen',
		run({ dt }, client) {
			let fallen = playing.get(client)
			if (!fallen) playing.set(client, (fallen = new Fallen(client)))
			now = fallen
			fallen.frame(dt)
		}
	}
}
