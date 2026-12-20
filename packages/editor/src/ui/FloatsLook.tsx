import { Show } from 'solid-js'
import { FloatColorRow, FloatNumberRow, FloatSelectRow, type SetField, FloatTextRow, FloatToggleRow } from './FloatsRows'

/*
 * The Words panel's look fields (design review D18): what the words say and how. What is written is the model's
 */

/**
 * How the words look: what they say, the font, size, weight, colour, outline, box, icon, opacity
 *
 * @internal
 */
export function LookFields(props: { field: (path: string) => unknown; set: SetField }) {
	const stroke = () => props.field('style.stroke')
	const background = () => props.field('style.background')
	return (
		<>
			<FloatTextRow
				label='Words'
				path='text'
				field={props.field}
				set={props.set}
				placeholder='the amount'
				tip='What it says: {amount} the number, {+amount} with its sign, {name}, {level}, {resource} of what is floated'
			/>
			<FloatTextRow
				label='Font'
				path='style.font'
				field={props.field}
				set={props.set}
				placeholder="'Alegreya Sans', sans-serif"
				tip='A CSS font family'
			/>
			<FloatNumberRow label='Size' path='style.size' field={props.field} set={props.set} min={4} placeholder='17' tip='Pixels' />
			<FloatSelectRow
				label='Weight'
				path='style.weight'
				field={props.field}
				set={(path, value) => props.set(path, value === undefined || value === 'normal' || value === 'bold' ? value : Number(value), false)}
				none='700'
				options={['normal', 'bold', '300', '400', '500', '600', '800', '900'].map((value) => ({ value, label: value }))}
				tip='How heavy the letters are: 700 (bold) when not said'
			/>
			<FloatColorRow
				label='Colour'
				path='style.color'
				field={props.field}
				set={props.set}
				placeholder='#ffffff'
				tip='The words’ colour: picked, or any CSS colour typed'
			/>
			<FloatToggleRow
				label='Outline'
				field='style.stroke'
				on={stroke() !== false}
				onValue={(on) => props.set('style.stroke', on ? undefined : false, false)}
				tip='A dark edge round the words: black 3 pixels when not said'
			/>
			<Show when={stroke() !== false}>
				<FloatColorRow
					label='Its colour'
					path='style.stroke.color'
					field={props.field}
					set={props.set}
					placeholder='#000000'
					tip='The outline’s colour'
				/>
				<FloatNumberRow
					label='Its width'
					path='style.stroke.width'
					field={props.field}
					set={props.set}
					min={0}
					placeholder='3'
					tip='The outline’s width, in pixels'
				/>
			</Show>
			<FloatToggleRow
				label='Box'
				field='style.background'
				on={!!background()}
				onValue={(on) => props.set('style.background', on ? { color: 'rgba(0, 0, 0, 0.6)', padding: 3, radius: 4 } : undefined, false)}
				tip='A box behind the words'
			/>
			<Show when={background()}>
				<FloatColorRow
					label='Its colour'
					path='style.background.color'
					field={props.field}
					set={props.set}
					placeholder='rgba(0, 0, 0, 0.6)'
					tip='The box’s colour: any CSS colour, see-through too'
				/>
				<FloatNumberRow
					label='Padding'
					path='style.background.padding'
					field={props.field}
					set={props.set}
					min={0}
					placeholder='2'
					tip='Pixels between the words and the box’s edge'
				/>
				<FloatNumberRow
					label='Radius'
					path='style.background.radius'
					field={props.field}
					set={props.set}
					min={0}
					placeholder='3'
					tip='How round the box’s corners are, in pixels'
				/>
			</Show>
			<FloatTextRow
				label='Icon'
				path='style.icon'
				field={props.field}
				set={props.set}
				placeholder='a picture in the game’s files'
				tip='Before the words'
			/>
			<FloatNumberRow
				label='Opacity'
				path='style.opacity'
				field={props.field}
				set={props.set}
				step={0.05}
				min={0}
				max={1}
				placeholder='1'
				tip='How seen the words are: 1 wholly, 0 not at all'
			/>
			<FloatToggleRow
				label='Lit'
				field='style.lit'
				on={props.field('style.lit') === true}
				onValue={(on) => props.set('style.lit', on ? true : undefined, false)}
				tip='Drawn in the world: lit by the scene’s light, darker at night and in shade (its own colours when off)'
			/>
		</>
	)
}
