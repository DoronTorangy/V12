/** The pictures of the card's buttons a game named none for: those of what the button makes, teaches or brings back */
import { afterEach, expect, it } from 'vitest'
import { LocalSession, type World } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'
import { commandCard } from '@v12-engine/client/testing'
import type { IconSet } from '@v12-engine/client'
import { PLAYER, run } from './helpers'

let world: World
afterEach(() => world.dispose())

/** The pictures of somebody's buttons, by the button's id */
function pictures(id: number, icons: IconSet, press: string[] = []) {
	const card = commandCard(new LocalSession(world, PLAYER), [id], { view: { hud: { icons } }, press })
	return Object.fromEntries(card.map((button) => [button.id, button.icon]))
}

it('shows the ability a hero may learn', async () => {
	world = await testWorld(fixtureGame())
	const hero = world.spawn('hero', PLAYER, { x: 24, z: 24 })
	run(world, 0.2)
	expect(pictures(hero.id, { abilities: { guard: 'guard.webp' } }, ['skills-menu'])['learn:guard']).toBe('guard.webp')
	expect(pictures(hero.id, { abilities: { guard: 'guard.webp' }, commands: { guard: 'book.webp' } }, ['skills-menu'])['learn:guard']).toBe(
		'book.webp'
	)
})

it('shows the building a hall turns into, and the face of the hero an altar brings back', async () => {
	world = await testWorld(fixtureGame())
	const hall = world.spawn('hall', PLAYER, { x: 14, z: 14 })
	const altar = world.spawn('altar', PLAYER, { x: 24, z: 24 })
	const hero = world.spawn('hero', PLAYER, { x: 30, z: 30 })
	run(world, 0.2)
	world.kill(hero)
	run(world, 0.2)
	const units = { keep: 'keep.webp', hero: 'hero.webp' }
	expect(pictures(hall.id, { units })['upgrade-building:keep']).toBe('keep.webp')
	const back = `revive:${hero.id}`
	expect(pictures(altar.id, { units })[back]).toBe('hero.webp')
	expect(pictures(altar.id, { units, commands: { 'revive:hero': 'grave.webp' } })[back]).toBe('grave.webp')
	expect(pictures(altar.id, { commands: { revive: 'back.webp' } })[back]).toBe('back.webp')
})
