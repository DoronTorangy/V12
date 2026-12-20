import { asPercent } from '../rows'
import { lookAt } from '#editor/editor/foliageLook'
import { LookFold, LookMore, LookNumber, LookText, useLook } from './lookRows'

/** Grass and bushes › Sound and leaves: the sound of moving through it, how loud, and the leaves flying off as one does */
export function SoundLeaves() {
	const look = useLook()
	/** The sound of moving through it, in a line: the client's own rustle, a sound of the game's, or none */
	const summary = () => {
		const sound = lookAt(look.look(), ['sound'])
		return sound === false ? 'silent' : typeof sound === 'string' ? sound.replace(/^.*\//, '') : 'rustle'
	}
	return (
		<LookFold title='Sound and leaves' paths={[['sound'], ['volume'], ['leaves']]} summary={summary}>
			<LookText
				path={['sound']}
				label='Sound'
				hint='A sound of the game’s played as one moves through it: the client’s own rustle when empty'
				placeholder='rustle'
				accepts={['sound']}
			/>
			<LookMore>
				<LookNumber
					path={['volume']}
					label='Loudness'
					hint='How loud it is: 100% the loudest'
					min={0}
					max={1}
					step={0.05}
					fallback={0.7}
					shown={asPercent}
				/>
				<LookText
					path={['leaves']}
					label='Leaves'
					hint='An effect of the game’s played where one steps in, and now and then as one moves in it: leaves (the ready-made one). None when empty'
					placeholder='none'
					empty={false}
				/>
			</LookMore>
		</LookFold>
	)
}
