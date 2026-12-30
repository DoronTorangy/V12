import type { AppMixer } from '#client/client/AppMixer'
import type { PlayOptions } from '#client/client/cinematic'
import type { Mp4Sink } from './mp4'

/**
 * How closely a video keeps to the pictures drawn: `best` (nothing lost that anyone would find, some 100 megabytes a
 * minute and more), `high` (nothing lost that is seen as it plays, rain, fog and night included), `small` (for sending
 * about). Or in the encoder's own terms: how coarse it may be (`quantizer`, 0 to 51, less is finer; a still picture then
 * takes little and a storm as much as it needs), or how many megabits a second (`megabits`)
 *
 * @beta
 */
export type FilmQuality = 'best' | 'high' | 'small' | { quantizer: number } | { megabits: number }

/**
 * How far a video is in being made (`FilmOptions.onProgress`)
 *
 * @beta
 */
export interface FilmProgress {
	/** Seconds of it made so far; 0 while the cinematic gets ready, and until `from` */
	seconds: number
	/** How long it will be, where the cinematic says (`Cut.begins`, a cinematic of data) or `until` does */
	of?: number
	/** Pictures of it made so far */
	frames: number
	/** Bytes of its file so far */
	bytes: number
}

/**
 * How a cinematic is made into a video (`CinematicPlayer.record`)
 *
 * @beta
 */
export interface FilmOptions {
	/** Pixels across: 1920 when left out. An even number */
	width?: number
	/** Pixels down: 1080 when left out. An even number */
	height?: number
	/** Pictures a second: 60 when left out */
	fps?: number
	/** How closely it keeps to the pictures drawn: `high` when left out */
	quality?: FilmQuality
	/** With the sound: yes when left out */
	sound?: boolean
	/** With the lines said, as the page shows them: yes when left out */
	captions?: boolean
	/** The second of the cinematic the video begins at: what comes before is played and not kept */
	from?: number
	/** The second of the cinematic the video ends at: its end when left out */
	until?: number
	/** Minutes it may last at most, for a cinematic that never ends: 15 when left out */
	limit?: number
	/** How the cinematic is played, over what the game says of it (`PlayOptions`) */
	play?: PlayOptions
	/** Told after every picture how far it is */
	onProgress?: (progress: FilmProgress) => void
	/** Stops it: what was asked for is refused with the signal's reason, and the page goes on as it was */
	signal?: AbortSignal
}

/**
 * Where a video goes as it is made (`CinematicPlayer.recordTo`): its bytes in pieces, and where each goes in the file.
 * From the start again (`at` 0) where the cinematic says that it begins only now
 *
 * @beta
 */
export type FilmSink = Mp4Sink

/**
 * What was made (`CinematicPlayer.recordTo`)
 *
 * @beta
 */
export interface FilmMade {
	/** Seconds it lasts */
	seconds: number
	/** Its pictures */
	frames: number
	/** Bytes of its file */
	bytes: number
	/** What its sound is encoded as: `opus` where the browser makes no AAC; none without sound */
	sound?: 'aac' | 'opus'
	/** Seconds the making of it took */
	took: number
}

/**
 * What a video of a cinematic is made from (`CinematicHost.filmed`): the canvas, the element whose children lie over it, those
 * of them that are no part of the page's own, and the sound
 *
 * @beta
 */
export interface FilmedStage {
	/** The canvas the game is drawn on */
	canvas: HTMLCanvasElement
	/** The game's element: it takes the video's size while one is made */
	root: HTMLElement
	/** Its children that are not laid over the picture: the game's canvases */
	beneath: readonly Element[]
	/** What everything heard goes through */
	mixer: AppMixer
	/** Whether the game is on: before, it draws only to get ready, behind its loading screen */
	started: () => boolean
}
