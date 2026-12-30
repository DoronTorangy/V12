/**
 * What lies under a game's sounds: the air of the land it is played in, the music of that land and of a battle in it, and the work that goes
 * on in the buildings the player looks at. A map says which land it is by the music it names (`MapEnvironment.music`)
 */
import type { GameClient, GameClientApi, GameFramePhase, SoundLoop } from '@v12-engine/client'
import type { Race } from 'folk'
import type { Crowding } from './crowding'
import { FADES, LANDS, Score } from './score'
import { deadInView } from './witheringLife'

export const AT_WORK: Record<Race, string> = {
	brinehold: 'works-brinehold',
	coldforge: 'works-coldforge',
	windhollow: 'works-windhollow',
	mothveil: 'works-mothveil',
	dreadmarrow: 'works-dreadmarrow'
}
/** How far off a building at work is still heard, in cells */
const WORK_REACH = 17

/** Seconds between two looks at the field */
const EVERY = 0.5
/** The health lost near the camera, half of it forgotten in this many seconds: how hot a fight is (`score.ts`) */
const FORGOTTEN = 4
/** A fight this near what the camera looks at is the player's own, in cells: one at the other end of the map has no say in the music */
const HEARD = 40
/** An enemy this near what the camera looks at is one the player has seen, in cells */
const SEEN = 26
/** What is left of the music and the air while an ultimate goes off in view, and the seconds they take to step back and to come again */
const HUSHED = { to: 0.45, in: 0.3, out: 1.6 }

/** One game's: what of it is playing */
class Soundscape {
	private readonly air?: SoundLoop
	private readonly work = new Map<string, SoundLoop>()
	private health = new Map<number, number>()
	private heat = 0
	private since = 0
	private watched = false
	private readonly score = new Score()
	/** The piece it asked for last. Where another plays, somebody else has a say in it (a menu before the game), and it leaves that alone */
	private track?: string
	private hushed = false
	/** A cinematic was running the last time it looked */
	private filmed = false

	constructor(
		private readonly client: GameClientApi,
		private readonly crowd: Crowding
	) {
		this.track = this.land()
		const air = this.track && LANDS[this.track]?.air
		if (air) this.air = client.sounds.loop(air)
		this.air?.volume(1)
	}

	/** The calm of the hour, as the map or the rules name it */
	private land(): string | undefined {
		return (this.client as GameClient).mapEnvironment.music?.[0] ?? this.client.view.sounds?.music?.[0]
	}

	frame(dt: number): void {
		this.hush()
		this.since += dt
		if (this.since < EVERY) return
		const past = this.since
		const lost = this.look()
		this.heat = this.heat * 0.5 ** (past / FORGOTTEN) + lost
		this.since = 0
		// (over dead land nothing of it is left: `witheringLife.ts` has the wind there)
		this.air?.volume(1 - deadInView(this.client))
		// (a cinematic has music of its own, and gives back what there was: as loud as before too, where it was the same piece)
		const filmed = !!this.client.ui.cinematic()
		if (this.filmed && !filmed) this.client.sounds.musicVolume(1, 2)
		this.filmed = filmed
		if (!filmed) this.music(past)
	}

	/** The music and the air step back for an ultimate. (a cinematic has a mix of its own) */
	private hush(): void {
		const hushed = !this.client.ui.cinematic() && this.crowd.isUnderGreat(this.client.camera.focus)
		if (hushed === this.hushed) return
		this.hushed = hushed
		for (const bus of ['music', 'ambience'] as const) this.client.sounds.scale(bus, hushed ? HUSHED.to : 1, hushed ? HUSHED.in : HUSHED.out)
	}

	/** Goes over the field once: how much health was lost near the camera since the last time. Sets how loud the work of each race's buildings is */
	private look(): number {
		const { state, camera } = this.client
		const health = new Map<number, number>()
		const nearest = new Map<string, number>()
		let lost = 0
		this.watched = false
		for (const entity of state.entities.values()) {
			if (entity.isUnit) {
				health.set(entity.id, entity.health)
				const far = Math.hypot(entity.pos.x - camera.focus.x, entity.pos.z - camera.focus.z)
				if (far < HEARD) lost += Math.max(0, (this.health.get(entity.id) ?? 0) - entity.health)
				if (far < SEEN && state.isEnemy(entity)) this.watched = true
				continue
			}
			const sound = AT_WORK[entity.def.race as Race]
			if (!sound || entity.construction !== undefined) continue
			const far = Math.hypot(entity.pos.x - camera.focus.x, entity.pos.z - camera.focus.z)
			if (far < (nearest.get(sound) ?? WORK_REACH)) nearest.set(sound, far)
		}
		this.health = health
		for (const sound of new Set([...nearest.keys(), ...this.work.keys()])) {
			if (!this.work.has(sound)) this.work.set(sound, this.client.sounds.loop(sound, 'effects'))
			this.work.get(sound)!.volume((1 - (nearest.get(sound) ?? WORK_REACH) / WORK_REACH) ** 2)
		}
		return lost
	}

	private music(dt: number): void {
		const { sounds, state } = this.client
		const land = this.land()
		if (!land || sounds.musicTracks[0] !== this.track) return
		const { mood, track } = this.score.next(
			land,
			{ heat: this.heat, watched: this.watched, dead: deadInView(this.client), playing: state.outcome === 'playing' },
			dt
		)
		if (track === this.track) return
		this.track = track
		sounds.setMusic([track], { crossfade: FADES[mood] })
	}
}

/** The soundscape of every game played, as a phase of its frame */
export function soundscape(crowd: Crowding): GameFramePhase {
	const playing = new WeakMap<GameClientApi, Soundscape>()
	return {
		name: 'soundscape',
		run({ dt }, client) {
			let scape = playing.get(client)
			if (!scape) playing.set(client, (scape = new Soundscape(client, crowd)))
			scape.frame(dt)
		}
	}
}
