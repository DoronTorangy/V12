/**
 * What is told of an item, wherever it is told (the shop, the client's armory): what it gives as lines to be read at a glance, what only it does, what it is made
 * of with what is there already, and what is made of it
 */
import { priceOf, type Registry } from '@v12-engine/engine'
import { For, type JSX, Show } from 'solid-js'
import { itemAbilities, items, wordsOf } from '../items'
import { HELPER, isManaless, shareOfStat, type Trade, tradeOf } from '../trades'
import { itemIcon } from './icons'
import { nameOf } from './told'
import './item.css'

export type Item = (typeof items)[number]
const byId = new Map(items.map((item) => [item.id, item]))
export const itemOf = (id: string): Item => byId.get(id)!
export const goldOf = (id: string): number => itemOf(id).cost?.gold ?? 0
/** What is made of it */
export const madeOf = (id: string): Item[] => items.filter((item) => item.from?.includes(id))

/** What it comes to for who carries these, and what of them goes into it: the engine's own sum, without a game around it */
export const priceFor = (id: string, carried: readonly string[]) => priceOf(shelf, id, carried)
const shelf = { currency: 'gold', item: itemOf, items: { find: (id: string) => byId.get(id) } } as unknown as Registry

/** (a half of an odd one is told as it is: 7.5%) */
const short = (much: number) => Math.round(much * 10) / 10
const percent = (share: number) => `${short(share * 100)}%`
/** What it gives, of what, and what it would be to who makes all of it, where the hero does not */
type Line = [much: string, of: string, whole?: string]
/** In the order they are read. (What is not here the item says in its own words: it does more than add a number) */
const GIVES: Record<string, (much: number) => Line> = {
	attackDamage: (much) => [`+${short(much)}`, 'attack'],
	abilityPower: (much) => [`+${short(much)}`, 'magic power'],
	critChance: (much) => [percent(much), 'chance to hit twice as hard'],
	lifeSteal: (much) => [percent(much), 'of your attacks heals you'],
	health: (much) => [`+${much}`, 'health'],
	armor: (much) => [`+${much}`, 'armor'],
	magicResist: (much) => [`+${much}`, 'magic resist'],
	mana: (much) => [`+${much}`, 'mana'],
	manaRegen: (much) => [`+${much}`, 'mana a second'],
	// (haste is how much oftener, a player asks how much sooner)
	abilityHaste: (much) => [`${Math.round((much / (100 + much)) * 100)}%`, 'sooner: abilities'],
	moveSpeed: (much) => [`+${much}`, 'speed'],
	tenacity: (much) => [percent(much), 'shorter: holds on you']
}
const SHARES: Record<string, (much: number) => Line> = {
	attackSpeed: (much) => [`+${percent(much)}`, 'attack speed'],
	abilityPower: (much) => [`+${percent(much)}`, 'of all your magic power']
}
/** What an item gives, to a hero where one is named */
export function givesOf({ bonus }: Item, hero?: string): Line[] {
	const lines = (of: typeof GIVES, much: object = {}) =>
		Object.entries(of).flatMap(([id, line]): Line[] => {
			if (!(id in much)) return []
			const whole = (much as Record<string, number>)[id]
			const share = shareOfStat(hero, id)
			const [told, what] = line(whole * share)
			return [share === 1 ? [told, what] : [told, what, line(whole)[0]]]
		})
	return [...lines(GIVES, bonus?.stats), ...lines(SHARES, bonus?.percent)]
}

const CALLED: Record<Trade, string> = {
	fighter: 'a fighter',
	marksman: 'a marksman',
	assassin: 'an assassin',
	mage: 'a mage',
	tank: 'a tank',
	support: 'a support'
}
/** Why the numbers are another hero's own, in a line: who they are. Nothing where they are what the item says */
export function whyFor(item: Item, hero?: string): string | undefined {
	const trade = tradeOf(hero)
	if (!hero || !trade) return undefined
	const who = `${nameOf(hero)} is ${CALLED[trade]}`
	if (trade === 'support' && item.tags?.includes('team')) {
		const { healShieldPower = 0, abilityHaste = 0 } = HELPER.stats!
		return `${who}: with this, heals and shields ${percent(healShieldPower)} stronger and abilities ${Math.round(abilityHaste)}% sooner`
	}
	if (isManaless(hero) && item.bonus?.stats?.mana) return `${nameOf(hero)} has no mana, and no use for what it gives of it`
	if (!givesOf(item, hero).some(([, , whole]) => whole)) return undefined
	return {
		support: `${who}, and makes half of what an item gives to attack`,
		mage: `${who}, and makes half of what an item gives to attack`,
		tank: `${who}, and makes seven tenths of what an item gives to attack or to magic`
	}[trade as 'support' | 'mage' | 'tank']
}

/** What it does beside that: always, and when its button is pressed (and then how long until again) */
export function doesOf(item: Item, hero?: string): { always?: string; use?: string; again?: number } {
	// (an item says its numbers first, and what only it does after them)
	const words = wordsOf(item.id, hero)
	const after = words.slice((words.indexOf('. ') + 1 || Infinity) + 1)
	const says = after || (item.passive || item.ability || !givesOf(item).length ? words : '')
	if (!item.ability) return says ? { always: says } : {}
	const again = Number(itemAbilities.find(({ id }) => id === item.ability)?.cooldown ?? 0)
	const [always, use] = says.includes('Use: ') ? says.split('Use: ') : ['', says]
	return {
		...(always && { always: always.trim() }),
		use: use[0].toUpperCase() + use.slice(1),
		...(again > 5 && { again })
	}
}

export const Gold = (props: { much: number | string }) => (
	<span class='rc-gold-much'>
		<img src='/images/icons/resources/gold.webp' alt='' />
		{props.much}
		<span class='rc-unseen'> gold</span>
	</span>
)

export interface ItemDetailsProps {
	item: string
	/** What the hero carries: taken off the price and marked in the recipe */
	carried?: readonly string[]
	/** Whose numbers: nobody's in particular when left out */
	hero?: string
	/** A click on a part or on what is made of it */
	onPick?: (item: string) => void
	/** The other button on one of those buys it */
	onBuy?: (item: string) => void
	/** What stands at its foot: a button to buy it */
	children?: JSX.Element
}

/** All of an item, from its picture to what becomes of it */
export function ItemDetails(props: ItemDetailsProps): JSX.Element {
	const item = () => itemOf(props.item)
	const does = () => doesOf(item(), props.hero)
	const gives = () => givesOf(item(), props.hero)
	const left = () => priceFor(props.item, props.carried ?? [])
	/** Its parts, each marked where the hero has it: of two alike, as many as there are */
	const parts = () => {
		const had = [...left().uses]
		return (item().from ?? []).map((id) => {
			const at = had.indexOf(id)
			if (at >= 0) had.splice(at, 1)
			return { id, have: at >= 0 }
		})
	}
	const together = () => goldOf(props.item) - (item().from ?? []).reduce((sum, id) => sum + goldOf(id), 0)
	const Small = (small: { id: string; have?: boolean }) => (
		<button
			type='button'
			class='rc-item-small'
			classList={{ 'rc-have': small.have }}
			title={itemOf(small.id).name}
			onClick={() => props.onPick?.(small.id)}
			onContextMenu={(event) => {
				if (!props.onBuy) return
				event.preventDefault()
				// (what it lies in is of another item, and buys that)
				event.stopPropagation()
				props.onBuy(small.id)
			}}
		>
			<img src={itemIcon(small.id)} alt={itemOf(small.id).name} />
		</button>
	)
	return (
		<article class='rc-item' data-rc-item={props.item}>
			<header>
				<img src={itemIcon(props.item)} alt='' />
				<div>
					<h3>{item().name}</h3>
					<Gold much={goldOf(props.item)} />
				</div>
			</header>
			<Show when={gives().length}>
				<ul class='rc-item-gives'>
					<For each={gives()}>
						{([much, of, whole]) => (
							<li classList={{ 'rc-less': !!whole }}>
								<b>{much}</b>{' '}
								<Show when={whole}>
									<s aria-hidden='true'>{whole}</s>{' '}
								</Show>
								{of}
							</li>
						)}
					</For>
				</ul>
			</Show>
			<Show when={whyFor(item(), props.hero)}>{(why) => <p class='rc-item-why'>{why()}.</p>}</Show>
			<Show when={does().always}>{(says) => <p class='rc-item-does'>{says()}</p>}</Show>
			<Show when={does().use}>
				{(says) => (
					<p class='rc-item-does rc-item-use'>
						<b>Use</b> {says()}
						<Show when={does().again}>{(again) => <small> Ready again after {again()} seconds.</small>}</Show>
					</p>
				)}
			</Show>
			<Show when={parts().length}>
				<section class='rc-item-tree' aria-label='Made of'>
					<h4>Made of</h4>
					<div>
						<For each={parts()}>
							{(part) => (
								<figure classList={{ 'rc-have': part.have }}>
									<Small id={part.id} have={part.have} />
									<figcaption>{part.have ? 'yours' : goldOf(part.id)}</figcaption>
								</figure>
							)}
						</For>
						<Show when={together() > 0}>
							<figure>
								<span class='rc-item-small rc-item-coin'>
									<img src='/images/icons/resources/gold.webp' alt='and' />
								</span>
								<figcaption>{together()}</figcaption>
							</figure>
						</Show>
					</div>
					<Show when={left().uses.length}>
						<p class='rc-item-left'>
							Left to pay <Gold much={left().price} />
						</p>
					</Show>
				</section>
			</Show>
			<Show when={madeOf(props.item).length}>
				<section class='rc-item-into' aria-label='Becomes'>
					<h4>Becomes</h4>
					<div>
						<For each={madeOf(props.item)}>{({ id }) => <Small id={id} />}</For>
					</div>
				</section>
			</Show>
			{props.children}
		</article>
	)
}
