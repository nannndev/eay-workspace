/**
 * Animated ASCII art character identities for Eay Workspace agents.
 * Each character includes:
 * - Multi-frame 4-line Stage ASCII sprites (13 cols) for cards, picker & hero states
 * - Multi-frame 2-line Compact ASCII sprites (9 cols) for tree nodes & toasts
 * - Multi-frame 1-line Inline ASCII badges for message metadata headers
 * - Reactive mood choreography across idle, thinking, working, approval, done & error
 */

export type CharacterId =
  | 'eay'
  | 'architect'
  | 'builder'
  | 'scout'
  | 'sentinel'
  | 'scribe'
  | 'ops'
  | 'spark';

export type CharacterMood = 'idle' | 'thinking' | 'working' | 'approval' | 'done' | 'error';

export type AsciiFrame = readonly string[];

export interface CharacterPalette {
  /** Primary outline / frame tint */
  body: string;
  /** Darker shade / secondary structural accent */
  shade: string;
  /** Specular highlight / trim */
  highlight: string;
  /** Signature character accent (antennas, crest, scarf, aura) */
  accent: string;
  /** Visor / CRT stage backdrop */
  visor: string;
  /** Default eye & spark glow color */
  eye: string;
}

export interface AgentCharacterDef {
  id: CharacterId;
  name: string;
  archetype: string;
  tagline: string;
  palette: CharacterPalette;
  /** 4-line x 13-col animated ASCII art frames per mood */
  frames: Record<CharacterMood, readonly AsciiFrame[]>;
  /** 2-line x 9-col animated compact ASCII art frames per mood */
  compactFrames: Record<CharacterMood, readonly AsciiFrame[]>;
  /** 1-line animated ASCII expressions for tight inline rows */
  inlineFrames: Record<CharacterMood, readonly string[]>;
  /** Role keywords that automatically assign this character when none is saved */
  roleKeywords: readonly string[];
}

export const MOOD_FRAME_INTERVAL_MS: Record<CharacterMood, number> = {
  idle: 680,
  thinking: 320,
  working: 210,
  approval: 360,
  done: 440,
  error: 250,
};

/** Helper to pad every row in a frame to exact uniform width so animation never jitters. */
function f(width: number, lines: readonly string[]): AsciiFrame {
  return lines.map((line) => line.padEnd(width, ' ').slice(0, width));
}

const s = (lines: readonly string[]) => f(13, lines);
const c = (lines: readonly string[]) => f(9, lines);

export const AGENT_CHARACTERS: readonly AgentCharacterDef[] = [
  {
    id: 'eay',
    name: 'Eay Core',
    archetype: 'Companion',
    tagline: 'Official EAY hexagonal conduit monogram & workspace core',
    palette: {
      body: '#2b3445',
      shade: '#1a202c',
      highlight: '#7dd3fc',
      accent: '#38bdf8',
      visor: '#09111e',
      eye: '#7dd3fc',
    },
    frames: {
      idle: [
        s(['     .o.     ', '   .-----.   ', '  /| o o |\\  ', "   '-----'   "]),
        s(['     .o.     ', '   .-----.   ', '  /| o o |\\  ', "   '-----'   "]),
        s(['     .+.     ', '   .-----.   ', '  /| o o |\\  ', "   '-----'   "]),
        s(['     .o.     ', '   .-----.   ', '  /| o o |\\  ', "   '-----'   "]),
        s(['     .o.     ', '   .-----.   ', '  /| - - |\\  ', "   '-----'   "]),
      ],
      thinking: [
        s(['    .o.      ', '   .-----.   ', '  /| o . |\\  ', "   '-----'   "]),
        s(['     .+.     ', '   .-----.   ', '  /| . o |\\  ', "   '-----'   "]),
        s(['      .o.    ', '   .-----.   ', '  /|  .o |\\  ', "   '-----'   "]),
        s(['     .*.     ', '   .-----.   ', '  /| O.o |\\  ', "   '-----'   "]),
      ],
      working: [
        s(['  *  .o.     ', '   .-----.   ', '  \\| >_< |/  ', "   '====='   "]),
        s(['     .o.  *  ', '   .-----.   ', '  /| * * |\\  ', "   '====='   "]),
        s(['  +  .+.  +  ', '   .-----.   ', '  \\| = = |/  ', "   '====='   "]),
        s(['     .*.     ', '   .-----.   ', '  /| o o |\\  ', "   '====='   "]),
      ],
      approval: [
        s(['  !  .o.  !  ', '   .-----.   ', '  \\| ! ! |/  ', "   '-----'   "]),
        s(['     .!.     ', '   .-----.   ', '  /| ! ! |\\  ', "   '-----'   "]),
        s(['  !  .!.  !  ', '   .-----.   ', '  \\| O O |/  ', "   '-----'   "]),
      ],
      done: [
        s(['  *  .o.  +  ', '   .-----.   ', '  \\| ^ ^ |/  ', "   '-----'   "]),
        s(['  +  .*.  *  ', '   .-----.   ', '  /| ^w^ |\\  ', "   '====='   "]),
        s(['     .o.     ', '   .-----.   ', '  \\| ^v^ |/  ', "   '-----'   "]),
      ],
      error: [
        s(['  !  .x.     ', '  .-----.    ', ' /| x x |\\   ', "  '~~~~~'    "]),
        s(['     .x.  !  ', '    .-----.  ', '   /| X X |\\ ', "    '~~~~~'  "]),
      ],
    },
    compactFrames: {
      idle: [
        c(['  .[o].  ', ' | o_o | ']),
        c(['  .[o].  ', ' | o_o | ']),
        c(['  .[+].  ', ' | o_o | ']),
        c(['  .[o].  ', ' | -_- | ']),
      ],
      thinking: [
        c(['  .[o].  ', ' | o_. | ']),
        c(['  .[+].  ', ' | ._o | ']),
        c(['  .[*].  ', ' | O_o | ']),
      ],
      working: [
        c([' *.[o].  ', '\\| >_< |/']),
        c(['  .[o].* ', '/| *_* |\\']),
        c([' +.[+].+ ', '\\| =_= |/']),
      ],
      approval: [
        c([' !.[!].! ', '\\| !_! |/']),
        c(['  .[!].  ', ' | !.! | ']),
      ],
      done: [
        c([' *.[o].+ ', '\\| ^_^ |/']),
        c([' +.[*].* ', '/| ^w^ |\\']),
      ],
      error: [
        c([' !.[x].  ', '| x_x |  ']),
        c(['  .[x].! ', '  | X_X |']),
      ],
    },
    inlineFrames: {
      idle: ['[o_o]', '[o_o]', '[o_o]', '[-_-]'],
      thinking: ['[o_.]', '[._o]', '[O_o]', '[o_O]'],
      working: ['[>_<]', '[*_*]', '[=_=]'],
      approval: ['[!_!]', '[!o!]'],
      done: ['[^_^]', '[^w^]'],
      error: ['[x_x]', '[X~X]'],
    },
    roleKeywords: ['eay', 'core', 'assistant', 'general', 'auto'],
  },
  {
    id: 'architect',
    name: 'Arch Spire',
    archetype: 'Architect',
    tagline: 'Concentric hex blueprint spire for system design & delegation',
    palette: {
      body: '#4c3f78',
      shade: '#2e244d',
      highlight: '#d8b4fe',
      accent: '#c084fc',
      visor: '#130e24',
      eye: '#e9d5ff',
    },
    frames: {
      idle: [
        s(['  /\\_   _/\\  ', ' ( (O)v(O) ) ', '  \\  ===  /  ', '   ^^   ^^   ']),
        s(['  /\\_   _/\\  ', ' ( (O)v(O) ) ', '  \\  ===  /  ', '   ^^   ^^   ']),
        s(['  /\\_   _/\\  ', ' ( (O)v(O) ) ', ' /|  ===  |\\ ', '   ^^   ^^   ']),
        s(['  /\\_   _/\\  ', ' ( (-)v(-) ) ', '  \\  ===  /  ', '   ^^   ^^   ']),
      ],
      thinking: [
        s(['  /\\_   _/\\  ', ' ( (o)v(.) ) ', '  \\  ===  /  ', '   ^^   ^^   ']),
        s(['  /\\_ ? _/\\  ', ' ( (.)v(o) ) ', '  \\  ===  /  ', '   ^^   ^^   ']),
        s(['  /\\_ * _/\\  ', ' ( (O)v(o) ) ', ' /|  ~=~  |\\ ', '   ^^   ^^   ']),
      ],
      working: [
        s([' /\\__ * __/\\ ', '/( (>)v(<) )\\', '  \\  ===  /  ', '   ^^   ^^   ']),
        s(['  /\\_ + _/\\  ', ' ( (*)v(*) ) ', ' /|  ===  |\\ ', '   ^^   ^^   ']),
        s([' /\\__ * __/\\ ', '/( (O)v(O) )\\', '  \\  ~=~  /  ', '   ^^   ^^   ']),
      ],
      approval: [
        s([' !/\\_   _/\\! ', ' ( (!)v(!) ) ', '  \\  ===  /  ', '   ^^   ^^   ']),
        s(['  /\\_ ! _/\\  ', ' ( (O)v(O) ) ', '/(   ===   )\\', '   ^^   ^^   ']),
      ],
      done: [
        s([' */\\__ __/\\+ ', ' ( (^)v(^) ) ', ' /|  ===  |\\ ', '   ^^   ^^   ']),
        s([' +/\\_ * _/\\* ', ' ( (^)v(^) ) ', '  \\  ===  /  ', '   ^^   ^^   ']),
      ],
      error: [
        s([' !/\\_   _/\\  ', ' ( (x)v(x) ) ', '  \\  ~~~  /  ', '   ^^   ^^   ']),
        s(['  /\\_   _/\\! ', '  ((X)v(X))  ', '  /  ~~~  \\  ', '   ^^   ^^   ']),
      ],
    },
    compactFrames: {
      idle: [
        c([' /\\_ _/\\ ', ' (O_v_O) ']),
        c([' /\\_ _/\\ ', ' (O_v_O) ']),
        c([' /\\_ _/\\ ', ' (-_v_-) ']),
      ],
      thinking: [
        c([' /\\_ _/\\ ', ' (o_v_.) ']),
        c([' /\\_?_\\  ', ' (._v_o) ']),
        c([' /\\_*_/\\ ', ' (O_v_o) ']),
      ],
      working: [
        c(['*/\\_ _/\\ ', '/(>_v_<)\\']),
        c([' /\\_*_/\\*', ' (*_v_*) ']),
      ],
      approval: [
        c(['!/\\_ _/\\!', ' (!_v_!) ']),
        c([' /\\_!_/\\ ', '/(O_v_O)\\']),
      ],
      done: [
        c(['*/\\_ _/\\+', ' (^_v_^) ']),
        c(['+/\\_*_/\\*', '/(^_v_^)\\']),
      ],
      error: [
        c(['!/\\_ _/\\ ', ' (x_v_x) ']),
        c([' /\\_ _/\\!', '(X_v_X)  ']),
      ],
    },
    inlineFrames: {
      idle: ['{O_v_O}', '{O_v_O}', '{-_v_-}'],
      thinking: ['{o_v_.}', '{._v_o}', '{O_v_o}'],
      working: ['{>_v_<}', '{*_v_*}'],
      approval: ['{!_v_!}', '{!OvO!}'],
      done: ['{^_v_^}', '{^w^}'],
      error: ['{x_v_x}', '{X~v~X}'],
    },
    roleKeywords: ['architect', 'lead', 'plan', 'manager', 'coordinator', 'orchestr', 'director'],
  },
  {
    id: 'builder',
    name: 'Forge Core',
    archetype: 'Builder',
    tagline: 'Interlocking hex code-forge conduits for shipping code & tests',
    palette: {
      body: '#3b4a54',
      shade: '#222c33',
      highlight: '#fcd34d',
      accent: '#f59e0b',
      visor: '#14110b',
      eye: '#fbbf24',
    },
    frames: {
      idle: [
        s(['   .====-.   ', '  |[#] [#]|  ', ' /| ===== |\\ ', '  [==] [==]  ']),
        s(['   .====-.   ', '  |[#] [#]|  ', ' /| ===== |\\ ', '  [==] [==]  ']),
        s(['   .====-.   ', '  |[-] [-]|  ', ' /| ===== |\\ ', '  [==] [==]  ']),
      ],
      thinking: [
        s(['   .=*==-.   ', '  |[o] [.]|  ', ' /| ===== |\\ ', '  [==] [==]  ']),
        s(['   .==*=-.   ', '  |[.] [o]|  ', ' /| ===== |\\ ', '  [==] [==]  ']),
        s(['   .===*-.   ', '  |[+] [+]|  ', ' /| ==~== |\\ ', '  [==] [==]  ']),
      ],
      working: [
        s([' * .====-.   ', '  |[>] [<]|  ', ' T| ===*= |\\ ', '  [==] [==]  ']),
        s(['   .====-. * ', '  |[*] [*]|  ', ' /| *===* |T ', '  [==] [==]  ']),
        s([' + .====-. + ', '  |[=] [=]|  ', ' \\| ===== |/ ', '  [==] [==]  ']),
      ],
      approval: [
        s([' ! .====-. ! ', '  |[!] [!]|  ', ' \\| ===== |/ ', '  [==] [==]  ']),
        s(['   .==!==.   ', '  |[!] [!]|  ', ' /| ===== |\\ ', '  [==] [==]  ']),
      ],
      done: [
        s([' * .====-. + ', '  |[^] [^]|  ', ' \\| ==w== |/ ', '  [==] [==]  ']),
        s([' + .====-. * ', '  |[^] [^]|  ', ' /| ==w== |\\ ', '  [==] [==]  ']),
      ],
      error: [
        s([' ! .====-.   ', '  |[x] [x]|  ', ' /| ~~~~~ |\\ ', '  [==] [==]  ']),
        s(['   .====-. ! ', '  |[X] [X]|  ', '  | ~~~~~ |  ', '  [==] [==]  ']),
      ],
    },
    compactFrames: {
      idle: [
        c([' .====-. ', ' |[# #]| ']),
        c([' .====-. ', ' |[# #]| ']),
        c([' .====-. ', ' |[- -]| ']),
      ],
      thinking: [
        c([' .=*==-. ', ' |[o .]| ']),
        c([' .==*=-. ', ' |[. o]| ']),
      ],
      working: [
        c(['*.====-. ', 'T|[>_<]| ']),
        c([' .====-.*', ' |[*_*]|T']),
      ],
      approval: [
        c(['!.====-.!', '\\|[! !]|/']),
        c([' .==!==. ', ' |[! !]| ']),
      ],
      done: [
        c(['*.====-.+', '\\|[^ ^]|/']),
        c(['+.====-.*', ' |[^w^]| ']),
      ],
      error: [
        c(['!.====-. ', '|[x x]|  ']),
        c([' .====-.!', '  |[X X]|']),
      ],
    },
    inlineFrames: {
      idle: ['[#_#]', '[#_#]', '[-_-]'],
      thinking: ['[o_.]', '[._o]', '[+_+]'],
      working: ['[>_<]', '[*_*]', '[=_=]'],
      approval: ['[!_!]', '[!#!]'],
      done: ['[^_^]', '[^w^]'],
      error: ['[x_x]', '[X~X]'],
    },
    roleKeywords: ['build', 'dev', 'code', 'full', 'front', 'back', 'engineer', 'craft', 'impl'],
  },
  {
    id: 'scout',
    name: 'Flux Prism',
    archetype: 'Researcher',
    tagline: 'Optical hex reticle & prism aperture for deep research & synthesis',
    palette: {
      body: '#c2592c',
      shade: '#7c2d12',
      highlight: '#fdba74',
      accent: '#fb923c',
      visor: '#1c100a',
      eye: '#fde047',
    },
    frames: {
      idle: [
        s(['  /\\     /\\  ', ' /  o   o  \\ ', ' \\  = v =  / ', '  (___)~~~   ']),
        s(['  /\\     /\\  ', ' /  o   o  \\ ', ' \\  = v =  / ', '  (___)~^~   ']),
        s(['  /\\     /\\  ', ' /  o   o  \\ ', ' \\  = v =  / ', '  (___)~~~   ']),
        s(['  /\\     /\\  ', ' /  -   -  \\ ', ' \\  = v =  / ', '  (___)~.~   ']),
      ],
      thinking: [
        s(['  /\\  ?  /\\  ', ' /  o   .  \\ ', ' \\  = v =  / ', '  (___)~~~   ']),
        s(['  /\\     /\\  ', ' /  .   o  \\ ', ' \\  = v =  / ', '  (___)~^~   ']),
        s(['  /\\  .  /\\  ', ' /  O   o  \\ ', ' \\  = v =  / ', '  (___)~~~   ']),
      ],
      working: [
        s(['  /\\  *  /\\  ', ' /  >   <  \\ ', ' \\  = w =  / ', ' ~(___)~*    ']),
        s(['  /\\     /\\  ', ' /  *   *  \\ ', ' \\  = v =  / ', '  ~(___)~~   ']),
        s([' */\\     /\\* ', ' /  o   o  \\ ', ' \\  = w =  / ', '   (___)~^~  ']),
      ],
      approval: [
        s([' !/\\     /\\! ', ' /  !   !  \\ ', ' \\  = v =  / ', '  (___)~~~   ']),
        s(['  /\\  !  /\\  ', ' /  !   !  \\ ', ' \\  = o =  / ', '  (___)~^~   ']),
      ],
      done: [
        s([' */\\     /\\+ ', ' /  ^   ^  \\ ', ' \\  = w =  / ', '  (___)~*~   ']),
        s([' +/\\     /\\* ', ' /  ^   ^  \\ ', ' \\  = v =  / ', '  (___)~^~   ']),
      ],
      error: [
        s([' !/\\     /\\  ', ' /  x   x  \\ ', ' \\  = ~ =  / ', '  (___)...   ']),
        s(['  /\\     /\\! ', ' /  X   X  \\ ', ' \\  = ~ =  / ', '  (___).~.   ']),
      ],
    },
    compactFrames: {
      idle: [
        c([' /\\   /\\ ', '( o v o )']),
        c([' /\\   /\\ ', '( o v o )']),
        c([' /\\   /\\ ', '( - v - )']),
      ],
      thinking: [
        c([' /\\ ? /\\ ', '( o v . )']),
        c([' /\\   /\\ ', '( . v o )']),
      ],
      working: [
        c([' /\\ * /\\ ', '( > w < )']),
        c(['*/\\   /\\*', '( * v * )']),
      ],
      approval: [
        c(['!/\\   /\\!', '( ! v ! )']),
        c([' /\\ ! /\\ ', '( ! o ! )']),
      ],
      done: [
        c(['*/\\   /\\+', '( ^ w ^ )']),
        c(['+/\\   /\\*', '( ^ v ^ )']),
      ],
      error: [
        c(['!/\\   /\\ ', '( x ~ x )']),
        c([' /\\   /\\!', '( X ~ X )']),
      ],
    },
    inlineFrames: {
      idle: ['/o_o\\', '/o_o\\', '/-_-\x5c'],
      thinking: ['/o_.\x5c', '/._o\x5c', '/O_o\x5c'],
      working: ['/>_<\x5c', '/*_*\x5c'],
      approval: ['/!_!\x5c', '/!v!\x5c'],
      done: ['/^_^\x5c', '/^w^\x5c'],
      error: ['/x_x\x5c', '/X~X\x5c'],
    },
    roleKeywords: ['research', 'scout', 'search', 'explore', 'analyst', 'data', 'investigat'],
  },
  {
    id: 'sentinel',
    name: 'Aegis Crest',
    archetype: 'Reviewer',
    tagline: 'Armored hex bastion shield for code review & security',
    palette: {
      body: '#254a42',
      shade: '#132a25',
      highlight: '#6ee7b7',
      accent: '#34d399',
      visor: '#091714',
      eye: '#6ee7b7',
    },
    frames: {
      idle: [
        s(['    .===.    ', '  /[o   o]\\  ', '  |  ===  |  ', '   \\_____/   ']),
        s(['    .===.    ', '  /[o   o]\\  ', '  |  ===  |  ', '   \\_____/   ']),
        s(['    .=*=.    ', '  /[-   -]\\  ', '  |  ===  |  ', '   \\_____/   ']),
      ],
      thinking: [
        s(['    .===.    ', '  /[o   .]\\  ', '  |  <=>  |  ', '   \\_____/   ']),
        s(['    .===.    ', '  /[.   o]\\  ', '  |  <=>  |  ', '   \\_____/   ']),
        s(['    .=*=.    ', '  /[O   O]\\  ', '  |  ===  |  ', '   \\_____/   ']),
      ],
      working: [
        s(['   *.===.*   ', '  /[=   =]\\  ', ' >|  [#]  |< ', '   \\_____/   ']),
        s(['    .===.    ', '  /[*   *]\\  ', ' >|  [=]  |< ', '   \\_____/   ']),
        s(['   +.===.+   ', '  /[>   <]\\  ', '  |  [#]  |  ', '   \\_____/   ']),
      ],
      approval: [
        s(['  ! .===. !  ', '  /[!   !]\\  ', '  |  [!]  |  ', '   \\_____/   ']),
        s(['    .!^!.    ', '  /[!   !]\\  ', '  |  ===  |  ', '   \\_____/   ']),
      ],
      done: [
        s(['  * .===. +  ', '  /[^   ^]\\  ', '  |  [v]  |  ', '   \\_____/   ']),
        s(['  + .=*=. *  ', '  /[^   ^]\\  ', '  |  ===  |  ', '   \\_____/   ']),
      ],
      error: [
        s(['  ! .===.    ', '  /[x   x]\\  ', '  |  ~~~  |  ', '   \\_____/   ']),
        s(['    .===. !  ', '  /[X   X]\\  ', '  |  /~\\  |  ', '   \\_____/   ']),
      ],
    },
    compactFrames: {
      idle: [
        c(['  .===.  ', ' \\|o_o|/ ']),
        c(['  .===.  ', ' \\|o_o|/ ']),
        c(['  .=*=.  ', ' \\|-_-|/ ']),
      ],
      thinking: [
        c(['  .===.  ', ' \\|o_.|/ ']),
        c(['  .=*=.  ', ' \\|._o|/ ']),
      ],
      working: [
        c([' *.===.* ', '>|[#_#]|<']),
        c(['  .===.  ', '>|[*_*]|<']),
      ],
      approval: [
        c([' !.===.! ', ' \\|!_!|/ ']),
        c(['  .!^!.  ', ' \\|!.!|/ ']),
      ],
      done: [
        c([' *.===.+ ', ' \\|^_^|/ ']),
        c([' +.=*=.* ', ' \\|^v^|/ ']),
      ],
      error: [
        c([' !.===.  ', '\\|x_x|/  ']),
        c(['  .===.! ', '  \\|X_X|/']),
      ],
    },
    inlineFrames: {
      idle: ['<o_o>', '<o_o>', '<-_->'],
      thinking: ['<o_.>', '<._o>', '<O_O>'],
      working: ['<#_#>', '<*_*>'],
      approval: ['<!_!>', '<!^!>'],
      done: ['<^_^>', '<^v^>'],
      error: ['<x_x>', '<X~X>'],
    },
    roleKeywords: ['review', 'sec', 'audit', 'guard', 'qa', 'test', 'sentinel', 'verify', 'check'],
  },
  {
    id: 'scribe',
    name: 'Quill Folio',
    archetype: 'Scribe',
    tagline: 'Geometric hex fountain-nib emblem for specs, docs & writing',
    palette: {
      body: '#4a3548',
      shade: '#2b1c2a',
      highlight: '#f9a8d4',
      accent: '#f472b6',
      visor: '#170d16',
      eye: '#fbcfe8',
    },
    frames: {
      idle: [
        s(['   /\\_/\\     ', '  ( o.o )    ', '  => w <=  ~ ', '   (   )__/  ']),
        s(['   /\\_/\\     ', '  ( o.o )    ', '  => w <= ~  ', '   (   )__/  ']),
        s(['   /\\_/\\   ~ ', '  ( o.o )  / ', '  => w <= /  ', '   (   )__/  ']),
        s(['   /\\_/\\     ', '  ( -.- )    ', '  => w <= ~  ', '   (   )__/  ']),
      ],
      thinking: [
        s(['   /\\_/\\  ?  ', '  ( o.- )    ', '  => w <= ~  ', '   (   )__/  ']),
        s(['   /\\_/\\     ', '  ( -.o )  ? ', '  => w <=  ~ ', '   (   )__/  ']),
        s(['   /\\_/\\  .  ', '  ( O.O )    ', '  => o <= ~  ', '   (   )__/  ']),
      ],
      working: [
        s(['   /\\_/\\     ', '  ( >.< )    ', '  m> w <=    ', '  [====]__/  ']),
        s(['   /\\_/\\  *  ', '  ( o.o )    ', '  => w <m    ', '  [====]__/  ']),
        s(['   /\\_/\\     ', '  ( *.* )    ', '  m> w <m    ', '  [====]__/  ']),
      ],
      approval: [
        s([' ! /\\_/\\ !   ', '  ( !.! )    ', '  => o <=  ! ', '   (   )__/  ']),
        s(['   /\\_/\\     ', '  ( !.! )  ! ', '  => w <= /  ', '   (   )__/  ']),
      ],
      done: [
        s([' * /\\_/\\ +   ', '  ( ^.^ )  ~ ', '  => w <= /  ', '   (   )__/  ']),
        s([' + /\\_/\\ *   ', '  ( ^w^ ) ~  ', '  =>   <=/   ', '   (   )__/  ']),
      ],
      error: [
        s([' ! /\\_/\\     ', '  ( x.x )    ', '  => ~ <= .  ', '   (   )__/  ']),
        s(['   /\\_/\\ !   ', '  ( X.X )    ', '  => ~ <= ~  ', '   (   )__/  ']),
      ],
    },
    compactFrames: {
      idle: [
        c(['  /\\_/\\  ', '=( owo )~']),
        c(['  /\\_/\\  ', '=( owo )~']),
        c(['  /\\_/\\ ~', '=( -w- )/']),
      ],
      thinking: [
        c(['  /\\_/\\ ?', '=( o.- )~']),
        c(['  /\\_/\\  ', '=( -.o )?']),
      ],
      working: [
        c(['  /\\_/\\  ', 'm( >w< )=']),
        c(['  /\\_/\\ *', '=( *w* )m']),
      ],
      approval: [
        c(['! /\\_/\\ !', '=( !w! ) ']),
        c(['  /\\_/\\ !', '=( !o! )/']),
      ],
      done: [
        c(['* /\\_/\\ +', '=( ^w^ )~']),
        c(['+ /\\_/\\ *', '=( ^.^ )/']),
      ],
      error: [
        c(['! /\\_/\\  ', '=( x~x ) ']),
        c(['  /\\_/\\ !', '=( X~X ) ']),
      ],
    },
    inlineFrames: {
      idle: ['(=owo=)', '(=owo=)', '(=-w-=)'],
      thinking: ['(=o.-=)', '(=-.o=)', '(=O.O=)'],
      working: ['(m>w<=)', '(=*w*m)', '(m^w^m)'],
      approval: ['(=!w!=)', '(=!o!=)'],
      done: ['(=^w^=)', '(=^.^=)'],
      error: ['(=x~x=)', '(=X~X=)'],
    },
    roleKeywords: ['doc', 'write', 'scribe', 'copy', 'content', 'product', 'spec', 'pm', 'brief'],
  },
  {
    id: 'ops',
    name: 'Orbit Hub',
    archetype: 'Ops',
    tagline: 'Tri-spoke orbital hex conduits for infra, CI & releases',
    palette: {
      body: '#2a4158',
      shade: '#162536',
      highlight: '#67e8f9',
      accent: '#22d3ee',
      visor: '#08131d',
      eye: '#67e8f9',
    },
    frames: {
      idle: [
        s(['   -------   ', '  .-(o_o)-.  ', "   '====='   ", '    v   v    ']),
        s(['    \\ | /    ', '  .-(o_o)-.  ', "   '====='   ", '    .   .    ']),
        s(['   -------   ', '  .-(-_-)-.  ', "   '====='   ", '    v   v    ']),
        s(['    / | \\    ', '  .-(o_o)-.  ', "   '====='   ", '    .   .    ']),
      ],
      thinking: [
        s(['   -------   ', '  .-(o_.)-.  ', "   '====='   ", '   .  v  .   ']),
        s(['    \\ | /    ', '  .-(._o)-.  ', "   '====='   ", '   v  .  v   ']),
        s(['    / | \\    ', '  .-(O_o)-.  ', "   '====='   ", '   .  v  .   ']),
      ],
      working: [
        s(['  =========  ', ' *.-(>_<)-.  ', "   '====='   ", '   VV   VV   ']),
        s(['  \\===|===/  ', '  .-(*_*)-.* ', "   '====='   ", '   vv   vv   ']),
        s(['  /===|===\\  ', ' +.-(o_o)-.+ ', "   '====='   ", '   VV   VV   ']),
      ],
      approval: [
        s([' ! ------- ! ', '  .-(!_!)-.  ', "   '====='   ", '    v   v    ']),
        s(['    \\ ! /    ', '  .-(!_!)-.  ', "   '====='   ", '    .   .    ']),
      ],
      done: [
        s([' * ------- + ', '  .-(^_^)-.  ', "   '====='   ", '    ~   ~    ']),
        s([' +  \\ | /  * ', '  .-(^w^)-.  ', "   '====='   ", '    .   .    ']),
      ],
      error: [
        s([' ! --/ \\--   ', '  .-(x_x)-.  ', "   '~~~~~'   ", '    .   x    ']),
        s(['   --\\ /-- ! ', '  .-(X_X)-.  ', "   '~~~~~'   ", '    x   .    ']),
      ],
    },
    compactFrames: {
      idle: [
        c(['  -----  ', ' -(o_o)- ']),
        c(['   \\|/   ', ' -(o_o)- ']),
        c(['  -----  ', ' -(-_-)- ']),
        c(['   /|\\   ', ' -(o_o)- ']),
      ],
      thinking: [
        c(['  -----  ', ' -(o_.)- ']),
        c(['   \\|/   ', ' -(._o)- ']),
      ],
      working: [
        c([' ======= ', '*-(>_<)- ']),
        c([' \\==|==/ ', ' -(*_*)-*']),
      ],
      approval: [
        c([' !-----! ', ' -(!_!)- ']),
        c(['   \\!/   ', ' -(!o!)- ']),
      ],
      done: [
        c([' *-----+', ' -(^_^)- ']),
        c([' + \\|/ * ', ' -(^w^)- ']),
      ],
      error: [
        c([' !-/ \\-  ', ' -(x_x)- ']),
        c(['  -\\ /-! ', ' -(X_X)- ']),
      ],
    },
    inlineFrames: {
      idle: ['-(o_o)-', '=(o_o)=', '-(-_-)-'],
      thinking: ['-(o_.)-', '=(._o)=', '-(O_o)-'],
      working: ['=(>_<)=', '*(*_*)*', '=(=_=)='],
      approval: ['!(!_!)!', '-(!o!)-'],
      done: ['-(^_^)-', '*(^w^)*'],
      error: ['-(x_x)-', '!(X~X)!'],
    },
    roleKeywords: ['ops', 'devops', 'infra', 'deploy', 'sre', 'ci', 'release', 'cloud', 'monitor'],
  },
  {
    id: 'spark',
    name: 'Pulse Trace',
    archetype: 'Debugger',
    tagline: 'Split-channel hex circuit bolt for triage, patches & bug hunting',
    palette: {
      body: '#5c2b3a',
      shade: '#381520',
      highlight: '#fda4af',
      accent: '#fb7185',
      visor: '#1c0a10',
      eye: '#fecdd3',
    },
    frames: {
      idle: [
        s(['   \\     /   ', '  .-(o o)-.  ', ' -=( === )=- ', '  /  \\_/  \\  ']),
        s(['    \\   /    ', '  .-(o o)-.  ', ' -=( === )=- ', '  /  \\_/  \\  ']),
        s(['   /     \\   ', '  .-(- -)-.  ', ' -=( === )=- ', '  \\  \\_/  /  ']),
      ],
      thinking: [
        s(['   \\  ?  /   ', '  .-(o .)-.  ', ' -=( === )=- ', '  /  \\_/  \\  ']),
        s(['    \\   /    ', '  .-(. o)-.  ', ' -=( === )=- ', '  \\  \\_/  /  ']),
        s(['   \\  .  /   ', '  .-(O o)-.  ', ' -=( === )=- ', '  /  \\_/  \\  ']),
      ],
      working: [
        s([' * \\     /   ', '  .-(> <)-.  ', ' -=(*===*)=- ', '  / /\\_/\\ \\  ']),
        s(['   /     \\ * ', '  .-(* *)-.  ', ' -=(+===+)=- ', '  \\ \\/_\\/ /  ']),
        s([' +  \\   /  + ', '  .-(o o)-.  ', ' -=(#===#)=- ', '  /  \\_/  \\  ']),
      ],
      approval: [
        s([' ! \\     / ! ', '  .-(! !)-.  ', ' -=( === )=- ', '  /  \\_/  \\  ']),
        s(['   \\  !  /   ', '  .-(! !)-.  ', ' -=( === )=- ', '  \\  \\_/  /  ']),
      ],
      done: [
        s([' * \\     / + ', '  .-(^ ^)-.  ', ' -=( =w= )=- ', '  /  \\_/  \\  ']),
        s([' +  \\   /  * ', '  .-(^ ^)-.  ', ' -=( === )=- ', '  \\  \\_/  /  ']),
      ],
      error: [
        s([' ! /     \\   ', '  .-(x x)-.  ', ' -=( ~~~ )=- ', '  /  \\_/  \\  ']),
        s(['   \\     / ! ', '  .-(X X)-.  ', ' ~=( ~~~ )=~ ', '  \\  \\_/  /  ']),
      ],
    },
    compactFrames: {
      idle: [
        c(['  \\   /  ', '=( o_o )=']),
        c(['   \\ /   ', '=( o_o )=']),
        c(['  /   \\  ', '=( -_- )=']),
      ],
      thinking: [
        c(['  \\ ? /  ', '=( o_. )=']),
        c(['   \\ /   ', '=( ._o )=']),
      ],
      working: [
        c(['* \\   /  ', '/( >_< )\\']),
        c(['  /   \\ *', '\\( *_* )/']),
      ],
      approval: [
        c(['! \\   / !', '=( !_! )=']),
        c(['  \\ ! /  ', '/( !.! )\\']),
      ],
      done: [
        c(['* \\   / +', '=( ^_^ )=']),
        c(['+  \\ /  *', '/( ^w^ )\\']),
      ],
      error: [
        c(['! /   \\  ', '=( x_x )=']),
        c(['  \\   / !', '~( X_X )~']),
      ],
    },
    inlineFrames: {
      idle: ['\\(o_o)/', '|(o_o)|', '/(-_-)\\'],
      thinking: ['\\(o_.)/', '/(._o)\\', '\\(O_o)/'],
      working: ['\\(>_<)/', '/(*_*)\\'],
      approval: ['\\(!_!)/', '!(!o!)!'],
      done: ['\\(^_^)/', '/(^w^)\\'],
      error: ['\\(x_x)/', '~(X~X)~'],
    },
    roleKeywords: ['debug', 'fix', 'bug', 'triage', 'patch', 'hotfix', 'incident', 'perf'],
  },
];

export const CHARACTER_BY_ID: Record<CharacterId, AgentCharacterDef> = AGENT_CHARACTERS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CharacterId, AgentCharacterDef>
);

const STORAGE_KEY = 'eay_agent_characters_v1';
export const AGENT_CHARACTER_EVENT = 'eay-agent-character-changed';

export function getCharacterFrames(
  character: AgentCharacterDef,
  mood: CharacterMood
): readonly AsciiFrame[] {
  return character.frames[mood] || character.frames.idle;
}

export function getCharacterCompactFrames(
  character: AgentCharacterDef,
  mood: CharacterMood
): readonly AsciiFrame[] {
  return character.compactFrames[mood] || character.compactFrames.idle;
}

export function getCharacterInlineFrames(
  character: AgentCharacterDef,
  mood: CharacterMood
): readonly string[] {
  return character.inlineFrames[mood] || character.inlineFrames.idle;
}

/** Normalize `'agent/architect-lead'` or `'architect-lead'` → `'architect-lead'`. */
export function extractAgentName(nameOrModel?: string | null): string | null {
  if (!nameOrModel) return null;
  const trimmed = nameOrModel.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase().startsWith('agent/')) {
    return trimmed.slice(6).trim() || null;
  }
  return trimmed;
}

export function loadAgentCharacterMap(): Record<string, CharacterId> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, CharacterId> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v in CHARACTER_BY_ID) {
        clean[k.toLowerCase()] = v as CharacterId;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getSavedAgentCharacterId(agentName?: string | null): CharacterId | null {
  const clean = extractAgentName(agentName);
  if (!clean) return null;
  const map = loadAgentCharacterMap();
  return map[clean.toLowerCase()] ?? null;
}

export function saveAgentCharacter(agentName: string, characterId: CharacterId | null): void {
  if (typeof window === 'undefined') return;
  const clean = extractAgentName(agentName);
  if (!clean) return;
  const key = clean.toLowerCase();
  const map = loadAgentCharacterMap();
  if (characterId && characterId in CHARACTER_BY_ID) {
    map[key] = characterId;
  } else {
    delete map[key];
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(
      new CustomEvent(AGENT_CHARACTER_EVENT, { detail: { agentName: key, characterId } })
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Resolve the character for an agent by:
 * 1) explicit characterId prop,
 * 2) user-saved assignment in localStorage,
 * 3) semantic role keyword match in the agent name (longest keyword wins),
 * 4) deterministic hash across the non-default roster so every agent feels distinct.
 */
export function resolveAgentCharacter(
  nameOrModel?: string | null,
  explicitId?: CharacterId | null
): AgentCharacterDef {
  if (explicitId && explicitId in CHARACTER_BY_ID) {
    return CHARACTER_BY_ID[explicitId];
  }

  const clean = extractAgentName(nameOrModel);
  if (!clean) return CHARACTER_BY_ID.eay;

  const saved = getSavedAgentCharacterId(clean);
  if (saved) return CHARACTER_BY_ID[saved];

  const lower = clean.toLowerCase();
  let bestMatch: AgentCharacterDef | null = null;
  let bestLen = 0;
  for (const ch of AGENT_CHARACTERS) {
    for (const kw of ch.roleKeywords) {
      if (lower.includes(kw) && kw.length > bestLen) {
        bestMatch = ch;
        bestLen = kw.length;
      }
    }
  }
  if (bestMatch) return bestMatch;

  const pool = AGENT_CHARACTERS.filter((c) => c.id !== 'eay');
  return pool[stableHash(lower) % pool.length];
}

/** Map Agent Tree node state + execution phase to a live character mood. */
export function moodFromTreeNodeState(state: string, phase?: string): CharacterMood {
  if (state === 'approval') return 'approval';
  if (state === 'completed') return 'done';
  if (state === 'failed' || state === 'cancelled') return 'error';
  if (state === 'working') {
    if (phase === 'thinking') return 'thinking';
    return 'working';
  }
  return 'idle';
}
