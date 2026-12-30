/** The films' kit: an actor is where its marks say at every second, over the ground and under it */
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { type Cut, type CutProp, type ModelDef, type SightThing, Skipped, type StageSight } from '@v12-engine/client'
import { looks } from 'folk/view'
import { describe, expect, it } from 'vitest'
import { Actor, type Film, line, makeFilm, reachOf, readingTime, talk } from '../src/cinematics/kit'
import { EYES } from '../src/cinematics/kit/looks'
import { mouthAt, spokenFor, syllablesOf } from '../src/cinematics/kit/words'
import { ENEMY, PLAYER } from '../src/ids'

/** A prop on level ground that is never taken under it by its height, as the client's */
function propStub(): CutProp {
	let y = 0
	return {
		root: {
			position: {
				x: 0,
				z: 0,
				get y() {
					return y
				},
				set y(height: number) {
					y = Math.max(0, height)
				},
				set: () => undefined
			},
			rotation: { y: 0 }
		},
		play: () => true,
		show: () => true,
		clips: [],
		seconds: () => undefined,
		id: -1,
		alpha: 1,
		under: 0,
		place: () => undefined,
		remove: () => undefined
	}
}

describe('an actor of a film', () => {
	it('is sunk by a height under 0, and comes up to stand on the ground', () => {
		const prop = propStub()
		const actor = new Actor(prop, 0).lift(0, -3).lift(12, 0, 4, 'steady').lift(20, 2, 2, 'steady')
		const at = (second: number) => {
			actor.pose(second)
			return [prop.root.position.y, prop.under]
		}
		expect(at(1)).toEqual([0, 3])
		expect(at(10)).toEqual([0, 1.5])
		expect(at(12)).toEqual([0, 0])
		expect(at(19)).toEqual([1, 0])
		// (a film can be sought back to any second)
		expect(at(1)).toEqual([0, 3])
	})

	it('is not told to do anything at a second that is no number', () => {
		const actor = new Actor(propStub(), 0)
		expect(() => actor.play(1 + Number(actor.prop.seconds('Grabbed')), 'Idle_A')).toThrow('Idle_A')
		expect(() => actor.walk(NaN, [{ x: 1, z: 1 }])).toThrow('Walking_A')
	})

	it('faces the way it did until the moment it stands elsewhere', () => {
		const actor = new Actor(propStub(), 0).stand(0, { x: 0, z: 0 }, 1).stand(20, { x: 9, z: 0 }, 3)
		expect([0, 10, 19.9, 20, 30].map((second) => actor.facing(second))).toEqual([1, 1, 1, 3, 3])
	})
})

describe('a film that is skipped while somebody in it still loads', () => {
	const model: ModelDef = { src: 'folk/lampkeeper.glb', scale: 1 }
	/** A cut whose props come to nothing, as the client's do once it is over */
	const cutOf = (skipped: boolean) => ({ skipped, prepares: () => undefined, prop: () => Promise.resolve(undefined) }) as unknown as Cut
	const cast = (skipped: boolean) => makeFilm(cutOf(skipped), { seconds: 10 }).crowd(model, [{ x: 0, z: 0 }], {})

	it('ends as skipped, which is no failure', async () => {
		await expect(cast(true)).rejects.toBeInstanceOf(Skipped)
	})

	it('says so where a model is not there though nobody skipped', async () => {
		await expect(cast(false)).rejects.toThrow('could not be placed')
	})
})

// ---- what a film says, and what comes of it

const CLIPS = ['Idle_A', 'Running_A', 'Walking_A', 'Hit_A', 'Death_A', 'Talk_Point']
/** A film on a stage that is not there: its people are stubs whose every clip is a second long */
function filmOf(seconds = 30, sight?: Partial<StageSight>, skeletal = CLIPS): Film {
	let id = -1
	const played: unknown[] = []
	const cut = {
		skipped: false,
		prepares: () => undefined,
		begins: () => undefined,
		stage: {
			camera: { setPose: () => undefined },
			sight: sight && { ground: () => 0, between: () => [], clear: () => undefined, ...sight },
			hide: () => undefined
		},
		prop: (model: ModelDef) => {
			const clips = [...skeletal, ...Object.keys(model.clips ?? {})]
			return Promise.resolve({ ...propStub(), id: id--, clips, seconds: (clip: string) => (clips.includes(clip) ? 1 : undefined) })
		},
		fx: (...args: unknown[]) => void played.push(args),
		say: () => Promise.resolve()
	}
	return makeFilm(cut as unknown as Cut, { seconds })
}
const someone = (film: Film, type: 'cinderhart' | 'tidesworn' | 'shoalguard' | 'shardrunner' | 'skyquiver', x: number, z: number, owner = PLAYER) =>
	film.actor(looks[type].model as ModelDef, { at: { x, z }, facing: 0, owner })
/** Everything worked out, as it is before the film is first shown */
const planned = (film: Film) => film.warm([])
const clipAt = (actor: Actor, at: number) => actor.moment(at)?.clip

describe('a blow in a film', () => {
	it('is swung so that it lands when the film says, and whoever takes it flinches then', async () => {
		const film = filmOf()
		const [ashka, guard] = [await someone(film, 'cinderhart', 0, 0, ENEMY), await someone(film, 'shoalguard', 0, 1.6)]
		for (const who of [ashka, guard]) who.play(0, 'Idle_A', { loop: true })
		const { begins, lands } = film.strike(ashka, guard, 5)
		await planned(film)
		expect(lands).toBe(5)
		expect(begins).toBeGreaterThan(4)
		expect(begins).toBeLessThan(5)
		expect(clipAt(ashka, 4.99)).toMatch(/Attack|Slice|Chop/)
		expect(clipAt(guard, 4.99)).toBe('Idle_A')
		expect(clipAt(guard, 5.1)).toBe('Hit_A')
		expect(clipAt(guard, 8)).toBe('Idle_A')
		expect(film.notes).toEqual([])
	})

	it('that kills leaves them where they fell, whatever they were to do later', async () => {
		const film = filmOf()
		const [ashka, guard] = [await someone(film, 'cinderhart', 0, 0, ENEMY), await someone(film, 'shoalguard', 0, 1.6)]
		guard.walk(4.5, [{ x: 0, z: 20 }], { speed: 1 })
		film.strike(ashka, guard, 5, { kill: true })
		await planned(film)
		expect(clipAt(guard, 20)).toBe('Death_A')
		expect(guard.down(20)).toBe(true)
		// (half a metre on its way, and a quarter thrown back)
		expect(guard.place(20).z).toBeCloseTo(2.35, 2)
	})

	it('from afar leaves its shooter as long before as it flies, and one from too far away is told of', async () => {
		const film = filmOf()
		const [archer, guard] = [await someone(film, 'skyquiver', 0, 0, ENEMY), await someone(film, 'shoalguard', 0, 13)]
		const near = await someone(film, 'cinderhart', 0, 0, ENEMY)
		expect(film.strike(archer, guard, 5).begins).toBeLessThan(4.6)
		expect(film.notes).toEqual([])
		film.strike(near, guard, 9)
		expect(film.notes).toHaveLength(1)
		expect(reachOf(archer, guard)).toBeGreaterThan(reachOf(near, guard))
	})
})

describe('a fight in a film', () => {
	const fought = async () => {
		const film = filmOf()
		const some = await film.crowd(
			looks.shoalguard.model as ModelDef,
			[0, 2, 4, 6].map((x) => ({ x, z: 0 })),
			{ owner: PLAYER }
		)
		const others = await film.crowd(
			looks.shardrunner.model as ModelDef,
			[0, 2, 4, 6].map((x) => ({ x, z: 8 })),
			{ owner: ENEMY }
		)
		film.fight(some, others, 1, 16, { falls: [1, 3] })
		await planned(film)
		return { some, others }
	}

	it('has as many fall as told, by its end, and everybody meet', async () => {
		const { some, others } = await fought()
		expect([some, others].map((group) => group.filter((who) => who.down(16)).length)).toEqual([1, 3])
		expect([...some, ...others].filter((who) => who.down(1.5))).toEqual([])
		const nearest = Math.min(...others.map((who) => Math.hypot(who.place(5).x - some[0].place(5).x, who.place(5).z - some[0].place(5).z)))
		expect(nearest).toBeLessThan(4)
	})

	it('goes the same every time', async () => {
		const [first, second] = [await fought(), await fought()]
		const told = ({ some, others }: typeof first) => [...some, ...others].map((who) => [who.place(9), clipAt(who, 9), who.down(12)])
		expect(told(first)).toEqual(told(second))
	})
})

describe('a line in a film', () => {
	it('is there long enough to be read, and its mouth is shut once it is said', () => {
		const words = 'You said the sea would never reach this gate, and here we stand in it to the knees.'
		const long = readingTime(words)
		expect(words.split(' ').length / long).toBeLessThan(3)
		const said = syllablesOf(words, long)
		expect(said.length).toBeGreaterThan(15)
		expect(spokenFor(said)).toBeLessThan(long)
		expect(Math.max(...Array.from({ length: 40 }, (_, i) => mouthAt(said, i * 0.1)))).toBeGreaterThan(0.6)
		expect(mouthAt(said, long)).toBe(0)
	})

	it('is said by whoever is of the type, to whoever spoke before, and the next cuts it short', async () => {
		const film = filmOf()
		const [ashka, orsen] = [await someone(film, 'cinderhart', 0, 0, ENEMY), await someone(film, 'tidesworn', 0, 3)]
		const spans = talk(film, 1, [
			['cinderhart', 'You said the sea would never reach this gate.'],
			[orsen, 'It never did.']
		])
		line(film, spans[1][0] + 0.5, ashka, 'Liar!')
		await planned(film)
		expect(spans[1][0]).toBeGreaterThan(spans[0][1])
		expect(film.lines[0].actor).toBe(ashka)
		expect(ashka.acting.speaking(2)).toBe(true)
		expect(orsen.acting.speaking(2)).toBe(false)
		expect(film.lines[1].until).toBeLessThan(film.lines[2].at)
	})

	it('does not turn the back of who says it to the camera that is on them', async () => {
		const film = filmOf()
		// (both look south at the lens; the other stands far behind the one who speaks)
		const [orsen] = [await someone(film, 'tidesworn', 0, 0), await someone(film, 'cinderhart', 0.6, 5)]
		orsen.stand(0, { x: 0, z: 0 }, Math.PI)
		film.shot(0, 10, { x: 0, z: 0, h: 2.5, distance: 5, yaw: 0, pitch: 0, lens: 34 }, { of: [orsen] })
		line(film, 1, orsen, 'Is that yours, Ashka?')
		await planned(film)
		expect(Math.cos(orsen.facing(3) - Math.PI)).toBeGreaterThan(0.4)
	})

	it('is nobody\u2019s where its speaker is not in the film', async () => {
		const film = filmOf()
		// (a thing has no type, as a voice from outside the picture has nobody)
		await film.thing({ src: 'harrowfell/sheep.glb', scale: 1 }, { at: { x: 0, z: 0 } })
		line(film, 1, 'duskregent', 'I am not here.')
		line(film, 5, 'narrator', 'Nor am I.')
		await planned(film)
		expect(film.lines[1].actor).toBeUndefined()
		expect(film.lines[0].actor).toBeUndefined()
	})
})

describe('a shot of somebody', () => {
	const tree: SightThing = { kind: 'tree', id: 7 }

	it('has what stands before them out of its way from its first frame, and nothing where the land is meant', async () => {
		const film = filmOf(30, { between: (_from, _to, skip) => (skip?.(tree) ? [] : [tree]) })
		const orsen = await someone(film, 'tidesworn', 0, 0)
		const view = { x: 0, z: 0, h: 2, distance: 8, yaw: 180, pitch: 3, lens: 30 }
		film.shot(0, 4, view, { of: [orsen] })
		film.shot(4, 8, view, { of: [] })
		film.shot(8, 12, view)
		expect(film.shots.map((shot) => film.clearingOf(shot).things)).toEqual([[tree], [], [tree]])
	})

	it('has what the film wants gone out of the picture for its span, over a cut and in the middle of a shot', async () => {
		let cleared: readonly SightThing[] | null = null
		const mill: SightThing = { kind: 'doodad', id: 3 }
		const film = filmOf(30, { clear: (things) => void (cleared = things) })
		const view = { x: 0, z: 0, h: 2, distance: 8, yaw: 180, pitch: 3, lens: 30 }
		film.shot(0, 4, view, { of: [] })
		film.shot(4, 8, view, { of: [] })
		film.without(2, 6, [mill])
		await planned(film)
		const at = (second: number) => {
			film.time = second
			film['aim'](second)
			return cleared
		}
		expect([1, 2, 3.9, 4.1, 6, 5, 1].map(at)).toEqual([[], [mill], [mill], [mill], [], [mill], []])
	})

	it('looks at the eyes of who it is on, as high as they are drawn', async () => {
		const film = filmOf()
		const orsen = await someone(film, 'tidesworn', 0, 0)
		film.shot(0, 4, { on: orsen, eyes: -0.4, distance: 5, pitch: 0 }, { to: { eyes: 0 } })
		const high = EYES.tidesworn * (looks.tidesworn.model?.scale ?? 0)
		expect(orsen.eyes).toBeCloseTo(high, 5)
		expect([0, 4].map((at) => film.lensAt(film.shots[0], at).eye.y - high)).toEqual([expect.closeTo(-0.4, 5), expect.closeTo(0, 5)])
	})

	it('leaves out whoever nobody named and stands before them, unless they are to be kept', async () => {
		const film = filmOf(30, {})
		const [orsen, guard] = [await someone(film, 'tidesworn', 0, 0), await someone(film, 'shoalguard', 0, -3)]
		// (the camera south of them both, looking north)
		const view = { x: 0, z: 0, h: 1.6, distance: 8, yaw: 0, pitch: 2, lens: 30 }
		film.shot(0, 4, view, { of: [orsen] })
		film.shot(4, 8, view, { of: [orsen], keep: [guard] })
		expect(film.shots.map((shot) => film.clearingOf(shot).actors)).toEqual([[guard], []])
	})

	it('leaves out whoever stands beside the picture with something in hand that reaches into it, and nobody who is in it', async () => {
		const film = filmOf(30, {})
		const [ashka] = [await someone(film, 'cinderhart', 0, 0), await someone(film, 'shoalguard', 1.2, 1.5)]
		const beside = await someone(film, 'tidesworn', 2.2, -2)
		film.shot(0, 4, { x: 0, z: 0, h: 2.7, distance: 4.2, yaw: 0, pitch: 1, lens: 34 }, { of: [ashka] })
		expect(film.clearingOf(film.shots[0]).actors).toEqual([beside])
	})
})

describe('the eyes of the named', () => {
	/** How high the joint `lids` of a model is: none of those over it is turned or sized at rest */
	function lidsOf(type: string): number {
		const packed = readFileSync(new URL(`../../../packages/folk/public/models/folk/${type}.glb`, import.meta.url))
		const file = packed[0] === 0x1f ? gunzipSync(packed) : packed
		const { nodes } = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as {
			nodes: { name?: string; children?: number[]; translation?: number[] }[]
		}
		let height = 0
		for (let at = nodes.findIndex(({ name }) => name === 'lids'); at >= 0; at = nodes.findIndex(({ children }) => children?.includes(at)))
			height += nodes[at].translation?.[1] ?? 0
		return height
	}

	it('are where their models have them, for a close shot to find the face', () => {
		for (const [type, height] of Object.entries(EYES))
			expect(Math.abs(lidsOf(type) - height), `${type}: ${lidsOf(type).toFixed(3)}`).toBeLessThan(0.02)
	})
})
