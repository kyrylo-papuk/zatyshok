export type Dir = 'S' | 'W' | 'N' | 'E';
/** Where a thing lives: lying on the floor, standing on the floor, standing on other furniture, hanging on the wall or from the ceiling. */
export type Layer = 'rug' | 'floor' | 'top' | 'wall' | 'ceil';
export type Pose = 'stand' | 'walk' | 'sit' | 'floorsit' | 'sleep';
export type Status = 'idle' | 'study' | 'rest' | 'break' | 'sleep' | 'play';
/** A cat's coat: the four of the cat sheet, and four repainted from the white one (tools/build-atlas.py). */
export type Fur = 'orange' | 'white' | 'grey' | 'black' | 'brown' | 'cream' | 'smoky' | 'lilac';
/** One of the room's cats. An empty name shows the coat's own name ("Рудик"…). */
export interface Pet {
  id: string;
  fur: Fur;
  name: string;
}
export type LightMode = 'auto' | 'day' | 'evening' | 'night';
/** The weather outside the window: chosen, or 'auto' (it changes by itself, the same on every screen). */
export type Weather = 'auto' | 'clear' | 'rain' | 'snow';
/** A place away from home where friends meet; whoever opens it may rearrange it. */
export type Place = 'cafe' | 'cinema';
export const PLACE_IDS: readonly Place[] = ['cafe', 'cinema'];

/**
 * One piece of furniture or decor placed in a room. The room is seen from the side;
 * all positions are in room units (see ROOM_W / ROOM_H in catalog.ts).
 */
export interface PlacedItem {
  id: string;
  kind: string;
  /** Left edge. */
  x: number;
  /** Things that stand (floor, top) and rugs: the line they stand on. Wall and ceiling things: their top edge. */
  y: number;
  /** Mirrored left-to-right. */
  flip?: boolean;
  /** Which of the item's views is shown (a laptop can be turned four ways). */
  view?: number;
  /** Lamps and screens: switched on. */
  on?: boolean;
  /** Colour presets, see palette.ts. Missing = the item's default. */
  wood?: string;
  fabric?: string;
}

export interface RoomState {
  v: 2;
  wall: string;
  wallStyle: string;
  floor: string;
  /** Colour of the window frame. */
  window: string;
  /** 'none' or a fabric colour. */
  curtains: string;
  /** What is seen through the window (see views.ts); rooms saved before it existed show the city. */
  view?: string;
  /** Missing = 'auto'. */
  weather?: Weather;
  /** Set for a meeting place (the café, the cinema) instead of somebody's own room. */
  place?: Place;
  /** A voice call the owner invites the guests to (Discord, Google Meet…): sent along with the room, never saved in it. */
  voice?: string;
  pets: Pet[];
  items: PlacedItem[];
}

/** What one participant shares with the others about their avatar. */
export interface AvatarNet {
  nick: string;
  avatar: string;
  /** Feet position in room units. */
  x: number;
  y: number;
  dir: Dir;
  pose: Pose;
  /** Id of the seat or bed the avatar is using. */
  item?: string;
  seat?: number;
  status: Status;
  /** Focus timer end, ms since epoch. */
  until?: number;
  /** Time of the last cheer, ms since epoch. */
  emote?: number;
  /** Dancing: which of the dances (1…5). */
  dance?: number;
  /** When they took the seat or bed they are using, ms since epoch (two on one seat: the earlier one keeps it). */
  sat?: number;
  /** Last chat line, shown as a speech bubble. */
  say?: { t: string; at: number };
  /** What they like (ids from social/interests.ts), shown to the others in the room. */
  interests?: string[];
}
