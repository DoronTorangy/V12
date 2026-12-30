# The scenery of this game

Made by `art/scenery` (`build.py`; this list by `list.py`). Metres: across × deep × high above the origin, which is at the foot. The front is −Y in
Blender: on a map, a doodad turned by π shows it to the play camera. What sways moves in the map's wind by itself; clips are played by whoever puts the
thing there (`MapDoodad.animation`). Parts are nodes that turn about their own origin, or empty ones that mark a place.

## Coast

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `barrel_1` | 0.7 × 0.7 × 1.0 | 484 | a barrel, a stack of them |  |  |
| `barrels` | 2.0 × 1.8 × 1.0 | 1924 | a barrel, a stack of them |  |  |
| `buoy` | 1.7 × 1.7 × 2.0 | 800 | a buoy with a bell, rocks on the water | `rock` | `float`, `bell` |
| `causeway_1` | 4.1 × 5.7 × 1.6 | 1916 | an old stone road through the shallows, in pieces 4 m long that join along x; the origin is the water line |  |  |
| `causeway_2` | 4.2 × 5.7 × 1.6 | 1916 | an old stone road through the shallows, in pieces 4 m long that join along x; the origin is the water line |  |  |
| `causeway_broken` | 4.3 × 5.8 × 1.5 | 2064 | an old stone road through the shallows, in pieces 4 m long that join along x; the origin is the water line |  |  |
| `causeway_sunk` | 4.4 × 5.9 × 1.1 | 2008 | an old stone road through the shallows, in pieces 4 m long that join along x; the origin is the water line |  |  |
| `coral_1` | 1.5 × 1.4 × 0.9 | 2311 | red arms, yellow pipes, a violet fan |  |  |
| `coral_2` | 1.3 × 1.4 × 1.1 | 688 | red arms, yellow pipes, a violet fan |  |  |
| `coral_3` | 1.3 × 1.5 × 1.2 | 685 | red arms, yellow pipes, a violet fan |  |  |
| `crab_pots_1` | 0.8 × 1.0 × 0.4 | 794 | crab pots, one and a heap |  |  |
| `crab_pots_2` | 2.3 × 1.4 × 0.9 | 2494 | crab pots, one and a heap |  |  |
| `crate_1` | 0.8 × 0.8 × 0.7 | 444 | a crate, a stack of them |  |  |
| `crates` | 2.0 × 1.9 × 1.4 | 2498 | a crate, a stack of them |  |  |
| `dock_corner` | 2.5 × 2.6 × 1.6 | 400 | a landing in pieces that join: straight, corner, end, stairs, and one worn |  |  |
| `dock_end` | 4.3 × 2.6 × 1.6 | 2078 | a landing in pieces that join: straight, corner, end, stairs, and one worn |  |  |
| `dock_stairs` | 2.3 × 2.2 × 2.0 | 428 | a landing in pieces that join: straight, corner, end, stairs, and one worn |  |  |
| `dock_straight` | 4.2 × 2.6 × 1.7 | 918 | a landing in pieces that join: straight, corner, end, stairs, and one worn |  |  |
| `dock_worn` | 4.2 × 2.6 × 1.6 | 638 | a landing in pieces that join: straight, corner, end, stairs, and one worn |  |  |
| `driftwood_1` | 3.7 × 1.2 × 1.0 | 1058 | a trunk, a branch, a heap |  |  |
| `driftwood_2` | 1.9 × 0.8 × 0.6 | 478 | a trunk, a branch, a heap |  |  |
| `driftwood_3` | 2.0 × 1.6 × 0.3 | 672 | a trunk, a branch, a heap |  |  |
| `fish_rack` | 2.8 × 1.1 × 1.9 | 2412 | fish hung to dry |  |  |
| `fisher_house_1` | 5.4 × 4.5 × 4.6 | 1805 | houses of fishers: thatch with nets, a boat for a roof, slate with a shed |  |  |
| `fisher_house_2` | 6.3 × 4.3 × 4.3 | 2996 | houses of fishers: thatch with nets, a boat for a roof, slate with a shed |  |  |
| `fisher_house_3` | 8.0 × 5.0 × 4.8 | 1748 | houses of fishers: thatch with nets, a boat for a roof, slate with a shed |  |  |
| `harbor_gate` | 10.0 × 3.1 × 6.2 | 3770 | the gate between two towers, its leaves open with the clip | `open` | `gate left`, `gate right` |
| `harbor_wall` | 6.0 × 2.4 × 3.9 | 952 | the harbour wall in pieces that join along x |  |  |
| `harbor_wall_broken` | 6.0 × 4.2 × 3.9 | 2260 | the harbour wall in pieces that join along x |  |  |
| `kelp_1` | 2.3 × 2.1 × 0.4 | 464 | kelp cast up, kelp standing | sways |  |
| `kelp_2` | 1.5 × 1.6 × 1.4 | 144 | kelp cast up, kelp standing | sways |  |
| `lamp_post` | 1.1 × 0.5 × 3.3 | 466 | a post with a lantern that swings | `swing` | `lamp` |
| `lighthouse` | 8.2 × 7.8 × 16.4 | 3962 | the lighthouse; its lamp is at 12.65 m |  | `lamp` |
| `mooring_post_1` | 1.0 × 0.6 × 1.5 | 595 | posts to tie a boat to: one, and three bound |  |  |
| `mooring_post_2` | 1.3 × 1.1 × 1.7 | 697 | posts to tie a boat to: one, and three bound |  |  |
| `net_loft` | 4.9 × 4.9 × 5.5 | 2008 | a loft on stilts where nets are kept | sways |  |
| `net_rack` | 3.6 × 1.4 × 2.2 | 906 | a net hung to dry | sways |  |
| `old_king_1` | 4.7 × 4.3 × 8.4 | 7404 | tide-worn statues of kings: 1 whole with a trident, 2 sunk to the chest, 3 only the head |  |  |
| `old_king_2` | 7.0 × 5.6 × 5.6 | 4565 | tide-worn statues of kings: 1 whole with a trident, 2 sunk to the chest, 3 only the head |  |  |
| `old_king_3` | 4.7 × 4.3 × 3.3 | 3860 | tide-worn statues of kings: 1 whole with a trident, 2 sunk to the chest, 3 only the head |  |  |
| `powder_raft` | 3.3 × 2.4 × 2.3 | 7174 | a raft loaded with powder, rocks on the water | `rock` | `raft`, `lamp`, `fuse` |
| `rope_coil` | 1.5 × 0.8 × 0.4 | 1008 | a coil of rope |  |  |
| `rowboat` | 3.8 × 1.5 × 1.0 | 2092 | a boat with its oars, and one with its side out |  |  |
| `rowboat_broken` | 3.8 × 2.2 × 0.9 | 1382 | a boat with its oars, and one with its side out |  |  |
| `sea_arch` | 16.2 × 4.8 × 9.7 | 6053 | an arch of rock standing in the sea |  |  |
| `sea_grass_1` | 2.5 × 2.3 × 0.7 | 540 | reeds and dune grass | sways |  |
| `sea_grass_2` | 1.8 × 1.7 × 0.7 | 300 | reeds and dune grass | sways |  |
| `sea_stack_1` | 4.4 × 4.1 × 9.7 | 2960 | stacks of rock standing in the sea |  |  |
| `sea_stack_2` | 5.6 × 3.4 × 5.1 | 2360 | stacks of rock standing in the sea |  |  |
| `sea_stack_3` | 4.2 × 2.6 × 2.5 | 1100 | stacks of rock standing in the sea |  |  |
| `shell_1` | 1.9 × 2.2 × 1.8 | 1108 | a spiral shell as big as a cart, an open one with its pearl, a handful |  |  |
| `shell_2` | 2.2 × 3.3 × 1.9 | 1156 | a spiral shell as big as a cart, an open one with its pearl, a handful |  |  |
| `shell_3` | 1.7 × 1.2 × 0.4 | 2901 | a spiral shell as big as a cart, an open one with its pearl, a handful |  |  |
| `whale_ribs` | 7.1 × 3.4 × 3.3 | 2992 | ribs one walks through, a skull |  |  |
| `whale_skull` | 4.1 × 2.2 × 1.3 | 2012 | ribs one walks through, a skull |  |  |
| `wind_pine_1` | 4.4 × 3.7 × 4.9 | 1990 | pines bent by the wind from the sea | sways |  |
| `wind_pine_2` | 6.0 × 5.1 × 6.0 | 1999 | pines bent by the wind from the sea | sways |  |
| `wind_pine_3` | 4.3 × 2.1 × 3.7 | 1507 | pines bent by the wind from the sea | sways |  |
| `wreck_bow` | 8.3 × 5.5 × 8.5 | 5038 | a ship in four parts: bow, ribs, mast with its torn sail, stern |  |  |
| `wreck_mast` | 9.9 × 3.3 × 10.5 | 2092 | a ship in four parts: bow, ribs, mast with its torn sail, stern | sways |  |
| `wreck_ribs` | 11.6 × 5.9 × 5.1 | 3478 | a ship in four parts: bow, ribs, mast with its torn sail, stern |  |  |
| `wreck_stern` | 7.8 × 5.8 × 7.7 | 3262 | a ship in four parts: bow, ribs, mast with its torn sail, stern |  |  |

## War and meeting

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `arrows_1` | 1.3 × 0.9 × 0.6 | 336 | arrows stuck in the ground |  |  |
| `arrows_2` | 2.3 × 2.1 × 0.6 | 672 | arrows stuck in the ground |  |  |
| `banner_kiln` | 1.7 × 0.7 × 4.6 | 1037 | the banners of the four peoples | sways |  |
| `banner_moth` | 1.7 × 0.7 × 4.6 | 1050 | the banners of the four peoples | sways |  |
| `banner_salt` | 1.7 × 0.7 × 4.6 | 1208 | the banners of the four peoples | sways |  |
| `banner_wind` | 1.7 × 0.7 × 4.6 | 1198 | the banners of the four peoples | sways |  |
| `bones_1` | 1.0 × 0.9 × 0.4 | 1336 | bones of a man, of a beast |  |  |
| `bones_2` | 2.7 × 1.4 × 0.9 | 2134 | bones of a man, of a beast |  |  |
| `brazier` | 1.4 × 1.3 × 1.5 | 1336 | an iron basket of fire |  | `fire1` |
| `bridge_rope` | 10.6 × 2.0 × 1.7 | 2040 | bridges of rope, stone and wood, along x |  |  |
| `bridge_stone` | 10.5 × 4.6 × 2.1 | 5664 | bridges of rope, stone and wood, along x |  |  |
| `bridge_wood` | 8.1 × 3.4 × 1.7 | 1174 | bridges of rope, stone and wood, along x |  |  |
| `burnt_cart` | 3.8 × 2.9 × 1.3 | 1875 | a cart that burnt |  |  |
| `campfire` | 3.3 × 3.1 × 0.5 | 843 | a fire in a ring of stones |  |  |
| `cart` | 3.8 × 2.0 × 1.4 | 1622 | a cart |  |  |
| `cart_wheel` | 2.0 × 1.0 × 1.3 | 842 | a wheel left lying |  |  |
| `cook_pot` | 1.6 × 1.4 × 1.9 | 1419 | a pot over embers |  |  |
| `fallen_arms_1` | 1.9 × 2.2 × 2.0 | 660 | shields, swords and helms left where they fell |  |  |
| `fallen_arms_2` | 2.3 × 1.6 × 1.6 | 520 | shields, swords and helms left where they fell |  |  |
| `fallen_arms_3` | 1.6 × 1.8 × 2.1 | 1078 | shields, swords and helms left where they fell |  |  |
| `grave_1` | 1.5 × 2.5 × 1.1 | 697 | graves: a carved stone, a cairn with a sword, a mound |  |  |
| `grave_2` | 1.6 × 2.6 × 1.5 | 840 | graves: a carved stone, a cairn with a sword, a mound |  |  |
| `grave_3` | 1.6 × 2.6 × 1.0 | 1171 | graves: a carved stone, a cairn with a sword, a mound |  |  |
| `palisade` | 4.0 × 0.5 × 2.6 | 1208 | a wall of stakes in pieces that join, and one broken through |  |  |
| `palisade_broken` | 4.2 × 2.7 × 2.7 | 1096 | a wall of stakes in pieces that join, and one broken through |  |  |
| `ring_stone_1` | 3.5 × 3.7 × 6.6 | 946 | the Meetstone's circle: a great stone for each people, its sign alight |  |  |
| `ring_stone_2` | 3.6 × 3.6 × 6.0 | 946 | the Meetstone's circle: a great stone for each people, its sign alight |  |  |
| `ring_stone_3` | 3.7 × 3.5 × 6.6 | 946 | the Meetstone's circle: a great stone for each people, its sign alight |  |  |
| `ring_stone_4` | 3.5 × 3.5 × 6.4 | 944 | the Meetstone's circle: a great stone for each people, its sign alight |  |  |
| `ruin_arch` | 5.8 × 3.4 × 5.2 | 1525 | mossy ruins: arch, wall, stairs, floor, a column whole, broken and fallen |  |  |
| `ruin_column` | 1.8 × 2.1 × 4.6 | 774 | mossy ruins: arch, wall, stairs, floor, a column whole, broken and fallen |  |  |
| `ruin_column_broken` | 2.1 × 2.4 × 2.2 | 903 | mossy ruins: arch, wall, stairs, floor, a column whole, broken and fallen |  |  |
| `ruin_column_fallen` | 5.3 × 2.1 × 1.4 | 620 | mossy ruins: arch, wall, stairs, floor, a column whole, broken and fallen |  |  |
| `ruin_floor` | 4.1 × 4.2 × 0.3 | 1280 | mossy ruins: arch, wall, stairs, floor, a column whole, broken and fallen |  |  |
| `ruin_stairs` | 3.6 × 3.8 × 1.5 | 1565 | mossy ruins: arch, wall, stairs, floor, a column whole, broken and fallen |  |  |
| `ruin_wall` | 4.8 × 2.4 × 3.1 | 1329 | mossy ruins: arch, wall, stairs, floor, a column whole, broken and fallen |  |  |
| `seat_kiln` | 2.3 × 2.0 × 3.3 | 850 | the seats of the four courts |  |  |
| `seat_moth` | 2.9 × 2.1 × 4.1 | 3059 | the seats of the four courts |  |  |
| `seat_salt` | 3.1 × 2.1 × 3.4 | 1828 | the seats of the four courts |  |  |
| `seat_wind` | 2.5 × 1.7 × 3.2 | 1160 | the seats of the four courts |  |  |
| `siege_ladder` | 1.0 × 2.0 × 5.2 | 1062 | a ladder with hooks |  |  |
| `signpost` | 1.9 × 0.8 × 2.9 | 448 | a signpost with three boards |  |  |
| `spikes` | 3.4 × 1.5 × 1.4 | 710 | stakes against riders |  |  |
| `standard_torn_1` | 2.5 × 0.9 × 3.2 | 354 | torn standards left in the ground | sways |  |
| `standard_torn_2` | 1.6 × 0.9 × 3.1 | 366 | torn standards left in the ground | sways |  |
| `tent_1` | 4.2 × 4.4 × 2.6 | 569 | tents of an army |  |  |
| `tent_2` | 4.3 × 4.3 × 3.3 | 535 | tents of an army |  |  |

## High grass

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `antlers` | 2.4 × 2.4 × 1.1 | 3286 | a pile of antlers |  |  |
| `cairn_1` | 2.1 × 2.0 × 2.8 | 1469 | stones piled by travellers |  |  |
| `cairn_2` | 1.6 × 1.5 × 1.2 | 1124 | stones piled by travellers |  |  |
| `dead_giant` | 12.8 × 10.4 × 14.7 | 12003 | the great dead tree with the ribbons and flags of the wind people, hollow at its front | sways |  |
| `fence` | 3.6 × 1.1 × 1.4 | 982 | a fence that joins along x |  |  |
| `fence_gate` | 3.0 × 0.2 × 2.1 | 656 | its gate | `open` | `gate` |
| `flat_tree_1` | 6.9 × 7.0 × 6.1 | 2111 | flat-crowned trees of the plain | sways |  |
| `flat_tree_2` | 8.6 × 7.5 × 6.9 | 2299 | flat-crowned trees of the plain | sways |  |
| `flat_tree_3` | 6.1 × 5.9 × 4.7 | 1903 | flat-crowned trees of the plain | sways |  |
| `flowers_1` | 3.1 × 2.2 × 0.7 | 832 | drifts of flowers: poppies, bells, yarrow, heather | sways |  |
| `flowers_2` | 2.8 × 2.5 × 0.6 | 832 | drifts of flowers: poppies, bells, yarrow, heather | sways |  |
| `flowers_3` | 3.2 × 1.9 × 0.7 | 832 | drifts of flowers: poppies, bells, yarrow, heather | sways |  |
| `flowers_4` | 3.1 × 2.4 × 0.6 | 832 | drifts of flowers: poppies, bells, yarrow, heather | sways |  |
| `hay_1` | 3.3 × 2.9 × 2.9 | 1724 | a stack, bales |  |  |
| `hay_2` | 3.3 × 2.9 × 1.7 | 1384 | a stack, bales |  |  |
| `hide_frame` | 2.2 × 0.2 × 2.2 | 624 | a painted hide on its frame |  |  |
| `kite_1` | 4.4 × 0.9 × 7.6 | 291 | a kite in the air on its string, the peg at the origin: it is up there by itself, nobody need raise it | `fly` | `string`, `kite`, `tail 1`, `tail 2`, `tail 3`, `tail 4` |
| `kite_2` | 5.0 × 1.4 × 6.9 | 307 | a kite in the air on its string, the peg at the origin: it is up there by itself, nobody need raise it | `fly` | `string`, `kite`, `tail 1`, `tail 2`, `tail 3`, `tail 4` |
| `milestone` | 1.4 × 1.3 × 1.2 | 430 | a stone with the miles |  |  |
| `nest_pole` | 1.5 × 1.5 × 5.1 | 1350 | a great bird's nest on a pole |  |  |
| `prayer_flags` | 8.7 × 0.7 × 3.6 | 1024 | a string of flags between two poles | sways |  |
| `standing_stone_1` | 2.9 × 2.6 × 4.6 | 1057 | carved standing stones |  |  |
| `standing_stone_2` | 3.3 × 2.7 × 3.4 | 1034 | carved standing stones |  |  |
| `standing_stone_3` | 2.7 × 2.7 × 2.6 | 1035 | carved standing stones |  |  |
| `thorn_bush_1` | 2.1 × 2.8 × 1.3 | 2422 | thorn bushes | sways |  |
| `thorn_bush_2` | 2.1 × 1.9 × 0.9 | 1824 | thorn bushes | sways |  |
| `wind_chimes` | 1.2 × 0.2 × 2.6 | 499 | chimes on a bent pole | `sway` | `chime 1`, `chime 2`, `chime 3`, `chime 4`, `chime 5` |
| `yurt_1` | 5.8 × 6.1 × 3.4 | 3005 | round tents of the plain people |  |  |
| `yurt_2` | 5.1 × 5.4 × 3.4 | 2417 | round tents of the plain people |  |  |

## Things of the menu

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `bell_post` | 2.5 × 1.3 × 3.3 | 1442 | a bell with a rope to pull | `ring` | `bell`, `rope` |
| `board_l` | 2.6 × 0.2 × 0.0 | 964 | boards on chains, long, middle and small, empty for words | `swing`, `knock` | `board`, `face` |
| `board_m` | 2.1 × 0.2 × 0.0 | 964 | boards on chains, long, middle and small, empty for words | `swing`, `knock` | `board`, `face` |
| `board_s` | 1.7 × 0.2 × 0.0 | 936 | boards on chains, long, middle and small, empty for words | `swing`, `knock` | `board`, `face` |
| `book_stand` | 1.3 × 1.0 × 1.5 | 792 | an open book on a stand, a leaf that turns | `leaf` | `page left`, `page right`, `leaf` |
| `candles` | 0.7 × 0.7 × 0.5 | 824 | candles burnt down |  | `lamp` |
| `chest` | 1.2 × 0.9 × 0.9 | 2156 | a chest that opens | `open` | `lid` |
| `hanging_board` | 3.2 × 0.2 × 3.4 | 4444 | a board let down on its chains | `drop`, `swing`, `knock` | `board`, `face` |
| `iron_gate` | 4.3 × 0.8 × 3.4 | 2964 | a locked gate | `open` | `gate left`, `gate right`, `lock` |
| `lantern` | 0.4 × 0.4 × 0.0 | 244 | a lantern to light: its glass is the material `lamp` | `swing` | `hung`, `lamp` |
| `lever` | 0.9 × 0.8 × 2.0 | 694 | a lever to pull | `pull` | `arm`, `grip` |
| `menu_signpost` | 2.8 × 2.0 × 4.9 | 4098 | a weathered post with five boards that carry words |  | `arm 1`, `arm 2`, `arm 3`, `arm 4`, `arm 5`, `lantern` |
| `plaque_stone_l` | 2.4 × 0.2 × 1.2 | 198 | plaques of stone and wood in three sizes, empty for words |  | `face` |
| `plaque_stone_m` | 1.6 × 0.2 × 0.8 | 200 | plaques of stone and wood in three sizes, empty for words |  | `face` |
| `plaque_stone_s` | 1.1 × 0.2 × 0.6 | 198 | plaques of stone and wood in three sizes, empty for words |  | `face` |
| `plaque_wood_l` | 2.7 × 0.2 × 1.2 | 552 | plaques of stone and wood in three sizes, empty for words |  | `face` |
| `plaque_wood_m` | 1.9 × 0.2 × 0.8 | 552 | plaques of stone and wood in three sizes, empty for words |  | `face` |
| `plaque_wood_s` | 1.4 × 0.2 × 0.5 | 552 | plaques of stone and wood in three sizes, empty for words |  | `face` |
| `scrolls` | 0.9 × 1.0 × 0.2 | 820 | scrolls |  | `face` |
| `ship_wheel` | 1.9 × 0.7 × 2.4 | 2394 | a ship's wheel on its stand | `turn` | `wheel` |
| `slider_bead` | 2.1 × 0.3 × 0.9 | 1446 | sliders as things: a bead on a rail, a weight on a chain | `slide` | `bead` |
| `slider_weight` | 1.5 × 0.7 × 2.6 | 3046 | sliders as things: a bead on a rail, a weight on a chain | `slide` | `weight`, `pulley` |
| `stone_tablet` | 2.7 × 1.5 × 2.8 | 858 | a tablet, empty for words |  | `face` |
| `war_table` | 3.2 × 2.3 × 1.0 | 1392 | a table with a map of the land |  | `face` |

## Life

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `butterfly` | 0.4 × 0.3 × 0.0 | 72 | a butterfly | `idle`, `move` |  |
| `crab` | 0.7 × 0.7 × 0.3 | 720 | a crab, goes sideways | `idle`, `move` |  |
| `crow` | 1.0 × 0.6 × 0.1 | 477 | a crow | `move`, `idle` |  |
| `deer` | 1.0 × 2.1 × 2.3 | 2292 | a deer with antlers | `idle`, `move` |  |
| `fish` | 0.3 × 0.9 × -0.2 | 292 | a fish: `move` is one leap out of the water, which is at 0 | `idle`, `move` |  |
| `frog` | 0.4 × 0.4 × 0.2 | 692 | a frog | `idle`, `move` |  |
| `gull` | 1.3 × 0.8 × 0.1 | 477 | a gull: glides, beats its wings | `move`, `idle` |  |
| `hare` | 0.3 × 0.6 × 0.6 | 752 | a hare | `idle`, `move` |  |
| `lizard` | 0.4 × 1.0 × 0.2 | 578 | a small lizard | `idle`, `move` |  |
| `moths` | 2.4 × 1.6 × 1.4 | 500 | a cloud of moths | `idle`, `move` |  |
| `sheep` | 0.7 × 1.4 × 1.0 | 1912 | a sheep | `idle`, `move` |  |

## Far away

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `far_harbor` | 51.5 × 26.5 × 43.2 | 1673 | the town of the salt people on its cliff |  |  |
| `far_kilns` | 51.3 × 27.2 × 38.4 | 1617 | the kilns of the mountain people |  |  |
| `far_mountains_1` | 167.1 × 54.9 × 56.2 | 1100 | ranges of mountains for the horizon |  |  |
| `far_mountains_2` | 137.1 × 43.4 × 39.3 | 1100 | ranges of mountains for the horizon |  |  |
| `far_mountains_3` | 96.3 × 55.0 × 74.2 | 1099 | ranges of mountains for the horizon |  |  |
| `far_palepalace` | 44.6 × 41.3 × 46.9 | 2624 | the great tree of the moth people |  | `far_moonhall` |
| `far_stacks` | 70.1 × 20.4 × 32.7 | 774 | stacks in the sea |  |  |
| `far_tents` | 61.9 × 38.3 × 24.0 | 1256 | a camp of the wind people on its hill | sways |  |

## For films

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `breaker_curl` | 40.0 × 22.7 × 9.3 | 7136 | the great breaker, one wave at three moments on the same points: rising, curling, falling. Its hollow face looks to the front, z 0 is the water, its ends sink under it so that two may overlap |  |  |
| `breaker_fall` | 40.0 × 26.0 × 7.9 | 7316 | the great breaker, one wave at three moments on the same points: rising, curling, falling. Its hollow face looks to the front, z 0 is the water, its ends sink under it so that two may overlap |  |  |
| `breaker_rise` | 40.0 × 21.6 × 9.6 | 6116 | the great breaker, one wave at three moments on the same points: rising, curling, falling. Its hollow face looks to the front, z 0 is the water, its ends sink under it so that two may overlap |  |  |

## Moth woods

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `cocoon_1` | 3.5 × 2.4 × 2.4 | 1376 | cocoons with a light in them: spun to the ground, hung from a stem | sways | `light1` |
| `cocoon_2` | 3.1 × 2.2 × 3.7 | 1627 | cocoons with a light in them: spun to the ground, hung from a stem | sways | `light1` |
| `fern_1` | 2.3 × 2.0 × 1.3 | 494 | ferns: a violet one, a teal one lower and wider | sways |  |
| `fern_2` | 2.4 × 2.5 × 0.7 | 454 | ferns: a violet one, a teal one lower and wider | sways |  |
| `glow_mushroom_1` | 1.2 × 1.2 × 0.5 | 1329 | mushrooms with a light in them: a ring of small ones, three, a great one with its young | sways |  |
| `glow_mushroom_2` | 1.8 × 1.7 × 1.4 | 1792 | mushrooms with a light in them: a ring of small ones, three, a great one with its young | sways |  |
| `glow_mushroom_3` | 2.9 × 2.4 × 2.9 | 2224 | mushrooms with a light in them: a ring of small ones, three, a great one with its young | sways | `light1` |
| `glow_plant_1` | 1.4 × 1.5 × 1.2 | 495 | plants with a light in them: blades, bells, stars open on the ground | sways |  |
| `glow_plant_2` | 1.6 × 1.4 × 0.9 | 200 | plants with a light in them: blades, bells, stars open on the ground | sways |  |
| `glow_plant_3` | 1.5 × 1.3 × 0.5 | 246 | plants with a light in them: blades, bells, stars open on the ground | sways |  |
| `hanging_silk` | 4.1 × 1.7 × 3.3 | 2268 | three widths of silk drying on a bent bough | sways |  |
| `lantern_string` | 7.1 × 1.1 × 3.8 | 3136 | five round lamps on a cord between two bent stems, along x | `swing` | `lamp 1`, `lamp 2`, `lamp 3`, `lamp 4`, `lamp 5` |
| `lilies_1` | 3.1 × 2.8 × 0.6 | 2164 | leaves on still water, which is at 0: with blossoms, with buds |  |  |
| `lilies_2` | 2.3 × 1.7 × 0.6 | 964 | leaves on still water, which is at 0: with blossoms, with buds |  |  |
| `log_bridge` | 10.4 × 2.7 × 2.2 | 5112 | a fallen tree to cross on, along x; its top 0.45 at its ends, 1.1 in its middle | sways | `light1` |
| `moth_gate` | 9.7 × 3.6 × 7.0 | 8643 | two trees bowed together under a great moth; a way 3.6 wide | sways | `light1`, `light2` |
| `moth_pavilion` | 6.8 × 7.6 × 5.9 | 6883 | a canopy of silk over a round floor, open to the front | sways | `light1` |
| `moth_sapling_1` | 5.0 × 2.8 × 4.9 | 2657 | a young one that has not stood up yet | sways |  |
| `moth_sapling_2` | 4.6 × 2.6 × 4.9 | 2660 | a young one that has not stood up yet | sways |  |
| `moth_tree_1` | 17.2 × 15.2 × 15.9 | 10835 | giant bent trees that stand on their roots, some 3 m free beneath them; `light1`, `light2` in their lamps | sways | `light1`, `light2` |
| `moth_tree_2` | 17.7 × 14.3 × 12.8 | 10930 | giant bent trees that stand on their roots, some 3 m free beneath them; `light1`, `light2` in their lamps | sways | `light1`, `light2` |
| `moth_tree_3` | 14.6 × 14.4 × 17.9 | 11665 | giant bent trees that stand on their roots, some 3 m free beneath them; `light1`, `light2` in their lamps | sways | `light1`, `light2` |
| `mushroom_house` | 5.8 × 6.1 × 6.6 | 4316 | a house in a mushroom; its chimney smokes at `smoke1` | sways | `smoke1`, `light1` |
| `root_stairs` | 5.1 × 5.3 × 2.6 | 3366 | steps of root up a bank 2 high, going up to the back | sways |  |
| `stone_moth` | 3.5 × 2.6 × 3.0 | 2082 | a moth of old stone on its plinth | sways |  |
| `thorn_wall_1` | 4.8 × 2.2 × 3.4 | 5938 | briars grown into a wall, in pieces 4 m long that join along x | sways |  |
| `thorn_wall_2` | 4.8 × 1.9 × 3.4 | 5932 | briars grown into a wall, in pieces 4 m long that join along x | sways |  |
| `web` | 3.7 × 0.4 × 3.5 | 768 | a spider's web between bent stems | sways |  |

## Coldforge and the cold mountain

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `anvil` | 1.0 × 0.8 × 1.0 | 524 | an anvil on its block |  |  |
| `ash_stump` | 2.0 × 2.0 × 2.1 | 969 | a burnt stump in its ash |  |  |
| `basalt_1` | 6.1 × 4.4 × 4.7 | 725 | columns of basalt: a cliff, a group, stumps to step on |  |  |
| `basalt_2` | 5.1 × 3.7 × 2.7 | 497 | columns of basalt: a cliff, a group, stumps to step on |  |  |
| `basalt_3` | 4.2 × 4.2 × 1.2 | 480 | columns of basalt: a cliff, a group, stumps to step on |  |  |
| `blackfurnace_mouth` | 26.2 × 14.0 × 20.2 | 24016 | the mountain's own furnace: a stair up to a mouth of fire; the front of a cliff, to be set into rock |  | `everkiln_mouth`, `smoke1`, `smoke2`, `fire1`, `light1` |
| `brick_gate` | 7.7 × 3.5 × 7.6 | 12058 | the gate in that wall, a way 4.0 wide and 4.1 high; its leaves open with the clip | `open` | `fire1`, `fire2`, `smoke1`, `gate left`, `gate right` |
| `brick_wall` | 4.0 × 1.9 × 3.5 | 3193 | a wall of glazed brick in pieces 4 m long that join along x, and one broken through |  |  |
| `brick_wall_broken` | 4.1 × 3.6 × 3.5 | 1678 | a wall of glazed brick in pieces 4 m long that join along x, and one broken through |  |  |
| `buried_king` | 7.9 × 5.9 × 4.8 | 7789 | a king of stone, sunk to its chest in snow |  |  |
| `dead_kiln` | 5.8 × 5.5 × 5.0 | 3036 | a kiln that went out, fallen in |  |  |
| `frozen_tree_1` | 4.5 × 3.7 × 6.6 | 5404 | dead trees in ice and snow |  |  |
| `frozen_tree_2` | 4.1 × 3.1 × 5.3 | 4841 | dead trees in ice and snow |  |  |
| `frozen_tree_3` | 3.3 × 2.3 × 3.2 | 1512 | dead trees in ice and snow |  |  |
| `icicles` | 3.5 × 2.2 × 2.8 | 1653 | a ledge of rock 3.4 wide with the winter hanging from it, some of it down to the ground |  |  |
| `kiln_chimney_1` | 3.3 × 3.7 × 8.0 | 2586 | chimneys with a glazed pot on top: 1 with its fire, 2 plain |  | `fire1`, `smoke1` |
| `kiln_chimney_2` | 3.3 × 2.5 × 6.0 | 1632 | chimneys with a glazed pot on top: 1 with its fire, 2 plain |  | `smoke1` |
| `kiln_vent` | 2.7 × 2.7 × 2.8 | 2459 | a hooped brick vent over the fire below, and one burst |  | `smoke1` |
| `kiln_vent_broken` | 2.7 × 3.1 × 2.4 | 1612 | a hooped brick vent over the fire below, and one burst |  |  |
| `lava_rock_1` | 4.0 × 3.3 × 1.6 | 895 | black rock with fire in its cracks |  |  |
| `lava_rock_2` | 2.1 × 2.3 × 1.0 | 543 | black rock with fire in its cracks |  |  |
| `lava_rock_3` | 1.3 × 1.1 × 0.5 | 336 | black rock with fire in its cracks |  |  |
| `minecart` | 2.3 × 1.4 × 1.7 | 2606 | a cart of ore; put it 0.27 up where it stands on rails |  |  |
| `old_bellows` | 3.4 × 2.3 × 1.6 | 760 | great bellows that nobody works any more |  |  |
| `pot_1` | 1.4 × 1.1 × 1.3 | 916 | glazed pots of three shapes, one broken |  |  |
| `pot_2` | 0.9 × 0.9 × 0.7 | 512 | glazed pots of three shapes, one broken |  |  |
| `pot_3` | 0.6 × 0.6 × 1.2 | 540 | glazed pots of three shapes, one broken |  |  |
| `pot_broken` | 1.8 × 1.4 × 1.2 | 556 | glazed pots of three shapes, one broken |  |  |
| `powder_store` | 5.5 × 5.9 × 4.4 | 10384 | a squat magazine, kegs in its open doors; made of closed parts that can fly apart |  | `fire1`, `door` |
| `rail_curve` | 2.8 × 2.7 × 0.3 | 1172 | rails 4 long along x, and a curve in a square of 4 from the middle of its left side (x -2) to the middle of its front (y -2) |  |  |
| `rail_straight` | 4.0 × 2.0 × 0.3 | 841 | rails 4 long along x, and a curve in a square of 4 from the middle of its left side (x -2) to the middle of its front (y -2) |  |  |
| `shards_1` | 1.7 × 1.9 × 0.4 | 402 | shards of glazed ware |  |  |
| `shards_2` | 1.5 × 1.4 × 0.4 | 290 | shards of glazed ware |  |  |
| `siege_debris` | 4.2 × 2.9 × 1.1 | 1513 | where a wall was hit: bricks, a beam, a wheel, a clay face broken in two |  |  |
| `slag_heap_1` | 3.8 × 3.0 × 1.7 | 944 | heaps of slag with embers in them |  |  |
| `slag_heap_2` | 1.9 × 1.6 × 0.8 | 615 | heaps of slag with embers in them |  |  |
| `snow_drift_1` | 4.5 × 2.5 × 0.9 | 1031 | drifts of snow |  |  |
| `snow_drift_2` | 2.7 × 2.0 × 0.7 | 595 | drifts of snow |  |  |
| `tunnel_arch` | 11.0 × 4.8 × 10.6 | 11626 | a brick arch over a way 6 wide and 6 high; pieces join along the way |  |  |

## The dead of the war

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `banner_fallen_kiln` | 2.7 × 3.1 × 3.0 | 3028 | a people's banner, torn, driven through somebody or fallen over | sways |  |
| `banner_fallen_moth` | 2.9 × 2.9 × 3.0 | 2542 | a people's banner, torn, driven through somebody or fallen over | sways |  |
| `banner_fallen_salt` | 3.0 × 2.9 × 3.0 | 3020 | a people's banner, torn, driven through somebody or fallen over | sways |  |
| `banner_fallen_wind` | 2.9 × 2.6 × 3.0 | 2642 | a people's banner, torn, driven through somebody or fallen over | sways |  |
| `breaking_wheel` | 2.2 × 2.3 × 3.7 | 3373 | a wheel on a pole with somebody on it |  |  |
| `burial_mound_1` | 9.2 × 8.3 × 2.6 | 6712 | old mounds with grass on them |  |  |
| `burial_mound_2` | 5.0 × 4.5 × 1.8 | 3279 | old mounds with grass on them |  |  |
| `crows_1` | 1.7 × 1.7 × 0.4 | 2430 | crows on what they eat |  |  |
| `crows_2` | 3.0 × 1.9 × 3.0 | 2687 | crows on what they eat |  |  |
| `crows_3` | 1.2 × 0.8 × 0.4 | 1134 | crows on what they eat |  |  |
| `dead_cow` | 3.8 × 3.2 × 1.2 | 3219 | cattle and horses left where they fell |  |  |
| `dead_horse` | 3.7 × 3.3 × 2.3 | 2427 | cattle and horses left where they fell |  |  |
| `dead_ox` | 3.9 × 3.7 × 1.3 | 2631 | cattle and horses left where they fell |  |  |
| `gallows_1` | 2.6 × 2.4 × 4.4 | 3678 | gallows with the hanged on them, who sway with the clip: `_1` one, `_2` a row, `_tree` a bare tree used for it | `sway` | `hanged` |
| `gallows_2` | 6.6 × 5.0 × 5.2 | 7567 | gallows with the hanged on them, who sway with the clip: `_1` one, `_2` a row, `_tree` a bare tree used for it | `sway` | `hanged 1`, `hanged 2`, `cut rope` |
| `gallows_tree` | 8.9 × 5.4 × 8.1 | 10936 | gallows with the hanged on them, who sway with the clip: `_1` one, `_2` a row, `_tree` a bare tree used for it | `sway` | `hanged 1`, `hanged 2`, `hanged 3`, `old rope` |
| `gibbet_1` | 2.4 × 1.8 × 4.3 | 3801 | an iron cage on a post, somebody dead in it; it sways with the clip | `sway` | `cage` |
| `gibbet_2` | 3.4 × 2.2 × 1.3 | 3416 | an iron cage on a post, somebody dead in it; it sways with the clip |  |  |
| `grave_open` | 5.2 × 4.0 × 1.4 | 1530 | a grave dug and not filled, the spade by it |  |  |
| `grave_row_1` | 6.4 × 3.7 × 1.2 | 2138 | rows of graves with boards and stones |  |  |
| `grave_row_2` | 4.8 × 3.7 × 0.9 | 1593 | rows of graves with boards and stones |  |  |
| `grave_row_3` | 7.2 × 3.6 × 1.2 | 3269 | rows of graves with boards and stones |  |  |
| `mass_grave` | 9.5 × 7.3 × 2.0 | 12306 | a pit with the dead in it |  |  |
| `old_armour_1` | 2.7 × 2.4 × 0.7 | 1587 | armour that has lain so long that grass grows through it |  |  |
| `old_armour_2` | 2.5 × 1.9 × 2.2 | 2393 | armour that has lain so long that grass grows through it |  |  |
| `old_armour_3` | 3.3 × 2.5 × 1.2 | 1719 | armour that has lain so long that grass grows through it |  |  |
| `old_bones_1` | 3.3 × 3.4 × 1.0 | 3804 | bones half sunk in the ground |  |  |
| `old_bones_2` | 8.2 × 5.1 × 3.2 | 5628 | bones half sunk in the ground |  |  |
| `stakes_1` | 4.5 × 1.2 × 2.3 | 2237 | stakes with helmets and what was in them | sways |  |
| `stakes_2` | 3.9 × 1.7 × 2.6 | 2750 | stakes with helmets and what was in them | sways |  |

## The starving herds

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `herd_cow_1` | 1.7 × 2.7 × 2.2 | 3824 | living cattle of the steppe, hide and bones, 1 dun, 2 grey with a broken horn: clips `idle`, `graze`, `move`, `die` | `idle`, `graze`, `move`, `die` |  |
| `herd_cow_2` | 1.5 × 2.7 × 2.2 | 3726 | living cattle of the steppe, hide and bones, 1 dun, 2 grey with a broken horn: clips `idle`, `graze`, `move`, `die` | `idle`, `graze`, `move`, `die` |  |

## Farm land under war

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `altar_wayside_2` | 3.4 × 2.8 × 2.7 | 2173 | wayside altars with candles and what people gave |  |  |
| `ash_1` | 5.6 × 4.6 × 0.1 | 84 | burnt ground, laid on the land |  |  |
| `barn_1` | 12.6 × 10.4 × 6.7 | 10424 | a barn, in the same three steps |  |  |
| `barn_1_burning` | 12.6 × 10.4 × 6.6 | 9180 | a barn, in the same three steps |  |  |
| `blood_1` | 3.2 × 2.5 × 0.0 | 60 | old blood, laid on the land |  |  |
| `dead_hedge_1` | 4.7 × 2.0 × 1.7 | 1013 | a dead hedge, joins along x |  |  |
| `farmhouse_1` | 9.3 × 7.3 × 6.4 | 9169 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `farmhouse_1_burning` | 9.3 × 7.3 × 6.4 | 8331 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `farmhouse_1_ruin` | 9.3 × 7.6 × 5.9 | 6528 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `farmhouse_2` | 9.8 × 8.5 × 7.6 | 8141 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `farmhouse_2_burning` | 9.8 × 8.5 × 7.6 | 7337 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `farmhouse_2_ruin` | 9.2 × 8.5 × 7.1 | 5086 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `farmhouse_3` | 7.2 × 6.6 × 4.9 | 7473 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `farmhouse_3_burning` | 7.2 × 6.6 × 4.9 | 6671 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `farmhouse_3_ruin` | 7.2 × 6.9 × 4.6 | 7389 | farms in three steps on one foot: whole, `_burning`, `_ruin`; 1 thatched and low, 2 of field stone, 3 of boards |  |  |
| `mud_1` | 6.0 × 4.6 × 0.1 | 84 | trodden ground, laid on the land |  |  |
| `puddle_1` | 4.2 × 3.0 × 0.0 | 60 | puddles, laid on the land |  |  |
| `puddle_2` | 2.2 × 1.7 × 0.0 | 60 | puddles, laid on the land |  |  |
| `refugee_camp_1` | 9.7 × 8.6 × 2.1 | 8196 | where those who fled sleep: blankets, a fire, a sheet for a roof |  |  |
| `refugee_camp_2` | 6.2 × 5.5 × 1.6 | 5486 | where those who fled sleep: blankets, a fire, a sheet for a roof |  |  |
| `refugee_camp_3` | 6.2 × 5.6 × 1.9 | 4203 | where those who fled sleep: blankets, a fire, a sheet for a roof |  |  |
| `siege_wreck_1` | 7.6 × 5.1 × 4.9 | 4002 | engines of war broken down where they stood |  |  |
| `siege_wreck_2` | 7.2 × 4.5 × 2.7 | 4738 | engines of war broken down where they stood |  |  |
| `siege_wreck_3` | 4.6 × 3.8 × 1.7 | 2956 | engines of war broken down where they stood |  |  |
| `stray_cart_1` | 5.5 × 3.4 × 2.4 | 6197 | carts with all that somebody owned, left on the road |  |  |
| `stray_cart_2` | 4.1 × 3.0 × 1.7 | 3313 | carts with all that somebody owned, left on the road |  |  |
| `stray_cart_3` | 5.5 × 4.6 × 1.9 | 5040 | carts with all that somebody owned, left on the road |  |  |
| `wheel_tracks_1` | 6.0 × 2.7 × 0.1 | 120 | mud with the ruts of wheels, laid on the land, along x |  |  |

## The street in the trees

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `silk_house_1` | 6.8 × 7.1 × 7.0 | 8313 | houses of the moth people hung in a trunk, in three steps | sways | `light1` |
| `silk_house_1_burning` | 6.1 × 6.2 × 6.0 | 7213 | houses of the moth people hung in a trunk, in three steps |  |  |
| `silk_house_1_ruin` | 6.5 × 5.4 × 4.3 | 4318 | houses of the moth people hung in a trunk, in three steps | sways |  |
| `silk_house_2` | 9.1 × 7.6 × 7.5 | 13912 | houses of the moth people hung in a trunk, in three steps | sways | `light1` |
| `silk_house_2_burning` | 7.9 × 6.4 × 6.5 | 12410 | houses of the moth people hung in a trunk, in three steps |  |  |
| `silk_house_2_ruin` | 8.0 × 5.6 × 4.3 | 6517 | houses of the moth people hung in a trunk, in three steps | sways |  |
| `silk_house_3` | 8.6 × 8.0 × 7.1 | 6892 | houses of the moth people hung in a trunk, in three steps | sways | `light1` |
| `silk_house_3_burning` | 6.5 × 7.4 × 6.0 | 5792 | houses of the moth people hung in a trunk, in three steps |  |  |
| `silk_house_3_ruin` | 6.8 × 5.5 × 4.2 | 3407 | houses of the moth people hung in a trunk, in three steps | sways |  |
| `silk_stairs` | 5.7 × 3.3 × 3.0 | 2188 | the way up to it, in three steps |  |  |
| `silk_stairs_burning` | 5.7 × 3.3 × 3.0 | 2128 | the way up to it, in three steps |  |  |
| `silk_stairs_ruin` | 5.3 × 2.7 × 1.0 | 632 | the way up to it, in three steps |  |  |
| `silk_walk` | 6.0 × 3.6 × 5.1 | 5813 | the street itself: a deck between trees that joins along x, in three steps | sways | `light1`, `light2`, `light3` |
| `silk_walk_burning` | 6.0 × 3.7 × 4.0 | 4384 | the street itself: a deck between trees that joins along x, in three steps |  |  |
| `silk_walk_ruin` | 6.3 × 3.6 × 2.1 | 3760 | the street itself: a deck between trees that joins along x, in three steps |  |  |
| `white_hall` | 14.6 × 12.1 × 11.7 | 17171 | their white hall with the altar (node `altar`), in three steps; the roof comes down | sways | `altar`, `light1`, `light2`, `light3`, `light4` |
| `white_hall_burning` | 14.6 × 11.6 × 10.2 | 12367 | their white hall with the altar (node `altar`), in three steps; the roof comes down | sways | `altar` |
| `white_hall_ruin` | 14.6 × 11.6 × 8.6 | 8061 | their white hall with the altar (node `altar`), in three steps; the roof comes down | sways | `altar` |

## Gallowmere

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `bone_stand` | 1.0 × 0.8 × 1.4 | 1046 | the velvet stand with the hollow a bone has worn into it; `_lit` with its candles |  |  |
| `bone_stand_lit` | 1.0 × 0.8 × 1.5 | 1126 | the velvet stand with the hollow a bone has worn into it; `_lit` with its candles |  |  |
| `gallow_chapel` | 7.9 × 10.9 × 11.8 | 5088 | the chapel of black stone with violet windows |  |  |
| `gallow_chapel_broken` | 7.9 × 11.8 × 11.8 | 5371 | the chapel of black stone with violet windows |  |  |
| `gallow_chapel_ruin` | 8.1 × 11.6 × 8.6 | 6400 | the chapel of black stone with violet windows |  |  |
| `gallow_gate` | 10.6 × 6.2 × 8.2 | 4950 | its gate, a way 3.4 wide; the leaves are `left` and `right`, clip `open` | `open` | `left`, `right` |
| `gallow_gate_broken` | 11.5 × 9.6 × 7.2 | 4467 | its gate, a way 3.4 wide; the leaves are `left` and `right`, clip `open` |  |  |
| `gallow_gate_ruin` | 11.0 × 9.6 × 4.5 | 4603 | its gate, a way 3.4 wide; the leaves are `left` and `right`, clip `open` |  |  |
| `gallow_hall` | 14.3 × 10.2 × 9.5 | 8473 | the long house where the forty beds stand |  |  |
| `gallow_hall_broken` | 14.3 × 10.2 × 9.5 | 7853 | the long house where the forty beds stand |  |  |
| `gallow_hall_ruin` | 15.2 × 10.2 × 9.1 | 7007 | the long house where the forty beds stand |  |  |
| `gallow_house_1` | 9.2 × 7.5 × 9.1 | 9401 | houses of the town under it: 1 a dark floor over black stone, 2 narrow and high; whole, `_burning`, `_ruin` |  |  |
| `gallow_house_1_burning` | 9.2 × 7.5 × 9.1 | 8515 | houses of the town under it: 1 a dark floor over black stone, 2 narrow and high; whole, `_burning`, `_ruin` |  |  |
| `gallow_house_1_ruin` | 9.2 × 7.5 × 8.6 | 6345 | houses of the town under it: 1 a dark floor over black stone, 2 narrow and high; whole, `_burning`, `_ruin` |  |  |
| `gallow_house_2` | 8.5 × 7.2 × 10.6 | 7401 | houses of the town under it: 1 a dark floor over black stone, 2 narrow and high; whole, `_burning`, `_ruin` |  |  |
| `gallow_house_2_burning` | 8.5 × 7.2 × 10.6 | 6457 | houses of the town under it: 1 a dark floor over black stone, 2 narrow and high; whole, `_burning`, `_ruin` |  |  |
| `gallow_house_2_ruin` | 8.5 × 7.2 × 10.1 | 4456 | houses of the town under it: 1 a dark floor over black stone, 2 narrow and high; whole, `_burning`, `_ruin` |  |  |
| `gallow_tower_1` | 7.0 × 8.2 × 16.5 | 8164 | its towers, over the ends of walls: 1 round with cages, 2 square with the gallows; in the same steps |  |  |
| `gallow_tower_1_broken` | 7.9 × 8.0 × 10.2 | 4676 | its towers, over the ends of walls: 1 round with cages, 2 square with the gallows; in the same steps |  |  |
| `gallow_tower_1_ruin` | 8.8 × 9.0 × 4.5 | 3512 | its towers, over the ends of walls: 1 round with cages, 2 square with the gallows; in the same steps |  |  |
| `gallow_tower_2` | 9.0 × 9.2 × 12.2 | 8274 | its towers, over the ends of walls: 1 round with cages, 2 square with the gallows; in the same steps | `sway` | `hanged 1`, `hanged 2` |
| `gallow_tower_2_broken` | 7.8 × 7.5 × 9.0 | 3940 | its towers, over the ends of walls: 1 round with cages, 2 square with the gallows; in the same steps |  |  |
| `gallow_tower_2_ruin` | 8.6 × 8.3 × 5.3 | 3670 | its towers, over the ends of walls: 1 round with cages, 2 square with the gallows; in the same steps |  |  |
| `gallow_wall` | 6.0 × 3.8 × 6.8 | 2682 | the black wall, 6 along x: whole, `_broken` with a breach to fight through, `_ruin` |  |  |
| `gallow_wall_broken` | 6.0 × 5.0 × 6.8 | 2596 | the black wall, 6 along x: whole, `_broken` with a breach to fight through, `_ruin` |  |  |
| `gallow_wall_ruin` | 6.4 × 5.1 × 2.8 | 2483 | the black wall, 6 along x: whole, `_broken` with a breach to fight through, `_ruin` |  |  |
| `nursery_bed_1` | 0.7 × 1.4 × 0.8 | 304 | a child's bed: made, left |  |  |
| `nursery_beds` | 5.2 × 1.4 × 0.7 | 1206 | four children's beds in a row |  |  |

## Inside the Cold Mountain

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `cold_column` | 2.5 × 2.5 × 8.2 | 4106 | a column of brick with clay faces |  |  |
| `cold_wall` | 6.2 × 1.5 × 7.2 | 1966 | a hall's wall, 6 along x: whole, `_broken`, `_ruin` |  |  |
| `cold_wall_broken` | 6.2 × 4.3 × 6.6 | 2206 | a hall's wall, 6 along x: whole, `_broken`, `_ruin` |  |  |
| `cold_wall_ruin` | 6.1 × 3.9 × 2.5 | 2328 | a hall's wall, 6 along x: whole, `_broken`, `_ruin` |  |  |
| `cold_window` | 6.0 × 1.5 × 10.4 | 762 | the same with a high window; `_lit` by night, golden |  |  |
| `cold_window_lit` | 6.0 × 1.5 × 10.4 | 762 | the same with a high window; `_lit` by night, golden |  |  |
| `furnace_grate` | 1.6 × 1.1 × 0.2 | 1411 | the bars behind a furnace door, ash, and a wedding ring in it |  |  |
| `great_furnace` | 9.8 × 11.3 × 9.8 | 6687 | the great furnace: alight, `_out`, `_ruin`; `fire` marks where it burns |  | `fire` |
| `great_furnace_out` | 9.8 × 11.3 × 9.8 | 6687 | the great furnace: alight, `_out`, `_ruin`; `fire` marks where it burns |  | `fire` |
| `nursery_table` | 5.0 × 1.8 × 1.2 | 1982 | the long table the children ate at, and thrown over |  |  |

## The uncharted wood

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `altar_bone` | 0.9 × 0.5 × 0.1 | 644 | one old bone on a folded silk |  |  |
| `cart_baggage` | 3.8 × 2.0 × 1.5 | 3156 | `cart` with bedding, a kettle and axes on it |  |  |
| `dusk_gate` | 9.9 × 3.7 × 7.0 | 8643 | `moth_gate` of old wood and deep silk. `light1`, `light2` | sways | `light1`, `light2` |
| `dusk_lamps` | 6.9 × 1.0 × 3.8 | 3136 | `lantern_string` with only warm light in it: clip `swing` | `swing` | `lamp 1`, `lamp 2`, `lamp 3`, `lamp 4`, `lamp 5` |
| `dusk_silk_1` | 4.2 × 1.6 × 3.3 | 2268 | silk drying on a bough, as `hanging_silk`, in wine, bone, dark teal, old gold | sways |  |
| `dusk_silk_2` | 4.1 × 1.7 × 3.3 | 2268 | silk drying on a bough, as `hanging_silk`, in wine, bone, dark teal, old gold | sways |  |
| `great_old_1` | 18.5 × 15.2 × 15.9 | 10846 | the great trees: `moth_tree` with dark bark, moss, and cord gone grey. `light1`, `light2` | sways | `light1`, `light2` |
| `great_old_2` | 17.8 × 14.0 × 12.8 | 10866 | the great trees: `moth_tree` with dark bark, moss, and cord gone grey. `light1`, `light2` | sways | `light1`, `light2` |
| `great_old_3` | 14.4 × 13.8 × 17.9 | 11727 | the great trees: `moth_tree` with dark bark, moss, and cord gone grey. `light1`, `light2` | sways | `light1`, `light2` |
| `log_old` | 9.6 × 4.1 × 2.2 | 1565 | one that has fallen, its root still in the earth it tore up; nobody can hide behind it |  |  |
| `moth_bowl` | 0.5 × 0.4 × 0.3 | 336 | a bowl of soup with its spoon; it steams at `steam` |  | `steam` |
| `moth_shoe` | 0.3 × 0.1 × 0.1 | 534 | a child's shoe of silk, very well made |  |  |
| `nursery_blanket_1` | 0.7 × 0.9 × 0.7 | 648 | over a child in one of the nursery's beds: up to the chin, and all the way |  |  |
| `nursery_blanket_2` | 0.7 × 1.3 × 0.7 | 648 | over a child in one of the nursery's beds: up to the chin, and all the way |  |  |
| `timber_wagon` | 5.0 × 2.4 × 3.1 | 5976 | a wagon of plum-coloured logs that drives itself: clip `roll`, its front to +x | `roll` | `chimney`, `grate`, `wheel 1`, `wheel 2`, `wheel 3`, `wheel 4` |
| `tree_old_1` | 10.9 × 10.1 × 16.4 | 5120 | trees nobody has ever cut: trunks 12 to 17 high on roots like walls, their thin crowns only at the very top | sways |  |
| `tree_old_2` | 9.9 × 9.5 × 18.9 | 5105 | trees nobody has ever cut: trunks 12 to 17 high on roots like walls, their thin crowns only at the very top | sways |  |
| `tree_old_3` | 9.0 × 8.0 × 14.2 | 4449 | trees nobody has ever cut: trunks 12 to 17 high on roots like walls, their thin crowns only at the very top | sways |  |
| `tree_old_dead_1` | 6.4 × 5.4 × 12.5 | 2325 | the same, long dead: broken off above, lichen on what is left of the boughs | sways |  |
| `tree_old_dead_2` | 5.9 × 5.8 × 8.9 | 2191 | the same, long dead: broken off above, lichen on what is left of the boughs | sways |  |

## The sea dyke

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `dyke_face_1` | 4.3 × 6.3 × 6.8 | 848 | the landward face of the dyke in pieces 4 m long that join along x: black timber on a slope, wet where the sea comes through |  |  |
| `dyke_face_2` | 4.3 × 6.3 × 6.8 | 884 | the landward face of the dyke in pieces 4 m long that join along x: black timber on a slope, wet where the sea comes through |  |  |
| `dyke_face_3` | 4.3 × 8.3 × 6.8 | 1488 | the landward face of the dyke in pieces 4 m long that join along x: black timber on a slope, wet where the sea comes through |  |  |
| `dyke_mill` | 8.4 × 6.0 × 12.9 | 4036 | a mill of the low fields; it turns with one clip and falls to the water with the other | `turn`, `fall`; sways | `body`, `sails` |
| `dyke_piles_1` | 4.0 × 0.9 × 1.2 | 454 | the stakes along its crown, in pieces 4 m long that join along x |  |  |
| `dyke_piles_2` | 4.0 × 0.8 × 1.2 | 542 | the stakes along its crown, in pieces 4 m long that join along x |  |  |
| `dyke_piles_3` | 4.0 × 1.1 × 1.5 | 848 | the stakes along its crown, in pieces 4 m long that join along x |  |  |
| `gate_burst` | 12.4 × 0.4 × 7.0 | 952 | the boards nailed over the sea gate's leaves; its clip begins with the gate's: three fly off while it holds, the rest when it gives | `burst` | `board 0`, `board 1`, `board 2`, `board 3`, `board 4`, `board 5`, `board 6`, `board 7`, `board 8`, `board 9`, `board 10`, `board 11`, `board 12`, `board 13`, `board 14`, `board 15`, `board 16`, `board 17`, `board 18`, `board 19`, `board 20`, `board 21`, `board 22`, `board 23`, `board 24`, `board 25`, `board 26`, `board 27`, `board 28`, `board 29`, `board 30`, `board 31`, `board 32`, `board 33` |
| `gate_house` | 15.7 × 11.1 × 9.3 | 8614 | the house over the sea gate, a room one can film in: open to the sea at its back, its floor at 0.2 | `burst` | `door left`, `door right`, `lamp`, `door lamp` |
| `gate_wheel` | 3.7 × 2.4 × 4.1 | 5006 | the wheel that opens the sea gate, 3.9 m across, its hub 2.1 m high; twice round in the 12 s of its clip | `turn` | `wheel` |
| `lantern_city` | 75.8 × 34.7 × 40.7 | 7831 | Lantern Harbor from far off, for the edge of a map: a hill of dark roofs, small lights and one great lamp tower |  |  |
| `sea_gate` | 22.0 × 7.5 × 11.4 | 5712 | the gate that holds the sea back, faces the fields; it groans for 3.2 s of its clip, then both leaves are thrown wide | `open` | `leaf left`, `leaf right` |
| `storm_tent_1` | 4.2 × 4.4 × 2.6 | 569 | a soldiers' tent of poor canvas, wet through and patched |  |  |
| `storm_tent_2` | 4.3 × 4.3 × 3.3 | 535 | a soldiers' tent of poor canvas, wet through and patched |  |  |
| `wall_gate` | 8.2 × 3.4 × 6.0 | 1184 | the way through a camp's rampart, 6 m wide, its two leaves of stakes open |  |  |

## Others

| Name | Size | Triangles | What it is for | Moves | Parts |
| --- | --- | --- | --- | --- | --- |
| `earth_1` | 11.4 × 1.4 × 4.6 | 14822 |  |  |  |
| `earth_2` | 11.0 × 1.3 × 4.3 | 12711 |  |  |  |
| `earth_3` | 11.0 × 1.6 × 4.2 | 17548 |  |  |  |
| `earth_4` | 11.0 × 1.6 × 4.2 | 7912 |  |  |  |
| `earth_5` | 11.0 × 1.3 × 4.2 | 13770 |  |  |  |
| `earth_6` | 11.4 × 1.2 × 4.2 | 20270 |  |  |  |
| `earth_7` | 11.0 × 1.5 × 4.2 | 5402 |  |  |  |
| `earth_8` | 11.0 × 1.5 × 4.2 | 5554 |  |  |  |
| `earth_lid` | 3.1 × 0.2 × 2.5 | 830 |  |  |  |
| `holy_bone` | 0.1 × 0.1 × 0.7 | 862 |  |  |  |
