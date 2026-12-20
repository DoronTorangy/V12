import { asPercent } from '../rows'
import { lookAt } from '#editor/editor/foliageLook'
import { LookFold, LookMore, LookNumber, useLook } from './lookRows'

const cells = (value: number) => (value === 0 ? 'None' : `${value}`)

/**
 * Grass and bushes › Distance: drawn by its distance from the camera, a chunk of the map at a time: every one near, fewer
 * and lighter from a distance, the fewest further on, none past the last; what each keeps, and how wide they fade
 */
export function Distance() {
	const look = useLook()
	/** From how far fewer are drawn, in a line: every one where it never thins */
	const summary = () => {
		const mid = lookAt(look.look(), ['levels', 'mid'])
		const far = lookAt(look.look(), ['levels', 'far'])
		if (typeof mid !== 'number' || mid <= 0) return 'every one'
		return `fewer from ${mid}${typeof far === 'number' && far > 0 ? ` · fewest from ${far}` : ''}`
	}
	return (
		<LookFold title='Distance' paths={[['levels']]} summary={summary}>
			<LookNumber
				path={['levels', 'mid']}
				label='Fewer from'
				hint='From this far from the camera, in cells, fewer are drawn, each lighter: 0 for every one at every distance'
				min={0}
				max={200}
				step={2}
				fallback={0}
				shown={cells}
			/>
			<LookNumber
				path={['levels', 'far']}
				label='Fewest from'
				hint='From this far, in cells, the fewest are drawn (Kept far)'
				min={0}
				max={300}
				step={2}
				fallback={0}
				shown={cells}
			/>
			<LookMore>
				<LookNumber
					path={['levels', 'cull']}
					label='None past'
					hint='Past this far, in cells, none at all: 0 for never'
					min={0}
					max={400}
					step={5}
					fallback={0}
					shown={(value) => (value === 0 ? 'Never' : `${value}`)}
				/>
				<LookNumber
					path={['levels', 'midKeeps']}
					label='Kept further off'
					hint='The part drawn between Fewer from and Fewest from. When not said, fewer and fewer down to Kept far'
					min={0}
					max={1}
					step={0.05}
					fallback={1}
					shown={asPercent}
				/>
				<LookNumber
					path={['levels', 'farKeeps']}
					label='Kept far'
					hint='The part drawn from Fewest from on'
					min={0}
					max={1}
					step={0.05}
					fallback={0.25}
					shown={asPercent}
				/>
				<LookNumber
					path={['levels', 'fade']}
					label='Fades over'
					hint='Over how many cells one distance fades into the next'
					min={0}
					max={32}
					step={1}
					fallback={4}
				/>
			</LookMore>
		</LookFold>
	)
}
