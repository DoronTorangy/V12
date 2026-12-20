import { asPercent } from '../rows'
import { lookAt } from '#editor/editor/foliageLook'
import { LookFold, LookMore, LookNumber, LookRange, useLook } from './lookRows'

/**
 * Grass and bushes › Size: how tall it stands, how much each differs in size and in width, bigger in patches, smaller
 * towards the edge of where it grows
 */
export function Size() {
	const look = useLook()
	const models = () => look.kind() === 'models'
	/** How tall, and how much each differs, in a line */
	const summary = () => {
		const height = lookAt(look.look(), ['height'])
		const each = lookAt(look.look(), ['sizes', 'each'])
		const [small, big] = Array.isArray(each) ? each : [0.8, 1.25]
		const tall = typeof height === 'number' ? height : models() ? 0 : 0.6
		return `${tall === 0 ? 'as made' : `${tall.toFixed(2).replace(/\.?0+$/, '')} tall`} · ${Math.round(small * 100)}–${Math.round(big * 100)}%`
	}
	return (
		<LookFold title='Size' open paths={[['height'], ['sizes']]} summary={summary}>
			<LookNumber
				path={['height']}
				label='Height'
				hint={
					models()
						? 'How tall each model stands, in world units (a cell is one): 0 for as the model was made'
						: 'How tall the grass stands, in world units (a cell is one)'
				}
				min={0}
				max={4}
				step={0.05}
				fallback={models() ? 0 : 0.6}
				shown={(value) => (value === 0 ? 'As made' : value.toFixed(2))}
			/>
			<LookRange
				path={['sizes', 'each']}
				label='Each its size'
				hint='How much each differs in size: the smallest and the biggest, of its height'
				min={0.2}
				max={3}
				step={0.05}
				fallback={[0.8, 1.25]}
				shown={asPercent}
			/>
			<LookMore>
				<LookRange
					path={['sizes', 'width']}
					label='Each its width'
					hint='How wide each is for its height: the narrowest and the widest, of as it is made'
					min={0.2}
					max={3}
					step={0.05}
					fallback={[1, 1]}
					shown={asPercent}
				/>
				<LookNumber
					path={['sizes', 'noise']}
					sub='amount'
					label='Bigger in patches'
					hint='Bigger in places and smaller in others, by patches over the field: how much, 0 for not at all'
					min={0}
					max={1}
					step={0.05}
					fallback={0}
					shown={asPercent}
				/>
				<LookNumber
					path={['sizes', 'noise']}
					sub='scale'
					base={{ amount: 0.3 }}
					label='Patches across'
					hint='How far across a patch of bigger and smaller is, in cells: the look’s own patches (Placing) when not said, so that size, colour and thickness agree'
					min={1}
					max={64}
					step={1}
					fallback={8}
				/>
				<LookNumber
					path={['sizes', 'edge']}
					sub='cells'
					base={{ to: 0.5 }}
					label='Smaller at the edge'
					hint='Smaller towards the edge of where it grows: over how many cells from the edge, 0 for not at all'
					min={0}
					max={8}
					step={0.5}
					fallback={0}
				/>
				<LookNumber
					path={['sizes', 'edge']}
					sub='to'
					base={{ cells: 2 }}
					label='Size at the edge'
					hint='How big it is at the very edge, of its size'
					min={0}
					max={1}
					step={0.05}
					fallback={1}
					shown={asPercent}
				/>
			</LookMore>
		</LookFold>
	)
}
