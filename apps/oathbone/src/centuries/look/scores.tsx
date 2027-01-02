/** Everybody's numbers while Tab is held: who stands against whom, place by place, one's own side at the left */
import type { GameClientApi, HudDescribeContext } from '@v12-engine/client'
import { inventorySlots, snapshotOf } from '@v12-engine/engine'
import { Index, type JSX, Show } from 'solid-js'
import { HERO_IDS } from '../heroes/index'
import { type Side, SIDES } from '../numbers'

import { Sign } from './faces'
import { centuriesIcons, itemIcon } from './icons'
import { itemOf } from './item'
import { clock, face, heroAt, mine, nameOf, other, type Part, told } from './told'
import './scores.css'

/** What each hero carried when this player last saw them, by seat */
type Seen = Readonly<Record<number, readonly string[]>>
declare module '@v12-engine/client' {
	interface HudModelSlots {
		packs: Seen | undefined
	}
}
const packs = new WeakMap<GameClientApi['state'], Record<number, readonly string[]>>()
export function describePacks({ state }: HudDescribeContext): Seen {
	const before = packs.get(state) ?? {}
	let now = before
	for (const entity of state.entities.values()) {
		if (!HERO_IDS.includes(entity.def.id) || entity.hidden || entity.likeness) continue
		const items = (snapshotOf(entity.state, inventorySlots)?.items ?? []).filter((id): id is string => !!id)
		if (now[entity.owner]?.join() !== items.join()) now = { ...now, [entity.owner]: items }
	}
	if (now !== before || !packs.has(state)) packs.set(state, now)
	return now
}

const PLACES = ['Top', 'Jungle', 'Middle', 'Bottom', 'Support']
const PACK = 6

function Player(props: Part & { player: number; ours: boolean }): JSX.Element {
	const hero = () => heroAt(props.client, props.player)
	const items = () => props.client.ui.slot('packs')?.[props.player] ?? []
	return (
		<Show when={hero()} fallback={<div />}>
			{(one) => (
				<div
					class={`rc-player rc-of-${one().side}`}
					classList={{ 'rc-me': props.player === props.client.session.playerId, 'rc-theirs': !props.ours, 'rc-down': !!one().back }}
					data-rc-player={props.player}
				>
					<span class='rc-player-face'>
						<img src={face(one().hero)} alt={nameOf(one().hero)} />
						<Show when={one().back}>{(back) => <strong>{back()}</strong>}</Show>
						<b>{one().level}</b>
					</span>
					<span class='rc-player-vow'>
						<Show when={one().vow}>
							{(vow) => <img src={centuriesIcons.abilities[vow()]} alt={props.client.session.registry.ability(vow()).name} />}
						</Show>
					</span>
					<span class='rc-player-name'>
						<strong>{nameOf(one().hero)}</strong>
						<small>{one().name}</small>
					</span>
					<span class='rc-player-items'>
						<Index each={Array.from({ length: PACK }, (_, i) => items()[i])}>
							{(item) => <i>{item() && <img src={itemIcon(item()!)} alt={itemOf(item()!).name} />}</i>}
						</Index>
					</span>
					<span class='rc-player-minions'>{one().minions}</span>
					<span class='rc-player-kills'>
						{one().kills}
						<i>/</i>
						{one().deaths}
						<i>/</i>
						{one().assists}
					</span>
				</div>
			)}
		</Show>
	)
}

function Total(props: Part & { side: Side; ours: boolean }): JSX.Element {
	const match = () => told(props.client)!
	const gold = () => match().heroes.reduce((sum, hero) => sum + (hero.side === props.side ? (hero.gold ?? 0) : 0), 0)
	return (
		<div class={`rc-total rc-of-${props.side}`} classList={{ 'rc-theirs': !props.ours }}>
			<b>{match().kills[props.side]}</b>
			<strong>{props.side === 'sworn' ? 'The Sworn' : 'The Forsworn'}</strong>
			<span>
				<Sign of='tower' /> {match().towers[props.side]}
			</span>
			{/* (what the others made is not told to anybody) */}
			<Show when={props.ours}>
				<span class='rc-total-gold'>
					<img src='/images/icons/resources/gold.webp' alt='Gold made' /> {(gold() / 1000).toFixed(1)}k
				</span>
			</Show>
		</div>
	)
}

export function Scores(props: Part): JSX.Element {
	const ours = () => mine(props.client)?.side ?? 'sworn'
	const seats = (side: Side): readonly number[] => SIDES[side].seats
	return (
		<Show when={told(props.client)}>
			<section class='rc-scores' data-rc-scores aria-label='Scores'>
				<header>
					<Total client={props.client} side={ours()} ours />
					<time>{clock(told(props.client)!.time)}</time>
					<Total client={props.client} side={other(ours())} ours={false} />
				</header>
				<Index each={PLACES}>
					{(place, i) => (
						<div class='rc-pair'>
							<Player client={props.client} player={seats(ours())[i]} ours />
							<span class='rc-place'>{place()}</span>
							<Player client={props.client} player={seats(other(ours()))[i]} ours={false} />
						</div>
					)}
				</Index>
				<p>Kills, deaths and assists at the inside, minions beside them. Their items are those you last saw.</p>
			</section>
		</Show>
	)
}
