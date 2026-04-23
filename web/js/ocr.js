// OCR wrapper basato su Tesseract.js. Lo script di Tesseract va caricato via CDN.
// Espone: Ocr.recognize(imageBlobOrDataURL, onProgress) -> { lines, buyer, value, car }

const Ocr = (() => {
  // Cerca di identificare, nelle righe di testo:
  //  - un NOME (testo alfabetico, può avere spazi)
  //  - un VALORE NUMERICO (prezzo, può contenere $, €, punti, virgole)
  //  - un MODELLO AUTO (alfanumerico)
  // Strategia: se l'utente ritaglia solo le 3 righe dell'UI del gioco, usiamo le prime 3 righe non vuote
  // nell'ordine 1=nome, 2=valore, 3=auto. Fallback: cerchiamo la riga "più numerica" come prezzo,
  // e consideriamo nome=prima riga alfabetica, auto=ultima riga.

  function parseValue(text) {
    if (!text) return '';
    // Prendi tutte le sequenze di cifre (con eventuali punti/virgole/separatori)
    const cleaned = String(text).replace(/[^\d.,\s]/g, ' ').trim();
    const match = cleaned.match(/[\d][\d.,\s]*\d|\d+/);
    if (!match) return '';
    let raw = match[0].replace(/\s/g, '');
    // Se ha sia ',' che '.' -> il separatore delle migliaia è quello più a sinistra
    if (raw.includes(',') && raw.includes('.')) {
      if (raw.lastIndexOf(',') > raw.lastIndexOf('.')) {
        raw = raw.replace(/\./g, '').replace(',', '.');
      } else {
        raw = raw.replace(/,/g, '');
      }
    } else if (raw.includes(',')) {
      // Se c'è una sola virgola e seguita da 3 cifre -> probabile migliaia
      const lastComma = raw.lastIndexOf(',');
      const decimals = raw.length - lastComma - 1;
      if (decimals === 3) raw = raw.replace(/,/g, '');
      else raw = raw.replace(',', '.');
    } else if (raw.includes('.')) {
      const lastDot = raw.lastIndexOf('.');
      const decimals = raw.length - lastDot - 1;
      if (decimals === 3) raw = raw.replace(/\./g, '');
    }
    const n = Number(raw);
    return Number.isFinite(n) ? n : '';
  }

  function looksLikeName(line) {
    return /[A-Za-zÀ-ÿ]/.test(line) && !/\d{3,}/.test(line);
  }

  // Etichette del POS di FiveM: Destinatario / Importo / Causale.
  // Accettiamo anche sinonimi generici perché altri script potrebbero usarli.
  const LABELS = {
    buyer: /^\s*(destinatari[oa]|acquirente|cliente|compratore|nome|buyer)\b\s*[:\-]?\s*/i,
    value: /^\s*(importo|prezzo|valore|totale|amount|price)\b\s*[:\-]?\s*/i,
    car:   /^\s*(causale|auto|veicolo|modello|vehicle|car|oggetto|descrizione)\b\s*[:\-]?\s*/i,
  };

  function guessFields(lines) {
    const cleaned = lines
      .map(l => l.replace(/[|•·]+/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    // STRATEGIA 1 — Aggancio per etichetta.
    // Tesseract può restituire l'etichetta e il valore sulla stessa riga
    // ("Destinatario Jack White") oppure su righe separate (layout a 2 colonne).
    // Proviamo entrambi i casi.
    const labeled = { buyer: '', value: '', car: '' };
    const usedIdx = new Set();

    for (let i = 0; i < cleaned.length; i++) {
      if (usedIdx.has(i)) continue;
      const line = cleaned[i];
      for (const key of Object.keys(LABELS)) {
        if (labeled[key] !== '' && labeled[key] !== 0) continue;
        if (!LABELS[key].test(line)) continue;
        let rest = line.replace(LABELS[key], '').trim();
        if (!rest) {
          // valore sulla riga successiva (layout a 2 colonne)
          for (let j = i + 1; j < cleaned.length; j++) {
            if (usedIdx.has(j)) continue;
            // salta righe che sono esse stesse un'altra etichetta
            if (Object.values(LABELS).some((re) => re.test(cleaned[j]))) continue;
            rest = cleaned[j];
            usedIdx.add(j);
            break;
          }
        }
        if (key === 'value') labeled[key] = parseValue(rest);
        else labeled[key] = rest;
        usedIdx.add(i);
        break;
      }
    }

    // Se abbiamo beccato almeno 2 etichette su 3, ci fidiamo del risultato
    // (la 3a si compila a mano in un secondo).
    const foundCount = [labeled.buyer, labeled.value, labeled.car]
      .filter(v => v !== '' && v != null).length;
    if (foundCount >= 2) return labeled;

    // STRATEGIA 2 — Ordine fisso (quando l'utente ritaglia SOLO i 3 valori):
    // 1a riga = nome, 2a riga = prezzo, 3a riga = auto.
    if (cleaned.length >= 3) {
      const byOrder = {
        buyer: cleaned[0],
        value: parseValue(cleaned[1]),
        car: cleaned[2],
      };
      if (byOrder.value !== '') return byOrder;
    }

    // STRATEGIA 3 — Euristica finale: la riga con più cifre = prezzo;
    // prima riga testuale = nome; ultima = auto.
    const out = { ...labeled };
    let priceIdx = -1, bestDigits = 0;
    cleaned.forEach((l, i) => {
      const digits = (l.match(/\d/g) || []).length;
      if (digits >= 3 && digits > bestDigits) { bestDigits = digits; priceIdx = i; }
    });
    if (priceIdx >= 0 && out.value === '') out.value = parseValue(cleaned[priceIdx]);
    const nameCandidates = cleaned.filter((l, i) => i !== priceIdx && looksLikeName(l));
    if (nameCandidates[0] && out.buyer === '') out.buyer = nameCandidates[0];
    if (nameCandidates.length > 1 && out.car === '') out.car = nameCandidates[nameCandidates.length - 1];
    return out;
  }

  async function loadTesseract() {
    if (window.Tesseract) return window.Tesseract;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.0.4/dist/tesseract.min.js';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Impossibile caricare Tesseract.js (serve connessione internet)'));
      document.head.appendChild(s);
    });
    return window.Tesseract;
  }

  async function recognize(image, onProgress) {
    const Tesseract = await loadTesseract();
    const { data } = await Tesseract.recognize(image, 'eng+ita', {
      logger: (m) => {
        if (m.status && typeof onProgress === 'function') {
          onProgress(m.status, typeof m.progress === 'number' ? m.progress : 0);
        }
      },
    });
    const text = (data && data.text) || '';
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const guess = guessFields(lines);
    return { text, lines, ...guess };
  }

  return { recognize, parseValue, guessFields };
})();
