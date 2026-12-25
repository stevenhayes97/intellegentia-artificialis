# Future icon assets

Line icons drawn to match the pillar home icon in `src/App.svelte`. Open `preview.html` in a browser to see them all.

Dictionary word pages load every `*.svg` here at build time. A Latin `entry_key` resolves to an icon in this order:

1. `src/word-gloss-icon-map.json` → `byEntryKey` (one dictionary row; `null` shows no icon, for a namesake the later rules would catch, such as the surname `Aquila2`)
2. Same file → `byLemma` (all homographs sharing an icon, e.g. `canis` → `dog.svg`, `miles` → `legionary.svg`)
3. Same file → `slugKeywords` (English gloss phrases matched loosely against the rank-1 gloss so many words can share one icon, e.g. soldier → `legionary.svg`)
4. `pantheon/{lemma}.svg` when the lemma matches the file name (`Juno` → `pantheon/juno.svg`; uses J spelling, not search-style I)
5. SVG at the root whose basename equals the lemma (`gladius` → `gladius.svg`, `aquila1` → `aquila.svg`)
6. SVG whose basename equals the full folded `entry_key`

English file names stay as-is; add or adjust rows in `word-gloss-icon-map.json` (`byLemma` for stable Latin→icon links, `slugKeywords` for loose English gloss→icon links). From the repo root, run `npm run icons:map` to validate, or `npm run icons:map:suggest` for curated-gloss hints (basename tokens and `slugKeywords`). Unused icons stay in the JS bundle but cost nothing at runtime until someone opens a matching entry.

| File                    | Subject                                                                                                                       |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `aquila.svg`            | Legionary eagle standard: wings raised, perched on a bar above a wreath on the staff                                          |
| `caesar-bust.svg`       | Julius Caesar in profile, laurel crown and ribbons, draped bust on a plinth                                                   |
| `cross.svg`             | Latin cross with trefoil ends on three Calvary steps                                                                          |
| `cathedral.svg`         | After the Duomo of Florence: pointed ribbed dome, lantern, gabled facade with rose window, and a campanile (also Florentia)   |
| `gladius.svg`           | Short, broad, waisted blade with a long point, oval guard, ridged grip, ball pommel                                           |
| `spatha.svg`            | Long, narrow, parallel-edged blade with a rounded point, narrow guard, lens pommel                                            |
| `scutum.svg`            | Curved rectangular shield with spina, umbo (boss), and Jupiter's thunderbolts                                                 |
| `lightning-bolt.svg`    | Lightning bolt                                                                                                                |
| `hasta.svg`             | Spear: leaf-shaped head, socket, long shaft, butt spike                                                                       |
| `pilum.svg`             | Javelin: small pyramidal point on a long thin iron shank, wooden block, shaft                                                 |
| `bow.svg`               | Recurved composite bow with grip and string (also Parthi)                                                                     |
| `arrow.svg`             | Arrow with head and fletching, on the diagonal                                                                                |
| `horse.svg`             | Horse's head and neck in profile, with mane                                                                                   |
| `wine.svg`              | Wine goblet beside a bunch of grapes                                                                                          |
| `cow.svg`               | Cow's head from the front, horns and ears                                                                                     |
| `raven.svg`             | Raven perched on a branch                                                                                                     |
| `owl.svg`               | Owl from the front (Minerva's bird), on a branch (also Athenae)                                                               |
| `flower.svg`            | Five-petalled flower with stem and two leaves                                                                                 |
| `dog.svg`               | After the Cave Canem mosaic in Pompeii: snarling and collared                                                                 |
| `cloud.svg`             | Cloud                                                                                                                         |
| `sun.svg`               | Sun with eight rays                                                                                                           |
| `moon.svg`              | Crescent moon with stars                                                                                                      |
| `temple.svg`            | Roman temple: pediment, four columns, stepped podium                                                                          |
| `chariot.svg`           | Chariot from the side: car with a high curved front, spoked wheel, pole and yoke                                              |
| `forum.svg`             | Forum ruins: three columns under a broken entablature, a broken column beside them                                            |
| `arena.svg`             | After the Colosseum: arcaded storeys with the ruined upper edge (also Capua, Roma, Verona)                                    |
| `legionary.svg`         | Infantryman from the front: helmet with cheek guards, segmented armour, pilum held upright                                    |
| `centurion.svg`         | Centurion from the front: helmet with the side-to-side crest, phalerae (medals) on a harness                                  |
| `tribune.svg`           | Military tribune from the front: helmet with a tall front-to-back plume, cloak pinned at the shoulder, knotted officer's sash |
| `general.svg`           | General (dux) from the front: bare head with a laurel wreath, cloak behind the shoulders, muscled cuirass                     |
| `commander.svg`         | Imperator, engraved style: laurel-crowned commander from the front, cuirass, paludamentum pinned with a round brooch          |
| `eagle-thunderbolt.svg` | Imperium, engraved style: Jupiter's eagle with raised wings, gripping a thunderbolt                                           |
| `magistrate.svg`        | Praetor, engraved style: man in a bordered toga between two fasces without axes, as carried inside Rome                       |
| `boar-spears.svg`       | Venator, engraved style: boar's head over two crossed hunting spears (venabula)                                               |
| `curia.svg`             | Senate house (Curia Julia): low pediment, tall facade, three windows, bronze doors, steps                                     |
| `star.svg`              | Astronomical star: four long concave rays, short diagonal glints, bright core (also Bethlehem)                                |
| `wave.svg`              | Breaking wave above a swell                                                                                                   |
| `ship.svg`              | Roman galley: ram at the bow, curled stern, mast with square sail, oars                                                       |
| `boat.svg`              | Small sailing boat with two triangular sails on the water                                                                     |
| `cart.svg`              | Ox-cart (plaustrum): slatted bed, solid wheel, draught pole and yoke                                                          |
| `lion.svg`              | Lion's face inside a spiky mane                                                                                               |
| `wolf.svg`              | Wolf's head from the front: tall ears, cheek ruff, long muzzle                                                                |
| `priest.svg`            | Catholic priest: biretta, Roman collar, cassock buttons                                                                       |
| `bishop.svg`            | Bishop: mitre with cross, pectoral cross, crosier                                                                             |
| `pope.svg`              | Pope: triple-crowned papal tiara, mozzetta, pectoral cross, papal cross-staff                                                 |
| `roman-priest.svg`      | Roman priest sacrificing _capite velato_ (toga drawn over the head), holding the augur's lituus                               |

## Pantheon (`pantheon/`)

One emblem per god rather than a picture of the god: the twelve Dii Consentes, plus Bacchus, Pluto, Janus and Saturn. Where the best-known emblem is already a general icon here (Minerva's owl, Jupiter's eagle, Bacchus's wine), the pantheon icon uses another of the god's attributes so the two sets don't collide.

| File          | God     | Emblem                                    |
| ------------- | ------- | ----------------------------------------- |
| `jupiter.svg` | Jupiter | Winged thunderbolt (fulmen)               |
| `juno.svg`    | Juno    | Peacock feather                           |
| `neptune.svg` | Neptune | Trident                                   |
| `minerva.svg` | Minerva | Olive branch                              |
| `mars.svg`    | Mars    | Round shield and spear                    |
| `venus.svg`   | Venus   | Scallop shell                             |
| `apollo.svg`  | Apollo  | Lyre                                      |
| `diana.svg`   | Diana   | Crescent moon over a drawn bow            |
| `vulcan.svg`  | Vulcan  | Hammer and anvil                          |
| `vesta.svg`   | Vesta   | Sacred flame on the hearth altar          |
| `mercury.svg` | Mercury | Caduceus                                  |
| `ceres.svg`   | Ceres   | Ear of wheat                              |
| `bacchus.svg` | Bacchus | Thyrsus (pine-cone staff twined with ivy) |
| `pluto.svg`   | Pluto   | Bident                                    |
| `janus.svg`   | Janus   | Key of the gates                          |
| `saturn.svg`  | Saturn  | Sickle                                    |

## Everyday nouns

Concrete nouns from the dictionary, plus abstract nouns with an obvious emblem (death → skull, victory → laurel wreath, justice → scales, liberty → felt cap, war → crossed swords, time → hourglass, love → heart). Purely abstract nouns (hunger, hope, anger) have no icon. Some words reuse an existing icon instead of a new file: peace and olive → `pantheon/minerva.svg` (olive branch), grain → `pantheon/ceres.svg`, lyre → `pantheon/apollo.svg`, sea → `wave.svg`, night → `moon.svg`, day → `sun.svg`, wisdom → `owl.svg`, bull → `cow.svg`, she-wolf → `wolf.svg`, lily/violet/poppy → `flower.svg`, pine and fig tree → `tree.svg`, ivy → `leaf.svg`, ear of grain → `pantheon/ceres.svg`, fleece → `sheep.svg`, roof → `house.svg`, queen → `crown.svg`, shellfish → `pantheon/venus.svg` (scallop shell), rudder → `oar.svg` (the Roman steering oar), anvil → `pantheon/vulcan.svg`, hearth → `pantheon/vesta.svg`, furnace → `fire.svg`, pickaxe → `axe.svg`, carriage → `cart.svg`, skiff → `boat.svg`, food → `bread.svg`, swallow/thrush/sparrow → `bird.svg`, fort → `tower.svg`, citadel → `city.svg`, Brutus (the noun `Brutus2` only) → `dagger.svg`, king → `crown.svg`, army and legion → `legionary.svg`, soldier's boot (caliga) → `sandal.svg`, harbour → `anchor.svg`, fleet and ship → `ship.svg`, sail → `boat.svg`, marine → `sailor.svg`, helmsman → `oar.svg`, prison → `chain.svg`, standard (signum) → `standard.svg`, arms → `scutum.svg`, law, right and judge → `scales.svg`, victor → `laurel-wreath.svg`, archer → `bow.svg`, vine → `wine.svg`, the seasons → `flower.svg` (spring), `sun.svg` (summer), `leaf.svg` (autumn), `snow.svg` (winter), evening → `star.svg` (the evening star), hill and Olympus → `mountain.svg`, spring (fons) → `water.svg`, sacrifice → `altar.svg`, carriage (raeda) → `cart.svg`, pack → `sack.svg`, price, tax, toll and profit → `coin.svg`, portico → `column.svg`, Cyclops → `eye.svg`, fortune → `wheel.svg` (Fortune's wheel), wedding → `ring.svg`, song → `pantheon/apollo.svg` (lyre), peacock → `pantheon/juno.svg`, harvest → `pantheon/ceres.svg`, cornfield → `field.svg`, craftsman → `pantheon/vulcan.svg` (hammer), potter → `amphora.svg`, baker → `bread.svg`, fisherman → `fish.svg`, actor → `mask.svg`, circus → `chariot.svg`, father, mother, son, daughter and husband → `man.svg`, `woman.svg`, `boy.svg`, `girl.svg`, eagle-bearer → `aquila.svg`, image-bearer → `standard.svg`, horn-blower → `horn.svg`, cavalry squadron → `horse.svg`, cohort, recruit and veteran → `legionary.svg`, headquarters (praetorium) → `tent.svg`, buckler → `scutum.svg`, ram (aries, also the battering ram) → `sheep.svg`, captive → `chain.svg`, quaestor and tax (vectigal) → `coin.svg`, citizen and candidate → `toga.svg`, freedman → `pileus.svg` (the cap given at manumission), scribe and vote → `wax-tablet.svg`, Caesar → `caesar-bust.svg`, skirmisher and fire-javelin → `pilum.svg`, bars and bolts of a door → `door.svg`, basilica (the forum hall) and council house → `curia.svg`, temple (aedes) → `temple.svg`, pontiff → `roman-priest.svg`, dishes and platters → `bowl.svg`, trees by species → `tree.svg`, birds by species → `bird.svg`.

Icons are matched to words by `byLemma` and `byEntryKey`, not by loose gloss keywords, wherever a keyword would also catch verbs or derived adjectives (venor, "hunt"; gladiatorius, "gladiatorial").

### Nature

| File            | Subject                                      | Latin                                                        |
| --------------- | -------------------------------------------- | ------------------------------------------------------------ |
| `tree.svg`      | Tree                                         | arbor, quercus                                               |
| `water.svg`     | Water (drops)                                | aqua                                                         |
| `fire.svg`      | Fire (flames)                                | flamma, ignis                                                |
| `mountain.svg`  | Mountain                                     | mons, montanus                                               |
| `river.svg`     | River between reedy banks                    | amnis, flumen, fluvius                                       |
| `forest.svg`    | Forest                                       | nemus, silva                                                 |
| `island.svg`    | Island with a palm tree                      | insula, Corsica, Cyprus, Hibernia, Melita, Sardinia, Sicilia |
| `snow.svg`      | Snowflake                                    | nix                                                          |
| `rain.svg`      | Rain cloud                                   | imber, pluvia                                                |
| `wind.svg`      | Wind                                         | ventus                                                       |
| `leaf.svg`      | Leaf                                         | folium                                                       |
| `rose.svg`      | Rose                                         | rosa                                                         |
| `stone.svg`     | Stones (a heap of rocks)                     | lapis, saxum                                                 |
| `grass.svg`     | Tufts of grass                               | gramen, herba                                                |
| `field.svg`     | Ploughed field running to the horizon        | ager, campus, seges                                          |
| `volcano.svg`   | Volcano erupting: cone, lava, plume of smoke | Aetna, Vesuvius, Herculaneum, Neapolis, Pompeji              |
| `storm.svg`     | Thundercloud with lightning and rain         | procella, tempestas                                          |
| `acorn.svg`     | Acorn in its cup, with a stalk               | balanus, glans                                               |
| `mushroom.svg`  | Mushroom with a broad cap                    | boletus, fungus                                              |
| `onion.svg`     | Onion with roots and sprouting top           | bulbus, caepa                                                |
| `garlic.svg`    | Head of garlic showing its cloves            | allium                                                       |
| `cabbage.svg`   | Cabbage head with outer leaves               | brassica, holus                                              |
| `grapes.svg`    | Bunch of grapes with a leaf and stalk        | racemus, uva                                                 |
| `pear.svg`      | Pear with a stalk and leaf                   | pirum                                                        |
| `walnut.svg`    | Walnut in its shell                          | juglans, nux                                                 |
| `branch.svg`    | Leafy branch                                 | ramus                                                        |
| `reed.svg`      | Reeds with flag leaves, rising from water    | canna, harundo                                               |
| `root.svg`      | Roots spreading under a cut stem             | radix                                                        |
| `turnip.svg`    | Turnip with its leaves                       | rapum                                                        |
| `thorns.svg`    | Bramble stem with thorns and a leaf          | rubus, sentis, spina, vepres                                 |
| `bean-pod.svg`  | Open pod with beans                          | faba, siliqua                                                |
| `gourd.svg`     | Bottle gourd                                 | cucurbita                                                    |
| `cucumber.svg`  | Cucumber with a cut slice                    | cucumis                                                      |
| `comet.svg`     | Comet with a streaming tail                  | cometes                                                      |
| `smoke.svg`     | Smoke rising                                 | fumus                                                        |
| `whirlpool.svg` | Whirlpool                                    | gurges                                                       |
| `drop.svg`      | Falling drop                                 | gutta, lacrima                                               |
| `jewel.svg`     | Cut gem                                      | gemma                                                        |
| `pearl.svg`     | Pearl in an open oyster shell                | margarita, ostrea                                            |
| `sponge.svg`    | Sponge with holes                            | spongia                                                      |

### Animals

| File              | Subject                                          | Latin                        |
| ----------------- | ------------------------------------------------ | ---------------------------- |
| `bird.svg`        | Bird perched                                     | avis                         |
| `fish.svg`        | Fish                                             | piscis                       |
| `snake.svg`       | Snake                                            | anguis, coluber, serpens     |
| `dragon.svg`      | Draco, engraved style: crested, winged serpent   | draco (`draco1`), dracaena   |
| `bee.svg`         | Bee                                              | apis, mel                    |
| `cat.svg`         | Cat sitting                                      | feles, felis                 |
| `sheep.svg`       | Sheep                                            | agnus, ovis                  |
| `pig.svg`         | Pig                                              | aper, porcus, sus, verres    |
| `goat.svg`        | Goat                                             | caper, capra, haedus         |
| `stag.svg`        | Stag                                             | cervus                       |
| `hare.svg`        | Hare                                             | lepus                        |
| `bear.svg`        | Bear                                             | ursus                        |
| `rooster.svg`     | Rooster                                          | gallus                       |
| `dove.svg`        | Dove in flight                                   | columba                      |
| `parrot.svg`      | Parrot perched: hooked beak, eye ring, long tail | psittacus                    |
| `elephant.svg`    | Elephant                                         | elephantus, Africa, Hannibal |
| `mouse.svg`       | Mouse                                            | mus                          |
| `dolphin.svg`     | Dolphin leaping                                  | delphinus, Tarentum          |
| `tortoise.svg`    | Tortoise                                         | testudo                      |
| `fox.svg`         | Fox                                              | vulpes                       |
| `frog.svg`        | Frog                                             | rana                         |
| `donkey.svg`      | Donkey's head from the front, long ears          | asinus, mulus                |
| `spider.svg`      | Spider hanging on its thread                     | aranea                       |
| `scorpion.svg`    | Scorpion with raised sting                       | scorpio, scorpius            |
| `butterfly.svg`   | Butterfly                                        | papilio                      |
| `ant.svg`         | Ant                                              | formica                      |
| `octopus.svg`     | Octopus                                          | polypus                      |
| `nest.svg`        | Nest with eggs                                   | nidus                        |
| `goose.svg`       | Goose: long neck, upturned tail                  | anser                        |
| `ape.svg`         | Ape's face: round ears, bare muzzle              | simia                        |
| `crab.svg`        | Crab with raised pincers and eyes on stalks      | cancer                       |
| `duck.svg`        | Duck swimming                                    | anas                         |
| `swan.svg`        | Swan with a curved neck                          | cycnus, olor                 |
| `camel.svg`       | Bactrian camel, from the side                    | camelus                      |
| `snail.svg`       | Snail with a coiled shell                        | coclea                       |
| `fly.svg`         | Fly seen from above                              | musca                        |
| `lizard.svg`      | Lizard from above, tail curling                  | lacerta                      |
| `caterpillar.svg` | Caterpillar on a leaf edge                       | eruca                        |
| `whale.svg`       | Whale spouting                                   | balaena, cetus, orca         |
| `hedgehog.svg`    | Hedgehog                                         | ericius                      |
| `beehive.svg`     | Coiled straw beehive                             | alvearium                    |
| `honeycomb.svg`   | Honeycomb cells                                  | favus                        |

### Buildings and places

| File                   | Subject                                                            | Latin                                    |
| ---------------------- | ------------------------------------------------------------------ | ---------------------------------------- |
| `house.svg`            | Roman house (domus)                                                | casa, domus, villa                       |
| `gate.svg`             | City gate                                                          | porta, Thebae                            |
| `door.svg`             | Door                                                               | ianua                                    |
| `wall.svg`             | Wall of squared stones                                             | maceria, moenia, murus, paries           |
| `road.svg`             | Road running to the horizon, with a milestone                      | via                                      |
| `city.svg`             | Walled city                                                        | oppidum, urbs                            |
| `bridge.svg`           | Arched bridge                                                      | pons                                     |
| `tower.svg`            | Tower                                                              | turris                                   |
| `column.svg`           | Column                                                             | columna, Brundisium                      |
| `altar.svg`            | Altar with a flame                                                 | ara, Pergamum                            |
| `well.svg`             | Well                                                               | puteus                                   |
| `window.svg`           | Arched window                                                      | fenestra                                 |
| `aqueduct.svg`         | Aqueduct: two tiers of arches under a water channel                | aquaeductus, Hispani                     |
| `tent.svg`             | Army tent (tentorium) with its door flaps open                     | castra, tabernaculum, tentorium          |
| `labyrinth.svg`        | Square labyrinth, as in Roman mosaics                              | labyrinthus, Creta, Gnosus, Minotaurus   |
| `cave.svg`             | Mouth of a cave in a hillside                                      | antrum, caverna, specus, spelunca, Cumae |
| `arch.svg`             | Stone arch with its keystone                                       | absis, fornix                            |
| `obelisk.svg`          | Obelisk with carved signs                                          | obeliscus                                |
| `pyramid.svg`          | Two pyramids                                                       | pyramis, Aegyptus, Memphis               |
| `parthenon.svg`        | Parthenon in ruins: eight columns, broken pediment                 | Graecia, Graeci, Graii, Hellas           |
| `stonehenge.svg`       | Stonehenge: great trilithon, a smaller one, a leaning stone        | Britanni                                 |
| `big-ben.svg`          | Clock tower of London (modern landmark)                            | Londinium                                |
| `eiffel-tower.svg`     | Eiffel Tower (modern landmark)                                     | Lutetia, Parisii                         |
| `pont-du-gard.svg`     | Pont du Gard near Nîmes: three tiers of arches                     | Gallia, Galli, Nemausum                  |
| `limes-tower.svg`      | Watchtower and palisade on the German frontier (limes)             | Germani                                  |
| `italy.svg`            | Map of Italy with Sicily, Sardinia and Corsica                     | Italia                                   |
| `leaning-tower.svg`    | Leaning Tower of Pisa (medieval landmark)                          | Pisae                                    |
| `etruscan-tumulus.svg` | Etruscan burial mound, as at Cerveteri                             | Etruria, Tusci                           |
| `greek-theatre.svg`    | Greek theatre from above, as at Syracuse                           | Syracusae                                |
| `cothon.svg`           | Carthage's round war harbour, its island, and the merchant harbour | Carthago, Poeni                          |
| `lambda-shield.svg`    | Spartan shield with a lambda for Lacedaemon                        | Lacedaemon, Sparta                       |
| `acrocorinth.svg`      | Temple of Apollo at Corinth below Acrocorinth                      | Corinthus                                |
| `lion-gate.svg`        | Lion Gate of Mycenae                                               | Mycenae                                  |
| `macedonian-star.svg`  | Sixteen-rayed star of the Macedonian kings                         | Macedones, Pella                         |
| `hagia-sophia.svg`     | Hagia Sophia, without the later minarets                           | Byzantium, Constantinopolis              |
| `celsus-library.svg`   | Library of Celsus at Ephesus                                       | Ephesus                                  |
| `mausoleum.svg`        | Mausoleum of Halicarnassus                                         | Halicarnassus                            |
| `jerusalem-temple.svg` | Front of Herod's Temple in Jerusalem                               | Hierosolyma, Judaea                      |
| `palmyra.svg`          | Monumental arch of Palmyra                                         | Palmyra, Syria                           |
| `petra-treasury.svg`   | Treasury (Khazneh) at Petra                                        | Arabia, Petra                            |
| `ziggurat.svg`         | Ziggurat of Babylon                                                | Assyria, Babylon, Mesopotamia            |
| `persepolis.svg`       | Columns of Persepolis with double-bull capitals                    | Persae, Persepolis                       |
| `stupa.svg`            | Great Stupa of Sanchi                                              | India                                    |
| `meroe-pyramids.svg`   | Steep pyramids of Meroe with a chapel                              | Aethiopia                                |
| `lighthouse.svg`       | After the Pharos of Alexandria: three storeys and a fire           | Pharus, Alexandrea, Genua, Ostia         |
| `garden.svg`           | Rows of plants inside a low fence                                  | hortus                                   |
| `granary.svg`          | Raised granary with a pitched roof                                 | horreum                                  |
| `roof-tile.svg`        | Tiled roof: flat tiles with curved cover tiles                     | imbrex, tegulae, testa                   |
| `brick.svg`            | Course of bricks                                                   | later                                    |
| `statue.svg`           | Statue on a pedestal                                               | colossus, statua, Rhodos                 |

### Objects

| File                | Subject                                                           | Latin                                                                |
| ------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| `book.svg`          | Book                                                              | codex, liber                                                         |
| `scroll.svg`        | Scroll (volumen)                                                  | volumen                                                              |
| `letter.svg`        | Letter (sealed)                                                   | epistola, epistula                                                   |
| `wax-tablet.svg`    | Wax tablet and stylus                                             | tabella, tabula                                                      |
| `table.svg`         | Table                                                             | mensa                                                                |
| `chair.svg`         | Chair                                                             | sella                                                                |
| `bed.svg`           | Bed (couch)                                                       | lectus                                                               |
| `lamp.svg`          | Oil lamp (lucerna)                                                | lucerna, lumen, lux                                                  |
| `torch.svg`         | Torch                                                             | fax, taeda                                                           |
| `key.svg`           | Key                                                               | clavis                                                               |
| `ring.svg`          | Signet ring                                                       | anulus                                                               |
| `crown.svg`         | Crown                                                             | corona, diadema                                                      |
| `laurel-wreath.svg` | Laurel wreath                                                     | gloria, laurea, laurus, triumphus, victoria                          |
| `helmet.svg`        | Helmet (galea): crest, brow guard and hinged cheek plates         | cassis, galea                                                        |
| `cuirass.svg`       | Cuirass (lorica)                                                  | lorica, thorax                                                       |
| `toga.svg`          | Toga                                                              | toga                                                                 |
| `sandal.svg`        | Sandal                                                            | crepida, soccus, solea                                               |
| `coin.svg`          | Coins (denarii)                                                   | denarius, nomisma, nummus, pecunia                                   |
| `trumpet.svg`       | Trumpet (tuba)                                                    | bucina, tuba                                                         |
| `cup.svg`           | Cup (two-handled)                                                 | calix, poculum                                                       |
| `amphora.svg`       | Amphora                                                           | amphora                                                              |
| `knife.svg`         | Knife                                                             | culter                                                               |
| `axe.svg`           | Axe                                                               | securis                                                              |
| `scythe.svg`        | Scythe: barbed crescent blade, curved shaft, ear of wheat         | falx                                                                 |
| `dagger.svg`        | Dagger (pugio)                                                    | pugio, sica                                                          |
| `ladder.svg`        | Ladder                                                            | scala                                                                |
| `wheel.svg`         | Wheel                                                             | rota                                                                 |
| `oar.svg`           | Oar                                                               | remus                                                                |
| `anchor.svg`        | Anchor                                                            | ancora, Massilia, Phoenice, Sidon, Tyrus                             |
| `mirror.svg`        | Hand mirror                                                       | speculum                                                             |
| `feather.svg`       | Feather (quill)                                                   | penna, pluma                                                         |
| `standard.svg`      | Standard (vexillum)                                               | signifer, vexillarius, vexillum                                      |
| `chest.svg`         | Chest (arca) with domed lid and lock                              | arca, cista, thesaurus                                               |
| `candle.svg`        | Candle on a dish                                                  | candela, cereus                                                      |
| `chain.svg`         | Chain                                                             | catena                                                               |
| `comb.svg`          | Comb                                                              | pecten                                                               |
| `sceptre.svg`       | Sceptre                                                           | sceptrum                                                             |
| `saw.svg`           | Saw                                                               | serra                                                                |
| `spade.svg`         | Spade                                                             | pala                                                                 |
| `plough.svg`        | Plough (ard)                                                      | aratrum                                                              |
| `drum.svg`          | Drum                                                              | tympanum                                                             |
| `tunic.svg`         | Tunic with clavi                                                  | tunica, vestis                                                       |
| `basket.svg`        | Basket                                                            | calathus, corbis                                                     |
| `sack.svg`          | Sack tied at the neck                                             | saccus                                                               |
| `die.svg`           | Die                                                               | alea, tessera                                                        |
| `horn.svg`          | Horn                                                              | cornu                                                                |
| `wing.svg`          | Wing                                                              | ala                                                                  |
| `wood.svg`          | Stacked logs                                                      | lignum                                                               |
| `gold.svg`          | Gold ingots                                                       | aurum                                                                |
| `fasces.svg`        | Fasces: rods bound with thongs, an axe blade at the top           | consul, dictator, fascis, lictor, magistratus, proconsul, propraetor |
| `curule-chair.svg`  | Curule chair (sella curulis): folding seat on curved crossed legs | aedilis, censor, curulis                                             |
| `sling.svg`         | Sling: finger loop, two cords, pouch holding a lead shot          | funda, funditor                                                      |
| `net.svg`           | Mesh net hung from a rope with cork floats                        | casses, plaga, rete, retiarius                                       |
| `ball.svg`          | Ball stitched from three leather panels                           | pila                                                                 |
| `cake.svg`          | Round honey cake with a wedge cut out                             | libum                                                                |
| `ham.svg`           | Ham on the bone                                                   | perna                                                                |
| `sausage.svg`       | Linked sausages                                                   | botulus                                                              |
| `needle.svg`        | Needle with a trailing thread                                     | acus                                                                 |
| `cloak.svg`         | Cloak pinned at the shoulder with a brooch                        | abolla, alicula, amiculum, chlamys, lacerna, sagum                   |
| `belt.svg`          | Buckled belt                                                      | balteus, cinctus, cingulum, zona                                     |
| `bracelet.svg`      | Open arm-ring with animal-head ends                               | armilla, spinter                                                     |
| `necklace.svg`      | Bead necklace with a pendant                                      | monile                                                               |
| `torque.svg`        | Twisted neck ring with knobbed ends                               | torquis                                                              |
| `brooch.svg`        | Bow brooch (safety-pin clasp)                                     | fibula                                                               |
| `stola.svg`         | Long pleated dress worn over a tunic, belted high                 | stola                                                                |
| `hat.svg`           | Low-crowned hat with a broad brim (petasus)                       | causia, petasus                                                      |
| `boot.svg`          | Laced ankle boot                                                  | calceus, cothurnus                                                   |
| `club.svg`          | Knotty wooden club                                                | clava, fustis                                                        |
| `fishhook.svg`      | Barbed hook on a line                                             | hamus, uncus                                                         |
| `nail.svg`          | Iron nail with a square shank                                     | clavus                                                               |
| `chisel.svg`        | Chisel with a wooden handle                                       | caelum, scalprum                                                     |
| `hammer.svg`        | Hammer                                                            | malleolus, malleus, marculus                                         |
| `tongs.svg`         | Smith's tongs gripping hot metal                                  | forceps                                                              |
| `bellows.svg`       | Hand bellows                                                      | follis                                                               |
| `hoe.svg`           | Broad-bladed hoe                                                  | ligo, marra, sarculum                                                |
| `rake.svg`          | Toothed rake                                                      | rastrum                                                              |
| `pitchfork.svg`     | Wooden two-pronged fork                                           | furca, furcilla                                                      |
| `bucket.svg`        | Bucket with a swinging handle                                     | situla                                                               |
| `ladle.svg`         | Long-handled ladle                                                | cyathus, simpulum, trulla                                            |
| `spoon.svg`         | Spoon                                                             | coclear                                                              |
| `sieve.svg`         | Round sieve                                                       | colum, cribrum                                                       |
| `barrel.svg`        | Wooden cask with hoops                                            | cupa                                                                 |
| `bowl.svg`          | Wide, shallow bowl                                                | catillus, catinus, lanx, magis, patera, scutula                      |
| `pot.svg`           | Round pot over a fire                                             | cortina, lebes, olla                                                 |
| `krater.svg`        | Krater for mixing wine and water                                  | cratera                                                              |
| `pitcher.svg`       | One-handled pitcher                                               | gutus, urceus                                                        |
| `urn.svg`           | Lidded urn                                                        | urna                                                                 |
| `flask.svg`         | Small round flask with a narrow neck                              | alabaster, ampulla                                                   |
| `inkwell.svg`       | Inkwell with a reed pen                                           | atramentum                                                           |
| `stylus.svg`        | Pointed writing stylus with a flat eraser end                     | stilus                                                               |
| `mortar.svg`        | Mortar and pestle                                                 | mortarium, pila                                                      |
| `millstone.svg`     | Rotary hand mill                                                  | mola                                                                 |
| `oven.svg`          | Domed bread oven                                                  | clibanus, fornax, furnus                                             |
| `tripod.svg`        | Bronze tripod with a bowl                                         | tripus, Delphi                                                       |
| `cushion.svg`       | Plump cushion with corner tassels                                 | culcita, pulvinus                                                    |
| `bench.svg`         | Plain wooden bench                                                | scabellum, scamnum, subsellium                                       |
| `cupboard.svg`      | Two-door cupboard                                                 | armarium                                                             |
| `cradle.svg`        | Rocking cradle with a hood                                        | cunae                                                                |
| `curtain.svg`       | Gathered stage curtain                                            | aulaeum                                                              |
| `bath.svg`          | Roman bathtub with steam                                          | balneum                                                              |
| `broom.svg`         | Broom of tied twigs                                               | scopa                                                                |
| `double-pipes.svg`  | Pair of reed pipes (tibiae)                                       | tibia                                                                |
| `cymbals.svg`       | Pair of cymbals with straps                                       | cymbalum                                                             |
| `distaff.svg`       | Distaff wound with wool, thread, and spindle                      | colus                                                                |
| `spindle.svg`       | Spindle with a whorl and thread                                   | fusus                                                                |
| `yoke.svg`          | Ox yoke with two bows                                             | jugum                                                                |
| `crook.svg`         | Shepherd's crook                                                  | pedum                                                                |
| `catapult.svg`      | Stone-throwing engine (onager)                                    | ballista, catapulta                                                  |
| `litter.svg`        | Curtained litter on carrying poles                                | lectica                                                              |
| `raft.svg`          | Raft of lashed logs on the water                                  | ratis                                                                |
| `sundial.svg`       | Hollowed stone sundial                                            | solarium                                                             |
| `angel.svg`         | Winged angel                                                      | angelus                                                              |
| `birdcage.svg`      | Birdcage with a bird                                              | cavea                                                                |
| `fan.svg`           | Leaf-shaped fan with a handle                                     | flabellum                                                            |
| `purse.svg`         | Money bag tied at the neck, with a coin                           | crumena, fiscus, loculus, marsupium                                  |
| `wineskin.svg`      | Leather wineskin tied at the neck                                 | uter                                                                 |
| `pulley.svg`        | Pulley with a rope and weight                                     | trochlea                                                             |

### Food

| File         | Subject                                | Latin                         |
| ------------ | -------------------------------------- | ----------------------------- |
| `bread.svg`  | Round Roman loaf scored in wedges      | panis                         |
| `cheese.svg` | Cheese                                 | caseus                        |
| `egg.svg`    | Egg                                    | ovum                          |
| `apple.svg`  | Apple                                  | malum, pomum                  |
| `milk.svg`   | Spouted pail of milk                   | lac, lacte                    |
| `salt.svg`   | Salt cellar (salinum) heaped with salt | sal, salinum, salio (to salt) |

### Body

| File            | Subject                                                                  | Latin                                            |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------------------ |
| `eye.svg`       | Eye                                                                      | oculus                                           |
| `hand.svg`      | Hand                                                                     | manus                                            |
| `foot.svg`      | Foot in profile                                                          | pes                                              |
| `tooth.svg`     | Tooth                                                                    | dens                                             |
| `bone.svg`      | Bone                                                                     | os                                               |
| `heart.svg`     | Heart                                                                    | amor, cor                                        |
| `skull.svg`     | Skull                                                                    | mors                                             |
| `head.svg`      | Head in profile                                                          | caput                                            |
| `ear.svg`       | Ear                                                                      | auris                                            |
| `lips.svg`      | Lips                                                                     | os (mouth)                                       |
| `boy.svg`       | Boy with tousled hair, tunic and bulla on a cord                         | puellus, puer                                    |
| `girl.svg`      | Girl with hair tied in a knot, gathered tunic                            | adulescentula, muliercula, puella, puera         |
| `man.svg`       | Man with short hair                                                      | vir                                              |
| `woman.svg`     | Woman with braided hair, earrings and palla                              | femina, mulier, uxor                             |
| `sailor.svg`    | Sailor: felt cap, clipped beard, steering oar over the shoulder          | nauta, navita                                    |
| `pirate.svg`    | Pirate: knotted kerchief, eye patch, hoop earring                        | pirata                                           |
| `thief.svg`     | Cartoon burglar: knitted cap, eye mask, striped jersey, sack of loot     | fur, latro (`latro2` only)                       |
| `hunter.svg`    | Hunter: brimmed cap with a feather, cloak, quiver of arrows              | (unused; venator has `boar-spears.svg`)          |
| `farmer.svg`    | Farmer: broad straw hat, pitchfork                                       | agricola, colonus                                |
| `reaper.svg`    | Reaper: hood, shadowed face, ragged cloak, scythe overhead               | messor                                           |
| `shepherd.svg`  | Shepherd: hooded cape, beard, crook                                      | opilio, pastor                                   |
| `cook.svg`      | Cook: puffed cap, moustache, apron, ladle                                | coquus                                           |
| `gladiator.svg` | Gladiator (murmillo): crested helmet with a broad brim and grilled visor | andabata, gladiator, lanista, mirmillo, murmillo |
| `old-man.svg`   | Old man: bald, with a long beard                                         | avus, senex                                      |
| `old-woman.svg` | Old woman: thin hair in a bun, shawl                                     | anicula, anus, avia                              |
| `baby.svg`      | Baby in swaddling bands                                                  | infans                                           |
| `arm.svg`       | Bent arm                                                                 | bracchium, lacertus                              |
| `leg.svg`       | Leg, bent at the knee                                                    | crus, genu                                       |
| `neck.svg`      | Head and neck in profile                                                 | collum                                           |
| `nose.svg`      | Nose in profile                                                          | nasus                                            |
| `beard.svg`     | Bearded man, from the front                                              | barba                                            |
| `hair.svg`      | Head from behind with long, wavy hair                                    | capillus, coma                                   |
| `tongue.svg`    | Open mouth with the tongue out                                           | lingua                                           |
| `brain.svg`     | Brain, from the side                                                     | cerebrum                                         |
| `fist.svg`      | Closed fist                                                              | pugnus                                           |

### Tools, creatures and places

| File               | Subject                                     | Latin                        |
| ------------------ | ------------------------------------------- | ---------------------------- |
| `rope.svg`         | Coiled rope                                 | funis, restis, rudens        |
| `whip.svg`         | Three-lash whip                             | flagellum, flagrum           |
| `strigil.svg`      | Bath scraper with a curved blade            | strigilis                    |
| `tomb.svg`         | Gabled tombstone marked D M                 | sepulcrum, bustum            |
| `brazier.svg`      | Bronze brazier on three legs                | foculus                      |
| `shears.svg`       | Spring shears                               | forfex                       |
| `paintbrush.svg`   | Brush and pigment pot                       | penicillum                   |
| `hoof.svg`         | Hoof and fetlock                            | ungula                       |
| `lobster.svg`      | Lobster                                     | locusta                      |
| `bridle.svg`       | Horse's head in a bridle with bit and reins | frenum, capistrum, habena    |
| `spur.svg`         | Spur with a spiked rowel                    | calcar                       |
| `greave.svg`       | Pair of greaves                             | ocrea                        |
| `cestus.svg`       | Boxer's glove with a studded band           | caestus, pugil               |
| `she-wolf.svg`     | She-wolf suckling Romulus and Remus         | Romulus, Remus               |
| `trojan-horse.svg` | Wooden horse on wheels, with a hatch        | Troia, Ilion, Ilium, Pergama |
| `loom.svg`         | Upright warp-weighted loom                  | tela                         |
| `ribbon.svg`       | Woollen fillet tied in a bow                | vitta, infula                |
| `hay.svg`          | Haystack round a pole                       | stramen, stramentum, pabulum |
| `manger.svg`       | Trough of hay on crossed legs               | praesaepe, stabulum          |
| `fence.svg`        | Wattle fence                                | saepes                       |
| `sprout.svg`       | Sprouting seed                              | germen, semen                |
| `knot.svg`         | Reef knot                                   | nodus                        |
| `drill.svg`        | Bow drill                                   | terebra                      |
| `file.svg`         | Toothed iron file                           | lima                         |
| `plumb-line.svg`   | Plumb bob on a cord                         | perpendiculum                |
| `norma.svg`        | Carpenter's square                          | norma                        |
| `groma.svg`        | Surveyor's cross with plumb lines           | groma                        |
| `clepsydra.svg`    | Water clock                                 | clepsydra                    |
| `icicle.svg`       | Icicles                                     | glacies                      |
| `stall.svg`        | Market stall with an awning                 | macellum, taberna            |
| `coal.svg`         | Glowing coals                               | carbo                        |
| `tweezers.svg`     | Tweezers                                    | volsella                     |
| `cliff.svg`        | Sea cliff                                   | rupes, scopulus              |
| `cicada.svg`       | Cicada                                      | cicada                       |
| `worm.svg`         | Earthworm                                   | lumbricus, vermiculus        |
| `leech.svg`        | Leech                                       | hirudo                       |
| `dormouse.svg`     | Dormouse with a bushy tail                  | glis                         |
| `seaweed.svg`      | Seaweed                                     | alga                         |

### Emblems

| File                 | Subject                                        | Latin                                 |
| -------------------- | ---------------------------------------------- | ------------------------------------- |
| `hourglass.svg`      | Hourglass                                      | hora, tempus                          |
| `scales.svg`         | Scales (balance)                               | iustitia, libra, statera, trutina     |
| `pileus.svg`         | Felt cap of liberty (pilleus)                  | libertas, pilleus                     |
| `crossed-swords.svg` | Crossed swords                                 | bellum, proelium, pugna               |
| `mask.svg`           | Theatre mask                                   | persona                               |
| `theatre-masks.svg`  | Comedy and tragedy masks                       | comoedia, scaena, theatrum, tragoedia |
| `medical-cross.svg`  | Medical cross (Greek cross, the hospital sign) | medicus (`medicus1` only)             |

## Conventions

- `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.5"`, round caps and joins. Small details (eyes, laurel leaves) are filled with `currentColor`.
- Five icons are in an engraved style instead (`commander`, `eagle-thunderbolt`, `magistrate`, `boar-spears`, `dragon`): `viewBox="0 0 96 96"`, solid `fill="currentColor"` shapes with the detail cut out as gaps, no strokes. They keep `width="24" height="24"`, which the word page replaces with 56.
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
