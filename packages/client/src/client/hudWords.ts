/**
 * The words the HUD's model says things in (design review U12): what a unit is doing, under the selection and on a
 * hero's panel. The client's, in English, as data on the view (`GameView.hud.words`) for a game to change, word by word;
 * where the words depend on the entity, `GameView.hud.activity` decides them in code
 */
import { CLIENT_WORDS } from './messages'

/**
 * The HUD's words. Those with `{item}` or `{resource}` in them have the name of what is made or carried put there
 *
 * @beta
 */
export interface HudWords {
	/** What a unit is doing, by the order it carries out (`move`, `attack`, `harvest`…); an order with none says its id */
	orders: Readonly<Record<string, string>>
	/** A unit of the player's that does nothing */
	idle: string
	/** Fighting with no order of its own (it was attacked, or saw an enemy) */
	fighting: string
	/** Told not to attack */
	holdingFire: string
	/** Asleep, not the player's (a camp at night) */
	sleeping: string
	/** A building going up */
	underConstruction: string
	/** What a building's queue does: `{item}` is its first */
	training: string
	/** Words for a building researching something */
	researching: string
	/** Words for a building upgrading to another type */
	upgrading: string
	/** Words for a hero being revived */
	reviving: string
	/** A worker on the way to a resource, and back with it: `{resource}` is its name, in lower case */
	gathering: string
	/** Words for a worker on the way back with a resource */
	returning: string
	/** A hero in a queue whose type the player is not told */
	hero: string
}

/**
 * What a game changes of the HUD's words (`GameView.hud.words`): any of them, and any of the orders' by id
 *
 * @beta
 */
export type HudWordsChange = Partial<Omit<HudWords, 'orders'>> & { orders?: Readonly<Record<string, string>> }

/** The fields of the HUD's words that are words, each the key of the client's table it is under (`hud.idle`) */
const FIELDS = [
	'idle',
	'fighting',
	'holdingFire',
	'sleeping',
	'underConstruction',
	'training',
	'researching',
	'upgrading',
	'reviving',
	'gathering',
	'returning',
	'hero'
] as const

/**
 * The HUD's words as a table has them: `hud.<field>`, and each order's `hud.orders.<id>`. What it has not is not in it
 *
 * @internal
 */
export function hudWordsIn(table: Readonly<Record<string, string>> | undefined): HudWordsChange {
	const change: { -readonly [K in keyof HudWordsChange]: HudWordsChange[K] } = {}
	if (!table) return change
	for (const field of FIELDS) if (table[`hud.${field}`] !== undefined) change[field] = table[`hud.${field}`]
	const orders = Object.entries(table).filter(([key]) => key.startsWith('hud.orders.'))
	if (orders.length) change.orders = Object.fromEntries(orders.map(([key, words]) => [key.slice('hud.orders.'.length), words]))
	return change
}

/**
 * The client's words, as a game that says nothing of them has them: those of its table (`CLIENT_WORDS`, `hud.idle`…)
 *
 * @beta
 */
export const HUD_WORDS: HudWords = { orders: {}, ...hudWordsIn(CLIENT_WORDS) } as HudWords

/**
 * The HUD's words as a view has them: the client's, the view's packs' over them in order, the view's own over those
 *
 * @internal
 */
export function hudWords(changes: readonly (HudWordsChange | undefined)[], base: HudWords = HUD_WORDS): HudWords {
	let words = base
	for (const change of changes) if (change) words = { ...words, ...change, orders: { ...words.orders, ...change.orders } }
	return words
}

/** A word with its blanks filled: `{item}` and the like, by name. A blank with nothing for it goes, and the space with it */
export const fillWords = (words: string, blanks: Readonly<Record<string, string>>): string =>
	words.replace(/\{(\w+)\}/g, (_, name: string) => blanks[name] ?? '').trim()
