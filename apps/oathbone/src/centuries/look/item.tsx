/**
 * What is told of an item, wherever it is told (the shop, the client's armory): what it gives as lines to be read at a glance, what only it does, what it is made
 * of with what is there already, and what is made of it
 */
import { priceOf, type Registry } from '@v12-engine/engine'
import { For, type JSX, Show } from 'solid-js'
import { itemAbilities, items } from '../items'
import { itemIcon } from './icons'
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

const percent = (share: number) => `${Math.round(share * 100)}%`
type Line = [much: string, of: string]
/** In the order they are read. (What is not here the item says in its own words: it does more than add a number) */
const GIVES: Record<string, (much: number) => Line> = {
	attackDamage: (much) => [`+${much}`, 'attack'],
	abilityPower: (much) => [`+${much}`, 'magic power'],
	critChance: (much) => [percent(much), 'chance to hit twice as hard'],
	lifeSteal: (much) => [percent(much), 'of your attacks heals you'],
	health: (much) => [`+${much}`, 'health'],
	armor: (much) => [`+${much}`, 'armor'],
	magicResist: (much) => [`+${much}`, 'magic resist'],
	mana: (much) => [`+${much}`, 'mana'],
	manaRegen: (much) => [`+${much}`, 'mana a second'],
	// (haste is how much oftener, a player asks how much sooner)
	abilityHaste: (much) => [percent(much / (100 + much)), 'sooner: abilities'],
	moveSpeed: (much) => [`+${much}`, 'speed'],
	tenacity: (much) => [percent(much), 'shorter: holds on you']
}
const SHARES: Record<string, (much: number) => Line> = {
	attackSpeed: (much) => [`+${percent(much)}`, 'attack speed'],
	abilityPower: (much) => [`+${percent(much)}`, 'of all your magic power']
}
export function givesOf({ bonus }: Item): Line[] {
	const lines = (of: typeof GIVES, much: object = {}) =>
		Object.entries(of).flatMap(([id, line]) => (id in much ? [line((much as Record<string, number>)[id])] : []))
	return [...lines(GIVES, bonus?.stats), ...lines(SHARES, bonus?.percent)]
}

/** What it does beside that: always, and when its button is pressed (and then how long until again) */
export function doesOf(item: Item): { always?: string; use?: string; again?: number } {
	// (an item says its numbers first, and what only it does after them)
	const after = item.description?.slice((item.description.indexOf('. ') + 1 || Infinity) + 1) ?? ''
	const says = after || (item.passive || item.ability || !givesOf(item).length ? item.description! : '')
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
	/** A click on a part or on what is made of it */
	onPick?: (item: string) => void
	/** What stands at its foot: a button to buy it */
	children?: JSX.Element
}

/** All of an item, from its picture to what becomes of it */
export function ItemDetails(props: ItemDetailsProps): JSX.Element {
	const item = () => itemOf(props.item)
	const does = () => doesOf(item())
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
			<Show when={givesOf(item()).length}>
				<ul class='rc-item-gives'>
					<For each={givesOf(item())}>
						{([much, of]) => (
							<li>
								<b>{much}</b> {of}
							</li>
						)}
					</For>
				</ul>
			</Show>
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
