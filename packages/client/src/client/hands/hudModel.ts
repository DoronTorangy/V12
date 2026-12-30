import { poolBars } from '#client/client/pools'
import { at, sellValue, type QueueItemState, type ResourceId } from '@v12-engine/engine'
import { keyboardLayout } from '#client/client/actions'
import type { EntityView } from '#client/client/GameState'
import { fillWords, type HudWords, hudWords } from '#client/client/hudWords'
import type { HudDescribeContext, HudDescriber } from '#client/client/viewPack'
import type { BuffInfo, HudModelSlots, ItemSlot, ObservedPlayer, ResourceAmount, SelectionItem, StatLine, SubgroupInfo } from '#client/client/ui'
import type { Hands } from './hands'
import { describeStats } from './statSheet'

/** A colour of the game's, as CSS */
export const css = (color: [number, number, number]) => `rgb(${color.map((c) => Math.round(c * 255)).join(' ')})`

/** What the HUD shows, put together from the state of the game and the hands, and pushed to it once a frame (`sync`) */
export class HudModel {
	/** Whether the game has supply at all, worked out once */
	private hasSupply?: boolean
	/** What the HUD was last put together from, see `inputsChanged`. Starts with a version no state has */
	private readonly inputs: {
		version: number
		ids?: number[]
		activeType?: string
		groups?: number
		mode?: unknown
		menu?: string
		shop?: unknown
		hint?: string
		noManaCosts?: boolean
		/** The player's own keys, and what the keyboard makes at each place: the keys the HUD shows are from them */
		keys?: unknown
		layout?: unknown
		/** The language the words are in: another puts every word in it */
		language?: string
	} = { version: -1 }

	/** The describers a game registered while it runs (`client.hud.describe`), over the view's */
	private readonly added: { slot: keyof HudModelSlots; describe: HudDescriber }[] = []
	/** The view's words and describers, worked out once: a view does not change while it is shown (but `hotView`, which makes another client) */
	private viewWords?: HudWords
	/** The HUD's words in the player's language, and the language they are in */
	private spoken?: { language: string; words: HudWords }
	private viewDescribers?: Map<keyof HudModelSlots, HudDescriber>

	constructor(private readonly hands: Hands) {}

	/** The HUD's words as the view has them: the client's, the packs', the view's own, the player's language's over them */
	words(): HudWords {
		const { view, words } = this.hands
		this.viewWords ??= hudWords([...(view.packs ?? []).map((pack) => pack.words), view.hud?.words])
		const language = words.language()
		if (this.spoken?.language !== language) this.spoken = { language, words: words.hudWords(this.viewWords) }
		return this.spoken.words
	}

	/** Every slot's describer, the last registered of each: the view's packs', the view's own, those added in code */
	private describers(): Map<keyof HudModelSlots, HudDescriber> {
		const { view } = this.hands
		this.viewDescribers ??= new Map(
			[...(view.packs ?? []).map((pack) => pack.describe), view.hud?.describe].flatMap(
				(describers) => Object.entries(describers ?? {}) as [keyof HudModelSlots, HudDescriber][]
			)
		)
		if (!this.added.length) return this.viewDescribers
		const all = new Map(this.viewDescribers)
		for (const { slot, describe } of this.added) all.set(slot, describe)
		return all
	}

	/**
	 * Registers what fills a slot while the game runs, over the view's (`client.hud.describe`): the slot is filled at the
	 * HUD's next update. What it gives back takes it away, the slot going back to what was there before, or to nothing
	 */
	addDescriber<K extends keyof HudModelSlots>(slot: K, describe: HudDescriber<K>): () => void {
		const entry = { slot, describe: describe as HudDescriber }
		this.added.push(entry)
		this.inputs.version = -1
		return () => {
			const at = this.added.indexOf(entry)
			if (at < 0) return
			this.added.splice(at, 1)
			if (!this.describers().has(slot)) this.hands.ui.setSlot(slot, undefined)
			this.inputs.version = -1
		}
	}

	/** What a describer is given: made once, what is selected told anew each time */
	private context?: { -readonly [K in keyof HudDescribeContext]: HudDescribeContext[K] }
	private contextOf(selected: readonly EntityView[]): HudDescribeContext {
		const { hands } = this
		this.context ??= {
			state: hands.state,
			session: hands.session,
			selected,
			words: this.words(),
			key: (action) => hands.actions.key(action),
			wordsOf: (message) => hands.wordsOf(message),
			hands
		}
		this.context.selected = selected
		this.context.words = this.words()
		return this.context
	}

	/** Pushes the current state to the HUD */
	sync(): void {
		if (!this.inputsChanged()) return
		const { state, session, ui, selector: selection, groups, commandCard: card, modes } = this.hands
		const { supplyUsed, supplyCap, upkeep } = state.me
		const { resources, upkeep: tiers } = session.registry
		this.hasSupply ??= session.registry.units.all().some((def) => def.supply || def.supplyGiven)
		ui.setResources({
			// what the game hides is not shown: a resource kept behind the scenes
			amounts: resources.filter((resource) => !this.hands.view.hud?.resources?.[resource.id]?.hidden).map((resource) => this.amountOf(resource.id)),
			upkept: tiers.length ? resources.filter((resource) => resource.upkeep).map((resource) => this.hands.nameOf('resource', resource.id)) : [],
			supply: this.hasSupply,
			supplyUsed,
			supplyCap,
			supplies: Object.entries(session.registry.settings.supply.pools ?? {}).map(([id, pool]) => ({
				id,
				name: pool.name,
				used: state.me.supplies?.[id]?.used ?? 0,
				cap: state.me.supplies?.[id]?.cap ?? 0
			})),
			upkeep,
			players: session.observer ? this.observedPlayers() : undefined,
			allies: session.observer
				? undefined
				: [...state.players.values()]
						.filter((player) => player.relation === 'ally' && !player.neutral && !player.defeated)
						.map((player) => ({
							id: player.id,
							name: player.name,
							color: css(player.color),
							control: player.shared?.control ?? false,
							vision: player.shared?.vision ?? false,
							team: player.team === state.team
						}))
		})
		const primary = selection.primary()
		const entities = selection.entities()
		// what the view's packs and the game describe, a slot each (`HudModelSlots`): nothing where none is registered
		const context = this.contextOf(entities)
		this.describers().forEach((describe, slot) => ui.setSlot(slot, describe(context) as never))
		// the whole sheet is only shown for one alone, and not even then when it is a hero with a panel of its own:
		// for several, the panel shows their names and health, and that is all that is worked out for them
		const sheet = entities.length === 1 && !ui.slot('hero')
		ui.setSelection(entities.map((entity) => (sheet ? this.describe(entity) : this.brief(entity, entity.def.id === primary?.def.id))))
		ui.setSubgroups(this.subgroups(entities, primary?.def.id))
		ui.setIdleWorkers(selection.idleWorkerCount())
		ui.setCommands(card.buttons())
		ui.setGroups(groups.describe())
		ui.setMode({ kind: modes.mode.kind, hint: modes.hint() })
		ui.setObjectives(
			state.me.objectives.map(({ id, text, required, status, progress, reason, detail }) => ({
				id,
				text: this.hands.wordsOf(text)!,
				required,
				status,
				progress: progress && Math.min(progress.value / progress.max, 1),
				count: progress && { value: progress.value, max: progress.max },
				reason: this.hands.wordsOf(reason),
				detail: this.hands.wordsOf(detail)
			}))
		)
		// the rules' timers the player is shown, counted down by the game's ticks
		ui.setTimers(
			(state.me.timers ?? []).map(({ id, label, at }) => ({
				id,
				label: this.hands.wordsOf(label)!,
				seconds: Math.max(0, Math.ceil((at - state.tick) / session.tickRate))
			}))
		)
	}

	/**
	 * Whether anything the HUD is put together from may have changed since the last time: the game (a snapshot came
	 * in), or what the player did with their hands. When the game is paused, nothing has, and nothing is done
	 */
	private inputsChanged(): boolean {
		const { state, selector: selection, groups, modes, shop, hintOverride, noManaCosts } = this.hands
		const last = this.inputs
		const keys = this.hands.actions.kept()
		const layout = keyboardLayout()
		const language = this.hands.words.language()
		if (
			last.version === state.version &&
			last.ids === selection.ids &&
			last.activeType === selection.active &&
			last.groups === groups.version &&
			last.mode === modes.mode &&
			last.menu === modes.menu &&
			last.shop === shop.opened &&
			last.hint === hintOverride &&
			last.noManaCosts === noManaCosts &&
			last.keys === keys &&
			last.layout === layout &&
			last.language === language
		)
			return false
		last.version = state.version
		last.ids = selection.ids
		last.activeType = selection.active
		last.groups = groups.version
		last.mode = modes.mode
		last.menu = modes.menu
		last.shop = shop.opened
		last.hint = hintOverride
		last.noManaCosts = noManaCosts
		last.keys = keys
		last.layout = layout
		last.language = language
		return true
	}

	/** The selection by type, in its order, for the group panel's chips: none for one alone */
	private subgroups(entities: readonly EntityView[], active: string | undefined): SubgroupInfo[] {
		if (entities.length < 2) return []
		const byType = new Map<string, SubgroupInfo>()
		for (const entity of entities) {
			const known = byType.get(entity.def.id)
			if (known) known.count++
			else
				byType.set(entity.def.id, {
					id: entity.def.id,
					name: this.hands.nameOf('unit', entity.def.id),
					count: 1,
					active: entity.def.id === active,
					icon: this.hands.icons.units?.[entity.def.id],
					first: entity.id
				})
		}
		return [...byType.values()]
	}

	/** The buffs on an entity, the way a panel shows them: their pictures, the seconds left where told, how many */
	buffsOf(entity: EntityView): BuffInfo[] {
		const { session, icons } = this.hands
		const { buffs, buffTimes, stacks } = entity.state
		return (buffs ?? []).map((id, index) => {
			const buff = session.registry.buff(id)
			const left = buffTimes?.[index]
			return {
				id,
				name: this.hands.nameOf('buff', id),
				description: buff.description,
				harmful: !!buff.harmful,
				...(icons.buffs?.[id] && { icon: icons.buffs[id] }),
				...(left !== undefined && left >= 0 && { seconds: Math.ceil(left) }),
				...(stacks?.[id] && stacks[id] > 1 && { stacks: stacks[id] })
			}
		})
	}

	/** What the player has of a resource, the way the HUD shows it */
	amountOf(id: ResourceId, purse: Record<string, number> = this.hands.state.me.resources): ResourceAmount {
		const { session, view } = this.hands
		const def = session.registry.resource(id)
		const look = view.hud?.resources?.[id]
		const amount = Math.floor(purse[id] ?? 0)
		return { id, name: def ? this.hands.nameOf('resource', id) : id, amount, text: look?.format?.(purse[id] ?? 0), chip: look?.chip }
	}

	/** Every player's resources and supply, as an observer is told them: a line each, in the order of the players */
	private observedPlayers(): ObservedPlayer[] {
		const { session, state, view } = this.hands
		const shown = session.registry.resources.filter((resource) => !view.hud?.resources?.[resource.id]?.hidden)
		const players: ObservedPlayer[] = []
		for (const player of state.players.values()) {
			if (player.neutral || !player.own) continue
			players.push({
				id: player.id,
				name: player.name,
				color: css(player.color),
				amounts: shown.map((resource) => this.amountOf(resource.id, player.own!.resources)),
				supplyUsed: player.own.supplyUsed,
				supplyCap: player.own.supplyCap,
				defeated: player.defeated
			})
		}
		return players
	}

	/** What the player has of the game's money, the resource shops deal in */
	money(): ResourceAmount {
		return this.amountOf(this.hands.session.registry.currency ?? '')
	}

	resourceName(id: ResourceId | null | undefined): string {
		return id ? this.hands.nameOf('resource', id) : ''
	}

	describeInventory(entity: EntityView): (ItemSlot | null)[] | undefined {
		const { session, icons } = this.hands
		const { registry } = session
		return entity.inventory?.map((slot) => {
			if (!slot) return null
			const def = registry.item(slot.item)
			const length = def.ability ? at(registry.ability(def.ability).cooldown, 1) : 0
			return {
				id: slot.id,
				item: def.id,
				icon: icons.items?.[def.id],
				name: this.hands.nameOf('item', def.id),
				description: def.description,
				charges: slot.charges,
				cooldown: length ? Math.min(slot.cooldown / length, 1) : 0,
				seconds: Math.ceil(slot.cooldown),
				usable: !!def.ability,
				sells: sellValue(registry, def.id, slot.charges)
			}
		})
	}

	/** What is in a queue, by name */
	private itemName(item: QueueItemState): string {
		const { hands } = this
		if (item.kind === 'unit' || item.kind === 'morph') return hands.nameOf('unit', item.id)
		if (item.kind === 'upgrade') return hands.nameOf('upgrade', item.id)
		const hero = hands.state.me.heroes.find((h) => h.id === Number(item.id))
		return hero ? hands.nameOf('unit', hero.type) : this.words().hero
	}

	/** What a building's queue says it does, by the kind of what it makes: the HUD's words, with `{item}` in them */
	private queueVerb(kind: QueueItemState['kind']): string {
		const words = this.words()
		return { unit: words.training, upgrade: words.researching, revive: words.reviving, morph: words.upgrading }[kind]
	}

	/** What an entity is doing, in a few words: the view's say, else the HUD's words (`HudWords`) */
	activity(entity: EntityView): string {
		const decided = this.hands.view.hud?.activity?.(entity)
		if (decided !== undefined) return decided
		const words = this.words()
		const own = entity.own
		if (!own) return entity.asleep ? words.sleeping : ''
		if (!entity.operational) return words.underConstruction
		const queue = entity.queue
		if (queue.length) {
			return fillWords(this.queueVerb(queue[0].kind), { item: this.itemName(queue[0]) })
		}
		if (entity.isStructure) return ''
		if (own.order === 'harvest') {
			const load = entity.load
			const resource = this.resourceName(load?.kind).toLowerCase()
			return fillWords((load?.carrying ?? 0) > 0 ? words.returning : words.gathering, { resource })
		}
		if (own.order) return words.orders[own.order] ?? own.order
		if (own.passive) return words.holdingFire
		return own.fighting ? words.fighting : words.idle
	}

	private describeHero(entity: EntityView) {
		const hero = entity.hero
		const level = hero?.level ?? 1
		if (!hero?.xp || hero.points === undefined) return { level }
		const { xp } = hero
		const span = xp.nextXp - xp.levelXp
		return {
			level,
			xp: { have: xp.xp, need: xp.nextXp, progress: span > 0 ? (xp.xp - xp.levelXp) / span : 1 },
			points: hero.points
		}
	}

	/** The stats the panel shows of an entity: the client's lines, as the game edits them */
	private statsOf(entity: EntityView): StatLine[] {
		const lines = describeStats(entity)
		return this.hands.view.hud?.stats ? this.hands.view.hud?.stats(entity, lines) : lines
	}

	/** One of several selected: what the panel shows of each, its name and its health */
	private brief(entity: EntityView, active: boolean): SelectionItem {
		const { state } = this.hands
		const owner = state.player(entity.owner)
		return {
			id: entity.id,
			active,
			typeId: entity.def.id,
			name: this.hands.nameOf('unit', entity.def.id),
			icon: this.hands.icons.units?.[entity.def.id],
			hero: entity.level ? { level: entity.level } : undefined,
			ownerName: owner.name,
			color: css(owner.color),
			own: state.isMine(entity),
			health: Math.ceil(entity.health),
			maxHealth: entity.maxHealth,
			stats: [],
			activity: ''
		}
	}

	/** One selected entity on its own, the way the selection panel shows it: the whole sheet */
	private describe(entity: EntityView, active = true): SelectionItem {
		const { state } = this.hands
		const owner = state.player(entity.owner)
		const mine = state.isMine(entity)
		return {
			id: entity.id,
			active,
			typeId: entity.def.id,
			name: this.hands.nameOf('unit', entity.def.id),
			icon: this.hands.icons.units?.[entity.def.id],
			ownerName: owner.name,
			color: css(owner.color),
			own: mine,
			health: Math.ceil(entity.health),
			maxHealth: entity.maxHealth,
			shield: entity.state.shield ? Math.ceil(entity.state.shield) : undefined,
			stats: entity.isResource ? [] : this.statsOf(entity),
			mana: entity.maxMana ? Math.floor(entity.state.mana ?? 0) : undefined,
			maxMana: entity.maxMana || undefined,
			pools: poolBars(entity),
			hero: entity.level ? this.describeHero(entity) : entity.def.level ? { level: entity.def.level } : undefined,
			buffs: entity.state.buffs && this.buffsOf(entity),
			construction: entity.construction,
			lifetime: entity.state.lifetime,
			inventory: mine ? this.describeInventory(entity) : undefined,
			carries: mine ? undefined : entity.carries?.map((id) => this.hands.nameOf('item', id)),
			carrying: entity.load?.carrying || undefined,
			resource:
				entity.state.resource === undefined
					? undefined
					: { amount: entity.state.resource, kind: entity.def.resource?.id ?? '', name: this.resourceName(entity.def.resource?.id) },
			carryingKind: entity.load?.kind ?? undefined,
			carryingName: this.resourceName(entity.load?.kind) || undefined,
			queue:
				mine && entity.queue.length
					? entity.queue.map((item, index) => ({ id: item.id, name: this.itemName(item), progress: index === 0 ? item.progress : 0 }))
					: undefined,
			// research is not training (RV29): the panel says what the first of the queue is
			queueTitle: mine && entity.queue.length ? fillWords(this.queueVerb(entity.queue[0].kind), { item: '' }).trim() : undefined,
			activity: this.activity(entity)
		}
	}
}
