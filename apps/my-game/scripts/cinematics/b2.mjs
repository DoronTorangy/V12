/**
 * Book II's cinematics (`campaign.md` Part 4, II.1–II.9), as beats with the spectacle of `book-two.md` §7 "Where it goes
 * in Book II" (`vocabulary.mjs`): each mission's, written with its task
 */
import { cinematic, given, line, page, shot } from './vocabulary.mjs'

export const BOOK_TWO = [
	// II.1 Fences
	cinematic('b2.fences.intro', {
		name: 'Fences — intro',
		hour: 18,
		beats: [
			{ shot: shot(70, 64, 34, -0.2, 1.0), lines: [page('b2.fences.intro.page')] },
			// Tomas pacing the line at evening, the white posts a pace apart
			{
				shot: shot(93, 52, 11, -0.9, 0.42),
				lines: [line('tomas', 'b2.fences.intro.1'), line('edrin', 'b2.fences.intro.2')],
				wind: { around: 80, strength: 0.4 }
			},
			{
				shot: shot(80, 16, 24, 0.4, 0.55, 0.85),
				lines: [line('tomas', 'b2.fences.intro.3'), line('edrin', 'b2.fences.intro.4')]
			},
			// the tithe's ford: carts in the dust, the steward counting
			{
				shot: shot(108, 72, 14, -0.5, 0.5),
				transition: { kind: 'dissolve', seconds: 0.8 },
				fx: [
					{ fx: 'dust-trail', at: { x: 98, z: 70 }, for: null },
					{ fx: 'dust-trail', at: { x: 101, z: 73 }, delay: 1.2, for: null }
				],
				lines: [line('steward', 'b2.fences.tithe.2'), line('tomas', 'b2.fences.tithe.3')]
			}
		]
	}),
	cinematic('b2.fences.shot', {
		name: 'Fences — the shot',
		hour: 2,
		beats: [
			{ shot: shot(94, 88, 12, -1.3, 0.35), lines: [line('watchman', 'b2.fences.shot.1')], handheld: 0.3, fx: [{ fx: 'dust', on: 'fenn' }] },
			// the arrow: slow, the flash of it, the cattle scattering
			{ shot: shot(95, 88, 7, -1.6, 0.3, 0.95), lines: [], hold: 2, slow: 0.3, flash: '#f2ead8', flashAt: 1.2, shake: 0.25, shakeAt: 1.3 },
			{ shot: shot(92, 86, 10, 0.6, 0.45), lines: [line('kinsman', 'b2.fences.shot.2')], handheld: 0.4 }
		]
	}),
	cinematic('b2.fences.kraal', {
		name: 'Fences — the judgment',
		hour: 5,
		beats: [
			{
				shot: shot(128, 110, 12, 0.8, 0.45),
				lines: [line('tarin', 'b2.fences.kraal.1'), line('edrin', 'b2.fences.kraal.2')],
				fx: [{ fx: 'campfire', on: 'kraalFire' }]
			},
			{ shot: shot(133, 112, 8, -0.6, 0.38), lines: [line('tarin', 'b2.fences.kraal.3')] },
			{ shot: shot(129, 109, 10, 2.2, 0.4), lines: [line('edrin', 'b2.fences.kraal.4'), line('tomas', 'b2.fences.kraal.5')] }
		]
	}),
	cinematic('b2.fences.outro', {
		name: 'Fences — outro',
		hour: 21,
		beats: [
			// the boy's burning at Redhand's camp: the pyre, its embers on the wind, the camp's fires behind
			{
				shot: shot(146, 34, 14, -2.4, 0.4),
				lines: [line('brannoc', 'b2.fences.outro.1')],
				fx: [
					{ fx: 'fire', at: 'redhandCamp', params: { size: 1.4 }, for: null },
					{ fx: 'embers', at: 'redhandCamp', delay: 0.5, for: null },
					{ fx: 'campfire', at: { x: 156, z: 40 }, for: null },
					{ fx: 'campfire', at: { x: 142, z: 28 }, for: null }
				],
				wind: { around: 260, strength: 0.7 }
			},
			{ shot: shot(150, 36, 26, -2.0, 0.6, 0.8), lines: [], hold: 3 },
			{ shot: shot(120, 60, 40, -1.4, 0.9), lines: [page('b2.fences.outro.page')], hold: 2 }
		]
	}),
	// II.4 The Dyke Cut
	cinematic('b2.dykecut.intro', {
		name: 'The Dyke Cut — intro',
		hour: 23.5,
		beats: [
			{ shot: shot(88, 60, 36, 0.2, 1.0), lines: [page('b2.dykecut.intro.page')] },
			// the dyke at night, torches along its top; Caddoc's forty already there
			{
				shot: shot(80, 36, 18, 2.8, 0.35),
				fx: [
					{ fx: 'torch', on: 'caddoc', for: null },
					{ fx: 'torch', at: { x: 60, z: 36 }, for: null },
					{ fx: 'torch', at: { x: 72, z: 36 }, for: null },
					{ fx: 'torch', at: { x: 96, z: 36 }, for: null }
				],
				lines: [line('caddoc', 'b2.dykecut.intro.1')],
				wind: { around: 20, strength: 0.6 }
			},
			// the first cut bursting: the sea through it, white, and the field behind going silver
			{
				shot: shot(108, 30, 12, 2.6, 0.4, 0.95),
				lines: [],
				hold: 3,
				kill: [{ unit: 'cut1', how: 'cut' }],
				fx: [
					{ fx: 'splash', at: { x: 108, z: 33 }, params: { size: 2 } },
					{ fx: 'shockwave', at: { x: 108, z: 34 }, delay: 0.1 }
				],
				shake: 0.6,
				shakeAt: 0.2,
				run: 3
			},
			{ shot: shot(104, 44, 16, -0.4, 0.55), lines: [line('tomas', 'b2.dykecut.intro.2'), line('edrin', 'b2.dykecut.intro.3')], handheld: 0.3 }
		]
	}),
	cinematic('b2.dykecut.floodCall', {
		name: 'The Dyke Cut — Flood-Call',
		beats: [
			// the sea coming in early over the surf, the riders in it, slow as the wave reaches them
			{ shot: shot(90, 26, 18, 2.9, 0.35), lines: [], hold: 2, fx: [{ fx: 'mist', at: 'surf', params: { radius: 16 } }], handheld: 0.3 },
			{
				shot: shot(110, 24, 11, 2.4, 0.3, 0.95),
				lines: [],
				hold: 2,
				slow: 0.4,
				fx: [{ fx: 'splash', at: { x: 110, z: 24 }, params: { size: 2.2 } }],
				shake: 0.4
			}
		]
	}),
	cinematic('b2.dykecut.outro', {
		name: 'The Dyke Cut — outro',
		beats: [
			// the dyke whole at dawn, the stranded on the shoal waiting for the tide
			{ shot: shot(110, 30, 26, 2.7, 0.45, 0.85), lines: [], hold: 3, hour: [4, 6] },
			{
				shot: shot(118, 34, 12, 2.9, 0.3),
				lines: [line('edrin', 'b2.dykecut.outro.1'), line('caddoc', 'b2.dykecut.outro.2')],
				fx: [{ fx: 'mist', at: 'shoal', params: { radius: 8 } }]
			},
			{
				shot: shot(114, 37, 8, -0.3, 0.32),
				lines: [line('edrin', 'b2.dykecut.outro.3'), line('caddoc', 'b2.dykecut.outro.4'), line('edrin', 'b2.dykecut.outro.5')],
				hour: [6, 7]
			},
			{ shot: shot(88, 60, 40, 0.2, 0.95), lines: [page('b2.dykecut.outro.page')], hold: 2 }
		]
	}),
	// II.3 The Third Ship
	cinematic('b2.thirdship.intro', {
		name: 'The Third Ship — intro',
		hour: 6,
		beats: [
			{ shot: shot(48, 90, 30, 3.0, 1.0), lines: [page('b2.thirdship.intro.page')] },
			// the quay in fog: Anneth on the tower reading the sea, Halvan in his chair at the end
			{
				shot: shot(46, 74, 10, 2.7, 0.35),
				fx: [{ fx: 'mist', at: 'quay', params: { radius: 12 } }],
				fog: { start: 12, end: 70 },
				lines: [line('anneth', 'b2.thirdship.intro.1')]
			},
			// the Resolve a shape in the fog on the channel; a voice before a face
			{
				shot: shot(60, 44, 22, 2.9, 0.3, 0.95),
				fx: [{ fx: 'mist', at: 'fogBanks', params: { radius: 18 } }],
				fog: { start: 10, end: 60 },
				lines: [line('caddoc', 'b2.thirdship.intro.2'), line('edrin', 'b2.thirdship.intro.3'), line('caddoc', 'b2.thirdship.intro.4')]
			}
		]
	}),
	cinematic('b2.thirdship.vey', {
		name: 'The Third Ship — Vey',
		beats: [
			{ shot: shot(56, 40, 16, 2.4, 0.35), lines: [line('vey', 'b2.thirdship.vey.1')], handheld: 0.3, fx: [{ fx: 'splash', on: 'vey' }] },
			{ shot: shot(48, 74, 16, 2.9, 0.55), lines: [line('edrin', 'b2.thirdship.vey.2')] },
			{ shot: shot(54, 38, 9, -0.4, 0.3), lines: [line('vey', 'b2.thirdship.vey.3')], hold: 1.5 }
		]
	}),
	cinematic('b2.thirdship.outro', {
		name: 'The Third Ship — outro',
		hour: 9,
		beats: [
			// the Resolve at the quay, the fog lifting off the water; two hundred grey people down a plank
			{
				shot: shot(50, 72, 18, 2.6, 0.45, 0.85),
				lines: [],
				hold: 3,
				fog: { start: 60, end: 220 },
				fx: [{ fx: 'mist', at: 'quay', params: { radius: 10 } }]
			},
			{ shot: shot(48, 84, 9, 3.0, 0.32), lines: [line('caddoc', 'b2.thirdship.outro.1'), line('halvan', 'b2.thirdship.outro.2')] },
			{ shot: shot(47, 82, 7, 0.4, 0.3), lines: [line('caddoc', 'b2.thirdship.outro.3'), line('halvan', 'b2.thirdship.outro.4')] },
			{ shot: shot(48, 96, 34, 3.1, 0.9), lines: [page('b2.thirdship.outro.page')], hold: 2 }
		]
	}),
	// II.2 The Well at Harrow's Cross
	cinematic('b2.well.intro', {
		name: 'The Well at Harrow’s Cross — intro',
		hour: 6,
		beats: [
			{ shot: shot(54, 90, 26, 0.4, 1.0), lines: [page('b2.well.intro.page')] },
			// the well at dawn, mist on the water, Harrow's calves down by it
			{
				shot: shot(60, 88, 14, -0.6, 0.45, 0.85),
				lines: [],
				hold: 3,
				fx: [{ fx: 'mist', at: 'cross', params: { radius: 14 } }],
				fog: { start: 14, end: 80 }
			},
			{
				shot: shot(54, 88, 7, 0.5, 0.3),
				lines: [
					line('tarin', 'b2.well.intro.1'),
					line('edrin', 'b2.well.intro.2'),
					line('tarin', 'b2.well.intro.3'),
					line('edrin', 'b2.well.intro.4')
				]
			}
		]
	}),
	cinematic('b2.well.accuse', {
		name: 'The Well at Harrow’s Cross — the accusation',
		beats: [
			{
				shot: shot(108, 18, 11, -2.2, 0.4),
				lines: [line('tomas', 'b2.well.rider.2')],
				choice: {
					name: 'accuse',
					question: 'b2.well.accuse.question',
					options: [
						['yes', 'b2.well.accuse.yes'],
						['no', 'b2.well.accuse.no']
					]
				}
			}
		]
	}),
	cinematic('b2.well.truth', {
		name: 'The Well at Harrow’s Cross — what Tarin is told',
		beats: [
			{ shot: shot(110, 18, 9, -2.4, 0.35), lines: [line('edrin', 'b2.well.barrels.2')], fx: [{ fx: 'campfire', at: 'kraal' }] },
			{
				shot: shot(112, 16, 6, 0.8, 0.3),
				lines: [],
				hold: 1,
				choice: {
					name: 'tell',
					question: 'b2.well.truth.question',
					options: [
						['true', 'b2.well.truth.true'],
						['false', 'b2.well.truth.false']
					]
				}
			}
		]
	}),
	cinematic('b2.well.outro', {
		name: 'The Well at Harrow’s Cross — outro',
		params: { truth: { kind: 'choice', default: 'true' } },
		hour: 21,
		beats: [
			// told: Tarin at the Tor's fire saying the Queen's name, a long shot up the hill with the beacon's light
			{
				shot: shot(118, 118, 30, 0.8, 0.25, 0.8),
				lines: [line('tarin', 'b2.well.outro.truth.1', given('truth', 'true')), line('anneth', 'b2.well.outro.truth.2', given('truth', 'true'))],
				fx: [{ fx: 'fire', at: 'tor', params: { size: 2 }, for: null }]
			},
			// not told: the rider flogged at the Cross by Harrow's judgment, as sound and faces; the camera on Anneth
			{ shot: shot(60, 104, 6, 2.6, 0.25), lines: [line('herder', 'b2.well.outro.lie.1', given('truth', 'false'))], handheld: 0.2 },
			{
				shot: shot(56, 100, 30, 0.3, 0.9),
				lines: [page('b2.well.outro.page.truth', given('truth', 'true')), page('b2.well.outro.page.lie', given('truth', 'false'))],
				hold: 2
			}
		]
	}),
	// II.5 The Spire
	cinematic('b2.spire.intro', {
		name: 'The Spire — intro',
		hour: 6,
		beats: [
			{ shot: shot(64, 80, 40, 0.1, 1.0), lines: [page('b2.spire.intro.page')] },
			// the spire at dawn from the causeway, mist on the lagoon, both parties stopping at its doors
			{
				shot: shot(28, 80, 26, -1.5, 0.3, 0.85),
				fx: [
					{ fx: 'mist', at: 'lagoon', params: { radius: 30 } },
					{ fx: 'ripple', at: { x: 36, z: 72 }, for: null },
					{ fx: 'ripple', at: { x: 92, z: 84 }, delay: 1, for: null }
				],
				lines: [],
				hold: 3
			},
			{ shot: shot(100, 80, 12, 1.6, 0.35), lines: [line('tarin', 'b2.spire.intro.1'), line('edrin', 'b2.spire.intro.2')] },
			{ shot: shot(30, 79, 10, -1.6, 0.35), lines: [line('tarin', 'b2.spire.intro.3')] }
		]
	}),
	cinematic('b2.spire.iron', {
		name: 'The Spire — the iron',
		beats: [
			// the iron: everything goes dark round it, a cold tint; nothing else, no fx at all: the beat's point
			{ shot: shot(65, 77, 9, 0.6, 0.45), lines: [line('sera', 'b2.spire.iron.1')], tint: [{ unit: 'edrin', color: [0.62, 0.72, 0.95] }] },
			{ shot: shot(64, 78, 5, 2.2, 0.25, 0.95), lines: [line('edrin', 'b2.spire.iron.2')], hold: 2 }
		]
	}),
	cinematic('b2.spire.throne', {
		name: 'The Spire — the throne-hall',
		beats: [
			// a drowned king's chair with no king in it; Tarin on the step, not the chair
			{ shot: shot(56, 58, 10, 0.3, 0.4), lines: [line('tarin', 'b2.spire.throne.1')], fx: [{ fx: 'ripple', at: { x: 58, z: 57 }, for: null }] },
			{ shot: shot(57, 57, 6, -0.6, 0.3), lines: [line('edrin', 'b2.spire.throne.2'), line('tarin', 'b2.spire.throne.3')] }
		]
	}),
	cinematic('b2.spire.outro', {
		name: 'The Spire — outro',
		hour: 18,
		beats: [
			// out on the causeway at evening, the spire black against the sky behind them
			{ shot: shot(20, 80, 30, 1.6, 0.25, 0.85), lines: [], hold: 4, hour: [18, 20] },
			{ shot: shot(64, 76, 46, 0.2, 0.95), lines: [page('b2.spire.outro.page')], hold: 2 }
		]
	}),
	// II.6 The Hill Moot
	cinematic('b2.moot.intro', {
		name: 'The Hill Moot — intro',
		hour: 18,
		beats: [
			{ shot: shot(80, 80, 44, 0.1, 1.0), lines: [page('b2.moot.intro.page')] },
			// up the Tor's road through the five camps, each watching; their fires, the beacon above
			{
				rail: 'torRoad',
				distance: 16,
				pitch: 0.45,
				lines: [],
				hold: 6,
				fx: [
					{ fx: 'campfire', at: 'campMoss', for: null },
					{ fx: 'campfire', at: 'campHarrow', for: null },
					{ fx: 'campfire', at: 'campTallow', for: null },
					{ fx: 'campfire', at: 'campVesk', for: null },
					{ fx: 'fire', at: { x: 85, z: 84 }, params: { size: 1.4 }, for: null }
				]
			},
			{ shot: shot(80, 62, 26, 0.0, 0.5, 0.85), lines: [], hold: 3 }
		]
	}),
	cinematic('b2.moot.duel', {
		name: 'The Hill Moot — the ring',
		beats: [
			{ shot: shot(82, 62, 12, 0.3, 0.4), lines: [line('edrin', 'b2.moot.duel.1'), line('rook', 'b2.moot.duel.2'), line('edrin', 'b2.moot.duel.3')] }
		]
	}),
	cinematic('b2.moot.swear', {
		name: 'The Hill Moot — a chief swears',
		params: { chief: { kind: 'choice', default: 'harrow' } },
		beats: [
			// the chief's hand over the stone: a flash of the fire as the blood touches it, a burst of embers
			{
				shot: shot(76, 81, 6, 0.6, 0.3),
				lines: [],
				hold: 2.4,
				flash: '#ffd9a0',
				flashAt: 1.2,
				fx: [{ fx: 'embers', at: { x: 76, z: 81 }, delay: 1.2, for: 1.2 }]
			}
		]
	}),
	cinematic('b2.moot.vesk', {
		name: 'The Hill Moot — Vesk’s price',
		beats: [
			{
				shot: shot(80, 120, 10, 2.8, 0.35),
				lines: [],
				hold: 1,
				choice: {
					name: 'vesk',
					question: 'b2.moot.vesk.question',
					options: [
						['promise', 'b2.moot.vesk.promise'],
						['refuse', 'b2.moot.vesk.refuse']
					]
				}
			}
		]
	}),
	cinematic('b2.moot.brannoc', {
		name: 'The Hill Moot — Brannoc at the fire',
		hour: 21,
		beats: [
			{
				shot: shot(81, 79, 8, -1.8, 0.35),
				lines: [line('brannoc', 'b2.moot.brannoc.1')],
				handheld: 0.35,
				fx: [{ fx: 'fire', on: 'fire', params: { size: 1.6 } }]
			},
			{
				shot: shot(79, 80, 7, 1.4, 0.32),
				lines: [],
				hold: 1,
				handheld: 0.25,
				choice: {
					name: 'words',
					question: 'b2.moot.words.question',
					options: [
						['law', 'b2.moot.words.law'],
						['dead', 'b2.moot.words.dead'],
						['future', 'b2.moot.words.future']
					]
				}
			}
		]
	}),
	cinematic('b2.moot.outro', {
		name: 'The Hill Moot — outro',
		hour: 23,
		beats: [
			// the stone with the chiefs' blood on it, the Tor's fire
			{
				shot: shot(77, 81, 8, 0.4, 0.35),
				lines: [line('tarin', 'b2.moot.outro.1')],
				fx: [{ fx: 'fire', at: { x: 80, z: 80 }, params: { size: 1.8 }, for: null }]
			},
			// Redhand's forty fires going out one by one in the east as they ride away in the night; the Tor's alone
			{
				shot: shot(110, 72, 40, -1.4, 0.35, 0.8),
				lines: [],
				hold: 6,
				fx: [
					{ fx: 'campfire', at: { x: 140, z: 48 }, for: 1.0 },
					{ fx: 'campfire', at: { x: 144, z: 48 }, for: 1.45 },
					{ fx: 'campfire', at: { x: 148, z: 48 }, for: 1.9 },
					{ fx: 'campfire', at: { x: 152, z: 48 }, for: 2.35 },
					{ fx: 'campfire', at: { x: 140, z: 54 }, for: 2.8 },
					{ fx: 'campfire', at: { x: 144, z: 54 }, for: 3.25 },
					{ fx: 'campfire', at: { x: 148, z: 54 }, for: 3.7 },
					{ fx: 'campfire', at: { x: 152, z: 54 }, for: 4.15 },
					{ fx: 'campfire', at: { x: 140, z: 60 }, for: 4.6 },
					{ fx: 'campfire', at: { x: 144, z: 60 }, for: 5.05 }
				]
			},
			{ shot: shot(80, 80, 44, 0.2, 0.95), lines: [page('b2.moot.outro.page')], hold: 2 }
		]
	}),
	// II.7 Harvest
	cinematic('b2.harvest.intro', {
		name: 'Harvest — intro',
		hour: 6,
		beats: [
			{ shot: shot(40, 100, 40, 2.6, 1.0), lines: [page('b2.harvest.intro.page')] },
			// the Reach from the bell tower at dawn: gold to the dyke, a slow pull back from the tower
			{
				shot: shot(44, 104, 14, 2.7, 0.3, 0.6),
				hour: [6, 7],
				wind: { around: 200, strength: 0.4 },
				lines: [line('anneth', 'b2.harvest.intro.1'), line('edrin', 'b2.harvest.intro.2')]
			},
			{ shot: shot(44, 90, 60, 2.9, 0.45, 0.8), lines: [line('anneth', 'b2.harvest.intro.3'), line('edrin', 'b2.harvest.intro.4')] }
		]
	}),
	cinematic('b2.harvest.wren', {
		name: 'Harvest — Wren and Lira',
		beats: [
			{
				shot: shot(40, 98, 6, 0.4, 0.3),
				lines: [line('wren', 'b2.harvest.wren.1'), line('lira', 'b2.harvest.wren.2')],
				fx: [{ fx: 'fire', on: 'hearth', params: { size: 0.8 } }]
			},
			{ shot: shot(41, 97, 5, -0.6, 0.28), lines: [line('wren', 'b2.harvest.wren.3'), line('lira', 'b2.harvest.wren.4')] }
		]
	}),
	cinematic('b2.harvest.leaving', {
		name: 'Harvest — Edrin leaves',
		beats: [
			{ shot: shot(36, 112, 10, 0.2, 0.4), lines: [line('edrin', 'b2.harvest.leaving.1')] },
			{ shot: shot(30, 128, 28, 0.6, 0.35, 0.8), lines: [], hold: 3, fx: [{ fx: 'dust-trail', on: 'edrin', for: null }] }
		]
	}),
	cinematic('b2.harvest.bell', {
		name: 'Harvest — the bell',
		hour: 5,
		beats: [
			{ shot: shot(42, 108, 9, 1.0, 0.3), lines: [line('watchman', 'b2.harvest.bell.1')], shake: 0.15, handheld: 0.3 },
			// the moor's edge at first light: three hundred coming out of the dark, torches lit as one
			{
				shot: shot(132, 80, 40, -1.6, 0.35, 0.85),
				handheld: 0.4,
				lines: [],
				hold: 4,
				fx: [
					{ fx: 'dust-trail', at: { x: 150, z: 40 }, for: null },
					{ fx: 'dust-trail', at: { x: 150, z: 80 }, for: null },
					{ fx: 'dust-trail', at: { x: 150, z: 120 }, for: null },
					{ fx: 'torch', at: { x: 150, z: 16 }, delay: 2.0, for: null },
					{ fx: 'torch', at: { x: 150, z: 28 }, delay: 2.05, for: null },
					{ fx: 'torch', at: { x: 150, z: 40 }, delay: 2.1, for: null },
					{ fx: 'torch', at: { x: 150, z: 52 }, delay: 2.0, for: null },
					{ fx: 'torch', at: { x: 150, z: 64 }, delay: 2.05, for: null },
					{ fx: 'torch', at: { x: 150, z: 76 }, delay: 2.1, for: null },
					{ fx: 'torch', at: { x: 150, z: 88 }, delay: 2.0, for: null },
					{ fx: 'torch', at: { x: 150, z: 100 }, delay: 2.05, for: null },
					{ fx: 'torch', at: { x: 150, z: 112 }, delay: 2.1, for: null },
					{ fx: 'torch', at: { x: 150, z: 124 }, delay: 2.0, for: null },
					{ fx: 'torch', at: { x: 150, z: 136 }, delay: 2.05, for: null },
					{ fx: 'torch', at: { x: 150, z: 148 }, delay: 2.1, for: null }
				]
			}
		]
	}),
	cinematic('b2.harvest.tomas', {
		name: 'Harvest — Tomas’s door',
		beats: [
			{
				shot: shot(30, 92, 10, 0.5, 0.35),
				lines: [line('caddoc', 'b2.harvest.granary.1')],
				fx: [{ fx: 'fire', on: 'granary', params: { size: 1.6 } }],
				handheld: 0.3
			},
			// the door holds; the roof does not: slow a second on Tomas in the door, a flash of the roof's fall, then black
			{
				shot: shot(31, 93, 6, 0.2, 0.25, 0.95),
				lines: [],
				hold: 2.5,
				slow: 0.35,
				kill: [{ unit: 'granary', how: 'burnt' }],
				fx: [
					{ fx: 'rubble-fall', on: 'granary', delay: 0.4 },
					{ fx: 'embers', on: 'granary', delay: 0.5 }
				],
				flash: '#ffb070',
				flashAt: 1.4,
				shake: 0.5,
				shakeAt: 1.4
			},
			{ shot: shot(30, 92, 20, 0.6, 0.6), lines: [], hold: 1.5, transition: { kind: 'fade', seconds: 1.2 } }
		]
	}),
	cinematic('b2.harvest.outro', {
		name: 'Harvest — outro',
		hour: 6,
		beats: [
			// the second dawn: the fields black to the dyke, smoke standing up, the circle of unburnt ground the light's size
			{
				shot: shot(44, 70, 70, 2.9, 0.7, 0.85),
				lines: [],
				hold: 4,
				fx: [
					{ fx: 'burning-ground', at: { x: 30, z: 60 }, for: 4 },
					{ fx: 'burning-ground', at: { x: 70, z: 50 }, for: 3 },
					{ fx: 'smoke', at: { x: 20, z: 80 }, params: { size: 1.6 }, for: null },
					{ fx: 'smoke', at: { x: 70, z: 64 }, params: { size: 1.4 }, for: null },
					{ fx: 'smoke', at: { x: 30, z: 92 }, params: { size: 1.8 }, for: null }
				]
			},
			{
				shot: shot(50, 92, 12, -1.0, 0.35),
				lines: [
					line('tarin', 'b2.harvest.outro.1'),
					line('anneth', 'b2.harvest.outro.2'),
					line('tarin', 'b2.harvest.outro.3'),
					line('anneth', 'b2.harvest.outro.4')
				]
			},
			{ shot: shot(40, 100, 40, 2.6, 0.95), lines: [], title: 'b2.title.redHarvest', hold: 2 }
		]
	}),
	// II.8 After
	cinematic('b2.after.intro', {
		name: 'After — intro',
		hour: 7,
		beats: [
			{ shot: shot(10, 88, 20, -2.2, 0.9), lines: [page('b2.after.intro.page')] },
			// the Ascar road at a gallop, the smoke over the Reach growing as the road runs down; no word for twenty seconds
			{
				rail: 'ascarRoad',
				distance: 18,
				pitch: 0.3,
				lines: [],
				hold: 20,
				fx: [
					{ fx: 'dust-trail', at: { x: 10, z: 88 }, for: null },
					{ fx: 'smoke', at: { x: 38, z: 36 }, params: { size: 2.2 }, scale: 1.8, for: null },
					{ fx: 'smoke', at: { x: 48, z: 36 }, params: { size: 2.2 }, scale: 1.8, for: null },
					{ fx: 'smoke', at: { x: 58, z: 36 }, params: { size: 2.2 }, scale: 1.8, for: null },
					{ fx: 'smoke', at: { x: 38, z: 50 }, params: { size: 2.2 }, scale: 1.8, for: null },
					{ fx: 'smoke', at: { x: 48, z: 50 }, params: { size: 2.2 }, scale: 1.8, for: null },
					{ fx: 'smoke', at: { x: 58, z: 50 }, params: { size: 2.2 }, scale: 1.8, for: null }
				]
			},
			{ shot: shot(48, 48, 30, 2.4, 0.7, 0.85), lines: [], hold: 3 }
		]
	}),
	cinematic('b2.after.legion', {
		name: 'After — the legion',
		beats: [
			{ shot: shot(32, 70, 12, 2.2, 0.35), lines: [line('orr', 'b2.after.orr.1')] },
			{ shot: shot(44, 52, 8, -1.0, 0.3), lines: [line('edrin', 'b2.after.orr.2')] },
			{ shot: shot(31, 71, 10, 2.0, 0.35), lines: [line('orr', 'b2.after.orr.3')], hold: 1.5 }
		]
	}),
	cinematic('b2.after.outro', {
		name: 'After — outro',
		hour: 22,
		beats: [
			// night; the Hearth's light wider than it was, because ninety names
			{ shot: shot(48, 48, 34, 0.2, 0.8, 0.85), lines: [], hold: 3, fx: [{ fx: 'fire', on: 'hearth', params: { size: 1.4 } }] },
			{
				shot: shot(50, 46, 6, -0.5, 0.25),
				lines: [line('caddoc', 'b2.after.outro.1'), line('edrin', 'b2.after.outro.2'), line('caddoc', 'b2.after.outro.3')]
			},
			{
				shot: shot(49, 47, 5, 0.8, 0.22),
				lines: [
					line('edrin', 'b2.after.outro.4'),
					line('caddoc', 'b2.after.outro.5'),
					line('edrin', 'b2.after.outro.6'),
					line('caddoc', 'b2.after.outro.7')
				],
				choice: {
					name: 'watch',
					question: 'b2.after.watch.question',
					options: [
						['yes', 'b2.after.watch.yes'],
						['notYet', 'b2.after.watch.notYet']
					]
				}
			}
		]
	}),
	cinematic('b2.after.page', {
		name: 'After — the names',
		params: { watch: { kind: 'choice', default: 'notYet' } },
		hour: 23,
		beats: [
			// the longest page yet, scrolled: the ninety names, Tomas Reyne's last; then Caddoc's Watch
			{ shot: shot(48, 48, 40, 0.1, 1.0), lines: [page('b2.after.outro.names', undefined, { scroll: 40 })] },
			{
				shot: shot(48, 48, 46, 0.2, 1.05),
				lines: [page('b2.after.outro.page.yes', given('watch', 'yes')), page('b2.after.outro.page.notYet', given('watch', 'notYet'))],
				hold: 2
			}
		]
	}),
	// II.9 The Watch
	cinematic('b2.watch.intro', {
		name: 'The Watch — intro',
		hour: 12,
		beats: [
			{ shot: shot(8, 18, 16, 1.4, 1.0), lines: [page('b2.watch.intro.page')] },
			// the ninety graves on the hummock's rim, in rows; Edrin at the last; Caddoc mounted with a hundred behind
			{ shot: shot(7, 14, 9, 1.2, 0.32, 0.9), lines: [line('edrin', 'b2.watch.intro.1')], wind: { around: 90, strength: 0.5 } },
			{ shot: shot(16, 44, 10, -1.2, 0.35), lines: [line('caddoc', 'b2.watch.intro.2'), line('edrin', 'b2.watch.intro.3')] },
			{ shot: shot(24, 36, 26, -1.5, 0.4, 0.8), lines: [line('caddoc', 'b2.watch.intro.4')], hold: 2 }
		]
	}),
	cinematic('b2.watch.kraal', {
		name: 'The Watch — the first kraal',
		beats: [
			// the first kraal on the moor: five riders, women and children, a beacon
			{ shot: shot(108, 30, 18, -1.2, 0.4), lines: [line('hesk', 'b2.watch.hesk.1')], fx: [{ fx: 'campfire', at: 'kraal1' }] }
		]
	}),
	cinematic('b2.watch.bog', {
		name: 'The Watch — the bog',
		beats: [
			// the bog: Brannoc on the far side, a wipe to him, his hand raised, mist on the water
			{ shot: shot(172, 50, 12, -1.6, 0.3), lines: [line('caddoc', 'b2.watch.bog.1')], fx: [{ fx: 'mist', at: 'bog', params: { radius: 14 } }] },
			{
				shot: shot(186, 50, 8, 1.6, 0.25),
				transition: { kind: 'wipe', angle: 1.57, seconds: 0.7 },
				lines: [line('brannoc', 'b2.watch.bog.2')],
				fx: [{ fx: 'mist', at: 'farBank', params: { radius: 10 } }],
				hold: 1.5
			}
		]
	}),
	cinematic('b2.watch.outro', {
		name: 'The Watch — outro',
		params: { kraals: { kind: 'choice', default: 'no' }, recovered: { kind: 'number', default: 28 } },
		hour: 18,
		beats: [
			// the Watch riding back in at dusk with the taken; kraal-smoke on the horizon, if any
			{
				shot: shot(14, 30, 30, 1.6, 0.35, 0.85),
				lines: [],
				hold: 3,
				hour: [18, 19],
				fx: [{ fx: 'smoke', at: { x: 116, z: 22 }, params: { size: 2.5 }, scale: 2, for: null }]
			},
			{
				shot: shot(8, 16, 7, 1.0, 0.3),
				lines: [line('edrin', 'b2.watch.outro.1'), line('sera', 'b2.watch.outro.2'), line('edrin', 'b2.watch.outro.3')]
			},
			{ shot: shot(9, 17, 5, -0.6, 0.25), lines: [line('sera', 'b2.watch.outro.4'), line('edrin', 'b2.watch.outro.5')] },
			{
				shot: shot(10, 20, 24, 1.4, 0.95),
				lines: [page('b2.watch.outro.page', given('kraals', 'no')), page('b2.watch.outro.page.kraals', given('kraals', 'yes'))],
				hold: 2
			},
			{ shot: shot(10, 20, 30, 1.4, 1.0), lines: [], title: 'b2.title.bookThree', hold: 2 }
		]
	})
]
