import { For, Show } from 'solid-js'
import { lookAt } from '#editor/editor/foliageLook'
import { asPercent, SliderRow } from '../rows'
import { LookChoice, LookField, LookFold, LookMore, LookNumber, LookText, useLook } from './lookRows'

const LEVELS = ['near', 'further', 'far'] as const

/** The kinds of a tuft, by what they are called */
const KINDS: Record<string, string> = { tuft: 'Tuft', blade: 'Blades', cross: 'Crossed cards', mesh: 'A model' }

/**
 * Grass and bushes › Shape, of tall grass: what a tuft is (the tuft the grass always was, blades that taper and curve,
 * crossed cards with a picture, a model), its blades, how wide, how they taper, curve, droop and spread, their parts by
 * the distance, a cross's cards and picture, a mesh's model
 */
export function Shape() {
	const look = useLook()
	const kind = () => (lookAt(look.look(), ['shape', 'kind']) as string | undefined) ?? 'tuft'
	const segments = (): [number, number, number] => {
		const value = lookAt(look.look(), ['shape', 'segments'])
		if (typeof value === 'number') return [value, value, value]
		return Array.isArray(value) && value.length === 3 ? [value[0], value[1], value[2]] : [3, 2, 1]
	}
	const number = (field: string, fallback: number) => {
		const value = lookAt(look.look(), ['shape', field])
		return typeof value === 'number' ? value : fallback
	}
	/** What a tuft is, in a line: its kind and what matters most of it */
	const summary = () => {
		const name = KINDS[kind()] ?? kind()
		if (kind() === 'cross') return `${name} · ${number('cards', 2)}`
		if (kind() === 'mesh')
			return `${name}${typeof lookAt(look.look(), ['shape', 'src']) === 'string' ? ` · ${String(lookAt(look.look(), ['shape', 'src'])).replace(/^.*\//, '')}` : ''}`
		return `${name} · ${number('blades', 5)} · ${number('width', 0.09).toFixed(2)} wide`
	}
	return (
		<Show when={look.kind() === 'grass'}>
			<LookFold title='Shape' paths={[['shape']]} summary={summary}>
				<LookChoice
					path={['shape', 'kind']}
					label='Kind'
					hint='What a tuft is: flat blades from one foot (the tuft the grass always was), blades that taper and curve, two or three crossed cards with a picture, or a model of the game’s'
					fallback='tuft'
					options={[
						{ value: 'tuft', label: 'Tuft' },
						{ value: 'blade', label: 'Blades' },
						{ value: 'cross', label: 'Crossed cards' },
						{ value: 'mesh', label: 'A model' }
					]}
				/>
				<Show when={kind() === 'tuft' || kind() === 'blade'}>
					<LookNumber path={['shape', 'blades']} label='Blades' hint='Blades to a tuft' min={1} max={16} step={1} fallback={5} />
					<LookNumber
						path={['shape', 'width']}
						label='Blade width'
						hint='How wide a blade is at its foot, of a tuft a unit tall'
						min={0.01}
						max={0.4}
						step={0.01}
						fallback={0.09}
						shown={(value) => value.toFixed(2)}
					/>
					<LookNumber
						path={['shape', 'curve']}
						label='Curve'
						hint='How far the tip of a blade leans out from its foot, of a tuft a unit tall: below 0, inwards'
						min={-1}
						max={1}
						step={0.05}
						fallback={0.3}
						shown={(value) => value.toFixed(2)}
					/>
				</Show>
				<Show when={kind() === 'cross'}>
					<LookChoice
						path={['shape', 'cards']}
						label='Cards'
						hint='How many cards are crossed in a tuft'
						fallback='2'
						options={[
							{ value: '2', label: 'Two' },
							{ value: '3', label: 'Three' }
						]}
						parse={Number}
					/>
					<LookText
						path={['shape', 'texture']}
						label='Picture'
						hint='The picture on the cards, by its path under the game’s assets: textures/fern.png'
						placeholder='textures/fern.png'
						accepts={['texture']}
					/>
				</Show>
				<Show when={kind() === 'mesh'}>
					<LookText
						path={['shape', 'src']}
						label='Model'
						hint='The model a tuft is, as a model of the game’s is named: forest/fern.glb'
						placeholder='forest/fern.glb'
						accepts={['model']}
					/>
				</Show>
				<Show when={kind() !== 'mesh'}>
					<LookMore>
						<Show when={kind() === 'tuft' || kind() === 'blade'}>
							<LookNumber
								path={['shape', 'spread']}
								label='Spread'
								hint='How far apart the feet of a tuft’s blades stand, of a tuft a unit tall: 0 for one foot'
								min={0}
								max={1}
								step={0.02}
								fallback={0}
								shown={(value) => value.toFixed(2)}
							/>
						</Show>
						<Show when={kind() === 'blade'}>
							<LookNumber
								path={['shape', 'taper']}
								label='Taper'
								hint='How much a blade narrows to its tip: 0 as wide as its foot, 100% a point'
								min={0}
								max={1}
								step={0.05}
								fallback={1}
								shown={asPercent}
							/>
							<LookNumber
								path={['shape', 'droop']}
								label='Droop'
								hint='How far the tip of a blade hangs down past its highest point: 0 for not at all'
								min={0}
								max={1}
								step={0.05}
								fallback={0}
								shown={asPercent}
							/>
							<For each={LEVELS}>
								{(level, i) => (
									<LookField path={['shape', 'segments']} label='Parts' current={segments}>
										<SliderRow
											label={`Parts ${level}`}
											title={`Parts along a blade ${level === 'near' ? 'near the camera' : level === 'further' ? 'further off' : 'far away'}, 1 to 4: fewer is lighter to draw, more bend smoother`}
											value={segments()[i()]}
											min={1}
											max={4}
											step={1}
											onChange={(parts) =>
												look.set(
													['shape', 'segments'],
													segments().map((each, k) => (k === i() ? parts : each)),
													`Change the parts of a blade of ${look.name.toLowerCase()}`,
													`shape.segments.${i()}`
												)
											}
										/>
									</LookField>
								)}
							</For>
						</Show>
						<Show when={kind() === 'cross'}>
							<LookNumber
								path={['shape', 'alphaCutoff']}
								label='Cut-off'
								hint='How see-through a pixel of the picture is before it is left out'
								min={0}
								max={1}
								step={0.05}
								fallback={0.5}
								shown={asPercent}
							/>
						</Show>
					</LookMore>
				</Show>
			</LookFold>
		</Show>
	)
}
