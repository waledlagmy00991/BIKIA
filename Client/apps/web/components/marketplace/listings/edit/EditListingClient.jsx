'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import FlairButton from '@bikia/ui/FlairButton';
import { getMyListing, saveDraftListing, updateListing } from '@/api/listings';
import { ensureAccessToken } from '@/api/client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { DIRS } from '@bikia/i18n/config';
import {
  IMAGE_TYPES,
  LIMITS,
  MATERIAL_CONDITIONS,
  UNIT_GROUPS,
  VIDEO_TYPES,
  cleanNumber,
  unitLabel,
} from '@/lib/listings/create';
import mk from '../listings.module.css';
import { Field, Select, TextArea, TextInput } from '../create/CreateFields';
import s from '../create/CreateListing.module.css';
import { FormSkeleton } from '@/components/shared/Skeletons';

const SHIPPING_MAP = {
  seller: 'SELLER',
  buyer: 'BUYER',
  platform: 'PLATFORM',
  any: 'ANY',
};

const REVERSE_SHIPPING_MAP = {
  SELLER: 'seller',
  BUYER: 'buyer',
  PLATFORM: 'platform',
  ANY: 'platform',
};

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12 5 5 9-10" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function toInitialState(listing) {
  const specs = listing?.specifications && typeof listing.specifications === 'object' ? listing.specifications : {};
  const shipRaw = String(listing?.shippingResponsibility ?? 'seller').toUpperCase();
  const unit = String(listing?.unit ?? 'kg');
  return {
    title: String(listing?.title ?? ''),
    description: String(listing?.description ?? ''),
    condition: String(listing?.condition ?? 'used').toLowerCase(),
    totalQuantity: String(listing?.totalQuantity ?? listing?.availableQuantity ?? listing?.quantity ?? ''),
    minimumOrderQuantity:
      listing?.minimumOrderQuantity != null ? String(listing.minimumOrderQuantity) : '',
    unit,
    price: String(listing?.price ?? ''),
    governorate: String(listing?.governorate ?? listing?.country ?? ''),
    city: String(listing?.city ?? ''),
    fullAddress: String(listing?.fullAddress ?? ''),
    shippingResponsibility: REVERSE_SHIPPING_MAP[shipRaw] ?? 'seller',
    storageRequirements: String(listing?.storageRequirements ?? ''),
    defects: String(listing?.defects ?? ''),
    negotiable: specs.negotiable === true ? 'yes' : 'no',
    shippingIncluded: specs.shippingIncluded === true ? 'yes' : 'no',
    quantityNotes: String(specs.quantityNotes ?? ''),
    customCategory: String(specs.customCategory ?? ''),
  };
}

function buildDraftBody(form, isDynamic) {
  const specifications = {
    negotiable: form.negotiable === 'yes',
    shippingIncluded: form.shippingIncluded === 'yes',
    ...(form.quantityNotes.trim() ? { quantityNotes: form.quantityNotes.trim() } : {}),
    ...(form.customCategory ? { customCategory: form.customCategory } : {}),
  };
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    condition: form.condition,
    unit: form.unit,
    governorate: form.governorate.trim(),
    city: form.city.trim(),
    fullAddress: form.fullAddress.trim(),
    storageRequirements: form.storageRequirements.trim(),
    defects: form.defects.trim(),
    shippingResponsibility: SHIPPING_MAP[form.shippingResponsibility] ?? 'SELLER',
    specifications,
    ...(form.price.trim() ? { price: form.price.trim() } : {}),
    ...(form.totalQuantity.trim() ? { totalQuantity: form.totalQuantity.trim() } : {}),
    ...(isDynamic && form.minimumOrderQuantity.trim()
      ? { minimumOrderQuantity: form.minimumOrderQuantity.trim() }
      : {}),
  };
}

function validateForm(form, isDynamic, mediaState, t) {
  const errors = {};
  const title = form.title.trim();
  const words = title.split(/\s+/).filter(Boolean).length;
  if (!title) errors.title = t('listings.new.err.required');
  else if (words < LIMITS.titleMin || words > LIMITS.titleMax) {
    errors.title = t('listings.new.err.title')
      .replace('{min}', LIMITS.titleMin)
      .replace('{max}', LIMITS.titleMax);
  }
  const desc = form.description.trim();
  if (!desc) errors.description = t('listings.new.err.required');
  else if (desc.length < LIMITS.descriptionMin || desc.length > LIMITS.descriptionMax) {
    errors.description = t('listings.new.err.description')
      .replace('{min}', LIMITS.descriptionMin)
      .replace('{max}', LIMITS.descriptionMax);
  }
  const qty = Number(form.totalQuantity);
  if (!form.totalQuantity.trim() || !Number.isFinite(qty) || qty <= 0) {
    errors.totalQuantity = t('listings.new.err.number');
  }
  if (isDynamic) {
    const minQty = Number(form.minimumOrderQuantity);
    if (!form.minimumOrderQuantity.trim() || !Number.isFinite(minQty) || minQty <= 0) {
      errors.minimumOrderQuantity = t('listings.new.err.number');
    } else if (Number.isFinite(qty) && minQty > qty) {
      errors.minimumOrderQuantity = t('listings.new.err.minOverTotal');
    }
  }
  const price = Number(form.price);
  if (!form.price.trim() || !Number.isFinite(price) || price <= 0) {
    errors.price = t('listings.new.err.number');
  }
  if (!form.governorate.trim()) errors.governorate = t('listings.new.err.required');
  if (!form.city.trim()) errors.city = t('listings.new.err.required');
  if (!form.fullAddress.trim()) errors.fullAddress = t('listings.new.err.required');
  if (mediaState.imagesChanged && (mediaState.finalImages < LIMITS.imagesMin || mediaState.finalImages > LIMITS.imagesMax)) {
    errors.images = t('listings.new.err.imagesMin').replace('{min}', LIMITS.imagesMin);
  }
  if (mediaState.videosChanged && (mediaState.finalVideos < LIMITS.videosMin || mediaState.finalVideos > LIMITS.videosMax)) {
    errors.videos = t('listings.new.err.videoRequired');
  }
  return errors;
}

export default function EditListingClient({ listingId }) {
  const router = useRouter();
  const { lang, t } = usePreferences();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [listing, setListing] = useState(null);
  const [form, setForm] = useState(null);
  const [initial, setInitial] = useState(null);
  const [removedMediaIds, setRemovedMediaIds] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [newVideos, setNewVideos] = useState([]);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [isDraft, setIsDraft] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const draftConvertedRef = useRef(false);
  const mediaUrlsRef = useRef([]);

  useEffect(() => () => {
    mediaUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    let alive = true;
    ensureAccessToken().then(async (token) => {
      if (!alive) return;
      if (!token) {
        router.replace(`/login?next=${encodeURIComponent(`/listings/${listingId}/edit`)}`);
        return;
      }
      setLoading(true);
      setLoadError('');
      try {
        const res = await getMyListing(listingId);
        const item = res?.data;
        if (!alive) return;
        if (!item) {
          setLoadError(t('listings.edit.loadError'));
          return;
        }
        const seed = toInitialState(item);
        setListing(item);
        setForm(seed);
        setInitial(seed);
        if (String(item.status) === 'DRAFT') {
          setIsDraft(true);
        } else if (!draftConvertedRef.current) {
          draftConvertedRef.current = true;
          saveDraftListing(listingId, {})
            .then(() => {
              if (alive) setIsDraft(true);
            })
            .catch(() => {});
        }
      } catch (err) {
        if (!alive) return;
        setLoadError(err?.status === 403 ? t('listings.edit.notAllowed') : err?.message || t('listings.edit.loadError'));
      } finally {
        if (alive) setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [listingId, router, t]);

  const setField = useCallback((key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setBanner('');
  }, []);

  const existingMedia = useMemo(() => {
    const all = Array.isArray(listing?.media) ? listing.media : [];
    return all.filter((item) => !removedMediaIds.includes(item.id));
  }, [listing, removedMediaIds]);

  const existingImages = useMemo(
    () => existingMedia.filter((item) => String(item.type).toUpperCase() === 'IMAGE'),
    [existingMedia],
  );

  const existingVideos = useMemo(
    () => existingMedia.filter((item) => String(item.type).toUpperCase() === 'VIDEO'),
    [existingMedia],
  );

  const allImagesCount = existingImages.length + newImages.length;
  const allVideosCount = existingVideos.length + newVideos.length;
  const isDynamic = String(listing?.type ?? '').toLowerCase() === 'dynamic';

  const onPickImages = (event) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const valid = files.filter((file) => IMAGE_TYPES.includes(file.type) && file.size <= LIMITS.imageBytes);
    const slots = Math.max(0, LIMITS.imagesMax - allImagesCount);
    const picked = valid.slice(0, slots).map((file) => {
      const url = URL.createObjectURL(file);
      mediaUrlsRef.current.push(url);
      return { id: `${file.name}-${Date.now()}-${Math.random()}`, file, url };
    });
    if (picked.length) {
      setNewImages((prev) => [...prev, ...picked]);
      setErrors((prev) => ({ ...prev, images: undefined }));
      setBanner('');
    }
  };

  const onPickVideos = (event) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const valid = files.filter((file) => VIDEO_TYPES.includes(file.type) && file.size <= LIMITS.videoBytes);
    const slots = Math.max(0, LIMITS.videosMax - allVideosCount);
    const picked = valid.slice(0, slots).map((file) => {
      const url = URL.createObjectURL(file);
      mediaUrlsRef.current.push(url);
      return { id: `${file.name}-${Date.now()}-${Math.random()}`, file, url };
    });
    if (picked.length) {
      setNewVideos((prev) => [...prev, ...picked]);
      setErrors((prev) => ({ ...prev, videos: undefined }));
      setBanner('');
    }
  };

  const removeNewImage = (id) => {
    setNewImages((prev) => prev.filter((item) => item.id !== id));
  };

  const removeNewVideo = (id) => {
    setNewVideos((prev) => prev.filter((item) => item.id !== id));
  };

  const markExistingRemoved = (id) => {
    setRemovedMediaIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setBanner('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || !form || !initial) return;
    const origAll = Array.isArray(listing?.media) ? listing.media : [];
    const removedImg = origAll.some((m) => removedMediaIds.includes(m.id) && m.type === 'IMAGE');
    const removedVid = origAll.some((m) => removedMediaIds.includes(m.id) && m.type === 'VIDEO');
    const foundErrors = validateForm(
      form,
      isDynamic,
      {
        imagesChanged: newImages.length > 0 || removedImg,
        videosChanged: newVideos.length > 0 || removedVid,
        finalImages: allImagesCount,
        finalVideos: allVideosCount,
      },
      t,
    );
    if (Object.keys(foundErrors).length) {
      setErrors(foundErrors);
      setBanner(t('listings.new.err.fix'));
      return;
    }

    const fd = new FormData();
    let changed = false;
    const simpleFields = [
      'title',
      'description',
      'condition',
      'unit',
      'governorate',
      'city',
      'fullAddress',
    ];
    simpleFields.forEach((key) => {
      if (form[key].trim() !== initial[key].trim()) {
        fd.append(key, form[key].trim());
        changed = true;
      }
    });
    const nullableFields = ['storageRequirements', 'defects'];
    nullableFields.forEach((key) => {
      if (form[key].trim() !== initial[key].trim()) {
        fd.append(key, form[key].trim() ? form[key].trim() : '');
        changed = true;
      }
    });
    if (Number(form.price) !== Number(initial.price)) {
      fd.append('price', form.price.trim());
      changed = true;
    }
    if (Number(form.totalQuantity) !== Number(initial.totalQuantity)) {
      fd.append('totalQuantity', form.totalQuantity.trim());
      changed = true;
    }
    if (isDynamic && Number(form.minimumOrderQuantity) !== Number(initial.minimumOrderQuantity)) {
      fd.append('minimumOrderQuantity', form.minimumOrderQuantity.trim());
      changed = true;
    }
    const nextShip = SHIPPING_MAP[form.shippingResponsibility] ?? 'SELLER';
    const prevShip = SHIPPING_MAP[initial.shippingResponsibility] ?? 'SELLER';
    if (nextShip !== prevShip) {
      fd.append('shippingResponsibility', nextShip);
      changed = true;
    }
    const specsChanged =
      form.negotiable !== initial.negotiable ||
      form.shippingIncluded !== initial.shippingIncluded ||
      form.quantityNotes.trim() !== initial.quantityNotes.trim();
    if (specsChanged) {
      const specsPayload = {
        negotiable: form.negotiable === 'yes',
        shippingIncluded: form.shippingIncluded === 'yes',
        ...(form.quantityNotes.trim() ? { quantityNotes: form.quantityNotes.trim() } : {}),
        ...(form.customCategory ? { customCategory: form.customCategory } : {}),
      };
      fd.append('specifications', JSON.stringify(specsPayload));
      changed = true;
    }
    if (removedMediaIds.length) {
      fd.append('mediaToDelete', JSON.stringify(removedMediaIds));
      changed = true;
    }
    if (newImages.length) {
      newImages.forEach((item) => fd.append('images', item.file));
      changed = true;
    }
    if (newVideos.length) {
      newVideos.forEach((item) => fd.append('videos', item.file));
      changed = true;
    }

    if (!changed) {
      setBanner(t('listings.edit.noChanges'));
      return;
    }

    setSaving(true);
    setBanner('');
    try {
      await updateListing(listingId, fd);
      setSaved(true);
    } catch (err) {
      setBanner(err?.message || t('listings.new.err.submit'));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    if (leaving || !form) return;
    setLeaving(true);
    setBanner('');
    try {
      await saveDraftListing(listingId, buildDraftBody(form, isDynamic));
      router.push('/dashboard?section=listings');
    } catch (err) {
      setBanner(err?.message || t('listings.new.err.submit'));
      setLeaving(false);
    }
  };

  if (loading) {
    return (
      <main className={mk.page}>
        <div className={s.wizard} dir={DIRS[lang]} lang={lang}>
          <div className={s.card}>
            <FormSkeleton fields={6} />
          </div>
        </div>
      </main>
    );
  }

  if (loadError || !form) {
    return (
      <main className={mk.page}>
        <div className={s.wizard} dir={DIRS[lang]} lang={lang}>
          <div className={s.card} role="alert">
            <p className={s.banner}>{loadError || t('listings.edit.loadError')}</p>
            <div className={s.actions}>
              <FlairButton href="/dashboard?section=listings" className={s.back}>
                {t('listings.edit.backToDashboard')}
              </FlairButton>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={mk.page}>
      <div className={s.wizard} dir={DIRS[lang]} lang={lang}>
        <h1 className={mk.title}>{t('listings.edit.title')}</h1>
        <p className={mk.sub}>{t('listings.edit.sub')}</p>

        {saved ? (
          <section className={`${s.card} ${s.success}`} role="status">
            <span className={s.successIcon}>
              <CheckIcon />
            </span>
            <h2>{t('listings.edit.successTitle')}</h2>
            <p>{t('listings.edit.successMsg')}</p>
            <p className={s.badgeRow}>
              <span>{t('listings.new.status.label')}</span>
              <b className={s.badge}>{t('listings.new.status.pending')}</b>
            </p>
            <div className={s.actions}>
              <FlairButton href="/dashboard?section=listings" className={s.primary}>
                {t('listings.edit.backToDashboard')}
              </FlairButton>
            </div>
          </section>
        ) : (
          <form className={s.card} onSubmit={handleSubmit} noValidate>
            <p className={s.banner}>{t('listings.edit.reviewNotice')}</p>
            {isDraft && <p className={s.draftNote}>{t('listings.edit.draftNotice')}</p>}
            {banner && <p className={s.banner} role="alert">{banner}</p>}

            <div className={s.grid2}>
              <Field id="edit-title" label={t('listings.new.f.title')} error={errors.title} full>
                <TextInput id="edit-title" value={form.title} onChange={(v) => setField('title', v)} error={errors.title} maxLength={150} />
              </Field>

              <Field id="edit-desc" label={t('listings.new.f.specification')} error={errors.description} full>
                <TextArea id="edit-desc" value={form.description} onChange={(v) => setField('description', v)} error={errors.description} maxLength={LIMITS.descriptionMax} />
              </Field>

              <Field id="edit-cond" label={t('listings.new.f.condition')}>
                <Select id="edit-cond" value={form.condition} onChange={(v) => setField('condition', v)}>
                  {MATERIAL_CONDITIONS.map((c) => (
                    <option key={c} value={c}>{t(`listings.cond.${c}`)}</option>
                  ))}
                </Select>
              </Field>

              <Field id="edit-price" label={t('listings.new.f.price')} error={errors.price}>
                <TextInput id="edit-price" value={form.price} inputMode="decimal" onChange={(v) => setField('price', cleanNumber(v))} error={errors.price} />
              </Field>

              <Field id="edit-qty" label={t('listings.new.f.availableQty')} error={errors.totalQuantity}>
                <TextInput id="edit-qty" value={form.totalQuantity} inputMode="decimal" onChange={(v) => setField('totalQuantity', cleanNumber(v))} error={errors.totalQuantity} />
              </Field>

              {isDynamic && (
                <Field id="edit-min-qty" label={t('listings.new.f.minQty')} error={errors.minimumOrderQuantity}>
                  <TextInput id="edit-min-qty" value={form.minimumOrderQuantity} inputMode="decimal" onChange={(v) => setField('minimumOrderQuantity', cleanNumber(v))} error={errors.minimumOrderQuantity} />
                </Field>
              )}

              <Field id="edit-unit" label={t('listings.new.f.unit')}>
                <Select id="edit-unit" value={form.unit} onChange={(v) => setField('unit', v)}>
                  {UNIT_GROUPS.map((group) => (
                    <optgroup key={group.id} label={t(`listings.new.unitGroup.${group.id}`)}>
                      {group.units.map((u) => (
                        <option key={u.symbol} value={u.symbol}>{unitLabel(u.symbol, lang)}</option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              </Field>

              <Field id="edit-ship-resp" label={t('listings.new.f.shippingResponsibility')}>
                <Select id="edit-ship-resp" value={form.shippingResponsibility} onChange={(v) => setField('shippingResponsibility', v)}>
                  <option value="seller">{t('listings.new.ship.seller')}</option>
                  <option value="buyer">{t('listings.new.ship.buyer')}</option>
                  <option value="platform">{t('listings.new.ship.platform')}</option>
                </Select>
              </Field>

              <Field id="edit-gov" label={t('listings.new.f.country')} error={errors.governorate}>
                <TextInput id="edit-gov" value={form.governorate} onChange={(v) => setField('governorate', v)} error={errors.governorate} />
              </Field>

              <Field id="edit-city" label={t('listings.new.f.city')} error={errors.city}>
                <TextInput id="edit-city" value={form.city} onChange={(v) => setField('city', v)} error={errors.city} />
              </Field>

              <Field id="edit-address" label={t('listings.edit.fullAddress')} error={errors.fullAddress} full>
                <TextInput id="edit-address" value={form.fullAddress} onChange={(v) => setField('fullAddress', v)} error={errors.fullAddress} maxLength={LIMITS.addressMax} />
              </Field>

              <Field id="edit-notes" label={t('listings.new.f.notes')} full>
                <TextArea id="edit-notes" value={form.quantityNotes} onChange={(v) => setField('quantityNotes', v)} maxLength={LIMITS.notesMax} />
              </Field>

              <div className={`${s.media} ${s.full}`}>
                <span className={s.mediaLabel}>{t('listings.edit.existingImages')}</span>
                <ul className={s.thumbs}>
                  {existingImages.map((img) => (
                    <li key={img.id} className={s.thumb}>
                      <img src={img.url} alt="" />
                      <button type="button" className={s.remove} aria-label={t('listings.new.remove')} onClick={() => markExistingRemoved(img.id)}>
                        <CloseIcon />
                      </button>
                    </li>
                  ))}
                  {newImages.map((img) => (
                    <li key={img.id} className={s.thumb}>
                      <img src={img.url} alt="" />
                      <button type="button" className={s.remove} aria-label={t('listings.new.remove')} onClick={() => removeNewImage(img.id)}>
                        <CloseIcon />
                      </button>
                    </li>
                  ))}
                </ul>
                {errors.images && <p className={s.err} role="alert">{errors.images}</p>}
                {allImagesCount < LIMITS.imagesMax && (
                  <label className={s.drop}>
                    <span>{t('listings.edit.addImages')}</span>
                    <small>{t('listings.new.drop.count').replace('{n}', allImagesCount).replace('{max}', LIMITS.imagesMax)}</small>
                    <input type="file" accept={IMAGE_TYPES.join(',')} multiple className={s.fileInput} onChange={onPickImages} />
                  </label>
                )}
              </div>

              <div className={`${s.media} ${s.full}`}>
                <span className={s.mediaLabel}>{t('listings.edit.existingVideos')}</span>
                {existingVideos.map((vid) => (
                  <div key={vid.id} className={s.videoBox}>
                    <video src={vid.url} controls preload="metadata" />
                    <div className={s.videoMeta}>
                      <button type="button" className={s.linkBtn} onClick={() => markExistingRemoved(vid.id)}>
                        {t('listings.new.remove')}
                      </button>
                    </div>
                  </div>
                ))}
                {newVideos.map((vid) => (
                  <div key={vid.id} className={s.videoBox}>
                    <video src={vid.url} controls preload="metadata" />
                    <div className={s.videoMeta}>
                      <button type="button" className={s.linkBtn} onClick={() => removeNewVideo(vid.id)}>
                        {t('listings.new.remove')}
                      </button>
                    </div>
                  </div>
                ))}
                {errors.videos && <p className={s.err} role="alert">{errors.videos}</p>}
                {allVideosCount < LIMITS.videosMax && (
                  <label className={s.drop}>
                    <span>{t('listings.edit.addVideos')}</span>
                    <small>{t('listings.new.drop.count').replace('{n}', allVideosCount).replace('{max}', LIMITS.videosMax)}</small>
                    <input type="file" accept={VIDEO_TYPES.join(',')} multiple className={s.fileInput} onChange={onPickVideos} />
                  </label>
                )}
              </div>
            </div>

            <div className={s.actions}>
              <button type="button" className={s.draft} onClick={handleCancel} disabled={leaving || saving}>
                {leaving ? t('listings.new.savingDraft') : t('listings.edit.saveDraftExit')}
              </button>
              <FlairButton type="submit" className={s.primary} disabled={saving || leaving}>
                {saving ? t('listings.edit.saving') : t('listings.edit.save')}
              </FlairButton>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
