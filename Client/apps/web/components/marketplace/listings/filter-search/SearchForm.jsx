import { DEFAULT_SORT, PRICE_MIN } from '@bikia/catalog/listings';
import NavForm from '../../shared/NavForm';
import FlairButton from '@bikia/ui/FlairButton';
import styles from './filter.module.css';

export default function SearchForm({ t, f, ceiling }) {
  const maxActive = f.maxPrice < ceiling;
  return (
    <NavForm className={styles.search} action="/listings" role="search" aria-label={t('listings.searchLabel')} logName="listings.search" key={f.q}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input type="search" name="q" defaultValue={f.q} maxLength={80} placeholder={t('listings.placeholder')} aria-label={t('listings.searchLabel')} />
      {f.category && <input type="hidden" name="category" value={f.category} />}
      {f.type && <input type="hidden" name="type" value={f.type} />}
      {f.minPrice > PRICE_MIN && <input type="hidden" name="minPrice" value={f.minPrice} />}
      {maxActive && <input type="hidden" name="maxPrice" value={f.maxPrice} />}
      {f.country && <input type="hidden" name="country" value={f.country} />}
      {f.city && <input type="hidden" name="city" value={f.city} />}
      {f.condition && <input type="hidden" name="condition" value={f.condition} />}
      {f.sort !== DEFAULT_SORT && <input type="hidden" name="sort" value={f.sort} />}
      <FlairButton type="submit" className={styles.searchBtn}>
        {t('listings.search')}
      </FlairButton>
    </NavForm>
  );
}
