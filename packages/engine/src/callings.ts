import type { UnitTypeDef } from './defs'
import type { Rules } from './game'
import type { Registry } from './registry'

/*
 * Callings (items-and-spells plan, phase 4): what a hero is good at, as a MOBA has its roles. A hero is not boxed into
 * one: it has several, each with a strength from 1 to 3 (`HeroDef.callings`: Duskblade is Stalker 3 and Roamer 2).
 * They lock nothing; they guide: the shop's suggestions and filters, the tooltips, a computer player's picks. They are
 * data, so a game renames them, adds to them or replaces them (`heroesPack({ callings })`)
 */

/**
 * One calling a hero may have (`HeroDef.callings`): what it is called and what it plays as, with its picture and
 * colour for the HUD
 *
 * @beta
 */
export interface CallingDef {
	/** Its id, what a hero's `callings` and an item's `suits` name it by: `vanguard` */
	id: string
	/** What the player sees it called: Vanguard */
	name: string
	/** What a hero of it does, in a few words, for a tooltip */
	description?: string
	/**
	 * Its picture: an address of an image, or the name of a glyph the HUD draws (`registerGlyph`). The HUD draws the
	 * engine's own callings by their ids; the first letter of the name for one with neither
	 */
	icon?: string
	/** The colour it is shown in, a CSS colour: the HUD's accent when left out */
	color?: string
}

/**
 * How strong a hero is in a calling, from 1 (a little of it) to 3 (what it is above all)
 *
 * @beta
 */
export type CallingStrength = 1 | 2 | 3

/**
 * The callings the engine brings, those of a classic hero arena game under names of its own. What a game with the
 * heroes pack has when it says none (`HeroSettings.callings`); a game takes them, some of them, changes them or gives
 * its own: `heroesPack({ callings: [...defaultCallings().filter((each) => each.id !== 'roamer'), myOwn] })`. A new list
 * each time it is asked, to change as a game likes
 *
 * @beta
 */
export function defaultCallings(): CallingDef[] {
	return [
		{ id: 'vanguard', name: 'Vanguard', description: 'Starts fights and takes the hits', icon: 'vanguard', color: '#c9a66b' },
		{ id: 'keeper', name: 'Keeper', description: 'Heals, shields and saves allies', icon: 'keeper', color: '#8fd694' },
		{ id: 'binder', name: 'Binder', description: 'Stuns, roots and holds enemies down', icon: 'binder', color: '#7fb4e6' },
		{ id: 'reaver', name: 'Reaver', description: 'Lasting damage up close, and drains', icon: 'reaver', color: '#d9734e' },
		{ id: 'stalker', name: 'Stalker', description: 'Picks off one target and gets out', icon: 'stalker', color: '#b07ad9' },
		{ id: 'ranger', name: 'Ranger', description: 'Steady damage from range, stronger late', icon: 'ranger', color: '#e6c84e' },
		{ id: 'arcanist', name: 'Arcanist', description: 'Bursts and areas of damage with spells', icon: 'arcanist', color: '#6fa0ff' },
		{ id: 'roamer', name: 'Roamer', description: 'Clears camps and moves about the map', icon: 'roamer', color: '#6cbf7a' }
	]
}

/**
 * The callings of a game: those of its heroes pack (`heroesPack({ callings })`), what the rules say of heroes
 * (`RuleSettings.heroes.callings`), or the engine's own (`defaultCallings`). Asked of a registry, the game's settings
 * as they came out; of rules, what they say
 *
 * @beta
 */
export function callingsOf(game: Registry | Pick<Rules, 'packs' | 'settings'>): readonly CallingDef[] {
	if ('kinds' in game) return game.settings.heroes.callings
	const pack = game.packs?.find((each) => each.id === 'core.heroes') as { callings?: readonly CallingDef[]; options?: { callings?: readonly CallingDef[] } } | undefined
	const said = (game.settings?.heroes as { callings?: readonly CallingDef[] } | undefined)?.callings
	return pack?.options?.callings ?? said ?? pack?.callings ?? defaultCallings()
}

/**
 * A hero's callings, strongest first (in the order its type gives those of one strength), each with its definition:
 * one the game has no definition of is named by its id. None for a unit type that is no hero or says none
 *
 * @beta
 */
export function heroCallings(
	game: Registry | Pick<Rules, 'packs' | 'settings'>,
	def: Pick<UnitTypeDef, 'hero'>
): { calling: CallingDef; strength: CallingStrength }[] {
	const said = def.hero?.callings
	if (!said) return []
	const known = callingsOf(game)
	return Object.entries(said)
		.map(([id, strength]) => ({ calling: known.find((each) => each.id === id) ?? { id, name: id }, strength: clampStrength(strength) }))
		.sort((a, b) => b.strength - a.strength)
}

/** A strength as a calling has it, 1 to 3, whatever a data file said */
const clampStrength = (strength: number): CallingStrength => Math.min(Math.max(Math.round(strength), 1), 3) as CallingStrength

/**
 * How strong a hero's type is in a calling: 0 for one it does not have
 *
 * @beta
 */
export const callingStrength = (def: Pick<UnitTypeDef, 'hero'>, calling: string): number => def.hero?.callings?.[calling] ?? 0

/**
 * The rules with their callings in the place of what they were (`callingsOf`): the heroes pack's, made again with them
 * (its own options, rules and parts kept), or the rules' heroes settings for a game without the pack. What a
 * `data.json`'s `callings` (`GameData.callings`) and the Data panel's Callings come to. The rules given are not changed
 *
 * @beta
 */
export function withCallings(rules: Rules, callings: readonly CallingDef[]): Rules {
	const list = [...callings]
	const packs = rules.packs ?? []
	const pack = packs.find((each) => each.id === 'core.heroes') as
		| (NonNullable<Rules['packs']>[number] & { options?: Record<string, unknown>; callings?: readonly CallingDef[] })
		| undefined
	if (!pack) return { ...rules, settings: { ...rules.settings, heroes: { ...rules.settings?.heroes, callings: list } } as Rules['settings'] }
	const own = pack.settings
	const remade = {
		...pack,
		options: { ...pack.options, callings: list },
		callings: list,
		settings: (settings: Parameters<NonNullable<typeof own>>[0]) => {
			const said = own?.call(pack, settings) ?? {}
			return { ...said, heroes: { ...said.heroes, callings: list } } as ReturnType<NonNullable<typeof own>>
		}
	}
	return { ...rules, packs: packs.map((each) => (each === pack ? remade : each)) }
}
