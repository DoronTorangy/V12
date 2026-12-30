import { mountTitleCard, type TitleCardProps } from './cinematics/titleCard'
import type { CinematicOutcome, Logger, MessageRef, Vec2 } from '@v12-engine/engine'
import { errorFields, toMessage } from '@v12-engine/engine'
import { clientLog } from './log'
import { isAddress } from './assets'
import type { ClipOptions } from './Animator'
import type { CameraPose, CinematicPose } from './RtsCamera'
import { EaseRegistry } from './cinematics/eases'
import type { PlayerCommand, SessionEvent } from '@v12-engine/engine'
import { type Ease, ease as curves, ViewTimers } from './viewTimers'
import {
	type CinematicDef,
	type Clip,
	type Condition,
	type LaneData,
	type LaneItem,
	type Marker,
	type RefDef,
	trackToCinematic
} from './cinematics/def'
import { CutClock } from './cinematics/clock'
import { CutDefs } from './cinematics/defPlayer'
import { CutShots } from './cinematics/cutShots'
import { BUILT_IN_LANES } from './cinematics/lanes/index'
import { LaneRegistry } from './cinematics/lanes'
import { between, type CameraPath, cameraPoseAt } from './cinematics/lanes/camera'
import { CutScreen } from './cinematics/cutScreen'
import { CutDialog, type SayOptions } from './cinematics/cutDialog'
import { type ClipFilter, type CutEntity, holds, type RefResolver, type RefValue, resolveRef } from './cinematics/refs'
import { type CutInput, waitOn, type WaitFor } from './cinematics/waits'
import { type CutWorld, WorldWatch } from './cinematics/worldWaits'
import type { UnitStep } from './cinematics/lanes/units'
import { type ChoiceMenu, type ChoiceOption, choose, type ChooseOptions, type Choosing } from './cinematics/choice'
import { CutInputs, CutUi, type CutUiContent, type StageUi } from './cinematics/cutUi'
import { CutPicture, type StagePicture } from './cinematics/cutPicture'
import type { StageSight } from './cinematics/sight'
import { CutAudio, type StageAudio } from './cinematics/cutAudio'
import { type CutVideo, playVideo, readVideo, type VideoOptions } from './cinematics/lanes/video'
import type { StageVideos } from './cinematics/videoPlane'
import { CutEnv, CutHud, type CutProp, CutThings, CutTime, CutUnits, type StageEnv, type StageTime } from './cinematics/cutWorld'
import type { ModelDef } from './looks'
import type { FollowOptions, HandheldOptions } from './cinematics/following'
import { type TransitionDef, type TransitionOptions, TransitionRegistry } from './cinematics/transitionDefs'
import type { DialogQueue } from './dialog'
import type { ScreenState } from './screenState'
import { readingTime } from './cinematics/lanes/dialog'
import type { FxHandle, FxPlay } from './fx/types'
import type { Rgb } from './render/kit'
import type { InkLook } from './looks'
import type { HudWidget } from './view'

export { between, cameraPoseAt, readingTime }

/**
 * Cinematics: the camera flown along the map, kept on a unit, clips played on units, lines of dialog, with the HUD out
 * of the way and the player's hands off. A cinematic is a script, an `async` function given a `Cut` to stage it with:
 *
 * ```ts
 * const intro: Cinematic = async (cut) => {
 *   await cut.camera({ at: { x: 4, z: 30 }, distance: 20 })
 *   await cut.camera({ at: { x: 60, z: 30 }, yaw: 0.4 }, 6)
 *   await cut.say('td.commander', 'Here they come.')
 * }
 * client.play(intro, { hold: true })
 * ```
 *
 * Every step waits until it is done; steps not waited for go on together. Skipping (Esc) ends every step at once and the
 * script with it. It is the screen's only: the game goes on underneath, or waits (`hold`) where the simulation runs in
 * the page. What a cinematic changes in the game, it changes with commands like anything else.
 *
 * `params` is what the rules hand it when they play it (`playCinematic(world, id, { params })`), or the view does
 * (`client.play(id, { params })`): what the screen does not know of itself, like the road of the map being played
 *
 * @public
 */
export type Cinematic = (cut: Cut, params?: Record<string, unknown>) => Promise<void>

/**
 * Where the camera goes: a spot, or an entity where it is then, and from how far, which way and how steeply; and what
 * a shot adds (B1): the lens, the roll, the height of the point looked at, and a point or an entity to look at instead
 * of it (see `CinematicPose`)
 *
 * @beta
 */
export interface CameraKey {
	/** Where the camera looks: a spot on the map in cells, or an entity by id where it is then */
	at?: Vec2 | { entity: number }
	/** How far the camera stands from the spot it looks at */
	distance?: number
	/** Radians around the vertical axis, 0 looking north */
	yaw?: number
	/** Radians between the view and the ground */
	pitch?: number
	/** The lens, in degrees from top to bottom: 34 is the RTS view's */
	fov?: number
	/** The horizon tilted, in radians */
	roll?: number
	/** How far above the ground the point looked at is */
	height?: number
	/** What the camera turns to while it stands where the rest puts it: a spot (`y` above the ground), or an entity where it is each frame */
	lookAt?: { x: number; z: number; y?: number } | { entity: number }
}

/**
 * How a shot is made (`cut.shot`): how long the move takes (at once when left out), along which curve (`Ease`, or the
 * name of one the game knows: `'inOutCubic'`), and the line it takes through several poses (`CameraPath`: straight
 * from each to the next, or a smooth curve through them all, which is the way when left out)
 *
 * @beta
 */
export interface ShotOptions {
	/** Seconds the move takes; at once when left out */
	seconds?: number
	/** The curve of the move, an `Ease` or a game's ease by name */
	ease?: Ease | string
	/** The line through several poses: straight from each to the next, or a smooth curve through them all, which is the way when left out */
	path?: CameraPath
	/** How the eye sees the cut to it: a transition by id (`'dissolve'`), or one with how it is played (B3) */
	transition?: string | (TransitionOptions & { id: string })
}

/**
 * How a camera runs along a path of the map (`cut.rail`): from `from` to `to` of its length (0 its start, 1 its end;
 * 0 and 1 when left out) in `seconds` (4 when left out), along `ease` (steady when left out); at the distance, the
 * pitch, the lens, the roll and the height given, or as the camera has them; facing the way the path goes (`along`,
 * when left out) or a yaw; straight from point to point of the path, or with its bends rounded (`smooth`: as wide as
 * its legs allow when true, within so many units of each point when a number)
 *
 * @beta
 */
export interface RailOptions {
	/** Seconds the run takes; 4 when left out */
	seconds?: number
	/** The curve along the path; steady when left out */
	ease?: Ease | string
	/** Where on the path's length it starts, 0 its start to 1 its end; 0 when left out */
	from?: number
	/** Where on the path's length it ends, 0 to 1; 1 when left out */
	to?: number
	/** The camera's distance from the point looked at; the camera's own when left out */
	distance?: number
	/** The angle between the view and the ground in radians; the camera's own when left out */
	pitch?: number
	/** The heading in radians, or `'along'` to face the way the path goes, which is the way when left out */
	yaw?: number | 'along'
	/** The lens in degrees from top to bottom; the camera's own when left out */
	fov?: number
	/** The horizon's tilt in radians; the camera's own when left out */
	roll?: number
	/** How far above the ground the point looked at is; the camera's own when left out */
	height?: number
	/** Rounds the path's bends: true as wide as the legs allow, a number within so many units of each point; straight when left out */
	smooth?: boolean | number
}

/**
 * A key of the camera on a track: where it is at a moment, a view of the map by its name (`MapCamera`) or a pose
 *
 * @beta
 */
export interface TrackKey {
	/** The moment of the key, in seconds from the start of the track */
	at: number
	/** The camera's place then: a view of the map by name or a pose */
	view: string | CameraPose
}

/**
 * A line said on a track, at a moment, by a speaker of the view's
 *
 * @beta
 */
export interface TrackLine {
	/** The moment the line is said, in seconds from the start of the track */
	at: number
	/** The speaker's id in the view's list of speakers */
	speaker: string
	/** The words said */
	text: string
	/** As long as it takes to read when left out */
	seconds?: number
}

/**
 * A clip a unit plays on a track, at a moment: the unit by the name it has on the map, or one the cinematic gives
 *
 * @beta
 */
export interface TrackClip {
	/** The moment the clip starts, in seconds from the start of the track */
	at: number
	/** The unit that plays it, by its name on the map or one the cinematic gives */
	unit: string
	/** The name of the clip the unit's model plays */
	clip: string
}

/**
 * The part of a cinematic that is slow to write in code: where the camera is at each moment, which line is said when,
 * which clip a unit plays. Made on the editor's timeline and kept in a game's `tracks.json`, played inside a cinematic
 * by `cut.track('intro')` with whatever code it likes around it. The camera goes from key to key, straight between
 *
 * @deprecated A track is three fixed lanes of a cinematic (`CinematicDef`: any lanes, markers, params, one file each
 * in `cinematics/`); `trackToCinematic` makes one of it, and `cut.track` plays through that. Kept for a release
 * @beta
 */
export interface CinematicTrack {
	/** Seconds it lasts */
	length: number
	/** The camera's keys in time order */
	camera: TrackKey[]
	/** The lines said, each at its moment */
	lines: TrackLine[]
	/** The clips units play, each at its moment */
	clips: TrackClip[]
}

/**
 * A game's `tracks.json`: its tracks, by name
 *
 * @deprecated See `CinematicTrack`: a cinematic is a file of its own, `cinematics/<id>.json`, read by `readCinematic`
 * @beta
 */
export type TracksFile = Record<string, CinematicTrack>

/**
 * The tracks of a `tracks.json`, checked: what is not of a track is left out. Throws on what is wrong
 *
 * @deprecated See `CinematicTrack`: `readCinematic` reads a cinematic's own file, `cinematicsFrom` a folder of them
 * @beta
 */
export function readTracks(data: unknown): TracksFile {
	if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('tracks.json is tracks by name')
	const number = (value: unknown, what: string) => {
		if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${what} is a number`)
		return value
	}
	const text = (value: unknown, what: string) => {
		if (typeof value !== 'string') throw new Error(`${what} is text`)
		return value
	}
	const list = (value: unknown) => (Array.isArray(value) ? (value as Record<string, unknown>[]) : [])
	const out: TracksFile = {}
	for (const [name, raw] of Object.entries(data as Record<string, Record<string, unknown>>)) {
		out[name] = {
			length: Math.max(number(raw.length, `${name}.length`), 0),
			camera: list(raw.camera).map((key, i) => {
				const view = key.view as unknown
				const pose = view as CameraPose
				return {
					at: number(key.at, `${name}.camera[${i}].at`),
					view:
						typeof view === 'string'
							? view
							: {
									x: number(pose?.x, 'x'),
									z: number(pose?.z, 'z'),
									distance: number(pose?.distance, 'distance'),
									yaw: number(pose?.yaw, 'yaw'),
									pitch: number(pose?.pitch, 'pitch')
								}
				}
			}),
			lines: list(raw.lines).map((line, i) => ({
				at: number(line.at, `${name}.lines[${i}].at`),
				speaker: text(line.speaker, `${name}.lines[${i}].speaker`),
				text: text(line.text, `${name}.lines[${i}].text`),
				...(line.seconds !== undefined && { seconds: number(line.seconds, `${name}.lines[${i}].seconds`) })
			})),
			clips: list(raw.clips).map((clip, i) => ({
				at: number(clip.at, `${name}.clips[${i}].at`),
				unit: text(clip.unit, `${name}.clips[${i}].unit`),
				clip: text(clip.clip, `${name}.clips[${i}].clip`)
			}))
		}
	}
	return out
}

/**
 * Where the camera is at a moment of a track: between the keys around it, straight; at the first before it, the last after
 *
 * @beta
 */
export function poseAt(track: CinematicTrack, at: number, view: (name: string) => CameraPose | undefined): CameraPose | undefined {
	return cameraPoseAt(
		track.camera.map((key) => ({ at: key.at, value: typeof key.view === 'string' ? { view: key.view } : key.view })),
		at,
		view
	)
}

/**
 * What a hook of a cinematic is told: which hook it is, at what time of the cut, and what the hook is about (the
 * marker reached, the cue and what it carries, the line shown, the key reached, how the cinematic ended)
 *
 * @beta
 */
export interface CutEvent {
	/** The hook's name: `start`, `marker:gate`, `cue:gateOpen`, `lane:melee.cheer:clip`... */
	hook: string
	/** Seconds of the cut gone by, on its clock */
	time: number
	/** The marker's or the cue's name, for `marker:<name>` and `cue:<name>` */
	name?: string
	/** The marker reached */
	marker?: Marker
	/** What a cue (`cue:<name>`) or a clip of the hooks lane carries */
	params?: Record<string, unknown>
	/** The key or clip of a lane, for `shot`, `line`, `lane:<kind>:key`, `lane:<kind>:clip` and a hook the hooks lane calls */
	item?: LaneItem
	/** The lane's kind, for `lane:<kind>:<event>` */
	lane?: string
	/** For `line`: who says it and what */
	speaker?: string
	/** The words said, for `line` */
	text?: string
	/** For `seek`: the time it went to, and from */
	to?: number
	/** The time the cut went from, for `seek` */
	from?: number
	/** For `end`: how it ended */
	outcome?: CinematicOutcome
	/** For a clip's `start` and `end` hooks: the clip playing, with what its lane gives code to reach (`handle`) */
	clip?: RunningClip
	/** For a clip's `end`: why it ended */
	why?: ClipEnd
	/** For a clip's `start`: how far into it it began (a seek into it) */
	into?: number
	/** The id of the lane, for a clip's or a key's hooks: a cinematic may have two lanes of a kind */
	laneId?: string
}

/**
 * A clip of a lane playing now (`cut.running`): which lane, the item, its `id`, when it began, and what its lane gives
 * code to reach of it while it plays (`handle`: the video lane's `CutVideo`, the audio lane's `CutSound`...)
 *
 * @beta
 */
export interface RunningClip {
	/** The lane's kind */
	lane: string
	/** The lane's id in the def */
	laneId: string
	item: LaneItem
	/** The item's `id`, where it has one */
	id?: string
	/** When on the cut's clock its moment was (the item's `at`), and how far into it it was started (a seek) */
	began: number
	into: number
	handle?: unknown
}

/**
 * Why a clip ended: its time was up (`done`), what it played ended by itself (`ended`), a seek, the def over (`over`),
 * or the def let go of (`stopped`: skipped, replaced, stopped)
 *
 * @beta
 */
export type ClipEnd = 'done' | 'ended' | 'seek' | 'over' | 'stopped'

/**
 * A hook of a cinematic: code run at a moment of it (see `Cut.on`). What it returns, if a promise, is waited for before
 * the cinematic is over; the clock does not wait for it (a hook that wants time on screen uses the cut: `await
 * cut.wait(1)`)
 *
 * @beta
 */
export type CutHook = (cut: Cut, event: CutEvent) => void | Promise<void>

/**
 * The hooks a cinematic has, by name. What happens in a cinematic, each heard by the hook of its name:
 *
 * - `start`, `end` (with its `outcome`), `skip`, `pause`, `resume`, `seek` (with `to` and `from`)
 * - `shot`: the camera reached a key of its lane, or a move of the script's (`cut.camera`) ended
 * - `line`: a line of dialog shown (`speaker`, `text`)
 * - `marker:<name>`: the time reached a marker of a def playing
 * - `cue:<name>`: a cue, from the rules (`cueCinematic`) or code (`cut.cue`)
 * - `lane:<kind>:clip`, `lane:<kind>:key`: a clip of a lane started at its moment, a key of one reached; a lane may say
 *   more of its own
 * - `lane:<kind>:start`, `lane:<kind>:end`, and `clip:start`, `clip:end` for every lane: a clip begun (at its moment, or
 *   part way in by a seek: `into`) and ended (`why`), with what it plays (`clip`, its `handle`: a video's element)
 * - `item:<id>:start`, `item:<id>:end`, `item:<id>:key`: the same, of the item with that `id`
 * - any other name: called by a clip of the hooks lane (`{ at, hook: 'flare' }`), or by code (`cut.emit`)
 *
 * @beta
 */
export type CutHooks = Record<string, CutHook>

/**
 * What a cinematic cannot be played without: the camera, where an entity is, and its clips
 *
 * @beta
 */
export interface StageCore {
	/** The stage's camera: its pose read and set, and shaken */
	readonly camera: {
		pose(): CinematicPose
		/** `cut`: another shot begins here, and nothing is eased from the one before (the height of the ground it looks at) */
		setPose(pose: CinematicPose, cut?: boolean): void
		/** Shakes the view, so hard, settling by itself (`RtsCamera.shake`) */
		shake(strength: number): void
	}
	/** Where an entity is drawn now, or nothing when it is gone or hidden */
	where(id: number): Vec2 | undefined
	/** Plays a clip on an entity's model with the options given; returns whether it could */
	playClip(id: number, clip: string, options?: ClipOptions): boolean
}

/**
 * The rest of what a cinematic is played on, each part said: what a stage lacks is a type error where the stage is made,
 * not a step that silently does nothing. A part a stage has none of by design is given as `nullCinematicStage` gives it: a
 * function that says once in the log that it was asked for and is left out, or `null` for a part the cut goes without
 * in its own way (no screen: a fade is the stage's `fade`; no dialog queue: lines are the stage's `say`)
 *
 * @beta
 */
export interface CinematicStage {
	/** A view of the map saved under a name in the editor (`MapCamera`), or nothing when it has none by that name */
	view(name: string): CameraPose | undefined
	/** The points of a path of the map by its name (`MapPath`: a road), for a camera on a rail; nothing when it has none */
	path(name: string): readonly Vec2[] | undefined
	/** The eases a key or a shot may name (`kit.eases`): the client's own and the game's */
	readonly eases: EaseRegistry
	/** The transitions a cut may name (`client.transitions`): the client's own and the game's */
	readonly transitions: TransitionRegistry
	/** The lanes known here (`kit.lanes`): the client's own and the game's */
	readonly lanes: LaneRegistry
	/**
	 * The renderer's transition between shots (`TransitionPass`): `begin` keeps the last frame and starts one, `set`
	 * moves it along (0 to 1), `end` lets go. Null on a stage that draws none: a cut there is a hard one
	 */
	readonly transition: {
		begin(def: TransitionDef, options: TransitionOptions, at?: () => Vec2 | undefined): void
		set(t: number, elapsed?: number): void
		end(): void
	} | null
	/**
	 * The screen as the renderer draws it (`ScreenPass`): the bars, a fade, a vignette, a tint, an overlay, a crop, a
	 * blur, as values set whole or in parts and read back. Null on a stage that has no screen: a fade is its `fade`
	 */
	readonly screen: { get(): ScreenState; set(state: Partial<ScreenState>): void; reset(): void } | null
	/** A track of the game's by its name (`GameView.tracks`), or nothing */
	track(name: string): CinematicTrack | undefined
	/** A cinematic of the game's as data, by its id (`GameView.cinematics.defs`, the entry's def), or nothing */
	cinematic(id: string): CinematicDef | undefined
	/** Loads ahead what a cinematic needs: its models, sounds and voices, and those of what it includes (D3) */
	preload(def: CinematicDef): Promise<void>
	/** Sends a command as the player, for the lanes that ask the game for something (an order): it lands at the next tick */
	send(command: PlayerCommand): void
	/**
	 * Whether the game takes a director's commands (`directorPack`, campaign plan CI1): the units lane puts down, kills,
	 * moves and orders anyone's units through them. None where the stage has no game
	 */
	directs?(): boolean
	/**
	 * Sends a director's command for the cinematic playing (`director`): where the cinematic holds the game, it is moved
	 * on a tick so that the command lands at once
	 */
	direct?(command: Record<string, unknown>): void
	/** Says to the rules that a cinematic began or ended on this screen (`cinematicPlaying`), where the game has a director */
	directing?(cinematic: string, playing: boolean): void
	/**
	 * Tells each mark of the clips an entity's model plays as it is reached (`hit` of a swing), until the returned
	 * function is called: a fight's flash and kill are linked to the blow by it (`UnitDoing.fight`). None on a stage that
	 * draws no models: a fight takes its seconds for the blow
	 */
	marks?(id: number, listener: (mark: string, clip: string) => void): () => void
	/**
	 * Seconds its attack clip takes at normal speed (0 where that is not known yet) when the model an entity is drawn with
	 * marks the blow (a `hit` mark): a fight links its kill to the blow by it. Nothing where the model has no such mark
	 */
	swing?(id: number): number | undefined
	/** Lets go of a clip an entity plays over and over (`kit.releaseClip`) */
	releaseClip(id: number): void
	/** Stops the clip an entity plays on demand, once or over and over (`kit.stopClip`) */
	stopClip(id: number): void
	/** Hides an entity's model or shows it again */
	hide(id: number, hidden: boolean): void
	/** Tints an entity's model with a colour, or takes the tint off with `null` */
	tint(id: number, color: Rgb | null): void
	/** Draws an entity's model with an ink look (an outline or a flat colour), or back as it was with `null` */
	ink(id: number, look: InkLook | null): void
	/** Flashes an entity's model in a colour for so many seconds */
	flash(id: number, color: Rgb, seconds?: number): void
	/** Plays an effect of the game's (`client.fx.play`), or nothing where there are none */
	fx(name: string, options: FxPlay): FxHandle | undefined
	/** The entity a unit placed on the map was named in the editor, where the screen can know it */
	named(name: string): number | undefined
	/** The entities the screen sees now (A5's queries, `cut.state`): what, whose, where */
	entities(): readonly CutEntity[]
	/**
	 * What the waits tied to the world read (`{ arrived }`, `{ dead }`, `{ inRange }`, a sequence's orders): the
	 * session's snapshots in a game, `cutWorldOf` makes one. Null on a stage with no world: they are taken to have come
	 */
	world: CutWorld | null
	/** The middle of a region of the map by its name, for a `{ region }` ref */
	region(name: string): Vec2 | undefined
	/**
	 * Shows a choice's menu (C3) until what it gives back is called; `pick` is the answer the player picked (a click on
	 * it). Null on a stage that shows none: code picks (`cut.pick`), or the keys do
	 */
	readonly choice: { show(menu: ChoiceMenu, pick: (id: string) => void): () => void } | null
	/** What stands between the camera and what a shot is of, asked and taken out before it begins. None on a stage that draws no world */
	readonly sight?: StageSight
	/** The picture as the renderer finishes it (`WorldPicture`), for the cinematic's say over it (B5): null on a stage that finishes none */
	readonly picture: StagePicture | null
	/** The game's speed and the animations' rate, for slow motion (B6). Null on a stage that has no game */
	readonly time: StageTime | null
	/** The hour the screen draws and the map's look on it (B6). Null on a stage that draws no world */
	readonly env: StageEnv | null
	/** The parts of the HUD kept while a cinematic plays (B6): those kept now, and keeping others. Null on a stage with no HUD */
	readonly hud: { kept(): HudWidget[]; keep(parts: readonly HudWidget[]): void } | null
	/** The client's sounds, for a cinematic's music, stingers, sounds and volumes (D1). Null on a stage that has none */
	readonly audio: StageAudio | null
	/** A ping on the minimap at a spot, in a colour (B6) */
	ping(at: Vec2, color?: string): void
	/** A model placed for a cinematic alone (B6): a `ModelDef`, or a unit type's model by the type, in a player's colour (`owner`); once loaded */
	prop(
		model: ModelDef | string,
		at: Vec2,
		options: { facing?: number; scale?: number; clip?: string; loop?: boolean; owner?: number }
	): Promise<(Omit<CutProp, 'remove'> & { remove(): void }) | undefined>
	/** Where a cinematic's own interface goes (C4): over the picture, over everything, pinned in the world. Null on a stage with none */
	readonly ui: StageUi | null
	/**
	 * Where a video is drawn into the picture (CI4: the video lane's `picture` layer), under the screen's pass. Null on a
	 * stage that draws none: a video goes on its page (`ui`)
	 */
	readonly videos: StageVideos | null
	/**
	 * Where a video of the game's files is (the video lane's), by its path in `videos/` (`intro.mp4`): the map's own
	 * first, the game's, the shared ones; an address as it is. Nothing on a stage with no files
	 */
	videoUrl(path: string): string | undefined
	/** Hears a key or a click while the player's hands are off (D2's waits). Gives back what stops hearing */
	onInput(listener: (input: CutInput) => void): () => void
	/** Hears the game's events as they come (D2's waits on one). Gives back what stops hearing */
	onEvent(listener: (event: SessionEvent) => void): () => void
	/** The units of a side as the screen sees them now: the player's own, their enemies', or everyone's */
	units(who: 'me' | 'enemy' | 'everyone'): number[]
	/**
	 * The dialog said to the player (`client.dialog`): the lines of the cinematic go into its queue with the rules', in
	 * one box. Null on a stage without one: its lines are shown by `say`
	 */
	readonly dialog: DialogQueue | null
	/** The words of a message of the game's (`MessageRef`: a key and its params), as the player reads them */
	words(text: MessageRef): string
	/**
	 * Shows a line of dialog by a speaker of the view, in their voice, where the stage has no `dialog` of its own.
	 * Returns what takes it away. `waits`: it stays until it is moved on (Enter, or a click), and says so
	 */
	say(speaker: string, text: string, waits?: boolean): () => void
	/** Blacks the screen out, to `opacity` (0 clear, 1 black) over `seconds`, where the stage has no `screen` of its own */
	fade(opacity: number, seconds: number): void
}

/**
 * What a cinematic is played on: the client, as far as cinematics go. Every part is said (`CinematicStage`); a stage of a
 * test's or a tool's that has no game behind it takes the ones it lacks from `nullCinematicStage`
 *
 * @beta
 */
export type Stage = StageCore & CinematicStage

/**
 * The parts of a stage that has none of them (`CinematicStage`): what a test's stage or a tool's builds on, giving its own
 * over them. Each function says once in `log` that a cinematic asked for it and it is left out, and does nothing (a
 * question gets no answer); the parts the cut goes without in its own way are `null`. The lanes, eases and
 * transitions are the client's own, made for this stage
 *
 * @beta
 */
export function nullCinematicStage(log: Logger = clientLog): CinematicStage {
	const said = new Set<string>()
	const none = (part: string) => {
		if (said.has(part)) return
		said.add(part)
		log.info('cinematic', `this stage has no ${part}: what asks for it is left out`, { part })
	}
	return {
		view: () => (none('views of the map'), undefined),
		path: () => (none('paths of the map'), undefined),
		eases: new EaseRegistry(),
		transitions: new TransitionRegistry(),
		lanes: new LaneRegistry(BUILT_IN_LANES),
		transition: null,
		screen: null,
		track: () => (none('tracks'), undefined),
		cinematic: () => (none('cinematics as data'), undefined),
		preload: () => Promise.resolve(),
		send: () => none('game to send commands to'),
		releaseClip: () => none('clips to let go of'),
		stopClip: () => none('clips to stop'),
		hide: () => none('units to hide'),
		tint: () => none('units to tint'),
		ink: () => none('units to ink'),
		flash: () => none('units to flash'),
		fx: () => (none('effects'), undefined),
		named: () => undefined,
		entities: () => [],
		world: null,
		region: () => (none('regions'), undefined),
		choice: null,
		picture: null,
		time: null,
		env: null,
		hud: null,
		audio: null,
		ping: () => none('minimap to ping'),
		prop: async () => (none('props'), undefined),
		ui: null,
		videos: null,
		videoUrl: (path) => (isAddress(path) ? path : (none('videos'), undefined)),
		onInput: () => () => {},
		onEvent: () => () => {},
		units: () => [],
		dialog: null,
		words: (text) => (typeof text === 'string' ? text : toMessage(text).key),
		say: () => (none('lines of dialog to show'), () => {}),
		fade: () => none('screen to fade')
	}
}

/**
 * A step of a cut (`cut.step`): a promise that settles when it is over, that can be let go of early (`stop`), as
 * `race` lets go of the steps that lost
 *
 * @beta
 */
export type CutStep = Promise<void> & { stop(): void }

/**
 * Thrown at whatever a cinematic waits for when it is skipped: the script ends there
 *
 * @beta
 */
export class Skipped extends Error {
	constructor() {
		super('The cinematic was skipped')
	}
}

/**
 * The staging of a cinematic, handed to its script. Everything timed in it (a camera move, a wait, a line, the lanes
 * of a def) counts the seconds of its clock (`CutClock`): the screen moves the clock every frame (`frame`), a pause
 * menu holds it, slow motion is its rate, the editor seeks it. A seek plays a def's lanes again from the new time
 * (the camera is where its keys say, a line that spans the time shows with what is left of it); a script's own steps
 * go on from where they are, as code has no past to play again
 *
 * @beta
 */
export class Cut {
	/** Set once it is skipped: every step from then on is over at once */
	skipped = false
	/** The clock everything in the cut goes by */
	readonly clock: CutClock
	/** The cut's own timers, moved by its clock: nothing in a cinematic goes by the screen's */
	readonly timers = new ViewTimers()
	/**
	 * What it has seen of the world for its waits (`Stage.world`)
	 *
	 * @internal
	 */
	readonly watch: WorldWatch = new WorldWatch(this)
	/**
	 * Timers of the screen's time while the cinematic is not paused, moving while something holds its clock still (a
	 * wait, a line that waits): what a wait's timeout counts (D2)
	 */
	readonly screenTimers = new ViewTimers()
	/**
	 * The screen: the letterbox, the aspect, a fade, a vignette, a tint, an overlay, a crop, a blur, eased on the cut's
	 * clock (`CutScreen`): the code form of the screen lane
	 */
	readonly screen = new CutScreen(this)
	/**
	 * The dialog: the lines said (`say`), queued behind the one showing with the rules' own, the history, and moving
	 * them on (`CutDialog`)
	 */
	readonly dialog = new CutDialog(this)
	/**
	 * The cinematic's own interface (C4): elements and components on the screen, over the HUD, or pinned in the world;
	 * Babylon's GUI. Everything it puts up is taken away when it is over (`CutUi`)
	 */
	readonly ui = new CutUi(this)
	/**
	 * The picture (B5): its grade, bloom, sharpening, vignette, and the lens (depth of field, grain, aberration), eased on
	 * the cut's clock and taken away when it is over (`CutPicture`): the code form of the picture lane
	 */
	readonly picture = new CutPicture(this)
	/**
	 * Slow motion and freezes (B6, `CutTime`): the game's speed where it runs in this page, the animations' everywhere.
	 * (`time` is the clock's seconds)
	 */
	readonly speed = new CutTime(this)
	/** The world's look on this screen (B6, `CutEnv`): the hour drawn, weather, wind, mist; put back after */
	readonly env = new CutEnv(this)
	/** The parts of the HUD that stay while it plays (B6, `CutHud`) */
	readonly hud = new CutHud(this)
	/** Units hidden, tinted, inked, flashed, pinged (B6, `CutUnits`); put back after */
	readonly units = new CutUnits(this)
	/** Sound (D1, `CutAudio`): music crossfaded in, stingers, sounds, voices, a bus's volume; the map's music back after */
	readonly audio = new CutAudio(this)
	/** Props and effects of the cinematic's, taken away after */
	private readonly things = new CutThings(this)

	/**
	 * How long a sound of the game's is, in seconds, once it is loaded: a voice's, for a line as long as it (CI2).
	 * Nothing where the stage does not know
	 */
	soundSeconds(name: string): number | undefined {
		return this.stage.audio?.seconds?.(name)
	}

	/**
	 * A model placed for the cinematic alone (B6): a `ModelDef` or a unit type's, at a spot, turned and sized, playing a
	 * clip where given; taken away when it is over. Settles with it once its model has loaded
	 */
	prop(model: Parameters<CutThings['prop']>[0], at: Vec2, options: Parameters<CutThings['prop']>[2] = {}): Promise<CutProp | undefined> {
		return this.things.prop(model, at, options)
	}

	/** An effect of the game's at a spot or on a unit (a name, a ref, an id); stopped when the cinematic is over */
	fx(name: string, options: Parameters<CutThings['fx']>[1] = {}): FxHandle | undefined {
		return this.things.fx(name, options)
	}

	/**
	 * A video file over the scene (CN51), as a clip of the video lane plays one from now (`VideoOptions`: its box, its
	 * look, its coming in and going out, `for` seconds or until the file ends), on the cut's clock. Gives back what code
	 * reaches of it (`CutVideo`: its element, `stop`, `done`), heard as a clip of the video lane (`lane:video:start`,
	 * `item:<id>:end`...) and among those `running`; taken off the screen when it is over, or skipped. Nothing where the
	 * stage has no such file, or nowhere to draw it
	 */
	video(src: string, options: VideoOptions = {}): CutVideo | undefined {
		if (this.skipped) return undefined
		const clip = readVideo({ ...options, at: this.time, video: src }, 'cut.video')
		const video = playVideo(this, clip, 0)
		if (!video) return undefined
		const running: RunningClip = { lane: 'video', laneId: '', item: clip, ...(clip.id && { id: clip.id }), began: this.time, into: 0, handle: video }
		this.clipStarted(running)
		let timer: number | undefined
		let over = false
		const end = (why: ClipEnd) => {
			if (over) return
			over = true
			if (timer !== undefined) this.timers.cancel(timer)
			video.stop()
			this.clipEnded(running, why)
		}
		// a skip ends it as it ends a step; what is waited for is `done`, which settles whatever ended it
		const step = this.step((done) => {
			if (clip.for !== undefined && !clip.whole) timer = this.timers.after(clip.for, () => end('done'))
			else void video.ended.then(() => end('ended'))
			void video.done.then(() => {
				end('stopped')
				done()
			})
			return () => end('stopped')
		})
		step.catch(() => {})
		return video
	}
	/** The player's keys and clicks while their hands are off, for the cinematic (`CutInputs`: `key`, `click`, `on`) */
	readonly input = new CutInputs(this)
	/** The parts of interface the `ui` lane's clips name, by name: the view's cinematic entry's (`ui`), or the script's */
	readonly uiParts = new Map<string, CutUiContent>([['title', TITLE_CARD]])
	/**
	 * The camera (`CutShots`): shots, moves, a group framed, a unit followed or looked at, a handheld wander, a shake, the
	 * transitions between shots. `camera`, `shot`, `follow` and the rest below are this
	 */
	readonly shots = new CutShots(this)
	/**
	 * The seed of what is random to look at in it (a handheld camera's wander): the same seed, the same picture, on every
	 * screen and in the editor. The director sets it from `PlayOptions.seed`, or the cinematic's id
	 */
	seed = 1
	/**
	 * How often it said that it begins (`begins`), and how long it said it lasts
	 *
	 * @internal
	 */
	begun: { times: number; seconds?: number } = { times: 0 }

	/** Whether it is still getting ready (`prepares`), and has not begun */
	preparing = false

	/**
	 * Says that the cinematic has things to get ready before its first picture (models to fetch, places to draw once): the
	 * screen is black from here until it says that it begins (`begins`), and a loading screen that is up stays up that
	 * long. So nobody sees the place it plays in lying there before it plays
	 *
	 *     cut.prepares()
	 *     await Promise.all(models.map((model) => cut.prop(model, at)))
	 *     cut.begins()
	 */
	prepares(): void {
		if (this.skipped) return
		this.preparing = true
		this.stage.screen?.set({ fade: { color: [0, 0, 0], opacity: 1 } })
	}

	/**
	 * Says that the cinematic itself begins here, `seconds` long where that is known: what came before was getting ready
	 * (its models fetched, its places shown once behind black: `prepares`, whose black is taken off now). A video of it
	 * (`CinematicPlayer.record`) starts at this frame; one whose script says nothing starts at its first
	 */
	begins(seconds?: number): void {
		this.begun = { times: this.begun.times + 1, ...(seconds !== undefined && { seconds }) }
		if (!this.preparing) return
		this.preparing = false
		this.stage.screen?.set({ fade: { color: [0, 0, 0], opacity: 0 } })
	}

	/** What ends each step being waited for, with `Skipped` */
	private readonly pending = new Set<() => void>()
	/** What the lanes keep between their clips (`lane(kind).state`), by kind: cleared when the cut is skipped */
	private readonly memory = new Map<string, Record<string, unknown>>()
	/** Entities by the names a script gave them (`play(def, { units })`), over the names of the map */
	private readonly names: Record<string, number> = {}
	/**
	 * What it was handed (`PlayOptions.params`, the script's `params`), with the defaults of the defs played filled in
	 * (A5): what `{ param }` refs and conditions read
	 */
	params: Record<string, unknown> = {}
	/** The refs of the defs played, by name: resolved as they are asked for (`ref`) */
	private readonly refs = new Map<string, RefDef>()
	/** Code answering `{ code }` refs and `{ hook }` conditions, by name: the view's entry's and the script's */
	readonly resolvers = new Map<string, RefResolver>()
	/** Code answering a `{ hook }` condition, by the name the condition gives; true when it holds */
	readonly conditions = new Map<string, (cut: Cut) => boolean>()
	private readonly filters = new Set<ClipFilter>()
	/** The id of the cinematic it plays (the view's), set by the director: what the rules hear a choice of */
	id?: string
	/** The hooks listening, by name (`on`) */
	private readonly hooks = new Map<string, Set<CutHook>>()
	/** What hooks returned that has not settled yet: waited for before the cinematic is over (`settled`) */
	private readonly hookWork = new Set<Promise<void>>()
	/**
	 * What it plays of cinematics as data (`CutDefs`): the defs on its clock, their markers, sections, cues and loops.
	 * `play`, `section`, `seekTo`, `cue` and the rest below are this
	 */
	readonly defs = new CutDefs(this, { names: this.names, refs: this.refs })

	/** The clips of its defs playing now, in the order they began */
	private readonly playingClips = new Set<RunningClip>()

	/** Where it says what went wrong: the log of the game it is part of, once that has taken it (`GameClient.log`) */
	log: Logger = clientLog

	constructor(
		/** What it is played on: the client, as far as cinematics go, or a stage of a test's or the editor's */
		readonly stage: Stage,
		options: { clock?: CutClock } = {}
	) {
		this.clock = options.clock ?? new CutClock()
		this.clock.onSeek((time, from) => {
			// heard before what the seek plays again (a line spanning the time, shown with what is left of it)
			this.emit('seek', { to: time, from })
			this.defs.replay(time)
		})
		this.clock.onPause((paused) => this.emit(paused ? 'pause' : 'resume'))
	}

	/**
	 * Hears a hook of the cinematic (see `CutHooks` for the names): `cut.on('marker:gate', (cut) => cut.fx('flare'))`.
	 * What the view's entry gives as `hooks` is heard the same way. Returns what stops hearing it
	 */
	on(hook: string, run: CutHook): () => void {
		let set = this.hooks.get(hook)
		if (!set) this.hooks.set(hook, (set = new Set()))
		set.add(run)
		return () => set.delete(run)
	}

	/**
	 * Runs the hooks of a name, now, with what they are told (`CutEvent`): what the cut and the lanes do at their moments,
	 * and a lane's or a script's own (`lane:melee.cheer:done`). A hook that throws is said in the log and the others
	 * run; one that returns a promise is waited for before the cinematic is over
	 */
	emit(hook: string, fields: Omit<CutEvent, 'hook' | 'time'> = {}): void {
		const set = this.hooks.get(hook)
		if (!set?.size) return
		const event: CutEvent = { hook, time: this.clock.time, ...fields }
		for (const run of [...set]) {
			try {
				const result = run(this, event)
				if (result instanceof Promise) {
					const work: Promise<void> = result.catch((error: unknown) => this.hookFailed(hook, error)).finally(() => this.hookWork.delete(work))
					this.hookWork.add(work)
				}
			} catch (error) {
				this.hookFailed(hook, error)
			}
		}
	}

	/**
	 * The clips of its defs playing now, each with what its lane gives code to reach (`RunningClip.handle`): every one,
	 * those of a lane's kind (`{ lane: 'video' }`), or the one with an `id` (`{ id: 'intro-film' }`)
	 */
	running(of: { lane?: string; id?: string } = {}): RunningClip[] {
		return [...this.playingClips].filter((clip) => (of.lane === undefined || clip.lane === of.lane) && (of.id === undefined || clip.id === of.id))
	}

	/** The clip playing now with this `id` (or this item), where one is: `cut.runningOf('intro-film')?.handle` */
	runningOf(of: string | LaneItem): RunningClip | undefined {
		for (const clip of this.playingClips) if (typeof of === 'string' ? clip.id === of : clip.item === of) return clip
		return undefined
	}

	/**
	 * A clip begun, as the player of the defs says it: kept among those running, and its hooks heard (`lane:<kind>:start`,
	 * `clip:start`, `item:<id>:start`)
	 *
	 * @internal
	 */
	clipStarted(clip: RunningClip): void {
		this.playingClips.add(clip)
		const fields = { lane: clip.lane, laneId: clip.laneId, item: clip.item, clip, into: clip.into }
		this.emit(`lane:${clip.lane}:start`, fields)
		this.emit('clip:start', fields)
		if (clip.id) this.emit(`item:${clip.id}:start`, fields)
	}

	/**
	 * A clip ended (`why`), as the player of the defs says it: no longer running, and its hooks heard (`lane:<kind>:end`,
	 * `clip:end`, `item:<id>:end`)
	 *
	 * @internal
	 */
	clipEnded(clip: RunningClip, why: ClipEnd): void {
		if (!this.playingClips.delete(clip)) return
		const fields = { lane: clip.lane, laneId: clip.laneId, item: clip.item, clip, why }
		this.emit(`lane:${clip.lane}:end`, fields)
		this.emit('clip:end', fields)
		if (clip.id) this.emit(`item:${clip.id}:end`, fields)
	}

	/** Settles once what the hooks returned has: a hook's last step is done before the cinematic is over */
	async settled(): Promise<void> {
		while (this.hookWork.size) await Promise.all([...this.hookWork])
	}

	private hookFailed(hook: string, error: unknown): void {
		// a hook's step ended by the skip is not a failure: the cinematic is over
		if (error instanceof Skipped) return
		this.log.error('cinematic', `the hook "${hook}" failed`, { hook, error: errorFields(error) })
	}

	/** The time of the cut a marker of a def played is at, or nothing for a name no def played has */
	at(marker: string): number | undefined {
		return this.defs.at(marker)
	}

	/** Jumps to a marker of a def played (see `seek`). Whether there is one by that name */
	seekTo(marker: string): boolean {
		return this.defs.seekTo(marker)
	}

	/**
	 * Asks the player (C3): the answers (`ChoiceOption`: id, words, key, a condition) in the HUD's choice menu, picked by
	 * their key (1, 2, 3...), a click or `pick`, or the `default` once `seconds` are up. Settles with the answer's id,
	 * kept as the cut's param `name`, and sent to the rules (`cinematicChoice`) for a cinematic of the view's
	 */
	choose(options: readonly ChoiceOption[], settings: ChooseOptions = {}): Choosing {
		return choose(this, options, settings)
	}

	/** Picks an answer of the choice asked now, as a key or a click would. Whether one was asked */
	pick(id: string): boolean {
		if (!this.picking) return false
		this.picking(id)
		return true
	}

	/** What picks the choice asked now: set while one is (`choose`) */
	picking: ((id: string) => void) | undefined

	/**
	 * Plays a section of the defs playing (D3): from its marker (`kind: 'section'`) to the next section's, or the end;
	 * settles when the clock gets there. The defs play on after it unless the script does otherwise
	 */
	section(name: string): Promise<void> {
		return this.defs.section(name)
	}

	/**
	 * Loads ahead what cinematics of the game's (by id) or defs need, the models of unit types (`types`) and models by
	 * their path (`models`), so what
	 * comes next plays without a wait or a model popping in (D3). Settles when it is all loaded; not a step of the clock
	 */
	preload(what: string | CinematicDef | readonly (string | CinematicDef)[], options: { types?: string[]; models?: string[] } = {}): Promise<void> {
		const { stage } = this
		const defs = [what]
			.flat()
			.map((each) => (typeof each === 'string' ? stage.cinematic(each) : each))
			.filter((def): def is CinematicDef => !!def)
		if (options.types?.length || options.models?.length)
			defs.push({ id: 'preload', lanes: [], markers: [], preload: { types: options.types, models: options.models } })
		return Promise.all(defs.map((def) => stage.preload(def))).then(() => {})
	}

	/** Ends the loops of the defs playing (`CinematicDef.loop`): each plays on past its loop's end, to its own */
	endLoop(): void {
		this.defs.unlooped = true
	}

	/** Ends the defs playing as if they had reached their end: a branch that goes to the end */
	end(): void {
		this.defs.end()
	}

	/**
	 * Waits until the time reaches a marker of a def playing (its hook `marker:<name>`): at once for one already
	 * passed. A def played after the wait began counts: its marker is heard when it is reached
	 */
	untilMarker(name: string): Promise<void> {
		return this.defs.untilMarker(name)
	}

	/**
	 * Cues the cinematic: what waits for the cue goes on (`untilCue`), and its hooks run (`cue:<name>`). The rules' cues
	 * (`cueCinematic`) come here; code may cue its own. A cue nothing waits for is kept for the next wait of its name
	 */
	cue(name: string, params?: Record<string, unknown>): void {
		this.defs.cue(name, params)
	}

	/**
	 * Waits for a cue (`cue`, or the rules' `cueCinematic`), or `seconds` at most: one heard before that nothing
	 * waited for ends it at once. Every wait for a name goes on at its cue
	 */
	untilCue(name: string, seconds = Infinity): Promise<void> {
		return this.defs.untilCue(name, seconds)
	}

	/** Seconds of the cinematic gone by, on its clock */
	get time(): number {
		return this.clock.time
	}

	/** Jumps the cinematic to a time (see `CutClock.seek`): a def playing is where it says at that moment */
	seek(time: number): void {
		this.clock.seek(time)
	}

	/** What a lane keeps between its clips: a record of its own, by the lane's kind, cleared when the cut is skipped */
	lane(kind: string): { state: Record<string, unknown> } {
		let state = this.memory.get(kind)
		if (!state) this.memory.set(kind, (state = {}))
		return { state }
	}

	/**
	 * The entity a name stands for: one a script gave the name (`play(def, { units })`), a ref of a def played that is a
	 * unit (resolved now: `ref`), or the one placed on the map under it in the editor; nothing for a name no one knows
	 */
	entity(name: string, depth = 0): number | undefined {
		if (name in this.names) return this.names[name]
		if (this.refs.has(name)) return this.ref(name, depth)?.entity
		return this.stage.named(name)
	}

	/**
	 * What a name of the cinematic stands for now (A5): a unit a script named, a ref of a def played (a unit of the
	 * map, a param, the unit that answers a query of what the screen sees, a region's middle, a view, the game's code),
	 * or a unit of the map by its name. Resolved as it is asked: the unit nearest the gate when the clip runs
	 */
	ref(name: string, depth = 0): RefValue | undefined {
		if (name in this.names) return { entity: this.names[name] }
		const ref = this.refs.get(name)
		if (ref) return resolveRef(this, ref, depth)
		const entity = this.stage.named(name)
		return entity === undefined ? undefined : { entity }
	}

	/** Code that answers a `{ code: name }` ref; what it gives back is the ref (an id, a point, a unit's name, a `RefValue`) */
	resolve(name: string, resolver: RefResolver): void {
		this.resolvers.set(name, resolver)
	}

	/** Code that answers a `{ hook: name }` condition of a clip: played where it says yes */
	condition(name: string, answer: (cut: Cut) => boolean): void {
		this.conditions.set(name, answer)
	}

	/** Leaves clips out by code: those it says no to are not played (with their `when`). Returns what takes it away */
	filter(keep: ClipFilter): () => void {
		this.filters.add(keep)
		return () => this.filters.delete(keep)
	}

	/** Whether a clip of a lane is played: its condition holds, and no filter of the script's leaves it out */
	plays(clip: Clip, lane: LaneData): boolean {
		if (!holds(this, clip.when)) return false
		for (const keep of this.filters) if (!keep(clip, lane)) return false
		return true
	}

	/** The frames the cut has moved on by (`frame`): what the entities by id are indexed for */
	private frames = 0
	/** The entities by id, as the stage saw them in the frame `indexed` */
	private byId = new Map<number, CutEntity>()
	private indexed = -1

	/**
	 * What the screen sees of the game now, read-only: its entities (`CutEntity`), one by id. Indexed by id once a frame,
	 * the first time one is asked for in it
	 */
	readonly state: { entities(): readonly CutEntity[]; get(id: number): CutEntity | undefined } = {
		entities: () => this.stage.entities(),
		get: (id) => {
			if (this.indexed !== this.frames) {
				this.indexed = this.frames
				this.byId = new Map(this.stage.entities().map((entity) => [entity.id, entity]))
			}
			return this.byId.get(id)
		}
	}

	/** The lanes a def is played with: the stage's (`kit.lanes`: the client's own and the game's) */
	get lanes(): LaneRegistry {
		return this.stage.lanes
	}

	/** The eases a key or a shot may name: the stage's (`kit.eases`: the client's own and the game's) */
	get eases(): EaseRegistry {
		return this.stage.eases
	}

	/** The transitions a cut may name: the stage's (`client.transitions`: the client's own and the game's) */
	get transitions(): TransitionRegistry {
		return this.stage.transitions
	}

	/**
	 * A transition at a cut (B3): the last frame drawn is kept, and the new shot comes in over it for `seconds` (0.6
	 * when left out), as the transition's mask has it (a dissolve, a wipe, an iris opening on a unit, a fade through a
	 * colour). Called just before the camera cuts (or with `shot(..., { transition })`), and settles when it is over.
	 * By id among `transitions`, or a def; the hook `transition` hears it. A skip lets go of it at once
	 */
	transition(which: string | TransitionDef, options: TransitionOptions = {}): Promise<void> {
		return this.shots.transition(which, options)
	}

	/**
	 * Moves the camera to a key in `seconds`, along a curve; at once with none. Stops following. A key leaves what it
	 * does not say as it is. A name is a view of the map saved under it in the editor: `cut.camera('gate', 2)`. The
	 * short form of `shot`
	 */
	camera(key: CameraKey | string, seconds = 0, ease: Ease | string = curves.inOutQuad): Promise<void> {
		return this.shots.camera(key, seconds, ease)
	}

	/**
	 * A shot: the camera moved to a pose in `seconds` (at once when none), along a curve (`ease`, gently when left out),
	 * and the hook `shot` as it gets there. The pose is a key (what it leaves out stays as it is: `{ at: { entity: id },
	 * distance: 15, fov: 50 }`), a view of the map by its name, or several of either: a move through them all, along a
	 * smooth curve (`path`), with the time shared out by the distance. Stops following. The code form of a key of the
	 * camera lane; `dolly`, `zoom`, `orbit`, `pan` and `tilt` make shots of their own
	 */
	shot(key: CameraKey | string | readonly (CameraKey | string)[], options: ShotOptions = {}): Promise<void> {
		return this.shots.shot(key, options)
	}

	/**
	 * A run along a path of the map by its name (`MapPath`: a road), as a camera on tracks: cut to where the run starts,
	 * then along the path for `seconds`, facing the way it goes, its bends rounded when `smooth`
	 * (`cut.rail('road', { seconds: 6, distance: 15, pitch: 0.7, smooth: true })`). Stops following. Nothing but a
	 * warning for a path the map has not. The code form of a rail key of the camera lane
	 */
	rail(path: string, options: RailOptions = {}): Promise<void> {
		return this.shots.rail(path, options)
	}

	/**
	 * Dollies: the camera closer by `by` units of its distance (farther when more than 0, as a dolly out), in
	 * `seconds`. It keeps looking where it looks
	 */
	dolly(by: number, seconds = 1, ease?: Ease | string): Promise<void> {
		return this.shots.dolly(by, seconds, ease)
	}

	/**
	 * Zooms: to a lens (`fov`, degrees: a long lens is a small angle) and, or, a distance, in `seconds`. A zoom of the
	 * lens flattens the picture as a real one does; a dolly does not
	 */
	zoom(to: { fov?: number; distance?: number }, seconds = 1, ease?: Ease | string): Promise<void> {
		return this.shots.zoom(to, seconds, ease)
	}

	/**
	 * Orbits: the camera turned by `radians` around a spot or an entity (where it is then), in `seconds`, at the
	 * distance and the pitch given, or as it looks now. A full turn is 2π; the way round is the sign's
	 */
	orbit(
		center: Vec2 | { entity: number },
		options: { radians: number; seconds?: number; distance?: number; pitch?: number; ease?: Ease | string }
	): Promise<void> {
		return this.shots.orbit(center, options)
	}

	/** Pans: the point looked at moved by `by` on the ground, in `seconds`; the rest as it is */
	pan(by: Vec2, seconds = 1, ease?: Ease | string): Promise<void> {
		return this.shots.pan(by, seconds, ease)
	}

	/** Tilts: the pitch changed by `radians` (down towards the ground when more than 0), in `seconds` */
	tilt(radians: number, seconds = 1, ease?: Ease | string): Promise<void> {
		return this.shots.tilt(radians, seconds, ease)
	}

	/**
	 * Keeps the camera on an entity (an id, or a unit's name) or a group from now on, catching up with it as `options`
	 * say (`FollowOptions`: distance, pitch, yaw, the lens; `lag`, `lead`, `deadzone`, `offset`, `keep`, `fit` for a
	 * group kept whole in the picture); until told to follow something else, moved by a shot, or all of it is gone. Null
	 * stops following. The code form of a follow clip of the camera lane
	 */
	follow(target: number | string | readonly (number | string)[] | null, options: FollowOptions = {}): void {
		this.shots.follow(target, options)
	}

	/**
	 * Frames a group: the camera moved over their middle, as far as it takes to have all of them in the picture with
	 * `padding` units round them, in `seconds` (1 when left out). Stops following. For a group kept framed as it moves,
	 * `follow(group, { fit: true })`
	 */
	fit(
		targets: readonly (number | string)[],
		options: { padding?: number; seconds?: number; ease?: Ease | string; pitch?: number; yaw?: number; fov?: number } = {}
	): Promise<void> {
		return this.shots.fit(targets, options)
	}

	/** Pushes in on a unit: the camera over it, `distance` from it (12 when left out), in `seconds` (1 when left out) */
	focus(
		target: number | string,
		options: { distance?: number; seconds?: number; ease?: Ease | string; pitch?: number; fov?: number } = {}
	): Promise<void> {
		return this.shots.focus(target, options)
	}

	/**
	 * Keeps the camera turned to a unit wherever it stands or goes, whatever the shots do, until `lookAt(null)`. The
	 * camera stays where the shots put it; only what it looks at is the unit
	 */
	lookAt(target: number | string | null): void {
		this.shots.lookAt(target)
	}

	/**
	 * A camera held by hand: where it looks and which way wander a little (`amount` units, at `speed`), noise of the
	 * cut's clock, the same for the same seed (the cut's, `seed`, when left out). Null steadies it
	 */
	handheld(options: HandheldOptions | null = {}): void {
		this.shots.handheld(options)
	}

	/** Shakes the camera, so hard (as a blast nearby does): it settles by itself. Nothing on a stage that cannot */
	shake(strength = 1): void {
		this.shots.shake(strength)
	}

	/**
	 * Plays a clip of an entity's model (see `ClipOptions`), and settles when it ends: played to its end, stopped
	 * (`stopClip`), or cut off by another clip or the unit's death; at once when it has no such clip. With `loop` it plays
	 * until it is stopped. `.stop()` on what it gives back stops the clip there and no longer waits for it, as a skip does
	 */
	clip(id: number, clip: string, options: Omit<ClipOptions, 'onEnd'> = {}): CutStep {
		return this.step((done) => {
			let over = false
			const played = this.stage.playClip(id, clip, {
				...options,
				onEnd: () => {
					over = true
					done()
				}
			})
			if (!played) {
				over = true
				done()
			}
			// let go of before its end (a skip, a race lost, `.stop()`): the clip stops with it, unless another took its place
			return () => {
				if (!over) this.stage.stopClip(id)
			}
		})
	}

	/**
	 * Stops the clip an entity plays on demand (`clip`, a units lane's, `client.playClip`), once or over and over, where
	 * it is: back to what it keeps doing, and a `cut.clip` waiting for it settles
	 */
	stopClip(id: number): void {
		this.stage.stopClip(id)
	}

	/**
	 * Says a line of dialog: a speaker of the view's (`GameView.cinematics.speakers`) and the words (or a message of the game's, by
	 * its key), shown for `seconds` (as long as they take to read when left out), then taken away, and settles then.
	 * Said while another line shows, it waits its turn, and its seconds count from when it shows. Enter or a click
	 * moves it on early. `options` says the rest of how (`SayOptions`: it waits to be moved on, the side, a typewriter,
	 * the voice, the box); a number is its seconds, `Infinity` a line that waits
	 */
	say(speaker: string, text: string | MessageRef, options: number | SayOptions = {}): Promise<void> {
		return this.dialog.say(speaker, text, options)
	}

	/**
	 * Plays a track (`CinematicTrack`, or a game's by its name): the camera from key to key, the lines at their moments,
	 * the clips on their units, and settles when it is over. `units` are the entities of names the track plays clips on,
	 * where the screen cannot know them by their names on the map
	 *
	 * @deprecated A track is a cinematic of three lanes: `cut.play(def)` plays one as data, with any lanes
	 */
	track(track: CinematicTrack | string, units: Record<string, number> = {}): Promise<void> {
		const played = typeof track === 'string' ? this.stage.track(track) : track
		if (!played) {
			this.log.warn('cinematic', `the game has no track called "${track}"`, { track })
			return Promise.resolve()
		}
		return this.play(trackToCinematic(typeof track === 'string' ? track : 'track', played), { units })
	}

	/**
	 * Plays a cinematic as data (`CinematicDef`, or one of the game's by its id: `GameView.cinematics.defs`): each of its
	 * lanes on the cut's time, by the lane's def (`LaneDef`: the client's own and the game's, `stage.lanes`), and
	 * settles when it is over. A sampled lane is set at every frame's time; a run lane's clips start at their moments
	 * and end when they are over; a seek plays everything again from the new time. A muted lane is passed over, and
	 * so is one of a kind no lane plays (a game's not registered here, or one whose item is not built yet). `units`
	 * are entities by the names the def calls them, where the screen cannot know them by their names on the map
	 */
	play(cinematic: CinematicDef | string, options: { units?: Record<string, number>; at?: number } = {}): CutStep {
		return this.defs.play(cinematic, options)
	}

	/**
	 * Blacks the screen out (`opacity` 1), or brings it back (0), over `seconds`, and settles when it is done. It stays
	 * as it was left, after the cinematic too: a game that ends on black has its end shown over it. The short form of
	 * `screen.fade` to the look's colour; on a stage with no screen of its own, the stage's `fade`
	 */
	fade(opacity: number, seconds = 1): Promise<void> {
		if (this.stage.screen) return this.screen.fade(this.stage.screen.get().fade.color, opacity, seconds)
		this.stage.fade(opacity, seconds)
		return this.wait(seconds)
	}

	/**
	 * A step of the cut's own: `step` every frame for `seconds` of the cut's clock with how far along it is (0..1,
	 * through `ease`, 1 at the end), and settles then. What a script's own easing of anything goes on: a pause holds
	 * it, a skip ends it
	 */
	tween(seconds: number, step: (t: number) => void, ease: Ease | string = curves.inOutQuad): Promise<void> {
		const { timers } = this
		const curve = this.eases.of(ease)
		return this.step((done) => {
			const id = timers.tween(seconds, step, { ease: curve, onEnd: done })
			return () => timers.cancel(id)
		})
	}

	/** Where an entity is on the screen now, or nothing for one gone or out of sight: for `until` */
	where(id: number): Vec2 | undefined {
		return this.stage.where(id)
	}

	/** Waits `seconds` of the screen's time */
	wait(seconds: number): Promise<void> {
		return this.step((done) => {
			const id = this.timers.after(seconds, done)
			return () => this.timers.cancel(id)
		})
	}

	/** Waits until `test` holds, checked every frame; or `seconds` at most */
	until(test: () => boolean, seconds = Infinity): Promise<void> {
		return this.step((done) => {
			if (test()) {
				done()
				return () => {}
			}
			let waited = 0
			const id = this.timers.every(1 / 240, () => {
				waited += 1 / 240
				if (test() || waited >= seconds) done()
			})
			return () => this.timers.cancel(id)
		})
	}

	/** Moves on from the line on the screen now, as Enter or a click on it does (`CutDialog.next`) */
	nextLine(): void {
		this.dialog.next()
	}

	/** Ends every step, and with them the script: the player skipped it */
	skip(): void {
		this.skipped = true
		for (const cancel of [...this.pending]) cancel()
		this.shots.letGo()
		this.memory.clear()
		this.dialog.clear()
		this.ui.clear()
		this.input.clear()
		// the world as it was: the units, the props and effects, the game's speed, the map's look and the hour
		this.units.clear()
		this.things.clear()
		this.speed.reset()
		this.env.reset(0.5)
		this.audio.reset(1)
	}

	/**
	 * Moves the cinematic on by a frame of the screen: its clock goes by `dt` at its rate (nothing while paused), its
	 * timers go off, and the camera keeps on what it follows. The client calls it every frame
	 */
	frame(dt: number): void {
		this.frames++
		const step = this.clock.advance(dt)
		if (step > 0) this.timers.update(step)
		if (!this.clock.paused && dt > 0) this.screenTimers.update(dt * this.clock.rate)
		// what keeps the camera on something goes after the shots and the lanes have put it where they want
		if (!this.skipped) this.shots.frame(step)
	}

	/**
	 * A step of the cut's own, waited for: it settles when `start` calls the `done` it is given, and throws `Skipped`
	 * when the cut is skipped, calling what `start` gave back so the step takes away what it put up. Every step of the
	 * cut (a shot, a wait, a line) is one; a game's own steps may be too
	 */
	step(start: (done: () => void) => () => void): CutStep {
		if (this.skipped) {
			const skipped = Promise.reject(new Skipped()) as CutStep
			skipped.stop = () => {}
			return skipped
		}
		let cancel = () => {}
		const promise = new Promise<void>((resolve, reject) => {
			let stop = () => {}
			let over = false
			cancel = () => {
				if (over) return
				over = true
				this.pending.delete(cancel)
				stop()
				reject(new Skipped())
			}
			this.pending.add(cancel)
			stop = start(() => {
				if (over) return
				over = true
				this.pending.delete(cancel)
				resolve()
			})
			if (over) stop()
		}) as CutStep
		// let go of early, as a race's losers are: it ends as a skip ends it, its rejection heard here
		promise.stop = () => {
			promise.catch(() => {})
			cancel()
		}
		return promise
	}

	/**
	 * Waits for a key (its code, `'Enter'`, `'KeyE'`, or what it makes, `'e'`; any but Esc when left out), `seconds` at
	 * most: the player's hands are off, but this key is the cinematic's. Enter on a line moves the line on instead
	 */
	untilKey(key?: string, seconds = Infinity): Promise<void> {
		return this.waitStep({ kind: 'key', ...(key && { key }) }, seconds)
	}

	/** Waits for a click on the picture, `seconds` at most */
	untilClick(seconds = Infinity): Promise<void> {
		return this.waitStep({ kind: 'click' }, seconds)
	}

	/**
	 * Waits for an event of the game's (`'death'`, `'line'`, a game's own `'game'` event...), one that is about a unit
	 * (`unit`: a name or a ref whose entity is the event's `id`) or has fields of values (`match`, or a test of it),
	 * `seconds` at most: a unit's death, a line said
	 */
	untilEvent(
		type: string,
		filter: { unit?: string; match?: Record<string, unknown> | ((event: SessionEvent) => boolean) } = {},
		seconds = Infinity
	): Promise<void> {
		return this.waitStep({ kind: 'event', event: type, ...filter }, seconds)
	}

	/**
	 * Waits until a condition holds (`{ ref: 'gate', alive: false }`, the world's `{ arrived: 'hero' }`, `{ dead: 'gate' }`,
	 * `{ inRange: ['hero', 'gate', 6] }`), checked each frame, `seconds` at most
	 */
	untilWhen(condition: Condition, seconds = Infinity): Promise<void> {
		return this.waitStep({ kind: 'until', until: condition }, seconds)
	}

	/**
	 * Has units do things one after another, as a sequence of the units lane does: each step starts as the one before
	 * ends (an order's end: the unit idle, or the unit it was sent at dead; a clip's end; its `for`), `together` starts
	 * several at once. `unit` is whose a step is that names none. As a step of the cut: over when the last is
	 */
	sequence(steps: readonly UnitStep[], unit = ''): CutStep {
		return this.step((done) => {
			const run = this.stage.lanes.get('units')?.run?.(this, { at: 0, unit, steps } as LaneItem, 0)
			if (!run) {
				done()
				return () => {}
			}
			if (typeof run === 'function') {
				done()
				return run
			}
			void run.ended?.then(done)
			return run.stop
		})
	}

	/** Goes on once the first of the steps is over, and lets go of the others */
	async race(steps: readonly Promise<void>[]): Promise<void> {
		try {
			await Promise.race(steps)
		} finally {
			for (const step of steps) (step as Partial<CutStep>).stop?.()
		}
	}

	/** Goes on once every one of the steps is over */
	async all(steps: readonly Promise<void>[]): Promise<void> {
		await Promise.all(steps)
	}

	/** A wait as a void step that can be let go of */
	private waitStep(wait: WaitFor, seconds: number): CutStep {
		const waiting = waitOn(this, wait, seconds)
		const step = waiting.then(() => {}) as CutStep
		step.stop = () => {
			step.catch(() => {})
			waiting.catch(() => {})
			waiting.stop()
		}
		return step
	}
}

/**
 * How a cinematic is played
 *
 * @beta
 */
export interface PlayOptions {
	/** The game waits while it plays, where the simulation runs in the page (single player). It goes on otherwise */
	hold?: boolean
	/** The player can skip it with Esc. True when left out */
	skippable?: boolean
	/**
	 * Black bars above and below: as they are (true, when left out), none (false), or the ratio of the picture they
	 * leave between them (2.39: the widest of films; 1.85)
	 */
	letterbox?: boolean | number
	/**
	 * The player's hands are off, but the HUD stays as it is: a tutorial pointing at something, a short move of the
	 * camera. Without it, and without `hud`, the HUD makes way as a whole
	 */
	holdInput?: boolean
	/** The parts of the HUD that stay while it plays (`HudWidget`: `minimap`, `objectives`...); the rest make way */
	hud?: readonly HudWidget[]
	/** How fast the cinematic's clock goes against the screen's: 1 when left out, 0.5 is slow motion (`CutClock.rate`) */
	rate?: number
	/** Seconds into the cinematic it begins at: the editor playing from where the playhead is */
	startAt?: number
	/**
	 * The camera goes back to where it was before, once it ends or is skipped: an intro. Otherwise it stays on what the
	 * cinematic looked at last, and eases back to how far and how steeply the player looks
	 */
	back?: boolean
	/** What the cinematic is handed (see `Cinematic`) */
	params?: Record<string, unknown>
	/**
	 * The seed of what is random to look at in it (a handheld camera): the same seed, the same picture, on every screen.
	 * A number made of its id when left out
	 */
	seed?: number
	/**
	 * For one of the view's that is both data and a script (`CinematicEntry`): the script plays the data itself, when
	 * it likes (`cut.play(id)`), rather than the data playing as the script starts
	 */
	manual?: boolean
}

/**
 * The client's title card as a part of a cinematic's interface (`ui: 'title'`): `mountTitleCard` on the cut's clock, handed the clip's title,
 * words, look and fades. Every cut has it; the view's entry's own part of the name takes its place
 *
 * @beta
 */
export const TITLE_CARD: CutUiContent = { mount: (element, props) => mountTitleCard(element, props.props as TitleCardProps, props.cut.timers) }
