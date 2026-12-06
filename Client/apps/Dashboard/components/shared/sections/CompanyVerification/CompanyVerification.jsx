import { useCallback, useEffect, useRef, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { ensureAccessToken, getBlob } from '../../../../../web/api/client';
import { getMyVerification, uploadVerificationDocuments } from '../../../../../web/api/companyVerification';
import { createTranslator } from '@bikia/i18n/dictionaries';
import { Toast } from '../Orders/components/Feedback';
import PageIntro from '../AdminShared/PageIntro';
import '../AdminShared/admin-sections.css';
import './company-verification.css';

const REQUIRED_DOCUMENTS = [
  { type: 'COMMERCIAL_REGISTRATION', field: 'commercialRegistration' },
  { type: 'TAX_REGISTRATION', field: 'taxRegistration' },
];
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;
const STATUS_TONE = { NOT_SUBMITTED: 'info', PENDING: 'warn', VERIFIED: 'ok', REJECTED: 'bad' };
const DOC_TONE = { PENDING: 'warn', APPROVED: 'ok', REJECTED: 'bad', EXPIRED: 'warn' };
const EMPTY_FILES = { COMMERCIAL_REGISTRATION: null, TAX_REGISTRATION: null };

function fileProblem(file, s) {
  if (!ALLOWED_MIME.includes(file.type)) return s('errType');
  if (file.size > MAX_BYTES) return s('errSize');
  return '';
}

export default function CompanyVerification({ lang, hideTitle = false }) {
  const { s, dir, date } = createTranslator(lang, 'cver');
  const sRef = useRef(s);
  sRef.current = s;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [files, setFiles] = useState(EMPTY_FILES);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const closeToast = useCallback(() => setToast(null), []);

  const load = useCallback(async () => {
    const token = await ensureAccessToken();
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await getMyVerification();
      setData(res?.data ?? null);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const status = data?.verificationStatus ?? 'NOT_SUBMITTED';
  const documents = Array.isArray(data?.documents) ? data.documents : [];
  const rejectionReason = status === 'REJECTED' ? (documents.find((doc) => doc.reviewNotes)?.reviewNotes ?? '') : '';
  const canSubmit = status === 'NOT_SUBMITTED' || status === 'REJECTED';

  const pickFile = (type, file) => {
    setFiles((current) => ({ ...current, [type]: file ?? null }));
    setErrors((current) => ({ ...current, [type]: file ? fileProblem(file, s) : '' }));
    setFormError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy || !canSubmit) return;
    const nextErrors = {};
    for (const { type } of REQUIRED_DOCUMENTS) {
      const file = files[type];
      nextErrors[type] = file ? fileProblem(file, s) : s('errBoth');
    }
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    const body = new FormData();
    for (const { type, field } of REQUIRED_DOCUMENTS) body.append(field, files[type]);
    setBusy(true);
    setFormError('');
    try {
      await ensureAccessToken();
      await uploadVerificationDocuments(body);
      setFiles(EMPTY_FILES);
      setErrors({});
      setFormKey((key) => key + 1);
      setToast({ text: s('submittedToast'), k: Date.now() });
      await load();
    } catch (err) {
      setFormError(err?.message || s('submitErr'));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const documentFor = (type) => documents.find((doc) => doc.documentType === type);

  const [viewingId, setViewingId] = useState(null);
  const viewDocument = async (doc) => {
    if (!doc?.id || viewingId) return;
    setViewingId(doc.id);
    try {
      const { blob } = await getBlob(`/auth/company-verification/documents/${doc.id}?disposition=inline`);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setToast({ text: s('loadErr'), k: Date.now() });
    } finally {
      setViewingId(null);
    }
  };

  return (
    <div className="ux-root cver" dir={dir}>
      <PageIntro
        title={hideTitle ? null : s('title')}
        subtitle={s('subtitle')}
      />

      {loading && !data ? (
        <div className="so-empty"><span>{s('loading')}</span></div>
      ) : loadFailed && !data ? (
        <p className="db-notice db-notice_error" role="alert">{s('loadErr')}</p>
      ) : (
        <>
          <section className="cver-card" aria-live="polite">
            <div className="cver-statusRow">
              <span className="cver-label">{s('status')}</span>
              <span className={`cver-pill ux-tone_${STATUS_TONE[status]}`}>
                {status === 'VERIFIED' && <span aria-hidden="true">✓</span>}
                {s(`status.${status}`)}
              </span>
            </div>
            <p className="cver-desc">{s(`desc.${status}`)}</p>
            {rejectionReason && (
              <div className="cver-reason" role="alert">
                <strong>{s('reason')}</strong>
                <p>{rejectionReason}</p>
              </div>
            )}
          </section>

          {(documents.length > 0 || status !== 'NOT_SUBMITTED') && (
            <section className="cver-card">
              <h3 className="cver-heading">{s('documents')}</h3>
              <ul className="cver-docs">
                {REQUIRED_DOCUMENTS.map(({ type }) => {
                  const doc = documentFor(type);
                  return (
                    <li key={type} className="cver-doc">
                      <div className="cver-docMain">
                        <strong>{s(`doc.${type}`)}</strong>
                        <span className={`cver-pill ux-tone_${DOC_TONE[doc?.status] ?? 'info'}`}>
                          {doc ? s(`docStatus.${doc.status}`) : s('docStatus.NONE')}
                        </span>
                      </div>
                      {doc && (
                        <div className="cver-docMeta">
                          <span>{s('submittedOn')}: {date(new Date(doc.createdAt))}</span>
                          {doc.reviewedAt && <span>{s('reviewedOn')}: {date(new Date(doc.reviewedAt))}</span>}
                          <button type="button" className="cver-view" disabled={viewingId === doc.id} onClick={() => viewDocument(doc)}>
                            {viewingId === doc.id ? '…' : s('view')}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {canSubmit && (
            <form className="cver-card cver-form" key={formKey} onSubmit={submit} noValidate>
              <h3 className="cver-heading cver-wide">{status === 'REJECTED' ? s('formTitleAgain') : s('formTitle')}</h3>
              <p className="cver-hint cver-wide">{s('formHint')}</p>
              {REQUIRED_DOCUMENTS.map(({ type }) => (
                <label key={type} className="cver-file">
                  <span className="cver-fileLabel">{s(`doc.${type}`)}</span>
                  <span className={`cver-fileBox${errors[type] ? ' is-error' : ''}${files[type] ? ' has-file' : ''}`}>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                      aria-invalid={Boolean(errors[type])}
                      disabled={busy}
                      onChange={(event) => pickFile(type, event.target.files?.[0])}
                    />
                    <span className="cver-fileName">{files[type]?.name ?? s('noFile')}</span>
                    <span className="cver-fileBtn">{s('choose')}</span>
                  </span>
                  {errors[type] && <em className="cver-fileError">{errors[type]}</em>}
                </label>
              ))}
              {formError && <p className="db-notice db-notice_error cver-wide" role="alert">{formError}</p>}
              <div className="cver-wide">
                <FlairButton type="submit" className="ux-btnFlair" disabled={busy}>
                  {busy ? s('submitting') : s('submit')}
                </FlairButton>
              </div>
            </form>
          )}
        </>
      )}

      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
