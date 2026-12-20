/* Suivi des auditions : logique de l'application */

/* Étiquettes des cellules pour les tableaux empilés sur petit écran */
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent.replace(/[↑↓]/g,'')||''}}).observe(document,{childList:true,subtree:true});

{
/* ---------- Outils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const iso = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const today = () => iso(new Date());
const addDays = n => { const d = new Date(); d.setDate(d.getDate()+n); return iso(d); };
const MOIS = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const fdate = s => { if(!s) return ''; const [y,m,d] = s.split('-'); return `${+d} ${MOIS[+m-1]} ${y}`; };
const dayDiff = (a,b) => Math.round((new Date(a+'T12:00') - new Date(b+'T12:00')) / 864e5);
const parseMoney = s => { const n = parseFloat(String(s ?? '').replace(/\s/g,'').replace(/\$|€/g,'').replace(',', '.')); return isNaN(n) ? '' : Math.round(n*100)/100; };
const pct = (a,b) => b ? Math.round(a/b*100) : null;
const pctT = v => v === null ? '—' : `${v} %`;
const clone = o => JSON.parse(JSON.stringify(o));
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2000); };

/* ---------- État ---------- */
let profil = null;
let data = {recues:[], envoyees:[], selections:[], depenses:[]};
let mode = 'wait', col = null, loaded = false, onboarded = false, readOnly = false;
const LKEY = 'suivi-comediens-v1';
const clean = d => ({recues:[...(d?.recues||[])], envoyees:[...(d?.envoyees||[])], selections:[...(d?.selections||[])], depenses:[...(d?.depenses||[])]});
function money(n){ const c = profil?.devise || 'CAD'; try{ return (Number(n)||0).toLocaleString('fr-CA',{style:'currency',currency:c}); }catch(e){ return (Number(n)||0).toFixed(2)+' '+c; } }

/* ---------- Listes et champs ---------- */
const TYPES = ['Cinéma','Télévision','Série web','Théâtre','Publicité','Doublage / voix','Vidéoclip','Corporatif','Lecture / animation','Jeu vidéo / capture','Autre'];
const AUDS = ['Selftape','En personne','En ligne (direct)','Sans audition'];
const ROLES = ['1er rôle','2e rôle','3e rôle','Figuration','Voix','Autre'];
const ST_P = ['À envoyer','Audition prévue','Candidature envoyée','Décliné'];
const ST_E = ['En attente','Callback','Chemistry read','Rôle obtenu','Non retenu·e','Aucun retour'];
const ST_S = ['À facturer','Facturé','Payé','Non rémunéré'];
const UNIONS = ['UDA', 'ACTRA', 'SAG-AFTRA', 'Non-Union', 'Autres'];
const unionOpts = () => UNIONS;
const UNION_OLD = {'Non syndiqué':'Non-Union', 'Non-union':'Non-Union', 'Non syndiquée':'Non-Union', 'Autre':'Autres'};
const OV = f => f.ov || 'Autre';
const T = (k,l,t,x={}) => ({k,l,t,...x});
const PH = 'Nom, rôle, équipe…';
const P = {
  production:T('production','Nom du projet','text',{req:1}),
  statut:T('statut','Statut','select',{o:()=>ST_P}),
  type:T('type','Type du projet','select',{o:()=>TYPES, other:'typeAutre'}),
  union:T('union','Union','select',{o:unionOpts, other:'unionAutre', ov:'Autres'}),
  role:T('role','Rôle (nom du personnage)','text'),
  typeRole:T('typeRole','Type de rôle','select',{o:()=>ROLES}),
  source:T('source','Reçu de','text'),
  audition:T('audition','Audition','select',{o:()=>AUDS}),
  debut:T('debut','Date de tournage prévue','date'),
  lieu:T('lieu','Lieu de tournage prévu','text',{ph:'Studio, ville…'}),
  remunere:T('remunere','Rémunération','check',{text:'Projet rémunéré', hint:'Laissez la case vide si le projet n’est pas rémunéré.', amount:'cachet'}),
  deplacements:T('deplacements','Déplacements / hébergement','check',{text:'Déplacements/Hébergement couverts', hint:'Laissez la case vide s’ils ne sont pas couverts.'}),
  scenariste:T('scenariste','Scénariste','text',{w:1}),
  realisateur:T('realisateur','Réalisation','group',{ph:'Ajouter les coordonnées', sub:[T('realisateurNom','Prénom et nom','text'), T('realisateurCourriel','Courriel','email')]})
};
const CONTACTS = [T('producteurInfo','Producteur','contact'), T('client','Client','contact'), T('ressource','Personne-ressource','contact')];
const ALLC = [T('casting','Direction de casting','contact'), ...CONTACTS];
const CSUB = [T('nom','Prénom et nom','text'),T('entreprise','Entreprise / organisme','text'),T('courriel','Courriel','email'),T('tel','Téléphone','tel'),T('adresse','Adresse','text',{w:1}),T('autre','Autre (site web, poste, notes…)','text',{w:1})];
const hasC = o => o && typeof o === 'object' && CSUB.some(c => o[c.k]);
const cText = o => hasC(o) ? CSUB.map(c => o[c.k]).filter(Boolean).join(' · ') : '';
const NOTES = T('notes','Notes','textarea',{w:1});

const CATS = {
  recues:{tab:'Projets', title:'Projets reçus', kicker:'Appels, invitations et offres', dk:'dateRecue', sk:'statut', st:ST_P,
    intro:"Les projets qui arrivent par l'agence, une direction de casting ou directement. Passez-les en candidature quand vous envoyez votre selftape ou allez en audition.",
    fields:[T('dateRecue','Date reçue','date',{req:1}), T('echeance','Échéance / audition','date'),
      T('projetInfo','Projet','group',{open:1, sub:[P.production, P.statut, P.type, P.union, P.role, P.typeRole, P.source, P.audition, P.debut, P.lieu, P.remunere, P.deplacements, P.scenariste, P.realisateur]}),
      ...CONTACTS, NOTES],
    cols:['dateRecue','production','type','contacts','echeance','statut','notes']},
  envoyees:{tab:'Candidatures', title:'Candidatures envoyées', kicker:'Selftapes, auditions et soumissions', dk:'dateEnvoi', sk:'statut', st:ST_E,
    intro:"Chaque selftape, audition ou soumission envoyée, et la suite qu'elle a eue.<br>Quand vous décrochez le rôle, passez-la en rôle obtenu.",
    fields:[T('dateEnvoi',"Date d'envoi",'date',{req:1}), T('moyen','Audition','select',{o:()=>AUDS}), T('production','Production / projet','text',{req:1,w:1}),
      T('role','Rôle','text'), T('type','Type','select',{o:()=>TYPES, other:'typeAutre'}), T('contact','Personne-ressource','text'), T('statut','Statut','select',{o:()=>ST_E}), NOTES],
    cols:['dateEnvoi','production','type','moyen','contact','statut','notes']},
  selections:{tab:'Rôles obtenus', title:'Rôles obtenus', kicker:'Contrats, tournages et cachets', dk:'dateConfirmation', sk:'paiement', st:ST_S,
    intro:"Les rôles décrochés, avec les dates de tournage,<br>le cachet convenu et le suivi de la facturation.",
    fields:[T('dateConfirmation','Date de confirmation','date',{req:1}),
      T('projetInfo','Projet','group',{open:1, sub:[{...P.production, w:1}, P.type, P.union, P.role, P.typeRole, P.source, P.audition, P.debut,
        T('fin','Fin du tournage (si plusieurs jours)','date'), T('heure',"Heure d'appel",'time'), P.lieu,
        T('cachet','Cachet','money',{ph:'0,00'}), T('paiement','Paiement','select',{o:()=>ST_S}), T('facture','N° de facture','text'), T('datePaiement','Date de paiement','date'),
        P.deplacements, P.scenariste, P.realisateur]}),
      ...CONTACTS, NOTES],
    cols:['dateConfirmation','production','type','contacts','debut','cachet','paiement','notes']}
};
const ORDER = ['recues','envoyees','selections'];
const ALL = [...ORDER, 'depenses'];
const flatList = l => l.flatMap(f => f.t === 'group' ? flatList(f.sub) : [f]);
const fieldsOf = cat => flatList(CATS[cat].fields);
const CUR = () => ({EUR:'€', GBP:'£', CHF:'CHF'})[profil?.devise] || '$';
const COL = {dateRecue:'Reçu',echeance:'Échéance',production:'Projet',type:'Type',contacts:'Contacts',statut:'Statut',notes:'Notes',dateEnvoi:'Envoyée',moyen:'Audition',contact:'Personne-ressource',dateConfirmation:'Confirmé',debut:'Tournage',cachet:'Cachet',paiement:'Paiement'};
function fieldText(r,f){
  if(f.t === 'contact') return cText(r[f.k]);
  if(f.t === 'check') return r[f.k] === true ? f.text : r[f.k] === false ? 'Non' : '';
  if(f.other && r[f.k] === OV(f) && r[f.other]) return r[f.other];
  return String(r[f.k] ?? '');
}
const typeOf = r => r.type === 'Autre' && r.typeAutre ? r.typeAutre : r.type;
const unionOf = r => { const u = UNION_OLD[r.union] || r.union; return u === 'Autres' && r.unionAutre ? r.unionAutre : u; };
function pillClass(v){
  if(['Rôle obtenu','Payé','Candidature envoyée'].includes(v)) return 'ok';
  if(['À envoyer','À facturer','En attente'].includes(v)) return 'w';
  if(['Non retenu·e','Aucun retour','Décliné','Non rémunéré'].includes(v)) return 'no';
  return '';
}
function shootState(r){
  const t = today(), fin = r.fin && r.fin >= r.debut ? r.fin : r.debut;
  if(fin < t) return {l:'Tourné', c:'no', k:'past'};
  if(r.debut <= t) return {l: r.debut === fin ? 'Aujourd’hui' : 'En tournage', c:'ok', k:'now'};
  const n = dayDiff(r.debut, t);
  if(n === 1) return {l:'Demain', c:'w', k:'soon'};
  if(n <= 14) return {l:`Dans ${n} jours`, c:'w', k:'soon'};
  return {l:'Prévu', c:'', k:'later'};
}

/* ---------- Stockage : compte Supabase (privé) ou, sans configuration, ce navigateur ---------- */
const CFG = window.SUIVI_CONFIG || {};
let sb = null, user = null, recovering = false;
function localLoad(){ try{ const o = JSON.parse(localStorage.getItem(LKEY) || 'null'); if(o){ profil = o.profil || null; data = clean(o.data); } }catch(e){} }
function localSave(){ try{ localStorage.setItem(LKEY, JSON.stringify({profil, data})); return true; }catch(e){ toast('Ce navigateur refuse d’enregistrer : exportez une sauvegarde.'); return false; } }
function dbFail(e){
  console.error(e);
  if(e?.code === '23514') toast('Base de données à mettre à jour : exécutez mise-a-jour-depenses.sql dans Supabase.');
  else if(e?.status === 401 || /JWT|session/i.test(e?.message || '')) toast('Votre session a expiré. Reconnectez-vous.');
  else toast('Enregistrement impossible pour le moment. Vérifiez votre connexion et réessayez.');
}
const row = (cat, rec) => ({user_id:user.id, id:rec.id, cat, data:clone(rec), updated_at:new Date().toISOString()});
async function putEntry(cat, rec){
  if(mode === 'cloud'){ const {error} = await sb.from('entrees').upsert(row(cat, rec)); if(error) dbFail(error); }
  else localSave();
}
async function putMany(list){
  if(mode !== 'cloud'){ localSave(); return; }
  for(let i = 0; i < list.length; i += 300){ const {error} = await sb.from('entrees').upsert(list.slice(i, i+300).map(([c,r]) => row(c,r))); if(error){ dbFail(error); return; } }
}
async function delEntry(id){
  if(mode === 'cloud'){ const {error} = await sb.from('entrees').delete().eq('id', id); if(error) dbFail(error); }
  else localSave();
}
async function putProfil(){
  if(mode === 'cloud'){ const {error} = await sb.from('profils').upsert({user_id:user.id, data:clone(profil), updated_at:new Date().toISOString()}); if(error) dbFail(error); }
  else localSave();
}
function setNote(){
  const n = $('#note'), s = $('#store');
  if(!loaded){ n.textContent = 'Chargement de vos données…'; return; }
  let local = null;
  if(mode === 'cloud' && !ALL.some(c => data[c].length)){ try{ local = JSON.parse(localStorage.getItem(LKEY) || 'null'); }catch(e){} }
  const nLocal = local ? ALL.reduce((a,c) => a + (local.data?.[c]?.length || 0), 0) : 0;
  const ex = ALL.some(c => data[c].some(r => r.exemple));
  n.innerHTML = (ex ? '<span>Ces entrées sont des exemples.</span><button data-g="clearEx">Retirer les exemples</button>' : '')
    + (nLocal ? `<span>${nLocal} entrée(s) trouvée(s) dans ce navigateur.</span><button data-g="fromLocal">Les ajouter à mon compte</button>` : '');
  s.textContent = mode === 'cloud'
    ? `Connecté·e : ${user?.email || ''}. Vos données sont liées à votre compte et ne sont visibles par aucun autre utilisateur.`
    : 'Mode démonstration : les données restent dans ce navigateur seulement. Exportez une sauvegarde de temps à autre.';
}
let loadErr = '';
function loadFail(e){
  console.error(e); loadErr = 'Impossible de charger vos données pour le moment.';
  $('#note').innerHTML = `<span>${loadErr}</span><button data-g="reload">Réessayer</button>`;
}
async function loadCloud(){
  loadErr = ''; mode = 'cloud'; loaded = false; profil = null; data = clean(); render();
  const p = await sb.from('profils').select('data').maybeSingle();
  const rows = [];
  for(let from = 0; ; from += 1000){
    const r = await sb.from('entrees').select('id,cat,data').order('id').range(from, from + 999);
    if(r.error){ loadFail(r.error); return; }
    rows.push(...r.data); if(r.data.length < 1000) break;
  }
  if(p.error){ loadFail(p.error); return; }
  profil = p.data?.data || null;
  rows.forEach(r => { if(data[r.cat]) data[r.cat].push({...r.data, id:r.id}); });
  loaded = true; render();
  if(!profil){ openProfil(true); }
}

/* ---------- Connexion ---------- */
const ERR = [[/Error sending/i,'Le courriel n’a pas pu être envoyé. Réessayez dans quelques minutes.'], [/Invalid login credentials/i,'Courriel ou mot de passe incorrect.'], [/already registered|already been registered/i,'Un compte existe déjà avec ce courriel. Connectez-vous.'],
  [/Email not confirmed/i,'Confirmez d’abord votre adresse : ouvrez le courriel de confirmation reçu.'], [/at least|weak|Password should/i,'Mot de passe trop faible : au moins 8 caractères.'],
  [/rate limit|too many|security purposes/i,'Trop de tentatives. Patientez quelques minutes.'], [/invalid.*email|Unable to validate email/i,'Adresse courriel invalide.'], [/fetch|network/i,'Connexion impossible. Vérifiez Internet.']];
const frErr = e => (ERR.find(([r]) => r.test(e?.message || '')) || [0, e?.message || 'Erreur inattendue.'])[1];
const backUrl = () => location.origin + location.pathname;
const AUTH = {
  connexion:{t:'Connexion', b:'Se connecter', f:['email','pass'], l:[['inscription','Créer un compte'],['oubli','Mot de passe oublié ?']]},
  inscription:{t:'Créer votre compte', b:'Créer mon compte', f:['email','pass'], l:[['connexion','J’ai déjà un compte : me connecter']], p:'Bienvenue ! Créez votre compte gratuit avec votre courriel et un mot de passe. Vos données sont liées à votre compte et ne sont visibles par personne d’autre.'},
  oubli:{t:'Mot de passe oublié', b:'Recevoir le lien', f:['email'], l:[['connexion','Retour à la connexion']], p:'Nous vous enverrons un lien pour choisir un nouveau mot de passe.'},
  nouveau:{t:'Nouveau mot de passe', b:'Enregistrer', f:['pass'], l:[], p:'Choisissez votre nouveau mot de passe.'}
};
function showAuth(v, msg){
  document.body.classList.add('out'); const a = AUTH[v];
  $('#authView').innerHTML = `<div class="card authc"><div class="dh"><img class="logo" src="logo.svg" alt="Book It" width="127" height="36" style="height:36px;margin-bottom:12px"><h2 id="authT">${a.t}</h2></div><div class="authb">${a.p ? `<p class="hint">${a.p}</p>` : ''}
    <form id="authF" data-v="${v}" novalidate><div class="grid" style="grid-template-columns:1fr">
    ${a.f.includes('email') ? '<div class="f"><label for="a_email">Courriel</label><input id="a_email" type="email" autocomplete="email" required></div>' : ''}
    ${a.f.includes('pass') ? `<div class="f"><label for="a_pass">Mot de passe</label><input id="a_pass" type="password" minlength="8" autocomplete="${v === 'connexion' ? 'current-password' : 'new-password'}" required>${v !== 'connexion' ? '<span class="hint">Au moins 8 caractères.</span>' : ''}</div>` : ''}
    </div><p id="authMsg" class="amsg${msg ? ' ok' : ''}" role="status">${msg ? esc(msg) : ''}</p>
    <button class="btn main" style="width:100%;justify-content:center">${a.b}</button></form>
    <div class="alinks">${a.l.map(([k,t]) => `<button data-auth="${k}">${t}</button>`).join('')}</div></div></div>`;
  setTimeout(() => $('#authView input')?.focus(), 30);
}
function showApp(){ document.body.classList.remove('out'); $('#authView').innerHTML = ''; }
$('#authView').addEventListener('click', e => { const b = e.target.closest('[data-auth]'); if(b) showAuth(b.dataset.auth); });
$('#authView').addEventListener('submit', async e => {
  e.preventDefault(); const v = e.target.dataset.v, m = $('#authMsg'), btn = e.target.querySelector('button.main');
  const email = $('#a_email')?.value.trim(), pass = $('#a_pass')?.value;
  if($('#a_email') && !/^\S+@\S+\.\S+$/.test(email)){ m.textContent = 'Indiquez une adresse courriel valide.'; return; }
  if($('#a_pass') && v !== 'connexion' && pass.length < 8){ m.textContent = 'Le mot de passe doit avoir au moins 8 caractères.'; return; }
  btn.disabled = true; m.classList.add('ok'); m.textContent = 'Un instant…'; let r;
  try{
    if(v === 'connexion') r = await sb.auth.signInWithPassword({email, password:pass});
    if(v === 'inscription'){ r = await sb.auth.signUp({email, password:pass, options:{emailRedirectTo:backUrl()}});
      if(!r.error && !r.data.session){ showAuth('connexion', `Presque fini ! Ouvrez le courriel envoyé à ${email} et cliquez sur le lien de confirmation, puis connectez-vous.`); return; } }
    if(v === 'oubli'){ r = await sb.auth.resetPasswordForEmail(email, {redirectTo:backUrl()});
      if(!r.error){ showAuth('connexion', `Si un compte existe pour ${email}, un lien vient d’y être envoyé.`); return; } }
    if(v === 'nouveau'){ r = await sb.auth.updateUser({password:pass}); if(!r.error){ recovering = false; showApp(); toast('Mot de passe changé'); loadCloud(); return; } }
  }catch(err){ r = {error:err}; }
  btn.disabled = false; m.classList.remove('ok'); m.textContent = r?.error ? frErr(r.error) : '';
});
async function logout(){ await sb.auth.signOut(); }
async function deleteAccount(){
  await removeAllRecus();
  const {error} = await sb.rpc('supprimer_mon_compte'); if(error){ dbFail(error); return; }
  await sb.auth.signOut(); showAuth('connexion', 'Votre compte et toutes vos données ont été supprimés.');
}

async function init(){
  if(CFG.url && CFG.key && window.supabase?.createClient){
    sb = supabase.createClient(CFG.url, CFG.key);
    sb.auth.onAuthStateChange((ev, session) => {
      if(ev === 'PASSWORD_RECOVERY'){ recovering = true; showAuth('nouveau'); return; }
      if(recovering) return;
      const u = session?.user || null;
      if(u){ try{ localStorage.setItem('suivi_compte','1'); }catch{} if(!user || u.id !== user.id){ user = u; showApp(); setTimeout(loadCloud, 0); } }
      else { user = null; profil = null; data = clean(); loaded = false; mode = 'cloud'; renderHead(); if(ev === 'INITIAL_SESSION') showAuth(localStorage.getItem('suivi_compte') ? 'connexion' : 'inscription'); else if(ev === 'SIGNED_OUT') showAuth('connexion', 'Vous êtes déconnecté·e. À bientôt !'); else showAuth('connexion'); }
    });
  }else{
    mode = 'local'; localLoad(); loaded = true; render();
    if(!profil && !onboarded){ onboarded = true; openProfil(true); }
  }
}

/* ---------- Interface ---------- */
let current = 'recues', year = 'all';
const sortS = {recues:{k:'dateRecue',asc:false}, envoyees:{k:'dateEnvoi',asc:false}, selections:{k:'dateConfirmation',asc:false}, depenses:{k:'date',asc:false}};
const query = {recues:'',envoyees:'',selections:'',depenses:''}, sfilt = {recues:'',envoyees:'',selections:'',depenses:''};
const inYear = (cat,r,y=year) => y === 'all' || (r[CATS[cat].dk] || '').startsWith(y);

function renderHead(){
  const p = profil || {};
  $('#name').textContent = p.nom || 'Mon suivi';
  $('#kind').textContent = p.titre || ''; $('#kind').hidden = !p.titre;
  $('#meta').textContent = [p.agence ? 'Agence : ' + p.agence : '', p.unions, p.ville].filter(Boolean).join(' · ');
  document.title = p.nom ? `Book It · ${p.nom}` : 'Book It';
  const ys = new Set([String(new Date().getFullYear())]);
  ORDER.forEach(c => data[c].forEach(r => { const d = r[CATS[c].dk]; if(d) ys.add(d.slice(0,4)); }));
  data.depenses.forEach(r => { if(r.date) ys.add(r.date.slice(0,4)); });
  const sel = $('#year');
  sel.innerHTML = '<option value="all">Toutes les années</option>' + [...ys].sort().reverse().map(y => `<option>${esc(y)}</option>`).join('');
  sel.value = year; if(sel.value !== year){ year = 'all'; sel.value = 'all'; }
  const R = data.recues.filter(r => inYear('recues',r)), E = data.envoyees.filter(r => inYear('envoyees',r)), S = data.selections.filter(r => inYear('selections',r));
  const tot = S.reduce((a,r) => a + (Number(r.cachet)||0), 0), paid = S.filter(r => r.paiement === 'Payé').reduce((a,r) => a + (Number(r.cachet)||0), 0);
  const wait = E.filter(r => ['En attente','Callback','Chemistry read'].includes(r.statut)).length;
  const t = today(), up = data.selections.filter(r => r.debut && (r.fin && r.fin >= r.debut ? r.fin : r.debut) >= t).sort((a,b) => a.debut.localeCompare(b.debut));
  $('#stats').innerHTML = `
    <div class="stat"><div class="lab">Projets</div><div class="n">${R.length}</div><div class="s">${R.filter(r => r.statut === 'À envoyer').length} à envoyer</div></div>
    <div class="stat"><div class="lab">Candidatures</div><div class="n">${E.length}</div><div class="s">${wait} en attente de réponse</div></div>
    <div class="stat"><div class="lab">Rôles obtenus</div><div class="n">${S.length}</div><div class="s">Taux : ${pctT(pct(S.length, E.length))}</div></div>
    <div class="stat"><div class="lab">Tournages à venir</div><div class="n">${up.length}</div><div class="s">${up[0] ? `Prochain : ${fdate(up[0].debut)} · ${esc(up[0].production)}` : 'Aucun prévu'}</div></div>
    <div class="stat hl"><div class="lab">Cachets</div><div class="n">${money(tot)}</div><div class="s">${money(paid)} reçus<br>${money(tot-paid)} à recevoir</div></div>`;
}
const SHORT = {recues:'Projets', envoyees:'Candidatures', selections:'Rôles'};
const BICON = '<svg width="16" height="13" viewBox="0 0 16 13" aria-hidden="true"><rect x="1" y="7" width="3" height="6" rx="1" fill="currentColor"/><rect x="6.5" y="3.5" width="3" height="9.5" rx="1" fill="currentColor"/><rect x="12" y="0" width="3" height="13" rx="1" fill="currentColor"/></svg>';
function renderTabs(){
  $('#tabs').innerHTML = ORDER.map(c => `<button class="tab" role="tab" aria-selected="${c===current}" data-cat="${c}"><span class="tl">${CATS[c].tab}</span><span class="ts">${SHORT[c]}</span><span class="c">${data[c].filter(r => inYear(c,r)).length}</span></button>`).join('')
    + `<button class="tab" role="tab" aria-selected="${current==='depenses'}" data-cat="depenses"><span class="tl">Dépenses</span><span class="ts">Dépenses</span><span class="c">${data.depenses.filter(r => depInYear(r)).length}</span></button>`
    + `<button class="tab bil" role="tab" aria-selected="${current==='bilan'}" data-cat="bilan">Bilan<span class="c bi">${BICON}</span></button>`;
  document.body.classList.toggle('can-add', (current === 'recues' || current === 'depenses') && loaded && !readOnly);
  $('#fab').setAttribute('aria-label', current === 'depenses' ? 'Nouvelle dépense' : 'Nouveau projet');
}
function cell(cat,k,r){
  const v = r[k];
  switch(k){
    case 'production': {
      const role = [r.role, r.typeRole].filter(Boolean).map(esc).join(' · ');
      const real = r.realisateurNom || r.realisateurCourriel ? `<small>Réalisation : ${esc(r.realisateurNom || r.realisateurCourriel)}</small>` : '';
      const prevu = cat === 'recues' ? [r.debut ? fdate(r.debut) : '', r.lieu].filter(Boolean).map(esc).join(' · ') : '';
      const tags = [unionOf(r) ? `<span class="pill">${esc(unionOf(r))}</span>` : '', r.audition ? `<span class="pill">${esc(r.audition)}</span>` : '',
        r.remunere === true ? `<span class="pill ok">Rémunéré${r.cachet !== '' && r.cachet != null ? ' · ' + money(r.cachet) : ''}</span>` : r.remunere === false && cat === 'recues' ? '<span class="pill no">Non rémunéré</span>' : '',
        r.deplacements === true ? '<span class="pill ok">Dépl. couverts</span>' : ''].join('');
      return `<td class="prod">${esc(r.production)}${role ? `<small class="rl">${role}</small>` : ''}${real}${prevu ? `<small>Tournage prévu : ${prevu}</small>` : ''}${tags ? `<span class="tags">${tags}</span>` : ''}</td>`;
    }
    case 'statut': case 'paiement': return `<td>${v ? `<span class="pill ${pillClass(v)}">${esc(v)}</span>` : ''}</td>`;
    case 'cachet': return `<td class="num">${v !== '' && v != null ? money(v) : ''}</td>`;
    case 'type': return `<td>${esc(typeOf(r))}</td>`;
    case 'notes': return `<td class="notes">${esc(v)}</td>`;
    case 'debut': {
      if(!r.debut) return '<td><span class="pill">Date à confirmer</span></td>';
      const st = shootState(r), det = [r.heure ? r.heure.replace(':',' h ') : '', r.lieu].filter(Boolean).map(esc).join(' · ');
      return `<td class="tour"><span class="dd">${fdate(r.debut)}${r.fin && r.fin !== r.debut ? '<br>→ ' + fdate(r.fin) : ''}</span>${det ? `<small>${det}</small>` : ''}<span class="pill ${st.c}">${st.l}</span></td>`;
    }
    case 'contacts': {
      const parts = ALLC.filter(f => hasC(r[f.k])).map(f => { const o = r[f.k];
        return `<div><b>${f.l}</b>${esc([o.nom, o.entreprise].filter(Boolean).join(' · ') || '—')}${o.courriel ? `<br><span>${esc(o.courriel)}</span>` : ''}${o.tel ? `<br><span>${esc(o.tel)}</span>` : ''}</div>`; });
      return `<td class="ct">${r.source ? `<div><b>Reçu de</b>${esc(r.source)}</div>` : ''}${parts.join('')}</td>`;
    }
    default: return /^date|echeance/.test(k) ? `<td class="d">${fdate(v)}</td>` : `<td>${esc(v)}</td>`;
  }
}
function rowsFor(cat){
  const cfg = CATS[cat], q = query[cat].toLowerCase(), fl = fieldsOf(cat);
  let rows = data[cat].filter(r => inYear(cat,r));
  if(sfilt[cat]) rows = rows.filter(r => r[cfg.sk] === sfilt[cat]);
  if(q) rows = rows.filter(r => fl.some(f => fieldText(r,f).toLowerCase().includes(q)));
  const {k,asc} = sortS[cat];
  const val = r => k === 'contacts' ? [r.source, ...ALLC.map(f => cText(r[f.k]))].filter(Boolean).join(' ') : k === 'type' ? typeOf(r) || '' : (r[k] ?? '');
  return rows.sort((a,b) => { if(k === 'cachet'){ const x = Number(a.cachet)||0, y = Number(b.cachet)||0; return asc ? x-y : y-x; }
    return asc ? String(val(a)).localeCompare(String(val(b)),'fr') : String(val(b)).localeCompare(String(val(a)),'fr'); });
}
const EMPTY = {recues:'Ajoutez un premier projet avec « + Nouveau projet ».', envoyees:'Les candidatures arrivent ici quand vous cliquez sur « → Envoyée » dans Projets.', selections:'Les rôles arrivent ici quand vous cliquez sur « → Rôle obtenu » dans Candidatures.'};
const EMPTY_M = {recues:'Ajoutez un premier projet avec le bouton « + » en bas de l’écran.', envoyees:'Les candidatures arrivent ici quand vous touchez « → Envoyée » dans Projets.', selections:'Les rôles arrivent ici quand vous touchez « → Rôle obtenu » dans Candidatures.'};
/* Version mobile : fiches au lieu du tableau sur les petits écrans */
const MQ = matchMedia('(max-width:760px)');
const DLAB = {recues:'Reçu le', envoyees:'Envoyée le', selections:'Confirmé le'};
const SORTS = {
  recues:[['dateRecue',0,'Plus récents'],['dateRecue',1,'Plus anciens'],['echeance',1,'Échéance'],['production',1,'Projet (A → Z)'],['statut',1,'Statut']],
  envoyees:[['dateEnvoi',0,'Plus récentes'],['dateEnvoi',1,'Plus anciennes'],['production',1,'Projet (A → Z)'],['statut',1,'Statut']],
  selections:[['dateConfirmation',0,'Plus récents'],['dateConfirmation',1,'Plus anciens'],['debut',1,'Date de tournage'],['cachet',0,'Cachet le plus élevé'],['paiement',1,'Paiement'],['production',1,'Projet (A → Z)']]};
function sortSelect(cat){
  const s = sortS[cat], cur = `${s.k}|${s.asc ? 1 : 0}`, opts = SORTS[cat];
  const known = opts.some(([k,a]) => `${k}|${a}` === cur);
  return `<select data-so="${cat}" aria-label="Trier">${known ? '' : `<option value="${esc(cur)}" selected>Tri : ${esc(COL[s.k] || s.k)}</option>`}${opts.map(([k,a,l]) => `<option value="${k}|${a}" ${`${k}|${a}` === cur ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
}
function mcard(cat, r, ro){
  const st = r[CATS[cat].sk], id = esc(r.id);
  const role = [r.role, r.typeRole].filter(Boolean).map(esc).join(' · ');
  const aud = cat === 'envoyees' ? '' : r.audition;
  const tags = [typeOf(r) ? `<span class="pill">${esc(typeOf(r))}</span>` : '', unionOf(r) ? `<span class="pill">${esc(unionOf(r))}</span>` : '', aud ? `<span class="pill">${esc(aud)}</span>` : '',
    r.remunere === true ? `<span class="pill ok">Rémunéré${r.cachet !== '' && r.cachet != null && cat !== 'selections' ? ' · ' + money(r.cachet) : ''}</span>` : r.remunere === false && cat === 'recues' ? '<span class="pill no">Non rémunéré</span>' : '',
    r.deplacements === true ? '<span class="pill ok">Dépl. couverts</span>' : ''].join('');
  const info = [], add = (l, v) => { if(v) info.push(`<div><dt>${l}</dt><dd>${v}</dd></div>`); };
  if(cat === 'recues'){ add('Échéance', fdate(r.echeance)); add('Tournage prévu', [r.debut ? fdate(r.debut) : '', r.lieu].filter(Boolean).map(esc).join(' · ')); }
  if(cat === 'envoyees'){ add('Audition', esc(r.moyen)); add('Personne-ressource', esc(r.contact)); }
  if(cat === 'selections'){
    if(r.debut){ const s = shootState(r), det = [r.heure ? r.heure.replace(':',' h ') : '', r.lieu].filter(Boolean).map(esc).join(' · ');
      add('Tournage', `${fdate(r.debut)}${r.fin && r.fin !== r.debut ? ' → ' + fdate(r.fin) : ''}${det ? '<br>' + det : ''}<br><span class="pill ${s.c}">${s.l}</span>`); }
    else add('Tournage', '<span class="pill">Date à confirmer</span>');
    add('Cachet', r.cachet !== '' && r.cachet != null ? `<strong>${money(r.cachet)}</strong>` : '');
    add('Facture', [esc(r.facture), r.datePaiement ? `${r.paiement === 'Payé' ? 'payée' : 'paiement prévu'} le ${fdate(r.datePaiement)}` : ''].filter(Boolean).join(' · '));
  }
  add('Réalisation', r.realisateurNom || r.realisateurCourriel ? `${esc(r.realisateurNom || '')}${r.realisateurCourriel ? ` <a href="mailto:${esc(r.realisateurCourriel)}">${r.realisateurNom ? '✉ Écrire' : esc(r.realisateurCourriel)}</a>` : ''}` : '');
  add('Scénario', esc(r.scenariste));
  const cs = ALLC.filter(f => hasC(r[f.k])).map(f => { const o = r[f.k];
    const links = [o.tel ? `<a href="tel:${esc(o.tel.replace(/[^\d+]/g,''))}">☎ ${esc(o.tel)}</a>` : '', o.courriel ? `<a href="mailto:${esc(o.courriel)}">✉ ${esc(o.courriel)}</a>` : ''].join('');
    return `<div class="cx"><b>${f.l}</b><span class="cn">${esc([o.nom, o.entreprise].filter(Boolean).join(' · ') || '—')}</span>${links ? `<span class="cl">${links}</span>` : ''}${o.adresse ? `<span class="cl">${esc(o.adresse)}</span>` : ''}${o.autre ? `<span class="cl">${esc(o.autre)}</span>` : ''}</div>`; });
  if(r.source) cs.unshift(`<div class="cx"><b>Reçu de</b><span class="cn">${esc(r.source)}</span></div>`);
  let mv = '';
  if(!ro && cat === 'recues' && !['Candidature envoyée','Décliné'].includes(r.statut)) mv = `<button class="ico mv" data-act="toEnv" data-id="${id}">→ Envoyée</button>`;
  if(!ro && cat === 'envoyees' && r.statut !== 'Rôle obtenu') mv = `<button class="ico mv" data-act="toSel" data-id="${id}">→ Rôle obtenu</button>`;
  return `<article class="card mc-card">
    <div class="c-top"><span>${DLAB[cat]} ${fdate(r[CATS[cat].dk])}</span>${st ? `<span class="pill ${pillClass(st)}">${esc(st)}</span>` : ''}</div>
    <h3 class="c-title">${esc(r.production) || 'Sans titre'}</h3>${role ? `<div class="c-role">${role}</div>` : ''}
    ${tags ? `<div class="tags">${tags}</div>` : ''}${info.length ? `<dl class="c-info">${info.join('')}</dl>` : ''}
    ${cs.length ? `<details class="c-contacts"><summary>Contacts (${cs.length})</summary>${cs.join('')}</details>` : ''}
    ${r.notes ? `<p class="c-notes">${esc(r.notes)}</p>` : ''}
    ${ro ? '' : `<div class="c-acts">${mv}<button class="ico" data-act="edit" data-id="${id}">Modifier</button><button class="ico x" data-act="del" data-id="${id}" aria-label="Supprimer">✕</button></div><div class="c-dep">${depBtn(cat, r)}</div>`}
  </article>`;
}
function renderPanel(cat){
  const cfg = CATS[cat], rows = rowsFor(cat), s = sortS[cat], ro = readOnly || !loaded, m = MQ.matches;
  let empty = '';
  if(!rows.length){
    const none = !data[cat].length, first = none && !ALL.some(c => data[c].length);
    empty = `<div class="empty"><h3>${none ? 'Rien pour l’instant' : 'Aucun résultat'}</h3>${none ? (m ? EMPTY_M : EMPTY)[cat] : 'Essayez une autre recherche, un autre statut ou une autre année.'}
      ${first && loaded && !readOnly ? '<br><button class="btn" data-g="samples">Voir avec des exemples</button>' : ''}</div>`;
  }
  const total = cat === 'selections' && rows.length ? money(rows.reduce((a,r) => a + (Number(r.cachet)||0), 0)) : '';
  let list;
  if(m){
    list = `<div class="mcards">${total ? `<div class="total-bar"><span class="lab">Total des cachets affichés</span><strong>${total}</strong></div>` : ''}${rows.length ? rows.map(r => mcard(cat, r, ro)).join('') : empty}</div>`;
  }else{
    const head = cfg.cols.map(k => `<th data-sort="${k}" class="${s.k===k ? 'on'+(s.asc?' asc':'') : ''}">${COL[k]}</th>`).join('') + '<th class="nc"></th>';
    const body = !rows.length ? `<tr><td colspan="${cfg.cols.length+1}">${empty}</td></tr>` : rows.map(r => {
      let mv = '';
      if(!ro && cat === 'recues' && !['Candidature envoyée','Décliné'].includes(r.statut)) mv = `<button class="ico mv" data-act="toEnv" data-id="${esc(r.id)}" title="Copier dans les candidatures envoyées">→ Envoyée</button>`;
      if(!ro && cat === 'envoyees' && r.statut !== 'Rôle obtenu') mv = `<button class="ico mv" data-act="toSel" data-id="${esc(r.id)}" title="Copier dans les rôles obtenus">→ Rôle obtenu</button>`;
      return `<tr>${cfg.cols.map(k => cell(cat,k,r)).join('')}<td><div class="acts">${ro ? '' : `<div class="ar"><button class="ico" data-act="edit" data-id="${esc(r.id)}">Modifier</button><button class="ico x" data-act="del" data-id="${esc(r.id)}" aria-label="Supprimer">✕</button></div>`}${mv}${ro ? '' : depBtn(cat, r)}</div></td></tr>`;
    }).join('');
    let foot = '';
    if(total){ const i = cfg.cols.indexOf('cachet');
      foot = `<tfoot><tr><td colspan="${i}">Total des cachets affichés</td><td class="num">${total}</td><td colspan="${cfg.cols.length-i}"></td></tr></tfoot>`; }
    list = `<div class="card tw"><table class="stack"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`;
  }
  return `<section data-cat="${cat}"><div class="phead"><div><div class="lab">${cfg.kicker}</div><h2>${cfg.title}</h2><p>${cfg.intro}</p></div>
    <div class="filters">${cat === 'recues' && !ro ? '<button class="btn main" data-act="add">+ Nouveau projet</button>' : ''}
      <input type="search" placeholder="Rechercher…" value="${esc(query[cat])}" data-q="${cat}" aria-label="Rechercher">
      <select data-sf="${cat}" aria-label="Filtrer par statut"><option value="">Tous les statuts</option>${cfg.st.map(o => `<option ${sfilt[cat]===o?'selected':''}>${o}</option>`).join('')}</select>${m ? sortSelect(cat) : ''}</div></div>
    ${list}</section>`;
}
/* ---------- Bilan ---------- */
function dossiers(y){
  const R = data.recues.filter(r => inYear('recues',r,y)), E = data.envoyees.filter(r => inYear('envoyees',r,y)), S = data.selections.filter(r => inYear('selections',r,y));
  const pIds = new Set(data.recues.map(p => p.id)), eIds = new Set(data.envoyees.map(e => e.id)), D = [];
  R.forEach(p => { const envs = data.envoyees.filter(e => e.projetId === p.id);
    const obt = data.selections.some(s => s.projetId === p.id) || envs.some(e => e.statut === 'Rôle obtenu');
    D.push({src:p, env: obt || envs.length > 0 || p.statut === 'Candidature envoyée', obt}); });
  E.filter(e => !(e.projetId && pIds.has(e.projetId))).forEach(e => D.push({src:{type:e.type, typeAutre:e.typeAutre, audition:e.moyen}, env:true, obt:e.statut === 'Rôle obtenu'}));
  S.filter(s => !(s.projetId && pIds.has(s.projetId)) && !(s.envoiId && eIds.has(s.envoiId))).forEach(s => D.push({src:s, env:true, obt:true}));
  return {R,E,S,D};
}
function renderBilan(){
  const {R,E,S,D} = dossiers(year), titre = year === 'all' ? 'toutes les années' : year;
  const mx = Math.max(R.length, E.length, S.length, 1);
  const step = (l,n,c) => `<div class="row"><span>${l}</span><span class="trk"><span class="bar ${c}" style="width:${Math.max(n/mx*100, n?3:0)}%"></span></span><span class="rn"><b>${n}</b></span></div>`;
  const parcours = `<article class="card bc"><div class="lab">Le parcours</div><h3>De la réception au rôle obtenu</h3>
    ${step('Projets reçus', R.length, '')}${step('Candidatures', E.length, '')}${step('Rôles obtenus', S.length, 't')}
    <p class="bn">${pctT(pct(E.length,R.length))} des projets ont mené à une candidature, et ${pctT(pct(S.length,E.length))} des candidatures à un rôle.${S.length > E.length ? ' Certains rôles ont été entrés directement, sans candidature : les taux sont approximatifs.' : ''}</p></article>`;
  const val = r => Number(r.cachet)||0, tot = S.reduce((a,r) => a+val(r), 0), paye = S.filter(r => r.paiement === 'Payé').reduce((a,r) => a+val(r), 0);
  const avec = S.filter(r => val(r) > 0);
  const cols = year === 'all'
    ? [...new Set(S.map(r => (r.dateConfirmation||'').slice(0,4)).filter(Boolean))].sort().map(y => ({l:y, v:S.filter(r => (r.dateConfirmation||'').startsWith(y)).reduce((a,r) => a+val(r), 0)}))
    : MOIS.map((m,i) => ({l:m.replace('.',''), v:S.filter(r => (r.dateConfirmation||'').slice(5,7) === String(i+1).padStart(2,'0')).reduce((a,r) => a+val(r), 0)}));
  const mc = Math.max(1, ...cols.map(c => c.v));
  const revenus = `<article class="card bc"><div class="lab">Les revenus</div><h3>Cachets des rôles obtenus</h3>
    <div class="tiles"><div class="tile"><span class="lab">Total</span><strong>${money(tot)}</strong></div><div class="tile"><span class="lab">Payé</span><strong>${money(paye)}</strong></div>
    <div class="tile"><span class="lab">À recevoir</span><strong>${money(tot-paye)}</strong></div><div class="tile"><span class="lab">Cachet moyen</span><strong>${money(avec.length ? tot/avec.length : 0)}</strong></div></div>
    <div class="sub">Cachets par ${year === 'all' ? 'année' : 'mois'} de confirmation</div>
    ${cols.length && tot ? `<div class="mc" role="img" aria-label="Cachets par période">${cols.map(c => `<div class="mcol" title="${c.l} : ${money(c.v)}"><span class="marea"><span class="mbar" style="height:${c.v/mc*100}%"></span></span><span class="ml">${c.l}</span></div>`).join('')}</div><div class="mlist">${cols.filter(c => c.v).map(c => `<span>${c.l} : <b>${money(c.v)}</b></span>`).join('')}</div>` : '<p class="bn">Aucun cachet pour cette période.</p>'}</article>`;
  const dims = [['Type de projet', d => typeOf(d.src)], ['Type de rôle', d => d.src.typeRole], ['Union', d => unionOf(d.src)], ['Audition', d => d.src.audition]];
  const envs = D.filter(d => d.env);
  const blocs = dims.map(([nom,get]) => { const g = {};
    envs.forEach(d => { const k = get(d); if(!k) return; (g[k] ||= {e:0,o:0}); g[k].e++; if(d.obt) g[k].o++; });
    const rows = Object.entries(g).map(([k,v]) => ({k, ...v, r:pct(v.o,v.e)})).sort((a,b) => b.r-a.r || b.e-a.e);
    return `<div><h4>${nom}</h4>${rows.length ? rows.map(x => `<div class="row"><span>${esc(x.k)}</span><span class="trk"><span class="bar t" style="width:${x.r}%"></span></span><span class="rn">${x.o}/${x.e} · ${x.r} %</span></div>`).join('') : '<p class="bn">Pas encore de données.</p>'}</div>`; }).join('');
  const marche = `<article class="card bc"><div class="lab">Ce qui fonctionne</div><h3>Taux de réussite par catégorie</h3><div class="rates">${blocs}</div>
    <p class="bn">Rôles obtenus ÷ candidatures. « 2/5 · 40 % » veut dire 2 rôles pour 5 candidatures.</p></article>`;
  const src = {}; D.forEach(d => { const k = (d.src.source||'').trim(); if(!k) return; (src[k] ||= {n:0,e:0,o:0}); src[k].n++; if(d.env) src[k].e++; if(d.obt) src[k].o++; });
  const sr = Object.entries(src).sort((a,b) => b[1].n - a[1].n);
  const sources = `<article class="card bc"><div class="lab">Les sources</div><h3>D'où viennent les occasions</h3>
    ${sr.length ? `<div class="tw"><table class="stack"><thead><tr><th class="nc">Reçu de</th><th class="nc">Projets</th><th class="nc">Candidatures</th><th class="nc">Rôles</th><th class="nc">Réussite</th></tr></thead><tbody>
      ${sr.map(([k,v]) => `<tr><td class="prod">${esc(k)}</td><td>${v.n}</td><td>${v.e}</td><td>${v.o}</td><td>${pctT(pct(v.o,v.e))}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="bn">Remplissez « Reçu de » dans vos projets pour voir quelles sources rapportent le plus.</p>'}</article>`;
  const avg = a => { const v = a.filter(x => x !== null && x >= 0); return v.length ? Math.round(v.reduce((s,x) => s+x, 0)/v.length) : null; };
  const dRE = avg(E.map(e => { const p = data.recues.find(x => x.id === e.projetId); return p && p.dateRecue && e.dateEnvoi ? dayDiff(e.dateEnvoi, p.dateRecue) : null; }));
  const dES = avg(S.map(s => { const e = data.envoyees.find(x => x.id === s.envoiId); return e && e.dateEnvoi && s.dateConfirmation ? dayDiff(s.dateConfirmation, e.dateEnvoi) : null; }));
  const j = v => v === null ? '—' : `${v} jour${v > 1 ? 's' : ''}`;
  const nr = E.filter(e => e.statut === 'Aucun retour').length, no = E.filter(e => e.statut === 'Non retenu·e').length;
  const T2 = S.filter(r => r.debut), jours = T2.reduce((a,r) => a + (r.fin && r.fin >= r.debut ? dayDiff(r.fin, r.debut) : 0) + 1, 0);
  const suivis = `<article class="card bc"><div class="lab">Les suivis</div><h3>Réponses, délais et tournages</h3><div class="tiles">
    <div class="tile"><span class="lab">Sans retour</span><strong>${pctT(pct(nr,E.length))}</strong><small>${nr} sur ${E.length}</small></div>
    <div class="tile"><span class="lab">Non retenu·e</span><strong>${pctT(pct(no,E.length))}</strong><small>${no} sur ${E.length}</small></div>
    <div class="tile"><span class="lab">Projet → candidature</span><strong>${j(dRE)}</strong><small>délai moyen</small></div>
    <div class="tile"><span class="lab">Candidature → rôle</span><strong>${j(dES)}</strong><small>délai moyen</small></div>
    <div class="tile"><span class="lab">Jours de tournage</span><strong>${jours}</strong><small>${T2.length} tournage${T2.length > 1 ? 's' : ''}</small></div></div></article>`;
  let comp;
  if(year === 'all') comp = '<p class="bn">Choisissez une année en haut de la page pour la comparer avec la précédente.</p>';
  else {
    const m = y => { const d = dossiers(y), t = d.S.reduce((a,r) => a+val(r), 0);
      return [['Projets reçus', d.R.length], ['Candidatures', d.E.length], ['Rôles obtenus', d.S.length], ['Taux de réussite', pct(d.S.length, d.E.length), 'pt'], ['Cachets', t, '$']]; };
    const prev = String(+year-1), a = m(prev), b = m(year);
    comp = !a[0][1] && !a[1][1] && !a[2][1] ? `<p class="bn">Pas de données pour ${prev}.</p>` : `<div class="tw"><table><thead><tr><th class="nc"></th><th class="nc">${prev}</th><th class="nc">${esc(year)}</th><th class="nc">Évolution</th></tr></thead><tbody>
      ${b.map((x,i) => { const av = a[i][1], bv = x[1], f = v => x[2] === '$' ? money(v) : x[2] === 'pt' ? pctT(v) : v; let ev = '—', c = '';
        if(av !== null && bv !== null){ const d = bv - av; ev = d === 0 ? '=' : (d > 0 ? '▲ +' : '▼ −') + (x[2] === '$' ? money(Math.abs(d)) : x[2] === 'pt' ? Math.abs(d)+' pts' : Math.abs(d)); c = d > 0 ? 'up' : d < 0 ? 'down' : ''; }
        return `<tr><td>${x[0]}</td><td>${f(av)}</td><td><strong>${f(bv)}</strong></td><td class="${c}">${ev}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  return `<section data-cat="bilan"><div class="phead"><div><div class="lab">Rétrospective</div><h2>Bilan · ${esc(titre)}</h2><p>Calculé à partir de vos sections. Changez l'année en haut de la page pour une autre période.</p></div></div>
    <div class="bg">${parcours}${revenus}${bilanDepenses(year, tot)}${marche}${sources}${suivis}<article class="card bc"><div class="lab">La comparaison</div><h3>${year === 'all' ? 'D’une année à l’autre' : `${esc(year)} par rapport à ${+year-1}`}</h3>${comp}</article></div></section>`;
}
function renderPanels(){ $('#panels').innerHTML = current === 'bilan' ? renderBilan() : current === 'depenses' ? renderDepenses() : renderPanel(current); }
function render(){ renderHead(); renderTabs(); renderPanels(); setNote(); }

/* ---------- Formulaires ---------- */
const dlg = $('#dlg'); let editing = null;
function fieldHtml(f, rec, cat){
  let v = rec?.[f.k] ?? ''; const id = 'f_' + f.k;
  if(f.k === 'union' && UNION_OLD[v]) v = UNION_OLD[v];
  if(f.t === 'group'){ const name = rec?.[f.sub[0].k] || '';
    return `<details class="cg" ${f.open || name ? 'open' : ''}><summary>${f.l} <span>${name ? esc(name) : (f.ph || PH)}</span></summary><div class="grid">${f.sub.map(x => fieldHtml(x, rec, cat)).join('')}</div></details>`; }
  if(f.t === 'contact'){ const o = v && typeof v === 'object' ? v : {};
    return `<details class="cg" ${hasC(o) ? 'open' : ''}><summary>${f.l} <span>${hasC(o) ? esc(o.nom || o.entreprise || o.courriel) : 'Ajouter les coordonnées'}</span></summary><div class="grid">
      ${CSUB.map(c => `<div class="f ${c.w ? 'w' : ''}"><label for="${id}_${c.k}">${c.l}</label><input id="${id}_${c.k}" type="${c.t}" value="${esc(o[c.k] || '')}"></div>`).join('')}</div></details>`; }
  if(f.t === 'check'){
    const av = rec?.[f.amount];
    const am = f.amount ? `<div class="amount" id="${id}_am" ${v === true ? '' : 'hidden'}><label class="fl" for="f_${f.amount}">Montant</label>
      <div class="money-in"><input id="f_${f.amount}" inputmode="decimal" placeholder="0,00" value="${av !== '' && av != null ? Number(av).toFixed(2).replace('.',',') : ''}"><span>${CUR()}</span></div></div>` : '';
    return `<div class="f ${f.w ? 'w' : ''}"><span class="fl">${f.l}</span><div class="check-wrap"><label class="chk"><input type="checkbox" id="${id}" data-am="${f.amount ? id+'_am' : ''}" ${v === true ? 'checked' : ''}><span>${f.text}</span></label>${f.hint ? `<span class="hint">${f.hint}</span>` : ''}</div>${am}</div>`; }
  let input;
  if(f.t === 'select'){
    const opts = f.o(); input = `<select id="${id}"><option value=""></option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}${v && !opts.includes(v) ? `<option selected>${esc(v)}</option>` : ''}</select>`;
    if(f.other) input += `<input class="other" id="f_${f.other}" placeholder="Préciser…" aria-label="${f.l} : préciser" data-ov="${OV(f)}" value="${esc(rec?.[f.other] || '')}" ${v === OV(f) ? '' : 'hidden'}>`;
  }
  else if(f.t === 'textarea') input = `<textarea id="${id}">${esc(v)}</textarea>`;
  else if(f.t === 'money') input = `<div class="money-in"><input id="${id}" inputmode="decimal" placeholder="0,00" value="${v !== '' ? Number(v).toFixed(2).replace('.',',') : ''}"><span>${CUR()}</span></div>`;
  else input = `<input id="${id}" type="${f.t}" placeholder="${esc(f.ph || '')}" value="${esc(v)}">`;
  return `<div class="f ${f.w ? 'w' : ''}"><label for="${id}">${f.l}${f.req ? ' *' : ''}</label>${input}</div>`;
}
function openForm(cat, rec, link){
  editing = {cat, id: rec?.id || null, link};
  const cfg = CATS[cat], r = {...(rec || {})};
  if(!r.id){ if(!r[cfg.dk]) r[cfg.dk] = today(); if(!r[cfg.sk]) r[cfg.sk] = cfg.st[0]; }
  $('#dk').textContent = cfg.kicker; $('#dt').textContent = ({recues:['Nouveau projet','Modifier le projet'], envoyees:['Nouvelle candidature','Modifier la candidature'], selections:['Nouveau rôle obtenu','Modifier le rôle obtenu']})[cat][rec?.id ? 1 : 0]; $('#derr').textContent = '';
  $('#dbody').innerHTML = `<div class="grid">${cfg.fields.map(f => fieldHtml(f, r, cat)).join('')}</div>`;
  dlg.showModal(); setTimeout(() => $('#f_production')?.focus(), 30);
}
$('#dbody').addEventListener('change', e => {
  const t = e.target;
  if(t.type === 'checkbox' && t.dataset.am){ const b = document.getElementById(t.dataset.am); b.hidden = !t.checked; return; }
  if(t.tagName === 'SELECT'){ const o = t.nextElementSibling; if(o && o.classList.contains('other')){ o.hidden = t.value !== (o.dataset.ov || 'Autre'); if(!o.hidden) o.focus(); } }
});
$('#frm').addEventListener('submit', async e => {
  e.preventDefault();
  if(!editing || editing.profil || editing.dep) return;
  const {cat, id, link} = editing, rec = {};
  for(const f of fieldsOf(cat)){
    const el = document.getElementById('f_' + f.k);
    if(f.t === 'contact'){ const o = {}; CSUB.forEach(c => o[c.k] = document.getElementById(`f_${f.k}_${c.k}`).value.trim()); rec[f.k] = hasC(o) ? o : null; continue; }
    if(f.t === 'check'){ rec[f.k] = el.checked; if(f.amount) rec[f.amount] = el.checked ? parseMoney(document.getElementById('f_' + f.amount).value) : ''; continue; }
    rec[f.k] = f.t === 'money' ? parseMoney(el.value) : el.value.trim();
    if(f.other) rec[f.other] = rec[f.k] === OV(f) ? document.getElementById('f_' + f.other).value.trim() : '';
    if(f.req && !rec[f.k]){ $('#derr').textContent = `« ${f.l} » est obligatoire.`; el.closest('details')?.setAttribute('open',''); el.focus(); return; }
  }
  let saved;
  if(id){ const i = data[cat].findIndex(r => r.id === id); saved = data[cat][i] = {...data[cat][i], ...rec}; }
  else { saved = {id: uid(), ...rec, ...(link?.extra || {})}; data[cat].push(saved); }
  dlg.close(); current = cat; render(); toast('Enregistré');
  await putEntry(cat, saved);
  if(!id && link?.origin){ const o = data[link.origin.cat].find(r => r.id === link.origin.id); if(o){ o.statut = link.origin.statut; render(); await putEntry(link.origin.cat, o); } }
});
$('#dcancel').onclick = () => dlg.close();

function promote(from, id){
  const r = data[from].find(x => x.id === id); if(!r) return;
  if(from === 'recues'){
    openForm('envoyees', {moyen:r.audition, production:r.production, role:[r.role, r.typeRole].filter(Boolean).join(' · '), type:r.type, typeAutre:r.typeAutre,
      contact: (r.casting && (r.casting.nom || r.casting.entreprise)) || (r.ressource && (r.ressource.nom || r.ressource.courriel)) || r.source || '', dateEnvoi:today(), statut:'En attente', notes:r.notes},
      {origin:{cat:'recues', id, statut:'Candidature envoyée'}, extra:{projetId:id}});
  }else{
    const p = (r.projetId && data.recues.find(x => x.id === r.projetId)) || data.recues.find(x => x.production && x.production === r.production);
    const base = {};
    if(p){ fieldsOf('selections').forEach(f => { for(const k of [f.k, f.other].filter(Boolean)) if(p[k] !== undefined && p[k] !== null && p[k] !== '') base[k] = clone(p[k]); });
      if(p.remunere === true && p.cachet !== '') base.cachet = p.cachet; }
    else Object.assign(base, {production:r.production, role:r.role, type:r.type, typeAutre:r.typeAutre, audition:r.moyen, ressource: r.contact ? {nom:r.contact} : null});
    openForm('selections', {...base, notes: base.notes || r.notes, dateConfirmation: today(), paiement: p && p.remunere === false ? 'Non rémunéré' : 'À facturer'},
      {origin:{cat:'envoyees', id, statut:'Rôle obtenu'}, extra:{...(p ? {projetId:p.id} : {}), envoiId:id}});
  }
}

/* Profil */
const PROF = [T('nom','Prénom et nom','text',{req:1,w:1}), T('titre','Je me présente comme','select',{o:()=>['Actrice','Acteur','Comédien·ne','Comédienne','Comédien','Artiste','Interprète'], w:0}),
  T('ville','Ville','text',{ph:'Montréal, Paris…'}), T('agence','Agence','text',{ph:'Laisser vide si aucune'}), T('unions','Unions (séparées par des virgules)','text',{ph:'UDA, ACTRA'}),
  T('devise','Devise des cachets','select',{o:()=>['CAD','EUR','USD','CHF','GBP']})];
function openProfil(first){
  editing = {profil:true};
  $('#dk').textContent = first ? 'Bienvenue' : 'Profil'; $('#dt').textContent = first ? 'Créez votre profil' : 'Mon profil'; $('#derr').textContent = '';
  const p = profil || {devise:'CAD', unions:'UDA, ACTRA'};
  $('#dbody').innerHTML = (first ? '<p class="hint">Ces renseignements personnalisent votre suivi : votre nom en en-tête, vos unions dans les listes et la devise de vos cachets. Vous pourrez les modifier plus tard.</p>' : '')
    + `<div class="grid">${PROF.map(f => fieldHtml(f, p)).join('')}</div>`
    + (!first && mode === 'cloud' ? `<h4>Compte</h4><p class="hint">Connecté·e avec ${esc(user?.email || '')}.</p><button type="button" class="danger" id="delAcc">Supprimer mon compte et toutes mes données</button>` : '');
  dlg.showModal();
}
$('#frm').addEventListener('submit', async e => {
  if(!editing?.profil) return;
  e.preventDefault();
  const p = {}; for(const f of PROF){ p[f.k] = document.getElementById('f_' + f.k).value.trim(); }
  if(!p.nom){ $('#derr').textContent = 'Indiquez votre prénom et votre nom.'; return; }
  profil = p; dlg.close(); render(); toast('Profil enregistré'); await putProfil();
}, true);
$('#profBtn').onclick = () => { if(!loaded) return toast(loadErr ? loadErr + ' Cliquez sur « Réessayer ».' : 'Un instant, chargement…'); openProfil(false); };
$('#outBtn').onclick = () => logout();
$('#printBtn').onclick = () => { document.body.classList.remove('rapport'); window.print(); };
$('#dbody').addEventListener('click', e => { if(e.target.id === 'delAcc'){ dlg.close();
  ask('Supprimer votre compte ?', 'Votre compte, votre profil et toutes vos entrées seront effacés définitivement. Exportez d’abord une sauvegarde si vous voulez les garder.', deleteAccount); } });

/* Confirmation */
const conf = $('#conf'); let onYes = null;
const ask = (t, m, fn) => { $('#ct').textContent = t; $('#cm').textContent = m; onYes = fn; conf.showModal(); };
$('#cno').onclick = () => conf.close();
$('#cyes').onclick = () => { conf.close(); onYes && onYes(); };

/* Exemples (fictifs) */
async function samples(){
  const p1 = uid(), p2 = uid()+'b', p3 = uid()+'c', e1 = uid()+'d', e2 = uid()+'e', e3 = uid()+'f', s1 = uid()+'g', u1 = unionOpts()[0];
  const ex = {exemple:true};
  const R = [
    {id:p1, ...ex, dateRecue:addDays(-40), production:'Les Saisons du phare', statut:'Candidature envoyée', type:'Télévision', union:u1, role:'Mathilde', typeRole:'2e rôle', source:'Agence', audition:'Selftape', remunere:true, cachet:1250, ressource:{nom:'Direction de casting (exemple)', entreprise:'Casting Nord'}},
    {id:p2, ...ex, dateRecue:addDays(-6), echeance:addDays(4), production:'Publicité · Café du matin', statut:'Audition prévue', type:'Publicité', union:u1, typeRole:'1er rôle', source:'Agence', audition:'En personne', remunere:true, cachet:800},
    {id:p3, ...ex, dateRecue:addDays(-2), production:'Nuit blanche (court métrage)', statut:'À envoyer', type:'Cinéma', union:'Non-Union', role:'Sam', typeRole:'1er rôle', source:'Réseau d’ancien·nes', audition:'Selftape', remunere:false, notes:'Tournage sur deux fins de semaine.'}];
  const E = [
    {id:e1, ...ex, projetId:p1, dateEnvoi:addDays(-36), moyen:'Selftape', production:'Les Saisons du phare', role:'Mathilde · 2e rôle', type:'Télévision', contact:'Casting Nord', statut:'Rôle obtenu'},
    {id:e2, ...ex, dateEnvoi:addDays(-20), moyen:'En personne', production:'Le Malade imaginaire (lecture)', role:'Toinette', type:'Théâtre', statut:'Callback'},
    {id:e3, ...ex, dateEnvoi:addDays(-60), moyen:'Selftape', production:'Série web Colocs', type:'Série web', statut:'Aucun retour'}];
  const S = [{id:s1, ...ex, projetId:p1, envoiId:e1, dateConfirmation:addDays(-25), production:'Les Saisons du phare', type:'Télévision', union:u1, role:'Mathilde', typeRole:'2e rôle', source:'Agence', audition:'Selftape', debut:addDays(9), fin:addDays(10), heure:'07:30', lieu:'Studio, Montréal', cachet:1250, paiement:'À facturer', deplacements:false}];
  const Dp = [
    {id:uid()+'h', ...ex, date:addDays(-38), dossier:p1, production:'Les Saisons du phare', categorie:'Selftapes (studio, lecteur·rice, matériel)', description:'Location du studio pour la selftape', fournisseur:'Studio Tape', montant:45},
    {id:uid()+'i', ...ex, date:addDays(-30), dossier:p1, production:'Les Saisons du phare', categorie:'Formation, cours et coaching', description:'Coaching pour le callback', fournisseur:'Coach (exemple)', montant:90},
    {id:uid()+'j', ...ex, date:addDays(-24), dossier:p1, production:'Les Saisons du phare', categorie:'Commission d’agence', description:'Commission sur le cachet', fournisseur:'Agence', montant:187.5},
    {id:uid()+'k', ...ex, date:addDays(-50), dossier:'', categorie:'Photos, démo et promotion', description:'Nouvelles photos de tête', fournisseur:'Photographe (exemple)', montant:350, tps:17.5, tvq:34.91},
    {id:uid()+'l', ...ex, date:addDays(-15), dossier:'', categorie:'Cotisations syndicales et professionnelles', description:'Cotisation annuelle', fournisseur:'Union', montant:210}];
  data.recues.push(...R); data.envoyees.push(...E); data.selections.push(...S); data.depenses.push(...Dp); render(); toast('Exemples ajoutés');
  await putMany([...R.map(r => ['recues',r]), ...E.map(r => ['envoyees',r]), ...S.map(r => ['selections',r]), ...Dp.map(r => ['depenses',r])]);
}
async function clearEx(){
  const gone = ALL.flatMap(c => data[c].filter(r => r.exemple).map(r => r.id));
  ALL.forEach(c => data[c] = data[c].filter(r => !r.exemple)); render();
  if(mode === 'cloud'){ const {error} = await sb.from('entrees').delete().in('id', gone); if(error) dbFail(error); } else localSave();
  toast('Exemples retirés');
}

/* ---------- Import / export ---------- */
const MAP_ST = {'Sélectionnée':'Rôle obtenu','Sélectionné':'Rôle obtenu','Non retenue':'Non retenu·e','Non retenu':'Non retenu·e','Chemistry Read':'Chemistry read','Sans réponse':'Aucun retour','À répondre':'À envoyer'};
const MAP_AUD = {'Self-tape':'Selftape','Audition en personne':'En personne','Pas d’audition':'Sans audition'};
function normalize(cat, r){
  const x = clone(r); x.id = String(x.id || uid()).replace(/[^A-Za-z0-9_-]/g,'').slice(0,60) || uid();
  if(MAP_ST[x.statut]) x.statut = MAP_ST[x.statut];
  if(MAP_AUD[x.audition]) x.audition = MAP_AUD[x.audition]; if(MAP_AUD[x.moyen]) x.moyen = MAP_AUD[x.moyen];
  if(UNION_OLD[x.union]) x.union = UNION_OLD[x.union]; if(x.typeRole === 'Figurant' || x.typeRole === 'Figurante') x.typeRole = 'Figuration';
  if(x.producteur && !hasC(x.producteurInfo)) x.producteurInfo = {entreprise:x.producteur}; delete x.producteur; delete x.cat;
  return x;
}
async function importData(obj){
  const src = obj?.data || obj?.db || obj; if(!src || !Array.isArray(src.recues)) throw 0;
  let n = 0;
  for(const c of ALL) for(const r of (src[c] || [])){ const x = normalize(c, r); const i = data[c].findIndex(y => y.id === x.id); if(i >= 0) data[c][i] = x; else data[c].push(x); n++; }
  if(obj.profil && !profil) profil = obj.profil;
  render();
  if(obj.profil) await putProfil(); await putMany(ALL.flatMap(c => data[c].map(r => [c, r])));
  return n;
}
async function giveFile(name, text){
  try{ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: name.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'application/json'}));
    a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast('Fichier téléchargé'); return; }catch(e){}
  $('#xt').textContent = name; $('#xa').value = text; $('#txt').showModal();
}
$('#xclose').onclick = () => $('#txt').close();
$('#xcopy').onclick = async () => { try{ await navigator.clipboard.writeText($('#xa').value); toast('Copié'); }catch(e){ $('#xa').select(); toast('Sélectionné : faites Ctrl + C'); } };
const fileName = ext => `Suivi candidatures ${profil?.nom ? profil.nom + ' ' : ''}${today()}.${ext}`;
$('#jsonBtn').onclick = () => giveFile(fileName('json'), JSON.stringify({app:'suivi-comediens', version:1, profil, data}, null, 2));
$('#csvBtn').onclick = () => {
  const q = v => `"${String(v ?? '').replace(/"/g,'""')}"`; let out = '';
  ORDER.forEach(cat => { const fl = fieldsOf(cat);
    out += q(CATS[cat].title.toUpperCase()) + '\n' + fl.flatMap(f => f.t === 'contact' ? CSUB.map(c => q(`${f.l} – ${c.l}`)) : f.amount ? [q(f.l), q('Montant')] : [q(f.l)]).join(';') + '\n';
    data[cat].filter(r => inYear(cat,r)).forEach(r => { out += fl.flatMap(f => f.t === 'contact' ? CSUB.map(c => q((r[f.k] || {})[c.k])) : f.amount ? [q(fieldText(r,f)), q(String(r[f.amount] ?? '').replace('.',','))]
      : f.t === 'money' ? [q(String(r[f.k] ?? '').replace('.',','))] : [q(fieldText(r,f))]).join(';') + '\n'; });
    out += '\n'; });
  giveFile(fileName('csv'), '﻿' + out);
};
$('#impBtn').onclick = () => { if(!loaded || readOnly) return toast(readOnly ? 'Lecture seule' : 'Un instant, chargement…'); $('#impFile').click(); };
$('#impFile').onchange = e => {
  const f = e.target.files[0]; if(!f) return; const rd = new FileReader();
  rd.onload = () => { let obj; try{ obj = JSON.parse(rd.result); if(!(obj?.data || obj?.db || obj)?.recues) throw 0; }catch(err){ toast('Ce fichier n’est pas une sauvegarde valide.'); return; }
    const n = ALL.reduce((a,c) => a + ((obj.data || obj.db || obj)[c] || []).length, 0);
    ask('Importer la sauvegarde ?', `${n} entrée(s) seront ajoutées à votre suivi. Les entrées déjà présentes avec le même identifiant seront remplacées.`, async () => { const k = await importData(obj); toast(`${k} entrée(s) importée(s)`); }); };
  rd.readAsText(f); e.target.value = '';
};

/* ---------- Dépenses (pour les impôts du travail autonome) ---------- */
/* Catégories pensées pour les comédien·nes, avec la ligne du formulaire T2125 (Canada) où elles se reportent le plus souvent.
   Au Québec, les mêmes catégories se reportent sur le formulaire TP-80. C'est une suggestion : le comptable a le dernier mot. */
const DEP_CATS = [
  ['Commission d’agence', '8871', 'Frais de gestion et d’administration'],
  ['Cotisations syndicales et professionnelles', '8760', 'Taxes d’affaires, droits d’adhésion et licences'],
  ['Photos, démo et promotion', '8521', 'Publicité'],
  ['Plateformes de casting et site web', '8521', 'Publicité'],
  ['Formation, cours et coaching', '9270', 'Autres dépenses'],
  ['Selftapes (studio, lecteur·rice, matériel)', '9270', 'Autres dépenses'],
  ['Costumes, maquillage et coiffure', '9270', 'Autres dépenses'],
  ['Transport, taxi et stationnement', '9200', 'Frais de déplacement'],
  ['Hébergement en déplacement', '9200', 'Frais de déplacement'],
  ['Véhicule (essence, entretien)', '9281', 'Dépenses relatives aux véhicules à moteur'],
  ['Repas et représentation', '8523', 'Repas et frais de représentation'],
  ['Téléphone et Internet', '9220', 'Services publics (téléphone)'],
  ['Fournitures et frais de bureau', '8810', 'Frais de bureau'],
  ['Envois et livraison', '9275', 'Livraison, transport et messagerie'],
  ['Comptable et frais juridiques', '8860', 'Honoraires professionnels'],
  ['Autre', '9270', 'Autres dépenses']
];
const DEP_LABELS = DEP_CATS.map(c => c[0]);
const depLigne = cat => { const c = DEP_CATS.find(x => x[0] === cat) || DEP_CATS[DEP_CATS.length-1]; return {no:c[1], nom:c[2]}; };
const AVIS = 'Book It vous aide à classer vos dépenses. Ce n’est pas un avis fiscal : vérifiez avec votre comptable ce qui est déductible dans votre situation.';
const BUCKET = 'recus';
const num = v => Number(v) || 0;
const depInYear = (r, y = year) => y === 'all' || (r.date || '').startsWith(y);
let depFiltreProjet = '';
SORTS.depenses = [['date',0,'Plus récentes'],['date',1,'Plus anciennes'],['montant',0,'Montant le plus élevé'],['categorie',1,'Catégorie'],['production',1,'Projet (A → Z)']];
Object.assign(COL, {date:'Date', categorie:'Catégorie', description:'Description', montant:'Montant', recu:'Reçu'});

/* Un « dossier » = un projet suivi d'une section à l'autre (projet reçu → candidature → rôle obtenu).
   Une dépense est rattachée au dossier, donc elle reste visible dans les trois sections. */
function dossierKey(cat, r){
  if(cat === 'recues') return r.id;
  if(cat === 'envoyees') return r.projetId || r.id;
  if(r.projetId) return r.projetId;
  if(r.envoiId){ const e = data.envoyees.find(x => x.id === r.envoiId); return e ? (e.projetId || e.id) : r.envoiId; }
  return r.id;
}
function dossiersMap(){
  const m = new Map(), etapes = {recues:'Projet reçu', envoyees:'Candidature', selections:'Rôle obtenu'};
  ORDER.forEach(cat => data[cat].forEach(r => { const k = dossierKey(cat, r), d = r[CATS[cat].dk] || '';
    const o = m.get(k) || {key:k, production:'', etape:'', date:''};
    if(r.production) o.production = r.production; o.etape = etapes[cat]; if(d > o.date) o.date = d; m.set(k, o); }));
  return m;
}
const depNom = (e, m = dossiersMap()) => e.dossier ? (m.get(e.dossier)?.production || e.production || 'Projet supprimé') : 'Général (sans projet)';
const depsDe = key => data.depenses.filter(d => d.dossier === key);
function depBtn(cat, r){
  const k = dossierKey(cat, r), l = depsDe(k), t = l.reduce((a,d) => a + num(d.montant), 0);
  return `<button class="ico dep" data-act="depProj" data-k="${esc(k)}" title="Dépenses liées à ce projet">${l.length ? `Dépenses · ${money(t)}` : '+ Dépense'}</button>`;
}

/* Liste et filtres */
function depRows(){
  const m = dossiersMap(), q = query.depenses.toLowerCase();
  let rows = data.depenses.filter(r => depInYear(r));
  if(sfilt.depenses) rows = rows.filter(r => r.categorie === sfilt.depenses);
  if(depFiltreProjet) rows = rows.filter(r => depFiltreProjet === '__gen' ? !r.dossier : r.dossier === depFiltreProjet);
  if(q) rows = rows.filter(r => [r.description, r.fournisseur, r.categorie, r.notes, depNom(r, m)].some(v => String(v || '').toLowerCase().includes(q)));
  const {k, asc} = sortS.depenses;
  const val = r => k === 'production' ? depNom(r, m) : (r[k] ?? '');
  return rows.sort((a,b) => { if(k === 'montant'){ const x = num(a.montant), y = num(b.montant); return asc ? x-y : y-x; }
    return asc ? String(val(a)).localeCompare(String(val(b)),'fr') : String(val(b)).localeCompare(String(val(a)),'fr'); });
}
const recuIco = r => r.recu ? `<button class="ico" data-act="depRecu" data-id="${esc(r.id)}" title="Voir le reçu">Voir</button>` : '<span class="pill w">Aucun</span>';
function depCard(r, m, ro){
  const id = esc(r.id);
  return `<article class="card mc-card">
    <div class="c-top"><span>${fdate(r.date)}</span><strong class="c-amt">${money(r.montant)}</strong></div>
    <h3 class="c-title">${esc(r.description || r.categorie)}</h3><div class="c-role">${esc(depNom(r, m))}</div>
    <div class="tags"><span class="pill">${esc(r.categorie)}</span>${r.recu ? '<span class="pill ok">Reçu joint</span>' : '<span class="pill w">Sans reçu</span>'}</div>
    ${r.fournisseur || r.tps || r.tvq ? `<dl class="c-info">${r.fournisseur ? `<div><dt>Payé à</dt><dd>${esc(r.fournisseur)}</dd></div>` : ''}${r.tps || r.tvq ? `<div><dt>Taxes</dt><dd>${[r.tps ? 'TPS/TVH ' + money(r.tps) : '', r.tvq ? 'TVQ ' + money(r.tvq) : ''].filter(Boolean).join(' · ')}</dd></div>` : ''}</dl>` : ''}
    ${r.notes ? `<p class="c-notes">${esc(r.notes)}</p>` : ''}
    ${ro ? '' : `<div class="c-acts">${r.recu ? `<button class="ico" data-act="depRecu" data-id="${id}">Voir le reçu</button>` : ''}<button class="ico" data-act="depEdit" data-id="${id}">Modifier</button><button class="ico x" data-act="depDel" data-id="${id}" aria-label="Supprimer">✕</button></div>`}
  </article>`;
}
function renderDepenses(){
  const ro = readOnly || !loaded, mq = MQ.matches, m = dossiersMap(), rows = depRows(), s = sortS.depenses;
  const all = data.depenses.filter(r => depInYear(r)), tot = all.reduce((a,r) => a + num(r.montant), 0);
  const sans = all.filter(r => !r.recu).length, parCat = {};
  all.forEach(r => parCat[r.categorie] = (parCat[r.categorie] || 0) + num(r.montant));
  const top = Object.entries(parCat).sort((a,b) => b[1]-a[1]);
  const projets = [...m.values()].filter(d => d.production).sort((a,b) => a.production.localeCompare(b.production,'fr'));
  const shown = rows.reduce((a,r) => a + num(r.montant), 0);
  const periode = year === 'all' ? 'toutes les années' : year;
  const resume = `<div class="card dep-sum"><div class="tiles">
      <div class="tile"><span class="lab">Total · ${esc(periode)}</span><strong>${money(tot)}</strong><small>${all.length} dépense${all.length > 1 ? 's' : ''}</small></div>
      <div class="tile"><span class="lab">Liées à un projet</span><strong>${money(all.filter(r => r.dossier).reduce((a,r) => a + num(r.montant), 0))}</strong><small>le reste est général</small></div>
      <div class="tile"><span class="lab">Sans reçu</span><strong>${sans}</strong><small>${sans ? 'pensez à les photographier' : 'tout est en ordre'}</small></div>
      <div class="tile"><span class="lab">Plus gros poste</span><strong class="tsm">${top[0] ? esc(top[0][0]) : '—'}</strong><small>${top[0] ? money(top[0][1]) : 'aucune dépense'}</small></div></div>
    <p class="bn">${AVIS}</p></div>`;
  let empty = '';
  if(!rows.length){
    const none = !data.depenses.length, first = none && !ALL.some(c => data[c].length);
    empty = `<div class="empty"><h3>${none ? 'Aucune dépense pour l’instant' : 'Aucun résultat'}</h3>${none ? 'Notez vos photos, cours, selftapes, déplacements et commissions au fil de l’année. En avril, le rapport sera prêt pour votre comptable.' : 'Essayez une autre recherche, une autre catégorie ou une autre année.'}
      ${first && loaded && !readOnly ? '<br><button class="btn" data-g="samples">Voir avec des exemples</button>' : ''}</div>`;
  }
  let list;
  if(mq){
    list = `<div class="mcards">${rows.length ? `<div class="total-bar"><span class="lab">Total affiché</span><strong>${money(shown)}</strong></div>` + rows.map(r => depCard(r, m, ro)).join('') : empty}</div>`;
  }else{
    const cols = ['date','production','categorie','description','montant','recu'];
    const head = cols.map(k => k === 'recu' ? `<th class="nc">${COL[k]}</th>` : `<th data-sort="${k}" class="${s.k===k ? 'on'+(s.asc?' asc':'') : ''}">${COL[k]}</th>`).join('') + '<th class="nc"></th>';
    const body = !rows.length ? `<tr><td colspan="${cols.length+1}">${empty}</td></tr>` : rows.map(r => `<tr>
      <td class="d">${fdate(r.date)}</td><td class="prod">${esc(depNom(r, m))}</td>
      <td>${esc(r.categorie)}<small class="ln">T2125 · ${depLigne(r.categorie).no}</small></td>
      <td>${esc(r.description)}${r.fournisseur ? `<small class="ln">${esc(r.fournisseur)}</small>` : ''}${r.notes ? `<small class="ln">${esc(r.notes)}</small>` : ''}</td>
      <td class="num">${money(r.montant)}${r.tps || r.tvq ? `<small class="ln">${[r.tps ? 'TPS ' + money(r.tps) : '', r.tvq ? 'TVQ ' + money(r.tvq) : ''].filter(Boolean).join(' · ')}</small>` : ''}</td>
      <td>${recuIco(r)}</td>
      <td><div class="acts">${ro ? '' : `<div class="ar"><button class="ico" data-act="depEdit" data-id="${esc(r.id)}">Modifier</button><button class="ico x" data-act="depDel" data-id="${esc(r.id)}" aria-label="Supprimer">✕</button></div>`}</div></td></tr>`).join('');
    const foot = rows.length ? `<tfoot><tr><td colspan="4">Total affiché</td><td class="num">${money(shown)}</td><td colspan="2"></td></tr></tfoot>` : '';
    list = `<div class="card tw"><table class="stack"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`;
  }
  const sortSel = mq ? `<select data-so="depenses" aria-label="Trier">${SORTS.depenses.map(([k,a,l]) => `<option value="${k}|${a}" ${`${k}|${a}` === `${s.k}|${s.asc ? 1 : 0}` ? 'selected' : ''}>${l}</option>`).join('')}</select>` : '';
  return `<section data-cat="depenses"><div class="phead dep-ph"><div><div class="lab">Pour vos impôts de travailleur·euse autonome</div><h2>Dépenses</h2>
      <p>Vos frais professionnels, liés à un projet ou généraux. À la fin de l’année, sortez un rapport classé par projet et par ligne du formulaire T2125, prêt pour votre comptable.</p></div>
    <div class="filters dep-filters"><div class="r1">${ro ? '' : '<button class="btn main" data-act="depAdd">+ Nouvelle dépense</button>'}<button class="btn rap" data-act="depRapport">Rapport pour les impôts</button></div>
      <div class="r2"><input type="search" placeholder="Rechercher…" value="${esc(query.depenses)}" data-q="depenses" aria-label="Rechercher">
      <select data-sf="depenses" aria-label="Filtrer par catégorie"><option value="">Toutes les catégories</option>${DEP_LABELS.map(o => `<option ${sfilt.depenses===o?'selected':''}>${esc(o)}</option>`).join('')}</select>
      <select data-dp="" aria-label="Filtrer par projet"><option value="">Tous les projets</option><option value="__gen" ${depFiltreProjet==='__gen'?'selected':''}>Général (sans projet)</option>${projets.map(d => `<option value="${esc(d.key)}" ${depFiltreProjet===d.key?'selected':''}>${esc(d.production)}</option>`).join('')}</select>${sortSel}</div></div></div>
    ${resume}${list}</section>`;
}

/* Carte du bilan */
function bilanDepenses(y, cachets){
  const L = data.depenses.filter(r => depInYear(r, y)), tot = L.reduce((a,r) => a + num(r.montant), 0);
  const g = {}; L.forEach(r => g[r.categorie] = (g[r.categorie] || 0) + num(r.montant));
  const rows = Object.entries(g).sort((a,b) => b[1]-a[1]), mx = Math.max(1, ...rows.map(r => r[1]));
  return `<article class="card bc"><div class="lab">Les dépenses</div><h3>Ce que le métier vous a coûté</h3>
    <div class="tiles"><div class="tile"><span class="lab">Dépenses</span><strong>${money(tot)}</strong><small>${L.length} entrée${L.length > 1 ? 's' : ''}</small></div>
    <div class="tile"><span class="lab">Cachets</span><strong>${money(cachets)}</strong><small>rôles obtenus</small></div>
    <div class="tile"><span class="lab">Cachets moins dépenses</span><strong>${money(cachets - tot)}</strong><small>avant impôts</small></div></div>
    ${rows.length ? `<div class="sub">Par catégorie</div><div class="rates" style="margin-top:0;grid-template-columns:1fr">${rows.map(([k,v]) => `<div class="row"><span>${esc(k)}</span><span class="trk"><span class="bar t" style="width:${v/mx*100}%"></span></span><span class="rn">${money(v)}</span></div>`).join('')}</div>` : '<p class="bn">Aucune dépense pour cette période. Ajoutez-les dans l’onglet Dépenses.</p>'}</article>`;
}

/* Fenêtre « Dépenses du projet » */
const pdlg = $('#pdlg'); let projOuvert = null;
function openProjDeps(key){
  projOuvert = key; const d = dossiersMap().get(key);
  $('#pt').textContent = d?.production || 'Projet'; renderProjDeps(); if(!pdlg.open) pdlg.showModal();
}
function renderProjDeps(){
  if(!projOuvert) return; const l = depsDe(projOuvert).sort((a,b) => (b.date||'').localeCompare(a.date||'')), t = l.reduce((a,d) => a + num(d.montant), 0);
  $('#pbody').innerHTML = l.length ? `<div class="plist">${l.map(r => `<div class="pitem"><div class="pi-main"><span class="pi-d">${fdate(r.date)}</span><b>${esc(r.description || r.categorie)}</b><small>${esc(r.categorie)}${r.fournisseur ? ' · ' + esc(r.fournisseur) : ''}</small></div>
      <div class="pi-amt">${money(r.montant)}</div><div class="pi-acts">${r.recu ? `<button class="ico" data-act="depRecu" data-id="${esc(r.id)}">Reçu</button>` : '<span class="pill w">Sans reçu</span>'}<button class="ico" data-act="depEdit" data-id="${esc(r.id)}">Modifier</button><button class="ico x" data-act="depDel" data-id="${esc(r.id)}" aria-label="Supprimer">✕</button></div></div>`).join('')}</div>
      <div class="total-bar ptot"><span class="lab">Total du projet</span><strong>${money(t)}</strong></div>`
    : '<p class="hint">Aucune dépense pour ce projet. Ajoutez par exemple la location d’un studio pour la selftape, un coaching, le taxi vers le plateau ou la commission d’agence.</p>';
}
$('#pclose').onclick = () => { pdlg.close(); };
pdlg.addEventListener('close', () => { projOuvert = null; });
$('#padd').onclick = () => openDepense(null, projOuvert);
$('#pbody').addEventListener('click', e => { const b = e.target.closest('button[data-act]'); if(b) depAction(b); });

function depAction(b){
  const act = b.dataset.act, id = b.dataset.id;
  if(act === 'depProj'){ if(!loaded || readOnly) return; openProjDeps(b.dataset.k); }
  if(act === 'depAdd') openDepense();
  if(act === 'depEdit') openDepense(data.depenses.find(r => r.id === id));
  if(act === 'depRecu') showRecu(data.depenses.find(r => r.id === id));
  if(act === 'depRapport') openRapport();
  if(act === 'depDel'){ const r = data.depenses.find(x => x.id === id); if(!r) return;
    ask('Supprimer cette dépense ?', `« ${r.description || r.categorie} » (${money(r.montant)}) sera supprimée définitivement${r.recu ? ', avec la photo du reçu' : ''}.`, async () => {
      data.depenses = data.depenses.filter(x => x.id !== id); render(); renderProjDeps(); toast('Dépense supprimée');
      await delEntry(id); if(r.recu?.path) await removeRecu(r.recu.path); }); }
}

/* Formulaire d'une dépense */
const DEPF = [T('date','Date','date',{req:1}), T('montant','Montant total payé','money',{req:1}),
  T('categorie','Catégorie','select',{o:()=>DEP_LABELS, req:1, w:1}), T('description','Description','text',{w:1, ph:'Ex. : coaching pour le callback, taxi vers le plateau'}),
  T('fournisseur','Payé à (fournisseur)','text',{ph:'Studio, photographe, agence…'})];
const DEPT = [T('tps','TPS / TVH payée','money'), T('tvq','TVQ payée','money')];
function openDepense(rec, dossier){
  const r = rec ? {...rec} : {date: today(), dossier: dossier ?? (depFiltreProjet && depFiltreProjet !== '__gen' ? depFiltreProjet : '')};
  editing = {dep:true, id: rec?.id || null, recu: rec?.recu || null, retirer:false};
  $('#dk').textContent = 'Dépense professionnelle'; $('#dt').textContent = rec ? 'Modifier la dépense' : 'Nouvelle dépense'; $('#derr').textContent = '';
  const m = dossiersMap(), projets = [...m.values()].filter(d => d.production).sort((a,b) => (b.date||'').localeCompare(a.date||''));
  const known = !r.dossier || m.has(r.dossier);
  const projSel = `<div class="f w"><label for="f_dossier">Projet</label><select id="f_dossier"><option value="">Général (sans projet précis)</option>
    ${projets.map(d => `<option value="${esc(d.key)}" ${d.key === r.dossier ? 'selected' : ''}>${esc(d.production)} · ${esc(d.etape)}</option>`).join('')}
    ${known ? '' : `<option value="${esc(r.dossier)}" selected>${esc(r.production || 'Projet supprimé')}</option>`}</select>
    <span class="hint">Les photos, cours, cotisations et abonnements vont souvent dans « Général ».</span></div>`;
  const recu = `<div class="f w"><span class="fl">Reçu</span><div class="recu-box" id="recuBox">${recuBoxHtml(editing.recu)}</div>
    <input type="file" id="f_recu" accept="image/*,application/pdf" hidden><span class="hint">Photo ou PDF. La photo est réduite avant l’envoi.</span></div>`;
  $('#dbody').innerHTML = `<div class="grid">${DEPF.slice(0,2).map(f => fieldHtml(f, r)).join('')}${projSel}${DEPF.slice(2).map(f => fieldHtml(f, r)).join('')}
    <p class="hint w" id="depLigne"></p>
    <details class="cg w" ${r.tps || r.tvq ? 'open' : ''}><summary>Taxes payées <span>Si vous êtes inscrit·e aux taxes</span></summary><div class="grid">${DEPT.map(f => fieldHtml(f, r)).join('')}
      <p class="hint w">Seulement si vous percevez la TPS et la TVQ : ces montants servent à réclamer les crédits de taxe (CTI et RTI).</p></div></details>
    ${recu}${fieldHtml(NOTES, r)}</div>`;
  majLigne(); dlg.showModal(); setTimeout(() => $('#f_montant')?.focus(), 30);
}
function recuBoxHtml(rc, nouveau){
  if(nouveau) return `<span class="pill ok">${esc(nouveau.name)}</span><button type="button" class="ico" data-recu="choisir">Changer</button><button type="button" class="ico x" data-recu="annuler" aria-label="Retirer">✕</button>`;
  if(rc) return `<span class="pill ok">Reçu joint</span><button type="button" class="ico" data-recu="voir">Voir</button><button type="button" class="ico" data-recu="choisir">Remplacer</button><button type="button" class="ico x" data-recu="retirer" aria-label="Retirer le reçu">✕</button>`;
  return `<button type="button" class="btn" data-recu="choisir">📷 Joindre une photo ou un PDF</button>`;
}
function majLigne(){ const el = $('#depLigne'), c = $('#f_categorie')?.value; if(!el) return;
  if(!c){ el.textContent = ''; return; } const l = depLigne(c);
  el.textContent = `Ligne suggérée au formulaire T2125 : ${l.no} · ${l.nom}.` + (l.no === '8523' ? ' En général, seulement 50 % des repas et frais de représentation sont déductibles.' : '') + (l.no === '9281' ? ' Notez aussi vos kilomètres : la partie professionnelle compte.' : ''); }
$('#dbody').addEventListener('change', e => {
  if(!editing?.dep) return;
  if(e.target.id === 'f_categorie') majLigne();
  if(e.target.id === 'f_recu'){ const f = e.target.files[0]; if(!f) return;
    if(f.size > 15e6){ toast('Fichier trop lourd (15 Mo maximum).'); e.target.value = ''; return; }
    editing.fichier = f; $('#recuBox').innerHTML = recuBoxHtml(null, f); }
});
$('#dbody').addEventListener('click', e => {
  const b = e.target.closest('[data-recu]'); if(!b || !editing?.dep) return; const a = b.dataset.recu;
  if(a === 'choisir') $('#f_recu').click();
  if(a === 'voir') showRecu({recu: editing.recu, description: $('#f_description').value});
  if(a === 'annuler'){ editing.fichier = null; $('#f_recu').value = ''; $('#recuBox').innerHTML = recuBoxHtml(editing.retirer ? null : editing.recu); }
  if(a === 'retirer'){ editing.retirer = true; $('#recuBox').innerHTML = recuBoxHtml(null); }
});
$('#frm').addEventListener('submit', async e => {
  if(!editing?.dep) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const ed = editing, rec = {};
  for(const f of [...DEPF, ...DEPT, NOTES]){ const el = document.getElementById('f_' + f.k);
    rec[f.k] = f.t === 'money' ? parseMoney(el.value) : el.value.trim();
    if(f.req && (rec[f.k] === '' || rec[f.k] == null)){ $('#derr').textContent = `« ${f.l} » est obligatoire.`; el.focus(); return; } }
  if(!(rec.montant > 0)){ $('#derr').textContent = 'Indiquez un montant plus grand que zéro.'; $('#f_montant').focus(); return; }
  rec.dossier = $('#f_dossier').value; rec.production = rec.dossier ? (dossiersMap().get(rec.dossier)?.production || data.depenses.find(r => r.id === ed.id)?.production || '') : '';
  const id = ed.id || uid(), old = ed.recu;
  rec.recu = ed.retirer ? null : old;
  const btn = $('#frm button.main');
  if(ed.fichier){
    btn.disabled = true; $('#derr').style.color = 'var(--mute)'; $('#derr').textContent = 'Envoi du reçu…';
    try{ rec.recu = await saveRecu(id, ed.fichier); }
    catch(err){ console.error(err); btn.disabled = false; $('#derr').style.color = ''; $('#derr').textContent = recuErr(err); return; }
    btn.disabled = false; $('#derr').style.color = ''; $('#derr').textContent = '';
  }
  let saved;
  const i = ed.id ? data.depenses.findIndex(r => r.id === ed.id) : -1;
  if(i >= 0){ saved = data.depenses[i] = {...data.depenses[i], ...rec}; }
  else { saved = {id, ...rec}; data.depenses.push(saved); }
  dlg.close(); render(); renderProjDeps(); toast('Dépense enregistrée');
  await putEntry('depenses', saved);
  if(old?.path && old.path !== saved.recu?.path) await removeRecu(old.path);
}, true);

/* Reçus : stockage Supabase (dossier privé par compte) ou, en mode démo, dans ce navigateur */
const recuErr = e => /bucket|not found/i.test(e?.message || '') ? 'Le stockage des reçus n’est pas encore activé : exécutez mise-a-jour-depenses.sql dans Supabase.'
  : /row-level|security|unauthorized|403/i.test(e?.message || '') ? 'Envoi refusé : vérifiez que mise-a-jour-depenses.sql a bien été exécuté.'
  : e?.local ? e.local : 'Le reçu n’a pas pu être envoyé. Vérifiez votre connexion et réessayez.';
async function shrink(file, max, q){
  const url = URL.createObjectURL(file);
  try{ const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, 'image/jpeg', q)); }
  finally{ URL.revokeObjectURL(url); }
}
const toDataUrl = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); });
async function saveRecu(id, file){
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  let blob = file, type = pdf ? 'application/pdf' : 'image/jpeg';
  if(!pdf){ try{ blob = await shrink(file, mode === 'cloud' ? 1800 : 1100, mode === 'cloud' ? .82 : .7); }catch(e){ if(mode !== 'cloud') throw {local:'Format d’image non reconnu. Essayez une photo JPEG ou PNG.'}; blob = file; type = file.type || 'image/jpeg'; } }
  if(mode !== 'cloud'){
    if(blob.size > 1.5e6) throw {local:'En mode démonstration, le reçu doit faire moins de 1,5 Mo.'};
    return {local: await toDataUrl(blob), type, nom: file.name};
  }
  const path = `${user.id}/${id}-${Date.now().toString(36)}.${pdf ? 'pdf' : type === 'image/jpeg' ? 'jpg' : (file.name.split('.').pop() || 'img').toLowerCase()}`;
  const {error} = await sb.storage.from(BUCKET).upload(path, blob, {contentType:type, upsert:false});
  if(error) throw error;
  return {path, type, nom: file.name};
}
async function recuUrl(rc){
  if(!rc) return '';
  if(rc.local) return rc.local;
  const {data:d, error} = await sb.storage.from(BUCKET).createSignedUrl(rc.path, 3600);
  if(error){ console.error(error); return ''; } return d.signedUrl;
}
async function removeRecu(path){
  if(mode !== 'cloud' || !path) return;
  const {error} = await sb.storage.from(BUCKET).remove([path]); if(error) console.error(error);
}
async function removeAllRecus(){
  if(mode !== 'cloud' || !user) return;
  try{ for(let i = 0; i < 50; i++){ const {data:l, error} = await sb.storage.from(BUCKET).list(user.id, {limit:100});
    if(error || !l?.length) break; await sb.storage.from(BUCKET).remove(l.map(f => `${user.id}/${f.name}`)); } }catch(e){ console.error(e); }
}
const rdlg = $('#rdlg');
async function showRecu(r){
  if(!r?.recu) return;
  $('#rt').textContent = r.description || 'Reçu'; $('#rbody').innerHTML = '<p class="hint">Chargement…</p>'; $('#ropen').hidden = true; rdlg.showModal();
  const url = await recuUrl(r.recu);
  if(!url){ $('#rbody').innerHTML = '<p class="hint">Impossible d’afficher le reçu pour le moment.</p>'; return; }
  $('#ropen').href = url; $('#ropen').hidden = false; $('#ropen').setAttribute('download', r.recu.local ? (r.recu.nom || 'recu') : '');
  if(!r.recu.local) $('#ropen').removeAttribute('download');
  $('#rbody').innerHTML = r.recu.type === 'application/pdf' ? `<p class="hint">Reçu en PDF${r.recu.nom ? ` (${esc(r.recu.nom)})` : ''}. Ouvrez-le avec le bouton ci-dessous.</p>` : `<img class="recu-img" src="${esc(url)}" alt="Reçu">`;
}
$('#rclose').onclick = () => rdlg.close();

/* Rapport pour les impôts : PDF (via l'impression) ou Excel (CSV) */
const rpdlg = $('#rpdlg');
function openRapport(){
  const ys = [...new Set(data.depenses.map(r => (r.date || '').slice(0,4)).filter(Boolean))].sort().reverse();
  const cur = String(new Date().getFullYear()); if(!ys.includes(cur)) ys.unshift(cur);
  const def = year !== 'all' && ys.includes(year) ? year : ys[0];
  $('#rpyear').innerHTML = ys.map(y => `<option ${y === def ? 'selected' : ''}>${y}</option>`).join('');
  $('#rpavis').textContent = AVIS; majRapportInfo(); rpdlg.showModal();
}
function majRapportInfo(){ const y = $('#rpyear').value, L = data.depenses.filter(r => depInYear(r, y));
  $('#rpinfo').textContent = L.length ? `${L.length} dépense${L.length > 1 ? 's' : ''} en ${y}, pour un total de ${money(L.reduce((a,r) => a + num(r.montant), 0))}. ${L.filter(r => r.recu).length} reçu(s) joint(s).` : `Aucune dépense en ${y}.`; }
$('#rpyear').onchange = majRapportInfo;
$('#rpclose').onclick = () => rpdlg.close();
$('#rpcsv').onclick = () => { const y = $('#rpyear').value; rpdlg.close(); depCsv(y); };
$('#rppdf').onclick = async () => { const y = $('#rpyear').value, annexe = $('#rpannexe').checked; rpdlg.close(); await depPdf(y, annexe); };

function depGroupes(y){
  const m = dossiersMap(), L = data.depenses.filter(r => depInYear(r, y)).sort((a,b) => (a.date||'').localeCompare(b.date||''));
  const lignes = {}, projets = {};
  L.forEach(r => { const l = depLigne(r.categorie), k = l.no;
    (lignes[k] ||= {no:k, nom:l.nom, cats:new Set(), total:0, tps:0, tvq:0}); lignes[k].cats.add(r.categorie); lignes[k].total += num(r.montant); lignes[k].tps += num(r.tps); lignes[k].tvq += num(r.tvq);
    const pk = r.dossier || ''; (projets[pk] ||= {nom: depNom(r, m), gen: !r.dossier, items:[], total:0}); projets[pk].items.push(r); projets[pk].total += num(r.montant); });
  const P = Object.values(projets).sort((a,b) => a.gen - b.gen || a.nom.localeCompare(b.nom,'fr'));
  return {L, lignes:Object.values(lignes).sort((a,b) => a.no.localeCompare(b.no)), P, total:L.reduce((a,r) => a + num(r.montant), 0), tps:L.reduce((a,r) => a + num(r.tps), 0), tvq:L.reduce((a,r) => a + num(r.tvq), 0)};
}
const csvNum = v => v === '' || v == null ? '' : num(v).toFixed(2).replace('.', ',');
function depCsv(y){
  const {L, lignes, P, total, tps, tvq} = depGroupes(y), q = v => `"${String(v ?? '').replace(/"/g,'""')}"`, m = dossiersMap();
  let out = q(`DÉPENSES PROFESSIONNELLES ${y}${profil?.nom ? ' · ' + profil.nom : ''}`) + '\n';
  out += ['Date','Projet','Catégorie','Ligne T2125','Description','Payé à','Montant','TPS/TVH','TVQ','Reçu joint','Notes'].map(q).join(';') + '\n';
  L.forEach(r => { const l = depLigne(r.categorie);
    out += [r.date, depNom(r, m), r.categorie, `${l.no} ${l.nom}`, r.description, r.fournisseur, csvNum(r.montant), csvNum(r.tps), csvNum(r.tvq), r.recu ? 'Oui' : 'Non', r.notes].map(q).join(';') + '\n'; });
  out += ['','','','','','Total', csvNum(total), csvNum(tps), csvNum(tvq)].map(q).join(';') + '\n\n';
  out += q('TOTAUX PAR LIGNE DU FORMULAIRE T2125') + '\n' + ['Ligne','Nom de la ligne','Catégories','Montant','TPS/TVH','TVQ'].map(q).join(';') + '\n';
  lignes.forEach(l => { out += [l.no, l.nom, [...l.cats].join(', '), csvNum(l.total), csvNum(l.tps), csvNum(l.tvq)].map(q).join(';') + '\n'; });
  out += '\n' + q('TOTAUX PAR PROJET') + '\n' + ['Projet','Nombre','Montant'].map(q).join(';') + '\n';
  P.forEach(p => { out += [p.nom, p.items.length, csvNum(p.total)].map(q).join(';') + '\n'; });
  out += '\n' + q(AVIS) + '\n';
  giveFile(`Dépenses ${y}${profil?.nom ? ' ' + profil.nom : ''}.csv`, '\ufeff' + out);
}
async function depPdf(y, annexe){
  const {L, lignes, P, total, tps, tvq} = depGroupes(y);
  if(!L.length) return toast(`Aucune dépense en ${y}.`);
  const S = data.selections.filter(r => (r.dateConfirmation || '').startsWith(y)), cach = S.reduce((a,r) => a + num(r.cachet), 0), paye = S.filter(r => r.paiement === 'Payé').reduce((a,r) => a + num(r.cachet), 0);
  const repas = lignes.find(l => l.no === '8523');
  const p = profil || {};
  const imgs = annexe ? await Promise.all(L.filter(r => r.recu).map(async r => ({r, url: await recuUrl(r.recu)}))) : [];
  const el = $('#rapport');
  el.innerHTML = `<div class="rp-head"><img src="logo-fond-clair.svg" alt="Book It" class="rp-logo"><div><div class="lab">Dépenses professionnelles · travail autonome</div>
      <h1>Rapport des dépenses ${esc(y)}</h1><p>${esc([p.nom, p.titre, p.ville].filter(Boolean).join(' · '))}<br>Préparé le ${fdate(today())} avec Book It</p></div></div>
    <div class="rp-tot"><div><span class="lab">Total des dépenses</span><strong>${money(total)}</strong></div><div><span class="lab">Nombre</span><strong>${L.length}</strong></div>
      ${tps || tvq ? `<div><span class="lab">TPS/TVH · TVQ payées</span><strong>${money(tps)} · ${money(tvq)}</strong></div>` : ''}
      <div><span class="lab">Pour référence : cachets ${esc(y)}</span><strong>${money(cach)}</strong><small>${money(paye)} payés (section Rôles obtenus)</small></div></div>
    <h2>Résumé par ligne du formulaire T2125</h2>
    <table class="rp-t"><thead><tr><th>Ligne</th><th>Nom de la ligne</th><th>Catégories incluses</th><th class="r">Montant</th>${tps || tvq ? '<th class="r">TPS/TVH</th><th class="r">TVQ</th>' : ''}</tr></thead><tbody>
      ${lignes.map(l => `<tr><td>${l.no}</td><td>${esc(l.nom)}</td><td>${esc([...l.cats].join(', '))}</td><td class="r">${money(l.total)}</td>${tps || tvq ? `<td class="r">${money(l.tps)}</td><td class="r">${money(l.tvq)}</td>` : ''}</tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="3">Total</td><td class="r">${money(total)}</td>${tps || tvq ? `<td class="r">${money(tps)}</td><td class="r">${money(tvq)}</td>` : ''}</tr></tfoot></table>
    <p class="rp-note">Au Québec, les mêmes montants se reportent dans les postes correspondants du formulaire TP-80.${repas ? ` Repas et représentation : en général 50 % déductible, soit environ ${money(repas.total/2)} sur ${money(repas.total)}.` : ''}</p>
    <h2>Détail par projet</h2>
    ${P.map(g => `<section class="rp-p"><h3>${esc(g.nom)}<span>${money(g.total)}</span></h3>
      <table class="rp-t"><thead><tr><th>Date</th><th>Catégorie</th><th>Description</th><th>Payé à</th><th class="r">Montant</th><th>Reçu</th></tr></thead><tbody>
      ${g.items.map(r => `<tr><td class="nw">${fdate(r.date)}</td><td>${esc(r.categorie)}<small> · ${depLigne(r.categorie).no}</small></td><td>${esc(r.description)}${r.notes ? `<small><br>${esc(r.notes)}</small>` : ''}</td><td>${esc(r.fournisseur)}</td><td class="r">${money(r.montant)}</td><td>${r.recu ? 'Oui' : '—'}</td></tr>`).join('')}</tbody></table></section>`).join('')}
    <p class="rp-avis">${AVIS}</p>
    ${imgs.length ? `<section class="rp-annexe"><h2>Annexe : reçus</h2>${imgs.map(({r, url}) => `<figure>${r.recu.type === 'application/pdf' || !url ? `<div class="rp-pdf">Reçu en PDF : à ouvrir dans Book It</div>` : `<img src="${esc(url)}" alt="">`}<figcaption>${fdate(r.date)} · ${esc(r.description || r.categorie)} · ${money(r.montant)}</figcaption></figure>`).join('')}</section>` : ''}`;
  await Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  document.body.classList.add('rapport');
  const fin = () => { document.body.classList.remove('rapport'); el.innerHTML = ''; removeEventListener('afterprint', fin); };
  addEventListener('afterprint', fin);
  toast('Choisissez « Enregistrer en PDF » dans la fenêtre d’impression.');
  setTimeout(() => window.print(), 300);
}

/* ---------- Événements ---------- */
$('#tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if(!b) return; current = b.dataset.cat; renderTabs(); renderPanels();
  if(MQ.matches){ const top = $('main').getBoundingClientRect().top + scrollY - 8; if(scrollY > top) scrollTo({top}); } });
$('#fab').onclick = () => { if(!loaded || readOnly) return toast('Un instant, chargement…'); if(current === 'depenses') openDepense(); else openForm('recues'); };
MQ.addEventListener ? MQ.addEventListener('change', () => renderPanels()) : MQ.addListener(() => renderPanels());
$('#year').onchange = e => { year = e.target.value; render(); };
document.addEventListener('click', e => {
  const g = e.target.closest('[data-g]'); if(!g) return;
  if(g.dataset.g === 'reload') loadCloud();
  if(g.dataset.g === 'samples') samples();
  if(g.dataset.g === 'clearEx') ask('Retirer les exemples ?', 'Les entrées d’exemple seront supprimées. Vos propres entrées restent.', clearEx);
  if(g.dataset.g === 'fromLocal'){ try{ const o = JSON.parse(localStorage.getItem(LKEY)); ask('Ajouter à votre compte ?', 'Les entrées enregistrées dans ce navigateur seront copiées dans votre compte.', async () => { const k = await importData(o); try{ localStorage.removeItem(LKEY); }catch(_){} toast(`${k} entrée(s) ajoutée(s)`); }); }catch(_){} }
});
$('#panels').addEventListener('click', e => {
  const th = e.target.closest('th[data-sort]');
  if(th){ const s = sortS[current]; if(s.k === th.dataset.sort) s.asc = !s.asc; else { s.k = th.dataset.sort; s.asc = true; } renderPanels(); return; }
  const b = e.target.closest('button[data-act]'); if(!b) return;
  const id = b.dataset.id, cat = current, act = b.dataset.act;
  if(act.startsWith('dep')){ depAction(b); return; }
  if(act === 'add') openForm('recues');
  if(act === 'edit') openForm(cat, data[cat].find(r => r.id === id));
  if(act === 'toEnv') promote('recues', id);
  if(act === 'toSel') promote('envoyees', id);
  if(act === 'del'){ const r = data[cat].find(x => x.id === id);
    ask('Supprimer cette entrée ?', `« ${r.production || 'Sans titre'} » sera supprimé définitivement.`, async () => { data[cat] = data[cat].filter(x => x.id !== id); render(); toast('Supprimé'); await delEntry(id); }); }
});
$('#panels').addEventListener('input', e => {
  const c = e.target.dataset.q; if(!c) return; query[c] = e.target.value; const pos = e.target.selectionStart; renderPanels();
  const el = document.querySelector(`[data-q="${c}"]`); el.focus(); el.setSelectionRange(pos, pos);
});
$('#panels').addEventListener('change', e => { if(e.target.dataset.dp !== undefined){ depFiltreProjet = e.target.value; renderPanels(); return; }
  if(e.target.dataset.sf){ sfilt[e.target.dataset.sf] = e.target.value; renderPanels(); }
  if(e.target.dataset.so){ const [k,a] = e.target.value.split('|'); sortS[e.target.dataset.so] = {k, asc: a === '1'}; renderPanels(); } });

/* ---------- Version installable (PWA) ---------- */
let installEv = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; $('#installBtn').hidden = false; });
addEventListener('appinstalled', () => { installEv = null; $('#installBtn').hidden = true; toast('Book It est installée'); });
$('#installBtn').onclick = async () => { if(!installEv) return; installEv.prompt(); await installEv.userChoice; installEv = null; $('#installBtn').hidden = true; };
if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});

if(!(CFG.url && CFG.key)) document.body.classList.add('local');
render(); init();
}
