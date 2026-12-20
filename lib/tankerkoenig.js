// Tankerkönig: Live-Spritpreise für Deutschland (Daten der MTS-K, Lizenz CC BY 4.0).
// https://creativecommons.tankerkoenig.de
const TK = 'https://creativecommons.tankerkoenig.de/json/list.php';

export const FUELS = ['diesel', 'e5', 'e10'];

export async function stationsNear([lng, lat], { fuel, radiusKm = 5, apiKey }, fetchImpl = fetch) {
  const url = new URL(TK);
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lng', String(lng));
  url.searchParams.set('rad', String(radiusKm));
  url.searchParams.set('sort', 'price');
  url.searchParams.set('type', fuel);
  url.searchParams.set('apikey', apiKey);
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Tankerkönig antwortet mit ${res.status}`);
  const data = await res.json();
  if (!data.ok) throw new Error(`Tankerkönig: ${data.message || 'unbekannter Fehler'}`);
  return (data.stations || [])
    .filter((s) => s.isOpen !== false && typeof s.price === 'number' && s.price > 0)
    .map((s) => ({
      id: s.id,
      name: s.name,
      brand: s.brand,
      address: [s.street, s.houseNumber].filter(Boolean).join(' ').trim(),
      place: [s.postCode, s.place].filter(Boolean).join(' '),
      lat: s.lat,
      lng: s.lng,
      price: s.price,
    }));
}
