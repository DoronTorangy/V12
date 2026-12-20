import { Show } from 'solid-js'
import { LOOK_TAKES, lookAt } from '#editor/editor/foliageLook'
import { asPercent } from '../rows'
import { LookChoice, LookFold, LookGroupSwitch, LookMore, LookNumber, LookToggle, useLook } from './lookRows'

const WHO = [
	{ value: 'all', label: 'Every unit seen' },
	{ value: 'friends', label: 'Own and allies’' },
	{ value: 'none', label: 'Nobody' }
]

/**
 * Grass and bushes › Walked on: whether it is moved by who goes through it, how far it bends away and around, how it
 * wobbles and settles, how much harder as one steps in, and whose units move it. Where the maps' reader takes it
 * (`LOOK_TAKES.walked`), whether the grass lies down under feet, stands again and leaves a trail; until then these rows
 * are not shown and the rest are written as `shake`
 */
export function Walked() {
	const look = useLook()
	const on = () => lookAt(look.look(), ['walked']) !== false
	const share = (field: string, fallback: number) => {
		const value = lookAt(look.look(), ['walked', field])
		return Math.round((typeof value === 'number' ? value : fallback) * 100)
	}
	/** Whether it is moved, how far it bends and lies down, in a line */
	const summary = () => (on() ? `bends ${share('bend', 1)}%${share('flatten', 0) > 0 ? ` · lies ${share('flatten', 0)}%` : ''}` : 'off')
	return (
		<LookFold title='Walked on' paths={[['walked']]} summary={summary}>
			<LookGroupSwitch
				group='walked'
				label='Moved by who goes in'
				hint='Units going into it and moving in it bend it away and set it wobbling, settling as a spring does'
			/>
			<Show when={on()}>
				<LookNumber
					path={['walked', 'bend']}
					label='Bends'
					hint='How far it bends away as one goes through: 100% as made'
					min={0}
					max={3}
					step={0.05}
					fallback={1}
					shown={asPercent}
				/>
				{/* what the maps' reader does not take yet: shown once it does */}
				<Show when={LOOK_TAKES.walked}>
					<LookNumber
						path={['walked', 'flatten']}
						label='Lies down'
						hint='How far grass lies down under feet: 0 not at all, 100% flat'
						min={0}
						max={1}
						step={0.05}
						fallback={0}
						shown={asPercent}
					/>
					<LookNumber
						path={['walked', 'recover']}
						label='Stands again in'
						hint='Seconds laid grass takes to stand again: 0 for never, until it is grown again'
						min={0}
						max={60}
						step={1}
						fallback={8}
						shown={(value) => (value === 0 ? 'Never' : `${value} s`)}
					/>
				</Show>
				<LookMore>
					<LookNumber
						path={['walked', 'radius']}
						label='Bent around'
						hint='How far around one in it it bends, in world units (a cell is one)'
						min={0.3}
						max={5}
						step={0.1}
						fallback={1.6}
						shown={(value) => value.toFixed(1)}
					/>
					<LookNumber
						path={['walked', 'settle']}
						label='Settles in'
						hint='About how many seconds the wobble takes to settle once nobody moves it'
						min={0.1}
						max={5}
						step={0.1}
						fallback={1.2}
						shown={(value) => `${value.toFixed(1)} s`}
					/>
					<LookNumber
						path={['walked', 'entry']}
						label='Stepping in'
						hint='How much harder it shakes as one steps in than as one moves about in it'
						min={0}
						max={5}
						step={0.1}
						fallback={2}
						shown={(value) => `${value.toFixed(1)}×`}
					/>
					<LookChoice
						path={['walked', 'who']}
						label='Moved by'
						hint='Of the units the player sees. One hidden from the player never moves it, unless the rules tell of it (ConcealmentOptions.rustle)'
						fallback='all'
						shownAs={(value) => (typeof value === 'string' ? value : 'all')}
						options={WHO}
					/>
					<Show when={LOOK_TAKES.walked}>
						<LookNumber
							path={['walked', 'wobble']}
							label='Wobbles'
							hint='How much it wobbles as it is let go: 100% as made'
							min={0}
							max={3}
							step={0.05}
							fallback={1}
							shown={asPercent}
						/>
						<LookToggle
							path={['walked', 'trail']}
							label='Leaves a trail'
							hint='One moving through leaves a trail of laid grass behind (with Lies down)'
							fallback
						/>
					</Show>
				</LookMore>
			</Show>
		</LookFold>
	)
}
