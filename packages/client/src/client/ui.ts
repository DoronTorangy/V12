import type { ScreenBox } from './screenState'
import { WHOLE_SCREEN } from './screenBox'
import type { ChoiceMenu } from './cinematics/choice'
import type { PortraitSpec } from './cinematics/portrait'
import type { DialogLook, DialogPrefs, DialogProps } from './dialog'
import type { Own } from './own'
import type { Binding } from './actions'
import { HUD_PLACES, type HudConsole, type HudWidgetDef, type HudPlaces, type HudPortraits } from './view'
import type { ClientStop } from './crash'
import type { Bus } from './mix'
import type { MinimapLook } from './Minimap'
import { type Accessor, batch, createSignal, type Setter, untrack } from 'solid-js'
import { watch } from './watch'
import type { ChatAudience, Cost, Outcome, ResourceId } from '@v12-engine/engine'

/** Everything the HUD shows. The client writes, components read. */

/** An amount of one of the game's resources, the way the HUD shows it @beta */
export interface ResourceAmount {
	/** The resource's id, as the game declares it (`ResourceId`) */
	id: string
	/** The resource's name as the player reads it */
	name: string
	/** How much of it the player has */
	amount: number
	/** The amount as the game writes it (`ResourceLook.format`): `amount` when it does not */
	text?: string
	/** CSS for its chip, see `ResourceLook` */
	chip?: string
}

/** What the game itself puts on the HUD, see `GameView.hud.status` and `GameView.hud.actions` */
export interface GameInfo {
	lines: { text: string; title?: string; alarm?: boolean }[]
	actions: { id: string; label: string; description?: string; enabled: boolean }[]
}

/** What the player has, as the top bar shows it @beta */
export interface ResourceInfo {
	/** The game's resources, in its order */
	amounts: ResourceAmount[]
	/** Names of the resources upkeep cuts into. Empty for a game without upkeep, which shows none */
	upkept: string[]
	/** Whether the game has supply (food) at all: some unit takes it up, or some building provides it */
	supply: boolean
	/** Supply (food) in use: what the player's units and buildings in the making take up */
	supplyUsed: number
	/** The most supply the player's buildings provide */
	supplyCap: number
	/** The game's other pools of supply (`RuleSettings.supply.pools`), in its order: what each is called, used and its cap. None in a game with none */
	supplies: { id: string; name: string; used: number; cap: number }[]
	/** The upkeep tier the player is at: its number, its name, and the share of income kept (1 for none cut) */
	upkeep: { tier: number; name: string; income: number }
	/** For who only watches (`GameSession.observer`): every player's, a line each, in place of their own */
	players?: ObservedPlayer[]
	/**
	 * The player's allies still in the game, to give resources to (see the engine's `give`) and share with (`shareWith`):
	 * whether the player shares control and sight with each, and whether they are of the player's team (who sees as one
	 * already). None for who only watches
	 */
	allies?: { id: number; name: string; color: string; control: boolean; vision: boolean; team: boolean }[]
}

/** A player as an observer sees them in the resource bar */
export interface ObservedPlayer {
	id: number
	name: string
	/** CSS colour */
	color: string
	amounts: ResourceAmount[]
	supplyUsed: number
	supplyCap: number
	defeated: boolean
}

export interface QueueInfo {
	id: string
	name: string
	/** 0..1 */
	progress: number
}

/** A buff on a unit, as a panel shows it @beta */
export interface BuffInfo {
	/** The buff's id (`BuffDef.id`) */
	id: string
	/** The buff's name as the player reads it */
	name: string
	/** What the buff does, in words, for its tooltip */
	description?: string
	/** Whether the buff hurts the unit that has it */
	harmful: boolean
	/** Its picture (`IconSet.buffs`) @beta */
	icon?: string
	/** Seconds it still lasts, where this screen is told (`EntityState.buffTimes`); none for what lasts as long as its source keeps it @beta */
	seconds?: number
	/** How many of it there are, for one that piles up @beta */
	stacks?: number
}

/**
 * Pictures for what the HUD shows, by id: addresses of image files. What has none is shown by its name
 *
 * @beta
 */
export interface IconSet {
	/** Pictures of abilities, by ability id */
	abilities?: Record<string, string>
	/** What an ability looks like while it is charged (see `AbilityDef.charge`), by the id of the ability */
	charged?: Record<string, string>
	/** Pictures of items, by item id */
	items?: Record<string, string>
	/** Portraits of unit types: heroes, the tiles of a group, what the card trains or builds */
	units?: Record<string, string>
	/**
	 * Faces of unit types where one is shown bigger than the icon (the heroes' row, a hero's panel), where they are not
	 * their icon (`units`). A game's `looks.json` says them (`LooksEntry.portrait`)
	 */
	portraits?: Record<string, string>
	/**
	 * Pictures of the card's buttons, by the button's id (`attack`, `train:footman`) or what it is about (`footman`).
	 * Where none is given the HUD draws its own (`registerGlyph`) @beta
	 */
	commands?: Record<string, string>
	/** Pictures of buffs, by the id of the buff: what a unit's plate shows of them (`BuffsWidget`) */
	buffs?: Record<string, string>
}

/** A slot of an inventory @beta */
export interface ItemSlot {
	/** Id of the inventory slot, unique among the slots shown */
	id: number
	/** Which item it is */
	item: string
	/** Its picture (`IconSet.items`) */
	icon?: string
	/** The item's name as the player reads it */
	name: string
	/** What the item does, in words, for its tooltip */
	description?: string
	/** Uses left, for an item with charges */
	charges: number
	/** Part of the cooldown that is still to go, 0..1 */
	cooldown: number
	/** Does something when used, as opposed to while carried */
	usable: boolean
	/** Seconds until it can be used again */
	seconds: number
	/** What a shop nearby would give for it */
	sells: number
}

/** One of the things a hero can do, in the panel of a hero @beta */
export interface AbilitySlot {
	/** The ability's id (`AbilityDef.id`) */
	id: string
	/** Whose it is: its tooltip is worked out from their stats (see `client.abilityTip`) */
	caster: number
	/** The ability's name as the player reads it */
	name: string
	/** What the ability does, in words, for its tooltip */
	description?: string
	/** Its picture (`IconSet.abilities`); the name is shown where none is given */
	icon?: string
	/** The key that casts it. None for what is always on */
	key: string
	/** The key that puts a point into it, as shown. None for what is not learnt by points */
	learnKey: string
	/** The level the hero has in it, 0 for one not learnt */
	level: number
	/** The highest level it can reach */
	maxLevel: number
	/** Mana one cast costs at its level; none for an ability that costs none */
	mana?: number
	/** Part of the cooldown that is still to go, 0..1, and how many seconds that is */
	cooldown: number
	/** Seconds of its cooldown that are still to go */
	seconds: number
	/** Whether it is always on, not something to cast */
	passive: boolean
	/** Cannot be used right now: not learned, on cooldown, or not enough mana */
	disabled: boolean
	/** A point can go into it right now */
	learnable: boolean
	/** It is waiting for a target */
	aiming: boolean
	/** Charged: the next cast does its other thing. It shows its other picture, and stands out */
	charged?: boolean
	/** Uses left, of an ability with charges (`AbilityDef.charges`): the number in its corner, over its mana */
	charges?: number
}

/**
 * One of a hero's summons (`summoned`), the way its panel lists it: what it is and how long it has left
 *
 * @beta
 */
export interface SummonSlot {
	/** Unique id of the summon: the entity */
	id: number
	/** The summon's unit type id */
	typeId: string
	/** The summon's name as the player reads it */
	name: string
	/** Its picture (`IconSet.units`) */
	icon?: string
	/** Seconds it has left, and the part of its time that is: 1 when it just came, 0 as it goes. 1 and 0 seconds for one that stays for good */
	seconds: number
	/** The part of its time that is left, 1 when it just came and 0 as it goes */
	left: number
}

/** Everything the panel of a hero shows: the one hero of the player that is selected @beta */
export interface HeroPanelInfo {
	/** Unique id of the hero: the entity */
	id: number
	/** The hero's unit type id */
	typeId: string
	/** Its own name, where the map or the rules gave it one (`world.named`), else its type's */
	name: string
	/** Its type's name: "Paladin" under "Aldric" @beta */
	typeName: string
	/** Its callings, strongest first (`HeroDef.callings`): none for a hero whose type says none @beta */
	callings?: CallingTag[]
	/**
	 * The form it is in (`form`), where it is in one: what it is as itself, by type and name. Its `typeName`, `portrait`
	 * and `abilities` are the form's then
	 *
	 * @beta
	 */
	form?: { from: string; fromName: string }
	/** Its face, by address of an image (`IconSet.portraits`, else its icon) */
	portrait?: string
	/** CSS color of the owning player */
	color: string
	/** The hero's level */
	level: number
	/** 0..1 of the way to the next level */
	xp: number
	/** Unspent points to put into its abilities */
	points: number
	/** Health it has now, in points */
	health: number
	/** Health it has at most, in points */
	maxHealth: number
	/** What its shields still hold, in points; 0 when it has none */
	shield: number
	/** Mana it has now, in points */
	mana: number
	/** Mana it has at most, in points */
	maxMana: number
	/** Its pools beside mana (`UnitTypeDef.pools`: energy, fury, heat…), under its mana @beta */
	pools?: PoolBar[]
	/** Points of the buff its type counts, next to the health and mana: so many out of `max` */
	meter?: { value: number; max: number; name: string }
	/** The stats the panel lists, one line each */
	stats: StatLine[]
	/** Health and mana regained per second, for the bars */
	regen: { healthRegen?: StatLine; manaRegen?: StatLine }
	/** The buffs it has now */
	buffs: BuffInfo[]
	/** What it has from the start and is always on */
	innate: AbilitySlot[]
	/** What it learns: Q, W, E and R */
	abilities: AbilitySlot[]
	/** The two spells it brought along: D and F */
	spells: AbilitySlot[]
	/** Six slots, the keys 1 to 6 */
	items: (ItemSlot | null)[]
	/** What it brought into the world that is still there, by the time it has left (`GameView.hud.summons` turns it off) */
	summons?: SummonSlot[]
	/** What the player has of the game's money, the resource shops deal in */
	money: ResourceAmount
	/** A shop is close enough to trade with */
	shop: boolean
	/** What it is doing now, in words: `Idle`, `Moving` */
	activity: string
}

/** A tag of items as the shop shows it (`TagDef`): named, coloured, one of the filters or not @beta */
export interface ShopTag {
	/** The tag as items say it: `attack`, `anti-heal` */
	id: string
	/** What the player sees it called: the tag itself for one the game names nowhere */
	name: string
	/** A line about it, for its tooltip */
	description?: string
	/** Its colour, a CSS colour */
	color?: string
	/** Its picture, by path or by a name of the game's icons */
	icon?: string
}

/** Something a shop sells, the way its window shows it (`ShopInfo.items`) @beta */
export interface ShopItem {
	/** The item type's id */
	id: string
	/** The item's name as the player reads it */
	name: string
	/** What it does, in words, for its tooltip and the details */
	description?: string
	/** Its picture (`IconSet.items`) */
	icon?: string
	/** Its tier (`ItemDef.tier`), `epic` read as `intermediate`: the heading it is under */
	tier: string
	/** What all of it costs */
	total: number
	/** What is left of that for this hero, which may carry parts of it */
	price: number
	/** What it is made of, by id (`ItemDef.from`) */
	from: string[]
	/** What is made of it, by id, of what the shop sells */
	into: string[]
	/** How many are left, for what runs out */
	stock?: number
	/** How many the hero carries */
	owned: number
	/** Why it cannot be bought right now, if it cannot */
	blocked?: string
	/** Its tags (`ItemDef.tags`), named and coloured where the game names them @beta */
	tags: ShopTag[]
	/** The callings it is meant for (`ItemDef.suits`), as the game has them @beta */
	suits: CallingTag[]
	/** Whether the hero's player has the money for it now, with the parts it carries taken off @beta */
	affordable: boolean
	/** The parts of it the hero carries, by id: taken off the price, and lit in the build tree @beta */
	carried: string[]
	/**
	 * How well it suits the hero: the sum of the hero's strengths in the callings it is for (`HeroDef.callings`), 0 for
	 * one that suits none of them. What the shop's recommendations for the hero are sorted by @beta
	 */
	suited: number
}

/** A purchase the player may still undo at the shop (`ShopSettings.undo`) @beta */
export interface ShopUndo {
	/** The purchase's id, what the `undoBuy` command names it by */
	id: number
	/** The item bought, by id */
	item: string
	/** The item's name as the player reads it */
	name: string
	/** Whole seconds left to undo it */
	seconds: number
}

/** The window of a shop, open for a hero standing at it (the slot `shop`) @beta */
export interface ShopInfo {
	/** The shop, by entity id */
	shop: number
	/** The hero the window is open for, by entity id */
	hero: number
	/** The hero's name as the player reads it */
	heroName: string
	/** The hero's callings, strongest first: what the shop recommends by @beta */
	callings: CallingTag[]
	/** What the player has of the game's money, the resource shops deal in */
	money: ResourceAmount
	/** What the shop sells, in its order */
	items: ShopItem[]
	/** The tags that are the shop's filters (`TagDef.filter`), of those its items have, in the game's order @beta */
	filters: ShopTag[]
	/** The callings the game has, for the shop's filter by calling @beta */
	allCallings: CallingTag[]
	/** What the hero carries, to give back */
	carried: (ItemSlot | null)[]
	/** The latest purchase the player may still undo, with the seconds left; none when there is none @beta */
	undo?: ShopUndo
}

/** What the panel shows of a hero */
export interface HeroDetails {
	level: number
	/** Set for the player's own heroes */
	xp?: { have: number; need: number; progress: number }
	points?: number
}

/** A hero in the row of portraits @beta */
export interface HeroPortrait {
	/** Unique id of the hero: the entity */
	id: number
	/** The hero's name as the player reads it */
	name: string
	/** Its face, by address of an image */
	portrait?: string
	/** The hero's level */
	level: number
	/** Whether it is alive; false while it waits to be brought back */
	alive: boolean
	/** Its health, for the bar under its portrait */
	health: number
	/** Its mana, for the bar under its portrait */
	mana: number
	/** Unspent points to put into its abilities */
	points: number
	/** 0..1 while being brought back */
	reviving?: number
	/** Seconds until it comes back by itself, while it waits to */
	respawnIn?: number
	/** Whether it is part of the selection now */
	selected: boolean
	/** F1, F2, ... */
	key: string
	/** Its callings, strongest first, for its tooltip (`HeroDef.callings`) @beta */
	callings?: CallingTag[]
}

/**
 * One of a hero's callings as the HUD shows it (`HeroDef.callings`, the game's `CallingDef`): its name, picture and
 * colour, and how strong the hero is in it, 1 to 3
 *
 * @beta
 */
export interface CallingTag {
	/** The calling's id: `vanguard` */
	id: string
	/** What it is called, in the game's words */
	name: string
	/** What it plays as, for its tooltip */
	description?: string
	/** Its picture: an address of an image, or a glyph's name (`registerGlyph`) */
	icon?: string
	/** Its colour, a CSS colour */
	color?: string
	/** How strong the hero is in it, 1 to 3 */
	strength: number
}

/** One stat of a unit, as the panel shows it @beta */
export interface StatLine {
	/** The stat's id, such as `attackDamage` */
	id: string
	/** The stat's name as the panel labels it */
	label: string
	/** The stat's value as shown, with its units: `12-14`, `1.5s` */
	value: string
	/** What the number means */
	hint: string
	/** Whether it is more or less than what the unit started with */
	change?: 'up' | 'down'
	/** Its name in short, for a grid: `AD`, `ARM` @beta */
	short?: string
	/** What it is about, which colours its number: `physical`, `magic`, `defense`, `resist` (a tone of the theme) @beta */
	tone?: string
}

/**
 * One of a unit's pools beside mana as the screen shows it (`UnitTypeDef.pools`, the resources pack): its name, how much
 * it holds of how much, and its colour
 *
 * @beta
 */
export interface PoolBar {
	/** The pool's id */
	id: string
	/** What it is called: its `name`, its id where it has none */
	name: string
	/** How much it holds now, a whole number */
	value: number
	/** How much it holds at most */
	max: number
	/** Its bar's colour, a CSS colour, where its definition gives one */
	color?: string
}

/** One of what is selected, as the panels show it @beta */
export interface SelectionItem {
	/** Unique id of the entity */
	id: number
	/** Of the type the command card is about */
	active: boolean
	/** The entity's unit type id */
	typeId: string
	/** The entity's name as the player reads it */
	name: string
	/** Its type's picture (`IconSet.units`) @beta */
	icon?: string
	/** The name of the player who owns it */
	ownerName: string
	/** CSS color of the owning player */
	color: string
	/** Whether it is the player's own */
	own: boolean
	/** Health it has now, in points */
	health: number
	/** Health it has at most, in points */
	maxHealth: number
	/** What its shields still hold */
	shield?: number
	/** What it is capable of, the stats that are worth a line */
	stats: StatLine[]
	/** Mana it has now, in points; none for a unit that has none */
	mana?: number
	/** Mana it has at most, in points; none for a unit that has none */
	maxMana?: number
	/** Its pools beside mana (`UnitTypeDef.pools`: energy, fury, heat…), in their order, as its mana is shown @beta */
	pools?: PoolBar[]
	/** The buffs it has now */
	buffs?: BuffInfo[]
	/** What the hero panel shows of it, when it is a hero */
	hero?: HeroDetails
	/** For units of the player that can carry things. Null for empty slots */
	inventory?: (ItemSlot | null)[]
	/** Names of what a unit of someone else carries */
	carries?: string[]
	/** 0..1 while under construction */
	construction?: number
	/** What is left of the time it lasts, for what is gone by itself after a while */
	lifetime?: { left: number; total: number }
	/** How much it carries of a resource, for a worker */
	carrying?: number
	/** What is left in it, for a mine or a tree */
	resource?: { amount: number; kind: ResourceId; name: string }
	/** Which resource it carries */
	carryingKind?: ResourceId
	/** The name of what it carries */
	carryingName?: string
	/** What it is training, building or researching, first in line first */
	queue?: QueueInfo[]
	/**
	 * What its queue's panel is headed, by what it does first: "Training", "Researching", "Upgrading to", "Reviving"
	 * (the HUD's words, without the item) @beta
	 */
	queueTitle?: string
	/** What it is doing now, in words: `Idle`, `Moving` */
	activity: string
}

/** A button of the command card @beta */
export interface CommandButton {
	/** The button's id: `attack`, `train:footman` */
	id: string
	/** The words on the button, as its tooltip and its name show them */
	label: string
	/** Its picture (`IconSet.commands`); the HUD draws its own where none is given */
	icon?: string
	/**
	 * Its key, as shown: the character the player's keyboard makes where the key is. To a game that makes or edits a
	 * button (`cardButtons`, `editCard`) it is the key as written: the letter it is on a QWERTY keyboard
	 */
	hotkey: string
	/** The keys that press it, by their place: the player's own for it, those of its action, or where its `hotkey` is */
	keys?: readonly Binding[]
	/** The action whose keys it has (`card.move`, `hero.ability.1`), where it has one: the player puts it elsewhere by that name */
	action?: string
	/** Position in the 4x3 card, left to right, top to bottom. -1 when the card had no room left for it */
	slot: number
	/** What the command does, in words, for its tooltip */
	description?: string
	/** What it costs the player to use it (`Cost`) */
	cost?: Cost
	/** Supply (food) it takes up */
	supply?: number
	/** Mana one use takes */
	mana?: number
	/** Why it cannot be used right now, in the words of the game: told when it is pressed all the same */
	refusal?: string
	/** How many a shop has left */
	stock?: number
	/** Uses left, of an ability with charges (`AbilityDef.charges`): the number in its corner */
	charges?: number
	/** Whether the button cannot be pressed now */
	disabled?: boolean
	/** Part of the cooldown that is still to go, 0..1 */
	cooldown?: number
	/** Pressed, and the simulation has not answered yet: over a network, a moment */
	pending?: boolean
	/** Whether units use it on their own. Undefined for what cannot be automated */
	autocast?: boolean
	/** Always on, not something to press */
	passive?: boolean
	/** The command is waiting for a target */
	active?: boolean
	/** An ability's button: which, whose and at what level, for its tooltip (see `client.abilityTip`) */
	ability?: { id: string; caster: number; level: number }
	/** What it trains or hires is a hero: its callings, strongest first, for the tooltip (`HeroDef.callings`) @beta */
	callings?: CallingTag[]
}

/**
 * An objective of the player, the way the HUD shows it: in words, with how far along it is (`QuestLog`)
 *
 * @beta
 */
export interface ObjectiveInfo {
	/** The objective's id (`ObjectiveDef.id`) */
	id: string
	/** The objective, in words */
	text: string
	/** Whether the mission cannot be won without it */
	required: boolean
	/** Where it stands: still `open`, `done` or `failed` */
	status: 'open' | 'done' | 'failed'
	/** 0..1, for the ones that count */
	progress?: number
	/** How many of how many, for the ones that count (`world.objectives.progress`): for a HUD that writes `3 / 8` and draws no bar */
	count?: { value: number; max: number }
	/** Why it failed, in words, for a failed one that says */
	reason?: string
	/** More about it, in words (`ObjectiveDef.detail`): shown under it as the player opens it */
	detail?: string
}

/**
 * A timer the rules show the player (`world.timers.show`), as the HUD counts it down: its words, and the seconds left
 *
 * @beta
 */
export interface TimerInfo {
	id: number
	label: string
	seconds: number
}

/** A cinematic playing, as the HUD shows it */
export interface CinematicInfo {
	/** Black bars above and below: as they are, none, or the ratio of the picture they leave (2.39) */
	letterbox: boolean | number
	/** The player may skip it (Esc) */
	skippable: boolean
}

/**
 * A choice a cinematic asks, as the HUD's menu shows it: the menu, and the way to pick an answer (a click)
 *
 * @beta
 */
export interface ChoiceShown extends ChoiceMenu {
	pick: (id: string) => void
}

/**
 * The line of dialog said to the player now, the way the dialog box shows it (see `DialogQueue`)
 *
 * @beta
 */
export interface LineInfo {
	/** Below 0 for a cinematic's line, the screen's own; the rules' id for theirs */
	id: number
	/** Who says it, by name as the player reads it */
	speaker: string
	/** Who says it, by the game's id (`'td.commander'`) */
	speakerId?: string
	/** The speaker's face, by address of an image */
	portrait?: string
	/** The speaker's face instead of a picture: someone's model, live (talking as the line is said) or still (`PortraitSpec`) */
	face?: PortraitSpec
	/** CSS color of the speaker's name */
	color?: string
	/** What is said, with its markup */
	text: string
	/** The tick it ends at, unless skipped: never (`Infinity`) for a cinematic's, which the cut's clock ends */
	endsAt: number
	/** It stays until it is moved on: Enter, or a click */
	waits?: boolean
	/** A cinematic's (the screen's own), or the rules' */
	from?: 'cut' | 'rules'
	/** The sound it is said in */
	voice?: string
	/** Where the box is across the screen (`DialogLine.side`) */
	side?: 'left' | 'right' | 'center'
	/** Characters a second it is typed at (`DialogLine.pace`) */
	pace?: number
	/** How it is said (`DialogLine.emotion`) */
	emotion?: string
	/** False: Enter and a click do not move it on */
	skippable?: boolean
	/** The box it is drawn in, over the dialog's (`DialogLine.ui`) */
	ui?: Own<DialogProps>
}

/** A control group, as its row shows it @beta */
export interface GroupInfo {
	/** The control group's number, such as 1 for the key `1` */
	number: number
	/** How many units are in it */
	count: number
	/** Type of the first unit in the group */
	name: string
	/** Its picture, when it has one */
	icon?: string
	/** Everything in it, like "Ranger, 4 Rifleman" */
	members: string
	/** The group is exactly what is selected */
	active: boolean
}

export interface ModeInfo {
	kind: 'normal' | 'target' | 'ability' | 'drop' | 'place'
	hint?: string
}

export interface UiMessage {
	id: number
	text: string
	/** `hint`: the rules' hint (`world.hint`), not shown where the player turned hints off */
	kind: 'error' | 'info' | 'hint'
	/** Seconds it is shown for */
	seconds: number
}

/**
 * A line of the message log (`client.ui.log()`): a message said on the screen, or a line of chat, with the tick of
 * the game it came at
 *
 * @beta
 */
export interface MessageLogLine {
	id: number
	text: string
	kind: 'error' | 'info' | 'hint' | 'chat'
	/** Who said it, and their colour (CSS), for chat */
	name?: string
	color?: string
	tick: number
}

/** Lines the message log keeps, the newest */
const LOG_LINES = 200

/**
 * The volumes the player set, 0..1: of everything (`master`) and of each bus (`ui.levels()`)
 *
 * @beta
 */
export type SoundLevels = Readonly<Record<Bus | 'master', number>>

const sameLevels = (a: SoundLevels, b: SoundLevels) =>
	Object.keys(a).length === Object.keys(b).length && (Object.keys(a) as (keyof SoundLevels)[]).every((bus) => a[bus] === b[bus])

/**
 * What draws the game, as a HUD tells of it (`ui.renderer()`): the renderer (`WebGPU`, `WebGL 2`), the graphics card,
 * and whether it is WebGPU (the stats window offers the other)
 *
 * @beta
 */
export interface HudRenderer {
	/** `WebGPU`, `WebGL 2` */
	name: string
	/** Who made the graphics card, and what it is */
	gpu: string
	/** Whether the renderer is WebGPU */
	webgpu: boolean
	/** Whether it is the only renderer the client draws with: no switch to another is offered (the renderer of our own) */
	only?: boolean
}

/** Time of day, in a game that has days @beta */
export interface ClockInfo {
	/** Like 18:30 */
	time: string
	/** Whether it is night now */
	night: boolean
	/** 0..1 of the way through the day or the night */
	progress: number
	/** What comes next, and in how many seconds of play: night at dusk, day at dawn @beta */
	next?: { phase: 'day' | 'night'; seconds: number }
}

/**
 * The selection by type, as the group panel's chips show it (`client.ui.subgroups()`): each type once, in the order
 * of the selection, with how many there are and whether the card is about it
 *
 * @beta
 */
export interface SubgroupInfo {
	/** The type's id */
	id: string
	/** The type's name as the player reads it */
	name: string
	/** How many of the type there are in the selection */
	count: number
	/** The card is about it: Tab moves on to the next */
	active: boolean
	/** The type's picture (`IconSet.units`) */
	icon?: string
	/** The first of it in the selection: what a pick of its chip makes the card about */
	first: number
}

/**
 * What the top bar says the game is: its name, and a line under it ("Campaign · Mission 3"). The view's
 * (`GameView.hud.title`), or what code set (`client.hud.setTitle`); the scene's name when neither
 *
 * @beta
 */
export interface HudTitle {
	/** The first line of the title */
	title: string
	/** The line under the title, such as `Campaign · Mission 3` */
	subtitle?: string
}

export interface StatsShown {
	fps: number
	/** Milliseconds to the simulation and back, where it runs elsewhere (`GameSession.ping`) */
	ping?: number
	tick: number
	entities: number
	speed: number
}

/**
 * A switch in the debug panel: a name, and a value to read and set
 *
 * @beta
 */
export interface DebugToggle {
	/** Unique id of the toggle */
	id: string
	/** Its label in the panel */
	label: string
	/** Reads whether it is on */
	get(): boolean
	/** Sets it on or off */
	set(value: boolean): void
}

/**
 * A number in the debug panel, set on a slider: its range, step and value
 *
 * @beta
 */
export interface DebugNumber {
	/** Unique id of the number */
	id: string
	/** Its label in the panel */
	label: string
	/** The least the number can be set to */
	min: number
	/** The most the number can be set to */
	max: number
	/** The size of a step of the slider */
	step: number
	/** Reads the number */
	get(): number
	/** Sets the number */
	set(value: number): void
}

/**
 * A button in the debug panel that does something once
 *
 * @beta
 */
export interface DebugAction {
	/** Unique id of the action */
	id: string
	/** Its label in the panel */
	label: string
	/** Does what the button does */
	run(): void
}

/**
 * One of a few, picked from a list in the debug panel: the formation of the player's orders, a scene's own
 *
 * @beta
 */
export interface DebugChoice {
	/** Unique id of the choice */
	id: string
	/** Its label in the panel */
	label: string
	/** What can be picked: each option's value and the words shown for it */
	options: { value: string; label: string }[]
	/** Reads the value of the option picked now */
	get(): string
	/** Sets the option picked, by its value */
	set(value: string): void
}

/**
 * Whether two values of the HUD's model say the same: plain data, compared by what is in it. The model is put
 * together anew every time, so the same content comes in new objects; compared this way it costs no garbage,
 * unlike turning both into text
 */
export function same(a: unknown, b: unknown): boolean {
	if (a === b) return true
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
	if (Array.isArray(a)) {
		if (!Array.isArray(b) || a.length !== b.length) return false
		for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false
		return true
	}
	if (Array.isArray(b)) return false
	let count = 0
	for (const key in a) {
		// a field left undefined is as good as one that is not there
		const value = (a as Record<string, unknown>)[key]
		if (value === undefined) continue
		if (!same(value, (b as Record<string, unknown>)[key])) return false
		count++
	}
	for (const key in b) if ((b as Record<string, unknown>)[key] !== undefined) count--
	return count === 0
}

/** Keeps what was shown last, and tells whether a new value says anything else */
const changed = () => {
	let last: unknown
	let first = true
	return (value: unknown) => {
		if (!first && same(value, last)) return false
		first = false
		last = value
		return true
	}
}

/**
 * How the connection to a server is (`client.ui.connection()`): `connected` (always, for a game played in the page),
 * `trying` to get it back (the how-manyth try, and when the next is), or `lost`, with why where the server said
 */
export type ConnectionState = { state: 'connected' } | { state: 'trying'; attempt: number; next?: number } | { state: 'lost'; reason?: string }

/**
 * What a feature describes for the HUD, a slot each (`ui.slot(name)`), written by its describer as the HUD updates
 * (`HudDescriber`: `ViewPack.describe`, `GameView.hud.describe`, `client.hud.describe`). The heroes' view
 * (`heroesViewPack`) fills `hero` (the panel of a hero selected alone), `heroes` (the player's, by their portraits) and
 * `shop` (the shop open); a game without it computes and draws none of them. A game adds a slot of its own by
 * declaration merging, and a part that reads it:
 *
 * ```ts
 * declare module '@v12-engine/client' {
 * 	interface HudModelSlots {
 * 		waves: { next: number; in: number } | null
 * 	}
 * }
 * ```
 *
 * @beta
 */
export interface HudModelSlots {
	/** The hero alone selected, for its panel; null where none is */
	hero: HeroPanelInfo | null
	/** The player's heroes, by portrait */
	heroes: HeroPortrait[]
	/** The shop that is open, for its window; null where none is */
	shop: ShopInfo | null
}

/**
 * Makes the HUD's model: the signals the client writes and the HUD's components read
 *
 * @beta
 */
export function createUi(): Ui {
	/** The timers that take a line of chat or a message off the screen: stopped with the screen, so none writes to a signal after it */
	const timers = new Set<ReturnType<typeof setTimeout>>()
	const later = (run: () => void, ms: number) => {
		const timer = setTimeout(() => {
			timers.delete(timer)
			run()
		}, ms)
		timers.add(timer)
	}
	const [resources, setResources] = createSignal<ResourceInfo>({
		amounts: [],
		upkept: [],
		supply: false,
		supplyUsed: 0,
		supplyCap: 0,
		supplies: [],
		upkeep: { tier: 0, name: '', income: 1 }
	})
	const [selection, setSelection] = createSignal<SelectionItem[]>([])
	const [commands, setCommands] = createSignal<CommandButton[]>([])
	const [mode, setMode] = createSignal<ModeInfo>({ kind: 'normal' })
	const [groups, setGroups] = createSignal<GroupInfo[]>([])
	const [subgroups, setSubgroups] = createSignal<SubgroupInfo[]>([])
	const [title, setTitle] = createSignal<HudTitle | null>(null)
	/** The slots the describers write (`HudModelSlots`), each a signal made as it is first read or written */
	const slots = new Map<string, { read: Accessor<unknown>; write: Setter<unknown>; changed: (value: unknown) => boolean }>()
	const [slotNames, setSlotNames] = createSignal<readonly string[]>([])
	const slotOf = (name: string) => {
		let kept = slots.get(name)
		if (!kept) {
			const [read, write] = createSignal<unknown>(undefined, { equals: false })
			slots.set(name, (kept = { read, write, changed: changed() }))
			setSlotNames([...slots.keys()])
		}
		return kept
	}
	const [legend, setLegend] = createSignal(false)
	/** Whether the debug panel is up (`client.hud.showDebug`) */
	const [debugOpen, setDebugOpen] = createSignal(false)
	/** The game's say over the minimap, as changed while the game runs (`client.hud.setMinimap`) */
	const [minimapLook, setMinimapLook] = createSignal<MinimapLook>({})
	/** What the selection's sheet and the hero's panel show as faces (`client.hud.setPortraits`) */
	const [portraits, setPortraits] = createSignal<HudPortraits>('live')
	/** How many portrait boxes of the HUD are up (the selection's sheet, the group's panel, the hero's): a speaker's face goes there */
	const [portraitBoxes, setPortraitBoxes] = createSignal(0)
	const [idleWorkers, setIdleWorkers] = createSignal(0)
	/*
	 * What the HUD's switches show, written where they are set (the controller's `setQuickCast`, `setFormation`,
	 * `hover`; the sounds' `setMuted`, `setLevel`): a key, a cinematic or a game's code that sets one shows at once
	 */
	const [quickCast, setQuickCast] = createSignal(false)
	const [formation, setFormation] = createSignal<string | undefined>(undefined)
	const [hovered, setHovered] = createSignal<string | undefined>(undefined)
	const [muted, setMuted] = createSignal(false)
	const [levels, setLevels] = createSignal<SoundLevels>(
		{ master: 1, music: 1, effects: 1, voice: 1, ambience: 1, interface: 1 },
		{ equals: sameLevels }
	)
	const [outcome, setOutcome] = createSignal<Outcome>('playing')
	/** Why the client stopped drawing the game (`GameClient.stopped`): its error screen shows it. Null while it plays */
	const [stopped, setStopped] = createSignal<ClientStop | null>(null)
	/** How the connection to a server is: connected, being tried again, or lost (`client.connection`) */
	const [connection, setConnection] = createSignal<ConnectionState>({ state: 'connected' })
	/** How many columns and rows the command card has (`client.cardSize`) */
	const [cardSize, setCardSize] = createSignal({ columns: 4, rows: 3 })
	/** The places of the HUD's layout (`client.hud.places`) */
	const [places, setPlaces] = createSignal<HudPlaces>({ ...HUD_PLACES })
	/** How the HUD's console is laid out (`client.hud.console`) */
	const [hudConsole, setHudConsole] = createSignal<HudConsole>('centered')
	const [messages, setMessages] = createSignal<UiMessage[]>([])
	/** What was said so far, the newest last (`MessageLogLine`), and whether its window is open */
	const [log, setLog] = createSignal<readonly MessageLogLine[]>([])
	const [logOpen, setLogOpen] = createSignal(false)
	let nextLogId = 1
	const [stats, setStats] = createSignal<StatsShown>({ fps: 0, tick: 0, entities: 0, speed: 1 })
	const [clock, setClock] = createSignal<ClockInfo | null>(null)
	const [game, setGame] = createSignal<GameInfo>({ lines: [], actions: [] })
	const [objectives, setObjectives] = createSignal<ObjectiveInfo[]>([])
	const [shownTimers, setShownTimers] = createSignal<TimerInfo[]>([])
	/** Whether the rules' hints are shown (the settings' Hints) */
	let hintsShown = true
	const [line, setLine] = createSignal<LineInfo | null>(null)
	const [choice, setChoice] = createSignal<ChoiceShown | null>(null)
	/** How the dialog box looks (`GameView.cinematics.dialog`, `client.setDialogLook`) */
	const [dialogLook, setDialogLook] = createSignal<DialogLook>({})
	/** What the player set of the dialog, over the look (`DialogPrefs`) */
	const [dialogPrefs, setDialogPrefs] = createSignal<DialogPrefs>({ textSpeed: 1 })
	const [debugVersion, setDebugVersion] = createSignal(0)
	const [cinematic, setCinematic] = createSignal<CinematicInfo | null>(null)
	/** How black the screen is, 0..1, and over how many seconds it got so (`client.fade`) */
	const [fade, setFade] = createSignal<{ opacity: number; seconds: number }>({ opacity: 0, seconds: 0 })
	const [hudHidden, setHudHidden] = createSignal(false)
	/** The parts of the HUD that stay while it is hidden (`PlayOptions.hud`); none when null */
	const [hudKept, setHudKept] = createSignal<ReadonlySet<string> | null>(null)
	/** The parts of the HUD the game hid while the game runs (`client.hud.hide`) */
	const [hiddenParts, setHiddenParts] = createSignal<ReadonlySet<string>>(new Set())
	/** What draws the game: set by the client once its engine is there */
	const [renderer, setRenderer] = createSignal<HudRenderer>({ name: '', gpu: '', webgpu: false })
	/** The size of the screen the game is on, in CSS pixels, and how much the player wants the HUD scaled over what fits it */
	const [viewport, setViewport] = createSignal({ width: 1600, height: 900 }, { equals: (a, b) => a.width === b.width && a.height === b.height })
	const [hudSize, setHudSize] = createSignal(1)
	/** Where the picture shows between the screen's bars, as shares of the screen (`ScreenBox`): the HUD lays out to it */
	const [screenBox, setScreenBox] = createSignal<ScreenBox>(WHOLE_SCREEN, {
		equals: (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
	})
	/** The parts the game added while the game runs (`client.hud.widgets.add`), after those of its view */
	const [addedParts, setAddedParts] = createSignal<readonly HudWidgetDef[]>([])
	/** The last lines of chat, until they are old */
	const [chatLines, setChatLines] = createSignal<readonly ChatLine[]>([])
	/** The line to type in is open, and to whom what is typed goes */
	const [chatOpen, setChatOpen] = createSignal<'allies' | 'all' | null>(null)
	/** Whether the selection is locked (see `controller.selectionLocked`) */
	const [selectionLocked, setSelectionLocked] = createSignal(false)
	let nextChatId = 1

	const resourcesChanged = changed()
	const selectionChanged = changed()
	const commandsChanged = changed()
	const modeChanged = changed()
	const groupsChanged = changed()
	const subgroupsChanged = changed()
	const titleChanged = changed()
	const gameChanged = changed()
	const objectivesChanged = changed()
	const timersChanged = changed()
	const clockChanged = changed()
	let nextMessageId = 1
	let currentMessages: UiMessage[] = []

	/** Every signal read once, as plain data (see `Ui.snapshot`) */
	const snapshot = () => ({
		resources: resources(),
		selection: selection(),
		commands: commands(),
		mode: mode(),
		groups: groups(),
		subgroups: subgroups(),
		title: title(),
		slots: Object.fromEntries(slotNames().map((name) => [name, slotOf(name).read()])) as Partial<HudModelSlots>,
		legend: legend(),
		debugOpen: debugOpen(),
		idleWorkers: idleWorkers(),
		quickCast: quickCast(),
		formation: formation(),
		muted: muted(),
		levels: levels(),
		outcome: outcome(),
		stopped: stopped(),
		connection: connection(),
		messages: messages(),
		stats: stats(),
		clock: clock(),
		game: game(),
		objectives: objectives(),
		line: line(),
		cinematic: cinematic(),
		fade: fade(),
		hudHidden: hudHidden(),
		hudKept: hudKept() && [...hudKept()!],
		hiddenParts: [...hiddenParts()],
		viewport: viewport(),
		hudSize: hudSize(),
		chatLines: chatLines(),
		chatOpen: chatOpen(),
		log: log(),
		logOpen: logOpen(),
		selectionLocked: selectionLocked()
	})

	return {
		/**
		 * Follows what a read of the state uses, from any code, with no Solid in it: `ui.watch(() => ui.selection().length,
		 * (count) => draw(count))`. Told when the value changes, not as it starts; gives back what stops it (see `watch`)
		 */
		watch,
		/**
		 * All of what the HUD shows, read once, as plain data: for a page that draws it in another framework or in plain
		 * elements, and to start from before following it with `watch`. Nothing in it is a signal or holds one
		 */
		snapshot,
		/**
		 * Runs what sets several of these, and has the screen take them together, once it is done: what shows the selection
		 * and its commands never sees one of now with the other of before
		 */
		batch,
		resources,
		selection,
		commands,
		mode,
		groups,
		/** The selection by type, for the group panel's chips (`SubgroupInfo`) @beta */
		subgroups,
		/** What the top bar says the game is (`HudTitle`): null where nothing says @beta */
		title,
		/**
		 * What a feature described for the HUD (`HudModelSlots`): the hero alone selected (`hero`), the player's heroes
		 * (`heroes`), the shop open (`shop`), a game's own. Undefined where nothing describes it. A signal
		 */
		slot<K extends keyof HudModelSlots>(name: K): HudModelSlots[K] | undefined {
			return slotOf(name).read() as HudModelSlots[K] | undefined
		},
		/** Writes a slot, as its describer does: what reads it hears only of a value that says something else */
		setSlot<K extends keyof HudModelSlots>(name: K, value: HudModelSlots[K] | undefined): void {
			const kept = slotOf(name)
			if (kept.changed(value)) kept.write(() => value)
		},
		/** Whether the list of shortcuts is up */
		legend,
		setLegend,
		/** Whether the debug panel is up */
		debugOpen,
		setDebugOpen,
		/** The game's say over the minimap now (`MinimapLook`) */
		minimapLook,
		setMinimapLook,
		/** What the selection's sheet and the hero's panel show as faces (`HudPortraits`) */
		portraits,
		setPortraits,
		/** How many portrait boxes of the HUD are up */
		portraitBoxes,
		setPortraitBoxes,
		idleWorkers,
		setIdleWorkers,
		/** Quick cast: a key casts at the pointer at once (`controller.setQuickCast`) */
		quickCast,
		setQuickCast,
		/** The formation the player's orders to a point take, by id; the rules' when undefined (`controller.setFormation`) */
		formation,
		setFormation,
		/** The id of the button the pointer is over (`controller.hover`) */
		hovered,
		setHovered,
		/** Whether all sound is off (`sounds.setMuted`) */
		muted,
		setMuted,
		/** The volumes the player set (`sounds.setLevel`) */
		levels,
		setLevels,
		outcome,
		stopped,
		setStopped,
		connection,
		setConnection,
		cardSize,
		setCardSize,
		places,
		setPlaces,
		hudConsole,
		setHudConsole,
		setOutcome,
		messages,
		stats,
		clock,
		/** What the game itself puts on the HUD */
		game,
		/** What the player is set to do, in a mission */
		objectives,
		/** The line of dialog said to the player now */
		line,
		setLine,
		/** The choice a cinematic asks now, with the way to pick (C3), or none */
		choice,
		setChoice,
		/** How the dialog box looks: the view's, and what code changed of it */
		dialogLook,
		setDialogLook,
		/** What the player set of the dialog: subtitles or not, how fast lines are typed (the settings) */
		dialogPrefs,
		setDialogPrefs,
		/** A cinematic playing: the HUD makes way for it */
		cinematic,
		setCinematic,
		/** The screen blacked out, as far as it is (see `GameClient.fade`) */
		fade,
		/** Where the picture shows between the screen's bars (`ScreenBox`): the skip hint and the HUD's kept parts lay out to it */
		screenBox,
		setScreenBox,
		setFade,
		/** The HUD is hidden (see `client.hideHud`): lines of dialog still show */
		hudHidden,
		setHudHidden,
		/** The parts that stay while the HUD is hidden, or null for none (see `PlayOptions.hud`) */
		hudKept,
		setHudKept,
		hiddenParts,
		/** What draws the game: the renderer, the graphics card (`HudRenderer`) */
		renderer,
		setRenderer,
		viewport,
		setViewport,
		hudSize,
		setHudSize,
		setHiddenParts,
		addedParts,
		setAddedParts,
		chatLines,
		chatOpen,
		selectionLocked,
		setSelectionLocked,
		setChatOpen,
		/** What was said so far on the screen and in the chat, the newest last @beta */
		log,
		/** Whether the window of the log is up @beta */
		logOpen,
		setLogOpen,
		/** Puts a line in the log, as the client does with every message and line of chat: a game's own too @beta */
		pushLog(entry: Omit<MessageLogLine, 'id' | 'tick'> & { tick?: number }) {
			setLog((lines) => [...lines.slice(-(LOG_LINES - 1)), { ...entry, tick: entry.tick ?? untrack(stats).tick, id: nextLogId++ }])
		},
		/** A line of chat for the screen, for a while */
		pushChat(line: Omit<ChatLine, 'id'>) {
			this.pushLog({ text: line.text, kind: 'chat', name: line.name, color: line.color })
			const shown = { ...line, id: nextChatId++ }
			setChatLines((lines) => [...lines.slice(-(CHAT_LINES - 1)), shown])
			later(() => setChatLines((lines) => lines.filter((other) => other !== shown)), CHAT_SECONDS * 1000)
		},
		/**
		 * What says something in the middle of the screen goes through first, where the game has a say (`GameView.hud.onMessage`):
		 * other words, or `null` for none
		 */
		filterMessage: undefined as ((text: string, kind: UiMessage['kind']) => string | null | undefined) | undefined,
		/** Bumped when a debug toggle changes, so the panel re-reads them */
		debugVersion,

		setResources: (value: ResourceInfo) => resourcesChanged(value) && setResources(value),
		setSelection: (value: SelectionItem[]) => selectionChanged(value) && setSelection(value),
		setCommands: (value: CommandButton[]) => commandsChanged(value) && setCommands(value),
		setMode: (value: ModeInfo) => modeChanged(value) && setMode(value),
		setGroups: (value: GroupInfo[]) => groupsChanged(value) && setGroups(value),
		setSubgroups: (value: SubgroupInfo[]) => subgroupsChanged(value) && setSubgroups(value),
		setTitle: (value: HudTitle | null) => titleChanged(value) && setTitle(value),
		setStats,
		setClock: (value: ClockInfo | null) => clockChanged(value) && setClock(value),
		setGame: (value: GameInfo) => gameChanged(value) && setGame(value),
		setObjectives: (value: ObjectiveInfo[]) => objectivesChanged(value) && setObjectives(value),
		timers: shownTimers,
		setTimers: (value: TimerInfo[]) => timersChanged(value) && setShownTimers(value),
		hints: () => hintsShown,
		setHints: (shown: boolean) => void (hintsShown = shown),
		touchDebug: () => setDebugVersion((v) => v + 1),

		/** Says something in the middle of the screen for a while: `seconds` when that is not the usual few */
		pushMessage(text: string, kind: UiMessage['kind'] = 'error', seconds = 3.5) {
			if (kind === 'hint' && !hintsShown) return
			const decided = this.filterMessage?.(text, kind)
			if (decided === null) return
			const message = { id: nextMessageId++, text: decided ?? text, kind, seconds }
			this.pushLog({ text: message.text, kind })
			currentMessages = [...currentMessages.slice(-3), message]
			setMessages(currentMessages)
			later(() => {
				currentMessages = currentMessages.filter((m) => m !== message)
				setMessages(currentMessages)
			}, seconds * 1000)
		},
		/** Stops what is waiting to take a line of chat or a message off the screen */
		dispose() {
			for (const timer of timers) clearTimeout(timer)
			timers.clear()
		}
	}
}

/** The HUD's model: what it shows, in signals, the client writes and components read (`client.ui`) @beta */
export interface Ui {
	/**
	 * Follows what a read of the state uses, from any code, with no Solid in it: `ui.watch(() => ui.selection().length,
	 * (count) => draw(count))`. Told when the value changes, not as it starts; gives back what stops it (see `watch`)
	 */
	watch: <T>(read: () => T, listener: (value: T) => void, options?: { immediate?: boolean }) => () => void
	/**
	 * All of what the HUD shows, read once, as plain data: for a page that draws it in another framework or in plain
	 * elements, and to start from before following it with `watch`. Nothing in it is a signal or holds one
	 */
	snapshot: () => {
		resources: ResourceInfo
		selection: SelectionItem[]
		commands: CommandButton[]
		mode: ModeInfo
		groups: GroupInfo[]
		subgroups: SubgroupInfo[]
		title: HudTitle | null
		slots: Partial<HudModelSlots>
		legend: boolean
		debugOpen: boolean
		idleWorkers: number
		quickCast: boolean
		formation: string | undefined
		muted: boolean
		levels: Readonly<Record<Bus | 'master', number>>
		outcome: Outcome
		stopped: ClientStop | null
		connection: ConnectionState
		messages: UiMessage[]
		stats: StatsShown
		clock: ClockInfo | null
		game: GameInfo
		objectives: ObjectiveInfo[]
		line: LineInfo | null
		cinematic: CinematicInfo | null
		fade: { opacity: number; seconds: number }
		hudHidden: boolean
		hudKept: string[] | null
		hiddenParts: string[]
		viewport: { width: number; height: number }
		hudSize: number
		chatLines: readonly ChatLine[]
		chatOpen: 'allies' | 'all' | null
		log: readonly MessageLogLine[]
		logOpen: boolean
		selectionLocked: boolean
	}
	/**
	 * Runs what sets several of these, and has the screen take them together, once it is done: what shows the selection
	 * and its commands never sees one of now with the other of before
	 */
	batch: <T>(fn: Accessor<T>) => T
	/** The amounts of the game's resources and its supply, for the top bar */
	resources: Accessor<ResourceInfo>
	/** What is selected, each unit once */
	selection: Accessor<SelectionItem[]>
	/** The buttons of the command card */
	commands: Accessor<CommandButton[]>
	/** What the pointer is doing: normal, aiming an ability, placing a building */
	mode: Accessor<ModeInfo>
	/** The control groups the player made, for the row of groups */
	groups: Accessor<GroupInfo[]>
	/** The selection by type, for the group panel's chips (`SubgroupInfo`) @beta */
	subgroups: Accessor<SubgroupInfo[]>
	/** What the top bar says the game is (`HudTitle`): null where nothing says @beta */
	title: Accessor<HudTitle | null>
	/**
	 * What a feature described for the HUD (`HudModelSlots`): the hero alone selected (`hero`), the player's heroes
	 * (`heroes`), the shop open (`shop`), a game's own. Undefined where nothing describes it. A signal
	 */
	slot<K extends keyof HudModelSlots>(name: K): HudModelSlots[K] | undefined
	/** Writes a slot, as its describer does: what reads it hears only of a value that says something else */
	setSlot<K extends keyof HudModelSlots>(name: K, value: HudModelSlots[K] | undefined): void
	/** Whether the list of shortcuts is up */
	legend: Accessor<boolean>
	/** Shows or hides the list of shortcuts */
	setLegend: Setter<boolean>
	/** Whether the debug panel is up */
	debugOpen: Accessor<boolean>
	/** Opens or closes the debug panel */
	setDebugOpen: Setter<boolean>
	/** The game's say over the minimap now (`MinimapLook`) */
	minimapLook: Accessor<MinimapLook>
	/** Sets the game's say over the minimap */
	setMinimapLook: Setter<MinimapLook>
	/** What the selection's sheet and the hero's panel show as faces (`HudPortraits`) */
	portraits: Accessor<HudPortraits>
	/** Sets what the selection's sheet and the hero's panel show as faces */
	setPortraits: Setter<HudPortraits>
	/** How many portrait boxes of the HUD are up (the selection's sheet, the group's panel, the hero's): a line's speaker talks there (`DialogLook.portraitIn`) */
	portraitBoxes: Accessor<number>
	/** Sets how many portrait boxes of the HUD are up: a box counts itself up as it mounts, down as it goes */
	setPortraitBoxes: Setter<number>
	/** How many of the player's workers are idle */
	idleWorkers: Accessor<number>
	/** Sets how many of the player's workers are idle */
	setIdleWorkers: Setter<number>
	/** Quick cast: a key casts at the pointer at once (`controller.setQuickCast`) */
	quickCast: Accessor<boolean>
	/** Sets quick cast, so a key casts at the pointer at once */
	setQuickCast: Setter<boolean>
	/** The formation the player's orders to a point take, by id; the rules' when undefined (`controller.setFormation`) */
	formation: Accessor<string | undefined>
	/** Sets the formation the player's orders to a point take, by id; undefined for the rules' own */
	setFormation: Setter<string | undefined>
	/** The id of the button the pointer is over (`controller.hover`) */
	hovered: Accessor<string | undefined>
	/** Sets the id of the button the pointer is over, or undefined for none */
	setHovered: Setter<string | undefined>
	/** Whether all sound is off (`sounds.setMuted`) */
	muted: Accessor<boolean>
	/** Sets whether all sound is off */
	setMuted: Setter<boolean>
	/** The volumes the player set (`sounds.setLevel`) */
	levels: Accessor<Readonly<Record<Bus | 'master', number>>>
	/** Sets the volumes the player set, of everything and of each bus */
	setLevels: Setter<Readonly<Record<Bus | 'master', number>>>
	/** How the game ended for the player: `playing`, won or lost */
	outcome: Accessor<Outcome>
	/** Why the client stopped drawing the game, with the report of what went wrong; null while it runs */
	stopped: Accessor<ClientStop | null>
	/** Sets why the client stopped drawing the game, or null */
	setStopped: Setter<ClientStop | null>
	/** How the connection to the server is: `connected`, `trying` or `lost` */
	connection: Accessor<ConnectionState>
	/** Sets how the connection to the server is */
	setConnection: Setter<ConnectionState>
	/** How many columns and rows the command card has */
	cardSize: Accessor<{ columns: number; rows: number }>
	/** Sets how many columns and rows the command card has */
	setCardSize: Setter<{ columns: number; rows: number }>
	/** The places of the HUD's layout, in the HUD's pixels (`HudPlaces`) */
	places: Accessor<HudPlaces>
	/** Sets the places of the HUD's layout */
	setPlaces: Setter<HudPlaces>
	/** How the HUD's console is laid out (`HudConsole`): centred, or in the corners */
	hudConsole: Accessor<HudConsole>
	/** Sets how the HUD's console is laid out */
	setHudConsole: Setter<HudConsole>
	/** Sets how the game ended for the player */
	setOutcome: Setter<Outcome>
	/** The messages said on the screen now, for a while each */
	messages: Accessor<UiMessage[]>
	/** What the stats window shows: frames a second, ping, tick, entities and game speed */
	stats: Accessor<StatsShown>
	/** The time of day, for a game that has days; null where there is none */
	clock: Accessor<ClockInfo | null>
	/** What the game itself puts on the HUD */
	game: Accessor<GameInfo>
	/** What the player is set to do, in a mission */
	objectives: Accessor<ObjectiveInfo[]>
	/** The line of dialog said to the player now */
	line: Accessor<LineInfo | null>
	/** Sets the line of dialog said to the player now, or null for none */
	setLine: Setter<LineInfo | null>
	/** The choice a cinematic asks now, with the way to pick (C3), or none */
	choice: Accessor<ChoiceShown | null>
	/** Sets the choice a cinematic asks, or null for none */
	setChoice: Setter<ChoiceShown | null>
	/** How the dialog box looks: the view's, and what code changed of it */
	dialogLook: Accessor<DialogLook>
	/** Sets how the dialog box looks */
	setDialogLook: Setter<DialogLook>
	/** What the player set of the dialog: subtitles or not, how fast lines are typed (the settings) */
	dialogPrefs: Accessor<DialogPrefs>
	/** Sets what the player set of the dialog: subtitles, how fast lines are typed */
	setDialogPrefs: Setter<DialogPrefs>
	/** A cinematic playing: the HUD makes way for it */
	cinematic: Accessor<CinematicInfo | null>
	/** Sets the cinematic that is playing, or null for none */
	setCinematic: Setter<CinematicInfo | null>
	/** The screen blacked out, as far as it is (see `GameClient.fade`) */
	fade: Accessor<{ opacity: number; seconds: number }>
	/** Where the picture shows between the screen's bars (`ScreenBox`): the skip hint and the HUD's kept parts lay out to it */
	screenBox: Accessor<ScreenBox>
	/** Sets where the picture shows between the screen's bars */
	setScreenBox: Setter<ScreenBox>
	/** Sets how far the screen is blacked out and over how many seconds it gets there */
	setFade: Setter<{ opacity: number; seconds: number }>
	/** The HUD is hidden (see `client.hideHud`): lines of dialog still show */
	hudHidden: Accessor<boolean>
	/** Sets whether the HUD is hidden */
	setHudHidden: Setter<boolean>
	/** The parts that stay while the HUD is hidden, or null for none (see `PlayOptions.hud`) */
	hudKept: Accessor<ReadonlySet<string> | null>
	/** Sets which parts stay while the HUD is hidden, or null for none */
	setHudKept: Setter<ReadonlySet<string> | null>
	/** The ids of the HUD's parts the game hid */
	hiddenParts: Accessor<ReadonlySet<string>>
	/** What draws the game: the renderer, the graphics card (`HudRenderer`) */
	renderer: Accessor<HudRenderer>
	/** Sets what draws the game: the renderer and the graphics card */
	setRenderer: Setter<HudRenderer>
	/** Where the HUD is laid out, in CSS pixels: the view's width and height */
	viewport: Accessor<{ width: number; height: number }>
	/** Sets the HUD's viewport, the view's size in CSS pixels */
	setViewport: Setter<{ width: number; height: number }>
	/** How big the HUD is drawn, times its usual size: 1 as it is (the setting `HUD size`, 0.5 to 2) */
	hudSize: Accessor<number>
	/** Sets how big the HUD is drawn */
	setHudSize: Setter<number>
	/** Sets the ids of the HUD's parts the game hid */
	setHiddenParts: Setter<ReadonlySet<string>>
	/** The parts the game added to the HUD, besides its own */
	addedParts: Accessor<readonly HudWidgetDef[]>
	/** Sets the parts the game added to the HUD */
	setAddedParts: Setter<readonly HudWidgetDef[]>
	/** The lines of chat on the screen now, for a while each */
	chatLines: Accessor<readonly ChatLine[]>
	/** Which chat the player is typing in, `allies` or `all`; null while none is open */
	chatOpen: Accessor<'allies' | 'all' | null>
	/** Whether the selection is locked, so a click does not change it */
	selectionLocked: Accessor<boolean>
	/** Sets whether the selection is locked */
	setSelectionLocked: Setter<boolean>
	/** Sets which chat is being typed in, or null for none */
	setChatOpen: Setter<'allies' | 'all' | null>
	/** What was said so far on the screen and in the chat, the newest last @beta */
	log: Accessor<readonly MessageLogLine[]>
	/** Whether the window of the log is up @beta */
	logOpen: Accessor<boolean>
	/** Sets whether the window of the log is up */
	setLogOpen: Setter<boolean>
	/** Puts a line in the log, as the client does with every message and line of chat: a game's own too @beta */
	pushLog(entry: Omit<MessageLogLine, 'id' | 'tick'> & { tick?: number }): void
	/** A line of chat for the screen, for a while */
	pushChat(line: Omit<ChatLine, 'id'>): void
	/**
	 * What says something in the middle of the screen goes through first, where the game has a say (`GameView.hud.onMessage`):
	 * other words, or `null` for none
	 */
	filterMessage: ((text: string, kind: UiMessage['kind']) => string | null | undefined) | undefined
	/** Bumped when a debug toggle changes, so the panel re-reads them */
	debugVersion: Accessor<number>
	/** Sets the resources, giving back false where they say what they said before */
	setResources: (value: ResourceInfo) => false | ResourceInfo
	/** Sets what is selected, giving back false where it says what it said before */
	setSelection: (value: SelectionItem[]) => false | SelectionItem[]
	/** Sets the command card's buttons, giving back false where they say what they said before */
	setCommands: (value: CommandButton[]) => false | CommandButton[]
	/** Sets what the pointer is doing, giving back false where it says what it said before */
	setMode: (value: ModeInfo) => false | ModeInfo
	/** Sets the control groups, giving back false where they say what they said before */
	setGroups: (value: GroupInfo[]) => false | GroupInfo[]
	/** Sets the selection by type, giving back false where it says what it said before */
	setSubgroups: (value: SubgroupInfo[]) => false | SubgroupInfo[]
	/** Sets what the top bar says the game is, giving back false where it says what it said before */
	setTitle: (value: HudTitle | null) => false | HudTitle | null
	/** Sets what the stats window shows */
	setStats: Setter<StatsShown>
	/** Sets the time of day, giving back false where it says what it said before */
	setClock: (value: ClockInfo | null) => false | ClockInfo | null
	/** Sets what the game itself puts on the HUD, giving back false where it says what it said before */
	setGame: (value: GameInfo) => false | GameInfo
	/** Sets the player's objectives, giving back false where they say what they said before */
	setObjectives: (value: ObjectiveInfo[]) => false | ObjectiveInfo[]
	/** The timers the rules show the player, counted down (`world.timers.show`) */
	timers: Accessor<TimerInfo[]>
	/** Sets the timers the rules show, giving back false where they say what they said before */
	setTimers: (value: TimerInfo[]) => false | TimerInfo[]
	/** Whether the rules' hints are shown (the settings' Hints), and showing them or not */
	hints(): boolean
	/** Sets whether the rules' hints are shown */
	setHints(shown: boolean): void
	/** Bumps the counter `debugVersion` reads, so the debug panel reads its toggles again, and gives the new count */
	touchDebug: () => number
	/** Says something in the middle of the screen for a while: `seconds` when that is not the usual few */
	pushMessage(text: string, kind?: UiMessage['kind'], seconds?: number): void
	/** Stops what is waiting to take a line of chat or a message off the screen */
	dispose(): void
}

/** A line of chat on the screen (see the engine's `chat`) */
export interface ChatLine {
	id: number
	/** Who said it, and their colour (CSS) */
	name: string
	color: string
	text: string
	/** To their side, to everyone, or to who watches alone (one who watches said it) */
	to: ChatAudience
	/** A spot of the map it is about (a ping's): a click on the line looks there */
	at?: { x: number; z: number }
}

/** Lines of chat shown at most, and for how many seconds each */
const CHAT_LINES = 8
const CHAT_SECONDS = 15
