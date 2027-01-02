import {
	aimKind,
	aimOf,
	buildLineCommand,
	costRefusal,
	distSq,
	engineMessage,
	reaches,
	targetRefusal,
	type PlayerCommand,
	type Vec2
} from '@v12-engine/engine'
import { type Binding, type BindingLike, binding, bindingMatches, isPad } from '#client/client/actions'
import { abilityNow, targetFacts } from '#client/client/facts'
import type { EntityView } from '#client/client/GameState'
import type { CommandButton } from '#client/client/ui'
import type { PressContext } from '#client/client/view'
import { BUILD_MORE, kindOf } from './commandCard'
import type { Hands } from './hands'
import type { PingMode } from './modes'

/** Buttons whose command goes to the simulation even when greyed out: it decides, from what it knows, and says why not */
const DECIDED_BY_THE_SIMULATION = new Set(['train', 'research', 'revive', 'upgrade-building', 'hire'])

/**
 * Turns what the player presses and clicks into commands for the session. It decides nothing about the game itself:
 * what a command does is up to the simulation. What it can tell for sure (a target an ability is not for, a spot
 * nothing can be built on) it says at once, by the same rules
 */
export class CommandDispatcher {
	constructor(private readonly hands: Hands) {}

	/**
	 * Handles a key press: a key as it is written (`'Q'`, the key that makes it on a QWERTY keyboard) or a binding. The
	 * button of the card that is on it is pressed; Shift held with it is not part of the key (`queue` says it). Returns
	 * true when the key did something
	 */
	hotkey(key: BindingLike, queue = false): boolean {
		const { modes, selector: selection, actions } = this.hands
		if (key === 'Escape') return modes.cancel() || this.press('cancel', queue) || this.press('cancel-construction', queue)
		const press = binding(key)
		// (a controller's buttons are on the actions, apart from the keys)
		const pad = isPad(press)
		const on = (keys: readonly Binding[] | undefined) => !!keys?.some((bound) => bindingMatches(bound, press, true))
		// with a hero, the game's shop key is its way into the shop it stands at
		if (on(pad ? actions.padBindings('hero.shop') : actions.bindings('hero.shop')) && selection.hero() && modes.mode.kind === 'normal')
			return this.hands.shop.toggle()
		// (the card's cancel is pressed by what puts anything away, in its turn: `back`)
		const button = this.hands.commandCard.buttons().find((b) => b.action !== 'back' && on(pad ? actions.padBindings(b.action ?? '') : b.keys))
		if (!button) return false
		// the button found is the one pressed: the card is not put together a second time for it
		const pressed = this.pressButton(button, queue)
		modes.quick(queue)
		return pressed
	}

	/** Presses a button of the card, by its id */
	press(id: string, queue = false): boolean {
		const button = this.hands.commandCard.buttons().find((b) => b.id === id)
		return !!button && this.pressButton(button, queue)
	}

	private pressButton(button: CommandButton, queue: boolean): boolean {
		const { view, client } = this.hands
		const { id } = button
		// the game steps in first: a tutorial, a confirmation
		if (view.input?.onPress && client && view.input?.onPress(button, this.pressContext(queue))) return true
		// what it sends waits for its answer as this button's
		this.hands.pressing = id
		try {
			return this.pressNow(button, queue)
		} finally {
			this.hands.pressing = undefined
		}
	}

	private pressNow(button: CommandButton, queue: boolean): boolean {
		const { modes, selector: selection, session, client } = this.hands
		const { id } = button
		if (button.passive) return true
		if (button.disabled && id === 'shop') {
			this.hands.say('heroToShop')
			return true
		}
		// what the simulation decides by itself goes to it all the same: this screen may know less than it does, and
		// the simulation says why when it refuses. The rest is said here, from what the screen does know for sure
		if (button.disabled && !DECIDED_BY_THE_SIMULATION.has(kindOf(id))) {
			if (button.refusal) this.hands.ui.pushMessage(button.refusal)
			return true
		}

		const units = selection.commandable()
		const [kind, argument] = id.split(':')
		switch (kind) {
			case 'game': {
				const game = this.hands.commandCard.gameButton(id)
				if (!game) break
				if (game.opens) modes.menu = game.opens
				if (game.command) this.hands.send(game.command as PlayerCommand)
				if (game.target) modes.mode = { kind: 'target', command: id as `game:${string}` }
				if (game.onPress && client) game.onPress(this.pressContext(queue))
				break
			}
			case 'move':
			case 'attack':
			case 'attackGround':
			case 'patrol':
			case 'follow':
			case 'repair':
			case 'harvest':
			case 'rally':
				modes.mode = { kind: 'target', command: kind }
				break
			case 'stop':
				this.hands.send({ type: 'stop', entities: units.map((entity) => entity.id) })
				break
			case 'hold':
				this.hands.order(units, { type: 'hold' }, queue)
				break
			case 'return':
				this.hands.order(units, { type: 'return' }, queue)
				break
			case 'unload':
				this.hands.order(units, { type: 'unload' }, queue)
				break
			case 'build-menu':
				modes.menu = 'build'
				break
			case BUILD_MORE:
				modes.menu = modes.menu === BUILD_MORE ? 'build' : BUILD_MORE
				break
			case 'skills-menu':
				modes.menu = 'skills'
				break
			case 'learn': {
				const hero = selection.primary()
				if (hero) this.hands.send({ type: 'learn', entity: hero.id, ability: argument })
				modes.menu = 'root'
				break
			}
			case 'shop':
				this.hands.shop.toggle()
				break
			case 'hire': {
				const shop = selection.primary()
				if (shop) this.hands.send({ type: 'hire', shop: shop.id, unit: argument })
				break
			}
			case 'upgrade-building':
				for (const entity of units) {
					if (entity.def.id === selection.primary()?.def.id) this.hands.send({ type: 'upgradeBuilding', building: entity.id, into: argument })
				}
				break
			case 'revive':
				// the simulation picks the altar that gets to it first, as it does the barracks below
				this.hands.send({ type: 'revive', buildings: this.producers((entity) => !!entity.def.revives), hero: Number(argument) })
				break
			case 'build':
				modes.mode = { kind: 'place', unitType: argument }
				break
			case 'train':
				// as in classic RTS games: the order goes to the selected building that will get to it first, which the simulation picks
				this.hands.send({ type: 'train', buildings: this.producers((entity) => !!entity.def.trains?.includes(argument)), unitType: argument })
				break
			case 'research':
				this.hands.send({ type: 'research', buildings: this.producers((entity) => !!entity.def.researches?.includes(argument)), upgrade: argument })
				break
			case 'ability': {
				// with its window to be cast again open, aimed as its recast is (AB8)
				const def = abilityNow(session.registry, selection.casters(argument)[0], argument)
				if (aimKind(session.registry, def) === 'none')
					this.hands.send({ type: 'cast', entities: selection.casters(argument).map((entity) => entity.id), ability: argument, queue })
				else modes.mode = { kind: 'ability', ability: argument }
				break
			}
			case 'cancel':
				modes.cancel()
				break
			case 'cancel-construction':
				for (const entity of units) {
					if (!entity.operational) this.hands.send({ type: 'cancelConstruction', building: entity.id })
				}
				break
		}
		return true
	}

	/** What a press of the card is about, for the game's functions */
	private pressContext(queue: boolean): PressContext {
		return { ...this.hands.commandCard.context(), client: this.hands.client!, queue }
	}

	/** Ids of the selected buildings that could make something, for the simulation to pick one of */
	private producers(fits: (entity: EntityView) => boolean): number[] {
		return this.hands.selector
			.commandable()
			.filter((entity) => entity.operational && fits(entity))
			.map((entity) => entity.id)
	}

	cancelTraining(building: number, index: number): void {
		this.hands.send({ type: 'cancelTrain', building, index })
	}

	/** Switches units using an ability on their own on or off, for everything selected that has it */
	toggleAutocast(buttonId: string): void {
		const [kind, ability] = buttonId.split(':')
		const button = this.hands.commandCard.buttons().find((b) => b.id === buttonId)
		if (kind !== 'ability' || button?.autocast === undefined) return
		const casters = this.hands.selector.casters(ability)
		this.hands.send({ type: 'autocast', entities: casters.map((entity) => entity.id), ability, enabled: !button.autocast })
	}

	/** Puts a point of the hero into an ability: by its id, or by its place among what the hero learns */
	learn(ability: string | number): boolean {
		const hero = this.hands.selector.hero()
		const id = typeof ability === 'number' ? hero?.learns[ability] : ability
		if (!hero || !id || !hero.hero?.learnable?.some((info) => info.id === id && info.available)) return false
		this.hands.send({ type: 'learn', entity: hero.id, ability: id })
		return true
	}

	/** Whether any of the units could hurt the target, as far as the client can tell */
	private threatens(units: EntityView[], target: EntityView | undefined): boolean {
		return !!target && this.hands.state.isEnemy(target) && this.reaches(units, target)
	}

	private reaches(units: EntityView[], target: EntityView): boolean {
		if (target.def.invulnerable || target.isResource) return false
		return units.some((unit) => unit.def.attacks?.some((attack) => reaches(attack.targets, target)))
	}

	/**
	 * Right-click: every unit does what makes sense for it. `facing`, where the click was dragged, is the way the group
	 * stands turned when it gets there (the formation turned with the drag); `formation`, the one this order takes in
	 * place of the player's (`hands.formation`)
	 */
	smart(point: Vec2, target: EntityView | undefined, queue: boolean, facing?: number, formation?: string): void {
		const { selector: selection, view, client } = this.hands
		const entities = selection.commandable()
		// the game's first, with whatever is selected
		const decided =
			view.input?.onRightClick && client ? view.input?.onRightClick({ point, target, selected: selection.entities(), queue, client }) : undefined
		if (decided === true) return
		if (entities.length === 0) return
		this.hands.send({
			type: 'smart',
			entities: entities.map((entity) => entity.id),
			point,
			target: target?.id,
			queue,
			formation: formation ?? this.hands.formation,
			...(facing !== undefined && !target && { facing })
		})
		if (decided && typeof decided === 'object') {
			if (decided.ping) this.hands.onPing?.(target?.pos ?? point, decided.ping, target)
			return
		}

		// what happens is decided by the simulation: this is only a guess for the marker on the ground
		const units = selection.mobile()
		let ping: PingMode = 'move'
		if (units.length === 0) {
			if (!entities.some((entity) => entity.def.trains?.length)) return
			ping = 'rally'
		} else if (this.threatens(units, target)) ping = 'attack'
		else if ((target?.def.resource || target?.state.on !== undefined) && units.some((unit) => unit.def.harvester)) ping = 'gather'
		this.hands.onPing?.(target?.pos ?? point, ping, target)
	}

	/** Left-click while a command is waiting for its target */
	confirmTarget(point: Vec2, target: EntityView | undefined, queue: boolean): void {
		const { modes, selector: selection, state } = this.hands
		const mode = modes.mode
		if (mode.kind !== 'target') return
		const units = selection.mobile()
		const ping = (at: Vec2, kind: PingMode, on?: EntityView) => this.hands.onPing?.(at, kind, on)
		const game = this.hands.commandCard.gameButton(mode.command)?.target
		if (game) {
			if (game.unit && !target?.isUnit) {
				this.hands.say('mustTargetUnit')
				return
			}
			game.onTarget({ ...this.pressContext(queue), point, target })
			modes.finish(queue)
			return
		}
		switch (mode.command) {
			case 'move':
				this.hands.order(units, target ? { type: 'move', target: target.id } : { type: 'move', point }, queue)
				ping(target?.pos ?? point, 'move', target)
				break
			case 'attack': {
				// whoever has an attack takes it, a tower too: not only what moves
				const attackers = selection.commandable().filter((entity) => !!entity.def.attacks?.length)
				if (attackers.length) this.hands.send({ type: 'attack', entities: attackers.map((entity) => entity.id), point, target: target?.id, queue })
				// one's own side's too, which the game may let be attacked when told to (`friendlyFirePack`): the simulation says
				const aimed = this.threatens(attackers, target) || (!!target && this.hands.state.isFriend(target) && this.reaches(attackers, target))
				ping(aimed ? target!.pos : point, 'attack', aimed ? target : undefined)
				break
			}
			case 'attackGround': {
				const artillery = selection.artillery()
				// a tree that was clicked is what it is about: once that is down, the job is done
				const tree =
					target?.def.fellable && artillery.some((unit) => unit.def.attacks!.some((attack) => attack.ground && attack.fells)) ? target : undefined
				this.hands.order(artillery, { type: 'attackGround', point: tree?.pos ?? point, target: tree?.id }, queue)
				ping(tree?.pos ?? point, 'attack', tree)
				break
			}
			case 'patrol':
				this.hands.order(units, { type: 'patrol', point }, queue)
				ping(point, 'attack')
				break
			case 'follow':
				if (!target?.isUnit) {
					this.hands.say('mustTargetUnit')
					return
				}
				this.hands.order(
					units.filter((unit) => unit.id !== target.id),
					{ type: 'follow', target: target.id },
					queue
				)
				ping(target.pos, 'move', target)
				break
			case 'repair':
				if (!target?.isBuilding || state.isEnemy(target) || !target.operational || target.health >= target.maxHealth) {
					this.hands.say(target?.isBuilding && !state.isEnemy(target) ? 'notDamaged' : 'mustTargetDamaged')
					return
				}
				this.hands.order(units, { type: 'repair', target: target.id }, queue)
				ping(target.pos, 'gather', target)
				break
			case 'harvest': {
				// what stands on a resource (a cursed mine) is clicked for the resource under it
				const source = target?.def.resource ? target : target?.state.on !== undefined ? state.entities.get(target.state.on) : undefined
				if (!source?.def.resource) {
					this.hands.say('gatherTarget')
					return
				}
				this.hands.order(units, { type: 'harvest', target: source.id }, queue)
				ping(source.pos, 'gather', source)
				break
			}
			case 'rally': {
				const buildings = selection.commandable().filter((entity) => entity.def.trains?.length)
				if (buildings.length) {
					this.hands.send({ type: 'rally', buildings: buildings.map((entity) => entity.id), point, target: target?.id })
					ping(point, 'rally', target)
				}
				break
			}
		}
		modes.finish(queue)
	}

	/** Left-click while an ability is waiting for its target */
	confirmAbility(point: Vec2, target: EntityView | undefined, queue: boolean): void {
		const { modes, selector: selection, state, session } = this.hands
		const mode = modes.mode
		if (mode.kind !== 'ability') return
		const { item } = mode
		const carrier = item === undefined ? undefined : selection.carrierOf(item)
		const casters = item === undefined ? selection.casters(mode.ability) : carrier ? [carrier] : []
		const def = item === undefined ? abilityNow(session.registry, casters[0], mode.ability) : session.registry.ability(mode.ability)
		const kind = aimKind(session.registry, def)
		// two points: the first click says where it starts, the second the way it goes from there
		if (kind === 'vector' && !mode.start) {
			modes.mode = { ...mode, start: { x: point.x, z: point.z } }
			return
		}
		const to = kind === 'vector' ? point : undefined
		if (to && mode.start) point = mode.start
		if (kind === 'unit') {
			if (!target) {
				this.hands.say('mustTargetUnit')
				return
			}
			// the simulation has the last word, this is here to be able to say something at once, and the same thing
			const refusal = targetRefusal(def, targetFacts(state, casters[0] ?? selection.primary(), target))
			if (refusal) {
				this.hands.say(refusal)
				return
			}
		}
		const at = kind === 'unit' && target ? target.pos : point
		if (item !== undefined && casters.length) {
			const aim = kind === 'unit' ? { target: target?.id } : { point, ...(to && { to }) }
			this.hands.order(casters, { type: 'cast', item, ...aim }, queue)
			this.hands.onPing?.(at, 'ability', kind === 'unit' ? target : undefined)
		} else if (casters.length) {
			// the ground it covers shows until the simulation answers
			const level = casters[0].own?.abilities?.find((ability) => ability.id === def.id)?.level || 1
			const area = aimOf(def, level)
			this.hands.casting = area?.shape === 'circle' ? { x: at.x, z: at.z, radius: area.radius } : undefined
			try {
				this.hands.send({
					type: 'cast',
					entities: casters.map((entity) => entity.id),
					ability: def.id,
					point,
					...(to && { to }),
					target: kind === 'unit' ? target?.id : undefined,
					queue
				})
			} finally {
				this.hands.casting = undefined
			}
			this.hands.onPing?.(at, 'ability', kind === 'unit' ? target : undefined)
		}
		modes.finish(queue)
	}

	// ---- items

	/** Uses an item. Items that have to be aimed wait for their target */
	useItem(item: number, queue = false): void {
		const carrier = this.hands.selector.carrierOf(item)
		const slot = carrier?.inventory?.find((s) => s?.id === item)
		const ability = slot && this.hands.session.registry.item(slot.item).ability
		if (!carrier || !slot || !ability) return
		if (slot.cooldown > 0) {
			this.hands.say(engineMessage('notReady'))
			return
		}
		const def = this.hands.session.registry.ability(ability)
		if (aimKind(this.hands.session.registry, def) === 'none') this.hands.order([carrier], { type: 'cast', item }, queue)
		else this.hands.modes.mode = { kind: 'ability', ability, item }
	}

	/** Uses what the hero has in a slot of its inventory, counted from 0; false where there is no such slot, or nothing to carry in the whole game: its key is another's then (a group's) */
	useSlot(slot: number, queue = false): boolean {
		const hero = this.hands.selector.hero()
		if (!hero) return false
		const { registry } = this.hands.session
		if (slot >= (hero.inventory?.length ?? 0) || !registry.items.size) return false
		const item = hero.inventory?.[slot]
		const usable = item && registry.item(item.item).ability
		if (item && usable) {
			this.useItem(item.id, queue)
			this.hands.modes.quick(queue)
		}
		return true
	}

	/** Asks where to put an item */
	startDrop(item: number): void {
		if (this.hands.selector.carrierOf(item)) this.hands.modes.mode = { kind: 'drop', item }
	}

	/** Left-click while an item is waiting to be put somewhere */
	confirmDrop(point: Vec2, target: EntityView | undefined, queue: boolean): void {
		const { modes } = this.hands
		const mode = modes.mode
		if (mode.kind !== 'drop') return
		const carrier = this.hands.selector.carrierOf(mode.item)
		if (carrier) {
			const receiver = target && target !== carrier && target.inventory ? target : undefined
			this.hands.order(
				[carrier],
				receiver ? { type: 'dropItem', item: mode.item, target: receiver.id } : { type: 'dropItem', item: mode.item, point },
				queue
			)
			this.hands.onPing?.(receiver?.pos ?? point, 'move', receiver)
		}
		modes.reset()
	}

	/** Right-click on an item on the ground. False when nobody selected can carry it */
	pickUp(item: number, queue: boolean): boolean {
		const lying = this.hands.state.items.find((i) => i.id === item)
		const carriers = this.hands.selector.commandable().filter((entity) => entity.inventory)
		if (!lying || carriers.length === 0) return false
		// whoever has room and is closest
		carriers.sort(
			(a, b) => Number(!a.inventory!.includes(null)) - Number(!b.inventory!.includes(null)) || distSq(a.pos, lying) - distSq(b.pos, lying)
		)
		this.hands.order([carriers[0]], { type: 'pickUp', item }, queue)
		this.hands.onPing?.(lying, 'gather')
		return true
	}

	// ---- buildings

	canPlace(unitType: string, point: Vec2): boolean {
		return this.hands.session.canPlace(unitType, point)
	}

	/** Left-click while placing a building */
	place(point: Vec2, queue: boolean): void {
		const { modes, session, state, selector: selection } = this.hands
		const mode = modes.mode
		if (mode.kind !== 'place') return
		const { unitType } = mode
		const def = session.registry.unit(unitType)
		if (!this.canPlace(unitType, point)) {
			this.hands.say(engineMessage('cannotBuildThere'))
			return
		}
		const short = costRefusal(state.me.resources, def.cost)
		if (short) {
			this.hands.say(short)
			return
		}
		// the closest free builder takes the job
		const builders = selection.commandable().filter((entity) => entity.def.builds?.includes(unitType))
		builders.sort((a, b) => (a.own?.orders ?? 0) - (b.own?.orders ?? 0) || distSq(a.pos, point) - distSq(b.pos, point))
		if (builders.length === 0) return
		this.hands.order([builders[0]], { type: 'build', unitType, point }, queue)
		modes.finish(queue)
	}

	/** A drag while placing a piece of wall: a line of them, laid by the builder of the selection with the least to do */
	placeLine(from: Vec2, to: Vec2, queue: boolean): void {
		const { modes, session, selector: selection } = this.hands
		const mode = modes.mode
		if (mode.kind !== 'place') return
		const { unitType } = mode
		const builders = selection.commandable().filter((entity) => entity.def.builds?.includes(unitType))
		builders.sort((a, b) => (a.own?.orders ?? 0) - (b.own?.orders ?? 0) || distSq(a.pos, from) - distSq(b.pos, from))
		if (builders.length === 0) return
		session.send(buildLineCommand.make({ entities: [builders[0].id], unitType, from, to, queue }))
		modes.finish(queue)
	}
}
