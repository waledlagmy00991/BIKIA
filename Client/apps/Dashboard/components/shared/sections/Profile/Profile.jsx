import { useEffect, useRef, useState } from 'react';
import {
  PROFILE_EVENT,
  fileToAvatarDataUrl,
  readProfileUpdate,
  reloadProfileUpdate,
  writeProfileUpdate,
} from '../../../../../web/lib/profile-update';
import RoleBadge from '../../RoleBadge/RoleBadge';
import '../../Header/Header.css';

const PROFILE_FIELDS = [
  ['username', 'dash.seller.username'],
  ['name', 'dash.profile.fullName'],
  ['email', 'dash.profile.email'],
  ['phone', 'dash.profile.phone'],
];

export function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '—';
}

function profileValues(profile) {
  return {
    username: profile?.username ?? '',
    name: profile?.name ?? profile?.fullName ?? '',
    email: profile?.email ?? '',
    phone: profile?.phone ?? '',
  };
}

function applyStoredProfile(stored, setValues, setPhotoSrc) {
  setValues((current) => ({
    ...current,
    ...(stored.name ? { name: stored.name } : {}),
    ...(stored.username ? { username: stored.username } : {}),
    ...(stored.email ? { email: stored.email } : {}),
    ...(stored.phone ? { phone: stored.phone } : {}),
  }));
  if (stored.avatar) setPhotoSrc(stored.avatar);
}

export function ProfileSection({ t, profile = {}, role, onSave, onChangePassword, onPhotoChange }) {
  const [passwordEditing, setPasswordEditing] = useState(false);
  const [values, setValues] = useState(() => profileValues(profile));
  const [photoSrc, setPhotoSrc] = useState(profile.avatar ?? profile.photo ?? profile.image ?? '');
  const passwordForm = useRef(null);
  const photoInput = useRef(null);

  useEffect(() => {
    const sync = (event) => applyStoredProfile(event?.detail ?? readProfileUpdate(), setValues, setPhotoSrc);
    const syncStorage = () => applyStoredProfile(reloadProfileUpdate(), setValues, setPhotoSrc);
    applyStoredProfile(readProfileUpdate(), setValues, setPhotoSrc);
    window.addEventListener(PROFILE_EVENT, sync);
    window.addEventListener('storage', syncStorage);
    return () => {
      window.removeEventListener(PROFILE_EVENT, sync);
      window.removeEventListener('storage', syncStorage);
    };
  }, []);

  const choosePhoto = () => {
    photoInput.current?.click();
  };

  const changePhoto = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (file) {
      onPhotoChange?.(file);
      const src = await fileToAvatarDataUrl(file);
      setPhotoSrc(src);
    }
    input.value = '';
  };

  const changeValue = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    await onSave?.(values);
    writeProfileUpdate({
      ...(values.name ? { name: values.name } : {}),
      ...(values.username ? { username: values.username } : {}),
      ...(values.email ? { email: values.email } : {}),
      ...(values.phone ? { phone: values.phone } : {}),
      ...(photoSrc ? { avatar: photoSrc } : {}),
    });
  };

  const savePassword = async (event) => {
    event.preventDefault();
    if (!onChangePassword) return;
    const data = new FormData(event.currentTarget);
    await onChangePassword({
      currentPassword: String(data.get('currentPassword') ?? ''),
      newPassword: String(data.get('newPassword') ?? ''),
      confirmPassword: String(data.get('confirmPassword') ?? ''),
    });
    passwordForm.current?.reset();
    setPasswordEditing(false);
  };

  return (
    <section className="seller-panel seller-profile">
      <div className="seller-profile-heading">
        <strong>{values.name}</strong>
        <RoleBadge t={t} role={role} fallback={profile.role} />
      </div>
      <form id="seller-profile-form" onSubmit={saveProfile}>
        <div className="seller-profile-photo">
          {photoSrc ? <img src={photoSrc} alt={t('dash.seller.profilePhoto')} /> : <span>{initials(values.name)}</span>}
          <input ref={photoInput} type="file" accept="image/*" hidden onChange={changePhoto} />
          <button type="button" onClick={choosePhoto}>{t('dash.seller.changePhoto')}</button>
        </div>
        <div className="seller-profile-fields">
          {PROFILE_FIELDS.map(([fieldName, labelKey]) => (
            <label className="seller-field" key={fieldName}>
              <span>{t(labelKey)}</span>
              <input name={fieldName} type={fieldName === 'email' ? 'email' : 'text'} value={values[fieldName]} onChange={(event) => changeValue(fieldName, event.target.value)} />
            </label>
          ))}
        </div>
      </form>

      {passwordEditing && (
        <form ref={passwordForm} className="seller-password-form" onSubmit={savePassword}>
          <label className="seller-field">
            <span>{t('dash.profile.currentPassword')}</span>
            <input name="currentPassword" type="password" autoComplete="current-password" />
          </label>
          <label className="seller-field">
            <span>{t('dash.profile.newPassword')}</span>
            <input name="newPassword" type="password" autoComplete="new-password" />
          </label>
          <label className="seller-field">
            <span>{t('dash.profile.confirmNewPassword')}</span>
            <input name="confirmPassword" type="password" autoComplete="new-password" />
          </label>
          <button type="submit" className="seller-primary-button" disabled={!onChangePassword}>{t('dash.seller.save')}</button>
        </form>
      )}

      <div className="seller-profile-actions">
        <button type="button" className="seller-secondary-button" onClick={() => setPasswordEditing(!passwordEditing)} disabled={!onChangePassword}>{t('dash.seller.changePassword')}</button>
        <button type="submit" form="seller-profile-form" className="seller-primary-button">{t('dash.seller.save')}</button>
      </div>
    </section>
  );
}

export default ProfileSection;
