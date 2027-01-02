import type { ProjectileView } from '#client/client/GameState'
import type { KeptStorage } from '#client/client/storage'
import type { Assets } from '#client/client/assets'
import type { GameSession, Outcome, SessionEvent, Vec2 } from '@v12-engine/engine'
import type { EntityView, GameState } from '#client/client/GameState'
import type { PingMode } from '#client/client/PlayerController'
import type { EntitySounds, SoundMixer, SoundSet } from '#client/client/sounds'
import { SoundPlayer } from '#client/client/SoundPlayer'
import type { Limits } from '#client/client/limits'
import type { AppMixer } from '#client/client/AppMixer'

const VOICE_VOLUME = 0.85
/** Seconds someone who speaks keeps quiet after a line before it answers an order again */
const VOICE_REST = 2.5
/** A unit answers at most this often, in milliseconds, so a flurry of clicks is not a flurry of answers */
const RESPONSE_GAP = 350
/** Milliseconds within which picking or sending the same unit again counts as once more in a row */
const REPEAT_GAP = 1500

/** Where an event happened, where it says so itself */
const pointOf = (event: SessionEvent): Vec2 | undefined =>
	'x' in event && 'z' in event && typeof event.x === 'number' && typeof event.z === 'number' ? { x: event.x, z: event.z } : undefined

/**
 * What the game sounds like: what happens in it, where it happens, and units of the player answering when they are
 * picked or sent. The game's view says which sound is which (`GameView.sounds`); silent without one
 */
export class AudioDirector {
	readonly sounds: SoundPlayer
	/** When a unit of the player last answered */
	private lastResponse = 0
	/** Who was last picked or sent, and how often in a row, quickly: for `Voice.respond` */
	private repeated = { id: -1, count: 0, at: 0 }
	/** The sound of the blow of the swing each unit has under way, to be called off if the swing is (`attackCancelled`) */
	private readonly blows = new Map<number, () => void>()
	/** Entities whose swing has its blow sounded by the clip's `hit` mark: the clock does not sound it as well (`claimBlow`) */
	private readonly marked = new Set<number>()
	/** Whether a cinematic is playing, for `soundFor`. Set by the client */
	cinematic = false
	/**
	 * The sounds of one of an entity's attacks, where its look gives them (`AttackLook.sound`, `hitSound`): over the type's
	 * `attack` and `hit`. Set by the client
	 */
	weaponSounds?: (entity: EntityView, weapon: number) => { attack?: string; hit?: string } | undefined
	/** Which of its attacks each entity swung last: what its blow and its shot sound like */
	private readonly weapons = new Map<number, number>()

	constructor(
		private readonly session: GameSession,
		private readonly state: GameState,
		private readonly set: SoundSet | undefined,
		listener: () => { x: number; z: number; yaw: number },
		assets?: Assets,
		limits?: Limits,
		storage?: KeptStorage,
		/** The app's sound, which this scene's attaches to (`SoundPlayer`) */
		mixer?: AppMixer
	) {
		this.sounds = new SoundPlayer(listener, set?.hearing, assets, limits, storage, mixer)
		if (set?.mix) this.sounds.mixer.configure(set.mix)
		if (set?.late !== undefined) this.sounds.late = set.late
		if (set?.ambience) this.sounds.playAmbience(set.ambience)
	}

	/** The sounds of a kind of entity, with those of all units or all buildings where it has none */
	soundsOf(entity: EntityView): EntitySounds {
		const set = this.set
		if (!set) return {}
		const sounds = { ...(entity.isUnit ? set.unit : set.building), ...set.types?.[entity.def.id] }
		// a footstep for every unit that has none of its own
		if (entity.isUnit && !sounds.foot && set.footstep) sounds.foot = set.footstep
		return sounds
	}

	/**
	 * What a blow of an entity's sounds like, or its shot arriving: its last attack's (`AttackLook.hitSound`), else its
	 * type's `hit`
	 */
	blowOf(entity: EntityView): string | undefined {
		return this.weaponSounds?.(entity, this.weapons.get(entity.id) ?? 0)?.hit ?? this.soundsOf(entity).hit
	}

	/** The blow of the swing this entity has begun is sounded by its clip's `hit` mark, not by the clock of the swing */
	claimBlow(id: number): void {
		this.marked.add(id)
	}

	/** The clip's `hit` mark is reached: whether it is to sound the blow (once; not where the swing was called off or the game decided the sound) */
	takeBlow(id: number): boolean {
		return this.marked.delete(id)
	}

	/**
	 * A blow or a spell of somebody's, as the game mixes it (`SoundSet.mixFor`). With a `delay`, gives back what calls it off
	 */
	playFrom(
		kind: Parameters<SoundMixer>[0]['kind'],
		sound: string | undefined,
		source: EntityView | undefined,
		at: Vec2 | undefined,
		volume: number,
		delay?: number
	): (() => void) | undefined {
		const mix = sound && source ? this.set?.mixFor?.({ sound, kind, source }, this.state) : undefined
		const loud = volume * (mix?.volume ?? 1)
		if (delay !== undefined) return this.sounds.schedule(sound, at, loud, delay, 'effects', mix)
		if (mix) this.sounds.play(sound, at, loud, 0, 'effects', mix)
		else this.sounds.play(sound, at, loud)
		return undefined
	}

	/** The click of an order given */
	click(): void {
		this.sounds.play(this.set?.click, undefined, 0.4, 0, 'interface')
	}

	/** An entity of the player answers being selected or ordered about */
	respond(id: number, kind: 'select' | 'order', order?: PingMode): void {
		const entity = this.state.get(id)
		if (!entity || entity.owner !== this.session.playerId) return
		const now = performance.now()
		const { repeated } = this
		repeated.count = repeated.id === id && now - repeated.at < REPEAT_GAP ? repeated.count + 1 : 0
		repeated.id = id
		repeated.at = now
		if (now - this.lastResponse < RESPONSE_GAP) return
		this.lastResponse = now
		const sounds = this.soundsOf(entity)
		// the game's line, where it decides one
		const decided = sounds.voice?.respond?.({ entity, kind, order, repeats: repeated.count, state: this.state })
		if (decided !== undefined) {
			const line = typeof decided === 'object' && decided !== null ? decided : { sound: decided }
			if (line.sound) this.sounds.say(line.sound, id, { volume: VOICE_VOLUME, rest: line.rest ?? VOICE_REST })
			return
		}
		if (kind === 'select' || !sounds.voice) return this.sounds.play(sounds[kind], undefined, 0.7, 0, 'interface')
		// those who speak say something about where they are sent. What they cast has lines of its own
		if (order === 'ability') return
		this.sounds.say(order === 'attack' ? sounds.voice.attack : sounds.voice.move, id, { volume: VOICE_VOLUME, rest: VOICE_REST })
	}

	/** A shot arrived: what shot it is heard hitting */
	landed(shot: ProjectileView): void {
		const shooter = this.state.get(shot.source ?? -1)
		if (shooter) this.playFrom('hit', this.blowOf(shooter), shooter, shot, 0.6)
	}

	/** The game was won or lost */
	outcome(outcome: Outcome): void {
		if (outcome !== 'playing') this.sounds.play(outcome === 'victory' ? this.set?.victory : this.set?.defeat)
	}

	/** Plays what an event of the session sounds like, where it happened. `removed` is what left the state with it */
	hear(event: SessionEvent, removed: EntityView[]): void {
		const set = this.set
		if (!set) return
		if (set.soundFor) {
			const entity = 'id' in event ? (this.state.get(event.id) ?? removed.find((gone) => gone.id === event.id)) : undefined
			const decided = set.soundFor(event, { entity, state: this.state, cinematic: this.cinematic })
			// the game says what this swing sounds like: the clip's mark does not sound the blow as well
			if (decided !== undefined && event.type === 'attack') this.marked.delete(event.id)
			if (decided === null) return
			if (decided !== undefined) {
				const sound = typeof decided === 'string' ? { sound: decided } : decided
				const kind = event.type === 'attack' || event.type === 'cast' || event.type === 'strike' ? event.type : undefined
				const where = sound.at ?? entity?.pos ?? pointOf(event)
				if (kind) this.playFrom(kind, sound.sound, entity, where, sound.volume ?? 0.8)
				else this.sounds.play(sound.sound, where, sound.volume ?? 0.8)
				return
			}
		}
		const at: Vec2 | undefined = 'id' in event ? this.state.get(event.id)?.pos : undefined
		switch (event.type) {
			case 'attack': {
				const entity = this.state.get(event.id)
				if (!entity) return
				const weapon = event.weapon ?? 0
				this.weapons.set(entity.id, weapon)
				// the attack's own, where its look gives them, over the type's
				const own = this.weaponSounds?.(entity, weapon)
				const sounds = { ...this.soundsOf(entity), ...(own?.attack && { attack: own.attack }), ...(own?.hit && { hit: own.hit }) }
				this.playFrom('attack', sounds.attack, entity, at, 0.5)
				// the blow is heard when it lands. What is shot is heard when it arrives
				// claimed: the mark sounds it (`takeBlow`)
				const marked = this.marked.has(entity.id)
				if (marked) this.blows.delete(entity.id)
				else if (sounds.hit && !entity.def.attacks?.[weapon]?.projectileSpeed) {
					const call = this.playFrom('hit', sounds.hit, entity, at, 0.6, entity.attackTiming(weapon)?.swing ?? 0)
					if (call) this.blows.set(entity.id, call)
					else this.blows.delete(entity.id)
				}
				return
			}
			case 'attackCancelled': {
				// the swing never lands: its blow is not heard
				this.marked.delete(event.id)
				this.blows.get(event.id)?.()
				this.blows.delete(event.id)
				return
			}
			case 'death': {
				this.weapons.delete(event.id)
				// gone from the state by now
				const entity = removed.find((dead) => dead.id === event.id)
				if (!entity) return
				const sounds = this.soundsOf(entity)
				if (sounds.voice?.death) this.sounds.say(sounds.voice.death, entity.id, { at: entity.pos, volume: VOICE_VOLUME, always: true })
				else this.sounds.play(sounds.death, entity.pos, 0.8)
				return
			}
			case 'chop':
				return this.sounds.play(set.chop, at, 0.5)
			case 'work':
				return this.sounds.play(set.work, at, 0.5)
			case 'cast': {
				// charged, it sounds the way its charged sound does, where it has one
				const sound = (event.charged && set.charged?.[event.ability]) || set.abilities?.[event.ability]
				const caster = event.id === undefined ? undefined : this.state.get(event.id)
				this.playFrom('cast', sound ?? set.cast, caster, { x: event.x, z: event.z }, 0.8)
				const line = caster && this.soundsOf(caster).voice?.abilities?.[event.ability]
				// the player's own are heard wherever the view is
				if (line) this.sounds.say(line, caster.id, { at: caster.owner === this.session.playerId ? undefined : caster.pos, volume: VOICE_VOLUME })
				return
			}
			case 'strike': {
				const caster = event.id === undefined ? undefined : this.state.get(event.id)
				this.playFrom('strike', set.strikes?.[event.impact ?? event.ability], caster, { x: event.x, z: event.z }, 0.8)
				return
			}
			case 'impact':
				return this.sounds.play(set.impact, event, 0.9)
			case 'crit':
				return this.sounds.play(set.crit, at, 0.7)
			case 'bounty':
				return this.sounds.play(set.bounty, event, 0.6)
			case 'levelUp':
				if (this.state.get(event.id)?.owner === this.session.playerId) this.sounds.play(set.levelUp)
				return
			case 'message':
				if (event.kind === 'error') this.sounds.play(set.error, undefined, 0.6, 0, 'interface')
				return
		}
	}

	dispose(): void {
		this.sounds.dispose()
	}
}
