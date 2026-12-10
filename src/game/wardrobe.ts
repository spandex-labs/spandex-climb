/**
 * The locker room's contents: everything the rider can wear and ride, how it is won, and what
 * the drawing code needs to know about it. All designs are made up here.
 */
import { UNLOCK_ALL } from '../config';

/** In the order the locker room lists them. */
export const SLOTS = ['jersey', 'shorts', 'socks', 'shoes', 'warmers', 'arms', 'gloves', 'head', 'glasses', 'bike'] as const;
export type Slot = (typeof SLOTS)[number];

export const SLOT_NAMES: Record<Slot, string> = {
  jersey: 'Jersey', shorts: 'Shorts', socks: 'Socks', warmers: 'Leg warmers', arms: 'Arm warmers', shoes: 'Shoes',
  gloves: 'Gloves', head: 'Headgear', glasses: 'Sunglasses', bike: 'Bike',
};

export type Pattern = 'chevron' | 'stripes' | 'slash' | 'blocks' | 'zigzag' | 'dots' | 'sunset' | 'halves' | 'bolt' | 'checks' | 'vee' | 'diamonds' | 'pinstripe' | 'waves';

export interface Look {
  jersey: { base: string; dark: string; accent: string; band: string; pattern: Pattern };
  shorts: { base: string; dark: string; trim: string; pattern: 'stripe' | 'zigzag' | 'dots' | 'plain' };
  socks: { color: string; ring: string };
  /** An empty colour means none. */
  warmers: { color: string; ring: string };
  arms: { color: string; ring: string };
  shoes: { color: string; toe: string };
  gloves: { color: string };
  head: { kind: 'band' | 'sweatband' | 'cap' | 'visor' | 'scrunchie' | 'bandana' | 'bow' | 'none'; color: string; accent: string };
  glasses: { kind: 'none' | 'shield' | 'aviator' | 'square' | 'round' | 'shutter' | 'cat' | 'star'; frame: string; lens: string };
  bike: { frame: string; tape: string; saddle: string; disc: string };
}

export interface Item<S extends Slot = Slot> {
  id: string;
  slot: S;
  name: string;
  look: Look[S];
}

const list = <S extends Slot>(slot: S, entries: [string, Look[S]][]): Item<S>[] =>
  entries.map(([name, look]) => ({ id: `${slot}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, slot, name, look }));

const jersey = (base: string, dark: string, accent: string, band: string, pattern: Pattern) => ({ base, dark, accent, band, pattern });
const shorts = (base: string, dark: string, trim: string, pattern: Look['shorts']['pattern']) => ({ base, dark, trim, pattern });
const head = (kind: Look['head']['kind'], color: string, accent: string) => ({ kind, color, accent });
const glasses = (kind: Look['glasses']['kind'], frame: string, lens: string) => ({ kind, frame, lens });
/** `disc` is the colour of a solid rear wheel, or '' for spokes. */
const bike = (frame: string, tape: string, saddle: string, disc = '') => ({ frame, tape, saddle, disc });

/** The first `FREE` items of each slot are everybody's from the start. */
export const ITEMS: { [S in Slot]: Item<S>[] } = {
  jersey: list('jersey', [
    ['Teal Chevron', jersey('#14d9c4', '#0c9d9a', '#ff3fa4', '#ffe14d', 'chevron')],
    ['Sunset Stripes', jersey('#ff8a1e', '#c45f0a', '#ff3fa4', '#6a2ee0', 'sunset')],
    ['Laser Slash', jersey('#231a4d', '#140a2e', '#3fe0ff', '#ff3fa4', 'slash')],
    ['Bubblegum Blocks', jersey('#ff7ac6', '#c94a96', '#ffffff', '#3fe0ff', 'blocks')],
    ['Lightning Bolt', jersey('#6a2ee0', '#45198f', '#ffe14d', '#ffffff', 'bolt')],
    ['Mint Hoops', jersey('#b8ffe4', '#6fd1ad', '#12806a', '#ff6a3d', 'stripes')],
    ['Polka Disco', jersey('#f4f0e8', '#bdb6cf', '#ff3d5a', '#231a4d', 'dots')],
    ['Zigzag Nights', jersey('#2447d6', '#162b86', '#b6ff3a', '#ffffff', 'zigzag')],
    ['Half and Half', jersey('#ffe14d', '#c9a900', '#14d9c4', '#231a4d', 'halves')],
    ['Arcade Checks', jersey('#e8283c', '#9c1020', '#ffffff', '#140a2e', 'checks')],
    ['Coral Vee', jersey('#ff6f61', '#c2443a', '#ffffff', '#231a4d', 'vee')],
    ['Ice Diamonds', jersey('#d6f4ff', '#93c9de', '#2447d6', '#ff3fa4', 'diamonds')],
    ['Office Pinstripe', jersey('#2b3a78', '#1b2552', '#ffffff', '#ff6a3d', 'pinstripe')],
    ['Pool Waves', jersey('#1fb5d6', '#12788f', '#ffffff', '#ffe14d', 'waves')],
    ['Grape Vee', jersey('#7a2fb5', '#511f7a', '#b6ff3a', '#ffffff', 'vee')],
    ['Peach Sunset', jersey('#ffc2a1', '#d68f6a', '#e8283c', '#12806a', 'sunset')],
    ['Forest Hoops', jersey('#12806a', '#0a5545', '#ffe14d', '#ffffff', 'stripes')],
    ['Magenta Bolt', jersey('#d6249f', '#93176c', '#3fe0ff', '#ffffff', 'bolt')],
    ['Salt and Pepper', jersey('#f4f0e8', '#bdb6cf', '#26203a', '#ff3d5a', 'checks')],
    ['Tangerine Zigzag', jersey('#ff8a1e', '#b85d07', '#231a4d', '#ffffff', 'zigzag')],
    ['Cobalt Slash', jersey('#1f4fd8', '#143291', '#ffffff', '#ffe14d', 'slash')],
    ['Lime Half Time', jersey('#b6ff3a', '#7fb81c', '#7a2fb5', '#26203a', 'halves')],
    ['Cherry Diamonds', jersey('#d81f3c', '#8c0f24', '#ffe14d', '#ffffff', 'diamonds')],
    ['Night Waves', jersey('#26203a', '#140a2e', '#ff3fa4', '#3fe0ff', 'waves')],
    ['Raspberry Hoops', jersey('#c2185b', '#850f3d', '#ffffff', '#14d9c4', 'stripes')],
    ['Skyline Blocks', jersey('#2b2f6b', '#1a1d47', '#ff8a1e', '#ffe14d', 'blocks')],
    ['Lilac Waves', jersey('#c9a8ff', '#9272cc', '#ffffff', '#ff3fa4', 'waves')],
    ['Kiwi Dots', jersey('#7fd13b', '#549424', '#26203a', '#ffffff', 'dots')],
    ['Flamingo Slash', jersey('#ff8fb8', '#c95f86', '#12806a', '#ffffff', 'slash')],
    ['Petrol Chevron', jersey('#0f5e6e', '#083c47', '#ffc21e', '#ff6f61', 'chevron')],
    ['Banana Pinstripe', jersey('#ffe97a', '#c7b248', '#2447d6', '#e8283c', 'pinstripe')],
    ['Cocoa Bolt', jersey('#6b3f26', '#472817', '#9ff0d0', '#ffe14d', 'bolt')],
    ['Vanilla Vee', jersey('#fff3cf', '#cfc093', '#7a2fb5', '#14d9c4', 'vee')],
    ['Neon Diamonds', jersey('#26203a', '#140a2e', '#b6ff3a', '#3fe0ff', 'diamonds')],
    ['Poppy Halves', jersey('#e8283c', '#9c1020', '#ffffff', '#2447d6', 'halves')],
    ['Glacier Zigzag', jersey('#9fe4ff', '#68b2d1', '#1f4fd8', '#ffffff', 'zigzag')],
    ['Plum Checks', jersey('#5b1f6e', '#3a1147', '#ff7ac6', '#ffe14d', 'checks')],
    ['Sherbet Sunset', jersey('#ff7ac6', '#bd4a8c', '#ffe14d', '#14d9c4', 'sunset')],
    ['Pine Slash', jersey('#1d5c3a', '#103a24', '#ff8a1e', '#ffffff', 'slash')],
    ['Pearl Chevron', jersey('#e9e6f5', '#b3aecb', '#2447d6', '#ff3d5a', 'chevron')],
    ['Amber Waves', jersey('#ffb52e', '#bd7f0f', '#7a2fb5', '#ffffff', 'waves')],
    ['Indigo Dots', jersey('#3a2f9e', '#241c6b', '#ffe14d', '#ff3fa4', 'dots')],
    ['Melon Blocks', jersey('#ffa07a', '#c96f4d', '#12a06a', '#ffffff', 'blocks')],
    ['Static Pinstripe', jersey('#26203a', '#140a2e', '#3fe0ff', '#ff3fa4', 'pinstripe')],
    ['Seafoam Bolt', jersey('#62e0b8', '#3aa885', '#d6249f', '#ffffff', 'bolt')],
    ['Brick Hoops', jersey('#a8432a', '#732a18', '#ffd9a0', '#26203a', 'stripes')],
    ['Checkmate Gold', jersey('#ffc21e', '#b88a0c', '#26203a', '#ffffff', 'checks')],
  ]),
  shorts: list('shorts', [
    ['Violet Racers', shorts('#6a2ee0', '#45198f', '#ffe14d', 'stripe')],
    ['Midnight Black', shorts('#26203a', '#140a2e', '#3fe0ff', 'stripe')],
    ['Hot Pink Lycra', shorts('#ff3fa4', '#b81f70', '#ffffff', 'plain')],
    ['Electric Zigzag', shorts('#1f4fd8', '#132f86', '#b6ff3a', 'zigzag')],
    ['Leopard Pop', shorts('#ffb52e', '#b87300', '#3a1f10', 'dots')],
    ['Aqua Splash', shorts('#14c7d9', '#0b7d8a', '#ff7ac6', 'zigzag')],
    ['Cherry Pinstripe', shorts('#d81f3c', '#8c0f24', '#ffffff', 'stripe')],
    ['Moon Silver', shorts('#aab4c8', '#6f7890', '#6a2ee0', 'dots')],
    ['Emerald Racers', shorts('#12a06a', '#0a6b46', '#ffffff', 'stripe')],
    ['Tangerine Lycra', shorts('#ff7a1e', '#b8540c', '#ffffff', 'plain')],
    ['Royal Blue', shorts('#2447d6', '#162b86', '#ffe14d', 'stripe')],
    ['Mint Dots', shorts('#9ff0d0', '#62bf9d', '#7a2fb5', 'dots')],
    ['Ruby Zigzag', shorts('#c4123f', '#82082a', '#ffc21e', 'zigzag')],
    ['Snow White', shorts('#f4f0e8', '#bdb6cf', '#ff3fa4', 'stripe')],
    ['Teal Lycra', shorts('#14b8a6', '#0b7a6e', '#ffffff', 'plain')],
    ['Grape Splash', shorts('#7a2fb5', '#511f7a', '#3fe0ff', 'zigzag')],
    ['Sunflower', shorts('#ffd21e', '#b89300', '#26203a', 'stripe')],
    ['Denim Look', shorts('#4a6a9c', '#2f4a73', '#cfe0ff', 'dots')],
    ['Coral Racers', shorts('#ff6f61', '#c2443a', '#ffffff', 'stripe')],
    ['Lilac Lycra', shorts('#b794ff', '#8062c4', '#ffffff', 'plain')],
    ['Kiwi Zigzag', shorts('#7fd13b', '#549424', '#26203a', 'zigzag')],
    ['Black Cherry', shorts('#4a0f24', '#2e0715', '#ff3d5a', 'stripe')],
    ['Sky Dots', shorts('#7fc9ff', '#4a92c9', '#ffffff', 'dots')],
    ['Lemon Lycra', shorts('#fff06a', '#c4b535', '#26203a', 'plain')],
    ['Petrol Stripes', shorts('#0f5e6e', '#083c47', '#ffc21e', 'stripe')],
    ['Flamingo Zigzag', shorts('#ff8fb8', '#c95f86', '#12806a', 'zigzag')],
    ['Chocolate Racers', shorts('#6b3f26', '#472817', '#9ff0d0', 'stripe')],
    ['Neon Lime Lycra', shorts('#a8f01e', '#74ab0c', '#ffffff', 'plain')],
    ['Indigo Dots', shorts('#3a2f9e', '#241c6b', '#ff7ac6', 'dots')],
    ['Poppy Zigzag', shorts('#e8283c', '#9c1020', '#ffffff', 'zigzag')],
    ['Pine Pinstripe', shorts('#1d5c3a', '#103a24', '#ffe14d', 'stripe')],
    ['Pearl Dots', shorts('#e9e6f5', '#b3aecb', '#2447d6', 'dots')],
    ['Amber Lycra', shorts('#ffb52e', '#bd7f0f', '#ffffff', 'plain')],
    ['Plum Lightning', shorts('#5b1f6e', '#3a1147', '#3fe0ff', 'zigzag')],
    ['Mango Pinstripe', shorts('#ff9e3d', '#bd6c1a', '#12806a', 'stripe')],
  ]),
  socks: list('socks', [
    ['White Crew', { color: '#ffffff', ring: '#ffffff' }],
    ['Gym Stripes', { color: '#ffffff', ring: '#ff3d5a' }],
    ['Neon Lime', { color: '#b6ff3a', ring: '#231a4d' }],
    ['Hot Pink Warmers', { color: '#ff3fa4', ring: '#ffe14d' }],
    ['Blue Bands', { color: '#2447d6', ring: '#ffffff' }],
    ['Sunny Slouch', { color: '#ffe14d', ring: '#ff6a3d' }],
    ['Teal Toppers', { color: '#14d9c4', ring: '#ffffff' }],
    ['Cherry Rings', { color: '#ffffff', ring: '#d81f3c' }],
    ['Black Crew', { color: '#26203a', ring: '#ffffff' }],
    ['Orange Pop', { color: '#ff7a1e', ring: '#ffe14d' }],
    ['Lilac Dream', { color: '#c9a8ff', ring: '#6a2ee0' }],
    ['Mint Choc', { color: '#b8ffe4', ring: '#5a3a20' }],
    ['Coral Crew', { color: '#ff6f61', ring: '#ffffff' }],
    ['Sky Slouch', { color: '#7fc9ff', ring: '#2447d6' }],
    ['Plum Rings', { color: '#5b1f6e', ring: '#ff7ac6' }],
    ['Kiwi Toppers', { color: '#7fd13b', ring: '#ffffff' }],
    ['Cherry Crew', { color: '#d81f3c', ring: '#ffe14d' }],
    ['Cocoa Stripes', { color: '#6b3f26', ring: '#ffd9a0' }],
    ['Flamingo Pop', { color: '#ff8fb8', ring: '#12806a' }],
    ['Petrol Bands', { color: '#0f5e6e', ring: '#ffc21e' }],
    ['Pearl Slouch', { color: '#e9e6f5', ring: '#7a2fb5' }],
    ['Amber Rings', { color: '#ffb52e', ring: '#26203a' }],
    ['Violet Slouch', { color: '#8a4dff', ring: '#b6ff3a' }],
  ]),
  warmers: list('warmers', [
    ['Pink Leg Warmers', { color: '#ff7ac6', ring: '#c94a96' }],
    ['Teal Leg Warmers', { color: '#14d9c4', ring: '#0c9d9a' }],
    ['Purple Leg Warmers', { color: '#8a4dff', ring: '#5a2bb5' }],
    ['Lemon Leg Warmers', { color: '#ffe14d', ring: '#c9a900' }],
    ['Snow Leg Warmers', { color: '#f4f0e8', ring: '#bdb6cf' }],
    ['Black Leg Warmers', { color: '#3a3450', ring: '#26203a' }],
    ['Coral Leg Warmers', { color: '#ff6f61', ring: '#c2443a' }],
    ['Lime Leg Warmers', { color: '#b6ff3a', ring: '#7fb81c' }],
    ['Sky Leg Warmers', { color: '#7fc9ff', ring: '#4a92c9' }],
    ['Candy Stripers', { color: '#ffffff', ring: '#ff3d5a' }],
    ['Sunset Slouchers', { color: '#ff8a1e', ring: '#ff3fa4' }],
    ['Raspberry Leg Warmers', { color: '#c2185b', ring: '#850f3d' }],
    ['Mint Leg Warmers', { color: '#9ff0d0', ring: '#62bf9d' }],
    ['Cocoa Leg Warmers', { color: '#8a5636', ring: '#5c3620' }],
    ['Petrol Leg Warmers', { color: '#0f5e6e', ring: '#083c47' }],
    ['Lilac Leg Warmers', { color: '#c9a8ff', ring: '#9272cc' }],
    ['Zebra Slouchers', { color: '#ffffff', ring: '#26203a' }],
    ['Wasp Slouchers', { color: '#ffe14d', ring: '#26203a' }],
    ['Aurora Slouchers', { color: '#14d9c4', ring: '#8a4dff' }],
  ]),
  arms: list('arms', [
    ['Pink Arm Warmers', { color: '#ff7ac6', ring: '#c94a96' }],
    ['Teal Arm Warmers', { color: '#14d9c4', ring: '#0c9d9a' }],
    ['Purple Arm Warmers', { color: '#8a4dff', ring: '#5a2bb5' }],
    ['Lemon Arm Warmers', { color: '#ffe14d', ring: '#c9a900' }],
    ['Snow Arm Warmers', { color: '#f4f0e8', ring: '#bdb6cf' }],
    ['Black Arm Warmers', { color: '#3a3450', ring: '#26203a' }],
    ['Coral Arm Warmers', { color: '#ff6f61', ring: '#c2443a' }],
    ['Lime Arm Warmers', { color: '#b6ff3a', ring: '#7fb81c' }],
    ['Sky Arm Warmers', { color: '#7fc9ff', ring: '#4a92c9' }],
    ['Candy Sleeves', { color: '#ffffff', ring: '#ff3d5a' }],
    ['Sunset Sleeves', { color: '#ff8a1e', ring: '#ff3fa4' }],
    ['Electric Sleeves', { color: '#2447d6', ring: '#b6ff3a' }],
    ['Raspberry Arm Warmers', { color: '#c2185b', ring: '#850f3d' }],
    ['Mint Arm Warmers', { color: '#9ff0d0', ring: '#62bf9d' }],
    ['Cocoa Arm Warmers', { color: '#8a5636', ring: '#5c3620' }],
    ['Lilac Arm Warmers', { color: '#c9a8ff', ring: '#9272cc' }],
    ['Zebra Sleeves', { color: '#ffffff', ring: '#26203a' }],
    ['Wasp Sleeves', { color: '#ffe14d', ring: '#26203a' }],
    ['Aurora Sleeves', { color: '#14d9c4', ring: '#8a4dff' }],
  ]),
  shoes: list('shoes', [
    ['Tangerine Clips', { color: '#ff6a3d', toe: '#ff6a3d' }],
    ['White High Tops', { color: '#ffffff', toe: '#ff3d5a' }],
    ['Pink Flash', { color: '#ff3fa4', toe: '#ffffff' }],
    ['Lemon Zest', { color: '#ffe14d', toe: '#231a4d' }],
    ['Electric Blue', { color: '#3fa4ff', toe: '#ffffff' }],
    ['Black Patent', { color: '#26203a', toe: '#b6ff3a' }],
    ['Cherry Bomb', { color: '#d81f3c', toe: '#ffffff' }],
    ['Mint Sneakers', { color: '#9ff0d0', toe: '#26203a' }],
    ['Purple Rain Check', { color: '#7a2fb5', toe: '#ffe14d' }],
    ['Silver Streak', { color: '#cfd8ea', toe: '#2447d6' }],
    ['Lime Light', { color: '#b6ff3a', toe: '#26203a' }],
    ['Coral Kicks', { color: '#ff6f61', toe: '#ffffff' }],
    ['Lilac Loafers', { color: '#c9a8ff', toe: '#ffffff' }],
    ['Kiwi Clips', { color: '#7fd13b', toe: '#ffffff' }],
    ['Cocoa Classics', { color: '#6b3f26', toe: '#ffd9a0' }],
    ['Flamingo Steps', { color: '#ff8fb8', toe: '#12806a' }],
    ['Petrol Pushers', { color: '#0f5e6e', toe: '#ffc21e' }],
    ['Golden Slippers', { color: '#ffc21e', toe: '#ffffff' }],
    ['Plum Pumps', { color: '#5b1f6e', toe: '#ff7ac6' }],
    ['Pearl Racers', { color: '#e9e6f5', toe: '#ff3d5a' }],
    ['Sky Walkers', { color: '#7fc9ff', toe: '#26203a' }],
    ['Raspberry Rockets', { color: '#c2185b', toe: '#3fe0ff' }],
    ['Wasp Stingers', { color: '#26203a', toe: '#ffe14d' }],
    ['Pine Trails', { color: '#1d5c3a', toe: '#ff8a1e' }],
    ['Amber Sprinters', { color: '#ffb52e', toe: '#26203a' }],
  ]),
  gloves: list('gloves', [
    ['Pink Mitts', { color: '#ff3fa4' }],
    ['White Crochet', { color: '#ffffff' }],
    ['Lime Grips', { color: '#b6ff3a' }],
    ['Black Leather', { color: '#26203a' }],
    ['Cyan Mitts', { color: '#3fe0ff' }],
    ['Golden Gloves', { color: '#ffc21e' }],
    ['Red Mitts', { color: '#e8283c' }],
    ['Lemon Mitts', { color: '#ffe14d' }],
    ['Violet Grips', { color: '#8a4dff' }],
    ['Tangerine Grips', { color: '#ff8a1e' }],
    ['Mint Crochet', { color: '#9ff0d0' }],
    ['Lilac Mitts', { color: '#c9a8ff' }],
    ['Kiwi Grips', { color: '#7fd13b' }],
    ['Cocoa Leather', { color: '#6b3f26' }],
    ['Flamingo Mitts', { color: '#ff8fb8' }],
    ['Petrol Grips', { color: '#0f5e6e' }],
    ['Cobalt Mitts', { color: '#2447d6' }],
    ['Plum Crochet', { color: '#5b1f6e' }],
    ['Silver Gloves', { color: '#cfd8ea' }],
    ['Coral Crochet', { color: '#ff6f61' }],
    ['Raspberry Mitts', { color: '#c2185b' }],
  ]),
  head: list('head', [
    ['Pink Headband', head('band', '#ff3fa4', '#ffffff')],
    ['Terry Sweatband', head('sweatband', '#ffffff', '#ff3d5a')],
    ['Painter Cap', head('cap', '#ffe14d', '#2447d6')],
    ['Neon Visor', head('visor', '#b6ff3a', '#231a4d')],
    ['Big Scrunchie', head('scrunchie', '#3fe0ff', '#ff3fa4')],
    ['Red Bandana', head('bandana', '#d81f3c', '#ffffff')],
    ['Purple Cap', head('cap', '#6a2ee0', '#ffe14d')],
    ['Grape Sweatband', head('sweatband', '#7a2fb5', '#ffe14d')],
    ['Lime Headband', head('band', '#b6ff3a', '#26203a')],
    ['Blue Headband', head('band', '#2447d6', '#ffffff')],
    ['Rainbow Sweatband', head('sweatband', '#ffe14d', '#ff3fa4')],
    ['Black Sweatband', head('sweatband', '#26203a', '#3fe0ff')],
    ['Teal Cap', head('cap', '#14d9c4', '#ffffff')],
    ['Cherry Cap', head('cap', '#d81f3c', '#ffffff')],
    ['Pink Visor', head('visor', '#ff3fa4', '#ffffff')],
    ['Pink Scrunchie', head('scrunchie', '#ff3fa4', '#ffe14d')],
    ['Blue Bandana', head('bandana', '#2447d6', '#ffffff')],
    ['Giant Bow', head('bow', '#ff3fa4', '#ffffff')],
    ['Lemon Bow', head('bow', '#ffe14d', '#ff6a3d')],
    ['Lilac Scrunchie', head('scrunchie', '#c9a8ff', '#ffffff')],
    ['Teal Bandana', head('bandana', '#14b8a6', '#ffe14d')],
    ['Black Cap', head('cap', '#26203a', '#ff3fa4')],
    ['Teal Bow', head('bow', '#14d9c4', '#ffffff')],
    ['Sky Visor', head('visor', '#7fc9ff', '#26203a')],
    ['Coral Headband', head('band', '#ff6f61', '#ffffff')],
    ['Mint Sweatband', head('sweatband', '#9ff0d0', '#7a2fb5')],
    ['Lemon Scrunchie', head('scrunchie', '#ffe14d', '#8a4dff')],
    ['Kiwi Cap', head('cap', '#7fd13b', '#26203a')],
  ]),
  glasses: list('glasses', [
    ['Mirror Shield', glasses('shield', '#ffffff', '#3fe0ff')],
    ['Sunset Shield', glasses('shield', '#231a4d', '#ff8a1e')],
    ['Gold Aviators', glasses('aviator', '#ffc21e', '#5a3a78')],
    ['Pink Squares', glasses('square', '#ff3fa4', '#231a4d')],
    ['Lemon Rounds', glasses('round', '#ffe14d', '#12806a')],
    ['Shutter Shades', glasses('shutter', '#ffffff', '#ff3d5a')],
    ['Lime Squares', glasses('square', '#b6ff3a', '#1f4fd8')],
    ['Violet Shield', glasses('shield', '#ff3fa4', '#8a4dff')],
    ['Black Shield', glasses('shield', '#26203a', '#4a5266')],
    ['Silver Aviators', glasses('aviator', '#cfd8ea', '#2447d6')],
    ['Red Squares', glasses('square', '#e8283c', '#26203a')],
    ['Teal Rounds', glasses('round', '#14d9c4', '#7a2fb5')],
    ['Black Shutters', glasses('shutter', '#26203a', '#cfe0ff')],
    ['Pink Shutters', glasses('shutter', '#ff3fa4', '#26203a')],
    ['Cherry Cat Eyes', glasses('cat', '#d81f3c', '#26203a')],
    ['White Cat Eyes', glasses('cat', '#ffffff', '#5a3a78')],
    ['Star Struck', glasses('star', '#ffe14d', '#ff3fa4')],
    ['Lemon Shield', glasses('shield', '#ffe14d', '#d6249f')],
    ['Violet Rounds', glasses('round', '#8a4dff', '#3fe0ff')],
    ['Teal Squares', glasses('square', '#14d9c4', '#26203a')],
    ['Rose Aviators', glasses('aviator', '#ff8fb8', '#7a2fb5')],
    ['Pink Cat Eyes', glasses('cat', '#ff3fa4', '#1f4fd8')],
    ['Disco Stars', glasses('star', '#3fe0ff', '#8a4dff')],
    ['Lime Shutters', glasses('shutter', '#b6ff3a', '#26203a')],
  ]),
  bike: list('bike', [
    ['Cherry Racer', bike('#ff3d5a', '#ffffff', '#ffe14d')],
    ['Teal Dream', bike('#14d9c4', '#ff3fa4', '#ffffff')],
    ['Lemon Rocket', bike('#ffe14d', '#26203a', '#26203a')],
    ['Chrome Classic', bike('#cfd8ea', '#d81f3c', '#7a4a24')],
    ['Purple Disc', bike('#8a4dff', '#ffe14d', '#ffffff', '#3fe0ff')],
    ['Neon Time Trial', bike('#b6ff3a', '#ff3fa4', '#26203a', '#ff3fa4')],
    ['Midnight Disc', bike('#26203a', '#3fe0ff', '#ff3fa4', '#6a6480')],
    ['Bubblegum Cruiser', bike('#ff7ac6', '#b8ffe4', '#b8ffe4')],
    ['Emerald Roadster', bike('#12a06a', '#ffffff', '#26203a')],
    ['Tangerine Flyer', bike('#ff8a1e', '#26203a', '#ffffff')],
    ['Cobalt Racer', bike('#2447d6', '#ffe14d', '#ffffff')],
    ['Snow Leopard', bike('#f4f0e8', '#26203a', '#ffb52e')],
    ['Ruby Disc', bike('#c4123f', '#ffffff', '#26203a', '#ffffff')],
    ['Golden Disc', bike('#ffc21e', '#26203a', '#26203a', '#ffc21e')],
    ['Aqua Aero', bike('#3fe0ff', '#ff3fa4', '#2447d6', '#2447d6')],
    ['Grape Express', bike('#7a2fb5', '#b6ff3a', '#b6ff3a')],
    ['Peach Tourer', bike('#ffc2a1', '#12806a', '#7a4a24')],
    ['Carbon Night', bike('#4a5266', '#ff3d5a', '#ff3d5a', '#26203a')],
    ['Lilac Breeze', bike('#c9a8ff', '#ffffff', '#7a2fb5')],
    ['Kiwi Sprinter', bike('#7fd13b', '#26203a', '#ffffff')],
    ['Flamingo Fixie', bike('#ff8fb8', '#12806a', '#ffffff')],
    ['Petrol Tourer', bike('#0f5e6e', '#ffc21e', '#7a4a24')],
    ['Raspberry Rocket', bike('#c2185b', '#3fe0ff', '#ffffff')],
    ['Wasp Aero', bike('#ffe14d', '#26203a', '#26203a', '#26203a')],
    ['Pearl Disc', bike('#e9e6f5', '#ff3fa4', '#ff3fa4', '#c9a8ff')],
    ['Pine Trailblazer', bike('#1d5c3a', '#ff8a1e', '#7a4a24')],
    ['Sunset Disc', bike('#ff6f61', '#ffe14d', '#26203a', '#ff8a1e')],
    ['Sky Cruiser', bike('#7fc9ff', '#ffffff', '#2447d6')],
  ]),
};

/** How many of each are there from the start. Everything else has to be won. */
export const FREE: Record<Slot, number> = {
  jersey: 3, shorts: 3, socks: 3, shoes: 3, warmers: 1, arms: 1, gloves: 1, head: 1, glasses: 1, bike: 1,
};

/** Everything that can be won. */
export const PRIZES: Item[] = SLOTS.flatMap((slot) => ITEMS[slot].slice(FREE[slot]) as Item[]);

/**
 * What a slot looks like with its thing taken off, for the things one can do without. These are
 * always there to choose and are never won.
 */
export const BARE: { [S in Slot]?: Item<S> } = {
  warmers: { id: 'warmers-no-leg-warmers', slot: 'warmers', name: 'No Leg Warmers', look: { color: '', ring: '' } },
  arms: { id: 'arms-no-arm-warmers', slot: 'arms', name: 'No Arm Warmers', look: { color: '', ring: '' } },
  gloves: { id: 'gloves-none', slot: 'gloves', name: 'No Gloves', look: { color: '' } },
  head: { id: 'head-none', slot: 'head', name: 'No Headgear', look: head('none', '', '') },
  glasses: { id: 'glasses-no-glasses', slot: 'glasses', name: 'No Glasses', look: glasses('none', '', '') },
};

export interface Wardrobe {
  /** Ids of the items won so far, oldest first. */
  won: string[];
  /** What is worn, by slot; a slot left out wears the starting item. */
  worn: Partial<Record<Slot, string>>;
}

export function parseWardrobe(value: unknown): Wardrobe {
  const data = (value && typeof value === 'object' ? value : {}) as Partial<Wardrobe>;
  const known = new Set(PRIZES.map((p) => p.id));
  const worn: Wardrobe['worn'] = {};
  for (const slot of SLOTS) {
    const id = data.worn?.[slot];
    if (ITEMS[slot].some((i) => i.id === id) || (id && BARE[slot]?.id === id)) worn[slot] = id;
  }
  return { won: Array.isArray(data.won) ? [...new Set(data.won.filter((id) => known.has(id)))] : [], worn };
}

/** What can be put on in this slot. */
export function owned(wardrobe: Wardrobe, slot: Slot, all: boolean = UNLOCK_ALL): Item[] {
  return (ITEMS[slot] as Item[]).filter((item, i) => i < FREE[slot] || all || wardrobe.won.includes(item.id));
}

/** What is on: the chosen thing if it is the rider's, else nothing where one can do without, else the first free one. */
export function wornItem<S extends Slot>(wardrobe: Wardrobe, slot: S, all: boolean = UNLOCK_ALL): Item<S> {
  const bare = BARE[slot] as Item<S> | undefined;
  const chosen = owned(wardrobe, slot, all).find((i) => i.id === wardrobe.worn[slot]) as Item<S> | undefined;
  return chosen ?? bare ?? ITEMS[slot][0];
}

export function lookOf(wardrobe: Wardrobe): Look {
  return Object.fromEntries(SLOTS.map((slot) => [slot, wornItem(wardrobe, slot).look])) as unknown as Look;
}

/** The same with some things only tried on, won or not. */
export const lookWith = (wardrobe: Wardrobe, tried: Partial<Record<Slot, string>>): Look => ({
  ...lookOf(wardrobe),
  ...Object.fromEntries(SLOTS.flatMap((slot) => {
    const item = (ITEMS[slot] as Item[]).find((i) => i.id === tried[slot]);
    return item ? [[slot, item.look]] : [];
  })),
});

export const DEFAULT_LOOK = lookOf({ won: [], worn: {} });

/** One item not yet won, every one of them equally likely; null once the locker is full. */
export function winItem(wardrobe: Wardrobe, random: () => number = Math.random): Item | null {
  const left = PRIZES.filter((p) => !wardrobe.won.includes(p.id));
  if (!left.length) return null;
  const item = left[Math.floor(random() * left.length)];
  wardrobe.won.push(item.id);
  return item;
}

/** The item a ride won, from the id saved with it; undefined if it won none. */
export const prizeById = (id: string | undefined): Item | undefined =>
  SLOTS.flatMap((slot) => ITEMS[slot] as Item[]).find((p) => p.id === id);

/** Something different in every slot, from what is there to wear. */
export function surprise(wardrobe: Wardrobe, random: () => number = Math.random, all: boolean = UNLOCK_ALL): void {
  for (const slot of SLOTS) {
    const choices = owned(wardrobe, slot, all);
    if (!choices.length) continue;
    const others = choices.filter((i) => i.id !== wornItem(wardrobe, slot, all).id);
    const pool = others.length ? others : choices;
    wardrobe.worn[slot] = pool[Math.floor(random() * pool.length)].id;
  }
}

/** A ride with no set end counts from this many seconds. */
export const OPEN_RIDE = 600;

/** Whether a ride was completed, and so wins something. */
export function completed(ride: { complete: boolean; open: boolean; elapsed: number; planned: number }): boolean {
  if (ride.complete) return true;
  if (ride.open) return ride.elapsed >= OPEN_RIDE;
  // Stopped just short of the end still counts.
  return ride.planned > 0 && ride.elapsed >= ride.planned * 0.8;
}
