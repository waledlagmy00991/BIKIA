'use client';
import mk from '../listings.module.css';
import { Choice, Field, Select, TextArea, TextInput } from './CreateFields';
import {
  LIMITS,
  QUANTITY_MODES,
  UNIT_GROUPS,
  cleanNumber,
  errorText,
  unitLabel,
} from '@/lib/listings/create';
import s from './CreateListing.module.css';

export default function StepQuantity({ form, set, errors, t, lang }) {
  const e = (k) => errorText(t, errors[k]);
  const fixed = form.quantityMode === 'fixed';
  const dynamic = form.quantityMode === 'dynamic';
  const hint = t('listings.new.hint.availableQty');

  const over = dynamic
    && Number(form.minimumOrder) > 0
    && Number(form.quantity) > 0
    && Number(form.minimumOrder) > Number(form.quantity);
  const minError = e('minimumOrder') || (over ? t('listings.new.err.minOverTotal') : '');

  return (
    <div className={s.grid2}>
      <Choice name="quantityMode" legend={t('listings.new.f.quantityMode')} value={form.quantityMode} onChange={(v) => set({ quantityMode: v, ...(v === 'fixed' ? { minimumOrder: '' } : {}), }) } error={e('quantityMode')} full options={QUANTITY_MODES.map((m) => ({ value: m, label: t(`listings.new.qm.${m}`), hint: t(`listings.new.qm.${m}.hint`), }))} />

      {(fixed || dynamic) && (
        <>
          <div className={`${mk.fGroup} ${s.full}`}>
            <label className={mk.fLabel} htmlFor="lc-quantity">
              {t('listings.new.f.availableQty')}
            </label>
            <div className={s.inline}>
              <div className={s.inlineMain}>
                <TextInput id="lc-quantity" value={form.quantity} inputMode="decimal" className={s.num} onChange={(v) => set({ quantity: cleanNumber(v) })} error={e('quantity')} hint={hint} maxLength={18} />
              </div>
              <div className={s.inlineSide}>
                <Select id="lc-unit" value={form.unit} onChange={(v) => set({ unit: v })} error={e('unit')} placeholder={t('listings.new.f.unit')} preferUp>
                  {UNIT_GROUPS.map((g) => (
                    <optgroup key={g.id} label={t(`listings.new.unitGroup.${g.id}`)}>
                      {g.units.map((u) => (
                        <option key={u.symbol} value={u.symbol}>
                          {unitLabel(u.symbol, lang)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              </div>
            </div>
            {e('quantity') ? (
              <p id="lc-quantity-err" className={s.err} role="alert">
                {e('quantity')}
              </p>
            ) : (
              !e('unit') && (
                <p id="lc-quantity-hint" className={s.hint}>
                  {hint}
                </p>
              )
            )}
            {e('unit') && (
              <p id="lc-unit-err" className={s.err} role="alert">
                {e('unit')}
              </p>
            )}
          </div>

          {dynamic && (
            <Field id="lc-minimumOrder" label={t('listings.new.f.minQty')} hint={`${t('listings.new.hint.minQty')} ${t('listings.new.hint.sameUnit')}`} error={minError} full>
              <TextInput id="lc-minimumOrder" value={form.minimumOrder} inputMode="decimal" className={s.num} onChange={(v) => set({ minimumOrder: cleanNumber(v) })} error={minError} hint={`${t('listings.new.hint.minQty')} ${t('listings.new.hint.sameUnit')}`} maxLength={18} />
            </Field>
          )}

          <Field id="lc-notes" label={t('listings.new.f.notes')} error={e('quantityNotes')} full>
            <TextArea id="lc-notes" value={form.quantityNotes} onChange={(v) => set({ quantityNotes: v })} error={e('quantityNotes')} placeholder={t('listings.new.ph.notes')} maxLength={LIMITS.notesMax} />
          </Field>
        </>
      )}
    </div>
  );
}
