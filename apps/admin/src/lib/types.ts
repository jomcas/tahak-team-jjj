// Rows of the Destination Pack tables, as the portal reads and writes them. Column names follow
// supabase/migrations; vocabulary follows CONTEXT.md.

export type LngLat = [longitude: number, latitude: number];

/** A GeoJSON LineString in WGS 84, coordinates as [longitude, latitude], jump-off first. */
export type LineString = { type: 'LineString'; coordinates: LngLat[] };

export const WAYPOINT_TYPES = ['jump_off', 'campsite', 'water', 'summit'] as const;
export type WaypointType = (typeof WAYPOINT_TYPES)[number];

export const WAYPOINT_TYPE_LABELS: Record<WaypointType, string> = {
  jump_off: 'Jump-off',
  campsite: 'Campsite',
  water: 'Water source',
  summit: 'Summit',
};

/** The reference passage topics the seeded content uses (content/batulao/README.md). */
export const PASSAGE_TOPICS = ['getting_there', 'registration', 'water', 'campsites', 'hazards'] as const;

export const PASSAGE_TOPIC_LABELS: Record<(typeof PASSAGE_TOPICS)[number], string> = {
  getting_there: 'Getting there and the Trails',
  registration: 'Registration, fees and guides',
  water: 'Water',
  campsites: 'Campsites',
  hazards: 'Hazards, weather and emergencies',
};

export const LANGUAGES = ['en', 'fil'] as const;
export type Language = (typeof LANGUAGES)[number];

export type DestinationRow = {
  id: string;
  name: string;
  region: string;
  summary_en: string;
  summary_fil: string;
  latitude: number;
  longitude: number;
  elevation_m: number | null;
  pack_version: number;
  map_path: string;
  map_bytes: number;
  is_placeholder: boolean;
  updated_at: string;
};

export type TrailRow = {
  id: string;
  destination_id: string;
  name: string;
  name_fil: string | null;
  distance_m: number;
  ascent_m?: number | null;
  descent_minutes?: number | null;
  geometry: LineString;
  updated_at?: string;
};

export type WaypointRow = {
  id: string;
  trail_id: string;
  type: WaypointType;
  name: string;
  name_fil: string | null;
  note: string | null;
  latitude: number;
  longitude: number;
  elevation_m: number | null;
  position: number;
  distance_m: number;
  updated_at?: string;
};

export type PassageRow = {
  id: string;
  destination_id: string;
  topic: string;
  language: Language;
  text: string;
  source: string;
  sources: unknown[] | null;
  as_of: string | null;
  updated_at?: string;
};

/** Everything in one Destination Pack, as the phone downloads it. */
export type PackContent = {
  destination: DestinationRow;
  trails: TrailRow[];
  waypoints: WaypointRow[];
  passages: PassageRow[];
};

export const MOUNTAIN_LEVELS = ['trail', 'facts', 'listed'] as const;
export type MountainLevel = (typeof MOUNTAIN_LEVELS)[number];

export const MOUNTAIN_STATUSES = ['not_confirmed', 'closed', 'unclear'] as const;
export type MountainStatus = (typeof MOUNTAIN_STATUSES)[number];

export const ISLAND_GROUPS = ['Luzon', 'Visayas', 'Mindanao'] as const;
export type IslandGroup = (typeof ISLAND_GROUPS)[number];

export type PublishedHikeFact = {
  title: string;
  url: string;
  date?: string | null;
  hours_to_summit?: string | null;
  days?: string | null;
  difficulty_of_9?: number | null;
  jump_off_text?: string | null;
};

/** One row in public.mountains (the searchable 2,882-mountain Philippine directory). */
export type MountainRow = {
  id: string;
  name: string;
  alt_names: string[];
  latitude: number | null;
  longitude: number | null;
  elevation_m: number | null;
  municipality: string | null;
  province: string | null;
  region: string | null;
  island_group: IslandGroup | null;
  level: MountainLevel;
  destination_id: string | null;
  status: MountainStatus;
  status_note: string | null;
  status_source: string | null;
  status_as_of: string | null;
  published: PublishedHikeFact[];
  sources: string[];
  updated_at?: string;
};

/** One verified, credited photo in public.mountain_photos / Storage 'mountain-photos'. */
export type MountainPhotoRow = {
  id: string;
  mountain_id: string;
  storage_path: string;
  caption: string | null;
  credit: string;
  license: string;
  source_url: string | null;
  position: number;
  is_cover: boolean;
  width: number | null;
  height: number | null;
  bytes: number | null;
  created_at: string;
  updated_at: string;
};
