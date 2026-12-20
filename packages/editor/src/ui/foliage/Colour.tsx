import { For, Show } from 'solid-js'
import { Button } from '@v12-engine/client/kit'
import { lookAt } from '#editor/editor/foliageLook'
import { asPercent, ColourRow, SliderRow } from '../rows'
import { LookColour, LookField, LookFold, LookMore, LookNumber, useLook } from './lookRows'

type Rgb = [number, number, number]
/** A colour up the blade: with how much of it is seen, where it says */
type Rgba = Rgb | [number, number, number, number]

/** The grass's colours when nothing says them: the client's own */
export const FOOT: Rgb = [0.2, 0.42, 0.12]
/** The colour of the tips when nothing says it */
export const TIP: Rgb = [0.55, 0.72, 0.28]

/**
 * Grass and bushes › Colour: the colours at the foot and at the tips of the blades and between them, how much each
 * differs in lightness, hue and strength, patches of another colour over the field (dry spots), the ground's colour taken
 * up, dried out, and a colour everything is multiplied by (models too)
 */
export function Colour() {
	const look = useLook()
	const grass = () => look.kind() === 'grass'
	const stops = (): { at: number; color: Rgba }[] => {
		const value = lookAt(look.look(), ['colors', 'stops'])
		return Array.isArray(value) ? value.map((each) => ({ at: each.at, color: [...each.color] as Rgba })) : []
	}
	const setStops = (list: { at: number; color: Rgba }[], name: string, merge?: string) =>
		look.set(['colors', 'stops'], list.length ? [...list].sort((a, b) => a.at - b.at) : undefined, name, merge)
	/** A colour of the look as drawn, or what it is when nothing says it */
	const colour = (field: string, fallback: readonly number[]): readonly number[] => {
		const value = lookAt(look.look(), ['colors', field])
		return Array.isArray(value) ? value : fallback
	}
	/** The foot's, the tips' and the tint's colours, each a swatch */
	const summary = () => (
		<span class='inline-flex items-center gap-1'>
			<Show when={grass()}>
				<Swatch color={colour('foot', FOOT)} name='Foot' />
				<Swatch color={colour('tip', TIP)} name='Tips' />
			</Show>
			<Swatch color={colour('tint', [1, 1, 1])} name='Tint' />
		</span>
	)
	return (
		<LookFold title='Colour' open paths={[['colors']]} summary={summary}>
			<Show when={grass()}>
				<LookColour path={['colors', 'foot']} label='Foot' hint='The colour at the foot of the blades' fallback={FOOT} />
				<LookColour path={['colors', 'tip']} label='Tips' hint='The colour at the tips of the blades' fallback={TIP} />
			</Show>
			<LookColour
				path={['colors', 'tint']}
				label='Tint'
				hint='A colour everything is multiplied by, models too: white for none'
				fallback={[1, 1, 1]}
			/>
			<LookMore>
				<Show when={grass()}>
					<LookField path={['colors', 'stops']} label='Colours between' current={stops}>
						<div class='grid gap-1' data-look-stops>
							<For each={stops()}>
								{(stop, i) => (
									<div class='flex items-center gap-1' data-look-stop={i()}>
										<div class='min-w-0 flex-1'>
											<SliderRow
												label='Height up'
												title='Where up the blade this colour is, from the foot to the tip'
												value={stop.at}
												min={0}
												max={1}
												step={0.05}
												shown={asPercent}
												onChange={(at) =>
													setStops(
														stops().map((each, k) => (k === i() ? { ...each, at } : each)),
														'Move a colour of the blades',
														`colors.stops.${i()}.at`
													)
												}
											/>
										</div>
										<ColourRow
											alpha
											label=''
											hint='The colour at that height, and how much of it is seen there'
											value={stop.color}
											onChange={(color) =>
												setStops(
													stops().map((each, k) => (k === i() ? { ...each, color } : each)),
													'Change a colour of the blades'
												)
											}
										/>
										<Button
											size='icon-sm'
											variant='ghost'
											aria-label='Take this colour away'
											tip='Takes this colour away from the blades'
											onClick={() =>
												setStops(
													stops().filter((_, k) => k !== i()),
													'Take a colour of the blades away'
												)
											}
										>
											×
										</Button>
									</div>
								)}
							</For>
							<Button
								size='sm'
								variant='ghost'
								tip='Another colour up the blades, between the foot’s and the tip’s'
								data-look-stop-add
								onClick={() => setStops([...stops(), { at: 0.5, color: [...TIP] as Rgb }], 'Add a colour to the blades')}
							>
								+ Colour between
							</Button>
						</div>
					</LookField>
				</Show>
				<LookNumber
					path={['colors', 'vary']}
					label='Lighter, darker'
					hint='How much lighter and darker each is than the next, 0 for all alike'
					min={0}
					max={1}
					step={0.01}
					fallback={0.12}
					shown={asPercent}
				/>
				<Show when={grass()}>
					<LookNumber
						path={['colors', 'hue']}
						label='Hue'
						hint='How much each differs in hue: 100% all the way round the wheel'
						min={0}
						max={0.5}
						step={0.01}
						fallback={0}
						shown={asPercent}
					/>
					<LookNumber
						path={['colors', 'saturation']}
						label='Strength'
						hint='How much each differs in how strong its colour is'
						min={0}
						max={1}
						step={0.01}
						fallback={0}
						shown={asPercent}
					/>
				</Show>
				<LookNumber
					path={['colors', 'patches']}
					sub='amount'
					base={{ to: [0.6, 0.55, 0.3] }}
					label='Patches'
					hint='Patches of another colour over the field (dry spots): how far towards it they turn at most, 0 for none'
					min={0}
					max={1}
					step={0.05}
					fallback={0}
					shown={asPercent}
				/>
				<LookColour
					path={['colors', 'patches']}
					sub='to'
					base={{ amount: 0.3 }}
					label='Patches turn to'
					hint='The colour the patches turn towards'
					fallback={[0.6, 0.55, 0.3]}
				/>
				<LookNumber
					path={['colors', 'patches']}
					sub='scale'
					base={{ amount: 0.3, to: [0.6, 0.55, 0.3] }}
					label='Patches across'
					hint='How far across a patch is, in cells: the look’s own patches (Placing) when not said'
					min={1}
					max={64}
					step={1}
					fallback={8}
				/>
				<Show when={grass()}>
					<LookNumber
						path={['colors', 'ground']}
						label='Ground’s colour'
						hint='How much of the colour of the ground under it it takes up, 0 for none'
						min={0}
						max={1}
						step={0.05}
						fallback={0}
						shown={asPercent}
					/>
					<LookNumber
						path={['colors', 'dry']}
						sub='amount'
						base={{ to: [0.75, 0.65, 0.35] }}
						label='Dried out'
						hint='Every colour turned towards dry: how far. What a game changes with the season, from code (setLook)'
						min={0}
						max={1}
						step={0.05}
						fallback={0}
						shown={asPercent}
					/>
					<LookColour
						path={['colors', 'dry']}
						sub='to'
						base={{ amount: 0.5 }}
						label='Dries to'
						hint='The colour it dries towards'
						fallback={[0.75, 0.65, 0.35]}
					/>
				</Show>
			</LookMore>
		</LookFold>
	)
}

/** A colour shown small, in a fold's bar: its words for a screen reader and a tip */
function Swatch(props: { color: readonly number[]; name: string }) {
	const css = () =>
		`rgba(${props.color
			.slice(0, 3)
			.map((each) => Math.round(Math.min(Math.max(each, 0), 1) * 255))
			.join(', ')}, ${props.color[3] ?? 1})`
	return (
		<span
			class='inline-block size-2.5 rounded-[2px] border border-border-strong'
			style={{ background: css() }}
			title={props.name}
			aria-label={props.name}
			data-look-swatch={props.name}
		/>
	)
}
