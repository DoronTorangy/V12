/**
 * Missiles called down from the sky onto a spot, one after the other (the client's `spells/barrage.ts`): the spot
 * marked while they are on their way, each dropping on a trail of fire and smoke, a blast that shakes the view where
 * it comes down; a great one raises a column of smoke, sets off more blasts round it and leaves the ground burning
 * (the effects' `burning-ground`)
 */
import { PRESET_FX } from '#client/client/fx/presets'
import type { FxHandle } from '#client/client/fx/types'
import type { Rgb } from '#client/client/spells/types'
import type { KitCopy, KitPaint, KitPlace } from '../../kit/draw'
import { box, cylinder, torus } from '../../kit/shapes'
import { type LiteSpellContext, type LiteSpellStyle, placed } from '../context'

interface BarrageLook {
	hits: readonly number[]
	power?: readonly number[]
	scatter?: number
	flight?: number
	falls?: number
	radius?: number
	tint?: Rgb
	burst?: number
	burns?: number
}

const rgbHex = (color: Rgb): string =>
	`#${color
		.map((part) =>
			Math.round(Math.min(1, Math.max(0, part)) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`

const BODY: Rgb = [0.34, 0.36, 0.38]
const NOSE: Rgb = [0.6, 0.12, 0.1]
const SMOKE: Rgb = [0.3, 0.29, 0.28]
const FLAME: Rgb = [1, 0.72, 0.25]
const WHITE_HOT: Rgb = [1, 0.95, 0.8]
const GRACE = 0.5
const NEAR = 1
const GREAT = 1.5
const AFTERSHOCKS = 6
const AFTERSHOCK_TIME = 0.9
const RIM = 0.9

/** The missile's body, its three fins and its nose, pointing along z */
const BODY_SHAPE = () => placed(cylinder({ height: 1.7, diameter: 0.32, tessellation: 10 }), { pitch: Math.PI / 2 })
const FIN_SHAPE = (i: number) => () => {
	const angle = (i / 3) * Math.PI * 2
	return placed(box({ width: 0.04, height: 0.5, depth: 0.45 }), { x: Math.sin(angle) * 0.26, y: Math.cos(angle) * 0.26, z: -0.65, roll: -angle })
}
const NOSE_SHAPE = () => placed(cylinder({ height: 0.5, diameterBottom: 0.32, diameterTop: 0, tessellation: 10 }), { pitch: Math.PI / 2, z: 1.1 })

interface Rocket {
	from: number
	lands: number
	/** Its body, its nose and its fins */
	pieces?: KitCopy[]
	trail?: FxHandle
	/** Where it is: what its trail comes from */
	at: { x: number; y: number; z: number }
	start: { x: number; y: number; z: number }
	end: { x: number; y: number; z: number }
	scale: number
	yaw: number
	pitch: number
}

interface Barrage {
	ability: string
	x: number
	z: number
	age: number
	lasts: number
	blasts: number
	radius: number
	look: BarrageLook
	rim: KitCopy
	rockets: Rocket[]
}

interface Fire {
	burning: FxHandle
	left: number
}

interface Aftershock {
	x: number
	z: number
	left: number
	power: number
	radius: number
	color: Rgb
	tint: Rgb
	count: number
}

export function barrage(context: LiteSpellContext): LiteSpellStyle {
	const { terrain } = context
	const sparks = context.sparks()
	const barrages: Barrage[] = []
	const fires: Fire[] = []
	const aftershocks: Aftershock[] = []
	const place: KitPlace = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: 1 }
	const fade: KitPaint = { alpha: 1 }

	const lookOf = (options: unknown): BarrageLook => ({ hits: [1], ...(options as Partial<BarrageLook>) })

	const launch = (rocket: Rocket, look: BarrageLook, power: number): void => {
		rocket.scale = 1.1 + power * 0.4
		rocket.at.x = rocket.start.x
		rocket.at.y = rocket.start.y
		rocket.at.z = rocket.start.z
		// looking at where it lands (Babylon's `lookAt`: its z that way)
		const dx = rocket.end.x - rocket.start.x
		const dy = rocket.end.y - rocket.start.y
		const dz = rocket.end.z - rocket.start.z
		rocket.yaw = Math.atan2(dx, dz)
		rocket.pitch = -Math.atan2(dy, Math.hypot(dx, dz))
		const body = context.paint(BODY, 1, 0.1)
		rocket.pieces = [
			context.shape('barrage body', BODY_SHAPE).add(undefined, body),
			context.shape('barrage nose', NOSE_SHAPE).add(undefined, context.paint(NOSE, 1, 0.2)),
			...[0, 1, 2].map((i) => context.shape(`barrage fin ${i}`, FIN_SHAPE(i)).add(undefined, body))
		]
		rocket.trail = sparks.stream(rocket.at as never, {
			color: SMOKE,
			tint: look.tint ?? FLAME,
			count: Math.round(70 + power * 40),
			way: 'about',
			radius: 0.2,
			speed: [0.3, 1.2],
			life: [0.4, 0.9],
			size: [0.3 + power * 0.1, 0.8 + power * 0.2]
		})
	}

	const land = (rocket: Rocket): void => {
		if (rocket.trail) sparks.release(rocket.trail)
		if (rocket.pieces) for (const piece of rocket.pieces) piece.remove()
		rocket.trail = rocket.pieces = undefined
	}

	const end = (one: Barrage): void => {
		one.rim.remove()
		for (const rocket of one.rockets) land(rocket)
	}

	const blast = (x: number, z: number, power: number, radius: number, color: Rgb, tint: Rgb, count: number): void => {
		const ground = terrain.heightAt(x, z)
		const many = Math.round(count * power)
		sparks.burst(x, ground + 0.6, z, {
			color,
			tint,
			count: many,
			way: 'away',
			radius: radius * 0.3,
			height: 1,
			speed: [3, 9 * Math.sqrt(power)],
			life: [0.35, 0.8],
			size: [0.5 * power, 1.4 * power],
			gravity: 2
		})
		sparks.burst(x, ground + 1, z, {
			color: SMOKE,
			count: Math.round(many * 0.6),
			over: 0.6,
			way: 'up',
			radius: radius * 0.6,
			height: 1.5,
			speed: [1, 3.5],
			life: [1.4, 2.6],
			size: [1 * power, 2.4 * power],
			solid: true
		})
		sparks.burst(x, ground + 0.5, z, {
			color: tint,
			count: Math.round(many * 0.4),
			way: 'away',
			radius: radius * 0.2,
			speed: [6, 13],
			life: [0.5, 1],
			size: [0.08, 0.2],
			gravity: 12,
			streaks: true
		})
		context.ring(x, z, tint, 0.5, radius * 2.4 * Math.sqrt(power))
		context.shake(x, z, power)
	}

	const great = (x: number, z: number, power: number, radius: number, color: Rgb, tint: Rgb, count: number, burns: number): void => {
		const ground = terrain.heightAt(x, z)
		sparks.burst(x, ground + 1.5, z, {
			color: WHITE_HOT,
			tint,
			count: Math.round(count * 0.8),
			way: 'away',
			radius: radius * 0.2,
			height: 1,
			speed: [8, 16],
			life: [0.15, 0.35],
			size: [1.2, 2.6]
		})
		sparks.burst(x, ground + 2, z, {
			color: SMOKE,
			count: Math.round(count * 1.5),
			over: 1.4,
			way: 'up',
			radius: radius * 0.35,
			height: 3,
			speed: [4, 9],
			life: [2, 3.5],
			size: [1.8, 3.8],
			solid: true
		})
		sparks.burst(x, ground + 1, z, { color, tint, count, over: 1, way: 'up', radius: radius * 0.3, height: 2, speed: [3, 8], life: [0.5, 1.1], size: [0.8, 1.8] })
		context.ring(x, z, WHITE_HOT, 0.5, radius * 3.4)
		context.ring(x, z, tint, 0.5, radius * 2)
		for (let i = 0; i < AFTERSHOCKS; i++) {
			const angle = Math.random() * Math.PI * 2
			const far = radius * (0.4 + Math.random() * 0.6)
			aftershocks.push({
				x: x + Math.sin(angle) * far,
				z: z + Math.cos(angle) * far,
				left: ((i + 1) / AFTERSHOCKS) * AFTERSHOCK_TIME,
				power: power * 0.3,
				radius: radius * 0.6,
				color,
				tint,
				count
			})
		}
		if (burns <= 0 || !context.kit.fx) return
		fires.push({
			left: burns,
			burning: context.fx.play(PRESET_FX['burning-ground'], {
				at: { x, y: ground, z },
				params: { radius: radius * 0.85, color: rgbHex(color), tint: rgbHex(tint), rate: 110 / (radius * 0.85) ** 2, light: 1.2, scorch: false }
			})
		})
	}

	return {
		cast(event, visual) {
			const look = lookOf(visual.options)
			const { x, z } = event
			const radius = event.radius ?? look.radius ?? 3
			const ground = terrain.heightAt(x, z)
			const rim = context
				.shape(`barrage mark ${radius}`, () => torus({ diameter: radius * 2, thickness: 0.12, tessellation: 48 }), RIM)
				.add({ x, y: ground + 0.1, z }, context.paint(visual.color, RIM, 1))
			const flight = look.flight ?? 1.1
			const falls = look.falls ?? 30
			const last = look.hits.length - 1
			const rockets = look.hits.map((lands, i): Rocket => {
				const angle = Math.random() * Math.PI * 2
				const off = i === last ? 0 : radius * (look.scatter ?? 0) * Math.sqrt(Math.random())
				const endX = x + Math.sin(angle) * off
				const endZ = z + Math.cos(angle) * off
				const side = i * 2.4 + 0.6
				const start = { x: endX + Math.sin(side) * falls * 0.35, y: ground + falls, z: endZ + Math.cos(side) * falls * 0.35 }
				return {
					from: Math.max(lands - flight, 0),
					lands,
					start,
					end: { x: endX, y: terrain.heightAt(endX, endZ), z: endZ },
					at: { ...start },
					scale: 1,
					yaw: 0,
					pitch: 0
				}
			})
			barrages.push({ ability: event.ability, x, z, age: 0, lasts: Math.max(...look.hits), blasts: 0, radius, look, rim, rockets })
		},

		strike(event, visual) {
			const index = barrages.findIndex((one) => one.ability === event.ability && Math.hypot(one.x - event.x, one.z - event.z) < NEAR)
			const one = index >= 0 ? barrages[index] : undefined
			const look = one?.look ?? lookOf(visual.options)
			const which = one ? one.blasts++ : 0
			const power = look.power?.[which] ?? 1
			const radius = event.radius ?? one?.radius ?? look.radius ?? 3
			const rocket = one?.rockets[which]
			const x = rocket?.end.x ?? event.x
			const z = rocket?.end.z ?? event.z
			if (rocket) land(rocket)
			if (one && one.blasts >= one.rockets.length) {
				end(one)
				barrages.splice(index, 1)
			}
			const tint = look.tint ?? FLAME
			const count = look.burst ?? 120
			blast(x, z, power, radius, visual.color, tint, count)
			if (power >= GREAT) great(x, z, power, radius, visual.color, tint, count, look.burns ?? 0)
		},

		update(dt) {
			const throb = Math.sin(context.time * 10)
			for (let i = barrages.length - 1; i >= 0; i--) {
				const one = barrages[i]
				one.age += dt
				if (one.age > one.lasts + GRACE) {
					end(one)
					barrages.splice(i, 1)
					continue
				}
				fade.alpha = RIM * (0.6 + throb * 0.35)
				one.rim.paint(fade)
				for (let r = 0; r < one.rockets.length; r++) {
					const rocket = one.rockets[r]
					if (one.age < rocket.from || one.age > rocket.lands) continue
					if (!rocket.pieces) launch(rocket, one.look, one.look.power?.[r] ?? 1)
					// faster as it comes down
					const t = (one.age - rocket.from) / (rocket.lands - rocket.from)
					const k = t * t
					rocket.at.x = rocket.start.x + (rocket.end.x - rocket.start.x) * k
					rocket.at.y = rocket.start.y + (rocket.end.y - rocket.start.y) * k
					rocket.at.z = rocket.start.z + (rocket.end.z - rocket.start.z) * k
					place.x = rocket.at.x
					place.y = rocket.at.y
					place.z = rocket.at.z
					place.yaw = rocket.yaw
					place.pitch = rocket.pitch
					place.scale = rocket.scale
					for (const piece of rocket.pieces!) piece.set(place)
				}
			}
			for (let i = aftershocks.length - 1; i >= 0; i--) {
				const shock = aftershocks[i]
				shock.left -= dt
				if (shock.left > 0) continue
				aftershocks.splice(i, 1)
				blast(shock.x, shock.z, shock.power, shock.radius, shock.color, shock.tint, shock.count)
			}
			for (let i = fires.length - 1; i >= 0; i--) {
				const fire = fires[i]
				fire.left -= dt
				if (fire.left > 0) continue
				fire.burning.stop()
				fires.splice(i, 1)
			}
		},

		dispose() {
			for (const one of barrages) end(one)
			barrages.length = 0
			for (const fire of fires) fire.burning.stop({ mode: 'at-once' })
			fires.length = 0
			aftershocks.length = 0
			sparks.dispose()
		}
	}
}
