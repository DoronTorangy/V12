import { Show } from 'solid-js'
import { lookAt } from '#editor/editor/foliageLook'
import { asDegrees, asPercent } from '../rows'
import { LookChoice, LookFold, LookMore, LookNumber, LookRange, LookToggle, useLook } from './lookRows'

/**
 * Grass and bushes › Rotation: how each is turned about, how far it turns to face downwind, how far it leans and which
 * way, and whether it stands upright on a slope
 */
export function Rotation() {
	const look = useLook()
	const models = () => look.kind() === 'models'
	const leanTo = () => lookAt(look.look(), ['rotation', 'leanTo'])
	/** How far it leans at most, where it says between two: the greatest */
	const lean = () => {
		const value = lookAt(look.look(), ['rotation', 'lean'])
		return Array.isArray(value) ? Math.max(value[0], value[1]) : typeof value === 'number' ? value : models() ? 6 : 0
	}
	/** Which way it is turned and how far it leans, in a line */
	const summary = () => {
		const yaw = lookAt(look.look(), ['rotation', 'yaw'])
		const turned = typeof yaw === 'number' ? `${yaw}°` : Array.isArray(yaw) ? `${yaw[0]}–${yaw[1]}°` : '0–360°'
		return `turned ${turned} · lean ${lean()}°`
	}
	return (
		<LookFold title='Rotation' paths={[['rotation']]} summary={summary}>
			<LookRange
				path={['rotation', 'yaw']}
				label='Turned'
				hint='How each is turned about, in degrees: each its own between the two, one way for all where both are the same'
				min={0}
				max={360}
				step={5}
				fallback={[0, 360]}
				shown={asDegrees}
			/>

			<LookNumber
				path={['rotation', 'lean']}
				label='Lean'
				hint='How far each leans, at most, in degrees'
				min={0}
				max={45}
				step={1}
				fallback={lean()}
				shown={asDegrees}
			/>
			<LookMore>
				<LookNumber
					path={['rotation', 'faceWind']}
					label='Faces the wind'
					hint='How far each turns to face downwind as it is laid, 0 for not at all'
					min={0}
					max={1}
					step={0.05}
					fallback={0}
					shown={asPercent}
				/>
				<LookChoice
					path={['rotation', 'leanTo']}
					label='Leans towards'
					hint='Which way each leans: each its own, downwind, or one way for all (degrees around from north, as the wind’s)'
					fallback='random'
					shownAs={(value) => (typeof value === 'number' ? 'way' : (value as string | undefined))}
					options={[
						{ value: 'random', label: 'Each its own' },
						{ value: 'wind', label: 'Downwind' },
						{ value: 'way', label: 'One way' }
					]}
					parse={(value) => (value === 'way' ? (typeof leanTo() === 'number' ? leanTo() : 0) : value)}
				/>
				<Show when={typeof leanTo() === 'number'}>
					<LookNumber
						path={['rotation', 'leanTo']}
						label='Leans to'
						hint='The way all of it leans, in degrees around from north, as the wind’s'
						min={0}
						max={360}
						step={5}
						fallback={0}
						shown={asDegrees}
					/>
				</Show>
				<LookToggle
					path={['rotation', 'upright']}
					label='Upright on slopes'
					hint='Stands upright on a slope (as it always did); off, at right angles to the ground under it'
					fallback
				/>
			</LookMore>
		</LookFold>
	)
}
