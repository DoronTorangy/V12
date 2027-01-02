import type { ActionDef, BindingLike } from '#client/client/actions'
import type { GameClientApi } from '#client/client/clientApi'
import type { PadPress } from './reader'

/**
 * The buttons of a controller the client's actions come with, for a game played with a cursor (`GameView.input.pad`): A
 * selects, X orders, Y attacks, B puts away, LB with the four is a hero's abilities, RT with them the other orders
 *
 * @beta
 */
export const PAD_ACTIONS: Readonly<Record<string, readonly string[]>> = {
	select: ['Pad:A'],
	order: ['Pad:X'],
	'card.attack': ['Pad:Y'],
	back: ['Pad:B'],
	menu: ['Pad:Start'],
	legend: ['Pad:Back'],
	'hero.ability.1': ['Pad:LB+Pad:X'],
	'hero.ability.2': ['Pad:LB+Pad:Y'],
	'hero.ability.3': ['Pad:LB+Pad:B'],
	'hero.ability.4': ['Pad:LB+Pad:A'],
	'hero.shop': ['Pad:LB+Pad:Up'],
	'dialog.next': ['Pad:LB+Pad:Down'],
	'card.stop': ['Pad:RT+Pad:B'],
	'card.hold': ['Pad:RT+Pad:X'],
	'card.patrol': ['Pad:RT+Pad:Y'],
	ping: ['Pad:RT+Pad:A'],
	'ping.wheel': ['Pad:RT+Pad:LB'],
	'selection.next': ['Pad:RB'],
	'selection.clear': ['Pad:LS'],
	'select.army': ['Pad:Up'],
	'hero.select.1': ['Pad:Right'],
	'hero.select.2': ['Pad:RT+Pad:Right'],
	'worker.idle': ['Pad:Down'],
	'worker.idle.all': ['Pad:RT+Pad:Down'],
	'camera.lastAlert': ['Pad:Left'],
	'camera.follow': ['Pad:RS']
}

/**
 * How a game is played by a controller (`GameView.input.pad`)
 *
 * @beta
 */
export interface PadPlay {
	/**
	 * Whether the left stick moves a cursor over the game, the right one the view, and the client's actions come with the buttons
	 * of `PAD_ACTIONS`. Yes when left out. False for a game that is played another way: it reads the sticks itself (`client.pad`)
	 */
	cursor?: boolean
	/** The buttons the actions come with, by their id, in the place of `PAD_ACTIONS`' own. An action may say its own too (`ActionDef.pad`) */
	actions?: Record<string, readonly BindingLike[]>
	/**
	 * Hears the controller's buttons, pressed and let go of, before the client does, with no window over the game. True takes a
	 * press: nothing of the client's comes of it. Which action a button is, `client.keys.isPadAction` says
	 */
	hear?: (press: PadPress, client: GameClientApi) => boolean | void
}

/** The actions with the buttons they come with in a game */
export function withPad<C>(defs: ActionDef<C>[], play: PadPlay = {}): ActionDef<C>[] {
	const buttons: Record<string, readonly BindingLike[]> = { ...(play.cursor !== false && PAD_ACTIONS), ...play.actions }
	return defs.map((def) => (buttons[def.id] && !def.pad ? { ...def, pad: buttons[def.id] } : def))
}
