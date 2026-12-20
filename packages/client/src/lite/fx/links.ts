/**
 * Effects drawn between two: a beam, a tether and a link of a chain, from where the effect is played to its other
 * end (`FxPlay.toward`). The client's `LINK_FX` (`client/fx/links.ts`) by the same names, with the same knobs and
 * the same motion, each written for the renderer (`liteMake`): its rods are said to `FxGlow` every frame, where the
 * client made a mesh and a material a rod a play.
 */
import type { FxDef, FxInstance, FxParams, KnobInfo } from '#client/client/fx/types'
import { rgba } from '#client/client/fx/values'
import { liteMake, type LiteFxContext, type Place } from './FxView'

const COLOR: KnobInfo = { label: 'Colour', about: 'Its main colour' }
const WIDTH: KnobInfo = { label: 'Width', about: 'How thick, in world units', min: 0.02, max: 2, step: 0.01 }
const HEIGHT: KnobInfo = { label: 'Height', about: 'How high off the ground each end is, in world units', min: 0, max: 6, step: 0.1 }
const TIME: KnobInfo = { label: 'Time', about: 'Seconds it lasts by itself; 0 for as long as it is played', min: 0, max: 10, step: 0.05 }

/** A colour of the knobs: CSS hex or 0..1 each */
function colorOf(value: unknown, fallback: string): [number, number, number] {
	if (Array.isArray(value)) return [Number(value[0]) || 0, Number(value[1]) || 0, Number(value[2]) || 0]
	const [r, g, b] = rgba(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback)
	return [r, g, b]
}

/**
 * What every link does: lasts its `time` (or until stopped), fades out as it stops, shows while it is seen and has an
 * other end, and draws itself each frame (`draw`, with how faded it is)
 */
function link(context: LiteFxContext, draw: (a: Place, b: Place, age: number, params: FxParams, fade: number) => void): FxInstance {
	const a: Place = { x: 0, y: 0, z: 0 }
	const b: Place = { x: 0, y: 0, z: 0 }
	let age = 0
	let fading: { left: number; fade: number } | undefined
	const step = (dt: number): boolean => {
		age += dt
		const time = Number(context.params.time) || 0
		if (time > 0 && age >= time) return false
		let fade = 1
		if (fading) {
			fading.left -= dt
			if (fading.left <= 0) return false
			fade = fading.left / fading.fade
		}
		// a link of a chain fades out over its time by itself
		if (time > 0) fade *= Math.min(1, (time - age) / Math.min(0.15, time))
		const other = context.toward()
		if (!other || !context.visible) return true
		const height = Number(context.params.height) || 0
		a.x = context.anchor.x
		a.y = context.anchor.y + height
		a.z = context.anchor.z
		b.x = other.x
		b.y = other.y + height
		b.z = other.z
		draw(a, b, age, context.params, fade)
		return true
	}
	// (not drawn as it is made: the frame it is made in moves it on and draws it, once; the rods are said again every frame)
	return {
		update: (dt) => step(dt),
		stop: (fade) => {
			fading = fade <= 0 ? { left: 0, fade: 1 } : { left: fade, fade }
		},
		dispose: () => {}
	}
}

/** A beam between two: a bright core in a wider glow that pulses, as long as it is played */
const ray: FxDef = {
	about: 'A beam between two: a bright core in a glow that pulses, from where it is played to its other end (toward)',
	tags: ['magic', 'link', 'beam'],
	params: { color: '#8fd8ff', width: 0.35, height: 1, time: 0 },
	knobs: { color: COLOR, width: WIDTH, height: HEIGHT, time: TIME },
	make: liteMake((context) => {
		const [r, g, b] = colorOf(context.params.color, '#8fd8ff')
		return link(context, (a, to, age, p, fade) => {
			const width = (Number(p.width) || 0.35) * context.scale
			const pulse = 1 + Math.sin(age * 18) * 0.12
			context.glow.rod(a.x, a.y, a.z, to.x, to.y, to.z, width * 0.35, 0.5 + r * 0.5, 0.5 + g * 0.5, 0.5 + b * 0.5, 0.95 * fade)
			context.glow.rod(a.x, a.y, a.z, to.x, to.y, to.z, width * pulse, r, g, b, 0.4 * fade)
		})
	})
}

/** How many pieces a rope or a bolt is drawn in */
const PIECES = 10

/** A rope between two that sags, tight as they part */
const tether: FxDef = {
	about: 'A tether between two: a rope that sags between them, drawn tight as they move apart',
	tags: ['magic', 'link', 'tether'],
	params: { color: '#c58bff', width: 0.08, height: 1, sag: 0.8, slack: 6, time: 0 },
	knobs: {
		color: COLOR,
		width: WIDTH,
		height: HEIGHT,
		sag: { label: 'Sag', about: 'How far it hangs in the middle when slack, in world units', min: 0, max: 4, step: 0.05 },
		slack: { label: 'Slack', about: 'How far apart the two are when it is drawn tight', min: 0.5, max: 30, step: 0.5 },
		time: TIME
	},
	make: liteMake((context) => {
		const [r, g, b] = colorOf(context.params.color, '#c58bff')
		return link(context, (a, to, _age, p, fade) => {
			const gap = Math.hypot(to.x - a.x, to.y - a.y, to.z - a.z)
			const slack = Math.max(Number(p.slack) || 6, 0.1)
			const sag = (Number(p.sag) || 0) * Math.max(0, 1 - gap / slack) * context.scale
			const width = (Number(p.width) || 0.08) * context.scale
			for (let i = 0; i < PIECES; i++) {
				const t0 = i / PIECES
				const t1 = (i + 1) / PIECES
				context.glow.rod(
					a.x + (to.x - a.x) * t0,
					a.y + (to.y - a.y) * t0 - 4 * sag * t0 * (1 - t0),
					a.z + (to.z - a.z) * t0,
					a.x + (to.x - a.x) * t1,
					a.y + (to.y - a.y) * t1 - 4 * sag * t1 * (1 - t1),
					a.z + (to.z - a.z) * t1,
					width,
					r,
					g,
					b,
					0.9 * fade
				)
			}
		})
	})
}

/** A bolt between two that jumps about: a link of a chain from one it hit to the next */
const chain: FxDef = {
	about: 'A bolt between two that crackles: a link of a chain, from one it struck to the next',
	tags: ['magic', 'link', 'lightning'],
	params: { color: '#bfe0ff', width: 0.09, height: 1, jag: 0.5, time: 0.4 },
	knobs: {
		color: COLOR,
		width: WIDTH,
		height: HEIGHT,
		jag: { label: 'Jag', about: 'How far each bend strays from the straight way, in world units', min: 0, max: 3, step: 0.05 },
		time: TIME
	},
	make: liteMake((context) => {
		const [r, g, b] = colorOf(context.params.color, '#bfe0ff')
		const bends = new Float32Array((PIECES + 1) * 3)
		let next = 0
		return link(context, (a, to, age, p, fade) => {
			const jag = (Number(p.jag) || 0) * context.scale
			const width = (Number(p.width) || 0.09) * context.scale
			// new bends now and then: it crackles; the two ends stay where they are
			if (age >= next) {
				next = age + 0.05
				for (let i = 1; i < PIECES; i++) {
					bends[i * 3] = (context.random() - 0.5) * 2 * jag
					bends[i * 3 + 1] = (context.random() - 0.5) * jag
					bends[i * 3 + 2] = (context.random() - 0.5) * 2 * jag
				}
			}
			for (let i = 0; i < PIECES; i++) {
				const t0 = i / PIECES
				const t1 = (i + 1) / PIECES
				context.glow.rod(
					a.x + (to.x - a.x) * t0 + bends[i * 3],
					a.y + (to.y - a.y) * t0 + bends[i * 3 + 1],
					a.z + (to.z - a.z) * t0 + bends[i * 3 + 2],
					a.x + (to.x - a.x) * t1 + bends[i * 3 + 3],
					a.y + (to.y - a.y) * t1 + bends[i * 3 + 4],
					a.z + (to.z - a.z) * t1 + bends[i * 3 + 5],
					width,
					r,
					g,
					b,
					fade
				)
			}
		})
	})
}

/**
 * The effects drawn between two, by name: `ray` (a beam), `tether` (a rope that sags) and `chain` (a bolt that crackles)
 *
 * @beta
 */
export const LINK_FX: Readonly<Record<'ray' | 'tether' | 'chain', FxDef>> = { ray, tether, chain }

/**
 * Those named (every one when left out), each with its knobs given here over its own: the client's `linkFx`
 *
 * @beta
 */
export function linkFx(
	names: readonly (keyof typeof LINK_FX)[] = Object.keys(LINK_FX) as (keyof typeof LINK_FX)[],
	params: Partial<Record<keyof typeof LINK_FX, FxParams>> = {}
): Record<string, FxDef> {
	const taken: Record<string, FxDef> = {}
	for (const name of names) {
		const preset = LINK_FX[name]
		const own = params[name]
		taken[name] = own ? { ...preset, params: { ...preset.params, ...own } } : preset
	}
	return taken
}
