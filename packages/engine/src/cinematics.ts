import {
	cinematicChoice as cinematicChoiceEvent,
	cinematicPlayed,
	cinematicCued as cinematicCuedEvent,
	cinematicEnded as cinematicEndedEvent,
	enteredArea
} from '#engine/engineEvents'
import { defineComponent } from './components'
import { defineListener } from './events'
import type { Audience } from './dialog'
import type { PlayerId } from './entity'
import { plain } from './plain'
import { type Step, waitUntil } from './sequences'
import { defineTimer } from './timers'
import type { World } from './world'
import { replicateEvent } from './replication'

/**
 * Cinematics are the screen's: the camera, the HUD making way, the player's hands off. What they are is in a game's
 * view, by id (`GameView.cinematics.defs`). The rules say when one plays, so that it comes at the moment of the game it is
 * about (the start of the mission, a boss coming, the last wave beaten), the same moment for everyone, and a save
 * knows it was played: `playCinematic` now, or `cinematic` as a step of a sequence.
 *
 * The rules and the screen talk both ways. The rules cue a cinematic playing (`cueCinematic`: the gate is open, go on)
 * and a script or the data waits for the cue (`cut.untilCue`, a hook `cue:<name>`). The screen tells the rules when one
 * they played is over, and how (the `cinematic` command, as the player who saw it): the engine says so as
 * `cinematicEnded`, which a sequence waits for (`waitFor(cinematicEndedEvent)`, or `cinematic(id, { wait: 'ended' })`).
 * Being a command, it is in a replay, so what a story does after a cinematic is the same on every screen and every
 * time; the screen's cinematic is not in a replay, as screens are not
 */

/**
 * A cinematic the rules play, as the engine's `cinematic` event carries it to the screens
 *
 * @beta
 */
export interface CinematicCue {
	/** Which of the view's cinematics */
	id: string
	/** Who sees it. Everyone when left out */
	to?: PlayerId[]
	/**
	 * The game waits while it plays. Only where the simulation runs on the player's machine (single player): a screen
	 * whose game runs elsewhere plays it with the game going on, as a server does not stop for one player
	 */
	hold: boolean
	/** The player may skip it */
	skippable: boolean
	/** What the rules hand the cinematic: the road of this map to fly down. Plain data, as it goes to every screen */
	params?: Record<string, unknown>
}

/**
 * How a cinematic the rules played ended on a player's screen: played to its end, skipped, stopped (the game left, code
 * stopped it), made way for another, or never played (one already playing would not make way)
 *
 * @beta
 */
export type CinematicOutcome = 'ended' | 'skipped' | 'stopped' | 'replaced' | 'ignored'

/** The outcomes a screen may report, for the command's check */
export const CINEMATIC_OUTCOMES = ['ended', 'skipped', 'stopped', 'replaced', 'ignored'] as const

/**
 * A cue the rules send to the cinematic playing on some screens (`cueCinematic`), as the engine's `cinematicCued` event
 * carries it
 *
 * @beta
 */
export interface CinematicCueSent {
	/** Its name, as the cinematic waits for it (`cut.untilCue('gate')`, a hook `cue:gate`) */
	cue: string
	/** Who it goes to. Everyone when left out */
	to?: PlayerId[]
	/** What it carries to the cinematic. Plain data */
	params?: Record<string, unknown>
}

/**
 * A cinematic the rules played is over on a player's screen (the engine's `cinematicEnded` event), as that player's
 * screen said with the `cinematic` command
 *
 * @beta
 */
export interface CinematicEnded {
	/** Whose screen it ended on */
	player: PlayerId
	/** Which of the view's cinematics */
	cinematic: string
	/** How it ended there */
	outcome: CinematicOutcome
}

/**
 * How a cinematic is played when a rule calls for it: who sees it, whether the game waits and whether it can be skipped
 *
 * @beta
 */
export interface CinematicOptions {
	/** Who sees it: a player, some, or everyone. Everyone when left out */
	to?: Audience
	/** The game waits while it plays, in single player. False when left out */
	hold?: boolean
	/** The player may skip it. True when left out */
	skippable?: boolean
	/**
	 * What the cinematic is handed (`Cinematic` is given it): what the rules know and the screen does not, like the
	 * road of the map being played. Plain data
	 */
	params?: Record<string, unknown>
}

/**
 * Plays one of the view's cinematics on the screens of the players it is for, now. Asked for while the world is being made
 * (a mission whose first step is its film), it is played as the first tick runs, when there are screens to hear of it
 *
 * @beta
 */
export function playCinematic(world: World, id: string, options: CinematicOptions = {}): void {
	const { to = 'everyone', hold = false, skippable = true, params } = options
	const cue: CinematicCue = {
		id,
		to: audience(to),
		hold,
		skippable,
		...(params && { params: plain(params, `params of the cinematic "${id}"`, 'Cinematic') as Record<string, unknown> })
	}
	if (world.tick === 0) world.timers.after(0, playedAtStart, cue)
	else world.events.emit(cinematicPlayed, cue)
}

/** A cinematic asked for before the world's first tick, played in it: what a world tells before it has no screen to hear it */
export const playedAtStart = defineTimer<CinematicCue>({ id: 'core.cinematicAtStart', run: (world, cue) => world.events.emit(cinematicPlayed, cue) })

/** Who a cue or a cinematic goes to, as a list: everyone's is left out */
const audience = (to: Audience): PlayerId[] | undefined => (to === 'everyone' ? undefined : Array.isArray(to) ? to : [to])

/**
 * Cues the cinematic playing on the screens of the players it is for (everyone when left out): one waiting for it
 * (`cut.untilCue(name)`) goes on, and the view's hooks of it (`cue:<name>`) run. Nothing happens where none plays, or
 * the one playing does not listen for it. `params` is plain data the cue carries
 *
 * @beta
 */
export function cueCinematic(world: World, cue: string, options: { to?: Audience; params?: Record<string, unknown> } = {}): void {
	const { to = 'everyone', params } = options
	world.events.emit(cinematicCuedEvent, {
		cue,
		to: audience(to),
		...(params && { params: plain(params, `params of the cue "${cue}"`, 'Cinematic') as Record<string, unknown> })
	})
}

/**
 * A step of a sequence that cues the cinematic playing (see `cueCinematic`): `[wait(4), cinematicCue('gateOpen')]`
 *
 * @beta
 */
export const cinematicCue =
	<D = undefined>(cue: string, options?: { to?: Audience; params?: Record<string, unknown> }): Step<D> =>
	(world) =>
		cueCinematic(world, cue, options)

/**
 * What a sequence waits for after a cinematic it played: its end for the player it was for (`ended`), the first of the
 * players' ends (`any`), or every player's (`all`). `ended` for a cinematic of several players is `all`
 *
 * @beta
 */
export type CinematicWait = 'ended' | 'any' | 'all'

/** The sequences waiting for a cinematic to end on players' screens: in the world, so that a save keeps the count */
export const waits = defineComponent<{ list: { run: number; cinematic: string; waiting: PlayerId[]; any: boolean }[] }>({
	id: 'core.cinematicWaits',
	default: () => ({ list: [] })
})

/**
 * A player's screen says a cinematic the rules played is over (the `cinematic` command): the engine says so to the rules
 * (`cinematicEnded`), and a sequence that waits for it counts it
 */
export function cinematicEnded(world: World, player: PlayerId, cinematic: string, outcome: CinematicOutcome): void {
	if (world.states.has(waits)) {
		for (const entry of world.state(waits).list) {
			if (entry.cinematic !== cinematic || !entry.waiting.includes(player)) continue
			entry.waiting = entry.any ? [] : entry.waiting.filter((other) => other !== player)
		}
	}
	world.events.emit(cinematicEndedEvent, { player, cinematic, outcome })
}

/**
 * A player picked an answer of a choice of a cinematic on their screen (the engine's `cinematicChoice` event), as their
 * screen said with the `cinematicChoice` command: the rules branch on it (`waitFor(cinematicChoiceEvent, ...)`), so that
 * the story's branch is the same on every screen and in a replay
 *
 * @beta
 */
export interface CinematicChoice {
	/** Whose screen it was picked on */
	player: PlayerId
	/** Which of the view's cinematics */
	cinematic: string
	/** The choice's name in the cinematic (`choice` when it gave none), and the answer's id */
	question: string
	/** The id of the answer picked */
	choice: string
	/** Whether nobody picked and the time ran out on its default */
	timedOut: boolean
}

/** A player's pick of a choice of a cinematic, as their screen said: heard by the rules as `cinematicChoice` */
export function cinematicChose(world: World, choice: CinematicChoice): void {
	world.events.emit(cinematicChoiceEvent, choice)
}

/**
 * The players a cinematic goes to that have a screen to say it ended: the ones of `to` (everyone's when left out) the
 * computer does not play, and not the neutral ones, the creeps, or a seat the map leaves empty (`controller: 'nobody'`)
 */
function screensOf(world: World, to: PlayerId[] | undefined): PlayerId[] {
	const computers = new Set(world.computers.list())
	const out: PlayerId[] = []
	for (const player of world.players.values()) {
		if (player.neutral || player.creeps || computers.has(player.id) || (to && !to.includes(player.id))) continue
		if (world.sides.unplayed(player.id)) continue
		out.push(player.id)
	}
	return out
}

/**
 * A step of a sequence that plays one of the view's cinematics: `defineSequence({ id: 'td.start', steps: [cinematic('td.intro', {
 * hold: true }), ...talk(...)] })`. It does not wait for it (with `hold`, the game, and the sequence with it, waits),
 * unless told to: `wait: 'ended'` goes on once the player it was for has seen it end (or skipped it), `any` once one
 * of the players it went to has, `all` once every one of them has. Only players with a screen are waited for (not the
 * computer's, nor a seat the map leaves to nobody); one who left a game of several never says, so a sequence for many waits for `any` where that matters.
 * With a wait it is two steps, which `defineSequence` takes as they are
 *
 * @public
 */
export function cinematic<D = undefined>(id: string, options?: CinematicOptions & { wait?: undefined }): Step<D>
/**
 * With `wait`: the cinematic played, then a wait for its end (see the other form), as two steps
 *
 * @public
 */
export function cinematic<D = undefined>(id: string, options: CinematicOptions & { wait: CinematicWait }): Step<D>[]
export function cinematic<D = undefined>(id: string, options: CinematicOptions & { wait?: CinematicWait } = {}): Step<D> | Step<D>[] {
	const { wait, ...rest } = options
	const play: Step<D> = (world) => playCinematic(world, id, rest)
	if (!wait) return play
	const begin: Step<D> = (world, _data, run) => {
		const state = world.state(waits)
		// what a sequence stopped before its cinematic ended left behind goes
		state.list = state.list.filter((entry) => entry.run !== run && world.sequences.running(entry.run))
		state.list.push({ run, cinematic: id, waiting: screensOf(world, audience(rest.to ?? 'everyone')), any: wait === 'any' })
		playCinematic(world, id, rest)
	}
	const over = waitUntil<D>((world, _data, run) => {
		const state = world.state(waits)
		const entry = state.list.find((candidate) => candidate.run === run)
		if (entry && entry.waiting.length > 0) return false
		state.list = state.list.filter((candidate) => candidate !== entry)
		return true
	})
	return [begin, over]
}

/** A cinematic played, to whom it is for: everyone when it names nobody */
export const toldCinematic = replicateEvent(cinematicPlayed, 'cinematic', ({ id, to, hold, skippable, params }, view) =>
	!to || to.includes(view.player) ? { type: 'cinematic', cinematic: id, hold, skippable, ...(params && { params }) } : undefined
)

/** A cue of the rules to a cinematic playing, to whom it is for */
export const toldCinematicCue = replicateEvent(cinematicCuedEvent, 'cinematicCue', ({ cue, to, params }, view) =>
	!to || to.includes(view.player) ? { type: 'cinematicCue', cue, ...(params && { params }) } : undefined
)

/**
 * The regions whose cinematic has played (`MapRegion.cinematic`), by name: kept in the world, so that a save knows
 *
 * @internal
 */
export const regionCinematicsPlayed = defineComponent<Record<string, true>>({ id: 'core.regionCinematics', default: () => ({}) })

/**
 * A region of the map with a cinematic (`MapRegion.cinematic`, ED4) plays it for everyone, once, the first time a unit
 * of a player (not the neutral, nor a building) walks in, unless the game plays it its own way (`play: 'code'`)
 *
 * @beta
 */
export const regionCinematic = defineListener({
	id: 'core.regionCinematic',
	event: enteredArea,
	run(world, { area, entity }) {
		const region = world.map.regions.find((each) => each.name === area)
		const cinematic = region?.cinematic
		if (!cinematic || cinematic.play === 'code' || world.player(entity.owner).neutral) return
		const played = world.state(regionCinematicsPlayed)
		if (played[area]) return
		world.setState(regionCinematicsPlayed, { ...played, [area]: true })
		playCinematic(world, cinematic.id)
	}
})
