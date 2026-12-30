"""
The music of the campaign, chapter by chapter: which piece is for which moment. `build.py` makes the files, `table.py` writes the same as
`design/music.md`, `src/look/score.ts` says in the game what plays when. A piece without a chapter's name in its own serves several
"""
import candidates
import early
import hill
import late

FIGHT = -17.0

CHAPTERS = {
	'all': ('Through the whole story', 'What comes back: the title, the Door, what Ashka loses, Skarneth, the demons.'),
	'hill': ('The fight on the hill', 'One piece under a whole film (`design/duel.md`); the seconds of its moments are in `art/music/hill.py`.'),
	'fights': ('The battles', 'Each belongs to a people and comes in over its calm while there is fighting, in every chapter where that people is played.'),
	'dead': ('Over dead land', 'When the camera is over land the demons have killed, the calm goes over into this: the same music, lower, slower and out of tune.'),
	1: ('1. The Endless War', 'Brinehold: low strings, hulls. In the game now.'),
	2: ('2. The Uncharted Wood', 'Coldforge in the Mothveil\'s wood: bassoon and coals against harp and glass. In the game now.'),
	3: ('3. The Dead Get Up', 'Windhollow: one string, skin drum, throat. After the battle there is silence, and that is meant. In the game now.'),
	4: ('4. The Black Accord', 'A draft: it waits for a word on the direction, and for the mission.'),
	5: ('5. The Fall of the Harbor', 'A draft: it waits for a word on the direction, and for the mission.'),
	6: ('6. The Broken Promise', 'A draft: it waits for a word on the direction, and for the mission.'),
	7: ('7. Four Banners', 'A draft: it waits for a word on the direction, and for the mission.'),
	8: ('8. The Grave Guard', 'A draft: it waits for a word on the direction, and for the mission.'),
	9: ('9. The First Test', 'A draft: it waits for a word on the direction, and for the mission.'),
	10: ('10. The Bone Fortress', 'A draft: it waits for a word on the direction, and for the mission.'),
	11: ('11. The Tithe', 'A draft: it waits for a word on the direction, and for the mission.'),
	12: ('12. The Last Fire', 'A draft: it waits for a word on the direction, and for the mission.')
}


def piece(chapter, play, what, level=-20.0):
	return {'chapter': chapter, 'play': play, 'for': what, 'level': level}


PIECES = {
	'title': piece('all', candidates.title_voice, 'The title and the menu: a sung lament over basses that hardly move'),
	'door': piece('all', early.door, 'The Door, whenever it is seen or spoken of: an open fifth that closes by half a tone'),
	'loss': piece('all', candidates.loss_voice, 'What Ashka loses: a voice with no words, and one low string'),
	'loss-under': piece('all', candidates.loss_cello, 'The same on one cello: for under words, where a voice would be in the way'),
	'skarneth': piece('all', candidates.arrival_kind, 'Skarneth: a friendly little tune which has no home, dead voices behind it'),
	'danger': piece('all', early.danger, 'The enemy is in sight and nobody has struck yet (chapters 1 and 3; under the film on the wall)'),
	'arrival': piece('all', candidates.arrival_iron, 'The demons come: bowed iron, and strings that slide down together'),
	'duel-score': piece('hill', hill.duel_score, 'The film: over the dead, the lock, her fury, the maul, step by step, the laugh, face to face, and cut off at the black', -16.5),
	'battle-brinehold': piece('fights', candidates.causeway_battle_wall, 'Brinehold fights: holding a line (chapters 1 and 5)', FIGHT),
	'battle-coldforge': piece('fights', early.forge_battle, 'Coldforge fights: four heavy beats and hammers (chapters 2, 4 and 6)', FIGHT),
	'battle-windhollow': piece('fights', early.grass_battle, 'Windhollow fights: riders, in six (chapters 3, 7 and 8)', FIGHT),
	'battle-mothveil': piece('fights', late.mothveil_battle, 'The Mothveil fight: in five, harp and shaking bows (chapters 9 and 11)', FIGHT),
	'battle-dead': piece('fights', late.dead_battle, 'Against the dead: one blow for every heartbeat (from the turn of chapter 3; chapter 10)', FIGHT),
	'battle-last': piece('fights', late.last_battle, 'Chapter 12: every people\'s drum at once, and Ashka\'s tune over it', FIGHT),
	'rotten-brinehold': piece('dead', late.rotten_brinehold, 'Brinehold\'s calm, rotten'),
	'rotten-coldforge': piece('dead', late.rotten_coldforge, 'Coldforge\'s calm, rotten'),
	'rotten-windhollow': piece('dead', late.rotten_windhollow, 'Windhollow\'s calm, rotten'),
	'rotten-mothveil': piece('dead', late.rotten_mothveil, 'The Mothveil\'s calm, rotten'),
	'causeway-calm': piece(1, candidates.causeway_calm_tide, 'On the causeway before anybody comes'),
	'causeway-wave': piece(1, early.causeway_wave, 'The great turn: the gate opens and the sea comes in'),
	'causeway-after': piece(1, candidates.causeway_calm_hum, 'The evening after, by the water: a woman hums'),
	'wood-calm': piece(2, early.wood_calm, 'Felling, building, nine days of coal'),
	'wood-danger': piece(2, early.wood_danger, 'Somebody lives here: the turn, and dusk with the order to burn'),
	'wood-burns': piece(2, early.wood_burns, 'The great turn: the wood burns'),
	'stones-calm': piece(3, early.stones_calm, 'The last good grass, before the armies'),
	'stones-danger': piece(3, early.stones_danger, 'After the silence: away from the dead with the herds'),
	'stones-kell': piece(3, early.stones_kell, 'Kell, Torrun\'s brother, at the ford'),
	'accord-calm': piece(4, late.accord_calm, 'Before the fortress, beside the demons'),
	'accord-furnace': piece(4, late.accord_furnace, 'The great turn: Oma opens a furnace door'),
	'harbor-calm': piece(5, late.harbor_calm, 'The city at dusk, the lamps lit one last time'),
	'harbor-danger': piece(5, late.harbor_danger, 'Aldrec at the gate: a dead horn answers a living one'),
	'harbor-quay': piece(5, late.harbor_quay, 'The great turn: the ropes are cut'),
	'mountain-calm': piece(6, late.mountain_calm, 'Breakfast in the nursery, and a locked door'),
	'mountain-danger': piece(6, late.mountain_danger, 'The mountain goes dark behind the children'),
	'banners-calm': piece(7, late.banners_calm, 'Four enemies at one table'),
	'banners-chains': piece(7, late.banners_chains, 'The great turn: Ashka walks in wearing chains'),
	'graves-calm': piece(8, late.graves_calm, 'Up the burial cliffs'),
	'graves-bram': piece(8, late.graves_bram, 'The great turn: uncle against nephew'),
	'test-calm': piece(9, late.test_calm, 'By night, unseen'),
	'test-door': piece(9, late.test_door, 'The great turn: the Door opens for a few seconds (it opens from 9 s and slams at 24 s)'),
	'fortress-calm': piece(10, late.fortress_calm, 'Fog, and the two landings'),
	'fortress-harrow': piece(10, late.fortress_harrow, 'The great turn: Vaela sinks Harrow\'s ship'),
	'tithe-calm': piece(11, late.tithe_calm, 'Hours are left; the argument'),
	'tithe-walk': piece(11, late.tithe_walk, 'The great turn: the walk. Nearly nothing for 26 s, then one voice'),
	'last-calm': piece(12, late.last_calm, 'The goodbye to the children'),
	'last-dawn': piece(12, late.last_dawn, 'The end: morning on the other side'),
	'victory': piece('all', late.victory, 'A mission is won: somebody is still standing'),
	'defeat': piece('all', late.defeat, 'A mission is lost')
}
# (these two are sounds of the game, not music that goes round: they lie with the sounds)
CALLS = ('victory', 'defeat')
