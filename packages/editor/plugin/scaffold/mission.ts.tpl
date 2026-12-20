import { defineObjective, defineSequence, wait, waitUntil, type World } from '@v12-engine/engine'

const PLAYER = 1

/** What the player is set to do: its `text` is a message key, given words by the view (`GameView.hud.messages`) */
const {{const}}Objective = defineObjective({ id: '{{id}}.goal', text: '{{const}}Goal' })

/** The script of the mission `{{id}}` ({{comment}}): a list of steps, so that a game saved in the middle goes on */
export const {{const}}Sequence = defineSequence({ id: '{{id}}', steps: [
	wait(1),
	(world) => world.objectives.add(PLAYER, {{const}}Objective),
	waitUntil((world) => world.time >= 120),
	(world) => world.objectives.complete(PLAYER, {{const}}Objective.id)
] })

/**
 * Starts the mission once the world is made: the campaign's `start`. List the sequence in the rules
 * (`sequences: [{{const}}Sequence]`, `victory: objectiveVictory`). See docs: How do I make a mission with objectives and goals?
 */
export function {{const}}Mission(world: World): void {
	world.sequences.start({{const}}Sequence)
}
