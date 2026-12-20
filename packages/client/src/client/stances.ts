import { DEFAULT_STANCE, stance, stanceCommand, type StanceDef, STANCES } from '@v12-engine/engine'
import type { EntityView } from './GameState'
import type { BadgeWidget } from './game/unitHud'
import type { CardContext, GameButton } from './view'

/*
 * Stances on the screen (master plan FI1): the buttons of the command card that put the selected units in a stance
 * (`stanceButtons`, for `GameView.hud.cardButtons`), and a badge for the plate of a unit not in the default one
 * (`stanceBadge`). The rules are the engine's `stancesPack`
 */

/**
 * What the stance buttons are made of
 *
 * @beta
 */
export interface StanceButtonsOptions {
	/** The stances, in the order of the buttons: the usual four when left out (`STANCES`), as `stancesPack` was given */
	stances?: readonly StanceDef[]
	/**
	 * The button that opens the stances as a menu of the card's, so that the four take no room on the root: its
	 * words, its key and its slot (K and the first free slot when left out). `false` puts the four on the root
	 * themselves, at `from`
	 */
	opener?: { label?: string; description?: string; hotkey?: string; slot?: number; icon?: string } | false
	/** The menu the four are on: `stances` when left out, the root when there is no opener and none is said */
	menu?: string
	/** The slot of the first of the four (0..11): the first of the menu when left out; the first free ones on the root */
	from?: number
	/** A picture for each, by its id: none when left out */
	icon?: (def: StanceDef) => string | undefined
	/** How the stance the selected are in is marked: a dot before its name when left out */
	mark?: (def: StanceDef) => string
}

/**
 * The stance a unit is in, as the screen knows it: what the rules told its owner (the `stance` component), else the
 * default
 *
 * @internal
 */
export function stanceOfView(entity: EntityView, stances: readonly StanceDef[] = STANCES): StanceDef {
	const id = (entity.state.components?.[stance.id] as string | undefined) ?? DEFAULT_STANCE
	return stances.find((def) => def.id === id) ?? stances.find((def) => def.id === DEFAULT_STANCE) ?? stances[0]
}

/** The selected units of the player's that fight: what a stance is for */
const fightersOf = (context: CardContext): EntityView[] =>
	context.selected.filter((entity) => !!entity.own && !!entity.def.attacks?.length && entity.def.kind === 'unit')

/** The menu the stances are on when nothing says */
export const STANCES_MENU = 'stances'

/**
 * The buttons of the command card that put the selected units in a stance, for `GameView.hud.cardButtons`
 * (`cardButtons: stanceButtons()`, or spread beside the game's own). Shown with a selection of the player's fighting
 * units: one button on the root opens them as a menu of the card's, where there is one a stance, the stance they are
 * in (the first of them) marked, each sending the engine's `stance` command; `opener: false` puts the four on the
 * root themselves
 *
 * @beta
 */
export function stanceButtons(options: StanceButtonsOptions = {}): (context: CardContext) => GameButton[] {
	const { stances = STANCES, icon, mark = (def) => `• ${def.name}` } = options
	const opener = options.opener === false ? undefined : { label: 'Stance', hotkey: 'K', ...options.opener }
	const menu = options.menu ?? (opener ? STANCES_MENU : undefined)
	const from = options.from ?? (menu ? 0 : undefined)
	return (context) => {
		const fighters = fightersOf(context)
		if (!fighters.length) return []
		const current = stanceOfView(context.primary && fighters.includes(context.primary) ? context.primary : fighters[0], stances)
		const entities = fighters.map((entity) => entity.id)
		const buttons: GameButton[] = stances.map((def, index) => ({
			id: `stance.${def.id}`,
			label: def.id === current.id ? mark(def) : def.name,
			description: def.description,
			hotkey: def.hotkey,
			...(from !== undefined && { slot: from + index }),
			...(menu && { menu }),
			...(icon?.(def) && { icon: icon(def) }),
			command: stanceCommand.make({ entities, stance: def.id })
		}))
		if (!opener) return buttons
		return [
			{
				id: 'stances',
				label: opener.label,
				description: opener.description ?? `${current.name}: how they take to the enemies around them`,
				hotkey: opener.hotkey,
				...(opener.slot !== undefined && { slot: opener.slot }),
				...(opener.icon && { icon: opener.icon }),
				opens: menu
			},
			...buttons
		]
	}
}

/**
 * A badge for a unit's plate saying its stance, for a unit in any but the default: its name's first letter in the
 * owner's colour. Nothing for the default stance, so the plate stays as it was
 *
 * @beta
 */
export function stanceBadge(entity: EntityView, stances: readonly StanceDef[] = STANCES): BadgeWidget | undefined {
	const def = stanceOfView(entity, stances)
	if (def.id === DEFAULT_STANCE) return undefined
	return { badge: def.name.slice(0, 1).toUpperCase(), border: 'owner', shape: 'circle', size: 12 }
}
