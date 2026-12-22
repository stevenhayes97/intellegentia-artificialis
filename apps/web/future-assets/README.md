# Future icon assets

Line icons drawn to match the pillar home icon in `src/App.svelte`. Open `preview.html` in a browser to see them all.

Dictionary word pages load every `*.svg` here at build time. A Latin `entry_key` resolves to an icon in this order:

1. `src/word-gloss-icon-map.json` → `byEntryKey` (one dictionary row)
2. Same file → `byLemma` (all homographs sharing an icon, e.g. `canis` → `dog.svg`, `miles` → `legionary.svg`)
3. Same file → `slugKeywords` (English gloss phrases matched loosely against the rank-1 gloss so many words can share one icon, e.g. soldier → `legionary.svg`)
4. `pantheon/{lemma}.svg` when the lemma matches the file name (`Juno` → `pantheon/juno.svg`; uses J spelling, not search-style I)
5. SVG at the root whose basename equals the lemma (`gladius` → `gladius.svg`, `aquila1` → `aquila.svg`)
6. SVG whose basename equals the full folded `entry_key`

English file names stay as-is; add or adjust rows in `word-gloss-icon-map.json` (`byLemma` for stable Latin→icon links, `slugKeywords` for loose English gloss→icon links). From the repo root, run `npm run icons:map` to validate, or `npm run icons:map:suggest` for curated-gloss hints (basename tokens and `slugKeywords`). Unused icons stay in the JS bundle but cost nothing at runtime until someone opens a matching entry.

| File | Subject |
| --- | --- |
| `aquila.svg` | Legionary eagle standard: wings raised, perched on a bar above a wreath on the staff |
| `caesar-bust.svg` | Julius Caesar in profile, laurel crown and ribbons, draped bust on a plinth |
| `cross.svg` | Latin cross with flared terminals on three Calvary steps |
| `cathedral.svg` | After the Duomo of Florence: pointed ribbed dome, lantern, gabled facade with rose window, and a campanile |
| `gladius.svg` | Short, broad, waisted blade with a long point, oval guard, ridged grip, ball pommel |
| `spatha.svg` | Long, narrow, parallel-edged blade with a rounded point, narrow guard, lens pommel |
| `scutum.svg` | Curved rectangular shield with spina, umbo (boss), and Jupiter's thunderbolts |
| `lightning-bolt.svg` | Lightning bolt |
| `hasta.svg` | Spear: leaf-shaped head, socket, long shaft, butt spike |
| `pilum.svg` | Javelin: small pyramidal point on a long thin iron shank, wooden block, shaft |
| `bow.svg` | Recurved composite bow with grip and string |
| `arrow.svg` | Arrow with head and fletching, on the diagonal |
| `horse.svg` | Horse's head and neck in profile, with mane |
| `wine.svg` | Wine goblet beside a bunch of grapes |
| `cow.svg` | Cow's head from the front, horns and ears |
| `raven.svg` | Raven perched on a branch |
| `owl.svg` | Owl from the front (Minerva's bird), on a branch |
| `flower.svg` | Five-petalled flower with stem and two leaves |
| `dog.svg` | After the Cave Canem mosaic in Pompeii: snarling, collared, on a chain |
| `cloud.svg` | Cloud |
| `sun.svg` | Sun with eight rays |
| `moon.svg` | Crescent moon with stars |
| `temple.svg` | Roman temple: pediment, four columns, stepped podium |
| `chariot.svg` | Chariot from the side: car, spoked wheel, pole and yoke |
| `forum.svg` | Forum ruins: three columns under a broken entablature, a broken column beside them |
| `arena.svg` | After the Colosseum: arcaded storeys with the ruined upper edge |
| `legionary.svg` | Infantryman from the front: helmet with cheek guards, segmented armour, pilum held upright |
| `centurion.svg` | Centurion from the front: helmet with the side-to-side crest, phalerae (medals) on a harness |
| `tribune.svg` | Military tribune from the front: helmet with a tall front-to-back plume, cloak pinned at the shoulder, knotted officer's sash |
| `general.svg` | General (dux) from the front: bare head with a laurel wreath, cloak behind the shoulders, muscled cuirass |
| `commander.svg` | Imperator, engraved style: laurel-crowned commander from the front, cuirass, paludamentum pinned with a round brooch |
| `eagle-thunderbolt.svg` | Imperium, engraved style: Jupiter's eagle with raised wings, gripping a thunderbolt |
| `magistrate.svg` | Praetor, engraved style: man in a bordered toga between two fasces without axes, as carried inside Rome |
| `boar-spears.svg` | Venator, engraved style: boar's head over two crossed hunting spears (venabula) |
| `curia.svg` | Senate house (Curia Julia): low pediment, tall facade, three windows, bronze doors, steps |
| `star.svg` | Astronomical star: four long concave rays, short diagonal glints, bright core |
| `wave.svg` | Breaking wave above a swell |
| `ship.svg` | Roman galley: ram at the bow, curled stern, mast with square sail, oars |
| `boat.svg` | Small sailing boat with two triangular sails on the water |
| `cart.svg` | Ox-cart (plaustrum): slatted bed, solid wheel, draught pole and yoke |
| `lion.svg` | Lion's face inside a spiky mane |
| `wolf.svg` | Wolf's head from the front: tall ears, cheek ruff, long muzzle |
| `priest.svg` | Catholic priest: biretta, Roman collar, cassock buttons |
| `bishop.svg` | Bishop: mitre with cross, pectoral cross, crosier |
| `pope.svg` | Pope: triple-crowned papal tiara, mozzetta, pectoral cross, papal cross-staff |
| `roman-priest.svg` | Roman priest sacrificing *capite velato* (toga drawn over the head), holding the augur's lituus |

## Pantheon (`pantheon/`)

One emblem per god rather than a picture of the god: the twelve Dii Consentes, plus Bacchus, Pluto, Janus and Saturn. Where the best-known emblem is already a general icon here (Minerva's owl, Jupiter's eagle, Bacchus's wine), the pantheon icon uses another of the god's attributes so the two sets don't collide.

| File | God | Emblem |
| --- | --- | --- |
| `jupiter.svg` | Jupiter | Winged thunderbolt (fulmen) |
| `juno.svg` | Juno | Peacock feather |
| `neptune.svg` | Neptune | Trident |
| `minerva.svg` | Minerva | Olive branch |
| `mars.svg` | Mars | Round shield and spear |
| `venus.svg` | Venus | Scallop shell |
| `apollo.svg` | Apollo | Lyre |
| `diana.svg` | Diana | Quiver of arrows and crescent moon |
| `vulcan.svg` | Vulcan | Hammer and anvil |
| `vesta.svg` | Vesta | Sacred flame on the hearth altar |
| `mercury.svg` | Mercury | Caduceus |
| `ceres.svg` | Ceres | Ear of wheat |
| `bacchus.svg` | Bacchus | Thyrsus (pine-cone staff with ribbons) |
| `pluto.svg` | Pluto | Bident |
| `janus.svg` | Janus | Key of the gates |
| `saturn.svg` | Saturn | Sickle |

## Everyday nouns

Concrete nouns from the dictionary, plus abstract nouns with an obvious emblem (death → skull, victory → laurel wreath, justice → scales, liberty → felt cap, war → crossed swords, time → hourglass, love → heart). Purely abstract nouns (hunger, hope, anger) have no icon. Some words reuse an existing icon instead of a new file: peace and olive → `pantheon/minerva.svg` (olive branch), grain → `pantheon/ceres.svg`, lyre → `pantheon/apollo.svg`, hammer → `pantheon/vulcan.svg`, sickle → `pantheon/saturn.svg`, sea → `wave.svg`, night → `moon.svg`, day → `sun.svg`, wisdom → `owl.svg`, bull → `cow.svg`, she-wolf → `wolf.svg`, lily/violet/poppy → `flower.svg`, pine and fig tree → `tree.svg`, ivy → `leaf.svg`, ear of grain → `pantheon/ceres.svg`, fleece → `sheep.svg`, roof → `house.svg`, queen → `crown.svg`, shellfish → `pantheon/venus.svg` (scallop shell), rudder → `oar.svg` (the Roman steering oar), anvil → `pantheon/vulcan.svg`, hearth → `pantheon/vesta.svg`, furnace → `fire.svg`, pickaxe → `axe.svg`, carriage → `cart.svg`, skiff → `boat.svg`, food → `bread.svg`, swallow/thrush/sparrow → `bird.svg`, fort → `tower.svg`, citadel → `city.svg`, Brutus (the noun `Brutus2` only) → `dagger.svg`, king → `crown.svg`, army and legion → `legionary.svg`, soldier's boot → `sandal.svg`, harbour → `anchor.svg`, fleet and ship → `ship.svg`, sail → `boat.svg`, marine → `sailor.svg`, helmsman → `oar.svg`, prison → `chain.svg`, standard (signum) → `standard.svg`, arms → `scutum.svg`, law, right and judge → `scales.svg`, victor → `laurel-wreath.svg`, archer → `bow.svg`, vine → `wine.svg`, the seasons → `flower.svg` (spring), `sun.svg` (summer), `leaf.svg` (autumn), `snow.svg` (winter), evening → `star.svg` (the evening star), hill and Olympus → `mountain.svg`, spring (fons) → `water.svg`, sacrifice → `altar.svg`, carriage (raeda) → `cart.svg`, pack → `sack.svg`, price, tax, toll and profit → `coin.svg`, portico → `column.svg`, Cyclops → `eye.svg`, fortune → `wheel.svg` (Fortune's wheel), wedding → `ring.svg`, song → `pantheon/apollo.svg` (lyre), peacock → `pantheon/juno.svg`, swan → `bird.svg`, reaper → `pantheon/saturn.svg` (sickle), harvest → `pantheon/ceres.svg`, cornfield → `field.svg`, craftsman → `pantheon/vulcan.svg` (hammer), potter → `amphora.svg`, baker → `bread.svg`, fisherman → `fish.svg`, actor → `mask.svg`, circus → `chariot.svg`, father, mother, son, daughter and husband → `man.svg`, `woman.svg`, `boy.svg`, `girl.svg`, eagle-bearer → `aquila.svg`, image-bearer → `standard.svg`, horn-blower → `horn.svg`, cavalry squadron → `horse.svg`, cohort, skirmisher, recruit and veteran → `legionary.svg`, headquarters (praetorium) → `tent.svg`, buckler → `scutum.svg`, ram (aries, also the battering ram) → `sheep.svg`, captive → `chain.svg`, quaestor and tax (vectigal) → `coin.svg`, citizen and candidate → `toga.svg`, freedman → `pileus.svg` (the cap given at manumission), scribe and vote → `wax-tablet.svg`, Caesar → `caesar-bust.svg`.

Icons are matched to words by `byLemma` and `byEntryKey`, not by loose gloss keywords, wherever a keyword would also catch verbs or derived adjectives (venor, "hunt"; gladiatorius, "gladiatorial").

### Nature

| File | Subject | Latin |
| --- | --- | --- |
| `tree.svg` | Tree | arbor, quercus |
| `water.svg` | Water (drops) | aqua |
| `fire.svg` | Fire (flames) | flamma, ignis |
| `mountain.svg` | Mountain | mons, montanus |
| `river.svg` | River between reedy banks | amnis, flumen, fluvius |
| `forest.svg` | Forest | nemus, silva |
| `island.svg` | Island with a palm tree | insula |
| `snow.svg` | Snowflake | nix |
| `rain.svg` | Rain cloud | imber, pluvia |
| `wind.svg` | Wind | ventus |
| `leaf.svg` | Leaf | folium |
| `rose.svg` | Rose | rosa |
| `stone.svg` | Stones (a heap of rocks) | lapis, saxum |
| `grass.svg` | Tufts of grass | gramen, herba |
| `field.svg` | Ploughed field running to the horizon | ager, campus, seges |
| `volcano.svg` | Volcano erupting: cone, lava, plume of smoke | Aetna, Vesuvius |
| `storm.svg` | Thundercloud with lightning and rain | procella, tempestas |

### Animals

| File | Subject | Latin |
| --- | --- | --- |
| `bird.svg` | Bird perched | avis |
| `fish.svg` | Fish | piscis |
| `snake.svg` | Snake | anguis, coluber, serpens |
| `bee.svg` | Bee | apis, mel |
| `cat.svg` | Cat sitting | feles, felis |
| `sheep.svg` | Sheep | agnus, ovis |
| `pig.svg` | Pig | aper, porcus, sus, verres |
| `goat.svg` | Goat | caper, capra, haedus |
| `stag.svg` | Stag | cervus |
| `hare.svg` | Hare | lepus |
| `bear.svg` | Bear | ursus |
| `rooster.svg` | Rooster | gallus |
| `dove.svg` | Dove in flight | columba |
| `parrot.svg` | Parrot perched: hooked beak, eye ring, long tail | psittacus |
| `elephant.svg` | Elephant | elephantus |
| `mouse.svg` | Mouse | mus |
| `dolphin.svg` | Dolphin leaping | delphinus |
| `tortoise.svg` | Tortoise | testudo |
| `fox.svg` | Fox | vulpes |
| `frog.svg` | Frog | rana |
| `donkey.svg` | Donkey's head from the front, long ears | asinus, mulus |
| `spider.svg` | Spider hanging on its thread | aranea |
| `scorpion.svg` | Scorpion with raised sting | scorpio, scorpius |
| `butterfly.svg` | Butterfly | papilio |
| `ant.svg` | Ant | formica |
| `octopus.svg` | Octopus | polypus |
| `nest.svg` | Nest with eggs | nidus |
| `goose.svg` | Goose: long neck, upturned tail | anser |
| `ape.svg` | Ape's face: round ears, bare muzzle | simia |
| `crab.svg` | Crab with raised pincers and eyes on stalks | cancer |

### Buildings and places

| File | Subject | Latin |
| --- | --- | --- |
| `house.svg` | Roman house (domus) | casa, domus, villa |
| `gate.svg` | City gate | porta |
| `door.svg` | Door | ianua |
| `wall.svg` | Wall of squared stones | maceria, moenia, murus, paries |
| `road.svg` | Road running to the horizon, with a milestone | via |
| `city.svg` | Walled city | oppidum, urbs |
| `bridge.svg` | Arched bridge | pons |
| `tower.svg` | Tower | turris |
| `column.svg` | Column | columna |
| `altar.svg` | Altar with a flame | ara |
| `well.svg` | Well | puteus |
| `window.svg` | Arched window | fenestra |
| `aqueduct.svg` | Aqueduct: two tiers of arches under a water channel | aquaeductus |
| `tent.svg` | Army tent (tentorium) with its door flaps open | castra, tabernaculum, tentorium |
| `labyrinth.svg` | Square labyrinth, as in Roman mosaics | labyrinthus |

### Objects

| File | Subject | Latin |
| --- | --- | --- |
| `book.svg` | Book | codex, liber |
| `scroll.svg` | Scroll (volumen) | volumen |
| `letter.svg` | Letter (sealed) | epistola, epistula |
| `wax-tablet.svg` | Wax tablet and stylus | tabella, tabula |
| `table.svg` | Table | mensa |
| `chair.svg` | Chair | sella |
| `bed.svg` | Bed (couch) | lectus |
| `lamp.svg` | Oil lamp (lucerna) | lucerna, lumen, lux |
| `torch.svg` | Torch | fax, taeda |
| `key.svg` | Key | clavis |
| `ring.svg` | Signet ring | anulus |
| `crown.svg` | Crown | corona, diadema |
| `laurel-wreath.svg` | Laurel wreath | gloria, laurea, laurus, triumphus, victoria |
| `helmet.svg` | Helmet (galea) in profile | cassis, galea |
| `cuirass.svg` | Cuirass (lorica) | lorica, thorax |
| `toga.svg` | Toga | toga |
| `sandal.svg` | Sandal | calceus, cothurnus, crepida, soccus, solea |
| `coin.svg` | Coins (denarii) | denarius, nomisma, nummus, pecunia |
| `trumpet.svg` | Trumpet (tuba) | bucina, tuba |
| `cup.svg` | Cup (two-handled) | calix, poculum |
| `amphora.svg` | Amphora | amphora |
| `knife.svg` | Knife | culter |
| `axe.svg` | Axe | securis |
| `dagger.svg` | Dagger (pugio) | pugio, sica |
| `ladder.svg` | Ladder | scala |
| `wheel.svg` | Wheel | rota |
| `oar.svg` | Oar | remus |
| `anchor.svg` | Anchor | ancora |
| `mirror.svg` | Hand mirror | speculum |
| `feather.svg` | Feather (quill) | penna, pluma |
| `standard.svg` | Standard (vexillum) | signifer, vexillarius, vexillum |
| `chest.svg` | Chest (arca) with domed lid and lock | arca, cista, thesaurus |
| `candle.svg` | Candle on a dish | candela, cereus |
| `chain.svg` | Chain | catena |
| `comb.svg` | Comb | pecten |
| `sceptre.svg` | Sceptre | sceptrum |
| `saw.svg` | Saw | serra |
| `spade.svg` | Spade | pala |
| `plough.svg` | Plough (ard) | aratrum |
| `drum.svg` | Drum | tympanum |
| `tunic.svg` | Tunic with clavi | tunica, vestis |
| `basket.svg` | Basket | calathus, corbis |
| `sack.svg` | Sack tied at the neck | saccus |
| `die.svg` | Die | alea, tessera |
| `horn.svg` | Horn | cornu |
| `wing.svg` | Wing | ala |
| `wood.svg` | Stacked logs | lignum |
| `gold.svg` | Gold ingots | aurum |
| `fasces.svg` | Fasces: rods bound with thongs, an axe blade at the top | consul, dictator, fascis, lictor, magistratus, proconsul, propraetor |
| `curule-chair.svg` | Curule chair (sella curulis): folding seat on curved crossed legs | aedilis, censor, curulis |
| `sling.svg` | Sling: finger loop, two cords, pouch holding a lead shot | funda, funditor |
| `net.svg` | Net hanging from a cord, with a sinker | casses, plaga, rete, retiarius |
| `ball.svg` | Ball stitched from three leather panels | pila |

### Food

| File | Subject | Latin |
| --- | --- | --- |
| `bread.svg` | Loaf of bread | panis |
| `cheese.svg` | Cheese | caseus |
| `egg.svg` | Egg | ovum |
| `apple.svg` | Apple | malum, pomum |
| `milk.svg` | Milk carton | lac, lacte |
| `salt.svg` | Salt shaker | sal, salinum, salio (to salt) |

### Body

| File | Subject | Latin |
| --- | --- | --- |
| `eye.svg` | Eye | oculus |
| `hand.svg` | Hand | manus |
| `foot.svg` | Foot in profile | pes |
| `tooth.svg` | Tooth | dens |
| `bone.svg` | Bone | os |
| `heart.svg` | Heart | amor, cor |
| `skull.svg` | Skull | mors |
| `head.svg` | Head in profile | caput |
| `ear.svg` | Ear | auris |
| `lips.svg` | Lips | os (mouth) |
| `boy.svg` | Boy in a propeller cap | puellus, puer |
| `girl.svg` | Girl with pigtails | adulescentula, muliercula, puella, puera |
| `man.svg` | Man with short hair | vir |
| `woman.svg` | Woman with long hair | femina, mulier, uxor |
| `sailor.svg` | Sailor in a white cap and square collar | nauta, navita |
| `pirate.svg` | Pirate with a tricorn hat and eye patch | pirata |
| `thief.svg` | Cartoon burglar: knitted cap, eye mask, striped jersey, sack of loot | fur, latro (`latro2` only) |
| `hunter.svg` | Hunter: feathered cap, boar spear with a crossbar | (unused; venator has `boar-spears.svg`) |
| `farmer.svg` | Farmer: broad straw hat, pitchfork | agricola, colonus |
| `shepherd.svg` | Shepherd: headcloth, crook | opilio, pastor |
| `cook.svg` | Cook: tall puffed cap, double-breasted jacket | coquus |
| `gladiator.svg` | Gladiator (murmillo): crested helmet with a broad brim and grilled visor | andabata, gladiator, lanista, mirmillo, murmillo |
| `old-man.svg` | Old man: bald, bearded, with a walking stick | avus, senex |
| `old-woman.svg` | Old woman: hair in a bun, round glasses | anicula, anus, avia |
| `baby.svg` | Baby in swaddling bands | infans |

### Emblems

| File | Subject | Latin |
| --- | --- | --- |
| `hourglass.svg` | Hourglass | hora, tempus |
| `scales.svg` | Scales (balance) | iustitia, libra, statera, trutina |
| `pileus.svg` | Felt cap of liberty (pilleus) | libertas, pilleus |
| `crossed-swords.svg` | Crossed swords | bellum, proelium, pugna |
| `mask.svg` | Theatre mask | persona |
| `theatre-masks.svg` | Comedy and tragedy masks | comoedia, scaena, theatrum, tragoedia |
| `medical-cross.svg` | Medical cross (Greek cross, the hospital sign) | medicus (`medicus1` only) |

## Conventions

- `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.5"`, round caps and joins. Small details (eyes, laurel leaves) are filled with `currentColor`.
- Four icons are in an engraved style instead (`commander`, `eagle-thunderbolt`, `magistrate`, `boar-spears`): `viewBox="0 0 96 96"`, solid `fill="currentColor"` shapes with the detail cut out as gaps, no strokes. They keep `width="24" height="24"`, which the word page replaces with 56.
- Every icon colours itself from the surrounding text colour, so it follows hover and theme changes like the pillar does.
- Each file has a `<title>`. When an icon labels a link on its own, give the `<title>` an `id` and point `aria-labelledby` at it (as the pillar does). When it sits next to visible text, use `aria-hidden="true"` and drop the `role`.
- They are drawn for 24–48px. Below about 20px the cathedral and Caesar lose detail.

## Using one

Paste the markup inline in a Svelte component (like the pillar) and add the `icon` class from `src/app.css`:

```svelte
<a href="#sentences">
  <svg class="icon" aria-hidden="true" ...>…</svg>
  Sentences
</a>
```

Size and colour modifiers: `icon--sm`, `icon--lg`, `icon--accent`. Icons inside a hovered link or button turn the same red as the pillar.

To use a file as an image instead, move it into `public/` (served as-is) or `src/assets/` (bundled), then `<img src="/aquila.svg" alt="">`. An `<img>` cannot inherit `currentColor`, so it renders black.
