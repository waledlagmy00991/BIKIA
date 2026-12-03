import { useEffect, useState } from 'react';
import { usePreferences } from '../../../../../web/components/providers/PreferencesProvider';
import ListingCard from '../../../../../web/components/marketplace/listings/ListingCard';
import { FAVORITES_EVENT, readFavorites } from '../../../../../web/lib/listings/favorites';
import Icon from '../icons';

function DashboardTitle({ title }) {
  const words = String(title ?? '').trim().split(/\s+/);
  const lastWord = words.pop() ?? '';
  const firstWords = words.join(' ');

  return (
    <h1 className="db-title">
      {firstWords && <span className="db-title-start">{firstWords}</span>}
      {firstWords && ' '}
      <span className={firstWords ? 'db-title-end' : undefined}>{lastWord}</span>
    </h1>
  );
}

export default function FavoritesGrid() {
  const { t } = usePreferences();
  const [favorites, setFavorites] = useState([]);

  useEffect(() => {
    const sync = () => setFavorites(readFavorites());
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    window.addEventListener('bikia-auth-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync);
      window.removeEventListener('bikia-auth-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const labels = {
    favorite: t('listings.favorite'),
    removeFavorite: t('listings.removeFavorite'),
    noImage: t('listings.noImage'),
    viewDetails: t('listings.viewDetails'),
    quantity: t('listings.quantity'),
    currency: t('auc.unit.egp'),
  };

  return (
    <div className={"db-root"}>
      <header className={"db-header"}>
        <div className={"db-titleRow"}>
          <DashboardTitle title={t('dash.favorites')} />
          <span className={"db-countBadge"}>{favorites.length}</span>
        </div>
      </header>

      {favorites.length ? (
        <ul className={"db-favGrid"}>
          {favorites.map((listing) => (
            <ListingCard key={listing.id} listing={listing} labels={labels} />
          ))}
        </ul>
      ) : (
        <div className={"db-empty"}>
          <span className={"db-emptyIcon"}>
            <Icon name="heart" size={22} />
          </span>
          <strong>{t('dash.favoritesEmpty')}</strong>
        </div>
      )}
    </div>
  );
}
