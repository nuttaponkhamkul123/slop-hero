// Pixel-art UI kit for Slop Hero.
//  - Hand-drawn 12x12 icons in the UI palette (Sweetie 16 + 3)
//  - Skill/talent icons: the vector glyphs from skillIcons.js are rasterised
//    to 16x16 and snapped to the palette so every icon shares one pixel look
//  - Emoji are stripped from all DOM text and canvas text (the UI uses icons)
(function() {
  'use strict';

  const PAL = {
    k: '#1a1c2c', p: '#5d275d', r: '#b13e53', o: '#ef7d57', y: '#ffcd75', L: '#a7f070', g: '#38b764', t: '#257179',
    n: '#29366f', b: '#3b5dc9', B: '#41a6f6', c: '#73eff7', w: '#f4f4f4', l: '#94b0c2', s: '#566c86', d: '#333c57',
    m: '#6b3e2e', T: '#a0603a', e: '#9a5bd6',
    W: '#ffffff', A: '#f59e0b', v: '#3b1d5e', C: '#a5f3fc', G: '#14532d', R: '#7f1d1d'
  };
  const PAL_RGB = Object.values(PAL).map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

  // 12x12 UI icons & 16x16 reskinned item icons ('.' = transparent)
  const ICONS = {
    // --- 16x16 Weapons ---
    sword: [
      '............kkkk',
      '...........kwWlk',
      '..........kwWlk.',
      '.........kwWlk..',
      '........kwWlk...',
      '.......kwWlk....',
      '......kwWlk.....',
      '..kk.kwWlk......',
      '.kyykWllk.......',
      '..kyyykk........',
      '...kyyk.........',
      '..kmkyyk........',
      '.kmk..kyk.......',
      'kmk....k........',
      'kk..............',
      '................'
    ],
    claymore: [
      '............kkkk',
      '...........kWWlk',
      '..........kWWlsk',
      '.........kWWlsk.',
      '........kWWlsk..',
      '.......kWWlsk...',
      '......kWWlsk....',
      '.kk..kWWlsk.....',
      'kBBkkWWlsk......',
      '.kBBWWllk.......',
      '..kBBByk........',
      '..kmkBBk........',
      '.kmk.kBk........',
      'kmk...k.........',
      'kyk.............',
      'kk..............'
    ],
    excalibur: [
      '............kkkk',
      '...........kWWCk',
      '..........kWWCyk',
      '.........kWWCyk.',
      '........kWWCyk..',
      '.......kWWCyk...',
      '......kWWCyk....',
      '.kk..kWWCyk.....',
      'kyWkkWWCyk......',
      '.kyyWWCyk.......',
      '..kyyWCk........',
      '..kWkyyk........',
      '.kmk.kyyk.......',
      'kmk...kk........',
      'kyk.............',
      'kk..............'
    ],
    dagger: [
      '................',
      '................',
      '..........kkk...',
      '.........kWWk...',
      '........kWWlk...',
      '.......kWWlk....',
      '......kWWlk.....',
      '.....kWWlk......',
      '...k.kllk.......',
      '..kyykk.........',
      '...kyk..........',
      '..kmkyk.........',
      '.kmk..k.........',
      '.kk.............',
      '................',
      '................'
    ],
    rapier: [
      '...............k',
      '..............kW',
      '.............kWl',
      '............kWlk',
      '...........kWlk.',
      '..........kWlk..',
      '.........kWlk...',
      '........kWlk....',
      '.......kWlk.....',
      '...kkk.kCk......',
      '..kyyykk........',
      '..kykCyk........',
      '.kmk.yk.........',
      '.kmkkk..........',
      '..kk............',
      '................'
    ],
    kris: [
      '................',
      '..........kkk...',
      '.........kWLk...',
      '........kWLgk...',
      '.........kWLgk..',
      '........kWLgk...',
      '.......kWLgk....',
      '......kWLgk.....',
      '...k..kLgk......',
      '..kyykggk.......',
      '...kyykk........',
      '..kmkyk.........',
      '.kmk..k.........',
      '.kk.............',
      '................',
      '................'
    ],
    twinblades: [
      'kk............kk',
      'kWk..........kWk',
      '.kWek......kewk.',
      '..kWek....kewk..',
      '...kWek..kewk...',
      '....kWekkewk....',
      '.....kWkkwk.....',
      '......kCCk......',
      '.....kwkkwk.....',
      '....kWek.kWek...',
      '...kWek...kWek..',
      '..kyyk.....kyyk.',
      '..kmk.......kmk.',
      '.kk..........kk.',
      '................',
      '................'
    ],
    axe: [
      '......kkkkk.....',
      '....kkWWWWlk....',
      '...kWWllllssk...',
      '..kWWllkkksssk..',
      '..kWllkmk.kssk..',
      '...kkkkmk..kk...',
      '.....kmk........',
      '....kmk.........',
      '...kmk..........',
      '..kmk...........',
      '.kmk............',
      '.kmk............',
      'kmk.............',
      'kk..............',
      '................',
      '................'
    ],
    mace: [
      '.......kkkk.....',
      '......klWWlk....',
      '....k.kllllsk.k.',
      '....kkllWllsskk.',
      '.....klllllssk..',
      '....kkllssdddkk.',
      '......kssdddk...',
      '.......kkkk.....',
      '......kmk.......',
      '.....kmk........',
      '....kmk.........',
      '...kmk..........',
      '..kmk...........',
      '.kyk............',
      '.kk.............',
      '................'
    ],
    hammer: [
      '..kkkkkkk.......',
      '.kWWWWlllk......',
      'kWWllllssdk.....',
      'kWllllssddk.....',
      '.kllssdddk......',
      '..kkkmkkk.......',
      '....kmk.........',
      '.....kmk........',
      '......kmk.......',
      '.......kmk......',
      '........kmk.....',
      '.........kmk....',
      '..........kmk...',
      '...........kyk..',
      '............kk..',
      '................'
    ],
    spear: [
      '............kkk.',
      '...........kWWk.',
      '..........kWWlk.',
      '.........kWWlk..',
      '........kWllk...',
      '.......klllsk...',
      '......kyyykk....',
      '.....kmkkyk.....',
      '....kmk..k......',
      '...kmk..........',
      '..kmk...........',
      '.kmk............',
      'kmk.............',
      'kk..............',
      '................',
      '................'
    ],
    glaive: [
      '...........kkkk.',
      '..........kWWWwk',
      '.........kWWwrrk',
      '........kWWwrrk.',
      '.......kWWwrrk..',
      '......kWWwrk....',
      '.....kyyykk.....',
      '....kmkkyk......',
      '...kmk..........',
      '..kmk...........',
      '.kmk............',
      '.kmk............',
      'kmk.............',
      'kk..............',
      '................',
      '................'
    ],
    katana: [
      '.............kkk',
      '............kWWk',
      '...........kWWlk',
      '..........kWWlk.',
      '.........kWWlk..',
      '........kWWlk...',
      '.......kWWlk....',
      '......kWWlk.....',
      '.....kWWlk......',
      '...kkkkkk.......',
      '...kyyk.........',
      '..kmk...........',
      '.kmk............',
      'kmk.............',
      'kk..............',
      '................'
    ],
    scythe: [
      '..kkkkkkkkk.....',
      '.kWWWWlllllk....',
      'kWWllkkkklllk...',
      'kWlk....kmmklk..',
      'kk......kmk..k..',
      '.......kmk......',
      '......kmk.......',
      '.....kmk........',
      '....kmk.........',
      '...kmk..........',
      '..kmk...........',
      '.kmk............',
      '.kmk............',
      'kmk.............',
      'kk..............',
      '................'
    ],
    staff: [
      '........kkkk....',
      '.......kcWCck...',
      '......kcWWBCck..',
      '......kCBWWBck..',
      '.......kcBCck...',
      '........kkkk....',
      '.......kyyk.....',
      '......kmk.......',
      '.....kmk........',
      '....kmk.........',
      '...kmk..........',
      '..kmk...........',
      '.kmk............',
      'kmk.............',
      'kk..............',
      '................'
    ],
    wand: [
      '..........kk....',
      '.........kWWk...',
      '........kWCCWk..',
      '.........kCCk...',
      '........kyyyk...',
      '.......kmk......',
      '......kmk.......',
      '.....kmk........',
      '....kmk.........',
      '...kmk..........',
      '..kmk...........',
      '.kmk............',
      '.kk.............',
      '................',
      '................',
      '................'
    ],
    scepter: [
      '.........kkkk...',
      '........kyWWyk..',
      '.......kyWWWWyk.',
      '.......kyWAAWyk.',
      '........kyyyyk..',
      '........kAAAAk..',
      '.......kyyyk....',
      '......kyTk......',
      '.....kyTk.......',
      '....kyTk........',
      '...kyTk.........',
      '..kyTk..........',
      '.kyyk...........',
      '.kkk............',
      '................',
      '................'
    ],
    // --- 16x16 Potions & Consumables ---
    hp_potion: [
      '......kkkk......',
      '.....kTmmTk.....',
      '.....kmmmmk.....',
      '......kkkk......',
      '.....kwwwwk.....',
      '....krwrrrrk....',
      '...krwrrrrrrk...',
      '..krwrrrrrrrrk..',
      '..krrrrrrrrrrk..',
      '..krrrrrrrrrrk..',
      '..krrrrrrrrRrk..',
      '...krrRRRRRrk...',
      '....kRRRRRpk....',
      '.....kkkkkk.....',
      '................',
      '................'
    ],
    hp_potion_lg: [
      '.....kkkkkk.....',
      '....kyWWWWyk....',
      '.....kmmmmk.....',
      '....kkyyyyk.....',
      '...kwwWWWWwk....',
      '..krrwrrrrrrk...',
      '.krwrrrrrrrrrk..',
      '.krwrrrrrrrrrk..',
      '.krrrrrrrrrrrk..',
      '.krrrrrrrrrrrk..',
      '.krrrrrrrrRRrk..',
      '..krrRRRRRRRrk..',
      '..kyyyRRRRyyyk..',
      '...kkkkkkkkkk...',
      '................',
      '................'
    ],
    mp_potion: [
      '......kkkk......',
      '.....kTmmTk.....',
      '.....kmmmmk.....',
      '......kkkk......',
      '.....kwwwwk.....',
      '....kbwBbbbk....',
      '...kbwBBbbbbk...',
      '..kbwBBBbbbbbk..',
      '..kbBBBBbbbbbk..',
      '..kbbbbbbbbbbk..',
      '..kbbbbbbbbnbk..',
      '...kbbnnnnnbk...',
      '....knnnnnnk....',
      '.....kkkkkk.....',
      '................',
      '................'
    ],
    mp_potion_lg: [
      '.....kkkkkk.....',
      '....klWWWWlk....',
      '.....kmmmmk.....',
      '....kkllllk.....',
      '...kwwWWWWwk....',
      '..kbbwBbbbbbbk..',
      '.kbwBBBbbbbbbbk.',
      '.kbwBBBbbbbbbbk.',
      '.kbbbbBBBBbbbbk.',
      '.kbbbbbbbbbbbbk.',
      '.kbbbbbbbbnbbbk.',
      '..kbbnnnnnnnbbk.',
      '..klllnnnnlllk..',
      '...kkkkkkkkkk...',
      '................',
      '................'
    ],
    scroll: [
      '..kkkkkkkkkkk...',
      '.kWWWWWWWWWWyk..',
      '.kWyyyyyyyyyyk..',
      '..kkyssssssyyk..',
      '..kyyyyyyyyyyk..',
      '..kyyssssssyyk..',
      '..kyyyyyyyyyyk..',
      '..kyyrrsyyyyyk..',
      '..kyrrrrryyyyk..',
      '..kyyrrryyyyyk..',
      '.kWyyyyyyyyyyk..',
      '.kTTTTTTTTTTTk..',
      '..kkkkkkkkkkk...',
      '................',
      '................',
      '................'
    ],
    revive_stone: [
      '.......kk.......',
      '.....kkCCkk.....',
      '....kCCWWCCk....',
      '...kCCWWWWCCk...',
      '..kCCWWyyWWCCk..',
      '.kCCWyyyyyyWCCk.',
      '.kCCWyyWWyyWCCk.',
      '.kCCWyyyyyyWCCk.',
      '.kBBWyyWWyyWBBk.',
      '..kBBWWyyWWBBk..',
      '...kBBWWWWBBk...',
      '....kBBBBBBk....',
      '.....kBBBBk.....',
      '......kBBk......',
      '.......kk.......',
      '................'
    ],
    super_revive_stone: [
      '.......kk.......',
      '..kk..kWWk..kk..',
      '.kWWkkWWWWkkWWk.',
      '.kWyyWWWWWWyyWk.',
      '..kWyyWWWWyyWk..',
      '..koyyWrrWyyok..',
      '.kooyyrrrrryyok.',
      '.koyyrrWWrrryok.',
      '.koyyrrrrrrryok.',
      '..koyyrrrrryok..',
      '..kroyyrrryyork.',
      '...kroyrryork...',
      '....kroyyork....',
      '.....koyyok.....',
      '......kkkk......',
      '................'
    ],
    pouch_sm: [
      '................',
      '.....kkkkkk.....',
      '....kTmmmmTk....',
      '.....kyyyyk.....',
      '....kTTTTTTk....',
      '...kTTTTTTTTk...',
      '..kTTTTmmTTTTk..',
      '..kTTTmmmmTTTk..',
      '..kTTTTTTTTTTk..',
      '..kTTTTTTTTmmk..',
      '...kmmmmmmmmk...',
      '....kkkkkkkk....',
      '................',
      '................',
      '................',
      '................'
    ],
    bag: [
      '.....kkkkkk.....',
      '....kTkkkkTk....',
      '....kk....kk....',
      '...kkkkkkkkkk...',
      '..kTTTTTTTTTTk..',
      '.kTTTyyTTyyTTTk.',
      '.kTTTyyTTyyTTTk.',
      '.kTTTTTTTTTTTTk.',
      '.kTTTTTTTTTTmmk.',
      '.kTTTTmmmmmmmmk.',
      '..kmmmmmmmmmmk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................'
    ],
    bag_lg: [
      '....kkkkkkkk....',
      '...kyykkkkkyk...',
      '...kk......kk...',
      '..kkkkkkkkkkkk..',
      '.keeeeeeeeeeeek.',
      '.keeeWyyyyWeeek.',
      'keeeeWyyyyWeeeek',
      'keeeeeeeeeeeeeek',
      'keeeeevvvveeeeek',
      '.kevvvvvvvvvvek.',
      '.keeeeeeeeeeeek.',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................'
    ],
    chest_sm: [
      '................',
      '................',
      '...kkkkkkkkkk...',
      '..kTTTTTTTTTTk..',
      '.kTmmmmmmmmmmTk.',
      '.kkkkkkkkkkkkkk.',
      '.kTTTTyyyyTTTTk.',
      '.kTTTkyWWykTTTk.',
      '.kmTTTkkkkTTTmk.',
      '.kmTTTTTTTTTTmk.',
      '.kmmmmmmmmmmmmk.',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................'
    ],
    chest: [
      '..kkkkkkkkkkkk..',
      '.kllllllllllllk.',
      'kllTTTTTTTTTTllk',
      'klTmmmmmmmmmmTlk',
      'kkkkkkkkkkkkkkkk',
      'kllTTTyyyyTTTllk',
      'klTTTTyWWyTTTTlk',
      'kmmTTTkkkkTTTmmk',
      'kmmTTTTTTTTTTmmk',
      'kllmmmmmmmmmmllk',
      '.kkkkkkkkkkkkkk.',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    chest_lg: [
      '..kkkkkkkkkkkk..',
      '.kyyyyyyyyyyyyk.',
      'kyyrrrrrrrrrryyk',
      'kyrRRRRRRRRRRryk',
      'kkkkkkkkkkkkkkkk',
      'kyyrrrCCCCrrryyk',
      'kyrrrrCWWCrrrryk',
      'kAArrrkkkkrrrAAk',
      'kAArrrrrrrrrrAAk',
      'kyyRRRRRRRRRRyyk',
      '.kkkkkkkkkkkkkk.',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    // --- 16x16 Armor, Helmets, Gloves, Boots, Capes, Rings ---
    helmet: [
      '................',
      '.....kkkkkk.....',
      '....kWWWWllk....',
      '...kWWllllssk...',
      '..kWWlllllsssk..',
      '..kWllllllssdk..',
      '..kllllllllsdk..',
      '..kkkkkkkkkkkk..',
      '..kllk.kk.kssk..',
      '..kllk.kk.kssk..',
      '..kllk.kk.kddk..',
      '...kk..kk..kk...',
      '................',
      '................',
      '................',
      '................'
    ],
    horned: [
      '................',
      '.k............k.',
      'kWk..kkkkkk..kWk',
      '.kWkkWWllllkkWk.',
      '..kkWWllllsskk..',
      '..kWWlllllsssk..',
      '..kWllllllssdk..',
      '..kkkkkkkkkkkk..',
      '..kllk.kk.kssk..',
      '..kllk.kk.kssk..',
      '..kllk.kk.kddk..',
      '...kk..kk..kk...',
      '................',
      '................',
      '................',
      '................'
    ],
    bandana: [
      '................',
      '................',
      '....kkkkkkkk....',
      '...krrWrrrrrk...',
      '..krWrrrrrrrrk..',
      '..krrrrrrrrrrk..',
      '..kpppppppppppk.',
      '...kkkkkkkkkkrk.',
      '............krrk',
      '.............krk',
      '..............kk',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    hat: [
      '........kkk.....',
      '.......kWWek....',
      '......keeek.....',
      '.....keeeek.....',
      '....keeeeek.....',
      '....keeyeek.....',
      '...keeeeeeek....',
      '...kyyyyyyyk....',
      '.kkkkkkkkkkkkk..',
      'keeeeeeeeeeeeek.',
      '.kkkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    hood: [
      '.....kkkkkk.....',
      '....kssssssk....',
      '...kssWWWWssk...',
      '..kssddddddssk..',
      '..ksddkkkkddsk..',
      '..ksdkkkkkkdsk..',
      '..ksdkkWWkkdsk..',
      '..ksddddddddsk..',
      '...kddddddddk...',
      '..kssddddddssk..',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    crown: [
      '................',
      '................',
      '..k...kkkk...k..',
      '.kWk.kyWWyk.kWk.',
      '.kyyk.kyyk.kyyk.',
      '.kyyykyyyykyyyk.',
      '.kyyyyyyyyyyyyk.',
      '.kyrryyCCyyrryk.',
      '.kyyyyyyyyyyyyk.',
      '.kTTTTTTTTTTTTk.',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    circlet: [
      '................',
      '................',
      '......kkkk......',
      '....kkyWWykk....',
      '...kyyCCCCyyk...',
      '..kyyCWWWWCyyk..',
      '..kyyyCCCCyyyk..',
      '...kyyyyyyyyk...',
      '....kkkkkkkk....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    armor: [
      '................',
      '.kkkk......kkkk.',
      'kWWWWkkkkkkllssk',
      'kWWllllllllssddk',
      '.klllllllllsssk.',
      '.kllWllllllssdk.',
      '..klllyyyylssk..',
      '..kllllllllssk..',
      '..klllllllsssk..',
      '..kllllllsssddk.',
      '..klllsssssdddk.',
      '...kkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................'
    ],
    chainmail: [
      '................',
      '.kkkk......kkkk.',
      'kllsskkkkkkslssk',
      'klslslslslslslsk',
      '.kslslslslslslk.',
      '.klslslslslslsk.',
      '..kslslslslslk..',
      '..klslslslslsk..',
      '..kslslslslslk..',
      '..klslslslslsk..',
      '..kslslslslslk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................'
    ],
    robe: [
      '....kkkkkkkk....',
      '...keeyWWyeek...',
      '..keeeyyyeeek...',
      '.keeeeyyyeeeek..',
      '.keekeyyyekeek..',
      '..kk.keyyek.kk..',
      '.....keyyek.....',
      '....keeWWeeek...',
      '....keeyyeek....',
      '...keeeyyeeek...',
      '..keeeeyyeeeek..',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................'
    ],
    coat: [
      '....kkkkkkkk....',
      '...kTTWWWWTTk...',
      '..kTTTTyyTTTTk..',
      '.kTTTTTyyTTTTTk.',
      '.kTTkTTTTTTkTTk.',
      '..kk.kTTTTk.kk..',
      '....kTTTTTTk....',
      '...kTTTyyTTTk...',
      '...kTTTyyTTTk...',
      '..kTTTTmmTTTTk..',
      '..kTTmmmmmmTTk..',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................'
    ],
    gloves: [
      '....k.k.k.......',
      '...kTkTkTk......',
      '...kTkTkTk......',
      '...kTkTkTkk.....',
      '...kTTTTTkTk....',
      '...kWTTTTTTk....',
      '...kTTTTTTTsk...',
      '...kTTTTTTssk...',
      '....kkkkkkkk....',
      '....kyyyyyyk....',
      '....kmmmmmmk....',
      '....kkkkkkkk....',
      '................',
      '................',
      '................',
      '................'
    ],
    bracers: [
      '................',
      '....kkkkkkkk....',
      '...kWWllllssk...',
      '...klllyyylsk...',
      '..kllllWWlllsk..',
      '..kllllllsssdk..',
      '..klllyyyssddk..',
      '...klllsssddk...',
      '...kssssssssk...',
      '....kkkkkkkk....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    boots: [
      '................',
      '....kkkkk.......',
      '....kmWTk.......',
      '....kmTTk.......',
      '....kmTTk.......',
      '....kmTTk.......',
      '....kmTTkkkk....',
      '...kmmTTTTTTk...',
      '...kmTTTTTTTTk..',
      '...kmmmmmmmmmk..',
      '...kkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    boots_winged: [
      '........kk......',
      '..kkkk.kWWk.....',
      '..klyk.kWCCk....',
      '..kllkkWCCk.....',
      '..klllkWWk......',
      '..klllkkkk......',
      '..kllllyyykk....',
      '.kssllllllllk...',
      '.ksslllllllllk..',
      '.kdddddddddddk..',
      '.kkkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    cape: [
      '...kkkkkkkk.....',
      '..kkyrrrrykk....',
      '..krWrrrrrrpk...',
      '.krrWrrrrrrppk..',
      '.krrrrrrrrrrppk.',
      'krWrrrrrrrrrpppk',
      'krrrrrrrrrrrpppk',
      'krrrrrrrrrrrpppk',
      'krrrrrrrrrrppppk',
      'kprrrrrrrrrppppk',
      'kppprrrrrrpppppk',
      'kpkpkrrrrpkpkppk',
      '.k..k.kkk.k..kk.',
      '................',
      '................',
      '................'
    ],
    ring: [
      '................',
      '.....kkkkkk.....',
      '....keeeeeeek...',
      '...keeWWWWeeek..',
      '....keeeeeeek...',
      '....kkkyykkk....',
      '...kyyk..kyyk...',
      '..kyWk....kyTk..',
      '..kyyk....kyTk..',
      '..kyyk....kyTk..',
      '...kyyTTTTyyk...',
      '....kkkkkkkk....',
      '................',
      '................',
      '................',
      '................'
    ],
    // --- 16x16 Treasures, Runes, Crafting Materials ---
    gem: [
      '................',
      '....kkkkkkkk....',
      '...keeeWWeeek...',
      '..keeeWWWWeeek..',
      '.kkkkkkkkkkkkkk.',
      '.keeeeeWWeeeeek.',
      '..keeeeWWeeeek..',
      '...keeeeeeeeek..',
      '....keeeeeeek...',
      '.....keeeeek....',
      '......keeek.....',
      '.......kkk......',
      '................',
      '................',
      '................',
      '................'
    ],
    chalice: [
      '..kkkkkkkkkkkk..',
      '.kyyyyyWWyyyyyk.',
      '.kyyrrrrrrrrryk.',
      '..kyyrrrrrryyk..',
      '...kyyyyyyyyk...',
      '....kyyyyyyk....',
      '.....kyyyyk.....',
      '......kyyk......',
      '......kyyk......',
      '.....kyyyyk.....',
      '...kyyTTTTyyk...',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................'
    ],
    scale: [
      '.......kk.......',
      '.....kkLLkk.....',
      '....kLLWWggk....',
      '...kLLggggttk...',
      '..kLLggggggttk..',
      '..kLLggggggttk..',
      '..kLggggggggtk..',
      '...kLggggggtk...',
      '....kggggttk....',
      '.....kkttkk.....',
      '.......kk.......',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    idol: [
      '.....kkkkkk.....',
      '....kyWWWWyk....',
      '....kykWWkyk....',
      '....kyyyyyyk....',
      '....kyyrryyk....',
      '...kkyyyyyykk...',
      '..kyyyyyyyyyyk..',
      '..kTyyyyyyyyTk..',
      '...kyyyyyyyyk...',
      '...kTTTTTTTTk...',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    essence: [
      '.......k........',
      '......kek.......',
      '.....keWek......',
      '...k.keWek.k....',
      '....keeWeweek...',
      '..kkeeWWWWeeekk.',
      '....keeWeweek...',
      '...k.keWek.k....',
      '.....keWek......',
      '......kek.......',
      '.......k........',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    fragment: [
      '.......kk.......',
      '......kWWk......',
      '.....kWCCWk.....',
      '....kWCCCCWk....',
      '...kWCCWWCCWk...',
      '...kCCCWWCCCk...',
      '....kCCCCCCk....',
      '....kCCBBCCk....',
      '.....kBBBBk.....',
      '......kBBk......',
      '.......kk.......',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    rune_tablet: [
      '...kkkkkkkkkk...',
      '..kllllllllllk..',
      '.klssssssssssdk.',
      '.klssskkkksssdk.',
      '.klsskCCCCkssdk.',
      '.klsskCWWCkssdk.',
      '.klsskCCCCkssdk.',
      '.klssskCCksssdk.',
      '.klssskCCksssdk.',
      '.klssskkkksssdk.',
      '..kssssssssddk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
      '................',
      '................'
    ],
    attr_socketer: [
      '...........kkk..',
      '..........kWWBk.',
      '.........kWWBk..',
      '........kBBBk...',
      '.......klllk....',
      '......klWWlk....',
      '.....kllssk.....',
      '....kTTssk......',
      '...kTyyTk.......',
      '..kTmmmk........',
      '..kmmmk.........',
      '...kkk..........',
      '................',
      '................',
      '................',
      '................'
    ],
    attr_roller: [
      '..kkkkkkkkkkkk..',
      '.kWWWWWWWWWWWLk.',
      '.kWkkWWWWWWWWLk.',
      '.kWkkWWWWWWWWLk.',
      '.kWWWWWWkkWWWLk.',
      '.kWWWWWWkkWWWLk.',
      '.kWWWWWWWWkkWLk.',
      '.kWWWWWWWWkkWLk.',
      '.kWWWWWWWWWWWLk.',
      '.kLLLLLLLLLLLgk.',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
      '................',
      '................'
    ],
    attr_reseter: [
      '.kkkkkkkkkkkkkk.',
      '..kTTTTTTTTTTk..',
      '...kWWWWWWWWk...',
      '...keeyyyyeeek..',
      '....keeyyyyek...',
      '.....keeeek.....',
      '.....kWeWek.....',
      '....kWWeeWWk....',
      '...kWWyyyyWWk...',
      '...keeyyyyeeek..',
      '..kTTTTTTTTTTk..',
      '.kkkkkkkkkkkkkk.',
      '................',
      '................',
      '................',
      '................'
    ],
    // --- 12x12 UI & Talent Icons ---
    coin: ['............', '....kkkk....', '..kkyyyykk..', '.kyywyyyTyk.', '.kywyyyyyTk.', 'kyyyykkyyyTk', 'kyyyykkyyyTk', '.kyyyyyyyTk.', '.kyyyyyyTTk.', '..kkTTTTkk..', '....kkkk....', '............'],
    heart: ['............', '.kkk...kkk..', 'krrrk.krrrk.', 'krwrrkrrrrk.', 'krrrrrrrrrk.', 'krrrrrrrrrk.', '.krrrrrrrpk.', '..krrrrrpk..', '...krrrpk...', '....krpk....', '.....kk.....', '............'],
    shield: ['.kkkkkkkkkk.', 'klllllssssk.', 'klwlllsddsk.', 'kllyyyydddk.', 'kllyrryyddk.', 'kllyrryyddk.', '.klyyyyydk..', '.klllssddk..', '..kllsddk...', '...klsdk....', '....kkk.....', '............'],
    skull: ['...kkkkkk...', '..kwwwwwwk..', '.kwwwwwwwlk.', '.kwkkwwkklk.', '.kwkkwwkklk.', '.kwwwkkwwlk.', '..kwwwwwlk..', '..kwkwkwk...', '..kkkkkkk...', '............', '............', '............'],
    whirl: ['...kkkkk....', '..kccccck...', '.kckkkkcck..', 'kck....kck..', 'kck.kk..kck.', 'kck.kck.kck.', 'kck..kccck..', '.kck..kkk...', '..kcck...k..', '...kkccckk..', '.....kkk....', '............'],
    fire: ['.....k......', '....kok.....', '....kook....', '...koyok....', '..koyyok.k..', '..koyyyokok.', '.koyywyyook.', '.koywwwyyok.', '.koyywwyyok.', '..koyyyyok..', '...kkkkkk...', '............'],
    target: ['....kkkk....', '..kkrrrrkk..', '.krrkkkkrrk.', '.krk....krk.', 'krk..kk..krk', 'krk.kwwk.krk', 'krk.kwwk.krk', 'krk..kk..krk', '.krk....krk.', '.krrkkkkrrk.', '..kkrrrrkk..', '....kkkk....'],
    chat: ['............', '.kkkkkkkkkk.', 'kwwwwwwwwwwk', 'kwkkwkkwkkwk', 'kwwwwwwwwwwk', 'kwkkkkkwwwwk', 'kwwwwwwwwwwk', '.kkkwwkkkkk.', '...kwk......', '...kk.......', '............', '............'],
    sound: ['............', '.....k......', '....kk...k..', '...kwk.k..k.', 'kkkwwk..k.k.', 'kwwwwk..k.k.', 'kwwwwk..k.k.', 'kkkwwk..k.k.', '...kwk.k..k.', '....kk...k..', '.....k......', '............'],
    mute: ['............', '.....k......', '....kk......', '...kwk......', 'kkkwwk.r..r.', 'kwwwwk..rr..', 'kwwwwk..rr..', 'kkkwwk.r..r.', '...kwk......', '....kk......', '.....k......', '............'],
    menu: ['............', '............', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '............', '............', '............'],
    tree: ['....kkkk....', '..kkgLggkk..', '.kgLLgggggk.', '.kgLgggggtk.', 'kgggggggtttk', '.kggggggttk.', '..kkgttkkk..', '....kmk.....', '....kmk.....', '...kmmmk....', '..kkkkkkk...', '............'],
    stats: ['............', '........kkk.', '........kyk.', '....kkk.kyk.', '....kBk.kyk.', '....kBk.kyk.', 'kkk.kBk.kyk.', 'krk.kBk.kyk.', 'krk.kBk.kyk.', 'krk.kBk.kyk.', 'kkkkkkkkkkk.', '............'],
    help: ['...kkkkkk...', '..kwwwwwwk..', '.kwwkkkkwwk.', '.kkk...kwwk.', '......kwwk..', '.....kwwk...', '.....kwwk...', '.....kkkk...', '.....kwwk...', '.....kwwk...', '.....kkkk...', '............'],
    castle: ['............', 'kk.kk..kk.kk', 'klkkskkklksk', 'kllllllllssk', 'kllkllllkssk', 'kllllllllssk', 'klllkkkllssk', 'kllkmmmklssk', 'kllkmmmklssk', 'kkkkkkkkkkkk', '............', '............'],
    compass: ['....kkkk....', '..kkwwwwkk..', '.kwwwrrwwwk.', '.kwwwrrwwwk.', 'kwwwrrrrwwwk', 'kwwwkwwkwwwk', 'kwwwkllkwwwk', 'kwwwwllwwwwk', '.kwwwllwwwk.', '.kwwwwwwwwk.', '..kkwwwwkk..', '....kkkk....'],
    cube: ['............', '.....kk.....', '...kkwwkk...', '.kkwwwwwwkk.', '.klkkwwkksk.', '.klllkksssk.', '.kllllssssk.', '.kllllssssk.', '.kllllssssk.', '..kkllsskk..', '....kkkk....', '............'],
    lock: ['............', '....kkkk....', '...kllllk...', '..klk..klk..', '..klk..klk..', '.kkkkkkkkkk.', '.kyyyyyyyyk.', '.kyyykkyyTk.', '.kyyykkyyTk.', '.kyyyyyyTTk.', '.kkkkkkkkkk.', '............'],
    star: ['.....kk.....', '.....kk.....', '....kyyk....', 'kkkkyyyykkkk', '.kyyyyyyyyk.', '..kyyyyyyk..', '...kyyyyk...', '..kyyyyyyk..', '..kyykkyyk..', '.kyk....kyk.', '.kk......kk.', '............'],
    door: ['...kkkkkk...', '..kmmmmmmk..', '.kmTTmmTTmk.', '.kmTTmmTTmk.', '.kmTTmmTTmk.', '.kmmmmmmmmk.', '.kmTTmmTTyk.', '.kmTTmmTTmk.', '.kmTTmmTTmk.', '.kmmmmmmmmk.', '.kkkkkkkkkk.', '............'],
    dot: ['............', '....kkkk....', '...kllllk...', '..kllwllsk..', '..klwllssk..', '..kllllssk..', '..klllsssk..', '...kssssk...', '....kkkk....', '............', '............', '............'],
    snow: ['.....k......', '..k..c..k...', '...c.c.c....', '....ccc.....', 'kccccwcccck.', '....ccc.....', '...c.c.c....', '..k..c..k...', '.....k......', '............', '............', '............'],
    poison: ['.....k......', '....kgk.....', '....kgk.....', '...kgggk....', '..kgLgggk...', '.kgLggggtk..', '.kgLggggtk..', '.kggggggtk..', '..kgggttk...', '...kkkkk....', '............', '............'],
    bolt: ['.......kkk..', '......kyyk..', '.....kyyk...', '....kyyk....', '...kyyykkk..', '..kyyyyyyk..', '..kkkyyyk...', '....kyyk....', '...kyyk.....', '..kyyk......', '..kyk.......', '..kk........'],
    refresh: ['....kkkk....', '..kkBBBBkk.k', '.kBBkkkkBBkk', '.kBk....kBBk', 'kBk....kBBBk', 'kBk....kkkkk', 'kBk.........', 'kkkkk....kBk', 'kBBBk....kBk', 'kBBk....kBk.', 'kk.kkBBBBkk.', 'k...kkkk....'],
    swap: ['............', '........k...', '.kkkkkkkyk..', '.kyyyyyyyyk.', '.kkkkkkkyk..', '........k...', '...k........', '..kwkkkkkkk.', '.kwwwwwwwwk.', '..kwkkkkkkk.', '...k........', '............'],
    online: ['............', '............', '....kkkk....', '...kLLggk...', '..kLwLgggk..', '..kLLgggtk..', '..kggggttk..', '...kgttgk...', '....kkkk....', '............', '............', '............'],
    gear: ['....kkkk....', '..kkllllkk..', '.klkllllklk.', '.kllllllllk.', 'kkllllllllkk', 'klllk..klllk', 'klllk..klllk', 'kkllllllllkk', '.kllllllllk.', '.klkllllklk.', '..kkllllkk..', '....kkkk....'],
    thorns: ['.....k......', '....kgk..k..', '.k..kgk.kgk.', 'kgk.kgkkgk..', '.kgkkggk....', '..kggggk....', '...kgtk.k...', '.k.kgtkkgk..', 'kgkkgtkgk...', '.kggttk.....', '..kkgtk.....', '....kk......'],
    fang: ['............', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwkkkkkkwk.', '.kwk....kwk.', '.kwk....kwk.', '.kwk....kwk.', '..kwk..kwk..', '..krk..krk..', '...k....k...', '...r....r...', '............'],
    feather: ['.........kk.', '........kwck', '.......kwcck', '......kwcck.', '.....kwcck..', '....kwcck...', '...kwcck....', '..kwcck.....', '..kcck......', '.kmkk.......', 'kmk.........', 'kk..........'],
    burst: ['.....k......', '.k...ok...k.', '..k.kok..k..', '...koyok.k..', '.kkoyyyokk..', 'kooyywyyook.', '.kkoyyyokk..', '...koyok....', '..k.kok.k...', '.k...ok..k..', '.....k......', '............'],
    card: ['.kkkkkkkkk..', 'kyyyyyyyyyk.', 'kyeeeeeeeyk.', 'kyekkkkkeyk.', 'kyekwwwkeyk.', 'kyekwkwkeyk.', 'kyekwwwkeyk.', 'kyekkkkkeyk.', 'kyeeeeeeeyk.', 'kyyyyyyyyyk.', '.kkkkkkkkk..', '............'],
    anvil: ['............', '............', 'kkkkkkkkkk..', 'klllllllllkk', 'klwllllllssk', '.kkllllsskk.', '...klllsk...', '...klllsk...', '..kllllssk..', '.kssssssddk.', '.kkkkkkkkkk.', '............']
  };

  // Recoloured variants of the 16x16 base icons (every item has a distinct look)
  const VARIANTS = {
    // --- Consumables & Containers ---
    elixir_fury: ['hp_potion', { r: 'o', R: 'r', w: 'y' }],
    elixir_iron: ['hp_potion', { r: 'l', R: 's', w: 'W', p: 'd' }],
    scroll_town: ['scroll', { r: 'B', y: 'y' }],
    chest_lg_gold: ['chest_lg', { r: 'b', R: 'n', C: 'y' }],
    // --- Treasures ---
    ruby: ['gem', { e: 'r', W: 'W' }],
    sapphire: ['gem', { e: 'B', W: 'W' }],
    shadow_orb: ['essence', { e: 'p', W: 'e' }],
    // --- Weapons ---
    greatsword_gate: ['claymore', { B: 'r', l: 's', W: 'o', y: 'R' }],
    sword_inferno: ['sword', { l: 'o', W: 'y', y: 'r' }],
    spear_glacial: ['spear', { l: 'c', W: 'W', s: 'B', y: 'C' }],
    axe_storm: ['axe', { l: 'B', s: 'n', W: 'C', m: 'd' }],
    dagger_obsidian: ['dagger', { l: 'e', W: 'C', y: 'p', m: 'd' }],
    wand_void: ['wand', { C: 'e', y: 'p', m: 'd' }],
    scepter_sunfire: ['scepter', { y: 'o', A: 'r', T: 'm' }],
    katana_frost: ['katana', { l: 'C', W: 'W', y: 'B' }],
    katana_rift: ['katana', { l: 'e', W: 'C', y: 'p', m: 'd' }],
    scythe_ember: ['scythe', { l: 'o', W: 'y', m: 'r' }],
    hammer_thunder: ['hammer', { l: 'y', s: 'A', d: 'T', W: 'W' }],
    glaive_dragon: ['glaive', { r: 'R', W: 'y', m: 'p' }],
    // --- Armor ---
    armor_gilded: ['armor', { y: 'A', l: 'w', s: 'l' }],
    armor_leather: ['armor', { l: 'T', s: 'm', d: 'm', W: 'y', y: 'o' }],
    jerkin_ranger: ['coat', { T: 'g', y: 'L', m: 't', W: 'L' }],
    armor_ice: ['armor', { l: 'c', s: 'B', d: 'b', W: 'W', y: 'C' }],
    robe_dark: ['robe', { e: 'd', y: 'e', W: 'l' }],
    armor_dragon: ['armor', { l: 'r', s: 'R', d: 'p', W: 'o', y: 'y' }],
    robe_gold: ['robe', { e: 'y', y: 'W', W: 'A' }],
    armor_rift: ['armor', { l: 's', s: 'd', d: 'n', y: 'c', W: 'C' }],
    coat_wayfarer: ['coat', { T: 'T', y: 'y', m: 'm' }],
    armor_emberheart: ['armor', { l: 'o', s: 'r', d: 'R', W: 'y', y: 'A' }],
    robe_stormcaller: ['robe', { e: 'b', y: 'y', W: 'C' }],
    robe_eclipse: ['robe', { e: 'v', y: 'l', W: 'e' }],
    // --- Helmets ---
    hood_shadow: ['hood', { s: 'd', d: 'k', W: 'e' }],
    cowl_astral: ['hood', { s: 'b', d: 'n', W: 'C' }],
    crown_frost: ['crown', { y: 'c', r: 'B', C: 'W', T: 'b' }],
    skull_mask: ['skull', { w: 'l' }],
    hood_wayfarer: ['hood', { s: 'g', d: 't', W: 'L' }],
    crown_ember: ['horned', { l: 'o', s: 'r', d: 'R', W: 'y' }],
    circlet_storm: ['circlet', { y: 'y', C: 'B', W: 'W' }],
    mask_eclipse: ['circlet', { y: 'e', C: 'c', W: 'W' }],
    helmet_gold: ['helmet', { l: 'y', s: 'A', d: 'm' }],
    // --- Gloves ---
    gloves_iron: ['gloves', { T: 'l', m: 's', y: 's' }],
    wraps_brawler: ['gloves', { T: 'o', m: 'r', y: 'W' }],
    gloves_hunter: ['gloves', { T: 'g', m: 't', y: 'T' }],
    gloves_ember: ['gloves', { T: 'o', m: 'R', y: 'y' }],
    gloves_shadow: ['gloves', { T: 'p', m: 'd', y: 'e' }],
    gloves_gold: ['gloves', { T: 'y', m: 'A', y: 'W' }],
    gloves_wayfarer: ['gloves', { T: 'T', m: 'g', y: 'L' }],
    gauntlets_emberheart: ['bracers', { l: 'o', s: 'r', d: 'R', y: 'y', W: 'W' }],
    bracers_stormcaller: ['bracers', { l: 'B', s: 'b', d: 'n', y: 'y', W: 'C' }],
    wraps_eclipse: ['bracers', { l: 'e', s: 'p', d: 'v', y: 'c', W: 'W' }],
    // --- Boots ---
    boots_steel: ['boots', { m: 's', T: 'l', W: 'W' }],
    sabatons_steel: ['boots', { m: 'b', T: 'B', W: 'C' }],
    boots_ember: ['boots', { m: 'r', T: 'o', W: 'y' }],
    boots_shadow: ['boots', { m: 'p', T: 'e', W: 'l' }],
    boots_wayfarer: ['boots', { m: 't', T: 'g', W: 'L' }],
    sabatons_emberheart: ['boots', { m: 'R', T: 'y', W: 'o' }],
    boots_stormcaller: ['boots', { m: 'n', T: 'y', W: 'C' }],
    boots_duskwalker: ['boots', { m: 'v', T: 'c', W: 'e' }],
    // --- Capes ---
    cape_brown: ['cape', { r: 'T', p: 'm', w: 'o', y: 'm', W: 'y' }],
    cape_fur: ['cape', { r: 'l', p: 's', w: 'w', y: 'w', W: 'W' }],
    cape_red: ['cape', { y: 'y' }],
    cape_green: ['cape', { r: 'g', p: 't', w: 'L', y: 'T', W: 'L' }],
    cape_ice: ['cape', { r: 'c', p: 'B', w: 'w', y: 'l', W: 'W' }],
    cape_fire: ['cape', { r: 'o', p: 'r', w: 'y', y: 'y', W: 'W' }],
    cape_raven: ['cape', { r: 'd', p: 'n', w: 'e', y: 's', W: 'l' }],
    cape_royal: ['cape', { r: 'e', p: 'p', w: 'w', y: 'y', W: 'W' }],
    cape_void: ['cape', { r: 'n', p: 'd', w: 'c', y: 'e', W: 'C' }],
    cape_storm: ['cape', { r: 'b', p: 'n', w: 'c', y: 'y', W: 'W' }],
    cape_dragon: ['cape', { r: 'r', p: 'p', w: 'o', y: 'A', W: 'y' }],
    // --- Rings ---
    ring_abyss: ['ring', { e: 'v', y: 's', T: 'd', W: 'e' }],
    ring_copper: ['ring', { e: 'T', y: 'T', T: 'm', W: 'o' }],
    ring_sapphire: ['ring', { e: 'B', W: 'C' }],
    ring_ruby: ['ring', { e: 'r', W: 'o' }],
    ring_emerald: ['ring', { e: 'g', W: 'L' }],
    ring_void: ['ring', { e: 'p', y: 's', T: 'd', W: 'c' }],
    ring_phoenix: ['ring', { e: 'o', y: 'A', W: 'y' }],
    ring_eternity: ['ring', { e: 'c', y: 'W', T: 'B', W: 'W' }],
    // --- Crafting Fragments ---
    fragment_wayfarer: ['fragment', { C: 'L', B: 'g', W: 'W' }],
    fragment_emberheart: ['fragment', { C: 'o', B: 'r', W: 'y' }],
    fragment_stormcaller: ['fragment', { C: 'y', B: 'b', W: 'W' }],
    fragment_eclipse: ['fragment', { C: 'e', B: 'p', W: 'c' }],
    // --- Runes ---
    rune_flame: ['rune_tablet', { C: 'o', W: 'y' }],
    rune_frost: ['rune_tablet', { C: 'c', W: 'W' }],
    rune_tempest: ['rune_tablet', { C: 'y', W: 'W', l: 'b', s: 'n' }],
    rune_vampiric: ['rune_tablet', { C: 'r', W: 'o', l: 's', s: 'd' }],
    socket_expander: ['attr_socketer', { B: 'y', l: 'A', T: 'r' }],
    rune_bulwark: ['rune_tablet', { C: 'g', W: 'L' }],
    rune_aegis: ['rune_tablet', { C: 'A', W: 'y' }],
    rune_thorns: ['rune_tablet', { C: 'L', W: 'g' }],
    rune_renewal: ['rune_tablet', { C: 'c', W: 'L' }],
    rune_warding: ['rune_tablet', { C: 'e', W: 'C' }],
    rune_swiftness: ['rune_tablet', { C: 'B', W: 'W' }],
    // --- Misc ---
    droplet: ['whirl', { c: 'c' }],
    flame: ['fire', { y: 'y' }]
  };
  // Element-tinted weapon blades: <shape>_<element>
  const ELEMENT_BLADE = {
    fire: { l: 'o', w: 'y', W: 'y' },
    ice: { l: 'c', w: 'w', W: 'C' },
    lightning: { l: 'y', w: 'w', W: 'W' },
    dark: { l: 'e', w: 'l', W: 'c' },
    holy: { l: 'y', w: 'w', W: 'W' },
    earth: { l: 'L', w: 'w', W: 'L' }
  };
  for (const shape of ['sword', 'claymore', 'excalibur', 'dagger', 'rapier', 'kris', 'twinblades', 'axe', 'spear', 'glaive', 'katana', 'scythe', 'mace', 'hammer']) {
    for (const [el, swap] of Object.entries(ELEMENT_BLADE)) VARIANTS[`${shape}_${el}`] = [shape, swap];
  }

  // ---- Blender 3D PBR Item Icon Atlas (139 studio-lit 64x64 WebP icons!) ----
  const BLENDER_ELEM_GLOW = {
    fire:      'rgba(249, 115, 22, 0.52)',
    ice:       'rgba(56, 189, 248, 0.52)',
    lightning: 'rgba(250, 204, 21, 0.52)',
    dark:      'rgba(168, 85, 247, 0.52)',
    holy:      'rgba(254, 240, 138, 0.52)',
    earth:     'rgba(74, 222, 128, 0.50)'
  };
  let blenderAtlasSrc = null;
  let blenderAtlasReady = false;

  function resolveBlenderCell(name) {
    const meta = window.BLENDER_ITEM_ATLAS;
    if (!meta || !meta.icons) return null;
    if (meta.icons[name]) return { cell: meta.icons[name], size: meta.size || 64, elem: null };
    // Element-tinted weapon variants like sword_fire -> base sword + elemental glow aura
    const uIdx = name ? name.lastIndexOf('_') : -1;
    if (uIdx > 0) {
      const base = name.slice(0, uIdx);
      const el = name.slice(uIdx + 1);
      if (BLENDER_ELEM_GLOW[el] && meta.icons[base]) {
        return { cell: meta.icons[base], size: meta.size || 64, elem: el };
      }
    }
    return null;
  }

  function renderBlenderIconDataUrl(info) {
    const S = info.size || 64;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    if (ctx.imageSmoothingQuality) ctx.imageSmoothingQuality = 'high';
    if (info.elem && BLENDER_ELEM_GLOW[info.elem]) {
      const g = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.08, S * 0.5, S * 0.5, S * 0.48);
      g.addColorStop(0, BLENDER_ELEM_GLOW[info.elem]);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
    }
    ctx.drawImage(blenderAtlasSrc, info.cell[0] * S, info.cell[1] * S, S, S, 0, 0, S, S);
    return c.toDataURL();
  }

  function onBlenderAtlasLoaded(src) {
    blenderAtlasSrc = src;
    blenderAtlasReady = true;
    // Upgrade any cached URLs, cached Image objects (ground drops), and live DOM <img> nodes!
    for (const k of Array.from(urlCache.keys())) {
      if (resolveBlenderCell(k)) urlCache.delete(k);
    }
    for (const [k, img] of imgCache.entries()) {
      if (resolveBlenderCell(k)) img.src = iconUrl(k);
    }
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      document.querySelectorAll('img[data-pxi-name]').forEach(el => {
        const nm = el.getAttribute('data-pxi-name');
        if (nm && resolveBlenderCell(nm)) {
          el.src = iconUrl(nm);
          el.classList.add('pxi-3d');
        }
      });
    }
    window.dispatchEvent(new Event('pixelicons:ready'));
  }

  (function loadBlenderItemAtlas() {
    if (!window.BLENDER_ITEM_ATLAS) return;
    const url = 'assets/items/item_icons_atlas.webp?v=2';
    if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
      fetch(url)
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
        .then(b => createImageBitmap(b))
        .then(onBlenderAtlasLoaded)
        .catch(() => {
          if (typeof Image === 'undefined') return;
          const im = new Image();
          im.decoding = 'async';
          im.onload = () => onBlenderAtlasLoaded(im);
          im.src = url;
        });
    } else if (typeof Image !== 'undefined') {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => onBlenderAtlasLoaded(im);
      im.src = url;
    }
  })();

  const urlCache = new Map();
  function iconUrl(name) {
    if (urlCache.has(name)) return urlCache.get(name);
    if (blenderAtlasReady && blenderAtlasSrc) {
      const info = resolveBlenderCell(name);
      if (info) {
        const bUrl = renderBlenderIconDataUrl(info);
        urlCache.set(name, bUrl);
        return bUrl;
      }
    }
    let rows = ICONS[name];
    let swap = null;
    if (!rows && VARIANTS[name]) {
      rows = ICONS[VARIANTS[name][0]];
      swap = VARIANTS[name][1];
    }
    if (!rows) rows = ICONS.dot;
    const h = rows.length;
    const w = rows[0] ? rows[0].length : 12;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    rows.forEach((row, y) => [...row.padEnd(w, '.').slice(0, w)].forEach((ch, x) => {
      if (ch === '.') return;
      const key = swap && swap[ch] ? swap[ch] : ch;
      ctx.fillStyle = PAL[key] || PAL.k;
      ctx.fillRect(x, y, 1, 1);
    }));
    const url = c.toDataURL();
    urlCache.set(name, url);
    return url;
  }

  const imgCache = new Map();
  function iconImage(name) {
    if (!imgCache.has(name)) {
      const img = new Image();
      img.src = iconUrl(name);
      imgCache.set(name, img);
    }
    return imgCache.get(name);
  }

  const html = (name, cls = '') => {
    const is3d = !!(blenderAtlasReady && resolveBlenderCell(name));
    return `<img class="pxi${is3d ? ' pxi-3d' : ''} ${cls}" data-pxi-name="${name}" src="${iconUrl(name)}" alt="" draggable="false">`;
  };

  // Item -> unique reskinned icon name (covers every item ID in server/data/items/*)
  const ITEM_ICON = {
    // Consumables
    health_potion: 'hp_potion',
    greater_health_potion: 'hp_potion_lg',
    mana_potion: 'mp_potion',
    greater_mana_potion: 'mp_potion_lg',
    town_scroll: 'scroll_town',
    elixir_of_fury: 'elixir_fury',
    elixir_of_iron: 'elixir_iron',
    revival_stone: 'revive_stone',
    super_revival_stone: 'super_revive_stone',
    bag_expander_sm: 'pouch_sm',
    bag_expander_md: 'bag',
    bag_expander_lg: 'bag_lg',
    chest_expander_sm: 'chest_sm',
    chest_expander_md: 'chest',
    chest_expander_lg: 'chest_lg',
    // Crafting & Materials
    fragment_wayfarer: 'fragment_wayfarer',
    fragment_emberheart: 'fragment_emberheart',
    fragment_stormcaller: 'fragment_stormcaller',
    fragment_eclipse: 'fragment_eclipse',
    spirit_fragment: 'fragment',
    rift_essence: 'essence',
    attr_socketer: 'attr_socketer',
    attr_roller: 'attr_roller',
    attr_reseter: 'attr_reseter',
    // Runes
    rune_flame: 'rune_flame',
    rune_frost: 'rune_frost',
    rune_tempest: 'rune_tempest',
    rune_vampiric: 'rune_vampiric',
    socket_expander: 'socket_expander',
    rune_bulwark: 'rune_bulwark',
    rune_aegis: 'rune_aegis',
    rune_thorns: 'rune_thorns',
    rune_renewal: 'rune_renewal',
    rune_warding: 'rune_warding',
    rune_swiftness: 'rune_swiftness',
    // PoE 2-style Support Gems & Jeweller's Orbs
    gem_aftershock: 'gem_aftershock',
    gem_magnified: 'gem_magnified',
    gem_concentrated: 'gem_concentrated',
    gem_chain: 'gem_chain',
    gem_heavy_impact: 'gem_heavy_impact',
    gem_execute: 'gem_execute',
    gem_arcane_tempo: 'gem_arcane_tempo',
    gem_lifetap: 'gem_lifetap',
    gem_inferno: 'gem_inferno',
    gem_glacier: 'gem_glacier',
    gem_vampiric: 'gem_vampiric',
    gem_crit_surge: 'gem_crit_surge',
    lesser_jeweller_orb: 'lesser_jeweller_orb',
    greater_jeweller_orb: 'greater_jeweller_orb',
    // Treasures
    ancient_ruby: 'ruby',
    cursed_chalice: 'chalice',
    dragon_scale: 'scale',
    golden_idol: 'idol',
    shadow_essence: 'shadow_orb',
    // Weapons
    iron_blade: 'sword',
    sweeping_claymore: 'claymore',
    excalibur: 'excalibur',
    gatekeeper_greatsword: 'greatsword_gate',
    inferno_blade: 'sword_inferno',
    glacial_spire: 'spear_glacial',
    storm_breaker: 'axe_storm',
    shadow_daggers: 'dagger_obsidian',
    wind_rapier: 'rapier',
    venom_kris: 'kris',
    nightfall_twinblades: 'twinblades',
    archmage_staff: 'staff',
    voidcaller_wand: 'wand_void',
    dawn_scepter: 'scepter',
    sunfire_conduit: 'scepter_sunfire',
    woodsman_axe: 'axe',
    iron_morningstar: 'mace',
    hunter_spear: 'spear',
    frostbite_katana: 'katana_frost',
    riftwalker_edge: 'katana_rift',
    ember_scythe: 'scythe_ember',
    thunder_maul: 'hammer_thunder',
    dragonbone_glaive: 'glaive_dragon',
    // Armor
    leather_tunic: 'armor_leather',
    plate_cuirass: 'armor_gilded',
    mystic_robe: 'robe',
    chain_hauberk: 'chainmail',
    ranger_jerkin: 'jerkin_ranger',
    glacier_plate: 'armor_ice',
    nightstalker_garb: 'robe_dark',
    dragonscale_plate: 'armor_dragon',
    archon_vestments: 'robe_gold',
    rift_warden_plate: 'armor_rift',
    wayfarer_longcoat: 'coat_wayfarer',
    emberheart_cuirass: 'armor_emberheart',
    stormcaller_mantle: 'robe_stormcaller',
    twin_veil_raiment: 'robe_eclipse',
    // Helmets
    iron_helm: 'helmet',
    shadow_hood: 'hood_shadow',
    archmage_cowl: 'cowl_astral',
    rogue_bandana: 'bandana',
    horned_helm: 'horned',
    starweaver_hat: 'hat',
    winter_crown: 'crown_frost',
    bone_warden_mask: 'skull_mask',
    wayfarer_hood: 'hood_wayfarer',
    emberheart_crown: 'crown_ember',
    stormcaller_circlet: 'circlet_storm',
    eclipse_veil: 'mask_eclipse',
    // Gloves
    leather_gloves: 'gloves',
    iron_gauntlets: 'gloves_iron',
    brawler_wraps: 'wraps_brawler',
    hunters_grips: 'gloves_hunter',
    berserker_fists: 'gloves_ember',
    assassin_grips: 'gloves_shadow',
    titans_grasp: 'gloves_gold',
    wayfarer_grips: 'gloves_wayfarer',
    emberheart_gauntlets: 'gauntlets_emberheart',
    stormcaller_bracers: 'bracers_stormcaller',
    eclipse_handwraps: 'wraps_eclipse',
    // Boots
    traveler_boots: 'boots',
    iron_greaves: 'boots_steel',
    winged_boots: 'boots_winged',
    steel_sabatons: 'sabatons_steel',
    ember_treads: 'boots_ember',
    shadowstep_boots: 'boots_shadow',
    wayfarer_treads: 'boots_wayfarer',
    emberheart_sabatons: 'sabatons_emberheart',
    stormcaller_striders: 'boots_stormcaller',
    duskwalker_boots: 'boots_duskwalker',
    // Capes
    travelers_cloak: 'cape_brown',
    wolfpelt_mantle: 'cape_fur',
    crimson_warcape: 'cape_red',
    ranger_leafshroud: 'cape_green',
    frostweave_mantle: 'cape_ice',
    emberwing_cape: 'cape_fire',
    ravenfeather_cloak: 'cape_raven',
    royal_ermine_mantle: 'cape_royal',
    starfall_cloak: 'cape_void',
    stormbanner_cape: 'cape_storm',
    dragonwing_cape: 'cape_dragon',
    // Rings
    ring_of_power: 'ring_abyss',
    copper_band: 'ring_copper',
    sapphire_signet: 'ring_sapphire',
    ruby_signet: 'ring_ruby',
    emerald_loop: 'ring_emerald',
    void_eye_ring: 'ring_void',
    phoenix_ring: 'ring_phoenix',
    band_of_eternity: 'ring_eternity'
  };
  function baseItemIcon(item) {
    const id = item.baseId || item.itemId || item.id;
    if (ITEM_ICON[id]) return ITEM_ICON[id];
    if (item.iconKey) return item.iconKey;
    const name = (item.name || '').toLowerCase();
    if (item.slot === 'weapon') return /staff|wand|scepter/.test(name) ? 'staff' : /dagger|knife|rapier|fang/.test(name) ? 'dagger' : 'sword';
    if (item.slot === 'armor') return 'armor';
    if (item.slot === 'helmet') return 'helmet';
    if (item.slot === 'boots') return 'boots';
    if (item.slot === 'ring') return 'ring';
    if (item.slot === 'gloves') return 'gloves';
    if (item.slot === 'cape') return 'cape';
    if (item.type === 'consumable') return /mana/.test(name) ? 'mp_potion' : 'hp_potion';
    if (item.type === 'treasure') return 'gem';
    if (item.type === 'material') return 'fragment';
    return 'bag';
  }
  function itemIconName(item) {
    if (!item) return 'bag';
    if (item.type === 'gold') return 'coin';
    if (item.type === 'sp_card') return 'card';
    const base = baseItemIcon(item);
    // Weapons show their element in the blade colour
    if (item.slot === 'weapon' && item.element && item.element !== 'neutral' && VARIANTS[`${base}_${item.element}`]) {
      return `${base}_${item.element}`;
    }
    return base;
  }

  // Passive talents: icon from the talent's main effect, themed by branch
  const TALENT_EFFECT_ICON = {
    bonusDef: 'shield', bonusHp: 'heart', thorns: 'thorns', bonusDmg: 'sword', bonusSwipe: 'whirl',
    bonusAttackSpeed: 'bolt', bonusSpeed: 'boots', critChanceBonus: 'target', lifeSteal: 'fang',
    critDmgBonus: 'burst', bonusMp: 'mp_potion', dodgeChance: 'feather',
    hpPct: 'heart', defPct: 'shield', mpPct: 'mp_potion', thornsPct: 'thorns', killHealPercent: 'heart', killManaPercent: 'mp_potion',
    burnPower: 'fire', chillChance: 'snow', shatterBonus: 'snow', echoChance: 'essence', manaLeech: 'mp_potion', poisonPower: 'poison'
  };
  const BRANCH_ATTACK_ICON = {
    Juggernaut: 'mace', Blademaster: 'sword', Warlord: 'axe', Pyromancer: 'fire', Cryomancer: 'snow',
    Archmage: 'essence', 'Shadow Assassin': 'dagger', Venomous: 'poison', Windrunner: 'katana'
  };
  function talentIconName(t) {
    if (!t) return 'star';
    if (t.isKeystone) return 'crown';
    if (t.iconName) return t.iconName;
    const effect = Object.keys(t.effects || {})[0];
    if (effect === 'bonusDmg' || effect === 'dmgPct') {
      const branch = Object.keys(BRANCH_ATTACK_ICON).find(b => (t.branch || '').includes(b));
      if (branch) return BRANCH_ATTACK_ICON[branch];
    }
    return TALENT_EFFECT_ICON[effect] || 'star';
  }

  // ---------- skill / talent icons: vector glyph -> 16x16 palette pixels ----------
  const SKILL_PX = 16;
  const skillUrls = new Map();
  function nearestPalette(r, g, b) {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < PAL_RGB.length; i++) {
      const [pr, pg, pb] = PAL_RGB[i];
      // weighted distance (perceptual-ish)
      const d = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    return PAL_RGB[best];
  }
  function pixelateSvg(svgString) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = SKILL_PX;
        c.height = SKILL_PX;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, SKILL_PX, SKILL_PX);
        const data = ctx.getImageData(0, 0, SKILL_PX, SKILL_PX);
        const px = data.data;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] < 110) { px[i + 3] = 0; continue; }
          const [r, g, b] = nearestPalette(px[i] * 255 / px[i + 3], px[i + 1] * 255 / px[i + 3], px[i + 2] * 255 / px[i + 3]);
          px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
        }
        ctx.putImageData(data, 0, 0);
        resolve(c.toDataURL());
      };
      img.onerror = () => resolve(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
    });
  }

  let skillsReady = false;
  function prepareSkillIcons() {
    if (!window.SkillIcons || !window.SkillIcons.ids) return Promise.resolve();
    const originalSvg = window.SkillIcons.svg;
    const jobs = window.SkillIcons.ids().map(id =>
      pixelateSvg(originalSvg(id)).then(url => { if (url) skillUrls.set(id, url); })
    );
    // From now on every skill/talent icon is the pixel version once ready
    window.SkillIcons.svg = (id) => {
      const url = skillUrls.get(id) || skillUrls.get('empty');
      return url ? `<img class="skill-svg pxi" src="${url}" alt="" draggable="false">` : originalSvg(id);
    };
    return Promise.all(jobs).then(() => {
      skillsReady = true;
      window.dispatchEvent(new Event('pixelicons:ready'));
    });
  }

  // ---------- emoji stripping (DOM + canvas) ----------
  const SYMBOL_SWAP = [[/➜|➔|→|➡️?/g, '>'], [/✕|✖️?|✗/g, 'x'], [/★|⭐/g, '*'], [/✓|✔️?/g, '+']];
  const EMOJI_RE = /(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{1F1E6}-\u{1F1FF}][\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]*)+|\u{FE0F}|\u{200D}/gu;
  // Runs on every canvas fillText and DOM text change, so plain text (nothing
  // from the symbol / emoji ranges) returns at once and the rest is memoised
  const MAYBE_EMOJI = /[←-⯿\uD83C-\uD83E️‍]/;
  const stripCache = new Map();
  function stripEmoji(text) {
    if (typeof text !== 'string' || !text || !MAYBE_EMOJI.test(text)) return text;
    let hit = stripCache.get(text);
    if (hit === undefined) {
      hit = stripEmojiSlow(text);
      if (stripCache.size > 2000) stripCache.clear();
      stripCache.set(text, hit);
    }
    return hit;
  }
  function stripEmojiSlow(text) {
    let out = text;
    for (const [re, rep] of SYMBOL_SWAP) out = out.replace(re, rep);
    out = out.replace(EMOJI_RE, '');
    if (out === text) return text;
    return out.replace(/ {2,}/g, ' ').replace(/^\s+/, (m) => (/^\s/.test(text) ? m : ''));
  }

  function cleanNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const v = node.nodeValue;
      const s = stripEmoji(v);
      if (s !== v) node.nodeValue = s;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
    if (node.hasAttribute && node.hasAttribute('title')) {
      const t = node.getAttribute('title');
      const s = stripEmoji(t);
      if (s !== t) node.setAttribute('title', s);
    }
    if (node.hasAttribute && node.hasAttribute('placeholder')) {
      const t = node.getAttribute('placeholder');
      const s = stripEmoji(t);
      if (s !== t) node.setAttribute('placeholder', s);
    }
    if (node.dataset && node.dataset.pxi) hydrateOne(node);
    for (const child of node.childNodes) cleanNode(child);
  }

  function hydrateOne(el) {
    const name = el.dataset.pxi;
    if (el.dataset.pxiDone === name) return;
    el.dataset.pxiDone = name;
    el.innerHTML = html(name);
  }

  function startObserver() {
    cleanNode(document.body);
    const obs = new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'characterData') cleanNode(m.target);
        else if (m.type === 'attributes') cleanNode(m.target);
        else m.addedNodes.forEach(cleanNode);
      }
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'data-pxi'] });
  }

  // canvas text never shows emoji either (fast-path pure-ASCII / numbers to avoid
  // regex/Map overhead on every floating damage number & nameplate per frame)
  function isPureAscii(s) {
    for (let i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) > 127) return false;
    }
    return true;
  }
  const proto = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (proto && !proto.__pxPatched) {
    proto.__pxPatched = true;
    for (const fn of ['fillText', 'strokeText', 'measureText']) {
      const orig = proto[fn];
      proto[fn] = function(text, ...rest) {
        if (typeof text === 'number') return orig.call(this, text, ...rest);
        const s = typeof text === 'string' ? text : String(text);
        return orig.call(this, isPureAscii(s) ? s : stripEmoji(s), ...rest);
      };
    }
  }

  function setFavicon() {
    const link = document.querySelector('link[rel="icon"]') || document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'icon' }));
    link.href = iconUrl('sword');
  }

  // SP card icons: the face of the card's costume on its colour, with a pixel "SP" in the
  // bottom-right corner. Built once per card (needs PixelHeroes and the SP catalog; until
  // both are in, the plain card icon stands in).
  const cardFaces = new Map();
  const SP_GLYPHS = { S: ['111', '100', '111', '001', '111'], P: ['111', '101', '111', '100', '100'] };
  function spCardDefOf(cardId) {
    const cat = window.SP_CATALOG;
    if (!cat || !cat.cards || !cardId) return null;
    for (const [cls, list] of Object.entries(cat.cards)) {
      const card = list.find(x => x.id === cardId);
      if (card) return { card, cls };
    }
    return null;
  }
  function cardFaceUrl(cardId) {
    if (cardFaces.has(cardId)) return cardFaces.get(cardId);
    const PH = window.PixelHeroes, found = spCardDefOf(cardId);
    if (!PH || !PH.ready || !PH.face || !found) return null;
    const { card, cls } = found;
    const S = 64, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const col = card.color || '#a855f7';
    // card: dark plate, a glow of the card colour behind the head, a 2px frame
    g.fillStyle = '#1a1c2c'; g.fillRect(0, 0, S, S);
    const glow = g.createRadialGradient(S / 2, S * 0.45, 2, S / 2, S * 0.45, S * 0.62);
    glow.addColorStop(0, col); glow.addColorStop(1, 'rgba(26, 28, 44, 0)');
    g.globalAlpha = 0.75; g.fillStyle = glow; g.fillRect(2, 2, S - 4, S - 4); g.globalAlpha = 1;
    try { g.drawImage(PH.face(cls, card.id, card.palette, 60), 2, 2); } catch (_) { return null; }
    g.fillStyle = col; g.fillRect(0, 0, S, 2); g.fillRect(0, S - 2, S, 2); g.fillRect(0, 0, 2, S); g.fillRect(S - 2, 0, 2, S);
    g.fillStyle = '#1a1c2c'; g.fillRect(1, 1, 1, 1); g.fillRect(S - 2, 1, 1, 1); g.fillRect(1, S - 2, 1, 1); g.fillRect(S - 2, S - 2, 1, 1);
    // "SP" in the bottom-right corner, 2px per glyph pixel, on a dark tag
    const px = 2, tx = S - 17, ty = S - 13;
    g.fillStyle = '#1a1c2c'; g.fillRect(tx - 2, ty - 2, 17, 13);
    g.fillStyle = col; g.fillRect(tx - 2, ty - 2, 17, 1); g.fillRect(tx - 2, ty - 2, 1, 13);
    ['S', 'P'].forEach((ch, k) => {
      SP_GLYPHS[ch].forEach((row, y) => [...row].forEach((bit, x) => {
        if (bit !== '1') return;
        g.fillStyle = '#ffcd75';
        g.fillRect(tx + k * 8 + x * px, ty + y * px, px, px);
      }));
    });
    const url = c.toDataURL();
    if (!PH.isSpPending || !PH.isSpPending(cardId)) cardFaces.set(cardId, url);
    return url;
  }
  const cardHtml = (cardId, cls = '') => {
    const url = cardFaceUrl(cardId);
    return url ? `<img class="pxi sp-card-face ${cls}" src="${url}" alt="" draggable="false">` : html('card', cls);
  };

  window.PixelIcons = {
    PAL, ICONS, url: iconUrl, image: iconImage, html, item: itemIconName,
    itemHtml: (item, cls) => {
      if (item && item.type === 'sp_card' && item.cardId) return cardHtml(item.cardId, cls);
      // wing skins show their wings (wingWardrobe.js draws them)
      if (item && item.type === 'wing_skin' && window.WingWardrobe) {
        const url = window.WingWardrobe.itemIconUrl(item.skinId);
        if (url) return `<img class="pxi ${cls || ''}" src="${url}" alt="" draggable="false">`;
      }
      return html(itemIconName(item), cls);
    },
    cardHtml, cardFaceUrl,
    _invalidateCardFace: (cardId) => { cardFaces.delete(cardId); },
    talentHtml: (talent, cls = 'skill-svg') => html(talentIconName(talent), cls),
    stripEmoji, isSkillReady: () => skillsReady
  };
  window.stripEmoji = stripEmoji;

  const boot = () => {
    startObserver();
    setFavicon();
    prepareSkillIcons();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
