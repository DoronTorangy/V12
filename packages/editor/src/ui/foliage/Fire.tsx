import { Show } from 'solid-js'
import { LOOK_TAKES, lookAt } from '#editor/editor/foliageLook'
import { LookColour, LookFold, LookGroupSwitch, LookMore, LookNumber, LookText, LookToggle, useLook } from './lookRows'

/**
 * Grass and bushes › Fire: how it burns on the screen: the flames along the front, the smoke over it and embers flying
 * off (effects of the view's by name), whether the front lights what is around it, the colour of a blade's glowing edge,
 * how bright and smoky it burns, how dark the ash it leaves, the sound of it burning and of a cell catching. Shown once the maps' reader takes it (`LOOK_TAKES.fire`)
 */
export function Fire() {
	const look = useLook()
	const on = () => lookAt(look.look(), ['fire']) !== false
	/** Whether it burns on the screen, and how bright, in a line */
	const summary = () => {
		if (!on()) return 'off'
		const bright = lookAt(look.look(), ['fire', 'bright'])
		return typeof bright === 'number' && bright !== 1 ? `on · ${Math.round(bright * 100)}% bright` : 'on'
	}
	return (
		<Show when={LOOK_TAKES.fire}>
			<LookFold title='Fire' paths={[['fire']]} summary={summary}>
				<LookGroupSwitch
					group='fire'
					label='Burns on the screen'
					hint='Flames, smoke, light and sound where it burns: off for none of them (the rules burn it all the same)'
				/>
				<Show when={on()}>
					<LookText
						path={['fire', 'flames']}
						label='Flames'
						hint='The flames along the front, an effect by name: low flames over the ground when not said, none when emptied'
						placeholder='grass flames'
						empty={false}
					/>
					<LookColour
						path={['fire', 'color']}
						label='Glowing edge'
						hint='The colour of the glowing edge as a blade chars: light added, so no alpha (how strong is Bright)'
						fallback={[1, 0.45, 0.12]}
						alpha={false}
					/>
					<LookNumber
						path={['fire', 'bright']}
						label='Bright'
						hint='How big and bright it burns, 1 as made: dry grass a little over'
						min={0}
						max={3}
						step={0.05}
						fallback={1}
					/>
					<LookMore>
						<LookText
							path={['fire', 'smoke']}
							label='Smoke'
							hint='The smoke over it, an effect by name: the ready-made smoke when not said, none when emptied'
							placeholder='smoke'
							empty={false}
						/>
						<LookText
							path={['fire', 'embers']}
							label='Embers'
							hint='Embers flying off it, an effect by name: the ready-made embers when not said, none when emptied'
							placeholder='embers'
							empty={false}
						/>
						<LookToggle path={['fire', 'light']} label='Lights around' hint='Whether the front lights what is around it' fallback />
						<LookNumber
							path={['fire', 'smoky']}
							label='Smoky'
							hint='How much smoke it gives, 1 as made, 0 for none: a thicket over 1'
							min={0}
							max={3}
							step={0.05}
							fallback={1}
						/>
						<LookNumber
							path={['fire', 'scorch']}
							label='Ash'
							hint='How dark the ash it leaves on the ground is, 0 to 1'
							min={0}
							max={1}
							step={0.05}
							fallback={1}
						/>
						<LookText
							path={['fire', 'sound']}
							label='Sound'
							hint='The sound of it burning, looped, louder the more burns near the camera, by name: a crackle when not said, none when emptied'
							accepts={['sound']}
							empty={false}
						/>
						<LookText
							path={['fire', 'catches']}
							label='Catching'
							hint='The sound of a cell catching where you look, by name: a whoosh when not said, none when emptied'
							accepts={['sound']}
							empty={false}
						/>
					</LookMore>
				</Show>
			</LookFold>
		</Show>
	)
}
