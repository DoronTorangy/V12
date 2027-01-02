import type { SessionEvent, Vec2 } from '@v12-engine/engine'
import type { EntityView, GameState } from './GameState'
import type { PingMode } from './PlayerController'
import type { MixerOptions } from './AppMixer'
import type { Hearing, SoundTweak } from './SoundPlayer'
import type { SoundDef } from './soundDefs'

/**
 * What things sound like. Kept apart from the simulation data like the looks. Sounds are named by
 * the files in public/sounds: a name stands for all of its files (sword_1, sword_2...) and each time
 * one of them is picked, so the same thing does not sound the same every time.
 */

/**
 * Sounds of one kind of unit or building. Left out ones are those of all units or all buildings
 *
 * @beta
 */
export interface EntitySounds {
	/** When it starts to swing or shoots */
	attack?: string
	/** When a blow lands, or what it shot arrives */
	hit?: string
	/** A foot comes down: each `foot` mark of the clip it walks with (`ClipDef.marks`) */
	foot?: string
	/** The sound of the unit's death; the type's `voice.death` first, then the set's */
	death?: string
	/** When the player selects it */
	select?: string
	/** When the player gives it an order */
	order?: string
	/** What it says, for those that speak */
	voice?: Voice
}

/**
 * The lines of someone who speaks. They are heard the way they were recorded, one at a time, and after a line
 * the speaker keeps quiet for a moment: not every order gets an answer
 *
 * @beta
 */
export interface Voice {
	/** Told to go somewhere. In the place of `order` */
	move?: string
	/** Told to attack */
	attack?: string
	/** In the place of `death` */
	death?: string
	/** When it casts, by the id of the ability, next to what the ability sounds like */
	abilities?: Record<string, string>
	/**
	 * What it says when picked or sent, decided in code: a line for a long walk, another for the tenth click, quiet in
	 * a cutscene. A sound's name, `null` for nothing, or nothing for the line above. With how long it then keeps quiet
	 */
	respond?: (context: ResponseContext) => string | null | undefined | { sound: string | null; rest?: number }
}

/**
 * What a unit answers to (`Voice.respond`)
 *
 * @beta
 */
export interface ResponseContext {
	/** The unit that is picked or sent */
	entity: EntityView
	/** Whether it was picked (`select`) or told to do something (`order`) */
	kind: 'select' | 'order'
	/** What it was told to do, for an order */
	order?: PingMode
	/** How many times in a row it was picked or sent before, quickly: for the lines of a unit clicked too often */
	repeats: number
	/** The game as the player knows it */
	state: GameState
}

/**
 * What an event of the session sounds like, decided in code (`SoundSet.soundFor`): a scream for a death by a dragon, a
 * clang on a hit on plate, nothing in a cutscene. A sound's name, or `{ sound, at, volume }`; `null` for silence; nothing
 * for what the set declares
 *
 * @beta
 */
export type SoundChooser = (event: SessionEvent, context: SoundContext) => string | null | undefined | { sound: string; at?: Vec2; volume?: number }

/**
 * What a `SoundChooser` is told besides the event
 *
 * @beta
 */
export interface SoundContext {
	/** The entity the event is about, where it has one: still there, or gone with the event (a death) */
	entity?: EntityView
	/** The game as the player knows it */
	state: GameState
	/** Whether a cinematic is playing */
	cinematic: boolean
}

/**
 * How loud one play of a blow or a spell is, by who it comes from (`SoundSet.mixFor`): `volume` times what would be, and
 * the rest of `SoundTweak`. Nothing leaves it as it is
 *
 * @beta
 */
export type SoundMixer = (
	heard: { sound: string; kind: 'attack' | 'hit' | 'cast' | 'strike'; source: EntityView },
	state: GameState
) => (SoundTweak & { volume?: number }) | undefined

/**
 * The sounds of a game: what each unit, building and ability sounds like, and the music and the ambience
 *
 * @beta
 */
export interface SoundSet {
	/**
	 * How each sound is played, by its name, wherever it is played from (a unit's, an ability's, one standing on the map,
	 * a cinematic's): its volume, how much higher or lower each time, its reach and cutoff, its bus (campaign plan EQ9).
	 * What the game's `sounds.json` says is laid over it (`SOUNDS_FILE`, the editor's Sounds panel); each sound as what
	 * plays it asks when left out
	 */
	defs?: Record<string, SoundDef>
	/** What an event sounds like, decided in code, over what the set declares: see `SoundChooser` */
	soundFor?: SoundChooser
	/** The mix of swings, shots, blows and spells by who they come from (the player's own over the rest): see `SoundMixer` */
	mixFor?: SoundMixer
	/** A footstep, for every unit whose type names none (`EntitySounds.foot`): sounded at each `foot` mark of the clip it walks with */
	footstep?: string
	/** For every unit */
	unit?: EntitySounds
	/** For every building */
	building?: EntitySounds
	/** By the type of unit or building */
	types?: Record<string, EntitySounds>
	/** When an ability goes off, by its id. `cast` for those left out */
	abilities?: Record<string, string>
	/** When an ability goes off charged (see `AbilityDef.charge`), by its id. Its own sound for those left out */
	charged?: Record<string, string>
	/** An ability goes off that has no sound of its own. Silence when left out, as for each of these */
	cast?: string
	/** When what an ability set off arrives: its missile hits, its star comes down. By the id of the ability */
	strikes?: Record<string, string>
	/** A worker's blow on what it gathers (a tree's, the `chop` event) */
	chop?: string
	/** A worker builds or mends */
	work?: string
	/** A shot that hits an area comes down */
	impact?: string
	/** When a hit lands a critical blow */
	crit?: string
	/** Gold for a kill */
	bounty?: string
	/** When a hero gains a level */
	levelUp?: string
	/** The game said no */
	error?: string
	/** An order was given */
	click?: string
	/** A line of chat came. Silent when left out */
	chat?: string
	/** A player of the side pinged the map. `click` when left out */
	ping?: string
	/** Something of the player's is under attack where they are not looking (see `GameView.hud.alertFor`). `error` when left out */
	alert?: string
	/** When the player wins */
	victory?: string
	/** When the player loses */
	defeat?: string
	/** Tracks in public/sounds/music, played one after the other */
	music?: string[]
	/** Sounds in the background, all at once and over and over: wind, birds. Each one file, made to loop */
	ambience?: string[]
	/** How far the sounds of the game carry. A game seen from closer up hears less far */
	hearing?: Hearing
	/** The game's own buses, the duck under a voice, a low-pass on pause, its snapshots (`MixerOptions`; in code, `sounds.mixer`) */
	mix?: MixerOptions
	/**
	 * The sounds loaded before the game starts: all of them (`'all'`, when left out), those named, or those a function
	 * says yes to. The rest are fetched behind the game, a few at a time, and one heard before it is there is fetched
	 * then: played late, up to `late` seconds, or skipped
	 */
	preload?: 'all' | readonly string[] | ((name: string) => boolean)
	/** Seconds a sound fetched as it is first heard may start late; one later is skipped. 0.25 when left out */
	late?: number
}

/**
 * The sounds of a view, as its `SoundSet.preload` cuts them: those loaded before the game starts (`now`), and those
 * fetched behind it (`later`)
 *
 * @internal
 */
export function preloadOf(names: Iterable<string>, preload: SoundSet['preload'] = 'all'): { now: string[]; later: string[] } {
	const now: string[] = []
	const later: string[] = []
	const wanted = preload === 'all' ? () => true : typeof preload === 'function' ? preload : (name: string) => preload.includes(name)
	for (const name of names) (wanted(name) ? now : later).push(name)
	return { now, later }
}
