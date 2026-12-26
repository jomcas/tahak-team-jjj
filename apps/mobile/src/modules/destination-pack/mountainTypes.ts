// Philippine mountains directory types (mirrors supabase/migrations/20261225090000_mountains.sql).
// Pure types with no runtime imports so plain Node tests can import them.

export type MountainLevel = 'trail' | 'facts' | 'listed';
export type MountainStatus = 'closed' | 'unclear' | 'not_confirmed';
export type IslandGroup = 'Luzon' | 'Visayas' | 'Mindanao';

export type PublishedHikeFact = {
  title: string;
  url: string;
  date: string | null;
  hoursToSummit: string | null;
  days: string | null;
  difficultyOf9: number | null;
  jumpOffText: string | null;
};

/** A Philippine mountain in Explore's searchable directory (2,882 rows once published). */
export type TrailPreview = Pick<
  import('./types').Trail,
  'id' | 'name' | 'nameFil' | 'distanceM' | 'ascentM' | 'descentMinutes'
> & {
  tripLength?: string | null;
  difficultyOf9?: number | null;
};
export type Mountain = {
  trails?: TrailPreview[];
  catalogDestination?: import('./types').Destination;
  researchedAt?: string;
  id: string;
  name: string;
  altNames: string[];
  latitude: number | null;
  longitude: number | null;
  elevationM: number | null;
  municipality: string | null;
  province: string | null;
  region: string | null;
  islandGroup: IslandGroup | null;
  /** 'trail' has a Destination Pack; 'facts' has published hike facts only; 'listed' is name & place only. */
  level: MountainLevel;
  /** Links to public.destinations.id when level === 'trail'. */
  destinationId: string | null;
  /** 'closed' or 'unclear' only when a source reports it; 'not_confirmed' never means open. */
  status: MountainStatus;
  statusNote: string | null;
  statusSource: string | null;
  statusAsOf: string | null;
  published: PublishedHikeFact[];
  sources: string[];
};
