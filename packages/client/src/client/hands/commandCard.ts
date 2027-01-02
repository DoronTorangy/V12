import { callingTags } from './callings'
import {
	abilityAsCast,
	type AbilityInfo,
	abilityRefusal,
	supplyOf,
	availableToPlayer,
	at,
	chargesLeft,
	groundAttack,
	atShop,
	type Cargo,
	cargo,
	costRefusal,
	engineMessage,
	type Message,
	requirementRefusal,
	type ReadyFacts,
	trainRefusal,
	shopStock,
	snapshotOf,
	type UnitTypeDef,
	upgradesOf
} from '@v12-engine/engine'
import { type Binding, binding, sameBinding } from '#client/client/actions'
import { placeOf } from '#client/client/card'
import { abilityAction, spellAction } from '#client/client/gameActions'
import { inputDevice } from '#client/client/pad/device'
import { playerFacts, readyFacts } from '#client/client/facts'
import type { EntityView } from '#client/client/GameState'
import type { CommandButton } from '#client/client/ui'
import type { CardCommand, CardContext, CardPlace, CardSize, GameButton } from '#client/client/view'
import type { Hands } from './hands'

export const kindOf = (buttonId: string) => buttonId.split(':')[0]

/** The second page of a builder's menu, for one with more to build than the card holds (and its button's id) */
export const BUILD_MORE = 'build-more'

/**
 * Where what a building makes goes on its card: units first, then research, then what else it may turn into, then
 * heroes to bring back
 */
const madeRank = (id: string) => (id.startsWith('train:') ? 0 : id.startsWith('research:') ? 1 : id.startsWith('upgrade-building:') ? 2 : 3)
const byKind = (a: CommandButton, b: CommandButton) => madeRank(a.id) - madeRank(b.id)

/** What a unit knows of one of its abilities: a plain loop, the card asks for every caster */
function abilityOf(entity: EntityView, id: string) {
	const abilities = entity.own?.abilities
	if (abilities) for (const ability of abilities) if (ability.id === id) return ability
	return undefined
}

/**
 * The buttons of the command card, for what the card is about: where each goes, its key, what it costs, and
 * why it cannot be pressed right now, by the same rules the simulation goes by. A view model: it sends nothing
 */
export class CommandCard {
	/** Filled for each caster in turn, rather than made for each */
	private readonly facts = {} as ReadyFacts

	/** The game's buttons on the card as it was last put together, by their id on it (`game:<id>`) */
	private readonly games = new Map<string, GameButton>()

	constructor(private readonly hands: Hands) {}

	/** The buttons of the game's own the card shows right now, by their id on it (`game:<id>`): to press them */
	gameButton(id: string): GameButton | undefined {
		return this.games.get(id)
	}

	/** What the card is about, for the game's functions */
	context(): CardContext {
		const { selector: selection, modes, state } = this.hands
		return { primary: selection.primary(), selected: selection.entities(), menu: modes.menu, mode: modes.mode, state }
	}

	/** The buttons of the card: the client's, the game's own (`GameView.hud.cardButtons`), as the game edits them (`editCard`) */
	buttons(): CommandButton[] {
		const { view, modes } = this.hands
		let buttons = this.fit(this.builtIn())
		// what was pressed and not answered yet shows as waiting
		if (this.hands.pending.size) for (const button of buttons) if (this.hands.isPending(button.id)) button.pending = true
		const { cardButtons, editCard } = view.hud ?? {}
		// (while something waits for its click, the card is Cancel alone: the game's buttons are kept, the one waiting among them)
		if (modes.mode.kind === 'normal') this.games.clear()
		if (!cardButtons && !editCard) return this.keyed(buttons)
		const context = this.context()
		if (cardButtons && modes.mode.kind === 'normal') {
			const own = cardButtons(context).filter((button) => (button.menu ?? 'root') === modes.menu)
			const placed: CommandButton[] = []
			const free: CommandButton[] = []
			for (const button of own) {
				const id = `game:${button.id}`
				this.games.set(id, button)
				const shown: CommandButton = {
					id,
					label: button.label,
					description: button.description,
					icon: button.icon,
					hotkey: button.hotkey ?? '',
					slot: button.slot ?? 0,
					cost: button.cost,
					refusal: button.refusal,
					disabled: button.disabled ?? !!button.refusal
				}
				if (button.slot === undefined) free.push(shown)
				else placed.push(shown)
			}
			// what the game puts in a slot takes it: what was there keeps its key, off the card
			for (const button of placed) for (const other of buttons) if (other.slot === button.slot) other.slot = -1
			buttons = this.place([...buttons, ...placed], free, 0)
		}
		if (!editCard) return this.keyed(buttons)
		// the game edits the card with each key as it is shown: one it changes is a key as it writes them
		const shown = new Map<string, string>()
		for (const button of this.keyed(buttons)) shown.set(button.id, button.hotkey)
		return this.keyed(editCard(buttons, context), shown)
	}

	/** The keys a button's `hotkey` is, as a game or a definition writes it: the place that letter has on a QWERTY keyboard */
	private readonly written = new Map<string, readonly Binding[]>()

	/**
	 * Gives each button the keys that press it (`keys`) and the one to show (`hotkey`, as the player's keyboard has it):
	 * the keys of its action (a command's, a hero's ability's), which the player may have put elsewhere, or those the
	 * player gave this very button (`card:<id>`), or where the key it is written with is. With `shown` (the keys as they
	 * were shown to the game's `editCard`), only the buttons the game added or gave another key
	 */
	private keyed(buttons: CommandButton[], shown?: Map<string, string>): CommandButton[] {
		const { actions } = this.hands
		for (const button of buttons) {
			button.icon ??= this.pictureOf(button.id)
			if (shown) {
				if (button.keys && shown.get(button.id) === button.hotkey) continue
				button.action = undefined
			}
			const own = `card:${button.id}`
			let keys: readonly Binding[]
			if (button.action && actions.def(button.action)) keys = actions.bindings(button.action)
			else if (actions.changed(own)) keys = actions.bindings(own)
			else {
				let written = this.written.get(button.hotkey)
				if (!written) this.written.set(button.hotkey, (written = button.hotkey ? [binding(button.hotkey)] : []))
				keys = written
			}
			button.keys = keys
			// (with a controller in the player's hands, its button that does the same, and no key)
			if (inputDevice() === 'gamepad') button.hotkey = button.action ? actions.key(button.action) : ''
			else button.hotkey = keys.length ? actions.show(keys[0]) : ''
		}
		return buttons
	}

	/**
	 * The picture of a button the game gave none: its own by its id (`IconSet.commands`: `attack`, `train:footman`),
	 * by what it is about (`commands.footman`), or the picture of the unit it makes, hires, builds or turns into, or of the ability it teaches
	 */
	private pictureOf(id: string): string | undefined {
		const { icons } = this.hands
		const about = id.slice(id.indexOf(':') + 1)
		const own = icons.commands?.[id] ?? icons.commands?.[about]
		if (own) return own
		if (id.startsWith('learn:')) return icons.abilities?.[about]
		return /^(train|build|hire|upgrade-building):/.test(id) ? icons.units?.[about] : undefined
	}

	private word(key: string, params?: Record<string, string | number>): string {
		return this.hands.wordsOf({ key, params })!
	}

	private builtIn(): CommandButton[] {
		const { selector: selection, state, session, modes } = this.hands
		const primary = selection.primary()
		// a place that sells or hires, of the player's or anyone's not their enemy
		const trades = primary && !state.isEnemy(primary) && primary.operational && modes.mode.kind === 'normal'
		const sells = !!primary && !!snapshotOf(primary.state, shopStock)
		if (trades && (sells || primary.def.hires?.length)) {
			const sold = sells ? this.hands.shop.buttons(primary) : []
			return this.place(sold, this.hireButtons(primary), this.freeRow(sold))
		}
		// the keys of a hero are its own: Q, W, E, R, D, F and P mean what they mean in its panel
		const hero = !!primary?.def.hero
		if (!primary || !state.mayCommand(primary)) return []
		const me = state.me
		const { registry } = session

		if (modes.mode.kind !== 'normal') return [this.cancelButton()]
		// a menu of the game's own: its buttons, and the way back
		if (modes.menu !== 'root' && modes.menu !== 'build' && modes.menu !== BUILD_MORE && modes.menu !== 'skills') return [this.cancelButton()]
		const abilities = primary.operational ? this.abilityButtons(primary) : []
		if (!primary.operational) {
			const percent = Math.round(registry.settings.production.cancelRefund * 100)
			return [
				{
					id: 'cancel-construction',
					label: this.word('card.cancel'),
					...this.placeOf('cancel'),
					description: this.word('card.cancel-construction.about', { percent })
				}
			]
		}

		const buttons: CommandButton[] = []
		if (primary.isUnit) {
			if (modes.menu === 'build' || modes.menu === BUILD_MORE) {
				const facts = playerFacts(state)
				const cancel = this.cancelButton()
				// the slots beside Cancel; a builder with more to build than they hold has two pages, as in classic RTS games
				// Basic and Advanced: the first page's last slot goes on to the rest, and back
				const free = this.taken([cancel]).flatMap((taken, slot) => (taken ? [] : [slot]))
				const builds = primary.def.builds ?? []
				const paged = builds.length > free.length
				const first = paged ? free.length - 1 : free.length
				const more = modes.menu === BUILD_MORE
				;(more ? builds.slice(first) : builds.slice(0, first)).forEach((id, index) => {
					const def = registry.unit(id)
					// what is not the player's to make at all (another race's) is not on the card
					if (!availableToPlayer(def, facts, id)) return
					const refusal = this.hands.wordsOf(this.techRefusal(def.requires, def.id) ?? costRefusal(me.resources, def.cost))
					buttons.push({
						id: `build:${id}`,
						label: this.hands.nameOf('unit', id),
						description: refusal ?? this.unitAbout(def, 'card.build.about'),
						hotkey: def.hotkey ?? '',
						slot: free[index] ?? -1,
						cost: def.cost,
						refusal,
						disabled: !!refusal
					})
				})
				if (paged)
					buttons.push({
						id: BUILD_MORE,
						label: this.word(more ? 'card.build-back' : 'card.build-more'),
						slot: free[free.length - 1],
						hotkey: '',
						description: this.word(more ? 'card.build-back.about' : 'card.build-more.about')
					})
				buttons.push(cancel)
				return buttons
			}
			if (modes.menu === 'skills') return [...this.skillButtons(primary), this.cancelButton()]
			buttons.push(this.command('move'))
			buttons.push(this.command('stop'))
			buttons.push(this.command('hold'))
			if (primary.def.attacks?.length) buttons.push(this.command('attack', 'card.attack.about'))
			if (groundAttack(primary.def) >= 0) buttons.push(this.command('attackGround', 'card.attackGround.about'))
			if (primary.def.attacks?.length)
				buttons.push({
					...this.command('patrol', 'card.patrol.about'),
					// a hero's key for the shop is not also for patrolling
					...(hero && this.shopKeyIs('card.patrol') ? { hotkey: '', action: undefined } : {})
				})
			buttons.push(this.command('follow', 'card.follow.about'))
			if (primary.def.builds?.length)
				buttons.push({
					...this.command('repair'),
					description: this.word('card.repair.about', { percent: Math.round(registry.settings.economy.repairCost * 100) })
				})
			if (primary.def.harvester) {
				buttons.push(this.command('harvest'))
				buttons.push({ ...this.command('return'), disabled: !primary.load?.carrying })
			}
			if (primary.def.builds?.length) buttons.push(this.command('build-menu'))
			if (primary.def.transport) buttons.push(this.unloadButton(primary))
			const points = primary.hero?.points ?? 0
			if (points > 0) buttons.push({ ...this.command('skills-menu', 'card.skills-menu.about'), label: this.word('card.skills-menu', { points }) })
			return this.place(buttons, abilities, this.lastRow)
		}

		const facts = playerFacts(state)
		// what the building makes goes into the places the commands leave, in order: what it trains, then research
		const made: CommandButton[] = []
		;(primary.def.researches ?? []).forEach((id) => {
			const def = registry.upgrade(id)
			if (!availableToPlayer(def, facts, `upgrade:${id}`)) return
			const level = me.upgrades[id] ?? 0
			const researching = me.researching.includes(id)
			const maxLevel = def.maxLevel ?? 1
			if (level >= maxLevel) return
			const lacking = this.hands.wordsOf(this.techRefusal(def.requires?.[level], `upgrade:${id}`))
			const refusal = researching
				? this.hands.wordsOf(engineMessage('alreadyResearching'))
				: (lacking ?? this.hands.wordsOf(costRefusal(me.resources, def.cost)))
			made.push({
				id: `research:${id}`,
				label: this.hands.nameOf('upgrade', id),
				refusal,
				description:
					this.word(researching ? 'card.research.busy' : 'card.research.about', {
						about: this.hands.words.description('upgrade', id, def.description) || this.word('card.research'),
						level: level + 1,
						max: maxLevel
					}) + (lacking ? `. ${lacking}` : ''),
				hotkey: def.hotkey ?? '',
				slot: 0,
				cost: def.cost,
				disabled: !!refusal
			})
		})
		;(primary.def.trains ?? []).forEach((id) => {
			const def = registry.unit(id)
			if (!availableToPlayer(def, facts, id)) return
			const supply = supplyOf(def)
			// the rule the simulation goes by, on what this screen knows of the player
			const reason = trainRefusal(registry, def, facts)
			const taken = reason?.key === 'alreadyHaveHero'
			const refusal = this.hands.wordsOf(reason)
			const blocking = reason && reason.key !== 'notEnough' && reason.key !== 'supplyBlocked' && reason.key !== 'supplyLimit'
			made.push({
				id: `train:${id}`,
				label: this.hands.nameOf('unit', id),
				refusal,
				description: (blocking && refusal) || this.unitAbout(def, def.hero ? 'card.summon.about' : 'card.train.about'),
				hotkey: def.hotkey ?? '',
				slot: 0,
				cost: taken ? undefined : def.cost,
				supply: taken ? undefined : supply || undefined,
				disabled: !!refusal,
				callings: callingTags(registry, def)
			})
		})
		// what it may turn into (GP6): the first at the upgrade's place, with its key; any others where what it makes goes
		const busy = !!primary.queue.some((item) => item.kind === 'morph')
		upgradesOf(primary.def)
			.filter((id) => registry.units.has(id) && availableToPlayer(registry.unit(id), facts, id))
			.forEach((id, index) => {
				const def = registry.unit(id)
				const lacking = this.hands.wordsOf(this.techRefusal(def.requires, def.id))
				const refusal = lacking ?? this.hands.wordsOf(costRefusal(me.resources, def.cost))
				const button: CommandButton = {
					id: `upgrade-building:${id}`,
					label: this.hands.nameOf('unit', id),
					description: busy ? this.word('card.inProgress') : (lacking ?? this.unitAbout(def, 'card.upgradeTo.about')),
					...(index === 0 ? this.placeOf('upgrade-building') : { hotkey: '', slot: 0 }),
					...(def.hotkey ? { hotkey: def.hotkey, action: undefined } : {}),
					cost: def.cost,
					refusal,
					disabled: busy || !!refusal
				}
				if (index === 0) buttons.push(button)
				else made.push(button)
			})
		if (primary.def.revives) {
			const fallen = me.heroes.filter((hero) => !hero.alive && hero.reviving === undefined)
			fallen.forEach((hero, index) => {
				const def = registry.unit(hero.type)
				made.push({
					id: `revive:${hero.id}`,
					// (the button is about one hero, not a type: whose face it is has to be said here)
					icon: this.hands.icons.commands?.[`revive:${def.id}`] ?? this.hands.icons.units?.[def.id] ?? this.hands.icons.commands?.revive,
					label: this.word('card.revive', { unit: def.id }),
					description: this.word('card.revive.about', { unit: def.id, level: hero.level }),
					// one key for the first: the rest are a click away
					hotkey: index === 0 ? this.placeOf('revive').hotkey : '',
					action: index === 0 ? this.placeOf('revive').action : undefined,
					slot: 0,
					cost: hero.reviveCost,
					refusal: this.hands.wordsOf(costRefusal(me.resources, hero.reviveCost)),
					disabled: !!costRefusal(me.resources, hero.reviveCost)
				})
			})
		}
		if (primary.def.trains?.length) buttons.push(this.command('rally', 'card.rally.about'))
		// a garrison: who is inside, let out around it
		if (primary.def.transport) buttons.push(this.unloadButton(primary))
		// units first, then research, then the other upgrades, then heroes to bring back
		made.sort(byKind)
		return this.place(this.place(buttons, made, 0), abilities, this.lastRow)
	}

	/**
	 * Where a command goes on the card, its key as the game's view writes it or the client's layout does, and the action
	 * its keys are those of (`card.move`; the card's cancel is what puts anything away, `back`)
	 */
	placeOf(command: CardCommand): CardPlace & { action: string } {
		return { ...placeOf(this.hands.view, command), action: command === 'cancel' ? 'back' : `card.${command}` }
	}

	/** Whether the key that opens a hero's shop is also one of another action's: the hero's is the shop's then */
	private shopKeyIs(action: string): boolean {
		const { actions } = this.hands
		return actions.bindings('hero.shop').some((key) => actions.bindings(action).some((other) => sameBinding(key, other)))
	}

	/**
	 * The action an ability of a hero has its key from: the game's keys for what it learns, and for the spells it
	 * brought along (`hero.ability.1`, `hero.spell.1`). None where the game names no key for it
	 */
	actionOf(entity: EntityView, ability: string): string | undefined {
		const hero = entity.def.hero
		if (!hero) return undefined
		const learned = entity.learns.indexOf(ability)
		const spell = learned >= 0 ? -1 : (hero.spells?.indexOf(ability) ?? -1)
		const action = learned >= 0 ? abilityAction(learned) : spell >= 0 ? spellAction(spell) : undefined
		return action && this.hands.actions.def(action) ? action : undefined
	}

	/** A transport, or a garrison: what it carries, let out next to the land, and how many */
	private unloadButton(transport: EntityView): CommandButton {
		const held = transport.state.components?.[cargo.id] as Cargo | undefined
		const count = held?.passengers.length ?? 0
		return { ...this.command('unload', 'card.unload.about'), label: this.word('card.unload', { count }), disabled: !count || !held?.ashore }
	}

	private cancelButton(): CommandButton {
		return this.command('cancel')
	}

	/** What the button that makes a unit or a building says of it: the game's words (`UnitTypeDef.description`), or only what it makes */
	private unitAbout(def: UnitTypeDef, otherwise: string): string {
		return this.hands.words.description('unit', def.id, def.description) ?? this.word(otherwise, { unit: def.id })
	}

	/** A button of one of the client's commands, in the game's words (`card.<command>`) where it has some */
	private command(command: CardCommand, about?: string): CommandButton {
		return { id: command, label: this.word(`card.${command}`), ...this.placeOf(command), ...(about ? { description: this.word(about) } : {}) }
	}

	/**
	 * What stands in the way of making something as far as its requirements go, as the message the simulation would
	 * give: what it decided when it told the screen (`unlocks`, by `key`), or the buildings it requires
	 */
	private techRefusal(requires: string[] | undefined, key: string): Message | undefined {
		return requirementRefusal(requires, this.hands.state.me, key)
	}

	/**
	 * The units a place hires out (`UnitTypeDef.hires`), each with its cost, and why not yet as far as this screen
	 * knows: one of the player's units has to stand there, a hero is hired once. The simulation has the last word
	 */
	private hireButtons(shop: EntityView): CommandButton[] {
		const { registry } = this.hands.session
		const { state } = this.hands
		const me = state.me
		const near = [...state.entities.values()].some((entity) => state.isMine(entity) && entity.isUnit && !entity.hidden && atShop(entity, shop))
		return (shop.def.hires ?? [])
			.filter((id) => registry.units.has(id))
			.map((id, index) => {
				const def = registry.unit(id)
				const taken = !!def.hero && [...state.entities.values()].some((entity) => state.isMine(entity) && entity.def.id === id)
				const refusal = taken
					? this.hands.wordsOf(engineMessage('alreadyHired', { unit: id }))
					: !near
						? this.hands.wordsOf(engineMessage('unitAtShop'))
						: this.hands.wordsOf(costRefusal(me.resources, def.cost))
				return {
					id: `hire:${id}`,
					label: this.word('card.hire', { unit: id }),
					description: refusal ?? this.word(def.hero ? 'card.hire.hero.about' : 'card.hire.about', { unit: id }),
					hotkey: index === 0 ? 'H' : '',
					// placed on the first free row, below what the place sells (`place`)
					slot: -1,
					cost: taken ? undefined : def.cost,
					refusal,
					disabled: !!refusal,
					callings: callingTags(registry, def)
				}
			})
	}

	private skillButtons(hero: EntityView): CommandButton[] {
		const { registry } = this.hands.session
		return (hero.hero?.learnable ?? []).map((info, index) => {
			const def = registry.ability(info.id)
			const full = info.level >= info.maxLevel
			const note = full
				? this.word('card.learn.full')
				: info.available
					? this.word('card.learn.level', { level: info.level + 1, max: info.maxLevel })
					: this.word('card.learn.needs', { level: info.needs ?? 0 })
			return {
				id: `learn:${info.id}`,
				label: this.hands.nameOf('ability', info.id),
				description: `${note}. ${this.hands.words.description('ability', info.id, def.description) ?? ''}`,
				// the game's keys for what a hero learns, as the abilities have them
				action: this.actionOf(hero, info.id),
				hotkey: def.hotkey ?? def.name[0],
				slot: index,
				disabled: !info.available
			}
		})
	}

	/** The card's grid, as the game has it (`GameView.hud.cardSize`): 4 by 3 when it says nothing */
	get size(): CardSize {
		const size = this.hands.view.hud?.cardSize
		return { columns: Math.max(1, size?.columns ?? 4), rows: Math.max(1, size?.rows ?? 3) }
	}

	/** The first slot of the card's last row, where a unit's abilities go */
	private get lastRow(): number {
		const { columns, rows } = this.size
		return columns * (rows - 1)
	}

	/** Which of the card's slots the buttons hold */
	private taken(buttons: readonly CommandButton[]): boolean[] {
		const { columns, rows } = this.size
		const taken = Array.from({ length: columns * rows }, () => false)
		for (const button of buttons) if (button.slot >= 0 && button.slot < taken.length) taken[button.slot] = true
		return taken
	}

	/** Adds buttons to the card in the first free slots from `from` on, wrapping around */
	private place(buttons: CommandButton[], extra: CommandButton[], from: number): CommandButton[] {
		const taken = this.taken(buttons)
		for (const button of extra) {
			let slot = from % taken.length
			for (let i = 0; i < taken.length && taken[slot]; i++) slot = (slot + 1) % taken.length
			// no room on the card: its key still works, and the panel of a hero shows it
			if (taken[slot]) slot = -1
			else taken[slot] = true
			// the extra buttons are made for this card alone: they are placed as they are
			button.slot = slot
			buttons.push(button)
		}
		return buttons
	}

	/**
	 * Puts what a smaller card has no slot for (the client's places are a 4 by 3 card's) into one that is free: Cancel
	 * to the last, as it is on a card of any size, the rest from the first on
	 */
	private fit(buttons: CommandButton[]): CommandButton[] {
		const count = this.size.columns * this.size.rows
		const outside = buttons.filter((button) => button.slot >= count)
		if (!outside.length) return buttons
		const inside = buttons.filter((button) => button.slot < count)
		const cancel = outside.find((button) => button.id === 'cancel')
		if (cancel && !inside.some((button) => button.slot === count - 1)) {
			cancel.slot = count - 1
			inside.push(cancel)
		}
		return this.place(
			inside,
			outside.filter((button) => button !== cancel || button.slot >= count),
			0
		)
	}

	/** The first slot of the first row with nothing in it: where what a place hires goes, below what it sells */
	private freeRow(buttons: readonly CommandButton[]): number {
		const { columns, rows } = this.size
		const taken = this.taken(buttons)
		for (let row = 0; row < rows; row++) if (!taken.slice(row * columns, (row + 1) * columns).some(Boolean)) return row * columns
		return 0
	}

	private abilityButtons(primary: EntityView): CommandButton[] {
		const { session, selector: selection, state, icons, noManaCosts } = this.hands
		const { registry } = session
		const learned = (primary.own?.abilities ?? []).filter((info) => info.level > 0)
		const casters = learned.length ? selection.commandable() : []
		return learned.map((info) => {
			// with its window to be cast again open, the recast (AB8): its cost, and its time left where the cooldown shows
			const base = registry.ability(info.id)
			const def = abilityAsCast(base, info)
			const passive = def.target === 'passive'
			const cost = at(def.manaCost, info.level)
			const length = at(def.cooldown, info.level)
			const refill = at(def.charges?.refill, info.level)
			// what is still to go of the wait: the cooldown, or with no charges left the next one's refill; of a recast, its window
			const wait = (ability: AbilityInfo) =>
				ability.recast
					? ability.recast.left / (ability.recast.total || 1)
					: ability.cooldown > 0
						? length
							? ability.cooldown / length
							: 0
						: ability.charges === 0 && refill
							? (ability.refill ?? 0) / refill
							: 0
			// one of the selected units being able to is enough
			let cooldown = Infinity
			let refusal: Message | undefined
			let able = 0
			for (const caster of casters) {
				const ability = abilityOf(caster, def.id)
				if (!ability || ability.level <= 0) continue
				const reason = abilityRefusal(abilityAsCast(base, ability), readyFacts(state, caster, base, ability, noManaCosts, this.facts))
				// what is cooling down shows how far it is, whoever else is short of mana
				if (!reason || reason.key === 'notReady') cooldown = Math.min(cooldown, wait(ability))
				if (reason) refusal ??= reason
				else able++
			}
			if (cooldown === Infinity) cooldown = wait(info)
			return {
				id: `ability:${def.id}`,
				ability: { id: def.id, caster: primary.id, level: info.level },
				label: this.hands.nameOf('ability', def.id),
				icon: icons.abilities?.[def.id],
				description: primary.hero?.learnable
					? this.word('card.ability.level', { level: info.level, about: this.hands.words.description('ability', def.id, def.description) ?? '' })
					: this.hands.words.description('ability', def.id, def.description),
				action: passive ? undefined : this.actionOf(primary, def.id),
				hotkey: passive ? '' : (def.hotkey ?? ''),
				slot: 0,
				mana: cost || undefined,
				passive,
				disabled: passive || able === 0,
				refusal: able === 0 ? this.hands.wordsOf(refusal) : undefined,
				cooldown: Math.min(cooldown, 1),
				// the recasts left in its window, in the corner where charges are shown
				charges: info.recast ? info.recast.count : chargesLeft(def, info),
				autocast: def.autocast === undefined ? undefined : info.autocast
			}
		})
	}
}
