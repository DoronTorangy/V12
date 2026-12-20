import type { AbilityLooks, Rgb } from '@v12-engine/client'

/** The spells every hero brings along: the engine's (`defaultHeroSpells`) */
const GOLD: Rgb = [1, 0.85, 0.35]
const LIFE: Rgb = [0.5, 1, 0.55]
const STARLIGHT: Rgb = [1, 0.92, 0.5]

/** How the spells every hero brings along look, by their id */
export const heroSpellEffects: AbilityLooks = {
	// ---- the spells every hero brings along
	flash: { color: GOLD, style: 'burst', options: { where: 'point', rise: 0, count: 40 } },
	secondWind: { color: LIFE, style: 'burst', options: { count: 50 } },
	healHaste: { color: LIFE, aura: 'glow', options: { shape: 'rise', streaks: true } },
	barrier: { color: GOLD, style: 'burst', aura: 'glow', options: { count: 36, shape: 'shell' } },
	brand: { color: [1, 0.4, 0.1], aura: 'glow', options: { shape: 'rise', streaks: true } },
	withered: { color: [0.5, 0.45, 0.35], aura: 'glow' },
	phantomStride: { color: [0.7, 0.85, 1], aura: 'glow', options: { shape: 'rise' } },
	purify: { color: [1, 1, 1], style: 'burst', options: { count: 40, shape: 'shell' } },
	purified: { color: [1, 1, 1], aura: 'glow' },
	waystone: { color: [0.55, 0.75, 1], style: 'burst', options: { where: 'point', count: 60, rise: 2.5, shape: 'rise' } },
	reap: { color: [0.75, 0.2, 0.25], style: 'burst', options: { count: 30 } }
}

/** How the Kingdom's heroes' abilities look (`heroes.ts`), by their id */
export const kingdomHeroEffects: AbilityLooks = {
	// Oathbreaker
	oathCharge: { color: [1, 0.85, 0.4], style: 'burst', options: { count: 40, ring: 2.5, shape: 'about' } },
	taunted: { color: [1, 0.3, 0.2] },
	shieldwall: { color: GOLD, style: 'burst', aura: 'glow', options: { count: 30, shape: 'shell' } },
	lastStand: { color: [1, 0.8, 0.35], aura: 'glow' },
	bulwarkWard: { color: [0.9, 0.8, 0.5] },
	// Dawn Priest
	holyLight: { color: [1, 0.95, 0.45] },
	cleansingFlame: { color: [1, 0.85, 0.5], style: 'burst', options: { count: 60, ring: 3, shape: 'about' } },
	dawnlight: { color: [1, 0.95, 0.6] },
	sanctuary: { color: STARLIGHT, aura: 'glow', options: { shape: 'rise', streaks: true } },
	hallowed: { color: STARLIGHT, aura: 'glow', options: { count: 36, shape: 'shell' } },
	echoShield: { color: LIFE, aura: 'glow' },
	// Stormcaller
	tornado: { color: [0.78, 0.86, 0.92], style: 'tornado' },
	chainLightning: { color: [0.6, 0.8, 1] },
	buffeted: { color: [0.78, 0.86, 0.92] },
	eyeOfTheStorm: { color: [0.6, 0.75, 1], style: 'mark', options: { lasts: 5, radius: 4, sparks: 30 } },
	stormSlow: { color: [0.6, 0.75, 1] },
	staticCharge: { color: [0.6, 0.8, 1] },
	// Gale Hunter
	piercingBolt: { color: [0.85, 0.95, 0.8] },
	tumbleShot: { color: [0.8, 1, 0.85], aura: 'glow' },
	steadied: { color: [0.85, 0.95, 0.8] },
	arrowstorm: { color: [0.85, 0.95, 0.8], style: 'mark', options: { lasts: 4, radius: 5, sparks: 30 } },
	pinned: { color: [0.85, 0.95, 0.8] }
}
