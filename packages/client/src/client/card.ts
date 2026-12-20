import type { CardCommand, CardPlace, GameView } from './view'

/**
 * Where the client puts the buttons of the command card, and their keys, for a game whose view does not say
 * (`GameView.hud.card`). The classic RTS layout, with no two commands on the same slot or key: Attack Ground, which
 * the classic layout gives G as Gather has it, goes on T
 */
export const CARD: Record<CardCommand, CardPlace> = {
	move: { slot: 0, hotkey: 'M' },
	stop: { slot: 1, hotkey: 'S' },
	hold: { slot: 2, hotkey: 'H' },
	attack: { slot: 3, hotkey: 'A' },
	harvest: { slot: 4, hotkey: 'G' },
	return: { slot: 5, hotkey: 'R' },
	patrol: { slot: 6, hotkey: 'P' },
	follow: { slot: 7, hotkey: 'L' },
	rally: { slot: 7, hotkey: 'Y' },
	'build-menu': { slot: 8, hotkey: 'B' },
	'upgrade-building': { slot: 8, hotkey: 'U' },
	repair: { slot: 9, hotkey: 'I' },
	attackGround: { slot: 10, hotkey: 'T' },
	'skills-menu': { slot: 11, hotkey: 'O' },
	revive: { slot: 4, hotkey: 'V' },
	shop: { slot: 0, hotkey: 'P' },
	unload: { slot: 5, hotkey: 'U' },
	cancel: { slot: 11, hotkey: 'Esc' }
}

/** Where a command goes on the card of a game, and its key: as its view says, or the client's layout */
export const placeOf = (view: GameView, command: CardCommand): CardPlace => view.hud?.card?.[command] ?? CARD[command]
