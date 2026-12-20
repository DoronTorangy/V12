/**
 * Refs, params, conditions, the game's state (cinematic plan A5): a follow of the player's hero nearest the gate follows
 * the right one of two, found when the clip runs (not when the cinematic began); a `when` on a param leaves a line out;
 * a missing required param is said once and what needs it is left out; refs by name, param (an id, a name, a point),
 * region, camera and code; conditions on a ref alive, any, all, not and a hook; a script's filter; `cut.state`; refs
 * of the file checked
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it, vi } from 'vitest'
import {
	type CinematicHost,
	type CinematicPose,
	CinematicPlayer,
	Cut,
	type CutEntity,
	type LineInfo,
	DialogQueue,
	readCinematic,
	readRef
} from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'
import { Logger } from '@v12-engine/engine'

/** A stage of plain data: two heroes of the player's, a foe, a region and a view; the lines said written down */
function staged() {
	let pose: CinematicPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
	const entities: CutEntity[] = [
		{ id: 1, type: 'hero', owner: 1, x: 10, z: 0, mine: true, enemy: false, name: 'aldric' },
		{ id: 2, type: 'hero', owner: 1, x: 90, z: 0, mine: true, enemy: false },
		{ id: 3, type: 'hero', owner: 2, x: 100, z: 0, mine: false, enemy: true },
		{ id: 4, type: 'footman', owner: 1, x: 95, z: 5, mine: true, enemy: false }
	]
	const said: LineInfo[] = []
	const dialog = new DialogQueue({ show: (line) => (said.push(line), () => {}) })
	const stage = {
		...nullCinematicStage(),
		camera: { pose: () => pose, setPose: (next: CinematicPose) => void (pose = next), shake: () => {} },
		where: (id: number) => {
			const found = entities.find((entity) => entity.id === id)
			return found && { x: found.x, z: found.z }
		},
		named: (name: string) => entities.find((entity) => entity.name === name)?.id,
		entities: () => entities,
		region: (name: string) => (name === 'gate' ? { x: 100, z: 0 } : undefined),
		view: (name: string) => (name === 'keep' ? { x: 5, z: 5, distance: 30, yaw: 1, pitch: 1 } : undefined),
		playClip: () => false,
		dialog,
		words: (text: string) => text
	} as Stage
	const cut = new Cut(stage)
	cut.log = new Logger({ level: 'error' })
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) cut.frame(1 / 60)
	}
	return { cut, stage, entities, said, pose: () => pose, frames }
}

describe('refs', () => {
	it('follows the player’s hero nearest the gate, found as the clip runs', () => {
		const { cut, entities, pose, frames } = staged()
		const def = readCinematic({
			id: 'gate',
			refs: { hero: { query: { type: 'hero', owner: 'me', nearest: { region: 'gate' } } } },
			lanes: [{ id: 'camera', kind: 'camera', items: [{ at: 1, for: 3, follow: 'hero', lag: 0 }] }]
		})
		void cut.play(def).catch(() => {})
		// by the time the follow starts, the first hero has gone nearer the gate than the second
		frames(0.5)
		entities[0].x = 99
		frames(1)
		expect(pose().x).toBeCloseTo(99)
		// the enemy's hero, nearer still, is not the player's
		expect(cut.ref('hero')?.entity).toBe(1)
	})

	it('resolves by name, param (an id, a name, a point), region, camera and code', () => {
		const { cut } = staged()
		void cut
			.play(
				readCinematic({
					id: 'refs',
					refs: {
						a: { name: 'aldric' },
						byId: { param: 'id' },
						byName: { param: 'who' },
						spot: { param: 'where' },
						gate: { region: 'gate' },
						keep: { camera: 'keep' },
						boss: { code: 'boss' },
						near: { query: { owner: 'me', near: 'gate', within: 8, type: 'footman' } }
					},
					lanes: []
				})
			)
			.catch(() => {})
		cut.params = { id: 2, who: 'aldric', where: { x: 7, z: 8 } }
		cut.resolve('boss', () => 3)
		expect(cut.ref('a')).toEqual({ entity: 1 })
		expect(cut.ref('byId')?.entity).toBe(2)
		expect(cut.ref('byName')?.entity).toBe(1)
		expect(cut.ref('spot')?.point).toEqual({ x: 7, z: 8 })
		expect(cut.ref('gate')?.point).toEqual({ x: 100, z: 0 })
		expect(cut.ref('keep')?.pose).toMatchObject({ x: 5, z: 5 })
		expect(cut.ref('boss')?.entity).toBe(3)
		expect(cut.ref('near')?.entity).toBe(4)
		// a lane names a unit by a ref as by a name
		expect(cut.entity('boss')).toBe(3)
		expect(cut.state.entities()).toHaveLength(4)
		expect(cut.state.get(3)?.enemy).toBe(true)
	})

	it('reads refs of the file, and says what is wrong', () => {
		expect(readRef({ query: { type: 'hero' } }, 'r')).toEqual({ query: { type: 'hero' } })
		expect(() => readRef({ name: 'a', param: 'b' }, 'r')).toThrow(/one of/)
		expect(() => readRef({ region: 3 }, 'r')).toThrow(/name/)
		expect(() => readCinematic({ id: 'x', refs: { a: 'hero' }, lanes: [] })).toThrow(/ref/)
	})
})

describe('params and conditions', () => {
	const lines = (when?: Record<string, unknown>) =>
		readCinematic({
			id: 'lines',
			params: { hard: { kind: 'toggle', default: false }, hero: { kind: 'unit', required: true } },
			lanes: [
				{
					id: 'dialog',
					kind: 'dialog',
					items: [
						{ at: 0, for: 0.5, speaker: 's', text: 'always' },
						{ at: 0.5, for: 0.5, speaker: 's', text: 'only when hard', ...(when && { when }) }
					]
				}
			]
		})

	it('a when on a param leaves a line out; a missing required param is said once', async () => {
		const { cut, said, frames } = staged()
		const warn = vi.spyOn(cut.log, 'warn')
		void cut.play(lines({ param: 'hard' })).catch(() => {})
		frames(1.2)
		expect(said.map((line) => line.text)).toEqual(['always'])
		expect(warn.mock.calls.filter(([, message]) => String(message).includes('"hero"'))).toHaveLength(1)
		cut.seek(0)
		frames(1.2)
		expect(warn.mock.calls.filter(([, message]) => String(message).includes('"hero"'))).toHaveLength(1)
		const hard = staged()
		hard.cut.params = { hard: true, hero: 1 }
		void hard.cut.play(lines({ param: 'hard' })).catch(() => {})
		hard.frames(1.2)
		expect(hard.said.map((line) => line.text)).toEqual(['always', 'only when hard'])
	})

	it('a ref alive, any, all, not, a hook; and a script’s filter', () => {
		const run = (when: Record<string, unknown>, setUp?: (cut: Cut) => void) => {
			const { cut, said, frames, entities } = staged()
			entities.splice(2, 1)
			setUp?.(cut)
			void cut.play(lines(when)).catch(() => {})
			frames(1.2)
			return said.length === 2
		}
		expect(run({ ref: 'aldric', alive: true })).toBe(true)
		expect(run({ ref: 'nobody' })).toBe(false)
		expect(run({ ref: 'nobody', alive: false })).toBe(true)
		expect(run({ any: [{ param: 'hard' }, { ref: 'aldric' }] })).toBe(true)
		expect(run({ all: [{ param: 'hard' }, { ref: 'aldric' }] })).toBe(false)
		expect(run({ not: { param: 'hard' } })).toBe(true)
		expect(run({ hook: 'awake' }, (cut) => cut.condition('awake', () => true))).toBe(true)
		expect(run({ hook: 'awake' }, (cut) => cut.condition('awake', () => false))).toBe(false)
		expect(run({ param: 'hard', equals: false })).toBe(true)
		const { cut, said, frames } = staged()
		cut.filter((clip) => clip.text !== 'always')
		void cut.play(lines()).catch(() => {})
		frames(1.2)
		expect(said.map((line) => line.text)).toEqual(['only when hard'])
	})

	it('the director hands the cut its params and the entry’s code for refs and conditions', async () => {
		const def = readCinematic({
			id: 'td.boss',
			refs: { boss: { code: 'boss' } },
			lanes: [{ id: 'units', kind: 'units', items: [{ at: 0, unit: 'boss', clip: 'roar', when: { hook: 'angry' } }] }],
			length: 0.2
		})
		const played: number[] = []
		const host = {
			stage: {
				...nullCinematicStage(),
				camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
				where: () => undefined,
				playClip: (id: number) => (played.push(id), true)
			},
			log: new Logger({ level: 'error' }),
			entry: (id: string) => (id === 'td.boss' ? { def, resolve: { boss: () => 42 }, conditions: { angry: () => true } } : undefined),
			hold: () => () => {},
			lockInput: () => () => {},
			hideHud: () => () => {},
			frame: () => {},
			camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, easeTo: () => {} },
			held: () => false,
			preload: () => Promise.resolve()
		} as CinematicHost
		const playing = new CinematicPlayer(host).play('td.boss', { params: { level: 3 } })
		expect(playing.cut.params).toEqual({ level: 3 })
		expect(played).toEqual([42])
	})
})
