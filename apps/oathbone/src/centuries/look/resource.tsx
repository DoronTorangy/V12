/** What a hero pays with, as the bar, the plates and the card of whom one looks at show it: each in its own colour, and none at all for who has none */
import type { EntityView, HeroPanelInfo } from '@v12-engine/client'
import { Bar } from '@v12-engine/client/hud'
import { type UnitTypeDef, pools, snapshotOf } from '@v12-engine/engine'
import { Index, type JSX, Match, Show, Switch } from 'solid-js'
import { partOf } from '../client/kit'
import { type Resource, resourceOf, BUILT } from '../resources'
import './resource.css'

/** How much of it somebody in the match has, and can have */
export interface Held {
	resource: Resource
	value: number
	max: number
}
/** Cobb loads two, and on the run more than that: two are a full bar over his head */
const SHELLS = 2

/** What is seen of somebody: who wears another's face is taken for them, and has as much as anybody would have */
export function heldBy(entity: EntityView): Held {
	const shown: UnitTypeDef = entity.likeness ? entity.game.unit(entity.likeness.type) : entity.def
	const resource = resourceOf(shown)
	const { scheme, pool } = resource
	if (scheme === 'none') return { resource, value: 0, max: 0 }
	const own = resourceOf(entity.def).scheme === scheme
	if (pool) {
		const { max, start = max } = shown.pools![pool]
		return { resource, value: own ? (snapshotOf(entity.state, pools)?.[pool] ?? start) : start, max }
	}
	if (scheme === 'shells') {
		const stacks = own ? (entity.state.stacks?.[shown.hero!.meter!] ?? 0) : SHELLS
		return { resource, value: Math.min(stacks, SHELLS), max: SHELLS }
	}
	// (who has mana and looks like another who has it shows their own)
	return own ? { resource, value: Math.floor(entity.state.mana ?? 0), max: Math.round(entity.maxMana) } : { resource, value: 1, max: 1 }
}

/** The strip under the hero's health */
export function ResourceBar(props: { hero: HeroPanelInfo }): JSX.Element {
	const resource = () => resourceOf(partOf(props.hero.typeId).unit)
	const pool = () => props.hero.pools?.find(({ id }) => id === resource().pool)
	const is = (scheme: Resource['scheme']) => resource().scheme === scheme
	const ready = () => is('built') && (pool()?.value ?? 0) >= BUILT.spends
	return (
		<Switch>
			<Match when={is('none')}>
				<div class='rc-pays-nothing' data-tip='No mana: abilities cost nothing but their wait' data-rc-resource='none' />
			</Match>
			<Match when={is('shells') && props.hero.meter}>
				{(meter) => (
					<div
						class='rc-shells'
						role='meter'
						aria-label={resource().name}
						aria-valuemin={0}
						aria-valuemax={meter().max}
						aria-valuenow={meter().value}
						data-tip='Shells: every shot takes one, Both At Once two. Empty, he loads. No mana'
						data-rc-resource='shells'
					>
						<Index each={Array.from({ length: meter().max })}>
							{(_, i) => <i classList={{ 'rc-full': i < meter().value, 'rc-spare': i >= SHELLS }} />}
						</Index>
					</div>
				)}
			</Match>
			<Match when={pool()}>
				{(held) => (
					<div
						class='rc-health'
						classList={{ 'rc-ready': ready() }}
						data-tip={
							is('built')
								? `${resource().name}: blows given and taken build it up. From ${BUILT.spends} on, the next ability that hurts does a quarter more and spends ${BUILT.spends}`
								: resource().says
						}
						data-rc-resource={resource().scheme}
					>
						<Bar
							value={held().value}
							max={held().max}
							tone={resource().color}
							size='md'
							ticks={BUILT.spends}
							name={resource().name}
							label={`${Math.floor(held().value)} / ${held().max}`}
						/>
						<small>{resource().name}</small>
					</div>
				)}
			</Match>
			<Match when={is('mana')}>
				<div class='rc-health' data-rc-resource='mana'>
					<Bar
						value={props.hero.mana}
						max={props.hero.maxMana}
						tone={resource().color}
						size='md'
						name='Mana'
						label={`${props.hero.mana} / ${props.hero.maxMana}`}
					/>
					<Show when={props.hero.regen.manaRegen}>{(line) => <small>+{line().value}</small>}</Show>
				</div>
			</Match>
		</Switch>
	)
}
