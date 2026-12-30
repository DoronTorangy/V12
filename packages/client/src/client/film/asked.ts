/**
 * A video asked for from outside the page: the command `v12 film` opens a game in a browser with what it wants written in
 * the page before anything of the game (`v12Film`), and the first game made there attends to it. With a cinematic named,
 * the game is played until it runs and that one is filmed in it; with none, the page is one that plays a film by itself
 * (`cinematicScene`), and the next to play is filmed from its first frame
 */
import type { GameClient } from '#client/client/GameClient'
import type { FilmMade, FilmOptions, FilmProgress, FilmSink } from './film'
import { recordNext } from './record'

/** What the command writes in the page */
export interface FilmAsked {
	/** Which of the game's cinematics: what the page plays by itself when left out */
	cinematic?: string
	options: Omit<FilmOptions, 'onProgress' | 'signal'>
	/** Takes a piece of the file, as base64, and where in it that goes */
	write(piece: string, at: number): Promise<void>
	/** Told how far it is, then what was made or why it could not be */
	say(news: { progress: FilmProgress } | { made: FilmMade } | { failed: string }): Promise<void> | void
}

/** Milliseconds between two words of how far it is */
const NEWS_EVERY = 500
/** Seconds the game is given to run, and to end what it plays as it opens, before the cinematic asked for */
const OPENING = 180

/** Has the game make the video that was asked for: settles once whatever plays next may play */
export async function attend(client: GameClient, asked: FilmAsked): Promise<void> {
	const sink: FilmSink = { write: (bytes, at) => asked.write(base64(bytes), at) }
	let told = 0
	const options: FilmOptions = {
		...asked.options,
		onProgress(progress) {
			// (told by how long it takes, which is the real clock's: the page's stands still for the most part)
			const now = Math.floor(realNow() / NEWS_EVERY)
			if (now === told) return
			told = now
			void asked.say({ progress })
		}
	}
	const report = (made: Promise<FilmMade>) =>
		void made.then(
			(film) => asked.say({ made: film }),
			(error: unknown) => asked.say({ failed: error instanceof Error ? (error.stack ?? error.message) : String(error) })
		)
	const { cinematics } = client
	if (asked.cinematic) return report(opened(client).then(() => cinematics.recordTo(asked.cinematic!, sink, options)))
	try {
		report((await recordNext(cinematics, cinematics.stage(), sink, options)).made)
	} catch (error) {
		report(Promise.reject(error))
	}
}

const realNow = performance.now.bind(performance)

/** Settles once the game runs and nothing of its own plays over it: what it opens with is skipped */
async function opened(client: GameClient): Promise<void> {
	const { cinematics } = client
	const began = realNow()
	let quiet = 0
	while (quiet < 10) {
		await new Promise((next) => setTimeout(next, 100))
		if (client.disposed) throw new Error('The game was over before its cinematic was made into a video')
		if (realNow() - began > OPENING * 1000) throw new Error(`The game did not run in ${OPENING} seconds`)
		if (cinematics.current) {
			cinematics.current.stop('skipped')
			quiet = 0
		} else if (client.state.tick > 0) quiet++
	}
}

function base64(bytes: Uint8Array): string {
	const own = (bytes as { toBase64?: () => string }).toBase64
	if (own) return own.call(bytes)
	let letters = ''
	for (let at = 0; at < bytes.length; at += 8192) letters += String.fromCharCode(...bytes.subarray(at, at + 8192))
	return btoa(letters)
}
