/**
 * The shop of a match, on the left of the screen: what one's hero is best off with, everything there is on one board, what one thing is and is made of, and
 * what the hero carries. It opens anywhere; only at home does it sell, and what the traders in the jungle have only they do (`traders.ts`). The engine's own window (the slot `shop`) is open behind it for as long as the hero
 * stands there
 */
import type { HeroPanelInfo, HudClient } from '@v12-engine/client'
import { tip, useUiSound } from '@v12-engine/client/kit'
import { TipCard } from '@v12-engine/client/hud'
import { groupRefusal } from '@v12-engine/engine'
import { createEffect, createMemo, createSignal, For, type JSX, on, onCleanup, Show } from 'solid-js'
import { waysOf } from '../brain'
import { items, wordsOf } from '../items'
import { TRADER_WARES } from '../traders'
import { itemIcon } from './icons'
import { Gold, goldOf, type Item, ItemDetails, itemOf, priceFor } from './item'
import { ShopHelp } from './padHelp'
import { mine, nameOf, type Part } from './told'
import './shop.css'

const [open, setOpen] = createSignal(false)
/** Whether it is there to be seen, at home or away */
export const shopIsOpen = open
/** Opens it wherever the hero is, and closes it. True: what the key did */
export function toggleShop(client: Pick<HudClient, 'ui' | 'controller'>): true {
	const opens = !open()
	if (!opens && client.ui.slot('shop')) client.controller.toggleShop()
	setOpen(opens)
	return true
}

/** The boards, as they hang: two beside each other where both are short */
const BOARDS = [
	[['attack', 'Attack']],
	[
		['magic', 'Magic'],
		['used', 'Used up']
	],
	[['defence', 'Defence']],
	[
		['team', 'For the team'],
		['boots', 'Boots']
	]
] as const
const isPart = (item: Item) => item.tier === 'basic'
/** Of one kind: the parts, then what is made of them */
const ofKind = (kind: string, parts: boolean) => items.filter((item) => item.tags?.includes(kind) && isPart(item) === parts)

/** What home has and no trader: who has it is home */
const HOMES = 'rc.rustblade'
/** What only the traders have */
const onRoad = (id: string) => !!itemOf(id).tags?.includes('trader')

/** What of an item is looked through for a word */
const said = new Map(items.map((item) => [item.id, `${item.name} ${item.description} ${item.tags?.join(' ')}`.toLowerCase()]))

/** What a click on "buy" comes to now: the thing itself, else a part of it that can be had, and why not where neither can */
interface Deal {
	buys?: string
	price: number
	why?: string
}

export function Shop({ client }: Part): JSX.Element {
	const sound = useUiSound()
	const hero = () => client.ui.slot('hero')
	/** What the hero has on them. (Nobody is told while the hero is down: then it is what it was) */
	const slots = createMemo<HeroPanelInfo['items']>((before) => hero()?.items ?? before, [])
	const words = createMemo(() =>
		slots()!
			.flatMap((slot) => (slot ? [slot.item] : []))
			.join()
	)
	const carried = createMemo(() => words().split(',').filter(Boolean))
	const gold = createMemo(() => Math.floor(client.ui.resources().amounts.find(({ id }) => id === 'gold')?.amount ?? 0))
	const trades = () => client.ui.slot('shop')
	const near = createMemo(() => !!hero()?.shop)
	/** Whose wares are looked at: home's, or what the traders in the jungle have */
	const [road, setRoad] = createSignal(false)
	/** Where the hero stands: at home, at a trader whose guards are down, or at neither */
	const at = createMemo<'home' | 'road' | undefined>(() =>
		!near() ? undefined : trades()?.items && !trades()!.items.some(({ id }) => id === HOMES) ? 'road' : 'home'
	)
	createEffect(
		on(at, (where) => {
			if (!where) return
			setRoad(where === 'road')
			pick(undefined)
		})
	)

	// the engine's window is open while this one is and the hero stands at home, and if that one goes while the hero is there, somebody closed it
	createEffect(
		on([open, near], ([isOpen, isNear]) => {
			if (isOpen && isNear && !trades()) client.controller.toggleShop()
		})
	)
	createEffect(
		on(
			() => !!trades(),
			(is, was) => {
				if (is) setOpen(true)
				else if (was && near()) setOpen(false)
			},
			{ defer: true }
		)
	)
	createEffect(on(open, (is) => sound(is ? 'open' : 'close'), { defer: true }))
	onCleanup(() => setOpen(false))

	// ---- what is looked at
	const [asked, ask] = createSignal('')
	const [picked, pick] = createSignal<string>()
	/** The slot of the bag that is looked at, to sell what is in it */
	const [slot, pickSlot] = createSignal<number>()
	const inHand = () => slots().find((one) => one?.id === slot())
	const [other, setOther] = createSignal(0)
	/** Whose numbers are shown */
	const whose = createMemo(() => mine(client)?.hero)
	const ways = () => waysOf.get(whose() ?? '') ?? []
	const way = (): readonly string[] => ways()[other() % Math.max(1, ways().length)] ?? []
	const next = createMemo(() => way().find((id) => !carried().includes(id)))
	const shown = () => picked() ?? (road() ? TRADER_WARES[0] : (next() ?? items[0].id))
	const found = () => {
		const word = asked().trim().toLowerCase()
		return word ? items.filter(({ id }) => word.split(/\s+/).every((one) => said.get(id)!.includes(one))) : undefined
	}
	const look = (id: string, at?: number) => {
		pick(id)
		pickSlot(at)
	}

	// ---- what can be had
	const roomFor = (id: string, uses: string[]) => {
		const { stack } = itemOf(id)
		return uses.length > 0 || slots().some((one) => !one || (!!stack && one.item === id && one.charges < stack))
	}
	/** Why it cannot be carried, whatever it costs */
	const refused = (id: string, uses: string[]): string | undefined => {
		if (groupRefusal(client.session.registry, carried(), id, uses)) return 'One pair of boots at a time: sell yours first'
		return roomFor(id, uses) ? undefined : 'All six slots are full: sell something first'
	}
	function deal(id: string): Deal {
		const { price, uses } = priceFor(id, carried())
		if (!hero()) return { price, why: 'You can buy once you are back' }
		if (at() !== 'road' && onRoad(id)) return { price, why: 'Only the traders in the jungle have this' }
		if (at() === 'road' && !TRADER_WARES.includes(id)) return { price, why: 'Only home has this' }
		if (!at()) return { price, why: TRADER_WARES.includes(id) && road() ? 'You can only buy at home or from a trader' : 'You can only buy at home' }
		const why = refused(id, uses)
		if (why) return { price, why }
		if (price <= gold()) return { buys: id, price }
		const short = `${price - gold()} gold short`
		const spare = [...uses]
		for (const part of itemOf(id).from ?? []) {
			const had = spare.indexOf(part)
			if (had >= 0) spare.splice(had, 1)
			else if (goldOf(part) <= gold() && !refused(part, [])) return { buys: part, price: goldOf(part), why: `${short} for all of it` }
		}
		return { price, why: short }
	}
	function buy(id: string) {
		const { buys } = deal(id)
		if (!buys) return
		client.controller.buy(buys)
		client.sounds?.play('gold', undefined, 0.7)
	}
	const label = () => {
		const { buys } = deal(shown())
		return buys && buys !== shown() ? `Buy ${itemOf(buys).name}` : 'Buy'
	}
	const sell = (at: number) => {
		client.controller.sell(at)
		client.sounds?.play('gold', undefined, 0.5)
		pickSlot(undefined)
	}

	/** One thing on a board: a click looks at it, two or the other button buy it */
	const Ware = (props: { id: string; order?: number; wide?: boolean }) => {
		const price = () => priceFor(props.id, carried()).price
		const many = () => carried().filter((id) => id === props.id).length
		const name = itemOf(props.id).name
		return (
			<button
				type='button'
				class='rc-ware'
				classList={{
					'rc-poor': price() > gold(),
					'rc-owned': many() > 0,
					'rc-picked': shown() === props.id && !inHand(),
					'rc-next': props.order !== undefined && props.id === next(),
					'rc-cheaper': price() < goldOf(props.id),
					'rc-wide': props.wide
				}}
				data-item={props.id}
				data-pad-first={props.order !== undefined && props.id === next() ? '' : undefined}
				aria-label={`${name}, ${price()} gold${many() ? ', yours' : ''}`}
				aria-pressed={shown() === props.id}
				ref={tip(
					() => (
						<TipCard name={name} icon={itemIcon(props.id)} kind={price() > gold() ? `${price()} gold, ${price() - gold()} short` : `${price()} gold`}>
							{wordsOf(props.id, whose())}
						</TipCard>
					),
					{ rich: true, delay: 0.35 }
				)}
				onPointerEnter={() => sound('hover')}
				onClick={() => look(props.id)}
				onDblClick={() => buy(props.id)}
				onContextMenu={(event) => {
					event.preventDefault()
					look(props.id)
					buy(props.id)
				}}
			>
				<span class='rc-ware-face'>
					<img src={itemIcon(props.id)} alt='' draggable={false} />
					<Show when={many()}>
						<i class='rc-ware-mark' aria-hidden='true'>
							{many() > 1 ? many() : '✓'}
						</i>
					</Show>
				</span>
				<Show when={props.wide}>
					<span class='rc-ware-says'>
						<strong>{name}</strong>
						<small>{wordsOf(props.id, whose())}</small>
					</span>
				</Show>
				<b>{props.order !== undefined && many() ? 'yours' : price()}</b>
			</button>
		)
	}

	const Board = (props: { kind: string; name: string }) => (
		<section class='rc-board' data-kind={props.kind}>
			<h3>{props.name}</h3>
			<div>
				<For each={ofKind(props.kind, true)}>{({ id }) => <Ware id={id} />}</For>
				<Show when={ofKind(props.kind, true).length && ofKind(props.kind, false).length}>
					<hr />
				</Show>
				<For each={ofKind(props.kind, false)}>{({ id }) => <Ware id={id} />}</For>
			</div>
		</section>
	)

	return (
		<Show when={open()}>
			<section
				class='rc-shop'
				data-rc-shop
				data-pad-scope
				aria-label='Shop'
				style={{ '--rc-enlarged': client.hud.scale() }}
				onContextMenu={(event) => event.preventDefault()}
			>
				<header class='rc-shop-head'>
					<h2>{road() ? 'Trader' : 'Shop'}</h2>
					<nav class='rc-shop-whose' aria-label='Whose wares' data-pad-tabs>
						<button type='button' aria-pressed={!road()} onClick={() => (setRoad(false), pick(undefined))}>
							Home
						</button>
						<button type='button' data-rc-road aria-pressed={road()} onClick={() => (setRoad(true), pick(undefined))}>
							Trader
						</button>
					</nav>
					<input
						type='search'
						placeholder='Search: a name, or what it does'
						aria-label='Search'
						value={asked()}
						onInput={(event) => ask(event.currentTarget.value)}
						onKeyDown={(event) => {
							event.stopPropagation()
							if (event.key === 'Enter' && found()?.[0]) look(found()![0].id)
							if (event.key !== 'Escape') return
							// (once empties it, twice leaves the shop)
							event.preventDefault()
							if (asked()) ask('')
							else {
								event.currentTarget.blur()
								toggleShop(client)
							}
						}}
					/>
					<span class='rc-shop-purse' data-rc-purse>
						<Gold much={gold()} />
					</span>
					<button type='button' class='rc-shop-close' aria-label={`Close (${client.keys.key('hero.shop')})`} onClick={() => toggleShop(client)}>
						✕
					</button>
				</header>

				<div class='rc-shop-left'>
					<Show when={road() && !found()}>
						<section class='rc-road' data-rc-wares>
							<p>
								{at() === 'road'
									? 'The stall is open until its guards are back.'
									: 'Four traders stand in the jungle. Beat a trader’s two guards, and the stall is open.'}
							</p>
							<div class='rc-found'>
								<For each={TRADER_WARES}>{(id) => <Ware id={id} wide />}</For>
							</div>
						</section>
					</Show>
					<section class='rc-shop-way' aria-label='What to buy' hidden={road()}>
						<h3>
							For {nameOf(mine(client)?.hero ?? '')}, in this order
							<Show when={ways().length > 1}>
								<button type='button' onClick={() => (setOther(other() + 1), pick(undefined))}>
									{other() % 2 ? 'The first way' : 'Another way'}
								</button>
							</Show>
						</h3>
						<div>
							<For each={way()}>{(id, i) => <Ware id={id} order={i()} />}</For>
						</div>
					</section>
					<Show
						when={found()}
						fallback={
							<div class='rc-boards' hidden={road()}>
								<For each={BOARDS}>
									{(row) => (
										<div>
											<For each={row}>{([kind, name]) => <Board kind={kind} name={name} />}</For>
										</div>
									)}
								</For>
							</div>
						}
					>
						{(some) => (
							<div class='rc-found' data-rc-found>
								<For each={some()} fallback={<p>Nothing here is called that, or does that.</p>}>
									{({ id }) => <Ware id={id} wide />}
								</For>
							</div>
						)}
					</Show>
				</div>

				<aside class='rc-shop-told'>
					<ItemDetails item={inHand()?.item ?? shown()} carried={inHand() ? [] : carried()} hero={whose()} onPick={(id) => look(id)}>
						<footer class='rc-shop-deal'>
							<Show
								when={inHand()}
								fallback={
									<>
										<Show when={deal(shown()).why}>{(why) => <p data-rc-why>{why()}</p>}</Show>
										<button type='button' class='rc-plate rc-buy' data-rc-buy disabled={!deal(shown()).buys} onClick={() => buy(shown())}>
											{label()}
											<Gold much={deal(shown()).price} />
										</button>
									</>
								}
							>
								{(one) => (
									<>
										<Show when={!trades()}>
											<p data-rc-why>You can only sell at home or to a trader</p>
										</Show>
										<button type='button' class='rc-plate' data-rc-sell disabled={!trades()} onClick={() => sell(one().id)}>
											Sell <Gold much={one().sells} />
										</button>
									</>
								)}
							</Show>
						</footer>
					</ItemDetails>
				</aside>

				<footer class='rc-shop-bag'>
					<h3>You carry</h3>
					<div>
						<For each={slots()}>
							{(one, i) => (
								<Show when={one} fallback={<span class='rc-bag-empty'>{i() + 1}</span>}>
									{(one) => (
										<button
											type='button'
											class='rc-ware'
											classList={{ 'rc-picked': slot() === one().id }}
											data-slot={i()}
											aria-label={`${one().name}, to sell`}
											onClick={() => look(one().item, one().id)}
											onContextMenu={(event) => (event.preventDefault(), look(one().item, one().id))}
										>
											<span class='rc-ware-face'>
												<img src={itemIcon(one().item)} alt='' draggable={false} />
												<Show when={one().charges > 1}>
													<i class='rc-ware-many'>{one().charges}</i>
												</Show>
											</span>
										</button>
									)}
								</Show>
							)}
						</For>
					</div>
					<Show when={trades()?.undo} fallback={<ShopHelp />}>
						{(undo) => (
							<button type='button' class='rc-plate' data-rc-undo onClick={() => client.controller.undoBuy()}>
								Take back {undo().name} <small>{undo().seconds}</small>
							</button>
						)}
					</Show>
				</footer>
			</section>
		</Show>
	)
}
