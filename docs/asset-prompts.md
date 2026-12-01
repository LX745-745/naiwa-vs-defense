# 内置 imagegen 资源提示词

## 植物透明图集

Edit/composite the five source references into ONE transparent PNG game sprite atlas. Preserve source identities with minimal alterations, not cute redesigns. Layout MUST be a regular 3-column x 2-row sheet, six equal square cells, aspect ratio 3:2, suggested canvas 1536x1024. No borders, labels, shadows extending beyond cells, text or watermarks. All characters fully contained with 8% padding in each cell; ground baselines at 90% of cell height. Genuinely transparent background. No source photographic backgrounds, human hands or white rectangles.
Cell order, row-major:
(0,0) 奶葵, reference1: ragged tangled impasto yellow sunflower, crude gouged thick paint/clay texture, flat green-ring doll eyes and tiny stiff smile. Exactly retain ugly irregular petals and source face. Do not make a neat radial daisy. Entire flower fits cell, no added cute green stem.
(0,1) 奶豆射手, reference2 RIGHT HAND open-mouth pose: heavy seated green humanoid monster, huge cream belly and fat thighs, small merged head on long sloping back, five head leaves, gray fingers resting on belly, dark toes, bulging green-ring doll eyes and tiny round pursed open mouth, facing RIGHT. Preserve original chunky anatomy and awkward 3D plastic texture. No peashooter snout or cute dragon redesign.
(0,2) 奶蛋, reference3: broad tall yellow egg, original flat green iris eyes and tiny modeled human-like lips, plain wax/plastic body, source proportion and vacant face. No limbs, no cartoon eyes or blush.
(1,0) 奶包, reference4: original wide squat pale-yellow pleated handmade bun with pinched top, roughly stuck-on green-ring eyes and scratched tiny mouth, visibly uneven dough/squishy folds. Keep the body low; entire bun fits within cell with transparent space above. No person/hand.
(1,1) 奶瓜, reference5: original yellow/cream squat lumpy lobed gourd/pear with VERY THICK dark-green/black outline and long bent looped dark stalk, flat green-ring eyes, tiny rigid smile. Exact source silhouette, cheap synthetic plastic rendering.
(1,2) MUST BE ENTIRELY EMPTY transparent.
Keep each character's distinct ORIGINAL material. Do not unify or beautify. This atlas will be cropped into exactly six equal rectangles by code; no character or shadow may spill into adjacent cells. No duplicate figures. No background or platform watermark.

## 僵尸透明图集

Create ONE genuinely transparent PNG sprite atlas for a classic 2009 PC lane-defense zombie game. A regular 3-COLUMN x 3-ROW grid, nine equal square cells, overall SQUARE image, suggested 1536x1536. Each cell contains ONE full-body LEFT-FACING zombie with feet baseline at 92% cell height, 12% safe margins, same standing scale and alignment. Transparent background, no text, grid borders, grass, props outside the character or overlapping cells.
Columns types:
column1 ordinary recognizable 2009 style gray-green zombie: bulging asymmetrical off-white eyes, slack jaw few teeth, thin neck, brown ragged blazer, white shirt and red striped tie, blue torn trousers, oversized brown shoes.
column2 same zombie with tall orange traffic cone armor on head. Cone entirely visible with safe padding.
column3 same zombie with upside-down gray metal bucket armor on head, bucket entirely visible.
Rows animations:
row1 leftward WALK contact pose A, one leg advanced, both arms forward.
row2 leftward WALK contact pose B, opposite foot advanced, same character face/outfit/size.
row3 CHEW/ATTACK pose, leaning head left, jaw open, both hands reaching left; standing and same feet baseline.
All nine remain full-body side/three-quarter sprites facing LEFT. Normal non-gory cartoon zombies, recognizably classic PC lane-defense visual style, slightly rough hand-drawn outlines and muted flat cel shading, no adorable baby look and no modern glossy 3D. No blood or extra limbs. Keep no transparent holes inside bucket or cone. Each exact equal cell will be cropped directly by game code, so perfectly regular spatial registration matters. No ghosts, bodies lying down or death effects.

## 空场景

Create one EMPTY playable five-lane lawn-defense GAME BACKGROUND, wide landscape 16:9. NOT a screenshot with units, not poster, no UI. Classic hand-painted 2009 PC garden game look: a slightly elevated FRONT view of a flat rectangular front-yard lawn, 5 horizontal lanes and 9 equal planting columns with subtle alternating muted green grass tile values; straight horizontal lanes, no isometric perspective.
Precise layout: entire image uses 1536x864-like proportions. Paved left emergency-defense strip from x=0% to 13%, grass planting rectangle from x=13% to 91% and y=19% to 91%, narrow street/pavement at far right from91% to100%; thin paving along bottom. Partial cream house facade and a corner of red-tiled roof at extreme left; old white wooden fence across top, modest shrubs along upper lawn and outer edges. Top 0%-19% a simple darker blurred tree/fence area providing room for an overlaid HUD, no furniture or text. Lawn must be dominant, clear and empty, with fine worn grass and sparse small tufts, no large objects within cells.
Maintain consistent flat lane geometry and unobtrusive textures. No planted flowers, no sunflowers, no eggs, no dogs, no monsters, no zombies, no mower, no projectiles, no suns, no cards, no sun counter, no buttons, no title, no lettering, no flag bar. This is ONLY the empty garden layer that game code will place sprites and HUD on. Earthy slightly worn classic 2D painted game art, not glossy mobile fantasy garden.
