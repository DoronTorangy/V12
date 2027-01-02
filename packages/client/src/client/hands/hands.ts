import type { AimShape, GameSession, Message, OrderInit, PlayerCommand, PlayerId, PlayerPingKind, Vec2 } from '@v12-engine/engine'
import { Actions, type BindingLike, binding, bindingMatches } from '#client/client/actions'
import type { Indicator } from '#client/client/AimIndicator'
import { actionsOf } from '#client/client/gameActions'
import type { EntityView, GameState } from '#client/client/GameState'
import { type NameKind } from '#client/client/formatWords'
import { Words } from '#client/client/language'
import type { CommandButton, HudModelSlots, IconSet, Ui } from '#client/client/ui'
import type { GameClientApi } from '#client/client/clientApi'
import { type KeptStorage, pageStorage } from '#client/client/storage'
import type { CardSize, GameView } from '#client/client/view'
import type { HudDescriber } from '#client/client/viewPack'
import { CommandCard } from './commandCard'
import { CommandDispatcher } from './dispatcher'
import { ControlGroups } from './groups'
import { HudModel } from './hudModel'
import { InputModes, type Mode, type PingMode } from './modes'
import { Selection } from './selection'
import { ShopController } from './shop'

/**
 * The client the hands are of: what the game's functions are given (`GameView.input.beforeSend`, `PressContext.client`,
 * the keys' context): the client as those hooks take it (`GameClientApi`); none in a test of the hands alone, where no
 * function of the game's runs
 */
export type HandsHost = GameClientApi

/**
 * The HUD's pictures: the picture of a type's portrait (`UnitLook.portrait`) where the game's own set has none of the type
 */
export function iconsOf({ hud, units }: GameView): IconSet {
	const icons = hud?.icons ?? {}
	const pictures: Record<string, string> = {}
	for (const [type, look] of Object.entries(units.looks)) if (look.portrait?.picture) pictures[type] = look.portrait.picture
	if (!Object.keys(pictures).length) return icons
	return { ...icons, units: { ...pictures, ...icons.units }, portraits: { ...pictures, ...icons.portraits } }
}

/** Milliseconds a command waits for its answer before the screen stops showing it as waiting */
const PENDING_TIME = 5000

/** A command waiting for its answer, and what the screen shows of it meanwhile */
export interface Pending {
	/** When it was sent, `performance.now()` */
	at: number
	/** The button of the card that sent it */
	button?: string
	/** The ground a spell is cast on */
	cast?: { x: number; z: number; radius: number }
}

/** What tells one message from another: its key and the values of its params, in their order */
function wordsKey(message: Message): string {
	let key = message.key
	for (const name in message.params) key += `|${name}=${String(message.params[name])}`
	return key
}

/** The id the holds pack's `aiming` component goes by in a snapshot (`EntityState.components`) */
const AIMING = 'core.aiming'

/** Milliseconds between two `steer` commands for one ability, at the least */
const STEER_EVERY = 100

/**
 * The local player's hands: what is selected, which command is being aimed, and the translation of clicks and
 * hotkeys into commands for the session. They decide nothing about the game itself: what a command does is up to
 * the simulation. The rest of the client holds them as `PlayerController` (`client.controller`), their face.
 *
 * What the parts share: the session they send commands through, the state of the game as the screen knows it, the
 * HUD, the game's view, and each other. The hands make the parts, and pass each call of their face on to the part
 * whose job it is.
 *
 * The parts, each one job: what is selected (`Selection`), control groups (`ControlGroups`), what a click or a key
 * is about to do (`InputModes`), the buttons of the command card (`CommandCard`), the shop window (`ShopController`),
 * turning presses and clicks into commands (`CommandDispatcher`) and what the HUD shows (`HudModel`).
 */
export class Hands {
	readonly playerId: PlayerId
	/** The player's team, as the last snapshot says */
	get team(): number {
		return this.state.team
	}
	readonly icons: IconSet
	/** Whether abilities cost no mana in this game (a cheat, as the snapshot says), so that none are greyed out for the lack of it */
	get noManaCosts(): boolean {
		return !!this.state.debug?.noManaCosts
	}
	/** Shown instead of the hint of the current mode, for tools outside of the game itself */
	hintOverride?: string
	/**
	 * The formation the player's orders to a point take, by id (`OrderInit.formation`: the engine's `rows`, `circle`,
	 * `square`, `none`, or the game's own): what the game's rules say when left out. Set with `setFormation`
	 */
	get formation(): string | undefined {
		return this.ui.formation()
	}

	/** Sets the formation the player's orders take: what the HUD shows of it follows (`ui.formation`) */
	setFormation(id: string | undefined): void {
		this.ui.setFormation(id)
	}

	/** Called when the selection changed */
	onSelectionChanged?: (ids: number[]) => void
	/** Called when the player asks to look at a point, like the middle of a control group */
	onFocus?: (point: Vec2) => void
	/** Called to show feedback for a command: where on the ground it is to, what kind, and the entity it points at where it is to one */
	onPing?: (point: Vec2, kind: PingMode, target?: EntityView) => void
	/** What the pointer is over right now: the ground there and the entity, where there is one */
	cursor?: () => { point?: Vec2; target?: EntityView } | undefined

	/** Messages put in words, by `wordsKey`, in the language they were put in */
	private readonly said = new Map<string, string>()
	/** What the hands say things in: the client's words (`client.words`), the view's first language in a test of the hands alone */
	readonly words: Words

	// the parts, each made here with the hands it is of: none reaches another until it is asked to
	readonly selector: Selection
	readonly groups: ControlGroups
	readonly modes: InputModes
	readonly commandCard: CommandCard
	readonly shop: ShopController
	readonly commands: CommandDispatcher
	readonly hud: HudModel
	/** Where the player's ways are kept between games (quick cast): the app's, the page's without a client */
	readonly storage: KeptStorage

	/** What the keys do, and which each action is on: the card's buttons have their keys from it */
	readonly actions: Actions<GameClientApi>

	/**
	 * `actions`: what the keys do, where the client has them (`client.keys`); those the game's view comes with otherwise.
	 * `client`: the one these hands are of, for the game's functions on the card, the keys and the commands; none in a
	 * test of the hands alone
	 */
	constructor(
		readonly session: GameSession,
		readonly state: GameState,
		readonly ui: Ui,
		readonly view: GameView = { units: { looks: {} } },
		actions?: Actions<GameClientApi>,
		readonly client?: HandsHost
	) {
		this.words = client?.words ?? new Words({ languages: view.languages, messages: () => view.hud?.messages, registry: () => session.registry })
		this.actions = actions ?? new Actions(actionsOf(view))
		this.playerId = session.playerId
		this.storage = client?.runtime.storage ?? pageStorage
		this.icons = iconsOf(view)
		this.selector = new Selection(this)
		this.groups = new ControlGroups(this)
		this.modes = new InputModes(this)
		ui.setQuickCast(this.modes.quickCast)
		this.commandCard = new CommandCard(this)
		this.shop = new ShopController(this)
		this.commands = new CommandDispatcher(this)
		this.hud = new HudModel(this)
	}

	/** A message in the words of the game */
	wordsOf(message: Message | undefined): string | undefined {
		if (!message) return undefined
		// the card asks for the same few, ten times a second: each is put in words once
		// said as the player's race would say it: a change of race (the rules' `setRace`) puts it in other words
		// and in the player's language: another is another
		const viewer = this.state.viewer
		const key = this.words.language() + '|' + (viewer.race ?? '') + '|' + (message.params ? wordsKey(message) : message.key)
		let words = this.said.get(key)
		if (words === undefined) {
			// messages with numbers in them are many over a game: what was put in words is let go of now and then
			if (this.said.size > 1000) this.said.clear()
			this.said.set(key, (words = this.words.message(message, viewer)))
		}
		return words
	}

	/** What a definition of the game is called in the player's language (`words.name`) */
	nameOf(kind: NameKind, id: string): string {
		return this.words.name(kind, id)
	}

	/** Tells the player something in the words of the game, like the simulation's messages are. A string is a key */
	say(message: Message | string): void {
		this.ui.pushMessage(this.wordsOf(typeof message === 'string' ? { key: message } : message)!)
	}

	/** Sends a command, through the game's `beforeSend` where it has one. What it sent waits for its answer (`pending`) */
	send(command: PlayerCommand): void {
		const beforeSend = this.view.input?.beforeSend
		const decided = beforeSend && this.client ? beforeSend(command, this.client) : undefined
		if (decided === null) return
		for (const each of decided === undefined ? [command] : Array.isArray(decided) ? decided : [decided]) {
			const seq = this.session.send(each)
			this.pending.set(seq, { at: performance.now(), button: this.pressing, cast: this.casting })
			this.onPending?.(seq, this.pending.get(seq)!)
		}
	}

	/**
	 * Commands sent and not answered yet, by their number: what the screen shows at once, without waiting for the
	 * simulation (a button pressed, the ground a spell is cast on), until the answer puts it right
	 */
	readonly pending = new Map<number, Pending>()
	/** The button being pressed, while its command is sent */
	pressing?: string
	/** Where a spell is being cast, while its command is sent */
	casting?: { x: number; z: number; radius: number }
	/** Told of each command that starts waiting, and of each answered (`refused` when it was) */
	onPending?: (seq: number, pending: Pending) => void
	onAnswered?: (seq: number, pending: Pending, refused: boolean) => void

	/** The simulation answered a command: it waits no more */
	answered(seq: number, refused: boolean): void {
		const pending = this.pending.get(seq)
		if (!pending) return
		this.pending.delete(seq)
		this.onAnswered?.(seq, pending, refused)
	}

	/** Whether a button's command still waits for its answer */
	isPending(button: string): boolean {
		for (const pending of this.pending.values()) if (pending.button === button) return true
		return false
	}

	/** Gives up on answers that never came: a line that dropped them, a host that went */
	expire(now = performance.now()): void {
		for (const [seq, pending] of this.pending) if (now - pending.at > PENDING_TIME) this.answered(seq, false)
	}

	order(entities: EntityView[], order: OrderInit, queue: boolean): void {
		if (entities.length === 0) return
		if (this.formation !== undefined && order.point && !order.target && order.formation === undefined) order = { ...order, formation: this.formation }
		this.send({ type: 'order', entities: entities.map((entity) => entity.id), order, queue })
	}

	// ---- what the rest of the client reads and calls (`PlayerController`): each passed on to the part whose job it is

	/** What is selected, by id */
	get selection(): number[] {
		return this.selector.ids
	}

	/** What is selected, as a set: for what asks every frame */
	get selected(): ReadonlySet<number> {
		return this.selector.idSet
	}

	get mode(): Mode {
		return this.modes.mode
	}

	/** The ability whose button the pointer is over, to show what it covers before it is picked */
	get hovered(): string | undefined {
		return this.modes.hovered
	}

	/** Says the pointer came over an ability's button (`undefined`: it left it), to show what it covers before it is picked */
	hover(id: string | undefined): void {
		this.modes.hover(id)
	}

	/** Quick cast: a key casts at the pointer at once, without a click to say where */
	get quickCast(): boolean {
		return this.modes.quickCast
	}

	/** Gives up on answers that never came */
	expirePending(): void {
		if (this.pending.size) this.expire()
	}

	// ---- selection and control groups

	primary(): EntityView | undefined {
		return this.selector.primary()
	}

	hero(): EntityView | undefined {
		return this.selector.hero()
	}

	/**
	 * Whether the selection is locked: clicks and boxes on the map leave it as it is (see `Selection.locked`). Set it from
	 * code as the game likes, or with the player's key (`KeyBindings.lockSelection`)
	 */
	get selectionLocked(): boolean {
		return this.selector.locked
	}

	/** Locks the selection, or lets it go again: see `selectionLocked` */
	setSelectionLocked(on: boolean): void {
		this.selector.locked = on
	}

	select(ids: number[], options: { add?: boolean } = {}): void {
		this.selector.select(ids, options)
	}

	cycleSubgroup(backwards = false): boolean {
		return this.selector.cycleSubgroup(backwards)
	}

	activateSubgroup(id: number): void {
		this.selector.activateSubgroup(id)
	}

	selectIdleWorker(all = false): boolean {
		return this.selector.selectIdleWorker(all)
	}

	/** Selects the player's army (`SelectionRules.army`): every unit of theirs that fights. Whether there was any */
	selectArmy(): boolean {
		return this.selector.selectArmy()
	}

	selectHero(index: number): boolean {
		return this.selector.selectHero(index)
	}

	assignGroup(number: number): void {
		this.groups.assign(number)
	}

	recallGroup(number: number, add = false): boolean {
		return this.groups.recall(number, add)
	}

	deleteGroup(number: number): void {
		this.groups.delete(number)
	}

	moveGroup(from: number, to: number): void {
		this.groups.move(from, to)
	}

	/** Drops what the player no longer knows about from the selection and the groups: dead, or out of sight */
	prune(): void {
		this.groups.prune()
		this.selector.prune()
	}

	// ---- modes

	cancel(): boolean {
		return this.modes.cancel()
	}

	setQuickCast(on: boolean): void {
		this.modes.setQuickCast(on)
	}

	aim(): (AimShape & { from: Vec2 }) | undefined {
		return this.modes.aim()
	}

	indicator(): Indicator | undefined {
		return this.modes.indicator()
	}

	/** The ability `indicator` is of */
	indicated(): string | undefined {
		return this.modes.indicated()
	}

	/** When each steered ability was last steered, and where to (`steer`) */
	private readonly steered = new Map<string, { at: number; x: number; z: number }>()

	/** Whether a missile of the player's flies that its owner turns (`MissileState.steered`): the pointer steers it */
	steering(): boolean {
		for (const missile of this.state.missiles.values()) if (missile.steered && this.mine(missile.source)) return true
		return false
	}

	/**
	 * Steers the player's missiles that are steered (`EffectFields.steer`) at a point on the ground, the pointer's: a
	 * `steer` command for each ability, ten a second at the most and only where the point moved
	 */
	steer(point: Vec2 | null, now = performance.now()): void {
		if (!point) return
		for (const missile of this.state.missiles.values()) {
			if (!missile.steered || !this.mine(missile.source)) continue
			const last = this.steered.get(missile.ability)
			if (last && (now - last.at < STEER_EVERY || Math.hypot(point.x - last.x, point.z - last.z) < 0.25)) continue
			this.steered.set(missile.ability, { at: now, x: point.x, z: point.z })
			this.send({ type: 'steer', ability: missile.ability, point: { x: point.x, z: point.z } })
		}
	}

	/** When the ability aimed as it goes was last aimed, and where to (`aim`) */
	private aimed: { at: number; x: number; z: number } | undefined

	/**
	 * What a unit of the player's that is selected aims as it goes (the holds pack's `aiming`, AB15): an ability it holds
	 * to charge (`held`: the seconds held), or one it channels aimed (no `held`). None where nothing selected does
	 */
	aiming(): { entity: EntityView; ability: string; held?: number } | undefined {
		for (const entity of this.selector.commandable()) {
			const aiming = entity.state.components?.[AIMING] as { ability: string; held?: number } | undefined
			if (aiming && this.session.registry.abilities.has(aiming.ability)) return { entity, ability: aiming.ability, held: aiming.held }
		}
		return undefined
	}

	/**
	 * Aims what the player's units aim as they go at a point on the ground, the pointer's: an `aim` command, ten a second
	 * at the most and only where the point moved
	 */
	aimHeld(point: Vec2 | null, now = performance.now()): void {
		const aiming = this.aiming()
		if (!point || !aiming) return
		const last = this.aimed
		if (last && (now - last.at < STEER_EVERY || Math.hypot(point.x - last.x, point.z - last.z) < 0.25)) return
		this.aimed = { at: now, x: point.x, z: point.z }
		this.send({ type: 'aim', ability: aiming.ability, point: { x: point.x, z: point.z } } as PlayerCommand)
	}

	/**
	 * Lets go of what the player's selected units hold to charge (`AbilityDef.hold`), at a point: the key let go, or a
	 * click. False where nothing is held
	 */
	releaseHeld(point: Vec2 | null): boolean {
		const aiming = this.aiming()
		if (aiming?.held === undefined) return false
		this.send({ type: 'release', ability: aiming.ability, ...(point && { point: { x: point.x, z: point.z } }) } as PlayerCommand)
		return true
	}

	/**
	 * Whether a key let go is the key of the ability a selected unit holds to charge: what lets go of it, for one pressed
	 * and held (quick cast)
	 */
	releasesHeld(key: BindingLike): boolean {
		const aiming = this.aiming()
		if (aiming?.held === undefined) return false
		const button = this.commandCard.buttons().find((each) => each.ability?.id === aiming.ability)
		const pressed = binding(key)
		return !!button?.keys?.some((bound) => bindingMatches(bound, pressed, true))
	}

	/** Whether an entity the player is told of is the player's own */
	private mine(id: number | undefined): boolean {
		return id !== undefined && this.state.get(id)?.owner === this.playerId
	}

	// ---- the card, keys and clicks

	/** What the line at the bottom of the screen says about what a click is about to do */
	hint(): string | undefined {
		return this.modes.hint()
	}

	/** How many columns and rows the command card has, as the game says (`GameView.hud.cardSize`) */
	get cardSize(): CardSize {
		return this.commandCard.size
	}

	card(): CommandButton[] {
		return this.commandCard.buttons()
	}

	/**
	 * A key pressed: the button of the card that is on it is pressed. A key as it is written (`'Q'`: the key that makes
	 * it on a QWERTY keyboard, `'Escape'`), or a binding. True when it did something
	 */
	hotkey(key: BindingLike, queue = false): boolean {
		return this.commands.hotkey(key, queue)
	}

	press(id: string, queue = false): boolean {
		return this.commands.press(id, queue)
	}

	toggleAutocast(buttonId: string): void {
		this.commands.toggleAutocast(buttonId)
	}

	cancelTraining(building: number, index: number): void {
		this.commands.cancelTraining(building, index)
	}

	learn(ability: string | number): boolean {
		return this.commands.learn(ability)
	}

	/** Gives an ally some of a resource the player has (see the engine's `give`) */
	give(to: PlayerId, resource: string, amount: number): void {
		this.send({ type: 'give', to, resource, amount })
	}

	/** Shares control of the player's units, or their team's sight, with an ally, or no longer (see the engine's `shareWith`) */
	share(ally: PlayerId, what: { control?: boolean; vision?: boolean }): void {
		this.send({ type: 'share', with: ally, ...what })
	}

	/** Says a line of chat: to the player's side, or to everyone (see the engine's `chat`) */
	chat(text: string, to: 'allies' | 'all' = 'allies'): void {
		this.send({ type: 'chat', text, to })
	}

	/** Marks a spot of the map for the player's allies (or everyone, `to: 'all'`), and themselves (see the engine's `ping`) */
	ping(point: Vec2, kind: PlayerPingKind = 'look', to: 'allies' | 'all' = 'allies'): void {
		this.send({ type: 'ping', point: { x: point.x, z: point.z }, kind, to })
	}

	smart(point: Vec2, target: EntityView | undefined, queue: boolean, facing?: number, formation?: string): void {
		this.commands.smart(point, target, queue, facing, formation)
	}

	/**
	 * Where the selected units that move would stand if sent to a point in the formation the orders take, turned to
	 * face a way (a right-click dragged): `GameSession.formationPlaces`, by each unit's id. None where nothing that moves
	 * is selected, or the session cannot say. A game's `onRightClick` that decides the click itself has no ghosts
	 */
	formationGhosts(point: Vec2, facing: number | undefined, formation = this.formation): { id: number; at: Vec2; radius: number }[] | undefined {
		const units = this.selector.mobile()
		if (units.length === 0 || !this.session.formationPlaces) return undefined
		const places = this.session.formationPlaces(
			units.map((unit) => ({ id: unit.id, pos: unit.pos, radius: unit.def.radius, flying: unit.def.flying })),
			point,
			facing,
			formation
		)
		if (!places) return undefined
		return units.flatMap((unit) => {
			const at = places.get(unit.id)
			return at ? [{ id: unit.id, at, radius: unit.def.radius }] : []
		})
	}

	/** Whether anything that moves is selected for a right-click to send: what a right-click dragged starts for */
	get movers(): boolean {
		return this.selector.mobile().length > 0
	}

	/** Fills a slot of the HUD's model while the game runs (`client.hud.describe`) */
	describe<K extends keyof HudModelSlots>(slot: K, describer: HudDescriber<K>): () => void {
		return this.hud.addDescriber(slot, describer)
	}

	confirmTarget(point: Vec2, target: EntityView | undefined, queue: boolean): void {
		this.commands.confirmTarget(point, target, queue)
	}

	confirmAbility(point: Vec2, target: EntityView | undefined, queue: boolean): void {
		this.commands.confirmAbility(point, target, queue)
	}

	useItem(item: number, queue = false): void {
		this.commands.useItem(item, queue)
	}

	useSlot(slot: number, queue = false): boolean {
		return this.commands.useSlot(slot, queue)
	}

	/** Puts an item a hero carries into another of its slots, from 0: what was there goes where it came from @beta */
	moveItem(hero: number, item: number, slot: number): void {
		this.send({ type: 'moveItem', entity: hero, item, slot })
	}

	startDrop(item: number): void {
		this.commands.startDrop(item)
	}

	confirmDrop(point: Vec2, target: EntityView | undefined, queue: boolean): void {
		this.commands.confirmDrop(point, target, queue)
	}

	pickUp(item: number, queue: boolean): boolean {
		return this.commands.pickUp(item, queue)
	}

	canPlace(unitType: string, point: Vec2): boolean {
		return this.commands.canPlace(unitType, point)
	}

	place(point: Vec2, queue: boolean): void {
		this.commands.place(point, queue)
	}

	/** A wall laid along a drag while placing a piece of it (`buildLineCommand`), by a builder of the selection @beta */
	placeLine(from: Vec2, to: Vec2, queue: boolean): void {
		this.commands.placeLine(from, to, queue)
	}

	// ---- the shop

	toggleShop(): boolean {
		return this.shop.toggle()
	}

	buy(item: string): void {
		this.shop.buy(item)
	}

	sell(item: number): void {
		this.shop.sell(item)
	}

	/** Takes a purchase of the hero the shop is open for back (`undoBuy`): the latest, or the one named @beta */
	undoBuy(purchase?: number): void {
		this.shop.undoBuy(purchase)
	}

	// ---- the HUD

	/** Pushes the current state to the HUD */
	sync(): void {
		this.hud.sync()
	}
}
