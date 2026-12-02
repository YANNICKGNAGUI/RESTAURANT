/* ==========================================================================
   La Criée – logique côté client (JavaScript natif, sans dépendance)
   Rôles :
     1. Charger le menu (Fetch sur data/menu.json)
     2. Filtrer la carte par catégorie
     3. Gérer le panier en temps réel (persisté dans localStorage)
     4. Valider puis envoyer la réservation au PHP (Fetch POST JSON)
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- Constantes ---------- */
  const URL_MENU = 'data/menu.json';
  const URL_RESA = 'api/reservation.php';
  const CLE_PANIER = 'lacriee.panier.v1';
  const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

  /* ---------- État de l'application ---------- */
  const etat = {
    categories: [],
    plats: [],
    filtre: 'tous',
    panier: chargerPanier(),          // { idPlat: quantité }
    config: { token: '', creneaux: [], joursFermes: [1], maxPersonnes: 12 },
  };

  /* ---------- Utilitaires ---------- */
  const $ = (sel, racine = document) => racine.querySelector(sel);

  /** Crée un élément DOM sans innerHTML (protège contre les injections XSS). */
  function el(tag, attrs = {}, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v);
    }
    enfants.forEach((e) => n.append(e));
    return n;
  }

  const platParId = (id) => etat.plats.find((p) => p.id === id);

  /* ======================================================================
     1. PANIER : persistance localStorage
     ====================================================================== */
  function chargerPanier() {
    try {
      const brut = JSON.parse(localStorage.getItem(CLE_PANIER) || '{}');
      const propre = {};
      for (const [id, q] of Object.entries(brut)) {
        if (Number.isInteger(q) && q > 0 && q <= 20) propre[id] = q;
      }
      return propre;
    } catch {
      return {};   // JSON corrompu ou localStorage indisponible
    }
  }

  function sauverPanier() {
    try { localStorage.setItem(CLE_PANIER, JSON.stringify(etat.panier)); } catch { /* mode privé */ }
  }

  function ajouter(id) {
    etat.panier[id] = Math.min((etat.panier[id] || 0) + 1, 20);
    majPanier();
  }

  function changerQuantite(id, delta) {
    const q = (etat.panier[id] || 0) + delta;
    if (q <= 0) delete etat.panier[id];
    else etat.panier[id] = Math.min(q, 20);
    majPanier();
  }

  function viderPanier() {
    etat.panier = {};
    majPanier();
  }

  /** Lignes du panier enrichies avec les données du menu. */
  function lignesPanier() {
    return Object.entries(etat.panier)
      .map(([id, qte]) => ({ plat: platParId(id), qte }))
      .filter((l) => l.plat);
  }

  /** Redessine le panier et synchronise tout ce qui en dépend. */
  function majPanier() {
    const lignes = lignesPanier();
    const liste = $('#cart-items');
    liste.replaceChildren();

    let total = 0;
    let nb = 0;

    lignes.forEach(({ plat, qte }) => {
      total += plat.price * qte;
      nb += qte;

      const li = el('li', { class: 'cart__item' },
        el('span', { class: 'cart__name', text: plat.name }),
        el('span', { class: 'cart__line', text: euro.format(plat.price * qte) }),
        el('span', { class: 'qty' },
          el('button', { type: 'button', 'data-action': 'moins', 'data-id': plat.id, 'aria-label': `Retirer un ${plat.name}`, text: '−' }),
          el('span', { 'aria-label': 'Quantité', text: String(qte) }),
          el('button', { type: 'button', 'data-action': 'plus', 'data-id': plat.id, 'aria-label': `Ajouter un ${plat.name}`, text: '+' }),
        ),
      );
      liste.append(li);
    });

    $('#cart-empty').hidden = lignes.length > 0;
    $('#cart-count').textContent = String(nb);
    $('#cart-total').textContent = euro.format(total);
    $('#cart-total-mini').textContent = euro.format(total);
    $('#cart-clear').disabled = lignes.length === 0;
    $('#precommande-info').textContent = nb ? `${nb} article${nb > 1 ? 's' : ''}, ${euro.format(total)}` : 'panier vide';

    sauverPanier();
  }

  /* ======================================================================
     2. MENU : chargement, filtres, affichage
     ====================================================================== */
  async function chargerMenu() {
    try {
      const rep = await fetch(URL_MENU);
      if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
      const data = await rep.json();
      etat.categories = data.categories;
      etat.plats = data.items;
      afficherFiltres();
      afficherMenu();
      afficherArdoise();
      majPanier();     // nettoie aussi les plats qui n'existent plus
    } catch (e) {
      $('#menu-list').replaceChildren(el('p', { class: 'status is-error',
        text: 'Impossible de charger la carte. Lancez le site avec « php -S localhost:8000 » (le fichier ne s’ouvre pas en double-clic).' }));
      $('#slate-list').replaceChildren(el('li', { class: 'muted', text: 'Indisponible' }));
    }
  }

  function afficherFiltres() {
    const zone = $('#filters');
    zone.replaceChildren();
    const options = [{ id: 'tous', label: 'Tout' }, ...etat.categories];
    options.forEach((c) => {
      zone.append(el('button', {
        class: 'chip', type: 'button', 'data-filtre': c.id,
        'aria-pressed': String(c.id === etat.filtre), text: c.label,
      }));
    });
  }

  function afficherMenu() {
    const zone = $('#menu-list');
    zone.replaceChildren();

    const visibles = etat.categories.filter((c) => etat.filtre === 'tous' || c.id === etat.filtre);

    visibles.forEach((cat) => {
      const ul = el('ul', { class: 'menu-items' });
      etat.plats.filter((p) => p.cat === cat.id).forEach((p) => {
        const entete = el('div', { class: 'dish__head' },
          el('span', { class: 'dish__name', text: p.name }),
          p.veggie ? el('span', { class: 'tag', text: 'végétarien' }) : '',
          el('span', { class: 'dish__leader', 'aria-hidden': 'true' }),
        );
        ul.append(el('li', { class: 'dish' },
          entete,
          el('span', { class: 'dish__price', text: euro.format(p.price) }),
          el('p', { class: 'dish__desc', text: p.desc }),
          el('button', { class: 'btn btn--lemon dish__add', type: 'button', 'data-action': 'ajouter', 'data-id': p.id,
            'aria-label': `Ajouter ${p.name} au panier`, text: 'Ajouter' }),
        ));
      });
      zone.append(el('section', { class: 'menu-group' }, el('h3', { text: cat.label }), ul));
    });
  }

  function afficherArdoise() {
    const ul = $('#slate-list');
    ul.replaceChildren();
    etat.plats.filter((p) => p.jour).forEach((p) => {
      ul.append(el('li', {},
        el('span', { class: 'slate__name', text: p.name }),
        el('strong', { text: euro.format(p.price) }),
        el('button', { class: 'btn btn--lemon', type: 'button', 'data-action': 'ajouter', 'data-id': p.id,
          'aria-label': `Ajouter ${p.name} au panier`, text: '+' }),
      ));
    });
  }

  /* ======================================================================
     3. RÉSERVATION : configuration serveur, validation, envoi
     ====================================================================== */

  /** Récupère jeton CSRF, créneaux et règles depuis PHP (source de vérité unique). */
  async function chargerConfigReservation() {
    try {
      const rep = await fetch(URL_RESA, { headers: { Accept: 'application/json' } });
      if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
      const c = await rep.json();
      etat.config = { token: c.token, creneaux: c.creneaux, joursFermes: c.joursFermes, maxPersonnes: c.maxPersonnes };

      const select = $('#f-heure');
      c.creneaux.forEach((h) => select.append(el('option', { value: h, text: h.replace(':', 'h') })));
      $('#f-couverts').max = String(c.maxPersonnes);
    } catch {
      statut('Le serveur PHP ne répond pas. Lancez « php -S localhost:8000 » dans le dossier du projet.', 'error');
    }

    // La date minimale est aujourd'hui (heure locale du navigateur)
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    $('#f-date').min = iso;
  }

  function statut(message, type = '') {
    const s = $('#form-status');
    s.textContent = message;
    s.className = `status ${type ? 'is-' + type : ''}`;
  }

  function afficherErreurs(erreurs) {
    document.querySelectorAll('[data-error-for]').forEach((p) => { p.textContent = ''; });
    document.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
    for (const [champ, msg] of Object.entries(erreurs)) {
      const p = $(`[data-error-for="${champ}"]`);
      if (p) p.textContent = msg;
      const input = $(`[name="${champ}"]`);
      if (input) input.setAttribute('aria-invalid', 'true');
    }
  }

  /** Validation côté client (confort). Le PHP revalide tout : ne jamais faire confiance au navigateur. */
  function valider(d) {
    const e = {};
    if (d.nom.length < 2) e.nom = 'Indiquez votre nom (2 caractères minimum).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) e.email = 'Adresse e-mail invalide.';
    if (d.telephone && !/^\+?[0-9 .\-]{8,18}$/.test(d.telephone)) e.telephone = 'Numéro invalide.';
    if (!d.date) e.date = 'Choisissez une date.';
    else {
      const jour = new Date(d.date + 'T12:00:00').getDay();
      if (etat.config.joursFermes.includes(jour)) e.date = 'Le restaurant est fermé ce jour-là.';
    }
    if (!d.heure) e.heure = 'Choisissez un horaire.';
    if (!(d.couverts >= 1 && d.couverts <= etat.config.maxPersonnes)) e.couverts = `Entre 1 et ${etat.config.maxPersonnes} personnes.`;
    return e;
  }

  async function envoyerReservation(evt) {
    evt.preventDefault();
    const form = evt.currentTarget;
    const fd = new FormData(form);

    const donnees = {
      nom: String(fd.get('nom')).trim(),
      email: String(fd.get('email')).trim(),
      telephone: String(fd.get('telephone')).trim(),
      date: String(fd.get('date')),
      heure: String(fd.get('heure')),
      couverts: Number(fd.get('couverts')),
      message: String(fd.get('message')).trim(),
      website: String(fd.get('website')),               // champ piège
      precommande: $('#f-precommande').checked
        ? lignesPanier().map(({ plat, qte }) => ({ id: plat.id, qty: qte }))
        : [],
      csrf: etat.config.token,
    };

    const erreurs = valider(donnees);
    afficherErreurs(erreurs);
    if (Object.keys(erreurs).length) {
      statut('Corrigez les champs signalés.', 'error');
      return;
    }

    const bouton = $('#booking-submit');
    bouton.disabled = true;
    statut('Envoi en cours…');

    try {
      const rep = await fetch(URL_RESA, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(donnees),
      });
      const res = await rep.json();

      if (res.token) etat.config.token = res.token;     // jeton renouvelé par le serveur

      if (rep.ok && res.ok) {
        statut(res.message, 'ok');
        form.reset();
        $('#f-couverts').value = '2';
        $('#f-precommande').checked = true;
        afficherErreurs({});
        if (donnees.precommande.length) viderPanier();
      } else {
        afficherErreurs(res.erreurs || {});
        statut(res.message || 'La réservation a échoué.', 'error');
      }
    } catch {
      statut('Connexion impossible avec le serveur. Réessayez dans un instant.', 'error');
    } finally {
      bouton.disabled = false;
    }
  }

  /* ======================================================================
     4. ÉVÉNEMENTS (délégation : un seul écouteur par zone)
     ====================================================================== */
  function brancher() {
    // Filtres de catégorie
    $('#filters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filtre]');
      if (!b) return;
      etat.filtre = b.dataset.filtre;
      afficherFiltres();
      afficherMenu();
    });

    // Boutons « Ajouter » (carte et ardoise)
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-action="ajouter"]');
      if (b) ajouter(b.dataset.id);
    });

    // Boutons + / − du panier
    $('#cart-items').addEventListener('click', (e) => {
      const b = e.target.closest('[data-action]');
      if (!b) return;
      changerQuantite(b.dataset.id, b.dataset.action === 'plus' ? 1 : -1);
    });

    $('#cart-clear').addEventListener('click', viderPanier);

    // Panier repliable sur mobile
    $('#cart-toggle').addEventListener('click', (e) => {
      const ouvert = $('#cart').classList.toggle('is-open');
      e.currentTarget.setAttribute('aria-expanded', String(ouvert));
    });
    // Le lien « Réserver avec ce panier » referme le tiroir mobile
    $('.cart__actions a').addEventListener('click', () => {
      $('#cart').classList.remove('is-open');
      $('#cart-toggle').setAttribute('aria-expanded', 'false');
    });

    $('#booking-form').addEventListener('submit', envoyerReservation);
  }

  /* ---------- Démarrage ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    brancher();
    majPanier();
    chargerMenu();
    chargerConfigReservation();
  });
})();
