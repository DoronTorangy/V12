import type { MapPack } from '@v12-engine/client'
import type { Registry, Replay } from '@v12-engine/engine'

/*
 * Replays of Play here (EQ11): a game played over the editor is recorded, as a game played in the page is, and kept
 * once it is stopped among the map's own files as `replays/<date>.json` (`<map>.files/replays/` beside the map, a
 * `.vgmap`'s `assets/replays/`, the browser's pack of the map), listed in the Play menu, and opened in the editor in
 * the game's place: the client's playback (`watchReplay`), with its bar.
 */

/** Where in a map's files its replays are */
const REPLAYS = 'replays/'
const REPLAY_FILE = '.json'
const REPLAY = /^replays\/[a-z0-9_][a-z0-9_.-]*\.json$/i

/**
 * The path of a replay in the map's files, by its name: `replays/<name>.json`
 *
 * @beta
 */
export const replayPath = (name: string): string => `${REPLAYS}${name}${REPLAY_FILE}`

/**
 * Whether a path of the map's files is a replay's
 *
 * @beta
 */
export const isReplayPath = (path: string): boolean => REPLAY.test(path)

/**
 * The names of the replays in a map's files, the newest first (they are named by when they were played)
 *
 * @beta
 */
export const replaysIn = (pack: MapPack): string[] =>
	Object.keys(pack)
		.filter(isReplayPath)
		.map((path) => path.slice(REPLAYS.length, -REPLAY_FILE.length))
		.sort()
		.reverse()

const two = (n: number) => String(n).padStart(2, '0')

/**
 * The name of a replay played at a moment, as this computer tells the time: `2026-10-29-0715`, then the seconds where
 * that is taken (`taken`)
 *
 * @beta
 */
export function replayName(at: Date, taken: readonly string[] = []): string {
	const minute = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}`
	if (!taken.includes(minute)) return minute
	const second = `${minute}${two(at.getSeconds())}`
	let name = second
	for (let n = 2; taken.includes(name); n++) name = `${second}-${n}`
	return name
}

/**
 * A replay as the bytes of its file: its JSON
 *
 * @beta
 */
export const replayBytes = (replay: Replay): Uint8Array => new TextEncoder().encode(JSON.stringify(replay))

/**
 * The replay a file of the map's holds, or why it is none to open (`problem`): not a replay, or another game's
 *
 * @beta
 */
export function readReplayFile(bytes: Uint8Array, registry: Pick<Registry, 'game'>): { replay: Replay } | { problem: string } {
	let replay: Replay
	try {
		replay = JSON.parse(new TextDecoder().decode(bytes)) as Replay
	} catch {
		return { problem: 'It is not a replay: not JSON' }
	}
	const frames = replay?.format === 1 && Array.isArray(replay.frames)
	const commands = replay?.format === 2 && typeof replay.start === 'string' && Array.isArray(replay.commands)
	if (!frames && !commands) return { problem: 'It is not a replay the editor reads' }
	if (replay.game !== registry.game) return { problem: `It is a replay of another game (${replay.game})` }
	return { replay }
}
