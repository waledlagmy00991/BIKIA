import { useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import './permissions.css';

const ADMIN_ROLES = [
  'ADMIN',
  'ADMIN_COMPANY',
  'COMPANY_ADMIN',
  'PLATFORM_ADMIN',
  'OWNER_COMPANY',
  'COMPANY_OWNER',
];

const ROLE_KEYS = {
  SELLER: 'dash.permissions.seller',
  BUYER: 'dash.permissions.buyer',
  ADMIN: 'dash.permissions.admin',
  ADMIN_COMPANY: 'dash.permissions.admin',
  COMPANY_ADMIN: 'dash.permissions.admin',
  PLATFORM_ADMIN: 'dash.permissions.admin',
  OWNER_COMPANY: 'dash.permissions.owner',
  COMPANY_OWNER: 'dash.permissions.owner',
};

function roleOf(member) {
  return String(member?.role ?? member?.type ?? '').trim().toUpperCase();
}

function isAdmin(member) {
  return ADMIN_ROLES.includes(roleOf(member));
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
  onUpdateMember,
  onRemoveMember,
  onInviteMember,
}) {
  const [editingId, setEditingId] = useState('');
  const [draft, setDraft] = useState({ name: '', email: '', role: 'SELLER' });
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('SELLER');
  const members = data?.permissions?.members ?? data?.company?.members ?? data?.company?.employees ?? data?.employees ?? [];
  const employees = members.filter((member) => !isAdmin(member));
  const admins = members.filter(isAdmin);
  const canEdit = Boolean(onUpdateMember);
  const canRemove = Boolean(onRemoveMember);
  const canInvite = Boolean(onInviteMember);

  const changeDraft = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const startEdit = (member) => {
    setEditingId(memberKey(member, ''));
    setDraft({
      name: member.name ?? member.fullName ?? '',
      email: member.email ?? '',
      role: isAdmin(member) ? 'ADMIN' : roleOf(member) || 'SELLER',
    });
  };

  const saveEdit = async (member) => {
    await onUpdateMember?.({ ...member, ...draft });
    setEditingId('');
  };

  const sendInvite = async (event) => {
    event.preventDefault();
    const email = inviteEmail.trim();
    if (!email || !onInviteMember) return;
    await onInviteMember({ email, role: inviteRole });
    setInviteEmail('');
  };

  const renderRows = (list) => list.map((member, index) => {
    const key = memberKey(member, index);
    const editing = editingId === key;

    return (
      <tr key={key}>
        <td>
          {editing ? (
            <input
              className="permissions-input"
              value={draft.name}
              aria-label={t('dash.permissions.name')}
              onChange={(event) => changeDraft('name', event.target.value)}
            />
          ) : (
            member.name ?? member.fullName ?? '—'
          )}
        </td>
        <td>
          {editing ? (
            <input
              className="permissions-input"
              type="email"
              value={draft.email}
              aria-label={t('dash.permissions.email')}
              onChange={(event) => changeDraft('email', event.target.value)}
            />
          ) : (
            member.email ?? '—'
          )}
        </td>
        <td>
          {editing ? (
            <RoleSelect
              value={draft.role}
              includeAdmins={showAdmins}
              t={t}
              onChange={(event) => changeDraft('role', event.target.value)}
            />
          ) : (
            t(ROLE_KEYS[roleOf(member)] ?? 'dash.permissions.seller')
          )}
        </td>
        <td>
          <div className="permissions-actions">
            {editing ? (
              <>
                <button type="button" className="seller-primary-button" onClick={() => saveEdit(member)} disabled={!canEdit}>
                  {t('dash.seller.save')}
                </button>
                <button type="button" className="seller-secondary-button" onClick={() => setEditingId('')}>
                  {t('common.cancel')}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="seller-secondary-button" onClick={() => startEdit(member)} disabled={!canEdit}>
                  {t('dash.seller.edit')}
                </button>
                <button type="button" className="seller-secondary-button" onClick={() => onRemoveMember?.(member)} disabled={!canRemove}>
                  {t('dash.permissions.remove')}
                </button>
              </>
            )}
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
        <FlairButton type="submit" className="permissions-inviteButton" disabled={!canInvite || !inviteEmail.trim()}>
          {t('dash.permissions.invite')}
        </FlairButton>
      </form>

      <div>
        <h2>{t('dash.permissions.members')}</h2>
        {employees.length ? renderTable(employees) : <p className="dashboard-empty-state">{t('dash.common.noData')}</p>}
      </div>

      {showAdmins && (
        <div>
          <h2>{t('dash.permissions.admins')}</h2>
          {admins.length ? renderTable(admins) : <p className="dashboard-empty-state">{t('dash.common.noData')}</p>}
        </div>
      )}
    </section>
  );
}
