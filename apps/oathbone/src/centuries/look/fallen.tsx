/**
 * What is shown while one is down: the land without its colours, who did it, what each took and by what, and how long it still is. And at the side, for
 * everybody, who fell lately and to whom
 */
import type { HudClient } from '@v12-engine/client'
import { createMemo, For, type JSX, Show } from 'solid-js'
import { fallenFor, SIDES } from '../numbers'
import { face, mine, nameOf, type Part, told } from './told'
import './fallen.css'

type Striker = { type: string; player: number }
const isHero = (client: HudClient, one: Striker) => !!told(client)?.heroes.some(({ hero, player }) => hero === one.type && player === one.player)
const nameIn = (client: HudClient, type: string) => {
	const { registry } = client.session
	return registry.units.has(type) ? registry.unit(type).name : nameOf(type)
}
const spellIn = (client: HudClient, id: string) => {
	const { registry } = client.session
	return id === 'attack' ? 'Attacks' : registry.abilities.has(id) ? registry.ability(id).name : 'Other'
}
const sideOfPlayer = (player: number) =>
	(SIDES.sworn.seats as readonly number[]).includes(player) || player === SIDES.sworn.keeper ? 'sworn' : 'forsworn'

function Face(props: Part & { one: Striker; class?: string }) {
	return (
		<Show
			when={isHero(props.client, props.one)}
			fallback={<span class={`rc-noface ${props.class ?? ''}`}>{nameIn(props.client, props.one.type).slice(0, 1)}</span>}
		>
			<img class={props.class} src={face(props.one.type)} alt='' />
		</Show>
	)
}

export function Fallen({ client }: Part): JSX.Element {
	const match = () => told(client)
	const me = () => mine(client)
	const down = () => !!me()?.back
	const fell = createMemo(() => match()?.fell)
	const whole = () => fallenFor(me()?.level ?? 1)
	const most = () => Math.max(...(fell()?.blows.map(({ amount }) => amount) ?? [1]))
	const gold = () => client.ui.resources().amounts.find(({ id }) => id === 'gold')?.amount ?? 0
	return (
		<Show when={down()}>
			<div class='rc-down-veil' aria-hidden='true' />
			<section class='rc-fallen' data-rc-fallen aria-live='polite'>
				<h2>Fallen</h2>
				<Show when={fell()?.killer}>
					{(killer) => (
						<p class='rc-killer'>
							<Face client={client} one={killer()} />
							<span>
								to <b>{nameIn(client, killer().type)}</b>
							</span>
						</p>
					)}
				</Show>
				<Show when={fell()?.blows.length}>
					<ol>
						<For each={fell()!.blows}>
							{(one) => (
								<li>
									<Face client={client} one={one} />
									<div>
										<span>
											{nameIn(client, one.type)}
											<b>{Math.round(one.amount)}</b>
										</span>
										<i style={{ width: `${(one.amount / most()) * 100}%` }} />
										<small>
											{Object.entries(one.by)
												.sort((a, b) => b[1] - a[1])
												.slice(0, 3)
												.map(([id, amount]) => `${spellIn(client, id)} ${Math.round(amount)}`)
												.join(' · ')}
										</small>
									</div>
								</li>
							)}
						</For>
					</ol>
				</Show>
				<div class='rc-back' style={{ '--rc-left': Math.min(1, (me()?.back ?? 0) / whole()) }}>
					<b>{me()?.back}</b>
				</div>
				<p class='rc-back-said'>seconds until you stand again</p>
				<Show when={match()?.buyback}>
					{(price) => (
						<button type='button' class='rc-buyback' data-rc-buyback disabled={gold() < price()} onClick={() => client.keys.press('rc.buyback')}>
							Come back now ({client.keys.key('rc.buyback')}): {price()} gold
						</button>
					)}
				</Show>
			</section>
		</Show>
	)
}

export function News({ client }: Part): JSX.Element {
	return (
		<ul class='rc-news-list' data-rc-news aria-label='Who fell'>
			<For each={told(client)?.news.map(({ id }) => id) ?? []}>
				{(id) => {
					const one = () => told(client)?.news.find((each) => each.id === id)
					return (
						<Show when={one()}>
							{(news) => (
								<li class={`rc-by-${news().killer ? sideOfPlayer(news().killer!.player) : 'none'}`}>
									<Show when={news().killer}>{(killer) => <Face client={client} one={killer()} />}</Show>
									<span class='rc-slew' aria-label='felled'>
										⚔
									</span>
									<Show when={news().what} fallback={<Face client={client} one={news().victim} class='rc-victim' />}>
										<b>{news().what === 'tower' ? 'Tower' : 'Gatehouse'}</b>
									</Show>
								</li>
							)}
						</Show>
					)
				}}
			</For>
		</ul>
	)
}
