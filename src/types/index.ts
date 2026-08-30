
import { User } from '@supabase/supabase-js';

export type UserProfile = {
  id: string;
  username: string;
  role: 'DM' | 'Player';
  image_url?: string;
};

export type MapTypeEnum = 'world' | 'region' | 'city' | 'dungeon' | 'battlemap';

export type Map = {
  id: string;
  name: string;
  image_url: string;
  parent_map_id: string | null;
  is_visible: boolean;
  created_by: string;
  created_at: string;
  // New configuration fields
  grid_size?: number; // Size of grid cells in pixels (relative to image)
  pin_scale?: number; // Size of pins in pixels (relative to image)
  is_grid_visible?: boolean; // Whether to show grid overlay
  map_type?: MapTypeEnum; // New field for map classification
};

export type MapLabel = {
  id: string;
  map_id: string;
  text: string;
  x_coord: number;
  y_coord: number;
  font_size: number;
  color: string;
  is_visible: boolean;
  created_by: string;
  created_at: string;
  font_family?: string;
};

export type PinType = {
  id:string;
  name: string;
  emoji: string | null;
  color: string;
  created_by: string | null;
};

export type PinSectionType = 'text' | 'secret' | 'list' | 'statblock' | 'image' | 'inventory' | 'encounter' | 'split' | 'gallery' | 'timeline' | 'quote' | 'attribute_list' | 'map' | 'quests';

export type InventoryItem = {
    id: string; // unique ID within the inventory
    name: string;
    count: number;
    desc?: string;
    rarity?: string;
    is_magic?: boolean;
    cost?: string;
    category?: string;
};

export type QuestItem = {
  id: string;
  title: string;
  description: string;
  icon?: string;
  image_url?: string;
};

export type PinSection = {
  id: string; // Unique ID for React rendering
  type: PinSectionType;
  title: string;
  content: string; // Main text content or description
  list_items?: string[]; // For 'list' type
  stats?: { label: string; value: string }[]; // For 'statblock' or 'attribute_list' type
  image_url?: string; // For 'image' or 'split' type
  items?: InventoryItem[]; // For 'inventory' type
  json_data?: string; // For 'encounter' type
  gallery_images?: string[]; // For 'gallery' type
  timeline_items?: { date: string; content: string }[]; // For 'timeline' type
  quote_author?: string; // For 'quote' type
  linked_map_id?: string | null; // For 'map' type
  quests?: QuestItem[]; // For 'quests' type
  is_visible?: boolean; // New granular visibility toggle
};

export type PinData = {
  description: string;
  images: string[];
  sections: PinSection[];
  encounter_file?: {
    name: string;
    content: string;
  } | null;
};

export type Pin = {
  id: string;
  map_id: string;
  pin_type_id: string;
  wiki_page_id?: string | null; // Link to a wiki page
  x_coord: number;
  y_coord: number;
  title: string;
  data: PinData;
  linked_map_id: string | null;
  is_visible: boolean;
  created_by: string;
  created_at: string;
  pin_types: PinType | null; // For joined data
};

export type WikiPage = {
  id: string;
  title: string;
  type_id: string;
  parent_id: string | null;
  content: string;
  sections: PinSection[]; // Reuse PinSection for structured content
  header_image_url?: string; // Optional full-width background image
  is_visible: boolean;
  created_by: string;
  created_at: string;
  pin_types?: PinType | null; // Use PinType for joined data
};

export type CharacterRelationship = {
  targetId: string;
  type: string; // e.g., "Sibling", "Rival", "Ally"
  notes?: string;
};

export type Character = {
  id: string;
  name: string;
  role_details: {
    race: string;
    class: string;
    level: number;
    alignment: string;
  };
  backstory: string;
  gm_notes: string;
  image_url: string | null;
  is_npc: boolean;
  is_visible: boolean; // New visibility toggle
  current_pin_id: string | null;
  relationships: CharacterRelationship[];
  sheet_url?: string;     // External link
  character_json?: any;   // Stored JSON object
  created_by: string;
};

export type Comment = {
  id: string;
  pin_id: string | null;      // Now nullable
  character_id: string | null; // New field
  user_id: string;
  text: string;
  is_private: boolean;
  created_at: string;
  users: { username: string }; // For joined data
};

export type ClockEventDef = {
  id: string;
  at: number; // 1-based part number (filled value) at which the event triggers
  title: string;
  text: string;
};

export type Clock = {
  id: string;
  title: string;
  segments: number; // segments per pie
  clock_count: number; // number of pies
  filled: number; // total filled
  color?: string;
  is_visible: boolean;
  created_by: string;
  created_at: string;
  unit?: 'hour' | 'day'; // what this clock tracks in the world calendar
  events?: ClockEventDef[]; // events that fire when filled reaches specific parts
  last_synced_day?: number; // world day position last auto-synced to
  last_synced_hour?: number; // world hour position last auto-synced to
  auto_tracked?: boolean; // whether this clock auto-advances with the calendar
};

export type ClockEventTriggered = {
  clockId: string;
  clockTitle: string;
  part: number;
  title: string;
  text: string;
};

export type ClockEventNotification = ClockEventTriggered & {
  id: string;
};

export type SeasonDef = {
  name: string;
  days: number; // number of days this season lasts
};

export type MonthDef = {
  name: string;
  days: number; // number of days this month lasts
};

export type CampaignStart = {
  year: number; // 1-based absolute year the campaign begins in
  month: number; // 0-based month index into months[]
  day: number; // 0-based day within that month
  hour: number; // 0-based hour of day
};

export type DayPartDef = {
  name: string; // e.g. "Dawn", "Noon", "Night"
  start_hours: number[]; // 0-based start hour per season, aligned with seasons[] by index
};

export type WorldCalendar = {
  id: string;
  seasons: SeasonDef[]; // ordered list of seasons with their lengths
  months: MonthDef[]; // ordered list of months with their lengths (aligned to the same year total)
  day_names: string[]; // ordered list of weekday names (cycles)
  day_parts: DayPartDef[]; // ordered stages of the day, start hours can vary per season
  campaign_start: CampaignStart; // absolute date/time the campaign began
  hours_per_day: number; // custom hours in a day
  current_hour: number; // 0-based hours elapsed within the current campaign day cycle
  current_day: number; // 0-based total days elapsed in the campaign
  created_at?: string;
  updated_at?: string;
};

export type FactionRelationType = 'positive' | 'negative' | 'neutral';

export type FactionHistoryEntry = {
  eventId: string;
  realWorldTimestamp: string;
  inGameDate?: string;
  delta: number;
  description?: string;
  isDirectTrigger: boolean;
  catalystFactionId?: string | null;
};

export type Faction = {
  id: string;
  name: string;
  currentReputation: number;
  minScale: number;
  maxScale: number;
  historyLog: FactionHistoryEntry[];
  created_by?: string;
  created_at?: string;
};

export type FactionMatrix = {
  [factionIdA: string]: {
    [factionIdB: string]: {
      relation: FactionRelationType;
      weight: number;
    };
  };
};

export type AppUser = User & { profile: UserProfile };