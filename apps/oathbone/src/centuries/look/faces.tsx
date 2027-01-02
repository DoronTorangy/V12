/** A face in the interface of a match: a hero's painted one, or the first letter of whatever else it was. And the signs drawn beside them */
import { type JSX, Show } from 'solid-js'
import type { Striker } from '../deaths'
import { face, isHero, nameIn, type Part, sideOfPlayer } from './told'

export function Face(props: Part & { one: Striker; class?: string }): JSX.Element {
	return (
		<span class={`rc-face rc-of-${sideOfPlayer(props.one.player)} ${props.class ?? ''}`} title={nameIn(props.client, props.one.type)}>
			<Show when={isHero(props.client, props.one)} fallback={<b>{nameIn(props.client, props.one.type).replace('The ', '').slice(0, 1)}</b>}>
				<img src={face(props.one.type)} alt={nameIn(props.client, props.one.type)} />
			</Show>
		</span>
	)
}

const PATHS = {
	// two blades crossed, a tower, the sun, the moon, an eye shut and an eye open
	swords: 'M3 3l9 9m0 0l-3 3m3-3l3-3M21 3l-9 9M6 15l3 3-4 3-2-2 3-4zm12 0l-3 3 4 3 2-2-3-4z',
	tower: 'M6 4v4l2 2v8l-2 3h12l-2-3v-8l2-2V4h-3v2h-2V4h-2v2H9V4z',
	moon: 'M15 3a9 9 0 1 0 6 13A8 8 0 0 1 15 3z',
	sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10l2 2M19 5l-2 2M7 17l-2 2',
	shut: 'M3 10c3 4 6 5.5 9 5.5s6-1.5 9-5.5M6 13.5L4 16m8-0.5V19m6-5.5l2 2.5',
	open: 'M2.5 12C5.5 7.5 8.5 5.5 12 5.5s6.5 2 9.5 6.5c-3 4.5-6 6.5-9.5 6.5S5.5 16.5 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'
}
/** A sign of one colour, that of the words about it. Filled where it is a shape and not lines */
export const Sign = (props: { of: keyof typeof PATHS; class?: string }): JSX.Element => (
	<svg class={`rc-sign ${props.class ?? ''}`} viewBox='0 0 24 24' aria-hidden='true' data-sign={props.of}>
		<path d={PATHS[props.of]} classList={{ 'rc-filled': ['tower', 'moon'].includes(props.of) }} />
	</svg>
)
