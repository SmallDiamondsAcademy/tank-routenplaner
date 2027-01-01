#!/usr/bin/env bash
# Lädt einen OpenStreetMap-Auszug nach land.pbf. Erst Geofabrik, hängt oder fehlt die Datei dort,
# dann der Spiegel von OpenStreetMap Frankreich. Zu langsame Verbindungen werden abgebrochen.
# Aufruf: karte-laden.sh germany
set -u
land="$1"
fr="${land//-/_}"
laden() {
  echo "$(date -u +%T) lade $1"
  curl -fsSL --connect-timeout 30 --speed-limit 300000 --speed-time 60 -A 'goldroute-kartendaten' -o land.pbf \
    -w '%{http_code}, %{size_download} Bytes, %{speed_download} B/s\n' "$1" \
    && osmium fileinfo land.pbf > /dev/null
}
for versuch in 1 2 3; do
  laden "https://download.geofabrik.de/europe/$land-latest.osm.pbf" && exit 0
  laden "https://download.openstreetmap.fr/extracts/europe/$fr-latest.osm.pbf" && exit 0
  sleep $((versuch * 45))
done
echo "Auszug $land nicht ladbar" >&2
exit 1
