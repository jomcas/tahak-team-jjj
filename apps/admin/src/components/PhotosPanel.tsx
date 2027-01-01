// Mountain Photo Gallery uploader and manager for the Admin Portal.
// Every photo is stored in the public 'mountain-photos' Storage bucket and indexed in
// public.mountain_photos with required photographer credit and license so mobile Explore
// cards and Mountain Detail views display real, properly attributed mountain photography.

import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  deleteMountainPhoto,
  listMountainPhotos,
  photoPublicUrl,
  reorderMountainPhotos,
  setCoverMountainPhoto,
  updateMountainPhoto,
  uploadMountainPhoto,
} from '../lib/api';
import type { MountainPhotoRow } from '../lib/types';
import { errorMessage, Field, Notice } from './Field';

const LICENSE_PRESETS = [
  'CC BY-SA 4.0, Wikimedia Commons',
  'CC BY 4.0, Wikimedia Commons',
  'CC0 1.0, Public Domain',
  'Tahak Team Original',
];

function readImageDimensions(file: File): Promise<{ width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth || null, height: img.naturalHeight || null });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: null, height: null });
    };
    img.src = objectUrl;
  });
}

function formatBytes(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function PhotosPanel({
  mountainId,
  mountainName,
  onChanged,
}: {
  mountainId: string;
  mountainName: string;
  onChanged?: () => void;
}) {
  const [photos, setPhotos] = useState<MountainPhotoRow[] | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'caution'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Upload form state
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [credit, setCredit] = useState('');
  const [license, setLicense] = useState<string>(LICENSE_PRESETS[0] ?? '');
  const [caption, setCaption] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [asCover, setAsCover] = useState(true);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editCredit, setEditCredit] = useState('');
  const [editLicense, setEditLicense] = useState('');
  const [editSourceUrl, setEditSourceUrl] = useState('');

  const reload = useCallback(async () => {
    try {
      const list = await listMountainPhotos(mountainId);
      setPhotos(list);
      setError(null);
      if (list && list.length > 0) {
        setAsCover(false);
      } else {
        setAsCover(true);
      }
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }, [mountainId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setPreviewUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  function pickFile(candidate: File | null) {
    if (!candidate) return;
    if (!['image/webp', 'image/jpeg', 'image/png'].includes(candidate.type)) {
      setNotice({ tone: 'caution', text: 'Use a WebP, JPEG, or PNG image.' });
      return;
    }
    if (candidate.size > 10 * 1024 * 1024) {
      setNotice({ tone: 'caution', text: 'Photo must be 10 MB or smaller.' });
      return;
    }
    setNotice(null);
    setFile(candidate);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0] ?? null;
    pickFile(dropped);
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setNotice({ tone: 'caution', text: 'Choose an image file to upload.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const dims = await readImageDimensions(file);
      await uploadMountainPhoto(mountainId, file, {
        caption,
        credit,
        license,
        sourceUrl,
        isCover: asCover || (photos?.length ?? 0) === 0,
        position: photos?.length ?? 0,
        width: dims.width,
        height: dims.height,
      });
      setFile(null);
      setCaption('');
      setSourceUrl('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setNotice({
        tone: 'ok',
        text: 'Photo uploaded. The mobile app picks it up on the next Explore refresh.',
      });
      await reload();
      onChanged?.();
    } catch (failure) {
      setNotice({ tone: 'caution', text: errorMessage(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function handleSetCover(photoId: string) {
    setBusy(true);
    setNotice(null);
    try {
      await setCoverMountainPhoto(mountainId, photoId);
      await reload();
      onChanged?.();
      setNotice({ tone: 'ok', text: 'Updated cover photo.' });
    } catch (failure) {
      setNotice({ tone: 'caution', text: errorMessage(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(index: number, delta: -1 | 1) {
    if (!photos) return;
    const target = index + delta;
    if (target < 0 || target >= photos.length) return;
    const next = [...photos];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    setBusy(true);
    setNotice(null);
    try {
      await reorderMountainPhotos(next.map((p) => p.id));
      await reload();
    } catch (failure) {
      setNotice({ tone: 'caution', text: errorMessage(failure) });
    } finally {
      setBusy(false);
    }
  }

  function startEdit(photo: MountainPhotoRow) {
    setEditingId(photo.id);
    setEditCaption(photo.caption ?? '');
    setEditCredit(photo.credit);
    setEditLicense(photo.license);
    setEditSourceUrl(photo.source_url ?? '');
  }

  async function saveEdit(photoId: string) {
    if (!editCredit.trim() || !editLicense.trim()) {
      setNotice({ tone: 'caution', text: 'Photographer credit and license are required.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await updateMountainPhoto(photoId, {
        caption: editCaption.trim() || null,
        credit: editCredit.trim(),
        license: editLicense.trim(),
        source_url: editSourceUrl.trim() || null,
      });
      setEditingId(null);
      await reload();
      setNotice({ tone: 'ok', text: 'Saved photo details.' });
    } catch (failure) {
      setNotice({ tone: 'caution', text: errorMessage(failure) });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(photo: MountainPhotoRow) {
    if (!window.confirm(`Delete this photo of ${mountainName}?`)) return;
    setBusy(true);
    setNotice(null);
    try {
      await deleteMountainPhoto(photo);
      await reload();
      onChanged?.();
      setNotice({ tone: 'ok', text: 'Photo deleted.' });
    } catch (failure) {
      setNotice({ tone: 'caution', text: errorMessage(failure) });
    } finally {
      setBusy(false);
    }
  }

  if (photos === undefined) {
    return (
      <div className="card">
        <h3>Photo Gallery</h3>
        <p className="muted">Loading photos…</p>
      </div>
    );
  }

  if (photos === null) {
    return (
      <div className="card">
        <h3>Photo Gallery</h3>
        <Notice tone="caution">
          The <code>public.mountain_photos</code> table is not on this database yet. Apply{' '}
          <code>supabase/migrations/20261228090000_mountain_photos.sql</code> first.
        </Notice>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="actions" style={{ justifyContent: 'space-between', marginTop: 0, marginBottom: 8 }}>
        <div>
          <h3 style={{ marginBottom: 2 }}>
            Photo Gallery ({photos.length})
          </h3>
          <p className="muted small" style={{ margin: 0 }}>
            Upload verified, credited photographs of {mountainName}. The cover photo appears in the mobile Explore gallery and all photos appear in Mountain Detail.
          </p>
        </div>
      </div>

      {error ? <Notice tone="caution">{error}</Notice> : null}
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      <div
        className={`photo-dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <div className="photo-upload-preview">
          {previewUrl ? <img src={previewUrl} alt="Upload preview" /> : null}
          <div style={{ flex: 1, minWidth: 260 }}>
            <Field label="Choose or drop a WebP, JPEG, or PNG photo (max 10 MB)">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/webp,image/jpeg,image/png"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
            </Field>
            <div className="row">
              <Field label="Photographer credit (required)">
                <input
                  value={credit}
                  onChange={(e) => setCredit(e.target.value)}
                  placeholder="e.g. MARKOFRANCO"
                />
              </Field>
              <Field label="License (required)">
                <input
                  value={license}
                  onChange={(e) => setLicense(e.target.value)}
                  placeholder="CC BY-SA 4.0, Wikimedia Commons"
                />
                <div className="preset-row">
                  {LICENSE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="preset-btn"
                      onClick={() => setLicense(preset)}
                    >
                      {preset.split(',')[0]}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            <div className="row">
              <Field label="Caption (optional)">
                <input
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder={`Scenic view of ${mountainName}`}
                />
              </Field>
              <Field label="Source URL (optional)">
                <input
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://commons.wikimedia.org/wiki/File:…"
                />
              </Field>
            </div>
            <div className="actions" style={{ justifyContent: 'space-between' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={asCover || photos.length === 0}
                  disabled={photos.length === 0}
                  onChange={(e) => setAsCover(e.target.checked)}
                  style={{ width: 'auto' }}
                />
                Use as cover photo in Explore
              </label>
              <button
                type="button"
                disabled={busy || !file || !credit.trim() || !license.trim()}
                onClick={(e) => void handleUpload(e)}
              >
                {busy ? 'Uploading…' : 'Upload Photo'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {photos.length === 0 ? (
        <p className="muted small">
          No photos uploaded yet. Until a verified photo is added, the app displays the mountain’s Copernicus topographic relief card.
        </p>
      ) : (
        <div className="photo-grid">
          {photos.map((photo, index) => {
            const isEditing = editingId === photo.id;
            return (
              <div key={photo.id} className="photo-card">
                <div className="photo-thumb-wrap">
                  <img
                    src={photoPublicUrl(photo.storage_path)}
                    alt={photo.caption || mountainName}
                    loading="lazy"
                  />
                  {photo.is_cover ? <span className="photo-cover-badge">Cover</span> : null}
                </div>
                <div className="photo-card-body">
                  {isEditing ? (
                    <>
                      <Field label="Caption">
                        <input value={editCaption} onChange={(e) => setEditCaption(e.target.value)} />
                      </Field>
                      <Field label="Credit">
                        <input value={editCredit} onChange={(e) => setEditCredit(e.target.value)} />
                      </Field>
                      <Field label="License">
                        <input value={editLicense} onChange={(e) => setEditLicense(e.target.value)} />
                      </Field>
                      <Field label="Source URL">
                        <input value={editSourceUrl} onChange={(e) => setEditSourceUrl(e.target.value)} />
                      </Field>
                      <div className="actions">
                        <button type="button" disabled={busy} onClick={() => void saveEdit(photo.id)}>
                          Save
                        </button>
                        <button type="button" className="secondary" onClick={() => setEditingId(null)}>
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      {photo.caption ? <strong style={{ fontSize: 14 }}>{photo.caption}</strong> : null}
                      <span className="muted small">
                        Photo: {photo.credit} · {photo.license}
                      </span>
                      <span className="muted small">
                        {[
                          photo.width && photo.height ? `${photo.width}×${photo.height}` : '',
                          formatBytes(photo.bytes),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        {photo.source_url ? (
                          <>
                            {' · '}
                            <a href={photo.source_url} target="_blank" rel="noreferrer">
                              Source
                            </a>
                          </>
                        ) : null}
                      </span>
                      <div className="actions" style={{ marginTop: 'auto', paddingTop: 6 }}>
                        {!photo.is_cover ? (
                          <button
                            type="button"
                            className="secondary"
                            style={{ padding: '4px 10px', fontSize: 13 }}
                            disabled={busy}
                            onClick={() => void handleSetCover(photo.id)}
                          >
                            Set cover
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="quiet"
                          disabled={busy || index === 0}
                          onClick={() => void handleMove(index, -1)}
                          title="Move earlier"
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          className="quiet"
                          disabled={busy || index === photos.length - 1}
                          onClick={() => void handleMove(index, 1)}
                          title="Move later"
                        >
                          →
                        </button>
                        <button
                          type="button"
                          className="quiet"
                          disabled={busy}
                          onClick={() => startEdit(photo)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="quiet"
                          disabled={busy}
                          onClick={() => void handleDelete(photo)}
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
