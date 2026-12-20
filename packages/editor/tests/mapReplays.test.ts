import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, createWorldFromMap, LocalSession, recordCommands, type Replay, runReplay } from '@v12-engine/engine'
import { fixtureGame, run } from '@v12-engine/engine/testing'
import type { MapPack } from '@v12-engine/client'
import { EditorPlaying, type PlayingHost } from '#editor/editor/parts/playing'
import { isReplayPath, readReplayFile, replayBytes, replayName, replayPath, replaysIn } from '#editor/editor/mapReplays'
import { isMapFilePath } from '#editor/editor/testPoints'

const PLAYER = 1
const game = fixtureGame()
const registry = createRegistry(game)

/** As much of an editor as the replays ask: the map and its files, the shell that watches one, what it says */
function host(map = createMap({ width: 48, depth: 48, players: 2 }), session?: LocalSession) {
	const said: string[] = []
	const watched: [Replay, string][] = []
	const written: string[] = []
	const made = {
		map,
		played: session && { session },
		pack: {} as MapPack,
		registry,
		options: { rules: game },
		doc: { terrainVersion: 0, history: { open: false } },
		say: (text: string) => void said.push(text),
		changes: { mark: () => {} },
		shell: { watchReplay: (replay: Replay, name: string) => void watched.push([replay, name]) },
		mapFiles: {
			keepFile: async (path: string, data: Uint8Array) => {
				made.pack = { ...made.pack, [path]: data }
				written.push(path)
				return true
			},
			removeFromPack: (path: string) => {
				const { [path]: _, ...rest } = made.pack
				made.pack = rest
			}
		}
	}
	return { made, said, watched, written, plays: new EditorPlaying(made as unknown as PlayingHost) }
}

/** A game played here as the editor plays it, its map edited while it plays, recorded */
async function playedAndRecorded() {
	const map = createMap({ width: 48, depth: 48, players: 2 })
	map.objects.push({ id: 7, type: 'soldier', owner: PLAYER, x: 10, z: 10, facing: 0, scale: 1 })
	const world = await createWorldFromMap({ map, rules: game, seed: 1 })
	const session = new LocalSession(world, PLAYER, { debug: true })
	const recorder = recordCommands(world, { player: PLAYER, every: 10 })
	const editor = host(map, session)
	editor.plays.followEdits()
	run(world, 1)
	// placed, moved, the ground raised, while it plays (EQ10)
	map.objects.push({ id: 9, type: 'archer', owner: PLAYER, x: 20, z: 20, facing: 0, scale: 1 })
	map.objects[0] = { ...map.objects[0], x: 16 }
	map.ground[30 * 49 + 30] = 3
	editor.made.doc.terrainVersion++
	editor.plays.pushEdits()
	run(world, 2)
	return { world, editor, replay: recorder.stop() }
}

describe('replays of Play here among the map’s files (EQ11)', () => {
	it('are in replays/, named by when they were played, the newest first', () => {
		expect(replayPath('2026-10-29-0715')).toBe('replays/2026-10-29-0715.json')
		expect(isReplayPath('replays/2026-10-29-0715.json')).toBe(true)
		for (const path of ['replays/deep/a.json', 'replays/a.txt', 'replays/../a.json', 'a.json']) expect(isReplayPath(path)).toBe(false)
		expect(isMapFilePath('replays/2026-10-29-0715.json')).toBe(true)
		const at = new Date(2026, 9, 29, 7, 15, 42)
		expect(replayName(at)).toBe('2026-10-29-0715')
		expect(replayName(at, ['2026-10-29-0715'])).toBe('2026-10-29-071542')
		expect(replayName(at, ['2026-10-29-0715', '2026-10-29-071542'])).toBe('2026-10-29-071542-2')
		const pack = {
			[replayPath('2026-10-28-2200')]: new Uint8Array(),
			[replayPath('2026-10-29-0715')]: new Uint8Array(),
			'tests/a.save.json': new Uint8Array()
		}
		expect(replaysIn(pack)).toEqual(['2026-10-29-0715', '2026-10-28-2200'])
	})

	it('keeps what was played and edited while it played, and it plays back the same', async () => {
		const { world, replay } = await playedAndRecorded()
		const { world: again, apart } = await runReplay(replay, { rules: game })
		expect(apart).toBeNull()
		expect(again.tick).toBe(world.tick)
		expect(again.find({ type: 'archer' })).toHaveLength(1)
		expect(again.terrain.vertexHeight(30, 30)).toBe(world.terrain.vertexHeight(30, 30))
	})

	it('is kept with the map, read, watched here and taken away; another game’s or none is refused', async () => {
		const { replay } = await playedAndRecorded()
		const { made, said, watched, written, plays } = host()
		const name = await plays.keepReplay(replay, new Date(2026, 9, 29, 7, 15))
		expect(name).toBe('2026-10-29-0715')
		expect(written).toEqual(['replays/2026-10-29-0715.json'])
		expect(said.at(-1)).toBe('Kept the replay 2026-10-29-0715 with the map')
		expect(await plays.keepReplay(replay, new Date(2026, 9, 29, 7, 15, 3))).toBe('2026-10-29-071503')
		expect(plays.replays()).toEqual(['2026-10-29-071503', '2026-10-29-0715'])
		expect(plays.watchReplay('2026-10-29-0715')).toBe(true)
		expect(watched[0][1]).toBe('2026-10-29-0715')
		expect(watched[0][0].to).toBe(replay.to)
		plays.removeReplay('2026-10-29-071503')
		expect(plays.replays()).toEqual(['2026-10-29-0715'])
		expect(plays.watchReplay('nothing')).toBe(false)
		expect(said.at(-1)).toBe('The map has no replay nothing')
		made.pack = { ...made.pack, [replayPath('other')]: replayBytes({ ...replay, game: 'chess' }) }
		expect(plays.watchReplay('other')).toBe(false)
		expect(said.at(-1)).toContain('another game (chess)')
		expect(readReplayFile(new TextEncoder().encode('{"format":9}'), registry)).toEqual({ problem: 'It is not a replay the editor reads' })
	})
})
