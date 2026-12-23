// Reiter „Betrieb“: Nachrichten an das Handy des Betreibers ein- und ausschalten.
import { BETRIEB_PUSH_KEY, pushMoeglich, swReady, subscribe } from './push-core.js';

const an = () => { try { return localStorage.getItem(BETRIEB_PUSH_KEY) === '1'; } catch { return false; } };
const merken = (ja) => { try { if (ja) localStorage.setItem(BETRIEB_PUSH_KEY, '1'); else localStorage.removeItem(BETRIEB_PUSH_KEY); } catch { /* privater Modus */ } };

// `api(body, pfad)` kommt aus betrieb.js und schickt den Admin-Schlüssel mit.
export function pushKarte(el, api) {
  const text = el.querySelector('[data-push-text]');
  const knopf = el.querySelector('[data-push-knopf]');
  const probe = el.querySelector('[data-push-probe]');
  const sagen = (t, fehler = false) => { const m = el.querySelector('[data-push-status]'); m.textContent = t; m.classList.toggle('error', fehler); };

  function zeigen() {
    if (!pushMoeglich()) {
      text.textContent = 'Auf diesem Gerät gehen Nachrichten nur, wenn die Goldroute als App auf dem Home-Bildschirm liegt. Öffne sie von dort und schau noch einmal hier vorbei.';
      knopf.hidden = true;
      probe.hidden = true;
      return;
    }
    el.classList.toggle('push-an', an());
    text.textContent = an()
      ? 'Nachrichten sind an. Du hörst sofort von neuen Höfen, Wünschen, Meldungen und Druck-Anfragen und bekommst morgens um 8 Uhr einen Überblick, wenn es Neues gibt. Nachts ist Ruhe.'
      : 'Lass dir Bescheid geben, wenn sich ein Hof einträgt, ein neuer Wunsch kommt, ein Eintrag gemeldet wird oder jemand etwas drucken lassen möchte. Dazu morgens ein kurzer Überblick.';
    knopf.textContent = an() ? 'Ausschalten' : '🔔 Nachrichten einschalten';
    knopf.className = an() ? 'ghost compact' : 'primary compact';
    probe.hidden = !an();
  }

  async function anmelden() {
    const sub = await subscribe();
    await api({ aktion: 'push-an', subscription: sub.toJSON() }, '/api/betrieb');
  }

  knopf.addEventListener('click', async () => {
    knopf.disabled = true;
    try {
      if (an()) {
        const sub = await (await swReady()).pushManager.getSubscription();
        if (sub) await api({ aktion: 'push-aus', endpoint: sub.endpoint }, '/api/betrieb');
        merken(false);
        sagen('Ausgeschaltet.');
      } else {
        // Sofort beim Tippen fragen: Das iPhone zeigt die Abfrage nur direkt nach einem Tipp.
        if (await Notification.requestPermission() !== 'granted') throw new Error('Bitte erlaube Mitteilungen für die Goldroute in den Handy-Einstellungen.');
        sagen('Schalte ein …');
        await anmelden();
        merken(true);
        sagen('Eingeschaltet. Mit „Probe schicken“ siehst du, wie es aussieht.');
      }
    } catch (err) {
      sagen(err.message, true);
    } finally {
      knopf.disabled = false;
      zeigen();
    }
  });
  probe.addEventListener('click', async () => {
    try {
      const sub = await (await swReady()).pushManager.getSubscription();
      if (!sub) throw new Error('Bitte die Nachrichten einmal aus- und wieder einschalten.');
      await api({ aktion: 'push-probe', endpoint: sub.endpoint }, '/api/betrieb');
      sagen('Probe ist unterwegs.');
    } catch (err) {
      sagen(err.message, true);
    }
  });

  zeigen();
  // Hat der Browser sein Abo erneuert, bekommt der Server das neue. Unverändert schreibt er nichts.
  return { auffrischen: () => (pushMoeglich() && an() && Notification.permission === 'granted' ? anmelden().catch(() => {}) : null) };
}
