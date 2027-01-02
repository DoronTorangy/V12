/** The signs of the five places, drawn in one line each: a shield, antlers, two crossed blades, a bow, a lantern */
import type { JSX } from 'solid-js'
import type { Place } from '../heroes/index'

const PATHS: Record<Place | 'all', string> = {
	top: 'M16 4 L26 7.5 V16 C26 22.5 21.5 26.5 16 29 C10.5 26.5 6 22.5 6 16 V7.5 Z M16 9 V23.5 M10.5 14 H21.5',
	jungle:
		'M16 29 V20 M16 20 C10 20 7 16 7 10 M16 20 C22 20 25 16 25 10 M7 13 C4.5 12 3.5 9.5 4 6 M25 13 C27.5 12 28.5 9.5 28 6 M10.5 17.5 C12.5 14.5 12.5 11 11 7 M21.5 17.5 C19.5 14.5 19.5 11 21 7',
	middle:
		'M5 4 L8 4.5 L23.5 20 L20 23.5 L4.5 8 Z M27 4 L24 4.5 L17.5 11 M15 21 L12 23.5 L8.5 20 L11 17.5 M19 26 L26 19 M23.5 22.5 L28 28 M13 26 L6 19 M8.5 22.5 L4 28',
	bottom: 'M9 3 C25 6 25 26 9 29 M9 3 L9 29 M3 16 H28 M28 16 L23.5 12.8 M28 16 L23.5 19.2 M3 13 L6 16 L3 19',
	support:
		'M16 2.5 V6 M11 6 H21 L23 10.5 H9 Z M10.5 10.5 V23.5 M21.5 10.5 V23.5 M8.5 23.5 H23.5 L22 28.5 H10 Z M16 21 C13 19.5 13.5 16.5 16 13.5 C18.5 16.5 19 19.5 16 21 Z',
	all: 'M6 6 H13 V13 H6 Z M19 6 H26 V13 H19 Z M6 19 H13 V26 H6 Z M19 19 H26 V26 H19 Z'
}

export const PlaceSign = (props: { place: Place | 'all' }): JSX.Element => (
	<svg class='rcc-sign' viewBox='0 0 32 32' aria-hidden='true'>
		<path d={PATHS[props.place]} />
	</svg>
)
