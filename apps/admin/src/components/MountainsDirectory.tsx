// Searchable, filterable directory and editor for public.mountains (all 2,882 Philippine
// mountains). Team members can update metadata, access status, and published hike facts,
// or promote any mountain into a full Destination Pack with offline Trails and Waypoints.

import { useMemo, useState, type FormEvent } from 'react';
import { saveMountain } from '../lib/api';
import {
  ISLAND_GROUPS,
  MOUNTAIN_STATUSES,
  type LngLat,
  type MountainLevel,
  type MountainRow,
  type MountainStatus,
  type PublishedHikeFact,
} from '../lib/types';
import {
  mountainForm,
  slugify,
  validateMountain,
  type FieldErrors,
  type MountainForm,
} from '../lib/validate';
import { errorMessage, Field, Notice } from './Field';
import { PhotosPanel } from './PhotosPanel';
import { TrailMap } from './TrailMap';

const DEFAULT_CENTER: LngLat = [121.0, 14.6];
const PAGE_STEP = 100;

export function MountainsDirectory({
  mountains,
  photoCounts,
  onChanged,
  onOpenDestination,
  onPromote,
}: {
  mountains: MountainRow[] | null;
  photoCounts: Record<string, number>;
  onChanged: () => void;
  onOpenDestination: (destinationId: string) => void;
  onPromote: (mountain: MountainRow) => void;
}) {
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | MountainLevel>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MountainStatus>('all');
  const [photoFilter, setPhotoFilter] = useState<'all' | 'has' | 'none'>('all');
  const [limit, setLimit] = useState(PAGE_STEP);
  const [editing, setEditing] = useState<MountainRow | 'new' | null>(null);

  const filtered = useMemo(() => {
    if (!mountains) return [];
    const q = query.trim().toLowerCase();
    return mountains.filter((m) => {
      if (levelFilter !== 'all' && m.level !== levelFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      const photos = photoCounts[m.id] ?? 0;
      if (photoFilter === 'has' && photos === 0) return false;
      if (photoFilter === 'none' && photos > 0) return false;
      if (!q) return true;
      const hay = [m.name, ...m.alt_names, m.municipality ?? '', m.province ?? '', m.region ?? '', m.island_group ?? '']
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [mountains, photoCounts, query, levelFilter, statusFilter, photoFilter]);

  if (mountains === null) {
    return (
      <div className="card">
        <h2>Mountains Directory</h2>
        <Notice tone="caution">
          The <code>public.mountains</code> table is not on this database yet. Apply{' '}
          <code>supabase/migrations/20261225090000_mountains.sql</code> and{' '}
          <code>supabase/migrations/20261225100000_mountains_team_write.sql</code> first.
        </Notice>
      </div>
    );
  }

  if (editing) {
    const takenIds = new Set(editing === 'new' ? mountains.map((m) => m.id) : []);
    return (
      <MountainEditor
        key={editing === 'new' ? 'new' : editing.id}
        mountain={editing === 'new' ? null : editing}
        takenIds={takenIds}
        onBack={() => setEditing(null)}
        onSaved={(saved) => {
          setEditing(saved);
          onChanged();
        }}
        onOpenDestination={onOpenDestination}
        onPromote={onPromote}
      />
    );
  }

  const shown = filtered.slice(0, limit);

  return (
    <div className="card">
      <div className="actions" style={{ justifyContent: 'space-between', marginTop: 0, marginBottom: 12 }}>
        <div>
          <h2 style={{ marginBottom: 2 }}>Mountains Directory ({mountains.length.toLocaleString()})</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Edit access status, published hike facts, or promote any mountain to a full Destination Pack with GPX Trails.
          </p>
        </div>
        <button onClick={() => setEditing('new')}>New Mountain</button>
      </div>

      <div className="row" style={{ marginBottom: 12 }}>
        <Field label="Search name, alt name, province, region">
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE_STEP);
            }}
            placeholder="e.g. Banahaw, Alto Peak, Benguet…"
          />
        </Field>
        <Field label="Level">
          <select
            value={levelFilter}
            onChange={(e) => {
              setLevelFilter(e.target.value as 'all' | MountainLevel);
              setLimit(PAGE_STEP);
            }}
          >
            <option value="all">All levels</option>
            <option value="trail">Has Destination Pack (trail)</option>
            <option value="facts">Facts only (facts)</option>
            <option value="listed">Listed only (listed)</option>
          </select>
        </Field>
        <Field label="Access status">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | MountainStatus);
              setLimit(PAGE_STEP);
            }}
          >
            <option value="all">All statuses</option>
            <option value="closed">Reported closed</option>
            <option value="unclear">Unclear</option>
            <option value="not_confirmed">Not confirmed</option>
          </select>
        </Field>
        <Field label="Photos">
          <select
            value={photoFilter}
            onChange={(e) => {
              setPhotoFilter(e.target.value as 'all' | 'has' | 'none');
              setLimit(PAGE_STEP);
            }}
          >
            <option value="all">Any</option>
            <option value="has">Has photos</option>
            <option value="none">No photos yet</option>
          </select>
        </Field>
      </div>

      <p className="muted small">
        Showing {shown.length.toLocaleString()} of {filtered.length.toLocaleString()} matching mountains.
      </p>

      <table>
        <thead>
          <tr>
            <th>Mountain</th>
            <th>Place</th>
            <th>Elev</th>
            <th>Level</th>
            <th>Photos</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {shown.map((m) => {
            const photoCount = photoCounts[m.id] ?? 0;
            return (
              <tr key={m.id}>
                <td>
                  <strong>{m.name}</strong>
                  {m.alt_names.length > 0 ? (
                    <>
                      <br />
                      <span className="muted small">aka {m.alt_names.join(', ')}</span>
                    </>
                  ) : null}
                </td>
                <td>{[m.municipality, m.province].filter(Boolean).join(', ') || m.region || '—'}</td>
                <td>{m.elevation_m == null ? '—' : `${m.elevation_m} m`}</td>
                <td>
                  <span className={`chip ${m.level === 'trail' ? 'added' : m.level === 'facts' ? 'changed' : ''}`}>
                    {m.level}
                  </span>
                </td>
                <td>
                  {photoCount > 0 ? (
                    <span className="chip added">{photoCount}</span>
                  ) : (
                    <span className="muted small">—</span>
                  )}
                </td>
                <td>
                  {m.status === 'not_confirmed' ? (
                    <span className="muted small">not confirmed</span>
                  ) : (
                    <span className="chip removed">{m.status}</span>
                  )}
                </td>
                <td>
                  <div className="actions" style={{ marginTop: 0 }}>
                    <button className="quiet" onClick={() => setEditing(m)}>
                      Edit & Photos
                    </button>
                    {m.destination_id ? (
                      <button className="quiet" onClick={() => onOpenDestination(m.destination_id!)}>
                        Open Pack
                      </button>
                    ) : (
                      <button className="quiet" onClick={() => onPromote(m)}>
                        + Add Trail
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {filtered.length > shown.length ? (
        <div className="actions">
          <button className="secondary" onClick={() => setLimit((n) => n + PAGE_STEP)}>
            Show {Math.min(PAGE_STEP, filtered.length - shown.length)} more
          </button>
        </div>
      ) : null}
    </div>
  );
}

function MountainEditor({
  mountain,
  takenIds,
  onBack,
  onSaved,
  onOpenDestination,
  onPromote,
}: {
  mountain: MountainRow | null;
  takenIds: ReadonlySet<string>;
  onBack: () => void;
  onSaved: (saved: MountainRow) => void;
  onOpenDestination: (destinationId: string) => void;
  onPromote: (mountain: MountainRow) => void;
}) {
  const isNew = mountain === null;
  const [form, setForm] = useState<MountainForm>(() => mountainForm(mountain ?? undefined));
  const [published, setPublished] = useState<PublishedHikeFact[]>(() => mountain?.published ?? []);
  const [errors, setErrors] = useState<FieldErrors<MountainForm>>({});
  const [statusMsg, setStatusMsg] = useState<{ tone: 'ok' | 'caution'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof MountainForm) => (event: { target: { value: string } }) => {
    const next = { ...form, [key]: event.target.value };
    if (isNew && key === 'name' && (form.id === '' || form.id === slugify(form.name))) {
      next.id = slugify(event.target.value);
    }
    setForm(next);
  };

  const lat = Number(form.latitude);
  const lon = Number(form.longitude);
  const hasPos = form.latitude.trim() !== '' && form.longitude.trim() !== '' && Number.isFinite(lat + lon);
  const pos: LngLat | null = hasPos ? [lon, lat] : null;

  function addFact() {
    setPublished((prev) => [
      ...prev,
      { title: form.name || '', url: '', date: '', hours_to_summit: '', days: '', difficulty_of_9: null, jump_off_text: '' },
    ]);
  }

  function updateFact(index: number, patch: Partial<PublishedHikeFact>) {
    setPublished((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function removeFact(index: number) {
    setPublished((prev) => prev.filter((_, i) => i !== index));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const cleanedFacts = published
      .filter((f) => f.title.trim() && f.url.trim())
      .map((f) => ({
        title: f.title.trim(),
        url: f.url.trim(),
        date: f.date?.trim() || null,
        hours_to_summit: f.hours_to_summit?.trim() || null,
        days: f.days?.trim() || null,
        difficulty_of_9: typeof f.difficulty_of_9 === 'number' && Number.isFinite(f.difficulty_of_9) ? f.difficulty_of_9 : null,
        jump_off_text: f.jump_off_text?.trim() || null,
      }));
    const result = validateMountain(form, cleanedFacts, mountain?.destination_id ?? null, takenIds);
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const saved = await saveMountain(result.value, isNew);
      setStatusMsg({ tone: 'ok', text: `Saved (${saved.level}). Phones pick up the update on next Explore refresh.` });
      onSaved(saved);
    } catch (error) {
      setStatusMsg({ tone: 'caution', text: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save}>
      <div className="actions" style={{ justifyContent: 'space-between', marginTop: 0, marginBottom: 12 }}>
        <button type="button" className="secondary" onClick={onBack}>
          ← All Mountains
        </button>
        {mountain ? (
          mountain.destination_id ? (
            <button type="button" onClick={() => onOpenDestination(mountain.destination_id!)}>
              Open Destination Pack ({mountain.destination_id})
            </button>
          ) : (
            <button type="button" onClick={() => onPromote(mountain)}>
              Promote to Destination Pack (+ Offline Trail)
            </button>
          )
        ) : null}
      </div>

      <div className="card">
        <h2>{isNew ? 'New Mountain' : mountain.name}</h2>
        <div className="split">
          <div>
            <Field label="Name" error={errors.name}>
              <input value={form.name} onChange={set('name')} placeholder="Mount Apo" />
            </Field>
            <Field label="Id (cannot change later)" error={errors.id}>
              <input value={form.id} onChange={set('id')} disabled={!isNew} placeholder="apo" />
            </Field>
            <Field label="Alternate names (comma-separated)">
              <input value={form.alt_names} onChange={set('alt_names')} placeholder="Alto Peak" />
            </Field>
            <div className="row">
              <Field label="Municipality">
                <input value={form.municipality} onChange={set('municipality')} />
              </Field>
              <Field label="Province">
                <input value={form.province} onChange={set('province')} />
              </Field>
            </div>
            <div className="row">
              <Field label="Region">
                <input value={form.region} onChange={set('region')} />
              </Field>
              <Field label="Island group" error={errors.island_group}>
                <select value={form.island_group} onChange={set('island_group')}>
                  <option value="">—</option>
                  {ISLAND_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          <div>
            <div className="row">
              <Field label="Latitude" error={errors.latitude}>
                <input value={form.latitude} onChange={set('latitude')} inputMode="decimal" />
              </Field>
              <Field label="Longitude" error={errors.longitude}>
                <input value={form.longitude} onChange={set('longitude')} inputMode="decimal" />
              </Field>
              <Field label="Elevation (m)" error={errors.elevation_m}>
                <input value={form.elevation_m} onChange={set('elevation_m')} inputMode="numeric" />
              </Field>
            </div>
            <p className="muted small">Click the map to set or refine the peak’s coordinates.</p>
            <TrailMap
              center={pos ?? DEFAULT_CENTER}
              lines={[]}
              points={pos ? [{ id: 'mountain', position: pos, label: '▲', kind: 'summit', title: form.name }] : []}
              onClick={([clickLon, clickLat]) =>
                setForm((prev) => ({
                  ...prev,
                  latitude: clickLat.toFixed(6),
                  longitude: clickLon.toFixed(6),
                }))
              }
            />
          </div>
        </div>
      </div>

      <div className="card">
        <h3>Access Status</h3>
        <div className="row">
          <Field label="Status" error={errors.status}>
            <select value={form.status} onChange={set('status')}>
              {MOUNTAIN_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status as of (YYYY-MM or YYYY-MM-DD)" error={errors.status_as_of}>
            <input value={form.status_as_of} onChange={set('status_as_of')} placeholder="2026-04" />
          </Field>
        </div>
        <Field label="Status note (shown on Explore when closed or unclear)">
          <input value={form.status_note} onChange={set('status_note')} placeholder="DENR reported trail closed…" />
        </Field>
        <Field label="Status source URL">
          <input value={form.status_source} onChange={set('status_source')} placeholder="https://…" />
        </Field>
      </div>

      <div className="card">
        <div className="actions" style={{ justifyContent: 'space-between', marginTop: 0, marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Published Hike Facts</h3>
          <button type="button" className="secondary" onClick={addFact}>
            + Add Hike Fact
          </button>
        </div>
        {published.length === 0 ? (
          <p className="muted small">
            No published hike facts yet. Adding one promotes a <code>listed</code> mountain to <code>facts</code>.
          </p>
        ) : null}
        {published.map((fact, idx) => (
          <div
            key={idx}
            style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 12, marginBottom: 10 }}
          >
            <div className="row">
              <Field label="Title">
                <input value={fact.title} onChange={(e) => updateFact(idx, { title: e.target.value })} />
              </Field>
              <Field label="Date (YYYY-MM-DD)">
                <input value={fact.date ?? ''} onChange={(e) => updateFact(idx, { date: e.target.value })} />
              </Field>
            </div>
            <Field label="Source URL">
              <input value={fact.url} onChange={(e) => updateFact(idx, { url: e.target.value })} placeholder="https://…" />
            </Field>
            <Field label="Jump-off">
              <input
                value={fact.jump_off_text ?? ''}
                onChange={(e) => updateFact(idx, { jump_off_text: e.target.value })}
              />
            </Field>
            <div className="row">
              <Field label="Hours to summit">
                <input
                  value={fact.hours_to_summit ?? ''}
                  onChange={(e) => updateFact(idx, { hours_to_summit: e.target.value })}
                  placeholder="2-3"
                />
              </Field>
              <Field label="Days">
                <input
                  value={fact.days ?? ''}
                  onChange={(e) => updateFact(idx, { days: e.target.value })}
                  placeholder="1 or 2-3"
                />
              </Field>
              <Field label="Difficulty (1–9)">
                <input
                  value={fact.difficulty_of_9 == null ? '' : String(fact.difficulty_of_9)}
                  inputMode="numeric"
                  onChange={(e) => {
                    const n = e.target.value.trim() === '' ? null : Number(e.target.value);
                    updateFact(idx, { difficulty_of_9: n !== null && Number.isFinite(n) ? n : null });
                  }}
                  placeholder="4"
                />
              </Field>
            </div>
            <button type="button" className="quiet" onClick={() => removeFact(idx)}>
              Remove fact
            </button>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Attribution Sources</h3>
        <Field label="One URL per line">
          <textarea value={form.sources} onChange={set('sources')} style={{ minHeight: 72 }} />
        </Field>
        {statusMsg ? <Notice tone={statusMsg.tone}>{statusMsg.text}</Notice> : null}
        <div className="actions">
          <button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save Mountain'}
          </button>
          <button type="button" className="secondary" onClick={onBack} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>

      {mountain ? (
        <PhotosPanel
          mountainId={mountain.id}
          mountainName={mountain.name}
          onChanged={() => onSaved(mountain)}
        />
      ) : (
        <div className="card">
          <h3>Photo Gallery</h3>
          <p className="muted small">Save this mountain first to upload photos to its gallery.</p>
        </div>
      )}
    </form>
  );
}
