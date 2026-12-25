/* iVault passphrase words: 2048 distinct common English words (11 bits each). */
(function () {
  'use strict';
  const IV = globalThis.IV = globalThis.IV || {};
  /** @type {readonly string[]} */
  IV.wordlist = Object.freeze((
    'able acorn act add admiral adult aerial afford again age agile ahead air aisle album alike alley ' +
    'allow almost along alpha alpine also always amount amuse anchor ankle answer antler anvil apart ' +
    'apricot apron aqua arc area argue arise armor aroma arrive art artist aside aspect asset atlas attic ' +
    'audit aunt author autumn average avoid award aware awning baby bacon badge bagel balance ball ballad ' +
    'banana banjo banner bar bare barge barley barrel base basil basket batch bath bay beacon beak beam ' +
    'bear beast beauty become bed beech beetle before begin behind bell below belt bend beside better ' +
    'between bicycle bike bin birch bird biscuit bit blade blame blanket blaze bless blimp bliss bloom ' +
    'blouse blow bluff blur board boat bobcat boil bolt bone bonfire bonus boost booth border boss bother ' +
    'bottom boulder bounce bouquet bowl boy brace braid brake branch brand brave break breeze brew bride ' +
    'brief brim bring brink broad broken brook broom brother brown bubble bucket bud budget bugle build ' +
    'bulk bumper bunch bunker bunny bureau burrow bus bush business butter buyer buzz cabbage cable cadet ' +
    'cage cake calf calm cameo camera campus canal candle candy canoe canvas cap cape captain caramel ' +
    'carbon care career carnival carp carrot carry carton cascade cash cashew cask casual catalog cater ' +
    'cattle cave cedar celery cell cello census center central ceramic certain chair chalk champion ' +
    'change chant chapter charcoal chariot chart chat cheap cheddar cheer chef cherry chest chew chicken ' +
    'chief chili chime chin chisel chive choir chop chorus chrome chunk cider cinder cinema circle circus ' +
    'citrus civic civil clam clan clarinet clash class claw clean clear clever client climate climb clip ' +
    'clock close cloth cloud clown clue clutch coach coast cobalt cocoa coconut cod coffee coin cold ' +
    'collect colony column come comet comic command common company compass compost conch concrete cone ' +
    'coral core corn corner corridor cost cottage cotton cougar council country county courage court cove ' +
    'cover coyote crab cradle cramp crane crash crater crawl crayon crease credit creep crescent crew ' +
    'cricket crisp critic crop crouch crowd crucial crude crumb crush crystal cub cuckoo cue cuisine ' +
    'culture cupboard curb cure curl currant current curve custard custom cute cymbal dad daily daisy ' +
    'damage dance danger dare dart data dawn day deal debate decade december decide declare decor ' +
    'decrease deem deer define delay delight delta denim dentist deny depend depth derby desert desk ' +
    'detail develop device dew diamond dice diet differ dignity dime diner dingo diploma dirt discover ' +
    'dish display ditch diver divide dock document dog dolphin domain domino donkey door dose double dove ' +
    'dozen draft drain drape drawer dress drift drink drive drop drum duck duke dune duration dusk duty ' +
    'dwell dynamic eagle early earth easel east eat eclipse economy edge educate egg either elbow ' +
    'electric element elevator elite else ember embrace emerge emotion empower enable end endless energy ' +
    'engage enhance enjoy enough enroll enter entry envelope equal era erosion errand erupt essay estate ' +
    'eternal evening ever evoke evolve example exchange exclude execute exercise exhibit exit expand ' +
    'expect explain express extra eye fabric facet fade fair fairy falcon false family famous fancy farm ' +
    'father faucet favor feast feature february fee feel felt fern ferry festival fever fiber fiction ' +
    'field fig file fill filter finch fine finger fir firm fiscal fist fit fix flame flash flask flavor ' +
    'fleece flesh flicker flint float flood flora flour flower fluid flutter fly focus foil foliage folk ' +
    'food forage forest forget fork forum fossil found fountain fragile freckle freight fresco friar ' +
    'fridge fringe frisbee front frown fruit fuel full funnel fur furrow fuse gable gain gale gallery ' +
    'gallop gap garden garland garment gas gate gauge gaze gear gelatin general genius gentle geranium ' +
    'geyser ghost gift ginger girl give glad glance glass glide glimmer glisten gloom gloss glove glue ' +
    'goal goblet gold gondola goose gorge gospel govern grab grade grammar grand grant graph grass ' +
    'grateful gravity gray great green grey grid grill grip grocery groove group grow growth guava guest ' +
    'guild guitar gull gum gym habit hair hall halt hammer hammock hamster handle hangar happy hard ' +
    'harness harvest hat have hawk hazard head health hear hearth heather heaven hedge heel heirloom ' +
    'helium help hen herb herd hermit heron hickory high hike hinge hip hire history hive hockey hold ' +
    'hole hollow home honey hood hook hope horizon horse hose host hot hound hour hover hub huddle hug ' +
    'hull humble humor hungry hunt hurry husk hyacinth hybrid hymn iceberg icing icon ideal igloo ignore ' +
    'iguana imagine immense impact import impose impulse include increase index indigo industry inform ' +
    'inhale initial inkwell inn innocent input insect inside inspire install intact interest invest ' +
    'invite iris island issue item ivy jackal jaguar january jar jaunt jazz jeans jeep jersey jet jigsaw ' +
    'jingle jockey join jolly journal joy judge juggle jukebox july jump jungle juniper jury justice ' +
    'kangaroo keen keep kernel kettle keyboard kick kid kiln kimono kingdom kiosk kiss kitchen kitten ' +
    'kiwi knapsack knee knife knight knob knoll know label labor lad ladle lagoon lake lamp land language ' +
    'lantern lapel large larva laser last late latin lattice laugh laurel lavender lawn lawyer lazy ' +
    'leader league lean learn leash leave ledge leek leg legal leisure lemon lend lens leopard lesson ' +
    'lettuce lever library license lid lift like lily limb limit line liner link lint lip list listen ' +
    'little lively lizard llama loaf lobby local locket locust loft logic long look loop lotion loud ' +
    'lounge loyal luggage lumber lunch lung lute lynx machine mackerel magazine magic magpie maid main ' +
    'major mallard mallet man mandate manor mantel mantle maple marble margin marigold marine market ' +
    'marsh mascot mason mast match math matrix mattress may mayor maze meal measure mechanic medal medley ' +
    'melody melt member mend mentor mercy merit mermaid mesa message meteor meter mice middle might mild ' +
    'milk millet mind mineral minnow mint minute mirror mirth miss mitten mixture mobile mocha modern ' +
    'modify molar moment monday monitor monkey monster monument moon moose moral morsel mosque moss motel ' +
    'mother motor mound mount mouse move mow muffin muffle mulberry multiply mural muscle mushroom muslin ' +
    'must mustard muzzle myself myth nacho name napkin narrow native nature near nebula nectar need ' +
    'neglect neither nerve nest net neutral new newt next nice niece nimble nine nobody noise nominee ' +
    'noodle noon north notable notch nothing novel now nuance nucleus nugget nurse nut nutmeg nymph oar ' +
    'oat oatmeal object oboe observe obvious occupy ocean october odd odor office oil old olive omit one ' +
    'online only onyx open opinion option oracle orbit orchid ordinary organ origin ornament osprey ' +
    'ostrich otter outdoor outfit outlet outside oven overall owe owl owner oxygen ozone pace pack pact ' +
    'paddock padlock pail pair pale palm pan panda pansy pantry paper parade parch park parka parsley ' +
    'part party pass pasta pastel pasture path patient patrol pause pavilion paw pay peace peacock peak ' +
    'pear pebble pedal peek pelican pen pencil penguin penny pepper perfect perfume pergola period permit ' +
    'person pet petunia phone phrase piano pick picnic pie pier pig pigment pilgrim pillar pillow pinch ' +
    'pink pipe pipit pitch pixel place plain plan planet plant plastic plate platter plaza please pledge ' +
    'pliers plow plug plumber plume plunge plus plywood poach pod poet polar pole policy polite pollen ' +
    'polo pony poplar popular porous porpoise port porter portrait position possible potato pouch poultry ' +
    'pound powder practice praise prance pray precise prefer prefix present pretty prevent preview pride ' +
    'primrose print priority private probe proceed produce profile program promise prompt proof prophet ' +
    'prosper proud prove prowl prune pudding puddle pull pulp puma pump pumpkin pupil puppy pure purple ' +
    'purse put pyramid quail quake quantum quart quarter quartz quaver queen query quest queue quick ' +
    'quill quilt quirk quite quiz quote raccoon rack radar radio radish raft rag rain rainbow raisin ' +
    'rally ramp ranch range rank rare rascal rather rattle ravine ray razor react ready realm reap reason ' +
    'rebuild receipt receive recipe record recycle red reed reel refine reform refresh refuse regard ' +
    'region regret reign reindeer relate relax release relic rely remark remedy remind remove rent reopen ' +
    'repeat reply require rescue reserve resist resort resource response result retire return reunion ' +
    'review revolve rhubarb rhyme rib rice riddle ride ridge rigid rind rinse ripe rise ritual river ' +
    'rivet roam robe robot robust rocket roe roman romance rook roost rope rosemary roster rotate rough ' +
    'route routine row rub rubble ruby rug ruin ruler rumble run runway rush rust rustic rye sack sadness ' +
    'safari saffron sage saint salad salon salt same sand sandal sapling sash satin satisfy sauce sauna ' +
    'save savory say scale scalp scamper scarf scatter scent scheme scholar schooner scissors scone scoop ' +
    'scope scorpion scrap scrape screen scribe scroll scrub sea seagull seam season seat secret sector ' +
    'sedan sedge seed segment seldom select seminar send sense sentence sequel serene series sermon ' +
    'servant service settle seven sever shabby shadow shaft shaggy shale shamrock share sharp shave shear ' +
    'sheep sheet shelf shelter sheriff shift shimmer shine shipment shirt shoal shock shoot shore ' +
    'shoulder shout shovel shower shrew shriek shrine shrug shut shutter shy side sieve sigh sight signal ' +
    'silence silk sill silo similar simple since sing single sip sister site six skate skein sketch ski ' +
    'skiff skim skin skipper skunk skylark slab slam slant sled sleep sleet sleigh slice slight slim slip ' +
    'slogan slot sloth slumber small smile smith smoke snack snake snare sneaker sniff snorkel snow ' +
    'snowman soak soar social sock sofa soil soldier sole solid solstice solve sonata song soon soprano ' +
    'sorrel sorry soul soup source south spade spare sparrow spatula spawn spear speck spell spend spice ' +
    'spike spinach spindle spiral spirit splendid splint spoil sponsor spoon spot spout sprawl spread ' +
    'sprinkle sprint spruce spy square squash squeak squid squire stable stack staff stain stake stale ' +
    'stall stamp stanza staple starch starfish state station status steady steam steel steep steer ' +
    'stencil stereo stern steward stiff stilt sting stir stoat stocking stomach stool stop storage stork ' +
    'storm stout strait strange strap straw streak street strength stride string stripe stroll strong ' +
    'strum stubble student studio stuff stump sturdy style subject suburb succeed success sudden suffer ' +
    'suggest suitcase sulfur sum summit sunbeam sunday sunlight sunrise super supper support supreme surf ' +
    'surface surgeon surplus surround survive suspect swallow swan swarm sway sweat sweep swell swerve ' +
    'swim swing switch sycamore symbol syrup table tackle tact tadpole taffy tail tailor tale talk tally ' +
    'talon tame tangle tank tap tape tapestry target tarp tart tassel tattoo tavern tawny tea teacher ' +
    'teal teapot tear teaspoon teeth tell temper tempo tenant tender tendon tenor tenth terrace terrain ' +
    'test texture thatch theater theme theory thermos thick thicket thigh thing third thirst thorn thread ' +
    'thrill thrive throne thrush thud thunder thursday tiara ticket tidal tide tie tiger tile till tilt ' +
    'time tin tinker tinsel tiny tiptoe tissue titan toad toaster toddler toe toga toggle token told ' +
    'tomato tomorrow tone tongue tonight tooth topaz topple torch tortoise total toucan touch tour toward ' +
    'tower town trace tractor traffic trailer train tram trance transit trap trash trawler tread treasure ' +
    'treaty trek tremble trend trestle triangle tribute tricycle trifle trill trinket trip triple trolley ' +
    'troop tropic trot trough trout truce true truffle trumpet trust try tuba tuck tuft tugboat tuition ' +
    'tumble tuna tune tunic turban turf turn turret turtle tutor tweed twenty twice twilight twine twirl ' +
    'twist type udder ultimate umbrella umpire unaware uncle under undo unfold unicorn union unique ' +
    'universe unload unpack unripe until unusual unwrap update upgrade uphold upon upright uproar ' +
    'upstairs upward urchin urge usage used usher utensil utility utter vacant vacuum vague valiant ' +
    'valley value valve vane vanish vapor various vase vat vector veil vein vendor vent venue veranda ' +
    'verbal verdict verse version vessel veteran vibrant vicar victory view vigor villa village vinegar ' +
    'vinyl violet violin visa vision visitor visor visual vivid vocal volcano volley vortex voucher vowel ' +
    'voyage wafer wag wagon waist waiter walk wallaby wallet walrus wand want ward wardrobe warm warp ' +
    'warren warrior wasp watch wattle wave way wealth weasel weather web wedge week weep weigh weird weld ' +
    'well west whale wheat wheeze whelk where while whimsy whirl whisk whisper white whole whorl wicker ' +
    'widget width wield wig wildcat willow wilt wimple wince wind window wine wink winnow wipe wire wise ' +
    'wisp wit witch without witty wobble woman wombat wood word world worm worth wrap wrench wrestle ' +
    'wrinkle write wrong yacht yam yarn yawn yearly yeast yellow yeoman yet yew yodel yogurt yolk yonder ' +
    'your yowl zany zeal zebra zephyr zest zinc zinnia zither zone zoom'
  ).split(' '));
})();
