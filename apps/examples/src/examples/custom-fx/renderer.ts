/**
 * A renderer of your own, on the rules' side: the footmen and skeletons of the blood example's fight, on a field of
 * their own. What is drawn over them is the screen's (`./renderer.look.ts`)
 */
import { type ExampleDef, exampleField } from '../define'
import { blood } from '../fx/blood'

export const renderer: ExampleDef = {
	id: 'custom-fx-renderer',
	category: 'custom-fx',
	title: 'A renderer of your own',
	summary:
		"Something drawn for every unit by code of the game's own (`GameView.renderers`): a ring under each, from green to red as it is hurt, flaring white at each blow; a line from each attacker to what it attacks, fading. Fight, and watch the field read itself.",
	tags: ['renderer', 'RendererFactory', 'FeatureRenderer', 'sync', 'events', 'health', 'lines', 'kit'],
	map: () => exampleField({ name: 'Field', players: 2 }),
	start: blood.start,
	source: ['examples/custom-fx/renderer.ts', 'examples/custom-fx/renderer.look.ts', 'examples/fx/blood.ts']
}
