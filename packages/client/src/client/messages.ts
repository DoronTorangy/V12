import type { EngineMessages, Message, MessageParams, Registry } from '@v12-engine/engine'
import { formatWords } from './formatWords'
import clientTable from './messages.en.json'

/**
 * Who a message is put in words for: the player at this screen. Their race (`raceOf`) where the game has races, so
 * that a message is said as that race would say it (an undead player is told to raise a bone spire, not a farm)
 *
 * @beta
 */
export interface MessageViewer {
	/** The race they play (`raceOf`), left out in a game without races */
	race?: string
	/** The language they read, by id (`client.words.language()`): for words in code that say it in each @beta */
	language?: string
}

/**
 * The words for a message (see `Message` in the engine): text where `{param}` stands for a param, or a function
 * for anything more, like turning ids into names. The registry is the game's, to look names up in, and the viewer
 * is who reads them (their race)
 *
 * @beta
 */
export type MessageWords = string | ((params: MessageParams, registry: Registry, viewer: MessageViewer) => string)

const resourceName = (registry: Registry, id: unknown) => registry.resource(String(id))?.name.toLowerCase() ?? String(id)

const unitNames = (registry: Registry, ids: unknown) =>
	(Array.isArray(ids) ? ids : []).map((id: string) => (registry.units.has(id) ? registry.unit(id).name : id)).join(' and ')

/**
 * English for everything the engine says. A game's view can put other words in place of any of these (`GameView.hud.messages`)
 *
 * @beta
 */
export const engineWords: Record<keyof EngineMessages, MessageWords> = {
	notEnough: (params, registry) => `Not enough ${resourceName(registry, params.resource)}`,
	unknownPrefab: (params) => `No prefab is called ${params.prefab}`,
	requires: (params, registry) => `Requires ${unitNames(registry, params.units)}`,
	queueFull: 'The queue is full',
	alreadyHaveHero: 'You already have this hero',
	tooManyHeroes: 'You cannot have more heroes',
	supplyBlocked: (params, registry) => `Not enough ${poolName(registry, params.pool)}`,
	supplyLimit: (params, registry) => (params.pool ? `${capitalised(poolName(registry, params.pool))} limit reached` : 'Supply limit reached'),
	alreadyResearching: 'Already being researched',
	researchDone: (params, registry) => `Research complete: ${registry.upgrade(String(params.upgrade)).name}`,
	heroLevel: (params, registry) => `${unitNames(registry, [params.unit])} reached level ${params.level}`,
	defeated: 'You have been defeated',
	surrendered: ({ player }) => `${player} gave up`,
	noPausesLeft: 'You have no pauses left',
	cannotBuildThere: 'Cannot build there',
	tooManyBuildings: 'There is no room on the map for more buildings',
	cannotReachSite: 'Cannot reach the building site',
	cannotReach: 'Cannot get into range',
	nowhereToReturn: (params, registry) => `There is nowhere to return ${resourceName(registry, params.resource)} to`,
	cannotGather: (params, registry) => `Cannot gather ${resourceName(registry, params.resource)}`,
	buildOnResource: (params, registry) => `Must be built on ${resourceName(registry, params.resource)}`,
	inventoryFull: 'Inventory is full',
	theirInventoryFull: 'Their inventory is full',
	groupLimit: ({ group, limit }) => (Number(limit) === 1 ? `You can carry only one of the ${group}` : `You can carry only ${limit} of the ${group}`),
	theirGroupLimit: ({ group, limit }) => (Number(limit) === 1 ? `They can carry only one of the ${group}` : `They can carry only ${limit} of the ${group}`),
	outOfStock: 'Out of stock',
	heroAtShop: 'A hero with room to carry it has to be at the shop',
	unitAtShop: 'One of your units has to be there to hire',
	alreadyHired: 'You have that hero already',
	noShopNear: 'There is no shop close enough',
	nothingToUndo: 'There is nothing to undo',
	cannotDoThat: 'Cannot do that',
	notReady: 'Not ready yet',
	noCharges: 'No charges left',
	tooManyPings: 'You cannot ping that often',
	targetSpellImmune: 'That target is immune to spells',
	tooManyLines: 'You are saying too much too quickly',
	tooManyCommands: 'You are giving orders too quickly',
	notAnAlly: 'Only allies can be given resources',
	sent: (params, registry) => `You gave ${params.player} ${params.amount} ${resourceName(registry, params.resource)}`,
	received: (params, registry) => `${params.player} gave you ${params.amount} ${resourceName(registry, params.resource)}`,
	exchanged: (params, registry) =>
		`You traded ${params.amount} ${resourceName(registry, params.resource)} for ${params.received} ${resourceName(registry, params.for)}`,
	dataRefused: ({ why }) => `That cannot be changed: ${why}`,
	notEnoughMana: 'Not enough mana',
	notEnoughHealth: 'Not enough health',
	noBuyback: 'That hero cannot be bought back',
	buybackNotReady: ({ seconds }) => `Buyback is ready again in ${seconds} seconds`,
	silenced: 'Silenced',
	grounded: 'Grounded',
	noMark: 'Nothing is marked',
	cannotTargetThat: 'Cannot be used on that',
	cannotTargetFriends: 'Cannot be used on friends',
	cannotTargetSelf: 'Cannot be used on itself',
	cannotTargetAir: 'Cannot be used on what flies',
	mustTargetAir: 'Must target something that flies',
	mustTargetHero: 'Must target a hero',
	cannotTargetHero: 'Cannot target a hero'
}

/**
 * The client's own words, in English, by key: what it says of its own (a hint, the buttons of the command card, why a
 * save is not one to load), the HUD's words (`hud.idle`) and the words of its screens (`ui.…`). A table of its own,
 * `messages.en.json`, in the shape of a language's (`MessagesFile`): a language of a game's has words for any of them
 *
 * @beta
 */
export const CLIENT_WORDS: Readonly<Record<string, string>> = clientTable.messages

/**
 * What a message says: in the game's own words when its view has some for the key, else in the engine's, else the
 * client's (`CLIENT_WORDS`). A key nobody has words for is shown as it is, so a mod that gives plain text as a reason
 * is still understood, and what a game or a map writes as plain text is its own key. `viewer` is who reads: their race
 * goes to the words that are functions. Words that are text are put in with `formatWords` (`{param}`, plurals, names),
 * the view's in `locale` (its language, English when left out), the client's in English
 *
 * @beta
 */
export function wordsFor(
	message: Message,
	registry: Registry,
	own?: Record<string, MessageWords>,
	viewer: MessageViewer = {},
	locale?: string
): string {
	const params = message.params ?? {}
	const words: MessageWords | undefined = own?.[message.key] ?? engineWords[message.key as keyof EngineMessages]
	if (typeof words === 'function') return words(params, registry, viewer)
	if (words !== undefined) return formatWords(words, params, { registry, locale })
	const client = CLIENT_WORDS[message.key]
	return client === undefined ? message.key : formatWords(client, params, { registry })
}

/**
 * A view's words with each race's own laid in (`RaceLook.messages`, campaign plan RC5): a word a race says otherwise
 * is that race's for a viewer who plays it, the view's (or the client's) for anyone else. The view's as they are where
 * no race says any. What the client gives its HUD, for a game's own code that says a message as the player sees it
 *
 * @beta
 */
export function withRaceWords(
	own: Record<string, MessageWords> | undefined,
	races: Readonly<Record<string, { messages?: Record<string, MessageWords> }>> | undefined
): Record<string, MessageWords> | undefined {
	const keys = new Set(Object.values(races ?? {}).flatMap((look) => Object.keys(look.messages ?? {})))
	if (!keys.size) return own
	const out: Record<string, MessageWords> = { ...own }
	for (const key of keys)
		out[key] = (params, registry, viewer) => {
			const raced = viewer.race !== undefined ? races?.[viewer.race]?.messages?.[key] : undefined
			const words = raced ?? own?.[key]
			return wordsFor({ key, params }, registry, words === undefined ? undefined : { [key]: words }, viewer)
		}
	return out
}

/** What a pool of supply is called: `supply`, or one of the game's own by its name (`RuleSettings.supply.pools`) */
function poolName(registry: Registry, pool: unknown): string {
	return typeof pool === 'string' ? (registry.settings.supply.pools?.[pool]?.name ?? pool) : 'supply'
}

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
