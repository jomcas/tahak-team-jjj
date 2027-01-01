// One Destination Pack: its details, Trails, Waypoints, reference passages, Photos, and publishing.

import { useCallback, useEffect, useState } from 'react';
import { findMountainForDestination, loadPack } from '../lib/api';
import type { PackContent } from '../lib/types';
import { DestinationDetails } from './DestinationDetails';
import { errorMessage, Notice } from './Field';
import { PassagesPanel } from './PassagesPanel';
import { PhotosPanel } from './PhotosPanel';
import { PublishPanel } from './PublishPanel';
import { TrailsPanel } from './TrailsPanel';
import { WaypointsPanel } from './WaypointsPanel';

const TABS = ['Details', 'Trails', 'Waypoints', 'Reference passages', 'Photos', 'Publish'] as const;
type Tab = (typeof TABS)[number];

export function DestinationEditor({ destinationId, onChanged }: { destinationId: string; onChanged: () => void }) {
  const [pack, setPack] = useState<PackContent | null>(null);
  const [linkedMountain, setLinkedMountain] = useState<{ id: string; name: string } | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('Details');

  const reload = useCallback(async () => {
    try {
      const [loaded, mountain] = await Promise.all([
        loadPack(destinationId),
        findMountainForDestination(destinationId),
      ]);
      setPack(loaded);
      setLinkedMountain(mountain);
      setError(null);
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }, [destinationId]);

  useEffect(() => void reload(), [reload]);

  /** After a save: re-read the pack, and the Destination list if names or versions moved. */
  const saved = useCallback(() => {
    void reload();
    onChanged();
  }, [reload, onChanged]);

  if (error) return <Notice tone="caution">{error}</Notice>;
  if (!pack) return <p className="muted">Loading the Destination Pack…</p>;

  return (
    <>
      <h1>{pack.destination.name}</h1>
      <p className="muted">
        {pack.destination.region} · Destination Pack version {pack.destination.pack_version} ·{' '}
        {pack.trails.length} Trail{pack.trails.length === 1 ? '' : 's'} · {pack.waypoints.length} Waypoint
        {pack.waypoints.length === 1 ? '' : 's'} · {pack.passages.length} reference passage
        {pack.passages.length === 1 ? '' : 's'}
      </p>
      <div className="tabs" role="tablist">
        {TABS.map((name) => (
          <button key={name} role="tab" className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </div>
      {tab === 'Details' ? <DestinationDetails key={pack.destination.updated_at} destination={pack.destination} onSaved={saved} /> : null}
      {tab === 'Trails' ? <TrailsPanel pack={pack} onSaved={saved} /> : null}
      {tab === 'Waypoints' ? <WaypointsPanel pack={pack} onSaved={saved} /> : null}
      {tab === 'Reference passages' ? <PassagesPanel pack={pack} onSaved={saved} /> : null}
      {tab === 'Photos' ? (
        linkedMountain ? (
          <PhotosPanel
            mountainId={linkedMountain.id}
            mountainName={linkedMountain.name}
            onChanged={onChanged}
          />
        ) : (
          <div className="card">
            <h3>Photo Gallery</h3>
            <Notice tone="caution">
              No row in <code>public.mountains</code> is linked to Destination <code>{destinationId}</code> yet. Open the
              Mountains tab to link or add this mountain first.
            </Notice>
          </div>
        )
      ) : null}
      {tab === 'Publish' ? <PublishPanel pack={pack} onPublished={saved} /> : null}
    </>
  );
}
