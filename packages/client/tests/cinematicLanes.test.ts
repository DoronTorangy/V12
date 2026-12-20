/**
 * Lanes as plugins (cinematic plan A3): the client's own lanes are `LaneDef`s like a game's, held to the public lane
 * API; the units lane plays clips and sends orders; a lane of a game's own plays from a def; a game's lane
 * takes a built-in's place
 */
import { fake } from '#client/api/testing'
import { nullCinematicStage } from '#client/client/cinematic'
import { readdirSync, readFileSync } from 'node:fs'
import { oneOf, text } from '@v12-engine/engine'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANE_KINDS, BUILT_IN_LANES, type CameraPose, type Clip, Cut, defineLane, LaneRegistry, readCinematic } from '@v12-engine/client'
import type { PlayerCommand } from '@v12-engine/engine'
import type { Stage } from '#client/client/cinematic'

const LANES_DIR = join(__dirname, '../src/client/cinematics/lanes')
const pose = (x: number): CameraPose => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })

/** A lane of a game's own, made as the client's are: everyone of a side cheers at a moment (as melee's does) */
const cheerLane = defineLane<Clip & { who: 'me' | 'enemy' | 'everyone'; clip?: string }>({
	kind: 'game.cheer',
	name: 'Cheer',
	read: (item, what) => ({
		...item,
		who: oneOf('me', 'enemy', 'everyone')(item.who ?? 'everyone', `${what}.who`),
		...(item.clip !== undefined && { clip: text(item.clip, `${what}.clip`) })
	}),
	run(cut, item, from) {
		if (from > 0) return
		const state = cut.lane('game.cheer').state as { cheered?: number }
		state.cheered = (state.cheered ?? 0) + 1
		for (const id of cut.stage.units?.(item.who) ?? []) cut.stage.playClip(id, item.clip ?? 'cheer')
	}
})

/** A stage of plain data: what the lanes did to it is written down */
function staged(lanes?: LaneRegistry, director = false) {
	let at = pose(0)
	const did: string[] = []
	const sent: PlayerCommand[] = []
	const directed: Record<string, unknown>[] = []
	const stage = fake<Stage>({
		...nullCinematicStage(),
		...(director && { directs: () => true, direct: (command: Record<string, unknown>) => void directed.push(command) }),
		camera: { pose: () => at, setPose: (next: CameraPose) => (at = next), shake: () => {} },
		named: (name: string) => ({ hero: 7, gate: 9 })[name],
		units: (who: string) => (who === 'me' ? [1, 2] : who === 'enemy' ? [3] : [1, 2, 3]),
		where: () => undefined,
		...(lanes && { lanes }),
		playClip: (id: number, clip: string, options?: { loop?: boolean; from?: number }) => (
			did.push(`clip ${id} ${clip}${options?.loop ? ' loop' : ''}${options?.from ? ` from ${options.from.toFixed(1)}` : ''}`),
			true
		),
		releaseClip: (id: number) => did.push(`release ${id}`),
		say: () => () => {},
		send: (command: PlayerCommand) => sent.push(command),
		hide: (id: number, hidden: boolean) => did.push(`${hidden ? 'hide' : 'show'} ${id}`),
		tint: (id: number, color: unknown) => did.push(`tint ${id} ${color ? 'on' : 'off'}`),
		flash: (id: number) => did.push(`flash ${id}`),
		fx: (name: string, options: { on?: number }) => (
			did.push(`fx ${name} on ${options.on}`),
			{ stop: () => did.push(`fx ${name} stopped`), hold: () => {}, done: new Promise<void>(() => {}), length: Infinity }
		)
	})
	const cut = new Cut(stage)
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		await Promise.resolve()
	}
	return { cut, run, did, sent, directed, x: () => at.x }
}

describe('lanes as plugins', () => {
	it("are the client's own lanes too: one file each, importing only the public lane API (and the engine's checkers, as a game's lane does)", () => {
		const files = readdirSync(LANES_DIR).filter((file) => file.endsWith('.ts') && file !== 'index.ts')
		expect(files.length).toBe(BUILT_IN_LANES.length)
		for (const file of files) {
			const source = readFileSync(join(LANES_DIR, file), 'utf8')
			const imports = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1])
			expect(imports, `${file} imports ${imports.join(', ')}`).toEqual(
				imports.filter((from) => from === '#client/client/cinematics/api' || from === '@v12-engine/engine')
			)
		}
		expect(BUILT_IN_LANE_KINDS).toEqual(BUILT_IN_LANES.map((lane) => lane.kind))
		// each is drawn by the editor: a colour at least
		for (const lane of BUILT_IN_LANES) expect(lane.editor?.color, lane.kind).toMatch(/^#/)
	})

	it("reads each lane's items by the lane's own reader, with the path of what is wrong", () => {
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'd', kind: 'dialog', items: [{ at: 0, text: 'hi' }] }] })).toThrow(
			'x.lanes[0].items[0].speaker is text'
		)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'camera', items: [{ at: 0, value: { x: 1 } }] }] })).toThrow(
			'x.lanes[0].items[0].value.z is a number'
		)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'u', kind: 'units', items: [{ at: 0, unit: 'hero', to: 'far' }] }] })).not.toThrow()
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'u', kind: 'units', items: [{ at: 0, unit: 'hero', tint: 'red' }] }] })).toThrow(
			'x.lanes[0].items[0].tint is a colour'
		)
		expect(() => readCinematic({ id: 'x', lanes: [{ id: 'f', kind: 'fx', items: [{ at: 0, fx: 'fire' }] }] })).toThrow(
			'x.lanes[0].items[0].where is a point'
		)
		// a game's lane handed in reads its own; a kind only is known and kept as it is
		expect(() =>
			readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'game.cheer', items: [{ at: 0, who: 'them' }] }] }, { lanes: [cheerLane] })
		).toThrow('x.lanes[0].items[0].who is one of me, enemy, everyone')
		const read = readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'game.cheer', items: [{ at: 0 }] }] }, { lanes: [cheerLane] })
		expect(read.lanes[0].items[0]).toEqual({ at: 0, who: 'everyone' })
	})

	it('units, with a director: puts down, changes and orders anyone’s units as the director’s commands (campaign plan CI1)', async () => {
		const { cut, run, sent, directed } = staged(undefined, true)
		// (the player gives the cut the cinematic's id: what the rules know it by)
		cut.id = 'intro'
		const def = readCinematic({
			id: 'intro',
			length: 2,
			lanes: [
				{
					id: 'u',
					kind: 'units',
					items: [
						{ at: 0, unit: 'rider', spawn: 'knight', owner: 2, place: { x: 5, z: 6 }, facing: 1.2 },
						{ at: 0.2, unit: 'gate', invulnerable: true, scale: 1.5, owner: 1, facing: 0.5 },
						{ at: 0.4, unit: 'gate', teleport: true, place: { x: 9, z: 9 } },
						{ at: 0.6, unit: 'hero', order: 'move', to: { x: 10, z: 20 } },
						{ at: 0.6, unit: 'hero', order: 'cast', to: 'gate' },
						{ at: 0.8, unit: 'gate', kill: true },
						{ at: 1, unit: 'hero', remove: true }
					]
				}
			]
		})
		void cut.play(def)
		await run(1.2)
		expect(directed).toEqual([
			{ cinematic: 'intro', action: 'spawn', unitType: 'knight', owner: 2, at: { x: 5, z: 6 }, facing: 1.2, name: 'rider' },
			{ cinematic: 'intro', action: 'invulnerable', unit: 9, on: true },
			{ cinematic: 'intro', action: 'scale', unit: 9, scale: 1.5 },
			{ cinematic: 'intro', action: 'owner', unit: 9, owner: 1 },
			{ cinematic: 'intro', action: 'facing', unit: 9, facing: 0.5 },
			{ cinematic: 'intro', action: 'teleport', unit: 9, at: { x: 9, z: 9 } },
			{ cinematic: 'intro', action: 'order', unit: 7, order: 'move', at: { x: 10, z: 20 } },
			{ cinematic: 'intro', action: 'kill', unit: 9 },
			{ cinematic: 'intro', action: 'remove', unit: 7 }
		])
		// an order the director does not give stays the player's
		expect(sent).toEqual([{ type: 'order', entities: [7], order: { type: 'cast', target: 9 } }])
	})

	it('units, without a director: what it would do to the game is said in the log and left out', async () => {
		const { cut, run, sent } = staged()
		const warned: string[] = []
		cut.log = { ...cut.log, warn: (_area: string, message: string) => void warned.push(message) } as typeof cut.log
		void cut.play(readCinematic({ id: 'intro', length: 1, lanes: [{ id: 'u', kind: 'units', items: [{ at: 0, unit: 'hero', kill: true }] }] }))
		await run(0.2)
		expect(sent).toEqual([])
		expect(warned).toEqual(['the game has no director (directorPack): what the item does to the game is left out'])
	})

	it('units: plays a clip, sends an order as a command, hides, tints and plays an effect for a stretch', async () => {
		const { cut, run, did, sent } = staged()
		const def = readCinematic({
			id: 'x',
			length: 3,
			lanes: [
				{
					id: 'u',
					kind: 'units',
					items: [
						{ at: 0, unit: 'hero', clip: 'cheer' },
						{ at: 0.5, unit: 'hero', order: 'move', to: { x: 10, z: 20 }, facing: 1 },
						{ at: 0.5, unit: 'hero', order: 'attack', to: 'gate' },
						{ at: 1, for: 1, unit: 'hero', hidden: true, tint: [1, 0, 0], fx: 'glow' },
						{ at: 1, unit: 'nobody', clip: 'cheer' },
						{ at: 2, unit: 'hero', clip: 'dance', loop: true, for: 0.5, flash: [1, 1, 1] }
					]
				}
			]
		})
		void cut.play(def)
		await run(0.6)
		expect(did).toEqual(['clip 7 cheer'])
		expect(sent).toEqual([
			{ type: 'order', entities: [7], order: { type: 'move', point: { x: 10, z: 20 }, facing: 1 } },
			{ type: 'order', entities: [7], order: { type: 'attack', target: 9 } }
		])
		await run(0.5)
		expect(did.slice(1)).toEqual(['hide 7', 'tint 7 on', 'fx glow on 7'])
		await run(1)
		// the item of a second ends as the next begins: one moment, either order
		expect(did.slice(4).sort()).toEqual(['show 7', 'tint 7 off', 'fx glow stopped', 'clip 7 dance loop', 'flash 7'].sort())
		await run(0.6)
		expect(did.slice(9)).toEqual(['release 7'])
		// seeked into the clip: played from part way, the order not sent again
		cut.seek(0.2)
		await run(1 / 60)
		expect(did.slice(10)).toEqual(['clip 7 cheer from 0.2'])
		expect(sent).toHaveLength(2)
	})

	it("plays a lane of the game's own from a def, keeping what it counts in the cut", async () => {
		const registry = new LaneRegistry([...BUILT_IN_LANES, cheerLane])
		expect(registry.kinds()).toContain('game.cheer')
		const { cut, run, did } = staged(registry)
		const def = readCinematic(
			{
				id: 'x',
				lanes: [
					{
						id: 'c',
						kind: 'game.cheer',
						items: [
							{ at: 0, who: 'me' },
							{ at: 1, who: 'enemy', clip: 'taunt' }
						]
					}
				]
			},
			{ lanes: [cheerLane] }
		)
		void cut.play(def)
		await run(1.1)
		expect(did).toEqual(['clip 1 cheer', 'clip 2 cheer', 'clip 3 taunt'])
		expect(cut.lane('game.cheer').state.cheered).toBe(2)
		cut.skip()
		expect(cut.lane('game.cheer').state.cheered).toBeUndefined()
		// a stage without the game's lanes passes the lane over, and over a lane no one plays yet
		const plain = staged()
		void plain.cut.play(readCinematic({ id: 'y', lanes: [{ id: 's', kind: 'screen', items: [{ at: 0, letterbox: 2.39 }] }, ...def.lanes] }))
		await plain.run(1.1)
		expect(plain.did).toEqual([])
	})

	it("lets a game put its own lane in a built-in's place", async () => {
		const quietDialog = defineLane({
			kind: 'dialog',
			name: 'Quiet',
			run: (cut, item) => void cut.stage.playClip(7, `mouth ${(item as unknown as { text: string }).text}`)
		})
		const { cut, run, did } = staged(new LaneRegistry([...BUILT_IN_LANES, quietDialog]))
		void cut.play(readCinematic({ id: 'x', lanes: [{ id: 'd', kind: 'dialog', items: [{ at: 0, speaker: 's', text: 'hi' }] }] }))
		await run(0.1)
		expect(did).toEqual(['clip 7 mouth hi'])
	})
})
