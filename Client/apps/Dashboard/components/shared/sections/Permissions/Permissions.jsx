import { useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import './permissions.css';

const ADMIN_ROLES = [
  'ADMIN',
  'ADMIN_COMPANY',
  'COMPANY_ADMIN',
  'PLATFORM_ADMIN',
  'OWNER',
  'OWNER_COMPANY',
  'COMPANY_OWNER',
];

const OWNER_ROLES = ['OWNER', 'OWNER_COMPANY', 'COMPANY_OWNER'];

const ROLE_KEYS = {
  SELLER: 'dash.permissions.seller',
  BUYER: 'dash.permissions.buyer',
  ADMIN: 'dash.permissions.admin',
  ADMIN_COMPANY: 'dash.permissions.admin',
  COMPANY_ADMIN: 'dash.permissions.admin',
  PLATFORM_ADMIN: 'dash.permissions.admin',
  OWNER: 'dash.permissions.owner',
  OWNER_COMPANY: 'dash.permissions.owner',
  COMPANY_OWNER: 'dash.permissions.owner',
};

function memberRoles(member) {
  if (Array.isArray(member?.roles) && member.roles.length) {
    return [...new Set(member.roles.map((r) => String(r ?? '').trim().toUpperCase()).filter(Boolean))];
  }
  const single = String(member?.role ?? member?.type ?? '').trim().toUpperCase();
  return single ? [single] : [];
}

function isAdmin(member) {
  return memberRoles(member).some((role) => ADMIN_ROLES.includes(role));
}

function isOwnerMember(member) {
  return memberRoles(member).some((role) => OWNER_ROLES.includes(role));
}

function memberKey(member, index) {
  return member?.id ?? member?.email ?? index;
}

function RoleSelect({ value, onChange, includeAdmins, t }) {
  const roles = includeAdmins ? ['SELLER', 'BUYER', 'ADMIN'] : ['SELLER', 'BUYER'];

  return (
    <select className="permissions-select" value={value} onChange={onChange} aria-label={t('dash.permissions.role')}>
      {roles.map((role) => <option key={role} value={role}>{t(ROLE_KEYS[role])}</option>)}
    </select>
  );
}

export default function PermissionsSection({
  t,
  data,
  showAdmins = false,
  currentUserId = '',
  loading = false,
  notice = null,
  onRemoveMember,
  onUpdateMemberRoles,
  onInviteMember,
}) {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('SELLER');
  const [busy, setBusy] = useState(false);
  const [roleTarget, setRoleTarget] = useState(null);
  const members = data?.permissions?.members ?? data?.company?.members ?? data?.company?.employees ?? data?.employees ?? [];
  const canRemove = Boolean(onRemoveMember);
  const canInvite = Boolean(onInviteMember);

  const handleRemove = async (member) => {
    if (busy) return;
    setBusy(true);
    try {
      await onRemoveMember?.(member);
    } finally {
      setBusy(false);
    }
  };

  const sendInvite = async (event) => {
    event.preventDefault();
    const email = inviteEmail.trim();
    if (!email || !onInviteMember || busy) return;
    setBusy(true);
    try {
      const result = await onInviteMember({ email, role: inviteRole });
      if (result !== false) setInviteEmail('');
    } finally {
      setBusy(false);
    }
  };

  const removeTradeRole = async (role) => {
    if (!roleTarget || busy) return;
    const member = roleTarget;
    setBusy(true);
    try {
      if (role === 'BOTH') {
        const removed = await onRemoveMember?.(member);
        if (removed !== false) setRoleTarget(null);
        return;
      }
      const remaining = memberRoles(member).filter((item) => item !== role);
      const updated = await onUpdateMemberRoles?.(member, remaining);
      if (updated !== false) setRoleTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const formatRoles = (member) => {
    const roles = memberRoles(member);
    if (!roles.length) return t('dash.permissions.seller');
    return roles.map((role) => t(ROLE_KEYS[role] ?? 'dash.permissions.seller')).join(' · ');
  };

  const renderRows = (list) => list.map((member, index) => {
    const key = memberKey(member, index);
    const isSelf = Boolean(currentUserId && member?.id === currentUserId);
    const protectedMember = isOwnerMember(member) || isSelf || (!showAdmins && isAdmin(member));

    return (
      <tr key={key}>
        <td>{member.name ?? member.fullName ?? '—'}</td>
        <td>{member.email ?? '—'}</td>
        <td>{formatRoles(member)}</td>
        <td>
          <div className="permissions-actions">
            {memberRoles(member).includes('SELLER') && memberRoles(member).includes('BUYER') && (
              <FlairButton type="button" className="permissions-roleButton" onClick={() => setRoleTarget(member)} disabled={!onUpdateMemberRoles || protectedMember || busy}>
                {t('dash.permissions.manageRoles')}
              </FlairButton>
            )}
            <FlairButton type="button" className="permissions-removeButton" onClick={() => handleRemove(member)} disabled={!canRemove || protectedMember || busy}>
              {t('dash.permissions.remove')}
            </FlairButton>
          </div>
        </td>
      </tr>
    );
  });

  const renderTable = (list) => (
    <table className="permissions-table">
      <thead>
        <tr>
          <th>{t('dash.permissions.name')}</th>
          <th>{t('dash.permissions.email')}</th>
          <th>{t('dash.permissions.role')}</th>
          <th>{t('dash.permissions.actions')}</th>
        </tr>
      </thead>
      <tbody>{renderRows(list)}</tbody>
    </table>
  );

  return (
    <section className="permissions-section">
      {notice?.text && (
        <p className={`db-notice ${notice.kind === 'error' ? 'db-notice_error' : 'db-notice_ok'}`} role="status" aria-live="polite">
          {notice.text}
        </p>
      )}
      <form className="permissions-invite" onSubmit={sendInvite}>
        <div className="permissions-inviteHead">
          <span className="permissions-inviteIcon" aria-hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></span>
          <div>
            <h2>{t('dash.permissions.invite')}</h2>
            <p>{t('dash.permissions.inviteEmail')}</p>
          </div>
        </div>
        <label className="permissions-field">
          <span className="permissions-fieldLabel">{t('dash.permissions.email')}</span>
          <span className="permissions-inputWrap">
            <span className="permissions-inputIcon" aria-hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg></span>
            <input
              className="permissions-input"
              type="email"
              value={inviteEmail}
              placeholder={t('dash.permissions.email')}
              onChange={(event) => setInviteEmail(event.target.value)}
            />
          </span>
        </label>
        <label className="permissions-field">
          <span className="permissions-fieldLabel">{t('dash.permissions.role')}</span>
          <RoleSelect
            value={inviteRole}
            includeAdmins={showAdmins}
            t={t}
            onChange={(event) => setInviteRole(event.target.value)}
          />
        </label>
        <FlairButton type="submit" className="permissions-inviteButton" disabled={!canInvite || busy || !inviteEmail.trim()}>
          {t('dash.permissions.invite')}
        </FlairButton>
      </form>

      <div>
        <h2>{t('dash.permissions.members')}</h2>
        {loading ? <p className="dashboard-empty-state">{t('auth.loading')}</p> : members.length ? renderTable(members) : <p className="dashboard-empty-state">{t('dash.common.noData')}</p>}
      </div>

      {roleTarget && (
        <div className="permissions-dialogBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setRoleTarget(null); }}>
          <section className="permissions-dialog" role="dialog" aria-modal="true" aria-labelledby="permissions-role-title">
            <h2 id="permissions-role-title">{t('dash.permissions.removeRoleTitle')}</h2>
            <p>{t('dash.permissions.removeRolePrompt').replace('{name}', roleTarget.name ?? roleTarget.email ?? '')}</p>
            <div className="permissions-dialogActions">
              <FlairButton type="button" className="permissions-roleButton" disabled={busy} onClick={() => removeTradeRole('SELLER')}>{t('dash.permissions.removeSeller')}</FlairButton>
              <FlairButton type="button" className="permissions-roleButton" disabled={busy} onClick={() => removeTradeRole('BUYER')}>{t('dash.permissions.removeBuyer')}</FlairButton>
              <FlairButton type="button" className="permissions-removeButton" disabled={busy} onClick={() => removeTradeRole('BOTH')}>{t('dash.permissions.removeBoth')}</FlairButton>
              <FlairButton type="button" className="permissions-roleButton" disabled={busy} onClick={() => setRoleTarget(null)}>{t('dash.permissions.cancel')}</FlairButton>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
