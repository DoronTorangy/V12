import { Show } from 'solid-js'
import { asPercent } from '../rows'
import { lookAt } from '#editor/editor/foliageLook'
import { LookChoice, LookFold, LookMore, LookNumber, LookToggle, useLook } from './lookRows'

/**
 * Grass and bushes › Light, of tall grass: whether shadows fall on it, lit as if every blade faced up or by the way each
 * faces, light through the tips from behind, how much it shines, and how far up from the foot it fades into the ground
 */
export function Light() {
	const look = useLook()
	const share = (field: string) => {
		const value = lookAt(look.look(), ['light', field])
		return Math.round((typeof value === 'number' ? value : 0) * 100)
	}
	/** How much light comes through and how much it shines, in a line */
	const summary = () => `through ${share('translucency')}% · shine ${share('specular')}%`
	return (
		<Show when={look.kind() === 'grass'}>
			<LookFold title='Light' paths={[['light']]} summary={summary}>
				<LookNumber
					path={['light', 'translucency']}
					label='Light through'
					hint='How much light comes through the tips from behind: 0 for none'
					min={0}
					max={1}
					step={0.05}
					fallback={0}
					shown={asPercent}
				/>
				<LookMore>
					<LookToggle
						path={['light', 'shadows']}
						label='Shadows fall on it'
						hint='Shadows of what stands around fall on the grass: off as the grass always was (a mesh of its own a chunk where styles differ)'
						fallback={false}
					/>
					<LookChoice
						path={['light', 'normals']}
						label='Lit as'
						hint='As if every blade faced up (soft and even), or by the way each faces (a mesh of its own)'
						fallback='up'
						options={[
							{ value: 'up', label: 'Facing up' },
							{ value: 'true', label: 'As each faces' }
						]}
					/>
					<LookNumber
						path={['light', 'specular']}
						label='Shine'
						hint='How much it shines in the sun: 0 for not at all'
						min={0}
						max={1}
						step={0.05}
						fallback={0}
						shown={asPercent}
					/>
					<LookNumber
						path={['light', 'footFade']}
						label='Fades at the foot'
						hint='How far up from the foot it fades into the ground, of its height: 0 for not at all'
						min={0}
						max={1}
						step={0.05}
						fallback={0}
						shown={asPercent}
					/>
				</LookMore>
			</LookFold>
		</Show>
	)
}
