/**
 * What is shown while one is down: the land darker, who did it, what each took and by what, and how long it still is. At the left, as the view
 * goes on over the land meanwhile
 */
import type { HudClient } from '@v12-engine/client'
import { createMemo, For, type JSX, Show } from 'solid-js'
import { comingBack } from './back'
import { Face } from './faces'
import { statsShown } from './stats'
import { mine, nameIn, type Part, told } from './told'
import './fallen.css'

const spellIn = (client: HudClient, id: string) => {
	const { registry } = client.session
	return id === 'attack' ? 'Attacks' : registry.abilities.has(id) ? registry.ability(id).name : 'Other'
}
export function Fallen({ client }: Part): JSX.Element {
	const match = () => told(client)
	const me = () => mine(client)
	const down = () => !!me()?.back
	const fell = createMemo(() => match()?.fell)
	const { to } = comingBack(client)
	const most = () => Math.max(...(fell()?.blows.map(({ amount }) => amount) ?? [1]))
	const gold = () => client.ui.resources().amounts.find(({ id }) => id === 'gold')?.amount ?? 0
	return (
		<Show when={down()}>
			<div class='rc-down-veil' aria-hidden='true' />
			<section class='rc-fallen' classList={{ 'rc-over-stats': statsShown() }} data-rc-fallen aria-live='polite'>
				<h2>
					<Show when={fell()?.killer} fallback='You have fallen'>
						{(killer) => (
							<>
								Slain by <b>{nameIn(client, killer().type)}</b>
							</>
						)}
					</Show>
				</h2>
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
				<p class='rc-back' style={{ '--to': to() }}>
					You stand again in <b>{me()?.back}</b>
				</p>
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
