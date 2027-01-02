/**
 * The ring before the Last Door, where the two sides meet. While the heroes are picked it lies dim and out of focus behind the screen, and whoever is sworn in
 * takes their place in it. Once all are, the camera goes down and in between the two lines without a cut, past one pair after another (each lit by their
 * fires, each with a gesture), and back out to where all ten are seen. Who stands there is said by the screen (`screens/vigil.tsx`)
 */
import type { FxHandle } from '@v12-engine/client'
import { FIRES, PAIRS } from '../../../../scripts/maps/menu-centuries'
import type { Shot } from '../../../menu/stage/camera'
import { clamp, ease, soft } from '../../../menu/stage/motion'
import type { Place, Stage } from '../../../menu/stage/stage'
import { stageOf } from '../../../menu/stage/world'
import { flight, type Key } from '../flight'
import { Company, levelled, type Post, type Stood } from './company'

export const LINES = ['ours', 'theirs'] as const
export type Line = (typeof LINES)[number]

/** Where somebody's name is to be on the picture, in its own pixels, and how large and how clear (none: not to be seen) */
export type Named = (line: Line, place: number, x: number, y: number, scale: number, clear: number) => void

export interface ArenaPlace extends Place {
	/** The ring with nobody in it, dim: `own` is the place the player has, whose pair stands nearest */
	opens(own: number): void
	/** Who will stand somewhere: fetched now, so that they are there when they do */
	expects(line: Line, place: number, hero: string): void
	/** Who stands at a place of a line, or that nobody does */
	stands(line: Line, place: number, hero: string | undefined): void
	/** The way in, between the lines and out again; told of each name's place on the picture every frame, and of the pairs as they are passed */
	meets(named: Named, passes?: (pair: number) => void): void
	/** The screen is left */
	leaves(): void
}

/** Seconds from the beginning to when the camera turns back, and to when all ten are seen */
export const TIMES = { turns: 4.1, stands: 6.6 }
/** How far before a pair the camera is when their fires go up, in cells */
const SEES = 10
/** How the ring is drawn behind the screen: a quarter of the points, a little out of focus by it, and half the frames. It is there for a minute, and dim */
const BEHIND = { renderScale: 0.5, maxFps: 30 }
/** The light of a side's fires, and their flames: blue is ours and red theirs, as in the match */
const BLUE: [number, number, number] = [0.45, 0.68, 1]
const RED: [number, number, number] = [1, 0.4, 0.2]
const WHITE: [number, number, number] = [1, 0.93, 0.84]

interface At {
	hero?: string | undefined
	one?: Stood | undefined
	fire?: FxHandle | undefined
	light: number
	/** What is left of the blaze their fire went up with, 1 to 0 */
	blaze: number
}

export function arenaPlace(): ArenaPlace {
	let company: Company | undefined
	let theStage: Stage | undefined
	let own = 2
	/** Seconds since the way in began: none while the heroes are picked */
	let age: number | undefined
	let named: Named | undefined
	let passes: ((pair: number) => void) | undefined
	let soften: ((on: boolean) => void) | undefined
	let from: Shot | undefined
	const passed = new Set<number>()
	const lines: Record<Line, At[]> = { ours: [], theirs: [] }
	for (const line of LINES) lines[line] = PAIRS.map(() => ({ light: 0, blaze: 0 }))
	const awaited = new Map<string, { line: Line; place: number; hero: string }>()

	/** How far back the pair of a place stands: the player's is the first, the others behind it in their order */
	const pairOf = (place: number) => (place - own + PAIRS.length) % PAIRS.length
	const spotOf = (line: Line, pair: number) => {
		const middle = theStage!.spot('middle')
		return { x: middle.x + PAIRS[pair].aside * (line === 'ours' ? -1 : 1), z: middle.z + PAIRS[pair].along }
	}
	const postOf = (line: Line, place: number, hero: string): Post => {
		const pair = pairOf(place)
		const at = spotOf(line, pair)
		const other = spotOf(line === 'ours' ? 'theirs' : 'ours', pair)
		const stage = theStage!
		return {
			at,
			// (at who is across, and half at who comes down between them)
			facing: Math.atan2(other.x - at.x, -PAIRS[pair].aside * 1.5),
			scale: levelled(hero),
			watches: () =>
				lines[line === 'ours' ? 'theirs' : 'ours'][place].one?.head ?? { x: other.x, y: stage.ground(other.x, other.z) + 2.2, z: other.z - 1.5 }
		}
	}
	const bring = (line: Line, place: number, hero: string) => company!.bring(hero, `${line} ${pairOf(place)}`, postOf(line, place, hero))
	const keyOf = (line: Line, place: number, hero: string) => `${line} ${pairOf(place)} ${hero}`
	/** Takes away whoever neither stands there nor is awaited */
	const clear = () =>
		company?.clear(
			(name) =>
				[...awaited.values()].some((each) => keyOf(each.line, each.place, each.hero) === name) ||
				LINES.some((line) => lines[line].some(({ hero }, place) => hero && keyOf(line, place, hero) === name))
		)
	const nobody = () => {
		for (const line of LINES)
			for (const at of lines[line]) {
				if (at.one) Object.assign(at.one, { here: false, alpha: 0 })
				at.one?.settles()
				at.fire?.stop()
				Object.assign(at, { hero: undefined, one: undefined, fire: undefined, light: 0, blaze: 0 })
			}
	}

	const place: ArenaPlace = {
		id: 'centuries-arena',
		fights: true,
		async build(stage, parts) {
			theStage = stage
			company = new Company(stage, parts)
			await Promise.all([import('folk/view'), import('../../../menu/places/trophyShow'), import('../../../cinematics/kit/looks')])
			const middle = stage.spot('middle')
			const { kit } = parts
			const shot = (z: number, h: number, to: number, high: number, lens: number, x = 0): Shot => ({
				eye: { x: middle.x + x, z: middle.z + z, h },
				look: { x: middle.x, z: middle.z + to, h: high },
				lens,
				near: 0.25
			})
			const far = shot(-16.5, 6, 3, 1.6, 42)
			const way: Key[] = [
				{ at: 0, shot: far },
				{ at: 1.5, shot: shot(-11.4, 2, 0, 1.9, 54) },
				{ at: TIMES.turns - 0.35, shot: shot(3.2, 1.8, 15, 1.9, 58) },
				{ at: TIMES.turns + 0.35, shot: shot(3.7, 1.85, 15, 1.9, 58) },
				{ at: TIMES.stands, shot: shot(-13.4, 3.1, 3, 1.15, 46) },
				// (and it never quite stands)
				{ at: TIMES.stands + 40, shot: shot(-11.6, 2.8, 3, 1.3, 46) }
			]
			const flies = flight(way)
			stage.camera.cut((from = far))

			const ground = (x: number, z: number) => stage.ground(x, z)
			const fires = LINES.map((line) =>
				PAIRS.map(({ aside }, pair) => {
					const at = spotOf(line, pair)
					const out = line === 'ours' ? -1 : 1
					const bowl = { x: middle.x + out * (aside + FIRES.behind), z: at.z - FIRES.before }
					const y = ground(bowl.x, bowl.z)
					return {
						bowl: { ...bowl, y: y + 1.3 },
						lamp: kit.lamps.add({
							...bowl,
							y: y + 2.3,
							color: line === 'ours' ? BLUE : RED,
							intensity: 0,
							range: 6,
							when: 'always',
							flicker: { amount: 0.14, speed: 2.4 }
						})
					}
				})
			)
			/** One for each pair, from before them and above: what their faces are seen by */
			const keys = PAIRS.map(({ along }) => {
				const at = { x: middle.x, z: middle.z + along - 2.6 }
				return kit.lamps.add({ ...at, y: ground(at.x, at.z) + 4, color: WHITE, intensity: 0, range: 8.5, when: 'always' })
			})
			const { client } = parts
			let was: { renderScale: number; maxFps: number } | undefined
			soften = (on) => {
				if (on && !was) was = { renderScale: client.renderScale, maxFps: client.maxFps }
				if (!on && was) Object.assign(client, was)
				if (!on) was = undefined
			}
			soften(age === undefined)

			const pass = (pair: number) => {
				passed.add(pair)
				const at = (pair + own) % PAIRS.length
				if (!LINES.some((line) => lines[line][at].hero)) return
				for (const [side, line] of LINES.entries()) {
					const each = lines[line][at]
					if (!each.hero) continue
					each.fire ??= kit.fx?.play('campfire', {
						at: fires[side][pair].bowl,
						scale: 0.95,
						params: { light: 0, ...(line === 'ours' ? { color: '#bfe0ff', tint: '#2f63ff' } : { color: '#ffa24a', tint: '#f0330c' }) }
					})
					each.blaze = 1
					each.one?.gestures()
				}
				stage.sound('lamp-lit', 0.9)
				stage.sound('press-stone', 0.55)
				passes?.(pair)
			}
			const names = () => {
				if (age === undefined || !named) return
				const all = soft((age - TIMES.stands + 1.1) / 0.8)
				const eye = stage.camera.eye()!
				for (const line of LINES)
					for (const [at, { one }] of lines[line].entries()) {
						const on = one && kit.view.project(one.post.at.x, one.ground + Math.min(one.tall, 2.9) + 0.5, one.post.at.z)
						if (!on) {
							named(line, at, 0, 0, 1, 0)
							continue
						}
						const pair = pairOf(at)
						const away = one.post.at.z - eye.z
						// in the way in, those who are just being passed; then everybody
						const near = passed.has(pair) ? clamp((SEES - 0.8 - away) / 1) * clamp((away - 3.6) / 1) : 0
						const clear = Math.max(all, near * (1 - soft((age - TIMES.turns + 0.9) / 0.35)))
						// (a name whose hero is half out of the picture stays in it)
						const edge = Math.min(150, kit.view.width * 0.08)
						named(line, at, clamp(on.x, edge, kit.view.width - edge), on.y, mixed(away), clear)
					}
			}
			stage.add({
				frame(dt) {
					// (the settings are read again as the world wakes, and would have their own)
					if (was && (client.maxFps !== BEHIND.maxFps || client.renderScale !== BEHIND.renderScale)) Object.assign(client, BEHIND)
					if (age !== undefined) {
						age += dt
						const now = stage.still ? TIMES.stands : age
						stage.camera.cut(flies(stage.still ? now : Math.min(age, way.at(-1)!.at)))
						const eye = stage.camera.eye()!
						for (const [pair, { along }] of PAIRS.entries()) if (!passed.has(pair) && (stage.still || middle.z + along - eye.z < SEES)) pass(pair)
						names()
					}
					for (const [side, line] of LINES.entries())
						for (const [at, each] of lines[line].entries()) {
							const pair = pairOf(at)
							each.light = ease(each.light, each.fire ? 1 : 0, 7, dt)
							each.blaze = ease(each.blaze, 0, 1.3, dt)
							fires[side][pair].lamp.set({ intensity: each.light * (line === 'ours' ? 1.1 : 0.85) * (1 + each.blaze * 1.3) })
						}
					for (const [pair, lamp] of keys.entries()) {
						const at = (pair + own) % PAIRS.length
						const { ours, theirs } = lines
						const seen = Math.max(ours[at].one?.alpha ?? 0, theirs[at].one?.alpha ?? 0)
						const lit = Math.max(ours[at].light + ours[at].blaze, theirs[at].light + theirs[at].blaze)
						lamp.set({ intensity: seen * (0.28 + 0.34 * lit) })
					}
				},
				dispose() {
					for (const line of LINES) for (const each of lines[line]) each.fire?.stop()
					for (const line of LINES) lines[line] = PAIRS.map(() => ({ light: 0, blaze: 0 }))
					for (const { lamp } of fires.flat()) lamp.dispose()
					for (const lamp of keys) lamp.dispose()
					company = undefined
					soften = from = undefined
				}
			})
			// (said before the place stood)
			for (const { line, place: at, hero } of awaited.values()) void bring(line, at, hero)
			for (const line of LINES)
				for (const [at, each] of lines[line].entries()) {
					const { hero } = each
					each.hero = undefined
					if (hero) place.stands(line, at, hero)
				}
		},
		opens(next) {
			nobody()
			awaited.clear()
			passed.clear()
			own = next
			age = named = passes = undefined
			soften?.(true)
			company?.clear(() => false)
			if (from) theStage?.camera.cut(from)
		},
		expects(line, at, hero) {
			awaited.set(`${line} ${at}`, { line, place: at, hero })
			if (company && theStage) void bring(line, at, hero)
		},
		stands(line, at, hero) {
			const each = lines[line][at]
			if (each.hero === hero) return
			each.hero = hero
			if (!company || !theStage) return
			if (!hero) {
				if (each.one) each.one.here = false
				each.one = undefined
				return
			}
			void bring(line, at, hero).then((one) => {
				if (!one || lines[line][at].hero !== hero) return
				const now = lines[line][at]
				if (now.one && now.one !== one) now.one.here = false
				now.one = one
				one.here = true
				clear()
			})
		},
		meets(hears, tells) {
			named = hears
			passes = tells
			age = 0
			soften?.(false)
		},
		leaves() {
			named = passes = undefined
			soften?.(false)
			for (const line of LINES) for (const { one } of lines[line]) one?.settles()
		}
	}
	return place
}

/** How large a name is by how far away who has it stands */
const mixed = (away: number): number => clamp(1.25 - away * 0.022, 0.72, 1.15)

export const arena = arenaPlace()
export const arenaStage = stageOf(arena, 'menu-centuries-arena')
