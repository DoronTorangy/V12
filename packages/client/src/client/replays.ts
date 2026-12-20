import { indexedStore } from './store'
import { type KeptStorage, pageStorage } from './storage'
import type { Replay } from '@v12-engine/engine'

/*
 * Replays kept in this browser (see the engine's `recordGame`), and as files: in IndexedDB as saves are, in a database
 * of their own, compressed where the browser can (gzip), as a game of minutes is megabytes of what changed in it
 */

/**
 * A replay kept in this browser: when and what it is, its size and its data
 *
 * @beta
 */
export interface KeptReplay {
	/** Unique id the replay is kept under */
	id: string
	/** The scene it was played in, by name, and the game */
	name: string
	/** The game the replay is of, by id (`Rules.id`) */
	game: string
	/** Milliseconds since 1970, and seconds of the game it lasts */
	at: number
	/** How long the game lasts, in seconds of play */
	seconds: number
	/** Bytes as kept */
	size: number
	/** The replay, as JSON, gzipped where the browser can */
	data: Blob
	/** Whether `data` is gzipped */
	compressed: boolean
}

/**
 * A replay kept, without itself in it: what a list of them shows
 *
 * @beta
 */
export type ReplaySummary = Omit<KeptReplay, 'data'>

/** In a database of their own, the replay's data kept apart from the rest of the record, which is what a list reads */
/** The replays kept under an app's name (`KeptStorage.database`): one store for each */
const replaysOf = (storage: KeptStorage) => indexedStore<KeptReplay>('replays', 'replays', 'data', storage)

const canCompress = typeof CompressionStream !== 'undefined'
/** Replays kept at most: the newest */
const MOST = 20

/** A replay as a blob of JSON, gzipped where the browser can */
async function pack(replay: Replay): Promise<{ data: Blob; compressed: boolean }> {
	const json = new Blob([JSON.stringify(replay)], { type: 'application/json' })
	if (!canCompress) return { data: json, compressed: false }
	return { data: await new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).blob(), compressed: true }
}

/** A replay out of a blob: gzipped (it starts so) or plain JSON */
export async function unpack(data: Blob): Promise<Replay> {
	const head = new Uint8Array(await data.slice(0, 2).arrayBuffer())
	const gzipped = head[0] === 0x1f && head[1] === 0x8b
	const text = gzipped ? await new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await data.text()
	const replay = JSON.parse(text) as Replay
	// of frames (what a watcher was sent), or of commands (its start and what its players told it)
	const frames = replay.format === 1 && Array.isArray(replay.frames)
	const commands = replay.format === 2 && typeof replay.start === 'string' && Array.isArray(replay.commands)
	if (!frames && !commands) throw new Error('This is not a replay')
	return replay
}

/**
 * Keeps a replay in this browser, under a name. What was kept
 *
 * @internal
 */
export async function keepReplay(replay: Replay, name: string, storage: KeptStorage = pageStorage): Promise<ReplaySummary> {
	const { data, compressed } = await pack(replay)
	const kept: KeptReplay = {
		id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
		name,
		game: replay.game,
		at: Date.now(),
		seconds: Math.round((replay.to - replay.from) / replay.tickRate),
		size: data.size,
		data,
		compressed
	}
	await replaysOf(storage).write(kept)
	// the oldest go, past the most kept
	for (const old of (await listReplays()).slice(MOST)) await deleteReplay(old.id)
	const { data: _, ...summary } = kept
	return summary
}

/**
 * The replays kept in this browser, newest first
 *
 * @beta
 */
export async function listReplays(storage: KeptStorage = pageStorage): Promise<ReplaySummary[]> {
	const all = (await replaysOf(storage).heads!()) as ReplaySummary[]
	return all.sort((a, b) => b.at - a.at)
}

/**
 * Reads one kept replay in full from `storage` by its id; undefined where there is none
 *
 * @internal
 */
export async function loadReplay(id: string, storage: KeptStorage = pageStorage): Promise<Replay | undefined> {
	const kept = await replaysOf(storage).read(id)
	return kept && unpack(kept.data)
}

/**
 * Removes the kept replay with that id from `storage`
 *
 * @internal
 */
export const deleteReplay = (id: string, storage: KeptStorage = pageStorage): Promise<undefined> =>
	replaysOf(storage)
		.remove(id)
		.then(() => undefined)

/**
 * Hands a kept replay to the browser to save as a file
 *
 * @internal
 */
export async function downloadReplay(id: string, storage: KeptStorage = pageStorage): Promise<void> {
	const kept = await replaysOf(storage).read(id)
	if (!kept) return
	const link = document.createElement('a')
	link.href = URL.createObjectURL(kept.data)
	link.download = `${kept.name.replace(/[^\w-]+/g, '-')}-${new Date(kept.at).toISOString().slice(0, 16).replace(/:/g, '')}.${kept.compressed ? 'wcreplay.gz' : 'wcreplay.json'}`
	link.click()
	setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
