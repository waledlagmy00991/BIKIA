'use client';

import { Field, Select, TextArea, TextInput } from '../../listings/create/CreateFields';
import { UNIT_GROUPS, cleanNumber, errorText, unitLabel } from '@/lib/listings/create';
import { LIMITS } from '@/lib/auctions/create';
import mk from '../../listings/listings.module.css';
import s from '../../listings/create/CreateListing.module.css';

export default function StepQuantity({ form, set, errors, t, lang }) {
  const e = (key) => errorText(t, errors[key]);
  const hint = t('auc.new.hint.quantity');

  return (
    <div className={s.grid2}>
      <div className={`${mk.fGroup} ${s.full}`}>
        <label className={mk.fLabel} htmlFor="auc-quantity">
          {t('auc.new.f.quantity')}
        </label>
        <div className={s.inline}>
          <div className={s.inlineMain}>
            <TextInput id="auc-quantity" value={form.quantity} inputMode="decimal" className={s.num} onChange={(value) => set({ quantity: cleanNumber(value) })} error={e('quantity')} hint={hint} maxLength={18} />
          </div>
          <div className={s.inlineSide}>
            <Select id="auc-unit" value={form.unit} onChange={(value) => set({ unit: value })} error={e('unit')} placeholder={t('auc.new.f.unit')} preferUp>
              {UNIT_GROUPS.map((group) => (
                <optgroup key={group.id} label={t(`listings.new.unitGroup.${group.id}`)}>
                  {group.units.map((unit) => (
                    <option key={unit.symbol} value={unit.symbol}>
                      {unitLabel(unit.symbol, lang)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </div>
        </div>
        {e('quantity') ? (
          <p id="auc-quantity-err" className={s.err} role="alert">
            {e('quantity')}
          </p>
        ) : (
          !e('unit') && (
            <p id="auc-quantity-hint" className={s.hint}>
              {hint}
            </p>
          )
        )}
        {e('unit') && (
          <p id="auc-unit-err" className={s.err} role="alert">
            {e('unit')}
          </p>
        )}
      </div>

      <Field id="auc-notes" label={t('auc.new.f.notes')} error={e('quantityNotes')} full>
        <TextArea id="auc-notes" value={form.quantityNotes} onChange={(value) => set({ quantityNotes: value })} error={e('quantityNotes')} placeholder={t('auc.new.ph.notes')} maxLength={LIMITS.notesMax} />
      </Field>
    </div>
  );
}
