import { Rng } from '@v12-engine/engine'
import type { FxFileEntry } from '@v12-engine/client'

/*
 * The Effects panel's starting points (effects plan FX3): an effect of a kind that games want again and again, as data
 * (`FxFileEntry`, no code, so it is written to `fx.json` as it stands), made new with a name of the game's own; and
 * "Vary", the same effect with its numbers moved a little, by a seed. Both are plain functions of their inputs: the same
 * seed over the same effect is always the same effect
 */

/**
 * A starting point: what it is, and the effect it makes (`FxFileEntry`, written under the name asked)
 *
 * @beta
 */
export interface FxTemplate {
	/** The name the template is listed under */
	label: string
	/** What it is for, in a line */
	about: string
	/** A new copy of its effect each time (so an edit of one never reaches another) */
	made: () => FxFileEntry
}

const entry = (value: FxFileEntry): (() => FxFileEntry) => () => structuredClone(value)

/**
 * The effects the panel makes a new one from: a hit spark, a trail, an aura, an explosion, a buff and a projectile. Each
 * is the data of an effect whose numbers (`Vary`) and parts (the timeline) are tuned from there
 *
 * @beta
 */
export const FX_TEMPLATES: Readonly<Record<string, FxTemplate>> = {
	'hit-spark': {
		label: 'Hit spark',
		about: 'Sparks off a blow landing, with a flash of light',
		made: entry({
			about: 'Sparks off a blow landing',
			tags: ['hit'],
			parts: [
				{
					particles: {
						texture: 'spark',
						shape: { type: 'sphere', radius: 0.1 },
						bursts: [{ at: 0, count: 18 }],
						lifetime: [0.2, 0.5],
						speed: [3, 7],
						size: [[0, 0.1, 0.2]],
						stretch: [3, 6],
						billboard: 'stretched',
						color: [
							[0, '#ffffff'],
							[0.3, '#ffd27a'],
							[1, '#ff6a1a00']
						],
						gravity: 9
					}
				},
				{ light: { color: '#ffd27a', intensity: 3, range: 4, fade: 0.2 }, for: 0.2 }
			]
		})
	},
	trail: {
		label: 'Trail',
		about: 'A ribbon behind something that moves (a weapon swing, a dash)',
		made: entry({
			about: 'A ribbon behind what moves',
			loop: true,
			tags: ['trail'],
			parts: [{ trail: { color: '#bfe0ff', width: 0.25, time: 0.5, soft: true, blend: 'add' } }]
		})
	},
	aura: {
		label: 'Aura',
		about: 'A glow and drifting motes round a unit, for as long as it lasts',
		made: entry({
			about: 'A glow round a unit',
			loop: true,
			parts: [
				{
					particles: {
						texture: 'soft',
						shape: { type: 'ring', radius: 0.9 },
						rate: 14,
						lifetime: [0.8, 1.6],
						speed: [0.2, 0.6],
						size: [[0, 0.2], [0.5, 0.45], [1, 0]],
						color: [
							[0, '#7fd0ff00'],
							[0.3, '#7fd0ff'],
							[1, '#7fd0ff00']
						],
						direction: [0, 1, 0]
					}
				},
				{ light: { color: '#7fd0ff', intensity: 1.5, range: 5 } }
			]
		})
	},
	explosion: {
		label: 'Explosion',
		about: 'A fireball, smoke, sparks, a flash and a shake',
		made: entry({
			about: 'A fireball with smoke and sparks',
			tags: ['explosion'],
			parts: [
				{
					particles: {
						texture: 'puff',
						shape: { type: 'sphere', radius: 0.3 },
						bursts: [{ at: 0, count: 22 }],
						lifetime: [0.4, 0.9],
						speed: [1.5, 4],
						size: [[0, 0.8], [1, 2]],
						color: [
							[0, '#fff2c0'],
							[0.25, '#ff9a2e'],
							[1, '#3a1a0800']
						]
					}
				},
				{
					particles: {
						texture: 'puff',
						shape: { type: 'sphere', radius: 0.4 },
						bursts: [{ at: 0.1, count: 10 }],
						lifetime: [1.2, 2.2],
						speed: [0.5, 1.5],
						size: [[0, 1], [1, 2.6]],
						color: [
							[0, '#4a443e99'],
							[1, '#4a443e00']
						],
						direction: [0, 1, 0]
					}
				},
				{
					particles: {
						texture: 'spark',
						bursts: [{ at: 0, count: 24 }],
						lifetime: [0.4, 0.9],
						speed: [5, 11],
						size: [[0, 0.12]],
						stretch: [3, 6],
						billboard: 'stretched',
						color: [
							[0, '#ffffff'],
							[1, '#ff6a1a00']
						],
						gravity: 9
					}
				},
				{ light: { color: '#ffb24a', intensity: 6, range: 9, fade: 0.5 } },
				{ flash: { color: '#fff4d0', time: 0.15 } },
				{ shake: { strength: 0.5, time: 0.4 } }
			]
		})
	},
	buff: {
		label: 'Buff',
		about: 'Motes rising round a unit once, with a soft light: a blessing, a heal',
		made: entry({
			about: 'Motes rising round a unit',
			parts: [
				{
					particles: {
						texture: 'flare',
						shape: { type: 'cylinder', radius: 0.7 },
						bursts: [{ at: 0, count: 20 }],
						lifetime: [0.8, 1.5],
						speed: [0.8, 1.8],
						size: [[0, 0.05, 0.12], [1, 0]],
						color: [
							[0, '#ffffff'],
							[0.4, '#b8f060'],
							[1, '#b8f06000']
						],
						direction: [0, 1, 0]
					}
				},
				{ light: { color: '#b8f060', intensity: 2, range: 5, fade: 0.8 }, for: 1.2 }
			]
		})
	},
	projectile: {
		label: 'Projectile',
		about: 'A glowing bolt with a ribbon and embers behind it, played on something that moves',
		made: entry({
			about: 'A bolt with a ribbon behind it',
			loop: true,
			tags: ['projectile', 'trail'],
			parts: [
				{ trail: { color: '#ffb24a', width: 0.2, time: 0.4, soft: true, blend: 'add' } },
				{
					particles: {
						texture: 'flare',
						rate: 30,
						lifetime: [0.2, 0.5],
						speed: [0.2, 0.8],
						size: [[0, 0.3], [1, 0]],
						color: [
							[0, '#fff2c0'],
							[1, '#ff6a1a00']
						]
					}
				},
				{ light: { color: '#ffb24a', intensity: 2, range: 4 } }
			]
		})
	}
}

/** What is not a knob to vary: where and when things happen, which way, and what is picked by name */
const KEPT = new Set(['at', 'for', 'mark', 'point', 'offset', 'orbit', 'path', 'direction', 'order', 'seed', 'columns', 'rows', 'fps', 'texture'])

/** What counts things: a whole number, never below 1 */
const COUNTS = new Set(['count', 'capacity', 'amount'])

/**
 * A number moved by up to `amount` of itself, either way. A count, and a whole number of 5 and more (a rate of 24 a
 * second), stays whole, and above 0 if it was; the rest to three digits
 */
function moved(value: number, rng: Rng, amount: number, key?: string): number {
	if (value === 0) return 0
	const next = value * (1 + (rng.next() * 2 - 1) * amount)
	if (Number.isInteger(value) && (Math.abs(value) >= 5 || (key !== undefined && COUNTS.has(key)))) return Math.max(Math.sign(value), Math.round(next))
	return Number(next.toPrecision(3))
}

function walk(value: unknown, rng: Rng, amount: number, key?: string): unknown {
	if (typeof value === 'number') return moved(value, rng, amount, key)
	if (Array.isArray(value)) {
		// keys of a curve or a gradient, `[t, value, other?]`: the time `t` stays, the values move
		if (value.length && value.every((each) => Array.isArray(each) && typeof each[0] === 'number')) {
			return value.map((each: unknown[]) => [each[0], ...each.slice(1).map((rest) => walk(rest, rng, amount, key))])
		}
		const out = value.map((each) => walk(each, rng, amount, key))
		// a range stays from low to high
		return out.length === 2 && out.every((each) => typeof each === 'number') ? (out as number[]).sort((a, b) => a - b) : out
	}
	if (value && typeof value === 'object') {
		const out: Record<string, unknown> = {}
		for (const [name, each] of Object.entries(value)) out[name] = KEPT.has(name) ? each : walk(each, rng, amount, name)
		return out
	}
	return value
}

/**
 * The effect with every number of its knobs and parts moved by up to `amount` of itself (15 % when left out), by `seed`:
 * the same seed over the same effect gives the same effect, always. Counts and whole numbers of 5 and more stay whole; ranges stay ordered; when
 * and where (`at`, `for`, `point`, `direction`...), names, texts and colours stay as they are
 *
 * @beta
 */
export function varyFx(effect: FxFileEntry, seed: number, amount = 0.15): FxFileEntry {
	return walk(JSON.parse(JSON.stringify(effect)), new Rng(seed), amount) as FxFileEntry
}
