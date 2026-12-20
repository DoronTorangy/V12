import { Show } from 'solid-js'
import { LOOK_TAKES, lookAt } from '#editor/editor/foliageLook'
import { asPercent } from '../rows'
import { LookColour, LookFold, LookMore, LookNumber, LookText, useLook } from './lookRows'

/**
 * Grass and bushes › Ruined: how tall cut grass stands, the colours crushed and burnt grass turn, and the paint left on
 * the ground under what is cut and burnt. Shown once the maps' reader takes it (`LOOK_TAKES.ruined`): a map or
 * `cellLayers.json` that says it would not load before
 */
export function Ruined() {
	const look = useLook()
	/** How tall cut grass stands, in a line */
	const summary = () => {
		const stubble = lookAt(look.look(), ['ruined', 'stubble'])
		return `cut to ${Math.round((typeof stubble === 'number' ? stubble : 0.15) * 100)}%`
	}
	return (
		<Show when={LOOK_TAKES.ruined}>
			<LookFold title='Ruined' paths={[['ruined']]} summary={summary}>
				<LookNumber
					path={['ruined', 'stubble']}
					label='Cut to'
					hint='How tall cut grass stands, of its height: a cut bush is a stump of that share'
					min={0}
					max={1}
					step={0.05}
					fallback={0.15}
					shown={asPercent}
				/>
				<LookColour path={['ruined', 'crushed']} label='Crushed' hint='The colour crushed grass turns towards' fallback={[0.45, 0.38, 0.2]} />
				<LookColour path={['ruined', 'burnt']} label='Burnt' hint='The colour of what is burnt' fallback={[0.06, 0.05, 0.04]} />
				<LookMore>
					<LookText
						path={['ruined', 'paint']}
						sub='cut'
						label='Paint under cut'
						hint='A paint of the ground’s, by its name, under what is cut (mown stripes): none when empty'
						placeholder='none'
						empty={false}
					/>
					<LookText
						path={['ruined', 'paint']}
						sub='burnt'
						label='Paint under burnt'
						hint='A paint of the ground’s, by its name, under what is burnt: ash when not said, none when emptied'
						placeholder='ash'
						empty={false}
					/>
				</LookMore>
			</LookFold>
		</Show>
	)
}
