import { useEffect, useRef, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { governoratesFor } from '@bikia/i18n/dictionaries';
import 'leaflet/dist/leaflet.css';

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; OpenStreetMap contributors';
const DEFAULT_POINT = { latitude: 30.0444, longitude: 31.2357 };
const PIN_HTML = '<span class="adr-mapPinDot"></span>';

const normalizeName = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/محافظة|governorate/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\s\-_]/g, '');

function govIndexFromState(state) {
  const target = normalizeName(state);
  if (!target) return null;
  const en = governoratesFor('en');
  const ar = governoratesFor('ar');
  for (let index = 0; index < en.length; index += 1) {
    if (normalizeName(en[index]) === target || normalizeName(ar[index]) === target) return index;
  }
  return null;
}

function pinIcon(L) {
  return L.divIcon({ className: 'adr-mapPin', html: PIN_HTML, iconSize: [26, 26], iconAnchor: [13, 26] });
}

function pickFromPlace(data, point) {
  const address = data?.address ?? {};
  return {
    latitude: point.latitude,
    longitude: point.longitude,
    gov: govIndexFromState(address.state ?? address.region ?? ''),
    city: address.city || address.town || address.village || address.suburb || address.county || '',
    street: address.road || address.pedestrian || address.street || '',
    building: address.house_number ? String(address.house_number) : '',
    details: typeof data?.display_name === 'string' ? data.display_name.slice(0, 500) : '',
  };
}

export default function AddressMapPicker({ s, latitude, longitude, onPick, onCancel }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [point, setPoint] = useState(latitude != null && longitude != null ? { latitude, longitude } : null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    let map = null;
    const hasStart = latitude != null && longitude != null;
    const start = hasStart ? { latitude, longitude } : DEFAULT_POINT;

    import('leaflet')
      .then((mod) => {
        if (!alive || !containerRef.current) return;
        const L = mod.default ?? mod;
        map = L.map(containerRef.current, { center: [start.latitude, start.longitude], zoom: hasStart ? 16 : 11 });
        L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);
        const marker = L.marker([start.latitude, start.longitude], { draggable: true, icon: pinIcon(L) }).addTo(map);
        marker.on('dragend', () => {
          const position = marker.getLatLng();
          setPoint({ latitude: position.lat, longitude: position.lng });
        });
        map.on('click', (event) => {
          marker.setLatLng(event.latlng);
          setPoint({ latitude: event.latlng.lat, longitude: event.latlng.lng });
        });
        mapRef.current = map;
        markerRef.current = marker;
        setReady(true);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });

    return () => {
      alive = false;
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [latitude, longitude]);

  const moveTo = (nextLatitude, nextLongitude) => {
    mapRef.current?.setView([nextLatitude, nextLongitude], 17);
    markerRef.current?.setLatLng([nextLatitude, nextLongitude]);
    setPoint({ latitude: nextLatitude, longitude: nextLongitude });
  };

  const locateMe = () => {
    if (!navigator.geolocation) {
      setMessage(s('map.geoDenied'));
      return;
    }
    setBusy(true);
    setMessage('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        moveTo(position.coords.latitude, position.coords.longitude);
        setBusy(false);
      },
      () => {
        setBusy(false);
        setMessage(s('map.geoDenied'));
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const search = async (event) => {
    event.preventDefault();
    const term = query.trim();
    if (!term) return;
    setBusy(true);
    setMessage('');
    try {
      const url = `${NOMINATIM}/search?format=jsonv2&limit=5&countrycodes=eg&accept-language=ar,en&q=${encodeURIComponent(term)}`;
      const response = await fetch(url);
      const list = await response.json();
      setResults(Array.isArray(list) ? list : []);
      if (!Array.isArray(list) || list.length === 0) setMessage(s('map.notFound'));
    } catch {
      setMessage(s('map.error'));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!point) return;
    setBusy(true);
    setMessage('');
    try {
      const url = `${NOMINATIM}/reverse?format=jsonv2&accept-language=ar,en&lat=${point.latitude}&lon=${point.longitude}`;
      const response = await fetch(url);
      const data = await response.json();
      onPick(pickFromPlace(data, point));
    } catch {
      onPick({ ...point, gov: null, city: '', street: '', building: '', details: '' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adr-map">
      <p className="adr-mapHint">{s('map.hint')}</p>

      <form className="adr-mapSearch" onSubmit={search}>
        <input type="text" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={s('map.search')} aria-label={s('map.search')} />
        <FlairButton type="submit" className="ux-btnFlair ux-btnFlairSm" disabled={busy || !ready}>
          {s('map.searchBtn')}
        </FlairButton>
        <FlairButton type="button" className="ux-btnFlair ux-btnFlairSm ux-btnFlairSoft" disabled={busy || !ready} onClick={locateMe}>
          {s('map.myLocation')}
        </FlairButton>
      </form>

      {message && <p className="db-notice" role="alert">{message}</p>}
      {failed && <p className="db-notice db-notice_error" role="alert">{s('map.loadError')}</p>}

      <div className="adr-mapCanvas" ref={containerRef} />
      {!ready && !failed && <p className="adr-mapHint">{s('map.loading')}</p>}

      {results.length > 0 && (
        <ul className="adr-mapResults">
          {results.map((item) => (
            <li key={item.place_id}>
              <button type="button" onClick={() => { moveTo(Number(item.lat), Number(item.lon)); setResults([]); }}>
                {item.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="adr-mapFoot">
        <span className="adr-mapPoint">
          {point ? `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}` : s('map.none')}
        </span>
        <div className="adr-mapActions">
          <FlairButton type="button" className="ux-btnFlair ux-btnFlairSm ux-btnFlairSoft" onClick={onCancel}>
            {s('map.cancel')}
          </FlairButton>
          <FlairButton type="button" className="ux-btnFlair ux-btnFlairSm" disabled={!point || busy} onClick={confirm}>
            {s('map.confirm')}
          </FlairButton>
        </div>
      </div>
    </div>
  );
}
