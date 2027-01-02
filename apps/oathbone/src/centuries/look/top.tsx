/** What everybody is told at the top: the score of both sides, the clock with the hour of the day, and what comes next. One's own side's faces at the left */
import { createMemo, For, Index, type JSX, Show } from 'solid-js'
import { partOf } from '../client/kit'
import type { Side } from '../numbers'
import { resourceOf } from '../resources'
import { MIDDLE } from '../maps/tithefield'
import { Sign } from './faces'
import { goTo } from './hand'
import { hourOf, type Objective, objectivesOf } from './hours'
import { clock, face, heroAt, mine, nameOf, type Part, told } from './told'
import './top.css'

function Score(props: Part & { side: Side }) {
	const match = () => told(props.client)
	return (
		<div class={`rc-score rc-score-${props.side}`} data-rc-side={props.side}>
			<b>{match()?.kills[props.side]}</b>
			<span data-tip='Towers and gatehouses brought down'>
				<Sign of='tower' />
				{match()?.towers[props.side]}
			</span>
		</div>
	)
}

function Chip(props: Part & { one: Objective }) {
	const one = () => props.one
	return (
		<li
			class={`rc-chip rc-chip-${one().stage} ${one().side ? `rc-chip-${one().side}` : ''}`}
			data-rc-objective={one().id}
			data-tip={`${one().name}. ${one().says}`}
			data-tip-placement='bottom'
		>
			<img src={one().picture} alt={one().name} />
			<b>{one().now ?? clock(one().in ?? 0)}</b>
		</li>
	)
}

export function Top({ client }: Part): JSX.Element {
	const objectives = createMemo(() => (told(client) ? objectivesOf(told(client)!, mine(client)?.side, MIDDLE) : []))
	/** In the order they come, each a chip that stays itself while its seconds run */
	const ids = createMemo<Objective['id'][]>(() => objectives().map(({ id }) => id), [], { equals: (a, b) => a.join() === b.join() })
	const hour = () => hourOf(told(client)?.time ?? 0)
	return (
		<Show when={told(client)}>
			{(match) => (
				<header class='rc-top' data-rc-clock>
					<div class='rc-top-row'>
						<Score client={client} side='sworn' />
						<div
							class='rc-hour'
							classList={{ 'rc-night': hour().night }}
							data-rc-hour={hour().night ? 'night' : 'day'}
							data-tip={
								hour().in === undefined
									? 'The Long Night: no day comes after it'
									: `${hour().night ? 'Day breaks' : 'Night falls'} in ${clock(hour().in!)}`
							}
							data-tip-placement='bottom'
						>
							<i style={{ '--left': hour().left.toFixed(2) }}>
								<Sign of={hour().night ? 'moon' : 'sun'} />
							</i>
							<strong>{clock(match().time)}</strong>
						</div>
						<Score client={client} side='forsworn' />
					</div>
					<ul class='rc-chips' aria-label='What comes next'>
						<Show when={match().next.what === 'wave'}>
							<li class='rc-chip rc-chip-soon' data-rc-objective='wave'>
								<Sign of='swords' />
								<span>First wave</span>
								<b>{clock(match().next.in)}</b>
							</li>
						</Show>
						<For each={ids()}>
							{(id) => <Show when={objectives().find((one) => one.id === id)}>{(one) => <Chip client={client} one={one()} />}</Show>}
						</For>
					</ul>
				</header>
			)}
		</Show>
	)
}

/** One's own side, small, at the left: who is hurt, and who is down for how long */
export function Friends({ client }: Part): JSX.Element {
	const players = createMemo<number[]>(
		() =>
			told(client)?.heroes.flatMap(({ player, side }) => (player !== client.session.playerId && side === mine(client)?.side ? [player] : [])) ?? [],
		[],
		{ equals: (a, b) => a.join() === b.join() }
	)
	return (
		<div class='rc-friends' classList={{ 'rc-lower': !!client.ui.slot('looked'), 'rc-aside': !!told(client)?.practice }}>
			<Index each={players()}>
				{(player) => (
					<Show when={heroAt(client, player())}>
						{(friend) => (
							<button
								type='button'
								classList={{ 'rc-down': !!friend().back }}
								onClick={() => goTo(client, friend().id)}
								data-tip={`${nameOf(friend().hero)}, ${friend().name}`}
								data-tip-placement='right'
							>
								<img src={face(friend().hero)} alt={nameOf(friend().hero)} />
								<Show when={friend().back}>{(back) => <strong>{back()}</strong>}</Show>
								<b>{friend().level}</b>
								<i style={{ '--part': friend().health ?? 0 }} />
								<Show when={friend().mana !== undefined}>
									<i class='rc-mana' style={{ '--part': friend().mana, '--pays': resourceOf(partOf(friend().hero).unit).color }} />
								</Show>
							</button>
						)}
					</Show>
				)}
			</Index>
		</div>
	)
}
