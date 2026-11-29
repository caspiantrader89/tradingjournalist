/* =========================================================
   AUTH — login / registrazione / logout con Firebase Auth
   ========================================================= */

let _lastUid = null;

function hideAllScreens() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('verify-email-screen').style.display = 'none';
  document.getElementById('app-shell').style.display = 'none';
}
function showApp() {
  hideAllScreens();
  document.getElementById('app-shell').style.display = 'flex';
}
function showLogin() {
  hideAllScreens();
  document.getElementById('login-screen').style.display = 'flex';
}
function showVerifyEmail(user) {
  hideAllScreens();
  document.getElementById('verify-email-address').textContent = user.email || '';
  document.getElementById('verify-email-screen').style.display = 'flex';
}

function translateAuthError(err) {
  const map = {
    'auth/invalid-email': 'Email non valida.',
    'auth/user-disabled': 'Questo utente è stato disabilitato.',
    'auth/user-not-found': 'Nessun account trovato con questa email.',
    'auth/wrong-password': 'Password errata.',
    'auth/email-already-in-use': 'Esiste già un account con questa email.',
    'auth/weak-password': 'Password troppo debole (minimo 8 caratteri).',
    'auth/invalid-credential': 'Email o password non corrette.',
    'auth/too-many-requests': 'Troppi tentativi falliti. Riprova più tardi.',
    'auth/network-request-failed': 'Errore di rete. Controlla la connessione.',
    'auth/popup-closed-by-user': 'Accesso annullato.',
    'auth/missing-email': 'Inserisci la tua email.',
    'auth/missing-password': 'Inserisci la password.',
    'auth/operation-not-allowed': 'Questo metodo di accesso non è abilitato.',
    'auth/internal-error': 'Errore interno. Riprova tra qualche istante.',
    'auth/requires-recent-login': 'Per questa operazione devi accedere di nuovo.',
  };
  return map[err.code] || 'Si è verificato un errore. Riprova; se continua, scrivi a info@tradejournalist.pro.';
}

function setLoginBusy(busy) {
  document.querySelectorAll('#login-screen button, #login-screen input').forEach(el => el.disabled = busy);
}

auth.onAuthStateChanged(async (user) => {
  const errBox = document.getElementById('login-error');
  if (errBox) errBox.textContent = '';

  // Logout o cambio utente dopo aver caricato un diario: ricarichiamo la
  // pagina, così in memoria e a schermo non resta nulla dell'utente precedente.
  if (_lastUid && (!user || user.uid !== _lastUid)) {
    _lastUid = null;
    window.firebaseUser = null;
    hideAllScreens();
    if (window.Journal && window.Journal.storage.hasUnsaved() &&
        window.confirm('La sessione è terminata e ci sono modifiche non salvate. Vuoi scaricare un backup prima di ricaricare?')) {
      downloadUnsavedBackup();
    }
    if (window.Journal) window.Journal.storage.reset();
    setTimeout(() => window.location.reload(), 300);
    return;
  }

  if (user) {
    window.firebaseUser = user;
    const label = document.getElementById('user-email-label');
    if (label) label.textContent = user.email || user.displayName || 'Account';

    if (!user.emailVerified) {
      showVerifyEmail(user);
      return;
    }

    showApp();

    if (_lastUid !== user.uid) {
      _lastUid = user.uid;
      if (typeof window.initJournal === 'function') {
        await window.initJournal();
      }
    }
  } else {
    window.firebaseUser = null;
    _lastUid = null;
    const loadError = document.getElementById('tj-load-error');
    if (loadError) loadError.remove();
    showLogin();
  }
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const pass = document.getElementById('login-password').value;
  const rememberMe = document.getElementById('remember-me').checked;
  const errBox = document.getElementById('login-error');
  errBox.textContent = '';
  if (!email || !pass) { errBox.textContent = 'Inserisci email e password.'; return; }
  setLoginBusy(true);
  try {
    const persistence = rememberMe
      ? firebase.auth.Auth.Persistence.LOCAL
      : firebase.auth.Auth.Persistence.SESSION;
    // Se il browser rifiuta lo storage richiesto (es. Safari in privato), Firebase
    // ripiega da solo su un'altra persistenza: il login non deve fallire per questo.
    try { await auth.setPersistence(persistence); }
    catch (perr) { console.warn('Persistenza non impostabile, uso quella di default', perr); }
    await auth.signInWithEmailAndPassword(email, pass);
  } catch (err) {
    errBox.textContent = translateAuthError(err);
  } finally {
    setLoginBusy(false);
  }
});

const forgotPasswordLink = document.getElementById('forgot-password-link');
forgotPasswordLink.addEventListener('click', async (e) => {
  e.preventDefault();
  const emailInput = document.getElementById('login-email');
  const email = emailInput.value.trim();
  const msgBox = document.getElementById('forgot-password-msg');
  msgBox.style.color = '';

  if (!email) {
    msgBox.style.color = 'var(--amber, #E0A23C)';
    msgBox.textContent = 'Inserisci prima la tua email nel campo sopra.';
    emailInput.focus();
    return;
  }

  msgBox.style.color = 'var(--text-dim, #8592A3)';
  msgBox.textContent = 'Invio in corso...';
  forgotPasswordLink.style.pointerEvents = 'none';
  forgotPasswordLink.style.opacity = '0.6';

  try {
    await auth.sendPasswordResetEmail(email);
    msgBox.style.color = 'var(--green, #33C48B)';
    msgBox.textContent = 'Ti abbiamo inviato un link per reimpostare la password. Controlla la posta (e lo spam).';
  } catch (err) {
    msgBox.style.color = 'var(--red, #F14D68)';
    msgBox.textContent = translateAuthError(err);
  } finally {
    forgotPasswordLink.style.pointerEvents = '';
    forgotPasswordLink.style.opacity = '';
  }
});

document.getElementById('logout-btn').addEventListener('click', () => {
  if (window.Journal && window.Journal.storage.hasUnsaved() &&
      !window.confirm('Ci sono modifiche non ancora salvate: uscendo andranno perse. Uscire comunque?')) return;
  if (window.Journal) window.Journal.storage.dirty = false;
  auth.signOut();
});

/* ---------- Verifica email ---------- */

const verifyRefreshBtn = document.getElementById('verify-refresh-btn');
if (verifyRefreshBtn) verifyRefreshBtn.addEventListener('click', async () => {
  if (verifyRefreshBtn.disabled) return; // evita il doppio click: initJournal non deve partire due volte
  verifyRefreshBtn.disabled = true;
  const msg = document.getElementById('verify-msg');
  msg.style.color = '';
  msg.textContent = 'Controllo in corso...';
  try {
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true); // le regole Firestore leggono il token
    if (auth.currentUser.emailVerified) {
      _lastUid = null; // forza il ricaricamento del diario dopo la verifica
      showApp();
      if (typeof window.initJournal === 'function') {
        _lastUid = auth.currentUser.uid;
        await window.initJournal();
      }
    } else {
      msg.style.color = 'var(--amber, #E0A23C)';
      msg.textContent = 'Email non ancora confermata. Controlla la posta (e lo spam).';
    }
  } catch (e) {
    msg.style.color = 'var(--red, #F14D68)';
    msg.textContent = 'Errore durante il controllo. Riprova.';
  } finally {
    verifyRefreshBtn.disabled = false;
  }
});

const verifyResendBtn = document.getElementById('verify-resend-btn');
if (verifyResendBtn) verifyResendBtn.addEventListener('click', async () => {
  const msg = document.getElementById('verify-msg');
  msg.style.color = '';
  msg.textContent = 'Invio in corso...';
  try {
    await auth.currentUser.sendEmailVerification();
    msg.style.color = 'var(--green, #33C48B)';
    msg.textContent = 'Email inviata di nuovo.';
  } catch (err) {
    if (err && err.code === 'auth/too-many-requests') {
      msg.style.color = 'var(--amber, #E0A23C)';
      msg.textContent = 'Hai richiesto troppe email in poco tempo. Riprova tra qualche minuto.';
    } else {
      msg.style.color = 'var(--red, #F14D68)';
      msg.textContent = 'Errore durante l\'invio. Riprova.';
    }
  }
});

const verifyLogoutLink = document.getElementById('verify-logout-link');
if (verifyLogoutLink) verifyLogoutLink.addEventListener('click', (e) => {
  e.preventDefault();
  auth.signOut();
});

/* ---------- Pannello "Privacy e dati" ---------- */

function openPrivacyPanel() {
  const backdrop = document.getElementById('privacy-panel-backdrop');
  const msg = document.getElementById('privacy-panel-msg');
  msg.textContent = '';
  backdrop.classList.add('active');
  if (window.firebaseUser) {
    const toggle = document.getElementById('marketing-pref-toggle');
    toggle.disabled = true; // finché non conosciamo il valore reale, non lo si può cambiare
    db.collection('users').doc(window.firebaseUser.uid).get()
      .then(snap => {
        const data = snap.exists ? snap.data() : {};
        toggle.checked = !!data.marketingConsent;
        toggle.disabled = false;
      })
      .catch(() => {
        msg.textContent = 'Impossibile leggere la preferenza salvata. Riprova più tardi.';
      });
  }
}
function closePrivacyPanel() {
  document.getElementById('privacy-panel-backdrop').classList.remove('active');
}

const openPrivacyLink = document.getElementById('open-privacy-panel-link');
if (openPrivacyLink) openPrivacyLink.addEventListener('click', (e) => { e.preventDefault(); openPrivacyPanel(); });

const closePrivacyBtn = document.getElementById('close-privacy-panel-btn');
if (closePrivacyBtn) closePrivacyBtn.addEventListener('click', closePrivacyPanel);

const privacyBackdrop = document.getElementById('privacy-panel-backdrop');
if (privacyBackdrop) privacyBackdrop.addEventListener('click', (e) => { if (e.target === privacyBackdrop) closePrivacyPanel(); });

const openCookiePrefsLink = document.getElementById('open-cookie-prefs-link');
if (openCookiePrefsLink) openCookiePrefsLink.addEventListener('click', (e) => {
  e.preventDefault();
  if (window.CookieConsent) window.CookieConsent.openPreferences();
});

const saveMarketingBtn = document.getElementById('save-marketing-pref-btn');
if (saveMarketingBtn) saveMarketingBtn.addEventListener('click', async () => {
  const msg = document.getElementById('privacy-panel-msg');
  if (!window.firebaseUser) return;
  const checked = document.getElementById('marketing-pref-toggle').checked;
  msg.style.color = '';
  msg.textContent = 'Salvataggio...';
  try {
    await db.collection('users').doc(window.firebaseUser.uid).set({
      marketingConsent: checked,
      marketingConsentAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    msg.style.color = 'var(--green, #33C48B)';
    msg.textContent = 'Preferenza salvata.';
  } catch (e) {
    msg.style.color = 'var(--red, #F14D68)';
    msg.textContent = 'Errore nel salvataggio. Riprova.';
  }
});

const exportBtn = document.getElementById('export-data-btn');
if (exportBtn) exportBtn.addEventListener('click', async () => {
  const msg = document.getElementById('privacy-panel-msg');
  if (!window.firebaseUser) return;
  msg.style.color = '';
  msg.textContent = 'Preparazione export...';
  try {
    const uid = window.firebaseUser.uid;
    const [userSnap, journalSnap, consentSnap] = await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('journals').doc(uid).get(),
      db.collection('consents').doc(uid).get().catch(() => null)
    ]);
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      account: { uid, email: window.firebaseUser.email },
      profile: userSnap.exists ? userSnap.data() : null,
      journal: journalSnap.exists ? journalSnap.data() : null,
      cookieConsent: (consentSnap && consentSnap.exists) ? consentSnap.data() : null
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tradejournalist-dati-' + uid.slice(0, 6) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    msg.style.color = 'var(--green, #33C48B)';
    msg.textContent = 'Export scaricato.';
  } catch (e) {
    console.error(e);
    msg.style.color = 'var(--red, #F14D68)';
    msg.textContent = 'Errore durante l\'export. Riprova.';
  }
});

const deleteBtn = document.getElementById('delete-account-btn');
if (deleteBtn) deleteBtn.addEventListener('click', async () => {
  const msg = document.getElementById('privacy-panel-msg');
  if (!window.firebaseUser) return;
  const passInput = document.getElementById('delete-account-password');
  const password = passInput ? passInput.value : '';
  if (!password) {
    msg.style.color = 'var(--amber, #E0A23C)';
    msg.textContent = 'Per eliminare l\'account inserisci la tua password nel campo qui sopra.';
    if (passInput) passInput.focus();
    return;
  }
  const first = window.confirm('Questa operazione eliminerà definitivamente il tuo account e tutti i tuoi dati. Vuoi continuare?');
  if (!first) return;
  const second = window.confirm('Confermi in modo definitivo? Non sarà possibile recuperare i dati dopo questa azione.');
  if (!second) return;

  msg.style.color = '';
  msg.textContent = 'Verifica della password...';
  const user = auth.currentUser;
  const uid = user.uid;
  const storage = window.Journal && window.Journal.storage;
  let verified = false;
  let journalDeleted = false;
  let profileDeleted = false;
  deleteBtn.disabled = true;
  try {
    // 1) PRIMA si conferma l'identità: se fallisce non viene cancellato nulla
    const credential = firebase.auth.EmailAuthProvider.credential(user.email, password);
    await user.reauthenticateWithCredential(credential);

    msg.textContent = 'Eliminazione in corso...';
    // 2) blocca altri salvataggi, che ricreerebbero il diario
    if (storage) { await storage._queue; storage._ready = false; }
    // 3) dati (le regole Firestore richiedono l'utente ancora autenticato).
    //    Gli errori NON vengono ignorati: l'account resta e si può riprovare.
    // Prima il profilo, poi il diario: se il primo passo viene rifiutato
    // il diario resta intatto.
    verified = true;
    await db.collection('users').doc(uid).delete();
    profileDeleted = true;
    await db.collection('journals').doc(uid).delete();
    journalDeleted = true;
    // Nota: il documento in "consents" viene mantenuto come da Informativa Privacy
    // (prova del consenso ai fini di accountability, art. 5.2 GDPR).
    try { localStorage.removeItem('trading_journal_data:' + uid); } catch (e) { /* ignore */ }
    if (storage) { storage.dirty = false; storage._pending = 0; }
    // 4) infine l'account
    await user.delete();
    closePrivacyPanel();
  } catch (err) {
    console.error(err);
    msg.style.color = 'var(--red, #F14D68)';
    const code = err && err.code;
    // finché il diario esiste, i salvataggi tornano attivi
    if (storage && !journalDeleted) storage._ready = true;
    if (!verified) {
      msg.textContent = (code === 'auth/wrong-password' || code === 'auth/invalid-credential')
        ? 'Password errata. Non è stato cancellato nulla.'
        : 'Non riesco a verificare la tua identità. Non è stato cancellato nulla.';
    } else if (!journalDeleted) {
      msg.textContent = (profileDeleted ? 'Eliminazione non completata: il profilo è stato rimosso, il diario no. ' : 'Eliminazione non riuscita: il diario è intatto. ') +
        'Riprova oppure scrivi a info@tradejournalist.pro.';
    } else {
      // diario già cancellato: blocchiamo l'app invece di lasciarla in uno stato ingannevole
      window.alert('I tuoi dati sono stati cancellati, ma l\'account non è stato rimosso. Scrivi a info@tradejournalist.pro per completare l\'eliminazione. Ora verrai disconnesso.');
      auth.signOut();
    }
  } finally {
    deleteBtn.disabled = false;
    if (passInput) passInput.value = '';
  }
});
