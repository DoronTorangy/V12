import { createMemo, type JSX } from 'solid-js'
import type { FoliageStyleDef } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import type { StyleTarget } from '#editor/editor/foliageStyles'
import { ChoiceRow, NumberRow, ToggleRow } from './rows'
import { LookFold } from './foliage/lookRows'
import { follow, note } from './shared'

/** The fields of a style's rules the group shows: all but who walks through (`walkable`, which nothing reads yet) */
type GameplayField = Exclude<keyof FoliageStyleDef, 'walkable'>

/** The fields of a style's rules the group shows, in its order, each with its label and what the rules make of it */
const FIELDS = {
	conceals: {
		label: 'Hides units inside',
		hint: 'Who stands in a patch of it is hidden from the teams with nobody in the same patch (while it stands whole or grows back: not cut, burnt or crushed)'
	},
	concealsTaller: {
		label: 'Hides taller units',
		hint: 'Off: a unit taller than it stands (its height, below) is seen over it. Taller units are hidden too when on'
	},
	height: {
		label: 'Height',
		hint: 'How tall it stands to the rules, in cells: what Hides taller units measures against (a unit stands twice its radius). 1 when left out'
	},
	speed: {
		label: 'Slows by',
		hint: 'How much slower one on foot goes through it, as a share of its speed: 50% walks at half. Nothing when left out'
	},
	flammable: {
		label: 'Flammable',
		hint: 'How easily it catches from a burning cell beside it, 0 (never: a firebreak) to 1 (as dry grass). Nothing burns at 0, the default'
	},
	burns: { label: 'Burns for', hint: 'Seconds a cell of it burns before it is burnt: 6 when left out' },
	fuel: { label: 'Fuel', hint: 'How hot it burns: how much likelier than 1 a burning cell of it is to light those beside it. 1 when left out' },
	regrows: {
		label: 'Grows back after',
		hint: 'Seconds after it was burnt, cut or crushed that it starts to grow back by itself. Emptied: never (until the rules regrow it)'
	},
	grows: {
		label: 'Grows back over',
		hint: 'Seconds it takes to grow back once it starts by itself: it hides and burns again as it grows, and is whole at the end. 10 when left out'
	},
	trample: {
		label: 'Trampled',
		hint: 'What walking over it does, to the rules: crushed lays it flat for good (it hides nobody then). How it bends on the screen is its look’s'
	}
} as const satisfies Record<GameplayField, { label: string; hint: string }>

/** The ways a style is trampled, as the rules say them */
const TRAMPLE = [
	{ value: 'none', label: 'Not at all' },
	{ value: 'crush', label: 'Crushed flat' }
]

/**
 * What a style of grass or bushes is to the rules, in its settings (the Terrain panel's Styles): whether it hides the
 * units inside and the taller ones, how tall it stands, how much it slows, how it catches fire, burns and how hot, when
 * it grows back and whether it is trampled. Each field written where the style's settings say (this map's definitions,
 * or the game's `data.json` for every map), one step of the history, its dot taking it back to what is under it (the
 * code, the game's data). What is not said shows what the style is now, greyed
 */
export function FoliageGameplay(props: { client: PanelClient; layer: string; value: number; name: string; target: StyleTarget }) {
	const client = follow(props.client, 'map', 'data', 'files')
	const styles = () => client().styles
	/** What it is now on this map, all said */
	const now = createMemo(() => (client(), styles().styleRules(props.layer, props.value)))
	/** What is said of it where it is set */
	const said = createMemo(() => (client(), styles().saidRules(props.layer, props.value, props.target) ?? {}))
	const own = <K extends GameplayField>(field: K) => said()[field] !== undefined
	const set = <K extends GameplayField>(field: K, to: FoliageStyleDef[K] | undefined) =>
		props.client.said(
			styles().setRule(
				props.layer,
				props.value,
				field,
				to,
				props.target,
				`${to === undefined ? 'Reset' : 'Set'} ${FIELDS[field].label.toLowerCase()} of ${props.name}`
			)
		)
	const reset = <K extends GameplayField>(field: K) => (own(field) ? () => set(field, undefined) : undefined)
	/** A row of the group, by its field: found by a test as the field it sets */
	const field = (name: GameplayField, row: JSX.Element) => (
		<div data-gameplay-field={name} data-gameplay-own={own(name) ? '' : undefined}>
			{row}
		</div>
	)
	/** Whether it hides and burns, and where that is set, in a line */
	const summary = () =>
		`${now().conceals ? 'hides' : 'hides nobody'} · ${(now().flammable ?? 0) > 0 ? `burns ${now().burns ?? 6} s` : 'never burns'} · ${props.target === 'game' ? 'every map' : 'this map'}`
	return (
		<LookFold title='Gameplay' summary={summary}>
			<div class='grid gap-px' data-foliage-gameplay={`${props.layer}:${props.value}`}>
				{field(
					'conceals',
					<ToggleRow
						label={FIELDS.conceals.label}
						hint={FIELDS.conceals.hint}
						value={now().conceals === true}
						onChange={(on) => set('conceals', on)}
						reset={reset('conceals')}
					/>
				)}
				{field(
					'concealsTaller',
					<ToggleRow
						label={FIELDS.concealsTaller.label}
						hint={FIELDS.concealsTaller.hint}
						value={now().concealsTaller !== false}
						onChange={(on) => set('concealsTaller', on)}
						reset={reset('concealsTaller')}
					/>
				)}
				{field(
					'height',
					<NumberRow
						label={FIELDS.height.label}
						hint={FIELDS.height.hint}
						value={said().height}
						fallback={now().height ?? 1}
						min={0}
						step={0.1}
						onChange={(to) => set('height', to)}
						reset={reset('height')}
					/>
				)}
				{field(
					'speed',
					<NumberRow
						label={`${FIELDS.speed.label} %`}
						hint={FIELDS.speed.hint}
						value={said().speed === undefined ? undefined : Math.round((1 - said().speed!) * 100)}
						fallback={Math.round((1 - (now().speed ?? 1)) * 100)}
						min={0}
						max={100}
						step={5}
						onChange={(to) => set('speed', to === undefined ? undefined : Math.round((1 - Math.min(Math.max(to, 0), 100) / 100) * 100) / 100)}
						reset={reset('speed')}
					/>
				)}
				{field(
					'flammable',
					<NumberRow
						label={FIELDS.flammable.label}
						hint={FIELDS.flammable.hint}
						value={said().flammable}
						fallback={now().flammable ?? 0}
						min={0}
						max={1}
						step={0.1}
						onChange={(to) => set('flammable', to === undefined ? undefined : Math.min(Math.max(to, 0), 1))}
						reset={reset('flammable')}
					/>
				)}
				{field(
					'burns',
					<NumberRow
						label={`${FIELDS.burns.label} (s)`}
						hint={FIELDS.burns.hint}
						value={said().burns}
						fallback={now().burns ?? 6}
						min={0}
						step={1}
						onChange={(to) => set('burns', to)}
						reset={reset('burns')}
					/>
				)}
				{field(
					'fuel',
					<NumberRow
						label={FIELDS.fuel.label}
						hint={FIELDS.fuel.hint}
						value={said().fuel}
						fallback={now().fuel ?? 1}
						min={0}
						step={0.1}
						onChange={(to) => set('fuel', to)}
						reset={reset('fuel')}
					/>
				)}
				{field(
					'regrows',
					<NumberRow
						label={`${FIELDS.regrows.label} (s)`}
						hint={FIELDS.regrows.hint}
						value={typeof said().regrows === 'number' ? said().regrows : undefined}
						fallback={typeof now().regrows === 'number' ? (now().regrows as number) : undefined}
						placeholder='never'
						min={0}
						step={5}
						// emptied: never, said as such where what is under grows back; else nothing said
						onChange={(to) =>
							set(
								'regrows',
								to !== undefined ? to : typeof styles().ruleUnder(props.layer, props.value, 'regrows', props.target) === 'number' ? false : undefined
							)
						}
						reset={reset('regrows')}
					/>
				)}
				{field(
					'grows',
					<NumberRow
						label={`${FIELDS.grows.label} (s)`}
						hint={FIELDS.grows.hint}
						value={said().grows}
						fallback={now().grows ?? 10}
						min={0}
						step={1}
						onChange={(to) => set('grows', to)}
						reset={reset('grows')}
					/>
				)}
				{field(
					'trample',
					<ChoiceRow
						label={FIELDS.trample.label}
						hint={FIELDS.trample.hint}
						value={now().trample ?? 'none'}
						options={TRAMPLE}
						onChange={(to) => set('trample', to === 'crush' ? 'crush' : 'none')}
						reset={reset('trample')}
					/>
				)}
				<p class={note}>What the game's rules make of it (foliagePack): shown, kept and played here at once, the game played here too</p>
			</div>
		</LookFold>
	)
}
