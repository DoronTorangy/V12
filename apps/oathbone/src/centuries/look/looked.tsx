/** Whom the player clicked, at the top left: their face, how they stand, what they can do and what they carry */
import { Bar } from '@v12-engine/client/hud'
import { For, type JSX, Show } from 'solid-js'
import { closeLooked } from './hand'
import type { Part } from './told'
import './looked.css'

const NUMBERS = [
	['attack', 'Attack'],
	['speed', 'Attacks a second'],
	['power', 'Power'],
	['range', 'Range'],
	['armor', 'Armor'],
	['resist', 'Magic resistance'],
	['move', 'Speed']
] as const

export function LookedAt({ client }: Part): JSX.Element {
	return (
		<Show when={client.ui.slot('looked')}>
			{(one) => (
				<section class={`rc-looked rc-of-${one().relation}`} data-rc-looked aria-label={one().name}>
					<div class='rc-looked-face'>
						<Show when={one().picture} fallback={<span>{one().name.slice(0, 1)}</span>}>
							{(src) => <img src={src().startsWith('/') ? src() : `/${src()}`} alt='' />}
						</Show>
						<Show when={one().level}>{(level) => <b>{level()}</b>}</Show>
					</div>
					<div class='rc-looked-bars'>
						<strong>{one().name}</strong>
						<Bar
							value={one().health}
							max={one().maxHealth}
							extra={one().shield ? { value: one().shield } : undefined}
							tone={one().relation === 'enemy' ? '#b5372a' : one().relation === 'neutral' ? '#b98b35' : 'health'}
							size='md'
							name='Health'
							label={`${one().health} / ${one().maxHealth}`}
						/>
						<Show when={one().held.max}>
							<Bar
								value={one().held.value}
								max={one().held.max}
								tone={one().held.resource.color}
								size='md'
								name={one().held.resource.name}
								label={`${one().held.value} / ${one().held.max}`}
							/>
						</Show>
					</div>
					<button type='button' aria-label='Close' onClick={() => closeLooked(client)}>
						×
					</button>
					<dl>
						<For each={NUMBERS.filter(([id]) => one().stats[id] > 0)}>
							{([id, label]) => (
								<div>
									<dt>{label}</dt>
									<dd>{one().stats[id]}</dd>
								</div>
							)}
						</For>
					</dl>
					<Show when={one().items}>
						{(items) => (
							<div class='rc-looked-items'>
								<For each={Array.from({ length: 6 }, (_, i) => items()[i])}>
									{(item) => (
										<span title={item?.name}>
											<Show when={item?.icon} fallback={item?.name.slice(0, 2)}>
												{(src) => <img src={src().startsWith('/') ? src() : `/${src()}`} alt={item?.name} />}
											</Show>
										</span>
									)}
								</For>
							</div>
						)}
					</Show>
				</section>
			)}
		</Show>
	)
}
