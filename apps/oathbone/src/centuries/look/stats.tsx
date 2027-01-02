/** The hero's own numbers, at the left of their face: a sign and a number each. Kept there by the small button beside them, or there while C is held */
import type { HeroPanelInfo, StatLine } from '@v12-engine/client'
import type { StatKey } from '@v12-engine/engine'
import { createSignal, Index, type JSX, Show } from 'solid-js'
import { held } from './held'
import type { Part } from './told'
import './stats.css'

/** Kept in the browser, as the last pick is (`client/kit.ts`) */
const KEPT = 'red-centuries-stats'
const kept = (): boolean => {
	try {
		return localStorage.getItem(KEPT) !== 'closed'
	} catch {
		// (a browser that keeps nothing)
		return true
	}
}
const [pinned, setPinned] = createSignal(kept())
const pin = (on: boolean) => {
	setPinned(on)
	try {
		localStorage.setItem(KEPT, on ? 'open' : 'closed')
	} catch {
		// (the same)
	}
}
/** Whether the numbers are kept there */
export const statsShown = pinned

/** What of each is shown: its name, its colour, and its sign drawn in a square of 24 */
const SIGNS: Partial<Record<StatKey, { name: string; color: string; path: string }>> = {
	// a sword, point up
	attackDamage: {
		name: 'Attack damage',
		color: '#ff9a56',
		path: 'M21.5 2.5l-6 1.2-8.6 8.6-1.6-1.6-1.8 1.8 3 3-4 4 2 2 4-4 3 3 1.8-1.8-1.6-1.6 8.6-8.6z'
	},
	// a spark with a small one beside it
	abilityPower: {
		name: 'Ability power',
		color: '#b9a2ff',
		path: 'M10 3l2.2 6.8L19 12l-6.8 2.2L10 21l-2.2-6.8L1 12l6.8-2.2zM19 1.5l1 2.9 2.9 1-2.9 1-1 2.9-1-2.9-2.9-1 2.9-1z'
	},
	// a shield, one half of it in the shade
	armor: {
		name: 'Armor',
		color: '#f0cf7a',
		path: 'M12 2l8.5 3v6.5c0 5-3.4 8.6-8.5 10.5-5.1-1.9-8.5-5.5-8.5-10.5V5zM12 4.8v14.3c3.7-1.6 5.8-4.2 5.8-7.6V6.9z'
	},
	// a shield with a spark cut out of it
	magicResist: {
		name: 'Magic resist',
		color: '#7cc7f2',
		path: 'M12 2l8.5 3v6.5c0 5-3.4 8.6-8.5 10.5-5.1-1.9-8.5-5.5-8.5-10.5V5zM12 6l-1.5 4L6.5 11.5l4 1.5L12 17l1.5-4 4-1.5-4-1.5z'
	},
	// two strokes, one after the other
	attackSpeed: { name: 'Attack speed', color: '#ffe07a', path: 'M3 4h4.5l6 8-6 8H3l6-8zM11.5 4H16l6 8-6 8h-4.5l6-8z' },
	// an hourglass
	abilityHaste: {
		name: 'Ability haste',
		color: '#8fe0d0',
		path: 'M5 2h14v3h-1.5c0 3.5-1.5 5.5-3.7 7 2.2 1.5 3.7 3.5 3.7 7H19v3H5v-3h1.5c0-3.5 1.5-5.5 3.7-7C8 10.5 6.5 8.5 6.5 5H5zM12 13.5c-1.5 1.2-2.7 2.7-3 5.5h6c-.3-2.8-1.5-4.3-3-5.5z'
	},
	// a star with many points
	critChance: {
		name: 'Critical chance',
		color: '#ff7a62',
		path: 'M12 1l2.3 6L20 4l-3 5.7 6 2.3-6 2.3L20 20l-5.7-3L12 23l-2.3-6L4 20l3-5.7L1 12l6-2.3L4 4l5.7 3z'
	},
	// a boot
	moveSpeed: { name: 'Movement speed', color: '#d8c6a0', path: 'M7 2h7.5v9.5l5.5 2.8c1.5.8 2 1.9 2 3.7H5.5C5.5 13 7 9 7 2zM5.5 19.5H22V22H5.5z' },
	// a bow drawn
	attackRange: {
		name: 'Attack range',
		color: '#b6d98a',
		path: 'M5 2c9 1.5 14 7 14 10S14 20.5 5 22l1-2.5c6-1.5 9.3-4.5 9.9-6.5H7v2.5L2 12l5-3.5V11h8.9C15.3 9 12 6 6 4.5z'
	},
	// a drop
	lifeSteal: { name: 'Life steal', color: '#ef5d68', path: 'M12 2c4 5.5 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7.5 7-13z' }
}
/** What is shown, in this order, two beside each other (`GameView.hud.heroStats`) */
export const HERO_STATS: StatKey[] = [
	...(['attackDamage', 'abilityPower', 'armor', 'magicResist', 'attackSpeed', 'abilityHaste'] as const),
	...(['critChance', 'moveSpeed', 'lifeSteal', 'attackRange'] as const)
]

/** Its name, and what it means: once, where the meaning begins with the name */
const told = ({ hint }: StatLine, name: string) => {
	// (the client puts how much gets through right after the words)
	const says = hint.replace(' Takes ', '. Takes ')
	return says.toLowerCase().startsWith(name.toLowerCase()) ? says : `${name}: ${says.slice(0, 1).toLowerCase()}${says.slice(1)}`
}

function Stat(props: { stat: StatLine }): JSX.Element {
	const sign = () => SIGNS[props.stat.id as StatKey]
	return (
		<li
			classList={{ 'rc-up': props.stat.change === 'up', 'rc-less': props.stat.change === 'down', 'rc-none': parseFloat(props.stat.value) === 0 }}
			data-tip={told(props.stat, sign()?.name ?? props.stat.label)}
			data-rc-stat={props.stat.id}
		>
			<Show when={sign()} fallback={<small>{props.stat.short ?? props.stat.label}</small>}>
				{(sign) => (
					<svg viewBox='0 0 24 24' role='img' aria-label={sign().name} style={{ color: sign().color }}>
						<path d={sign().path} fill='currentColor' fill-rule='evenodd' />
					</svg>
				)}
			</Show>
			<b>{props.stat.value}</b>
		</li>
	)
}

export function Stats(props: Part & { hero: HeroPanelInfo }): JSX.Element {
	const peeks = held(props.client, 'rc.numbers')
	return (
		<div class='rc-stats'>
			<Show when={pinned() || peeks()}>
				<ul data-rc-stats aria-label='Your numbers'>
					<Index each={props.hero.stats}>{(stat) => <Stat stat={stat()} />}</Index>
				</ul>
			</Show>
			<button
				type='button'
				aria-pressed={pinned()}
				aria-label='Your numbers'
				data-tip={pinned() ? 'Put your numbers away' : 'Keep your numbers here'}
				data-tip-key={props.client.keys.key('rc.numbers')}
				onClick={() => pin(!pinned())}
				data-rc-stats-pin
			>
				<svg viewBox='0 0 10 16' aria-hidden='true'>
					<path d={pinned() ? 'M2.5 3l5 5-5 5' : 'M7.5 3l-5 5 5 5'} fill='none' stroke='currentColor' stroke-width='2.4' />
				</svg>
			</button>
		</div>
	)
}
