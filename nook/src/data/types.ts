import type { HoursSpec } from '../hours/status';

export type Noise = 'silent' | 'quiet' | 'chatty' | 'lively';
export type Category = 'library' | 'room' | 'sensory' | 'social' | 'computers' | 'outdoor' | 'respite';
export type Food = 'none' | 'drinks' | 'yes' | 'unknown';
export type Tri = 'yes' | 'no' | 'unknown';
export type Access = 'everyone' | 'postgrad' | 'disability';

export interface Source {
  label: string;
  url: string;
}

export interface Space {
  id: string;
  name: string;
  /** Building id in Trinity's campus map database (src/data/buildings.json). */
  building: string;
  /** Override when the space is not at the building's map pin. */
  coords?: [number, number];
  /** Where inside the building, e.g. "Second floor". */
  where: string;
  campus: 'Main campus' | 'East end' | "St James's" | 'City centre';
  category: Category;
  noise: Noise;
  /** Group work / talking together is allowed. */
  group: boolean;
  food: Food;
  power: Tri;
  pcs?: boolean;
  bookable?: { url: string; label: string };
  access: Access;
  accessNote?: string;
  stepFree: Tri;
  stepFreeNote?: string;
  /** Short facts shown as bullet points. */
  features: string[];
  description: string;
  hours: HoursSpec;
  /** Page on the TCD Sense Map, when the space is listed there. */
  senseMap?: string;
  sources: Source[];
}

export const NOISE_LABEL: Record<Noise, string> = {
  silent: 'Silent',
  quiet: 'Quiet',
  chatty: 'Conversation OK',
  lively: 'Lively',
};

export const NOISE_HELP: Record<Noise, string> = {
  silent: 'Silent zone: no talking, silent phones and laptops, no noise from headphones, no group work.',
  quiet: 'Quiet zone: quiet conversations only, phones on silent.',
  chatty: 'Normal conversation is fine.',
  lively: 'A busy social space: expect chatter and movement.',
};

export const CATEGORY_LABEL: Record<Category, string> = {
  library: 'Library reading room',
  room: 'Bookable group room',
  sensory: 'Sensory / low-distraction',
  social: 'Social & common space',
  computers: 'Computer room',
  outdoor: 'Outdoors',
  respite: 'Rest & reset',
};

export const FOOD_LABEL: Record<Food, string> = {
  none: 'No food or drink',
  drinks: 'Cold drinks in no-spill containers only',
  yes: 'Food OK',
  unknown: 'Food rules not listed',
};
