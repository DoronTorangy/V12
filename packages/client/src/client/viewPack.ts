import type { GameSession, Message } from '@v12-engine/engine'
import type { Hands } from './hands/hands'
import type { EntityView, GameState } from './GameState'
import type { HudWords, HudWordsChange } from './hudWords'
import type { HudModelSlots } from './ui'

/*
 * The view's half of what a game opts into (design review U12): as a game's rules take the engine's heroes, shops and
 * camps as a pack (`GamePack`, `heroesPack`), its view takes what the HUD says of them (`ViewPack`, `heroesViewPack`).
 * The HUD's model keeps a core of its own (the selection, the card, the resources, the objectives, the mode); every
 * other thing it describes is a describer's, a slot each (`HudModelSlots`), worked out only where one is registered
 */

/**
 * What a describer is given each time the HUD updates: the game as the client knows it, what is selected, the HUD's
 * words, the keys
 *
 * @beta
 */
export interface HudDescribeContext {
	/** The game as the client knows it: the entities, as the local player sees them */
	readonly state: GameState
	/** The session the game runs in, for what the state does not hold */
	readonly session: GameSession
	/** What is selected, in its order */
	readonly selected: readonly EntityView[]
	/** The HUD's words, as the view has them (`GameView.hud.words`) */
	readonly words: HudWords
	/** The key an action is on (`client.keys`), as a button shows it: empty where none is */
	key(action: string): string
	/** A message of the rules, in the game's words (`GameView.hud.messages`) */
	wordsOf(message: Message | undefined): string | undefined
	/** The player's hands, for the client's own describers @internal */
	readonly hands: Hands
}

/**
 * What fills a slot of the HUD's model (`HudModelSlots`) as the HUD updates: whenever the game or the player's hands
 * changed since the last time, not every frame. What it gives is compared with what the slot holds, and what reads the
 * slot hears only of what says something else
 *
 * @beta
 */
export type HudDescriber<K extends keyof HudModelSlots = keyof HudModelSlots> = (context: HudDescribeContext) => HudModelSlots[K]

/**
 * Describers by the slot each fills
 *
 * @beta
 */
export type HudDescribers = { [K in keyof HudModelSlots]?: HudDescriber<K> }

/**
 * A part of the view a game opts into (`GameView.packs`), as its rules opt into a `GamePack`: what the HUD describes
 * of it (`describe`), and the words it says that in (`words`, under the view's own). A later pack's describer of a slot
 * takes the place of an earlier's, and the view's own (`GameView.hud.describe`) of both
 *
 * @beta
 */
export interface ViewPack {
	/** Unique among the view's packs: what a game's view asks of (`hasViewPack`) */
	id: string
	/** What the pack describes for the HUD, a describer for each slot it fills (`HudDescribers`) */
	describe?: HudDescribers
	/** The words the pack says its descriptions in, laid under the view's own (`HudWordsChange`) */
	words?: HudWordsChange
}

/**
 * Whether a view has a pack on, by its id
 *
 * @beta
 */
export const hasViewPack = (view: { packs?: readonly ViewPack[] }, id: string): boolean => !!view.packs?.some((pack) => pack.id === id)
