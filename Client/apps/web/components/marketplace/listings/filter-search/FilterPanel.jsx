'use client';

import { LISTING_TYPES, PRICE_STEP, SORTS } from '@bikia/catalog/listings';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import PriceRange from './PriceRange';
import FilterClose from './FilterClose';
import styles from './filter.module.css';

export default function FilterPanel({ f, options, ceiling, onApply, onReset }) {
  const { t } = usePreferences();
  return (
    <aside className={styles.sidebar} aria-label={t('listings.filters')}>
      <div className={styles.filterCollapse}>
        <div className={styles.sidePanel}>
          <div className={styles.panelHeading}>
            <h2 className={styles.filtersTitle}>{t('listings.filters')}</h2>
            <FilterClose label={t('listings.closeFilters')} />
          </div>
          <form className={styles.filters} onSubmit={onApply}>
            {f.q && <input type="hidden" name="q" value={f.q} />}

            <div className={styles.fGroup}>
              <label className={styles.fLabel} htmlFor="f-category">
                {t('listings.category')}
              </label>
              <div className={styles.selectWrap}>
                <select id="f-category" name="category" className={styles.field} defaultValue={f.category}>
                  <option value="">{t('listings.cat.all')}</option>
                  {options.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.parentCategoryId ? `— ${c.name}` : c.name}
                    </option>
                  ))}
                </select>
                <svg className={styles.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </div>

            <fieldset className={styles.fGroup}>
              <legend className={styles.fLabel}>{t('listings.filter.type')}</legend>
              <div className={`${styles.radioRow} ${styles.radioRowInline}`}>
                <label>
                  <input type="radio" name="type" value="" defaultChecked={f.type === ''} />
                  {t('listings.filter.any')}
                </label>
                {LISTING_TYPES.map((type) => (
                  <label key={type}>
                    <input type="radio" name="type" value={type} defaultChecked={f.type === type} />
                    {t(`listings.type.${type}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className={styles.fGroup}>
              <legend className={styles.fLabel}>{t('listings.filter.price')}</legend>
              <PriceRange key={`${f.minPrice}-${f.maxPrice}-${ceiling}`} min={f.minPrice} max={ceiling > 0 ? Math.min(f.maxPrice, ceiling) : 0} ceiling={ceiling} step={ceiling > 0 ? Math.max(1, Math.min(PRICE_STEP, Math.floor(ceiling / 20) || 1)) : 1} minLabel={t('listings.filter.minPrice')} maxLabel={t('listings.filter.maxPrice')} />
            </fieldset>

            <div className={styles.fGroup}>
              <label className={styles.fLabel} htmlFor="f-condition">
                {t('listings.filter.condition')}
              </label>
              <div className={styles.selectWrap}>
                <select id="f-condition" name="condition" className={styles.field} defaultValue={f.condition}>
                  <option value="">{t('listings.filter.any')}</option>
                  {options.conditions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <svg className={styles.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </div>

            <fieldset className={styles.fGroup}>
              <legend className={styles.fLabel}>{t('listings.filter.location')}</legend>
              <input className={styles.field} type="text" name="country" defaultValue={f.country} maxLength={60} placeholder={t('listings.filter.countryPh')} aria-label={t('listings.filter.country')} />
              <input className={styles.field} type="text" name="city" defaultValue={f.city} maxLength={60} placeholder={t('listings.filter.cityPh')} aria-label={t('listings.filter.city')} />
            </fieldset>

            <div className={styles.fGroup}>
              <label className={styles.fLabel} htmlFor="f-sort">
                {t('listings.filter.sort')}
              </label>
              <div className={styles.selectWrap}>
                <select id="f-sort" name="sort" className={styles.field} defaultValue={f.sort}>
                  {SORTS.map((s) => (
                    <option key={s} value={s}>
                      {t(`listings.sort.${s}`)}
                    </option>
                  ))}
                </select>
                <svg className={styles.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </div>

            <div className={styles.fActions}>
              <button type="submit" className={styles.apply}>
                {t('listings.filter.apply')}
              </button>
              <button type="button" className={styles.reset} onClick={onReset}>
                {t('listings.filter.clear')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </aside>
  );
}
