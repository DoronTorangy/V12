import { type ActionDef, withGameActions } from './actions'
import { QUICK_SAVE, quickLoad, saveInPlace } from './autosave'
import { CARD, placeOf } from './card'
import type { GameClientApi } from './clientApi'
import type { CardCommand, GameView } from './view'
import { withPad } from './pad/defaults'
import { groundAttack, type Registry, type UnitTypeDef, upgradesOf } from '@v12-engine/engine'

/*
 * The client's own actions: what the keys and the pointer do in a game, each with the keys it comes with. The
 * classic RTS keys, as a set a game changes (`GameView.input.keys.actions`): other keys, other words, some left out, its own added. The
 * player's own keys take their place (`client.keys`, the screen of the keys).
 *
 * Where two are on one key, the one asked first has it when it is its to do: a hero's keys with a hero selected, the
 * line of a dialog while one is said. So their order here is the order they are asked in.
 */

/**
 * Whether an action of the client's is of any use in a game, by what the game's units can do: a hero's keys where
 * there is a hero, Gather where something harvests, Build where something builds. The lists of the keys (the
 * shortcuts, the screen of the keys) leave out what is not, so that a game of knights alone does not list the shop.
 * An action of the game's own always is
 */
export function actionApplies(def: Pick<ActionDef<unknown>, 'id' | 'when'>, registry: Pick<Registry, 'units'> | undefined): boolean {
	// with no registry to ask (a HUD drawn with no game), every action is listed
	if (!registry) return true
	const any = (test: (unit: UnitTypeDef) => unknown) => registry.units.all().some(test)
	if (def.when === 'hero' || def.id.startsWith('hero.')) return any((unit) => unit.hero)
	switch (def.id) {
		case 'worker.idle':
		case 'worker.idle.all':
			return any((unit) => unit.harvester || unit.builds?.length)
		case 'card.attack':
		case 'card.patrol':
			return any((unit) => !!unit.attacks?.length)
		case 'card.attackGround':
			return any((unit) => groundAttack(unit) >= 0)
		case 'card.harvest':
		case 'card.return':
			return any((unit) => unit.harvester)
		case 'card.repair':
		case 'card.build-menu':
			return any((unit) => unit.builds?.length)
		case 'card.rally':
			return any((unit) => unit.trains?.length)
		case 'card.unload':
			return any((unit) => unit.transport)
		case 'card.upgrade-building':
			return any((unit) => upgradesOf(unit).length)
		case 'card.revive':
			return any((unit) => unit.revives)
		case 'card.shop':
			return any((unit) => unit.sells?.length)
		case 'card.skills-menu':
			return any((unit) => unit.hero)
		default:
			return true
	}
}

/**
 * The headings actions are listed under, in order, and their words. A game's own headings come after them
 *
 * @internal
 */
export const ACTION_GROUPS: Record<string, string> = {
	camera: 'Camera',
	selection: 'Selecting',
	orders: 'Orders',
	heroes: 'Heroes',
	groups: 'Control groups',
	interface: 'Interface'
}

const QUEUED = 'after what is already ordered'

/**
 * What moves the view: the camera's own, which a tool that has a camera and no game (the map editor) has too
 *
 * @beta
 */
export const CAMERA_ACTIONS: readonly ActionDef<unknown>[] = [
	{ id: 'camera.left', label: 'Scroll left', group: 'camera', family: 'Scroll', default: ['ArrowLeft'], held: true },
	{ id: 'camera.right', label: 'Scroll right', group: 'camera', family: 'Scroll', default: ['ArrowRight'], held: true },
	{ id: 'camera.up', label: 'Scroll up', group: 'camera', family: 'Scroll', default: ['ArrowUp'], held: true },
	{ id: 'camera.down', label: 'Scroll down', group: 'camera', family: 'Scroll', default: ['ArrowDown'], held: true },
	{
		id: 'camera.turnLeft',
		label: 'Look left',
		hint: 'Turns the view for as long as it is held',
		group: 'camera',
		default: ['KeyQ', 'Alt+KeyQ'],
		held: true
	},
	{
		id: 'camera.turnRight',
		label: 'Look right',
		hint: 'Turns the view for as long as it is held',
		group: 'camera',
		default: ['KeyE', 'Alt+KeyE'],
		held: true
	},
	{ id: 'camera.drag', label: 'Drag the map', group: 'camera', default: ['MouseMiddle'], held: true, pointer: true }
]

/** The words of the card's commands, for the list of keys */
const CARD_LABELS: Record<Exclude<CardCommand, 'cancel'>, string> = {
	move: 'Move',
	stop: 'Stop',
	hold: 'Hold position',
	attack: 'Attack',
	attackGround: 'Attack the ground',
	patrol: 'Patrol',
	follow: 'Follow',
	harvest: 'Gather',
	return: 'Bring back what is carried',
	repair: 'Repair',
	'build-menu': 'Build',
	'skills-menu': 'Skills, of a hero selected with other units',
	'upgrade-building': 'Upgrade the building',
	revive: 'Revive a hero',
	rally: 'Set the rally point',
	shop: 'Shop',
	unload: 'Unload'
}

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth']
const nth = (index: number) => ORDINALS[index] ?? `${index + 1}th`

/** The numbers of the control groups, in the order of their keys */
const GROUP_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]
/** The views a player saves to come back to (`camera.save.N`, `camera.recall.N`) */
const VIEW_NUMBERS = [1, 2, 3, 4]

/** The action a hero's ability is on, by its place among what the hero learns: its key is the game's (`GameView.input.keys.abilities`) */
export const abilityAction = (index: number) => `hero.ability.${index + 1}`
/** The action a spell a hero brought along is on, by its place among them (`GameView.input.keys.spells`) */
export const spellAction = (index: number) => `hero.spell.${index + 1}`

/**
 * The client's own actions for a game, as its view has the keys of the card and of heroes (`GameView.hud.card`,
 * `GameView.input.keys`). What the game says of the actions themselves (`keys.actions`) is not in it: see `actionsOf`
 *
 * @beta
 */
export function clientActions(view: GameView): ActionDef<GameClientApi>[] {
	const keys = view.input?.keys ?? {}
	const abilities = keys.abilities ?? []
	const hero = (client: GameClientApi) => !!client.controller.hero()
	const defs: ActionDef<GameClientApi>[] = []

	// ---- a hero's own: asked first, so that with a hero selected its keys are its own
	abilities.forEach((key, index) =>
		defs.push({
			id: abilityAction(index),
			label: `${nth(index)} ability`,
			group: 'heroes',
			family: 'Abilities. Some go off at once, some ask where',
			default: [key],
			shift: QUEUED,
			when: 'hero',
			// its button on the card has the key once it is learnt: with a hero, the key is the hero's before that too
			run: hero
		})
	)
	;(keys.spells ?? []).forEach((key, index) =>
		defs.push({
			id: spellAction(index),
			label: `${nth(index)} spell`,
			group: 'heroes',
			family: 'The spells a hero brings along',
			default: [key],
			shift: QUEUED,
			when: 'hero',
			run: hero
		})
	)
	// a point into an ability: Ctrl with its key, or with Q, W, E and R for a game that names no keys
	const learnt = abilities.length ? abilities : ['Q', 'W', 'E', 'R']
	learnt.forEach((key, index) =>
		defs.push({
			id: `hero.learn.${index + 1}`,
			label: `A point into the ${nth(index).toLowerCase()} ability`,
			group: 'heroes',
			family: 'Put a point into that ability',
			default: [`Ctrl+${key}`],
			when: 'hero',
			run: (client) => hero(client) && (client.controller.learn(index), true)
		})
	)
	for (let slot = 1; slot <= 6; slot++)
		defs.push({
			id: `hero.slot.${slot}`,
			label: `Use what is carried in slot ${slot}`,
			group: 'heroes',
			family: 'Use what is carried in that slot',
			default: [`Digit${slot}`],
			shift: QUEUED,
			when: 'hero',
			run: (client, press) => hero(client) && client.controller.useSlot(slot - 1, press.shift)
		})
	if (keys.shop)
		defs.push({
			id: 'hero.shop',
			label: 'Open the shop the hero stands at',
			hint: 'Open the shop the hero stands at. Right click buys',
			group: 'heroes',
			default: [keys.shop],
			when: 'hero',
			run: (client) => hero(client) && client.controller.mode.kind === 'normal' && client.controller.toggleShop()
		})

	// ---- selecting
	defs.push(
		{
			id: 'select',
			label: 'Select',
			hint: 'Select one, or with a drag everything in the box. Twice on a unit: every one of its type nearby',
			group: 'selection',
			default: ['MouseLeft'],
			pointer: true,
			shift: 'adds to, or takes out of, the selection'
		},
		{
			id: 'selection.next',
			label: 'Next unit type in the selection',
			group: 'selection',
			default: ['Tab'],
			run: (client) => (client.controller.cycleSubgroup(false), true)
		},
		{
			id: 'selection.previous',
			label: 'Previous unit type in the selection',
			group: 'selection',
			default: ['Shift+Tab'],
			run: (client) => (client.controller.cycleSubgroup(true), true)
		},
		{
			id: 'selection.lock',
			label: 'Lock what is selected',
			hint: 'Lock what is selected: clicks on the map leave it as it is',
			group: 'selection',
			default: ['Backquote'],
			run: (client) => client.controller.setSelectionLocked(!client.controller.selectionLocked)
		},
		{
			id: 'selection.clear',
			label: 'Select nothing',
			hint: 'Let go of what is selected, locked or not',
			words: 'deselect unselect clear selection none',
			group: 'selection',
			default: [],
			run: (client) => client.controller.selection.length > 0 && (client.controller.select([]), true)
		}
	)
	for (let index = 0; index < 4; index++)
		defs.push({
			id: `hero.select.${index + 1}`,
			label: `Select the ${nth(index).toLowerCase()} hero`,
			group: 'selection',
			family: 'Select a hero. Twice looks at it',
			default: [`F${index + 1}`],
			run: (client) => (client.controller.selectHero(index), true)
		})
	defs.push(
		{
			id: 'worker.idle',
			label: 'Next idle worker',
			group: 'selection',
			default: ['F8'],
			run: (client) => (client.controller.selectIdleWorker(false), true)
		},
		{
			id: 'worker.idle.all',
			label: 'Every idle worker',
			group: 'selection',
			default: ['Shift+F8', 'Ctrl+F8'],
			run: (client) => (client.controller.selectIdleWorker(true), true)
		},
		{
			id: 'select.army',
			label: 'Select the army',
			hint: 'Select every unit of yours that fights: not the workers',
			words: 'army all units fighters',
			group: 'selection',
			default: ['Shift+Backquote'],
			run: (client) => client.controller.selectArmy()
		},
		{
			id: 'bars.peek',
			label: 'Show the health of everything in view',
			hint: 'Show the health of everything in view, while held',
			group: 'selection',
			default: ['AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'],
			held: true,
			run: (client, press) => void (client.peekBars = press.down)
		}
	)

	// ---- orders
	defs.push(
		{
			id: 'order',
			label: 'Order',
			hint: 'Move, attack, gather, help build, set a rally point: what fits what is clicked',
			group: 'orders',
			default: ['MouseRight'],
			pointer: true,
			shift: QUEUED
		},
		{
			id: 'order.circle',
			label: 'Order, in a circle',
			hint: 'The same order, the group sent to stand in a circle around the point: drag to see where each will stand',
			words: 'formation circle ring surround',
			group: 'orders',
			default: ['Ctrl+MouseRight'],
			pointer: true,
			shift: QUEUED
		},
		{
			id: 'ping',
			label: 'Ping the map',
			hint: 'Ping the map for your allies, on the ground or the minimap',
			group: 'orders',
			default: ['Alt+MouseLeft'],
			pointer: true
		},
		{
			id: 'ping.wheel',
			label: 'Ping wheel',
			hint: 'Hold to open the wheel of pings, drag toward one and let go to send it; Esc puts it away',
			words: 'ping wheel radial danger missing push retreat',
			group: 'orders',
			default: ['Ctrl+MouseLeft'],
			pointer: true
		}
	)
	for (const command of Object.keys(CARD) as CardCommand[]) {
		// the card's cancel is what puts anything away (`back`)
		if (command === 'cancel') continue
		const key = placeOf(view, command).hotkey
		defs.push({ id: `card.${command}`, label: CARD_LABELS[command], group: 'orders', default: key ? [key] : [], shift: QUEUED, when: 'card' })
	}

	// ---- control groups: 1 to 6 are what a hero carries while one is selected, so those are asked before
	const groups = (
		what: string,
		family: string,
		keys: (number: number) => string[],
		run: (client: GameClientApi, number: number) => boolean | void
	) => {
		for (const number of GROUP_NUMBERS)
			defs.push({
				id: `group.${what}.${number}`,
				label: `${family.split('.')[0]}: ${number}`,
				group: 'groups',
				family,
				default: keys(number),
				run: (client) => run(client, number)
			})
	}
	groups(
		'select',
		'Select the group. Twice looks at it',
		(n) => [`Digit${n}`, `Alt+Digit${n}`],
		(client, n) => client.controller.recallGroup(n, false)
	)
	groups(
		'add',
		'Add the group to the selection',
		(n) => [`Shift+Digit${n}`],
		(client, n) => client.controller.recallGroup(n, true)
	)
	// Alt with Shift as well: on a Mac, Ctrl with a number may belong to the system and never get here
	groups(
		'assign',
		'Save what is selected as the group. With nothing selected it forgets the group',
		(n) => [`Ctrl+Digit${n}`, `Alt+Shift+Digit${n}`],
		(client, n) => client.controller.assignGroup(n)
	)
	groups(
		'forget',
		'Forget the group',
		(n) => [`Ctrl+Shift+Digit${n}`],
		(client, n) => client.controller.deleteGroup(n)
	)

	// ---- the view
	defs.push(...(CAMERA_ACTIONS as readonly ActionDef<GameClientApi>[]), {
		id: 'camera.follow',
		label: 'Keep the view on what is selected',
		hint: 'Keep the view on what is selected, while held',
		group: 'camera',
		default: ['Space'],
		held: true,
		run: (client, press) => void (client.following = press.down)
	})
	defs.push({
		id: 'camera.lockHero',
		label: 'Lock the view on the hero',
		hint: 'Lock the view on the selected hero, until pressed again',
		group: 'camera',
		default: ['Y'],
		// with no hero selected and no lock to let go of, it is not this one's to do (Y is the rally point on a building's card)
		run: (client) => {
			if (client.followedId !== undefined) {
				client.follow(null)
				return true
			}
			const hero = client.controller.hero()
			if (!hero) return false
			client.follow(hero.id)
			return true
		}
	})
	// views to come back to, as control groups are for units: Shift with F1 to F4 (F1 to F4 alone are the heroes)
	for (const number of VIEW_NUMBERS)
		defs.push(
			{
				id: `camera.save.${number}`,
				label: `Save the view: ${number}`,
				hint: `Save where the view is, to come back to with Shift+F${number}`,
				words: 'camera bookmark location save view',
				group: 'camera',
				family: 'Save the view',
				default: [`Ctrl+F${number}`, `Alt+Shift+F${number}`],
				run: (client) => (client.saveView(number), true)
			},
			{
				id: `camera.recall.${number}`,
				label: `Go to the saved view: ${number}`,
				hint: 'Take the view back to where it was saved',
				words: 'camera bookmark location jump view',
				group: 'camera',
				family: 'Go to a saved view',
				default: [`Shift+F${number}`],
				run: (client) => client.recallView(number)
			}
		)
	defs.push({
		id: 'camera.lastAlert',
		label: 'Go to the last alert',
		hint: 'Go to where something of yours was last under attack',
		group: 'camera',
		default: ['Backspace'],
		run: (client) => client.toLastAlert()
	})

	// ---- the interface
	defs.push(
		{
			id: 'back',
			label: 'Cancel, or the menu',
			hint: 'Puts away what is open, cancels what is being aimed or placed, lets go of what is selected. With nothing of the kind: the menu',
			group: 'interface',
			default: ['Escape'],
			run: (client) => {
				if (client.ui.legend()) client.ui.setLegend(false)
				else if (client.ui.logOpen()) client.ui.setLogOpen(false)
				else if (client.debugTools.spawnTool) client.debugTools.setSpawnTool(null)
				else if (client.debugTools.fxTool) client.debugTools.setFxTool(null)
				// what is being aimed, placed, built or trained
				else if (client.controller.hotkey('Escape')) return true
				else if (client.ui.slot('shop')) client.controller.toggleShop()
				// where a click on the ground keeps what is selected, this lets go of it (a locked one stays)
				else if (client.view.input?.selection?.clickEmpty !== 'clear' && client.controller.selection.length > 0 && !client.controller.selectionLocked)
					client.controller.select([])
				else if (client.view.hud?.menu?.onEscape !== false) client.menu.show()
				else return false
				return true
			}
		},
		{
			id: 'menu',
			label: 'The menu',
			hint: 'Opens the menu, and closes it',
			group: 'interface',
			// as in classic RTS games: F9 the quests, F10 the menu; the developer's tools on chords (RV89)
			default: ['F10'],
			run: (client) => void client.menu.toggle()
		},
		{
			id: 'legend',
			label: 'What the keys do',
			hint: 'This list',
			group: 'interface',
			default: ['Shift+Slash'],
			run: (client) => void client.ui.setLegend(!client.ui.legend())
		},
		{
			id: 'log',
			label: 'Message log',
			hint: 'What was said on the screen and in the chat so far',
			words: 'log messages history chat',
			group: 'interface',
			// (the classic F12 is the browser's)
			default: ['Alt+KeyL'],
			run: (client) => void client.ui.setLogOpen(!client.ui.logOpen())
		},
		{
			id: 'game.quickSave',
			label: 'Quick save',
			hint: 'Saves the game as the quick save, in the place of the one before',
			words: 'save quick',
			group: 'interface',
			default: ['F5'],
			run: (client) => {
				const { saves } = client
				if (!saves?.canSave()) return false
				void saveInPlace(saves, QUICK_SAVE).then((saved) => client.ui.pushMessage(saved ? `Saved: ${QUICK_SAVE}` : saves.said()))
				return true
			}
		},
		{
			id: 'game.quickLoad',
			label: 'Quick load',
			hint: 'Opens the quick save again',
			words: 'load quick',
			group: 'interface',
			// (F9 is the quests, as in classic RTS games)
			default: ['F6'],
			run: (client) => {
				const { saves } = client
				if (!saves) return false
				void quickLoad(saves).then((why) => why && client.ui.pushMessage(why))
				return true
			}
		},
		{
			id: 'objectives',
			label: 'Quests',
			hint: 'Show or hide what you are set to do',
			words: 'quests objectives goals mission',
			group: 'interface',
			default: ['F9'],
			run: (client) => client.hud.hide('objectives', !client.ui.hiddenParts().has('objectives'))
		},
		{
			id: 'debug.panel',
			label: 'The debug panel',
			hint: 'The debug panel, where the game allows it: speed, cheats, the tools',
			group: 'interface',
			default: ['Alt+Shift+KeyD'],
			run: (client) => (client.debugTools.allowed ? (client.hud.showDebug(), true) : false)
		},
		{
			id: 'layout.edit',
			label: 'Lay out the HUD',
			hint: 'The layout of the HUD: its parts to move, scale and fold',
			group: 'interface',
			default: ['Alt+Shift+KeyL'],
			run: (client) => void client.layout.edit()
		},
		{
			id: 'dialog.next',
			label: 'Go on to the next line said',
			group: 'interface',
			default: ['Enter'],
			when: 'dialog',
			run: (client) => !!client.ui.line() && (client.skipLine(), true)
		},
		{
			id: 'chat.allies',
			label: 'Chat with your allies',
			group: 'interface',
			default: ['Enter'],
			run: (client) => void client.ui.setChatOpen('allies')
		},
		{
			id: 'chat.all',
			label: 'Chat with everyone',
			group: 'interface',
			default: ['Shift+Enter'],
			run: (client) => void client.ui.setChatOpen('all')
		}
	)
	return defs
}

/**
 * Every action of a game: the game's own, then the client's as the game changes them (`GameView.input.keys.actions`)
 *
 * @beta
 */
export const actionsOf = (view: GameView): ActionDef<GameClientApi>[] =>
	withPad(withGameActions(clientActions(view), view.input?.keys?.actions), view.input?.pad)
