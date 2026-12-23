/* ==========================================================================
   Book It : logique de l'application

   SOMMAIRE
    1. Outils                      10. Bilan
    2. Listes et champs            11. Affichage de la page
    3. État de l'application       12. Formulaires : projets et profil
    4. Lecture des données         13. Formulaire et reçus des dépenses
    5. Enregistrement              14. Rapport pour les impôts
    6. Connexion au compte         15. Exemples, import et export
    7. Éléments d'affichage        16. Actions et événements
    8. Projets, candidatures,      17. Version installable
       rôles obtenus               18. Démarrage
    9. Dépenses

   Pour changer un choix de liste, un champ ou un texte de section : partie 2.
   ========================================================================== */
{

/* ==========================================================================
   1. OUTILS
   ========================================================================== */

/* --- Page --- */
const $ = s => document.querySelector(s);
const byId = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));

let toastTimer;
function toast(message){
  const t = $('#toast');
  t.textContent = message;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2000);
}

/* --- Données --- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const filled = v => v !== '' && v != null;
const joinDot = list => list.filter(Boolean).join(' · ');

/* --- Dates (format AAAA-MM-JJ) --- */
const MOIS = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const iso = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const today = () => iso(new Date());
const thisYear = () => String(new Date().getFullYear());
const addDays = n => { const d = new Date(); d.setDate(d.getDate()+n); return iso(d); };
const dayDiff = (a, b) => Math.round((new Date(a+'T12:00') - new Date(b+'T12:00')) / 864e5);
const fdate = s => { if(!s) return ''; const [y,m,d] = s.split('-'); return `${+d} ${MOIS[+m-1]} ${y}`; };

/* --- Nombres et montants --- */
const num = v => Number(v) || 0;
const sum = (list, key) => list.reduce((total, r) => total + num(r[key]), 0);
const pct = (a, b) => b ? Math.round(a/b*100) : null;
const pctT = v => v === null ? '—' : `${v} %`;
const plural = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
function money(n){
  const devise = profil?.devise || 'CAD';
  try{ return num(n).toLocaleString('fr-CA', {style:'currency', currency:devise}); }
  catch(e){ return num(n).toFixed(2) + ' ' + devise; }
}
function parseMoney(s){
  const n = parseFloat(String(s ?? '').replace(/\s/g,'').replace(/\$|€/g,'').replace(',', '.'));
  return isNaN(n) ? '' : Math.round(n*100)/100;
}
const moneyInput = v => filled(v) ? Number(v).toFixed(2).replace('.', ',') : '';
const deviseSigne = () => ({EUR:'€', GBP:'£', CHF:'CHF'})[profil?.devise] || '$';


/* ==========================================================================
   2. LISTES ET CHAMPS
   ========================================================================== */

/* --- Choix des listes déroulantes --- */
const TYPES = ['Cinéma','Télévision','Série web','Théâtre','Publicité','Doublage / voix','Vidéoclip','Corporatif','Lecture / animation','Jeu vidéo / capture','Autre'];
const AUDS = ['Selftape','En personne','En ligne (direct)','Sans audition'];
const ROLES = ['1er rôle','2e rôle','3e rôle','Figuration','Voix','Autre'];
const UNIONS = ['UDA','ACTRA','SAG-AFTRA','Non-Union','Autres'];
const TITRES = ['Actrice','Acteur','Comédien·ne','Comédienne','Comédien','Artiste','Interprète'];
const DEVISES = ['CAD','EUR','USD','CHF','GBP'];

/* --- Statuts de chaque section, et couleur de leur pastille --- */
const ST_P = ['À envoyer','Audition prévue','Candidature envoyée','Décliné'];
const ST_E = ['En attente','Callback','Chemistry read','Rôle obtenu','Non retenu·e','Aucun retour'];
const ST_S = ['À facturer','Facturé','Payé','Non rémunéré'];
const PILL_CLASS = {
  'Rôle obtenu':'ok', 'Payé':'ok', 'Candidature envoyée':'ok',
  'À envoyer':'w', 'À facturer':'w', 'En attente':'w',
  'Non retenu·e':'no', 'Aucun retour':'no', 'Décliné':'no', 'Non rémunéré':'no'
};

/* --- Anciennes valeurs, converties à la lecture ou à l'importation --- */
const UNION_OLD = {'Non syndiqué':'Non-Union', 'Non-union':'Non-Union', 'Non syndiquée':'Non-Union', 'Autre':'Autres'};
const STATUT_OLD = {'Sélectionnée':'Rôle obtenu', 'Sélectionné':'Rôle obtenu', 'Non retenue':'Non retenu·e', 'Non retenu':'Non retenu·e', 'Chemistry Read':'Chemistry read', 'Sans réponse':'Aucun retour', 'À répondre':'À envoyer'};
const AUD_OLD = {'Self-tape':'Selftape', 'Audition en personne':'En personne', 'Pas d’audition':'Sans audition'};
const ROLE_OLD = {'Figurant':'Figuration', 'Figurante':'Figuration'};

/* --- Définition d'un champ : T(clé, étiquette, type, options) ---
   Options : req = obligatoire, w = pleine largeur, ph = texte d'exemple, o = choix de la liste,
             other = champ « Préciser… » affiché quand le choix est « Autre » (ou la valeur de ov). */
const T = (k, l, t, x = {}) => ({k, l, t, ...x});
const OV = f => f.ov || 'Autre';

/* Champs partagés par les projets reçus et les rôles obtenus */
const P = {
  production:T('production','Nom du projet','text',{req:1}),
  statut:T('statut','Statut','select',{o:ST_P}),
  type:T('type','Type du projet','select',{o:TYPES, other:'typeAutre'}),
  union:T('union','Union','select',{o:UNIONS, other:'unionAutre', ov:'Autres'}),
  role:T('role','Rôle (nom du personnage)','text'),
  typeRole:T('typeRole','Type de rôle','select',{o:ROLES}),
  source:T('source','Reçu de','text'),
  audition:T('audition','Audition','select',{o:AUDS}),
  debut:T('debut','Date de tournage prévue','date'),
  lieu:T('lieu','Lieu de tournage prévu','text',{ph:'Studio, ville…'}),
  remunere:T('remunere','Rémunération','check',{text:'Projet rémunéré', hint:'Laissez la case vide si le projet n’est pas rémunéré.', amount:'cachet'}),
  deplacements:T('deplacements','Déplacements / hébergement','check',{text:'Déplacements/Hébergement couverts', hint:'Laissez la case vide s’ils ne sont pas couverts.'}),
  scenariste:T('scenariste','Scénariste','text',{w:1}),
  realisateur:T('realisateur','Réalisation','group',{ph:'Ajouter les coordonnées', sub:[
    T('realisateurNom','Prénom et nom','text'),
    T('realisateurCourriel','Courriel','email')]})
};
const NOTES = T('notes','Notes','textarea',{w:1});

/* Contacts, et les renseignements demandés pour chacun */
const CONTACTS = [T('producteurInfo','Producteur','contact'), T('client','Client','contact'), T('ressource','Personne-ressource','contact')];
const ALLC = [T('casting','Direction de casting','contact'), ...CONTACTS];
const CSUB = [
  T('nom','Prénom et nom','text'),
  T('entreprise','Entreprise / organisme','text'),
  T('courriel','Courriel','email'),
  T('tel','Téléphone','tel'),
  T('adresse','Adresse','text',{w:1}),
  T('autre','Autre (site web, poste, notes…)','text',{w:1})
];

/* Profil */
const PROF = [
  T('nom','Prénom et nom','text',{req:1, w:1}),
  T('titre','Je me présente comme','select',{o:TITRES}),
  T('ville','Ville','text',{ph:'Montréal, Paris…'}),
  T('agence','Agence','text',{ph:'Laisser vide si aucune'}),
  T('unions','Unions (séparées par des virgules)','text',{ph:'UDA, ACTRA'}),
  T('devise','Devise des cachets','select',{o:DEVISES})
];

/* --- Les trois sections de projets ---
   dk = champ de la date principale, sk = champ du statut, st = choix du statut,
   empty = message quand la section est vide [ordinateur, téléphone], form = titres du formulaire [ajout, modification],
   sorts = tris offerts sur téléphone [champ, croissant, texte]. */
const CATS = {
  recues:{
    tab:'Projets', short:'Projets', title:'Projets reçus', kicker:'Appels, invitations et offres',
    intro:"Les projets qui arrivent par l'agence, une direction de casting ou directement. Passez-les en candidature quand vous envoyez votre selftape ou allez en audition.",
    empty:['Ajoutez un premier projet avec « + Nouveau projet ».', 'Ajoutez un premier projet avec le bouton « + » en bas de l’écran.'],
    form:['Nouveau projet','Modifier le projet'], etape:'Projet reçu', dateLabel:'Reçu le',
    dk:'dateRecue', sk:'statut', st:ST_P,
    fields:[
      T('dateRecue','Date reçue','date',{req:1}),
      T('echeance','Échéance / audition','date'),
      T('projetInfo','Projet','group',{open:1, sub:[P.production, P.statut, P.type, P.union, P.role, P.typeRole, P.source, P.audition, P.debut, P.lieu, P.remunere, P.deplacements, P.scenariste, P.realisateur]}),
      ...CONTACTS, NOTES],
    cols:['dateRecue','production','type','contacts','echeance','statut','notes'],
    sorts:[['dateRecue',0,'Plus récents'], ['dateRecue',1,'Plus anciens'], ['echeance',1,'Échéance'], ['production',1,'Projet (A → Z)'], ['statut',1,'Statut']]
  },
  envoyees:{
    tab:'Candidatures', short:'Candidatures', title:'Candidatures envoyées', kicker:'Selftapes, auditions et soumissions',
    intro:"Chaque selftape, audition ou soumission envoyée, et la suite qu'elle a eue. Quand vous décrochez le rôle, passez-la en rôle obtenu.",
    empty:['Les candidatures arrivent ici quand vous cliquez sur « → Envoyée » dans Projets.', 'Les candidatures arrivent ici quand vous touchez « → Envoyée » dans Projets.'],
    form:['Nouvelle candidature','Modifier la candidature'], etape:'Candidature', dateLabel:'Envoyée le',
    dk:'dateEnvoi', sk:'statut', st:ST_E,
    fields:[
      T('dateEnvoi',"Date d'envoi",'date',{req:1}),
      T('moyen','Audition','select',{o:AUDS}),
      T('production','Production / projet','text',{req:1, w:1}),
      T('role','Rôle','text'),
      T('type','Type','select',{o:TYPES, other:'typeAutre'}),
      T('contact','Personne-ressource','text'),
      T('statut','Statut','select',{o:ST_E}),
      NOTES],
    cols:['dateEnvoi','production','type','moyen','contact','statut','notes'],
    sorts:[['dateEnvoi',0,'Plus récentes'], ['dateEnvoi',1,'Plus anciennes'], ['production',1,'Projet (A → Z)'], ['statut',1,'Statut']]
  },
  selections:{
    tab:'Rôles obtenus', short:'Rôles', title:'Rôles obtenus', kicker:'Contrats, tournages et cachets',
    intro:"Les rôles décrochés, avec les dates de tournage, le cachet convenu et le suivi de la facturation.",
    empty:['Les rôles arrivent ici quand vous cliquez sur « → Rôle obtenu » dans Candidatures.', 'Les rôles arrivent ici quand vous touchez « → Rôle obtenu » dans Candidatures.'],
    form:['Nouveau rôle obtenu','Modifier le rôle obtenu'], etape:'Rôle obtenu', dateLabel:'Confirmé le',
    dk:'dateConfirmation', sk:'paiement', st:ST_S,
    fields:[
      T('dateConfirmation','Date de confirmation','date',{req:1}),
      T('projetInfo','Projet','group',{open:1, sub:[{...P.production, w:1}, P.type, P.union, P.role, P.typeRole, P.source, P.audition, P.debut,
        T('fin','Fin du tournage (si plusieurs jours)','date'),
        T('heure',"Heure d'appel",'time'),
        P.lieu,
        T('cachet','Cachet','money'),
        T('paiement','Paiement','select',{o:ST_S}),
        T('facture','N° de facture','text'),
        T('datePaiement','Date de paiement','date'),
        P.deplacements, P.scenariste, P.realisateur]}),
      ...CONTACTS, NOTES],
    cols:['dateConfirmation','production','type','contacts','debut','cachet','paiement','notes'],
    sorts:[['dateConfirmation',0,'Plus récents'], ['dateConfirmation',1,'Plus anciens'], ['debut',1,'Date de tournage'], ['cachet',0,'Cachet le plus élevé'], ['paiement',1,'Paiement'], ['production',1,'Projet (A → Z)']]
  }
};
const ORDER = ['recues','envoyees','selections'];
const ALL = [...ORDER, 'depenses'];

const flatList = list => list.flatMap(f => f.t === 'group' ? flatList(f.sub) : [f]);
const fieldsOf = cat => flatList(CATS[cat].fields);

/* --- Dépenses (pour les impôts du travail autonome) ---
   Catégories pensées pour les comédien·nes, avec la ligne du formulaire T2125 (Canada) où elles se reportent le plus souvent.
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
const DEP_COLS = ['date','production','categorie','description','montant','recu'];
const DEP_SORTS = [['date',0,'Plus récentes'], ['date',1,'Plus anciennes'], ['montant',0,'Montant le plus élevé'], ['categorie',1,'Catégorie'], ['production',1,'Projet (A → Z)']];
const DEP_FIELDS = [
  T('date','Date','date',{req:1}),
  T('montant','Montant total payé','money',{req:1}),
  T('categorie','Catégorie','select',{o:DEP_LABELS, req:1, w:1}),
  T('description','Description','text',{w:1, ph:'Ex. : coaching pour le callback, taxi vers le plateau'}),
  T('fournisseur','Payé à (fournisseur)','text',{ph:'Studio, photographe, agence…'})
];
const DEP_TAXES = [T('tps','TPS / TVH payée','money'), T('tvq','TVQ payée','money')];
const DEP_GENERAL = '__gen'; // filtre « Général (sans projet) »
const AVIS = 'Book It vous aide à classer vos dépenses. Ce n’est pas un avis fiscal : vérifiez avec votre comptable ce qui est déductible dans votre situation.';

/* --- Titres des colonnes --- */
const COL = {
  dateRecue:'Reçu', echeance:'Échéance', production:'Projet', type:'Type', contacts:'Contacts', statut:'Statut', notes:'Notes',
  dateEnvoi:'Envoyée', moyen:'Audition', contact:'Personne-ressource',
  dateConfirmation:'Confirmé', debut:'Tournage', cachet:'Cachet', paiement:'Paiement',
  date:'Date', categorie:'Catégorie', description:'Description', montant:'Montant', recu:'Reçu'
};


/* ==========================================================================
   3. ÉTAT DE L'APPLICATION
   ========================================================================== */
const LKEY = 'suivi-comediens-v1';         // données gardées dans le navigateur (mode démonstration)
const BUCKET = 'recus';                    // dossier des reçus dans Supabase
const CFG = window.SUIVI_CONFIG || {};
const MQ = matchMedia('(max-width:760px)'); // téléphone : fiches au lieu du tableau

/* Données */
const clean = d => Object.fromEntries(ALL.map(cat => [cat, [...(d?.[cat] || [])]]));
let profil = null;
let data = clean();

/* Compte et chargement */
let mode = 'wait';                         // 'wait', 'cloud' (compte Supabase) ou 'local' (démonstration)
let sb = null, user = null;
let recovering = false, loaded = false, loadErr = '';

/* Affichage : section, année, tris, recherches et filtres */
let current = 'recues', year = 'all', depFiltreProjet = '';
const sortS = {
  recues:{k:'dateRecue', asc:false}, envoyees:{k:'dateEnvoi', asc:false},
  selections:{k:'dateConfirmation', asc:false}, depenses:{k:'date', asc:false}
};
const query = {recues:'', envoyees:'', selections:'', depenses:''};
const sfilt = {recues:'', envoyees:'', selections:'', depenses:''};

/* Formulaire ouvert : {type:'projet' | 'profil' | 'depense', …} */
let editing = null;
let projOuvert = null;                     // projet de la fenêtre « Dépenses du projet »


/* ==========================================================================
   4. LECTURE DES DONNÉES
   ========================================================================== */
const findIn = (cat, id) => data[cat].find(r => r.id === id);

/* --- Année affichée --- */
const dateKey = cat => cat === 'depenses' ? 'date' : CATS[cat].dk;
const inYear = (cat, y = year) => data[cat].filter(r => y === 'all' || (r[dateKey(cat)] || '').startsWith(y));
const yearsOf = cat => data[cat].map(r => (r[dateKey(cat)] || '').slice(0,4)).filter(Boolean);

/* --- Valeurs d'une entrée --- */
const typeOf = r => r.type === 'Autre' && r.typeAutre ? r.typeAutre : r.type;
function unionOf(r){
  const u = UNION_OLD[r.union] || r.union;
  return u === 'Autres' && r.unionAutre ? r.unionAutre : u;
}
const roleOf = r => joinDot([r.role, r.typeRole]);
function fieldText(r, f){
  if(f.t === 'contact') return contactText(r[f.k]);
  if(f.t === 'check') return r[f.k] === true ? f.text : r[f.k] === false ? 'Non' : '';
  if(f.other && r[f.k] === OV(f) && r[f.other]) return r[f.other];
  return String(r[f.k] ?? '');
}

/* --- Contacts --- */
const hasC = o => o && typeof o === 'object' && CSUB.some(c => o[c.k]);
const contactText = o => hasC(o) ? joinDot(CSUB.map(c => o[c.k])) : '';
const contactName = o => joinDot([o.nom, o.entreprise]) || '—';
const contactsOf = r => ALLC.filter(f => hasC(r[f.k])).map(f => ({label:f.l, ...r[f.k]}));

/* --- Tournage --- */
const shootEnd = r => r.fin && r.fin >= r.debut ? r.fin : r.debut;
const shootPlan = r => joinDot([fdate(r.debut), r.lieu]);
const shootCall = r => joinDot([r.heure ? r.heure.replace(':',' h ') : '', r.lieu]);
function shootState(r){
  const t = today(), fin = shootEnd(r);
  if(fin < t) return {label:'Tourné', cls:'ok'};
  if(r.debut <= t) return {label: r.debut === fin ? 'Aujourd’hui' : 'En tournage', cls:'ok'};
  const n = dayDiff(r.debut, t);
  if(n === 1) return {label:'Demain', cls:'w'};
  if(n <= 14) return {label:`Dans ${n} jours`, cls:'w'};
  return {label:'Prévu', cls:''};
}

/* --- Dossiers ---
   Un « dossier » = un projet suivi d'une section à l'autre (projet reçu → candidature → rôle obtenu).
   Une dépense est rattachée au dossier, donc elle reste visible dans les trois sections. */
function dossierKey(cat, r){
  if(cat === 'recues') return r.id;
  if(cat === 'envoyees') return r.projetId || r.id;
  if(r.projetId) return r.projetId;
  if(r.envoiId){ const e = findIn('envoyees', r.envoiId); return e ? (e.projetId || e.id) : r.envoiId; }
  return r.id;
}
function dossiersMap(){
  const map = new Map();
  ORDER.forEach(cat => data[cat].forEach(r => {
    const key = dossierKey(cat, r), date = r[CATS[cat].dk] || '';
    const d = map.get(key) || {key, production:'', etape:'', date:''};
    if(r.production) d.production = r.production;
    d.etape = CATS[cat].etape;
    if(date > d.date) d.date = date;
    map.set(key, d);
  }));
  return map;
}
const dossiersNommes = map => [...map.values()].filter(d => d.production);

/* --- Dépenses --- */
function depLigne(categorie){
  const c = DEP_CATS.find(x => x[0] === categorie) || DEP_CATS[DEP_CATS.length-1];
  return {no:c[1], nom:c[2]};
}
const depNom = (r, map) => r.dossier ? (map.get(r.dossier)?.production || r.production || 'Projet supprimé') : 'Général (sans projet)';
const depTitre = r => r.description || r.categorie;
const depsDe = key => data.depenses.filter(d => d.dossier === key);

/* --- Tri (tableaux et fiches) --- */
function sortRows(rows, {k, asc}, valueOf){
  const compare = k === 'cachet' || k === 'montant'
    ? (a, b) => num(a[k]) - num(b[k])
    : (a, b) => String(valueOf(a)).localeCompare(String(valueOf(b)), 'fr');
  return rows.sort((a, b) => asc ? compare(a, b) : compare(b, a));
}


/* ==========================================================================
   5. ENREGISTREMENT
   Compte Supabase (privé) ou, sans configuration, ce navigateur.
   ========================================================================== */

/* --- Dans ce navigateur --- */
const readLocal = () => { try{ return JSON.parse(localStorage.getItem(LKEY) || 'null'); }catch(e){ return null; } };
function localLoad(){
  const o = readLocal(); if(!o) return;
  profil = o.profil || null;
  data = clean(o.data);
}
function localSave(){
  try{ localStorage.setItem(LKEY, JSON.stringify({profil, data})); }
  catch(e){ toast('Ce navigateur refuse d’enregistrer : exportez une sauvegarde.'); }
}

/* --- Dans le compte --- */
function dbFail(e){
  console.error(e);
  if(e?.code === '23514') toast('Base de données à mettre à jour : exécutez mise-a-jour-depenses.sql dans Supabase.');
  else if(e?.status === 401 || /JWT|session/i.test(e?.message || '')) toast('Votre session a expiré. Reconnectez-vous.');
  else toast('Enregistrement impossible pour le moment. Vérifiez votre connexion et réessayez.');
}
/* Lance une requête et affiche l'erreur s'il y en a une. Répond true si tout va bien. */
async function dbRun(request){
  const {error} = await request;
  if(error) dbFail(error);
  return !error;
}
const dbRow = (cat, r) => ({user_id:user.id, id:r.id, cat, data:clone(r), updated_at:new Date().toISOString()});

/* --- Enregistrer et supprimer --- */
async function putMany(list){ // list : [[section, entrée], …]
  if(mode !== 'cloud') return localSave();
  for(let i = 0; i < list.length; i += 300){
    const rows = list.slice(i, i+300).map(([cat, r]) => dbRow(cat, r));
    if(!await dbRun(sb.from('entrees').upsert(rows))) return;
  }
}
const putEntry = (cat, r) => putMany([[cat, r]]);
async function delEntries(ids){
  if(mode !== 'cloud') return localSave();
  await dbRun(sb.from('entrees').delete().in('id', ids));
}
async function putProfil(){
  if(mode !== 'cloud') return localSave();
  await dbRun(sb.from('profils').upsert({user_id:user.id, data:clone(profil), updated_at:new Date().toISOString()}));
}

/* --- Charger le compte --- */
function loadFail(e){
  console.error(e);
  loadErr = 'Impossible de charger vos données pour le moment.';
  $('#note').innerHTML = `<span>${loadErr}</span><button data-g="reload">Réessayer</button>`;
}
async function loadCloud(){
  loadErr = ''; mode = 'cloud'; loaded = false; profil = null; data = clean();
  render();
  const p = await sb.from('profils').select('data').maybeSingle();
  const rows = [];
  for(let from = 0; ; from += 1000){
    const r = await sb.from('entrees').select('id,cat,data').order('id').range(from, from + 999);
    if(r.error) return loadFail(r.error);
    rows.push(...r.data);
    if(r.data.length < 1000) break;
  }
  if(p.error) return loadFail(p.error);
  profil = p.data?.data || null;
  rows.forEach(r => { if(data[r.cat]) data[r.cat].push({...r.data, id:r.id}); });
  loaded = true;
  render();
  if(!profil) openProfil(true);
}


/* ==========================================================================
   6. CONNEXION AU COMPTE
   ========================================================================== */

/* --- Les quatre écrans : t = titre, p = texte, f = champs, b = bouton, l = liens --- */
const AUTH = {
  connexion:{t:'Connexion', b:'Se connecter', f:['email','pass'], l:[['inscription','Créer un compte'], ['oubli','Mot de passe oublié ?']]},
  inscription:{t:'Créer votre compte', b:'Créer mon compte', f:['email','pass'], l:[['connexion','J’ai déjà un compte : me connecter']],
    p:'Bienvenue ! Créez votre compte gratuit avec votre courriel et un mot de passe. Vos données sont liées à votre compte et ne sont visibles par personne d’autre.'},
  oubli:{t:'Mot de passe oublié', b:'Recevoir le lien', f:['email'], l:[['connexion','Retour à la connexion']],
    p:'Nous vous enverrons un lien pour choisir un nouveau mot de passe.'},
  nouveau:{t:'Nouveau mot de passe', b:'Enregistrer', f:['pass'], l:[], p:'Choisissez votre nouveau mot de passe.'}
};

/* --- Messages d'erreur en français --- */
const AUTH_ERR = [
  [/Error sending/i, 'Le courriel n’a pas pu être envoyé. Réessayez dans quelques minutes.'],
  [/Invalid login credentials/i, 'Courriel ou mot de passe incorrect.'],
  [/already registered|already been registered/i, 'Un compte existe déjà avec ce courriel. Connectez-vous.'],
  [/Email not confirmed/i, 'Confirmez d’abord votre adresse : ouvrez le courriel de confirmation reçu.'],
  [/at least|weak|Password should/i, 'Mot de passe trop faible : au moins 8 caractères.'],
  [/rate limit|too many|security purposes/i, 'Trop de tentatives. Patientez quelques minutes.'],
  [/invalid.*email|Unable to validate email/i, 'Adresse courriel invalide.'],
  [/fetch|network/i, 'Connexion impossible. Vérifiez Internet.']
];
function authError(e){
  const message = e?.message || '';
  return AUTH_ERR.find(([motif]) => motif.test(message))?.[1] || message || 'Erreur inattendue.';
}

/* --- Affichage --- */
function showAuth(v, msg){
  const a = AUTH[v], nouveau = v !== 'connexion';
  const email = `<div class="f"><label for="a_email">Courriel</label><input id="a_email" type="email" autocomplete="email" required></div>`;
  const pass = `<div class="f"><label for="a_pass">Mot de passe</label><input id="a_pass" type="password" minlength="8" autocomplete="${nouveau ? 'new-password' : 'current-password'}" required>${nouveau ? '<span class="hint">Au moins 8 caractères.</span>' : ''}</div>`;
  document.body.classList.add('out');
  $('#authView').innerHTML = `<div class="card authc">
    <div class="dh"><img class="logo" src="logo.svg" alt="Book It" width="127" height="36" style="height:36px;margin-bottom:12px"><h2 id="authT">${a.t}</h2></div>
    <div class="authb">${a.p ? `<p class="hint">${a.p}</p>` : ''}
      <form id="authF" data-v="${v}" novalidate>
        <div class="grid" style="grid-template-columns:1fr">${a.f.includes('email') ? email : ''}${a.f.includes('pass') ? pass : ''}</div>
        <p id="authMsg" class="amsg${msg ? ' ok' : ''}" role="status">${esc(msg)}</p>
        <button class="btn main" style="width:100%;justify-content:center">${a.b}</button>
      </form>
      <div class="alinks">${a.l.map(([k, t]) => `<button data-auth="${k}">${t}</button>`).join('')}</div>
    </div></div>`;
  setTimeout(() => $('#authView input')?.focus(), 30);
}
function showApp(){
  document.body.classList.remove('out');
  $('#authView').innerHTML = '';
}

/* --- Envoi du formulaire ---
   Chaque écran répond avec le résultat de Supabase, ou rien s'il a déjà changé d'écran. */
const backUrl = () => location.origin + location.pathname;
const AUTH_SUBMIT = {
  connexion:(email, password) => sb.auth.signInWithPassword({email, password}),
  async inscription(email, password){
    const r = await sb.auth.signUp({email, password, options:{emailRedirectTo:backUrl()}});
    if(r.error || r.data.session) return r;
    showAuth('connexion', `Presque fini ! Ouvrez le courriel envoyé à ${email} et cliquez sur le lien de confirmation, puis connectez-vous.`);
  },
  async oubli(email){
    const r = await sb.auth.resetPasswordForEmail(email, {redirectTo:backUrl()});
    if(r.error) return r;
    showAuth('connexion', `Si un compte existe pour ${email}, un lien vient d’y être envoyé.`);
  },
  async nouveau(email, password){
    const r = await sb.auth.updateUser({password});
    if(r.error) return r;
    recovering = false;
    showApp(); toast('Mot de passe changé'); loadCloud();
  }
};
async function submitAuth(form){
  const v = form.dataset.v, msg = $('#authMsg'), btn = form.querySelector('button.main');
  const email = $('#a_email')?.value.trim(), pass = $('#a_pass')?.value;
  if($('#a_email') && !/^\S+@\S+\.\S+$/.test(email)){ msg.textContent = 'Indiquez une adresse courriel valide.'; return; }
  if($('#a_pass') && v !== 'connexion' && pass.length < 8){ msg.textContent = 'Le mot de passe doit avoir au moins 8 caractères.'; return; }
  btn.disabled = true;
  msg.classList.add('ok');
  msg.textContent = 'Un instant…';
  let r;
  try{ r = await AUTH_SUBMIT[v](email, pass); if(!r) return; }
  catch(err){ r = {error:err}; }
  btn.disabled = false;
  msg.classList.remove('ok');
  msg.textContent = r.error ? authError(r.error) : '';
}
$('#authView').addEventListener('click', e => { const b = e.target.closest('[data-auth]'); if(b) showAuth(b.dataset.auth); });
$('#authView').addEventListener('submit', e => { e.preventDefault(); submitAuth(e.target); });

/* --- Suivi de la session --- */
function onAuthChange(ev, session){
  if(ev === 'PASSWORD_RECOVERY'){ recovering = true; showAuth('nouveau'); return; }
  if(recovering) return;
  const u = session?.user || null;
  if(u){
    try{ localStorage.setItem('suivi_compte','1'); }catch(e){}
    if(!user || u.id !== user.id){ user = u; showApp(); setTimeout(loadCloud, 0); }
    return;
  }
  user = null; profil = null; data = clean(); loaded = false; mode = 'cloud';
  renderHead();
  if(ev === 'INITIAL_SESSION') showAuth(localStorage.getItem('suivi_compte') ? 'connexion' : 'inscription');
  else if(ev === 'SIGNED_OUT') showAuth('connexion', 'Vous êtes déconnecté·e. À bientôt !');
  else showAuth('connexion');
}
async function deleteAccount(){
  await removeAllRecus();
  if(!await dbRun(sb.rpc('supprimer_mon_compte'))) return;
  await sb.auth.signOut();
  showAuth('connexion', 'Votre compte et toutes vos données ont été supprimés.');
}


/* ==========================================================================
   7. ÉLÉMENTS D'AFFICHAGE
   Petits morceaux de HTML réutilisés dans toutes les sections.
   ========================================================================== */

/* --- Pastilles --- */
const pill = (text, cls = '') => `<span class="pill ${cls}">${esc(text)}</span>`;
const statusPill = v => v ? pill(v, PILL_CLASS[v]) : '';
/* Union : même style que « Non rémunéré » pour Non-Union, --ok pour toutes les autres */
function unionPill(r){
  const u = unionOf(r);
  return u ? pill(u, u === 'Non-Union' ? 'no' : 'ok') : '';
}
/* Union, audition, rémunération et déplacements (la fiche du téléphone montre aussi le type) */
function tagsHtml(cat, r, fiche = false){
  const audition = fiche && cat === 'envoyees' ? '' : r.audition;
  const montant = filled(r.cachet) && !(fiche && cat === 'selections') ? ' · ' + money(r.cachet) : '';
  return [
    fiche && typeOf(r) ? pill(typeOf(r)) : '',
    unionPill(r),
    audition ? pill(audition) : '',
    r.remunere === true ? pill('Rémunéré' + montant, 'ok') : r.remunere === false && cat === 'recues' ? pill('Non rémunéré', 'no') : '',
    r.deplacements === true ? pill('Dépl. couverts', 'ok') : ''
  ].join('');
}

/* --- Boutons d'une entrée (les actions sont en partie 16) --- */
const actBtn = (act, id, text, cls = '', attrs = '') => `<button class="ico ${cls}" data-act="${act}" data-id="${esc(id)}" ${attrs}>${text}</button>`;
const editBtns = (r, edit = 'edit', del = 'del') => actBtn(edit, r.id, 'Modifier') + actBtn(del, r.id, '✕', 'x', 'aria-label="Supprimer"');
const recuBtn = (r, text, attrs = '') => actBtn('depRecu', r.id, text, '', attrs);
/* Étape suivante : « → Envoyée » ou « → Rôle obtenu » */
function moveBtn(cat, r, titre = false){
  if(cat === 'recues' && !['Candidature envoyée','Décliné'].includes(r.statut))
    return actBtn('toEnv', r.id, '→ Envoyée', 'mv', titre ? 'title="Copier dans les candidatures envoyées"' : '');
  if(cat === 'envoyees' && r.statut !== 'Rôle obtenu')
    return actBtn('toSel', r.id, '→ Rôle obtenu', 'mv', titre ? 'title="Copier dans les rôles obtenus"' : '');
  return '';
}
function depBtn(cat, r){
  const key = dossierKey(cat, r), deps = depsDe(key);
  return `<button class="ico dep" data-act="depProj" data-k="${esc(key)}" title="Dépenses liées à ce projet">${deps.length ? `Dépenses · ${money(sum(deps, 'montant'))}` : '+ Dépense'}</button>`;
}

/* --- Listes déroulantes : options = textes, ou paires [valeur, texte] --- */
const optionsHtml = (options, selected) => options.map(o => {
  const [value, text] = Array.isArray(o) ? o : [o, o];
  return `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(text)}</option>`;
}).join('');
/* Tri, sur téléphone seulement (sur ordinateur, on clique sur les titres de colonnes) */
function sortSelect(cat, sorts){
  const s = sortS[cat], cur = `${s.k}|${s.asc ? 1 : 0}`;
  const options = sorts.map(([k, asc, text]) => [`${k}|${asc}`, text]);
  if(!options.some(([value]) => value === cur)) options.unshift([cur, `Tri : ${COL[s.k] || s.k}`]);
  return `<select data-so="${cat}" aria-label="Trier">${optionsHtml(options, cur)}</select>`;
}
const searchInput = cat => `<input type="search" placeholder="Rechercher…" value="${esc(query[cat])}" data-q="${cat}" aria-label="Rechercher">`;
const statusSelect = (cat, label, tous, options) => `<select data-sf="${cat}" aria-label="${label}"><option value="">${tous}</option>${optionsHtml(options, sfilt[cat])}</select>`;

/* --- Sections, cartes et tuiles --- */
const sectionHtml = (cat, {kicker, title, intro, filters = '', cls = ''}, content) => `<section data-cat="${cat}">
  <div class="phead ${cls}"><div><div class="lab">${kicker}</div><h2>${title}</h2><p>${intro}</p></div>${filters}</div>
  ${content}</section>`;
const cardHtml = (kicker, title, content) => `<article class="card bc"><div class="lab">${kicker}</div><h3>${title}</h3>${content}</article>`;
const tile = (label, value, note = '', cls = '') => `<div class="tile"><span class="lab">${label}</span><strong ${cls ? `class="${cls}"` : ''}>${value}</strong>${note ? `<small>${note}</small>` : ''}</div>`;
const barRow = (label, width, value, cls = '') => `<div class="row"><span>${label}</span><span class="trk"><span class="bar ${cls}" style="width:${width}%"></span></span><span class="rn">${value}</span></div>`;
const totalBar = (label, value, cls = '') => `<div class="total-bar ${cls}"><span class="lab">${label}</span><strong>${value}</strong></div>`;
const infoList = pairs => {
  const rows = pairs.filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  return rows ? `<dl class="c-info">${rows}</dl>` : '';
};

/* --- Liste vide : rien d'enregistré, ou aucun résultat pour la recherche --- */
function emptyHtml(cat, title, message, conseil){
  const none = !data[cat].length, first = !ALL.some(c => data[c].length);
  return `<div class="empty"><h3>${none ? title : 'Aucun résultat'}</h3>${none ? message : conseil}
    ${first && loaded ? '<br><button class="btn" data-g="samples">Voir avec des exemples</button>' : ''}</div>`;
}

/* --- Tableaux --- */
const sortTh = (cat, k) => { const s = sortS[cat]; return `<th data-sort="${k}" class="${s.k === k ? 'on' + (s.asc ? ' asc' : '') : ''}">${COL[k]}</th>`; };
const plainTh = (...titles) => titles.map(t => `<th class="nc">${t}</th>`).join('');
const tableHtml = (head, body, foot = '') => `<table class="stack"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot ? `<tfoot><tr>${foot}</tr></tfoot>` : ''}</table>`;
const actsCell = buttons => `<td><div class="acts">${buttons}</div></td>`;
const emptyRow = (span, empty) => `<tr><td colspan="${span}">${empty}</td></tr>`;
const smallLine = text => text ? `<small class="ln">${text}</small>` : '';

/* Sur petit écran, les tableaux sont empilés : chaque cellule reçoit le titre de sa colonne (data-l). */
new MutationObserver(() => {
  for(const cell of document.querySelectorAll('.stack td:not([data-l])')){
    let i = 0, previous = cell;
    while(previous = previous.previousElementSibling) i += previous.colSpan;
    cell.dataset.l = cell.closest('table').rows[0].cells[i]?.textContent.replace(/[↑↓]/g,'') || '';
  }
}).observe(document, {childList:true, subtree:true});


/* ==========================================================================
   8. PROJETS, CANDIDATURES ET RÔLES OBTENUS
   ========================================================================== */

/* --- Entrées à afficher : année, filtre, recherche et tri --- */
function rowsFor(cat){
  const cfg = CATS[cat], q = query[cat].toLowerCase(), fields = fieldsOf(cat), {k} = sortS[cat];
  let rows = inYear(cat);
  if(sfilt[cat]) rows = rows.filter(r => r[cfg.sk] === sfilt[cat]);
  if(q) rows = rows.filter(r => fields.some(f => fieldText(r, f).toLowerCase().includes(q)));
  return sortRows(rows, sortS[cat], r => {
    if(k === 'contacts') return [r.source, ...ALLC.map(f => contactText(r[f.k]))].filter(Boolean).join(' ');
    if(k === 'type') return typeOf(r) || '';
    return r[k] ?? '';
  });
}

/* --- Ordinateur : une cellule du tableau --- */
function cell(cat, k, r){
  const v = r[k];
  switch(k){
    case 'production': {
      const role = roleOf(r), real = r.realisateurNom || r.realisateurCourriel;
      const prevu = cat === 'recues' ? shootPlan(r) : '', tags = tagsHtml(cat, r);
      return `<td class="prod">${esc(r.production)}${role ? `<small>${esc(role)}</small>` : ''}${real ? `<small>Réalisation : ${esc(real)}</small>` : ''}${prevu ? `<small>Tournage prévu : ${esc(prevu)}</small>` : ''}${tags ? `<span class="tags">${tags}</span>` : ''}</td>`;
    }
    case 'debut': {
      if(!r.debut) return `<td>${pill('Date à confirmer')}</td>`;
      const st = shootState(r), call = shootCall(r);
      return `<td class="tour"><span class="dd">${fdate(r.debut)}${r.fin && r.fin !== r.debut ? '<br>→ ' + fdate(r.fin) : ''}</span>${call ? `<small>${esc(call)}</small>` : ''}${pill(st.label, st.cls)}</td>`;
    }
    case 'contacts': {
      const contacts = contactsOf(r).map(c => `<div><b>${c.label}</b>${esc(contactName(c))}${[c.courriel, c.tel].filter(Boolean).map(x => `<br><span>${esc(x)}</span>`).join('')}</div>`);
      return `<td class="ct">${r.source ? `<div><b>Reçu de</b>${esc(r.source)}</div>` : ''}${contacts.join('')}</td>`;
    }
    case 'statut':
    case 'paiement': return `<td>${statusPill(v)}</td>`;
    case 'cachet': return `<td class="num">${filled(v) ? money(v) : ''}</td>`;
    case 'type': return `<td>${esc(typeOf(r))}</td>`;
    case 'notes': return `<td class="notes">${esc(v)}</td>`;
    case CATS[cat].dk:
    case 'echeance': return `<td class="d">${fdate(v)}</td>`;
    default: return `<td>${esc(v)}</td>`;
  }
}

/* --- Téléphone : une fiche --- */
function mcard(cat, r, ro){
  const cfg = CATS[cat], role = roleOf(r), tags = tagsHtml(cat, r, true);

  /* Renseignements propres à chaque section */
  const info = [];
  if(cat === 'recues') info.push(['Échéance', fdate(r.echeance)], ['Tournage prévu', esc(shootPlan(r))]);
  if(cat === 'envoyees') info.push(['Audition', esc(r.moyen)], ['Personne-ressource', esc(r.contact)]);
  if(cat === 'selections'){
    let tournage = pill('Date à confirmer');
    if(r.debut){
      const st = shootState(r), call = shootCall(r);
      tournage = `${fdate(r.debut)}${r.fin && r.fin !== r.debut ? ' → ' + fdate(r.fin) : ''}${call ? '<br>' + esc(call) : ''}<br>${pill(st.label, st.cls)}`;
    }
    info.push(['Tournage', tournage],
      ['Cachet', filled(r.cachet) ? `<strong>${money(r.cachet)}</strong>` : ''],
      ['Facture', joinDot([esc(r.facture), r.datePaiement ? `${r.paiement === 'Payé' ? 'payée' : 'paiement prévu'} le ${fdate(r.datePaiement)}` : ''])]);
  }
  const {realisateurNom:nom, realisateurCourriel:courriel} = r;
  info.push(['Réalisation', nom || courriel ? `${esc(nom)}${courriel ? ` <a href="mailto:${esc(courriel)}">${nom ? '✉ Écrire' : esc(courriel)}</a>` : ''}` : ''],
    ['Scénario', esc(r.scenariste)]);

  /* Contacts, avec liens pour appeler ou écrire */
  const line = html => html ? `<span class="cl">${html}</span>` : '';
  const contact = (label, name, details = '') => `<div class="cx"><b>${label}</b><span class="cn">${esc(name)}</span>${details}</div>`;
  const contacts = contactsOf(r).map(c => contact(c.label, contactName(c),
    line((c.tel ? `<a href="tel:${esc(c.tel.replace(/[^\d+]/g,''))}">☎ ${esc(c.tel)}</a>` : '') + (c.courriel ? `<a href="mailto:${esc(c.courriel)}">✉ ${esc(c.courriel)}</a>` : ''))
    + line(esc(c.adresse)) + line(esc(c.autre))));
  if(r.source) contacts.unshift(contact('Reçu de', r.source));

  return `<article class="card mc-card">
    <div class="c-top"><span>${cfg.dateLabel} ${fdate(r[cfg.dk])}</span>${statusPill(r[cfg.sk])}</div>
    <h3 class="c-title">${esc(r.production) || 'Sans titre'}</h3>
    ${role ? `<div class="c-role">${esc(role)}</div>` : ''}
    ${tags ? `<div class="tags">${tags}</div>` : ''}
    ${infoList(info)}
    ${contacts.length ? `<details class="c-contacts"><summary>Contacts (${contacts.length})</summary>${contacts.join('')}</details>` : ''}
    ${r.notes ? `<p class="c-notes">${esc(r.notes)}</p>` : ''}
    ${ro ? '' : `<div class="c-acts">${moveBtn(cat, r)}${editBtns(r)}</div><div class="c-dep">${depBtn(cat, r)}</div>`}
  </article>`;
}

/* --- Section complète --- */
function renderPanel(cat){
  const cfg = CATS[cat], rows = rowsFor(cat), ro = !loaded, mobile = MQ.matches;
  const empty = rows.length ? '' : emptyHtml(cat, 'Rien pour l’instant', cfg.empty[mobile ? 1 : 0], 'Essayez une autre recherche, un autre statut ou une autre année.');
  const total = cat === 'selections' && rows.length ? money(sum(rows, 'cachet')) : '';

  let list;
  if(mobile){
    list = `<div class="mcards">${total ? totalBar('Total des cachets affichés', total) : ''}${empty || rows.map(r => mcard(cat, r, ro)).join('')}</div>`;
  }else{
    const row = r => `<tr>${cfg.cols.map(k => cell(cat, k, r)).join('')}${actsCell(ro ? '' : `<div class="ar">${editBtns(r)}</div>${moveBtn(cat, r, true)}${depBtn(cat, r)}`)}</tr>`;
    const avant = cfg.cols.indexOf('cachet');
    list = `<div class="card tw">${tableHtml(
      cfg.cols.map(k => sortTh(cat, k)).join('') + plainTh(''),
      empty ? emptyRow(cfg.cols.length + 1, empty) : rows.map(row).join(''),
      total ? `<td colspan="${avant}">Total des cachets affichés</td><td class="num">${total}</td><td colspan="${cfg.cols.length - avant}"></td>` : '')}</div>`;
  }
  const filters = `<div class="filters">${cat === 'recues' && !ro ? '<button class="btn main" data-act="add">+ Nouveau projet</button>' : ''}
    ${searchInput(cat)}${statusSelect(cat, 'Filtrer par statut', 'Tous les statuts', cfg.st)}${mobile ? sortSelect(cat, cfg.sorts) : ''}</div>`;
  return sectionHtml(cat, {...cfg, filters}, list);
}


/* ==========================================================================
   9. DÉPENSES
   ========================================================================== */
const taxesText = (r, tps) => joinDot([r.tps ? `${tps} ${money(r.tps)}` : '', r.tvq ? `TVQ ${money(r.tvq)}` : '']);
/* Total par catégorie, de la plus élevée à la moins élevée : [[catégorie, total], …] */
function totauxParCategorie(list){
  const totaux = {};
  list.forEach(r => totaux[r.categorie] = (totaux[r.categorie] || 0) + num(r.montant));
  return Object.entries(totaux).sort((a, b) => b[1] - a[1]);
}

/* --- Dépenses à afficher : année, filtres, recherche et tri --- */
function depRows(map){
  const q = query.depenses.toLowerCase(), {k} = sortS.depenses;
  let rows = inYear('depenses');
  if(sfilt.depenses) rows = rows.filter(r => r.categorie === sfilt.depenses);
  if(depFiltreProjet) rows = rows.filter(r => depFiltreProjet === DEP_GENERAL ? !r.dossier : r.dossier === depFiltreProjet);
  if(q) rows = rows.filter(r => [r.description, r.fournisseur, r.categorie, r.notes, depNom(r, map)].some(v => String(v || '').toLowerCase().includes(q)));
  return sortRows(rows, sortS.depenses, r => k === 'production' ? depNom(r, map) : (r[k] ?? ''));
}

/* --- Ordinateur : une ligne du tableau --- */
const depRow = (r, map, ro) => `<tr>
  <td class="d">${fdate(r.date)}</td>
  <td class="prod">${esc(depNom(r, map))}</td>
  <td>${esc(r.categorie)}${smallLine(`T2125 · ${depLigne(r.categorie).no}`)}</td>
  <td>${esc(r.description)}${smallLine(esc(r.fournisseur))}${smallLine(esc(r.notes))}</td>
  <td class="num">${money(r.montant)}${smallLine(taxesText(r, 'TPS'))}</td>
  <td>${r.recu ? recuBtn(r, 'Voir', 'title="Voir le reçu"') : pill('Aucun', 'w')}</td>
  ${actsCell(ro ? '' : `<div class="ar">${editBtns(r, 'depEdit', 'depDel')}</div>`)}</tr>`;

/* --- Téléphone : une fiche --- */
const depCard = (r, map, ro) => `<article class="card mc-card">
  <div class="c-top"><span>${fdate(r.date)}</span><strong class="c-amt">${money(r.montant)}</strong></div>
  <h3 class="c-title">${esc(depTitre(r))}</h3>
  <div class="c-role">${esc(depNom(r, map))}</div>
  <div class="tags">${pill(r.categorie)}${r.recu ? pill('Reçu joint', 'ok') : pill('Sans reçu', 'w')}</div>
  ${infoList([['Payé à', esc(r.fournisseur)], ['Taxes', taxesText(r, 'TPS/TVH')]])}
  ${r.notes ? `<p class="c-notes">${esc(r.notes)}</p>` : ''}
  ${ro ? '' : `<div class="c-acts">${r.recu ? recuBtn(r, 'Voir le reçu') : ''}${editBtns(r, 'depEdit', 'depDel')}</div>`}
</article>`;

/* --- Section complète --- */
function renderDepenses(){
  const ro = !loaded, mobile = MQ.matches, map = dossiersMap(), rows = depRows(map);
  const all = inYear('depenses'), sansRecu = all.filter(r => !r.recu).length, [plusGros] = totauxParCategorie(all);
  const projets = dossiersNommes(map).sort((a, b) => a.production.localeCompare(b.production, 'fr'));
  const affiche = money(sum(rows, 'montant'));

  const resume = `<div class="card dep-sum"><div class="tiles">
      ${tile(`Total · ${year === 'all' ? 'toutes les années' : esc(year)}`, money(sum(all, 'montant')), plural(all.length, 'dépense'))}
      ${tile('Liées à un projet', money(sum(all.filter(r => r.dossier), 'montant')), 'le reste est général')}
      ${tile('Sans reçu', sansRecu, sansRecu ? 'pensez à les photographier' : 'tout est en ordre')}
      ${tile('Plus gros poste', plusGros ? esc(plusGros[0]) : '—', plusGros ? money(plusGros[1]) : 'aucune dépense', 'tsm')}</div>
    <p class="bn">${AVIS}</p></div>`;

  const empty = rows.length ? '' : emptyHtml('depenses', 'Aucune dépense pour l’instant',
    'Notez vos photos, cours, selftapes, déplacements et commissions au fil de l’année. En avril, le rapport sera prêt pour votre comptable.',
    'Essayez une autre recherche, une autre catégorie ou une autre année.');
  const list = mobile
    ? `<div class="mcards">${empty || totalBar('Total affiché', affiche) + rows.map(r => depCard(r, map, ro)).join('')}</div>`
    : `<div class="card tw">${tableHtml(
        DEP_COLS.map(k => k === 'recu' ? plainTh(COL[k]) : sortTh('depenses', k)).join('') + plainTh(''),
        empty ? emptyRow(DEP_COLS.length + 1, empty) : rows.map(r => depRow(r, map, ro)).join(''),
        empty ? '' : `<td colspan="4">Total affiché</td><td class="num">${affiche}</td><td colspan="2"></td>`)}</div>`;

  const filters = `<div class="filters dep-filters">
    <div class="r1">${ro ? '' : '<button class="btn main" data-act="depAdd">+ Nouvelle dépense</button>'}<button class="btn rap" data-act="depRapport">Rapport pour les impôts</button></div>
    <div class="r2">${searchInput('depenses')}${statusSelect('depenses', 'Filtrer par catégorie', 'Toutes les catégories', DEP_LABELS)}
      <select data-dp="" aria-label="Filtrer par projet"><option value="">Tous les projets</option>${optionsHtml([[DEP_GENERAL, 'Général (sans projet)'], ...projets.map(d => [d.key, d.production])], depFiltreProjet)}</select>
      ${mobile ? sortSelect('depenses', DEP_SORTS) : ''}</div></div>`;
  return sectionHtml('depenses', {cls:'dep-ph', kicker:'Pour vos impôts de travailleur·euse autonome', title:'Dépenses', filters,
    intro:'Vos frais professionnels, liés à un projet ou généraux. À la fin de l’année, sortez un rapport classé par projet et par ligne du formulaire T2125, prêt pour votre comptable.'}, resume + list);
}

/* --- Fenêtre « Dépenses du projet » --- */
function openProjDeps(key){
  projOuvert = key;
  $('#pt').textContent = dossiersMap().get(key)?.production || 'Projet';
  renderProjDeps();
  if(!$('#pdlg').open) $('#pdlg').showModal();
}
function renderProjDeps(){
  if(!projOuvert) return;
  const deps = depsDe(projOuvert).sort((a, b) => (b.date||'').localeCompare(a.date||''));
  const item = r => `<div class="pitem">
    <div class="pi-main"><span class="pi-d">${fdate(r.date)}</span><b>${esc(depTitre(r))}</b><small>${esc(joinDot([r.categorie, r.fournisseur]))}</small></div>
    <div class="pi-amt">${money(r.montant)}</div>
    <div class="pi-acts">${r.recu ? recuBtn(r, 'Reçu') : pill('Sans reçu', 'w')}${editBtns(r, 'depEdit', 'depDel')}</div></div>`;
  $('#pbody').innerHTML = deps.length
    ? `<div class="plist">${deps.map(item).join('')}</div>${totalBar('Total du projet', money(sum(deps, 'montant')), 'ptot')}`
    : '<p class="hint">Aucune dépense pour ce projet. Ajoutez par exemple la location d’un studio pour la selftape, un coaching, le taxi vers le plateau ou la commission d’agence.</p>';
}


/* ==========================================================================
   10. BILAN
   Chaque carte du bilan a sa fonction. renderBilan() les assemble dans l'ordre.
   ========================================================================== */

/* Entrées d'une année, et parcours de chaque projet : src = l'entrée d'origine, env = candidature envoyée, obt = rôle obtenu */
function parcoursDe(y){
  const R = inYear('recues', y), E = inYear('envoyees', y), S = inYear('selections', y), D = [];
  const projet = r => r.projetId && findIn('recues', r.projetId), candidature = r => r.envoiId && findIn('envoyees', r.envoiId);
  R.forEach(p => {
    const envois = data.envoyees.filter(e => e.projetId === p.id);
    const obt = data.selections.some(s => s.projetId === p.id) || envois.some(e => e.statut === 'Rôle obtenu');
    D.push({src:p, env: obt || envois.length > 0 || p.statut === 'Candidature envoyée', obt});
  });
  E.filter(e => !projet(e)).forEach(e => D.push({src:{type:e.type, typeAutre:e.typeAutre, audition:e.moyen}, env:true, obt:e.statut === 'Rôle obtenu'}));
  S.filter(s => !projet(s) && !candidature(s)).forEach(s => D.push({src:s, env:true, obt:true}));
  return {R, E, S, D};
}

function bilanParcours({R, E, S}){
  const max = Math.max(R.length, E.length, S.length, 1);
  const step = (label, n, cls) => barRow(label, Math.max(n/max*100, n ? 3 : 0), `<b>${n}</b>`, cls);
  return cardHtml('Le parcours', 'De la réception au rôle obtenu', `
    ${step('Projets reçus', R.length)}${step('Candidatures', E.length)}${step('Rôles obtenus', S.length, 't')}
    <p class="bn">${pctT(pct(E.length, R.length))} des projets ont mené à une candidature, et ${pctT(pct(S.length, E.length))} des candidatures à un rôle.${S.length > E.length ? ' Certains rôles ont été entrés directement, sans candidature : les taux sont approximatifs.' : ''}</p>`);
}

function bilanRevenus({S}){
  const total = sum(S, 'cachet'), paye = sum(S.filter(r => r.paiement === 'Payé'), 'cachet');
  const nbCachets = S.filter(r => num(r.cachet) > 0).length;
  /* Une colonne par année, ou par mois si une année est choisie */
  const parAn = year === 'all', periode = r => (r.dateConfirmation || '').slice(...(parAn ? [0,4] : [5,7]));
  const periodes = parAn
    ? [...new Set(S.map(periode).filter(Boolean))].sort().map(y => [y, y])
    : MOIS.map((m, i) => [String(i+1).padStart(2,'0'), m.replace('.','')]);
  const cols = periodes.map(([p, label]) => ({label, v:sum(S.filter(r => periode(r) === p), 'cachet')}));
  const max = Math.max(1, ...cols.map(c => c.v));
  const graphique = `<div class="mc" role="img" aria-label="Cachets par période">${cols.map(c => `<div class="mcol" title="${c.label} : ${money(c.v)}"><span class="marea"><span class="mbar" style="height:${c.v/max*100}%"></span></span><span class="ml">${c.label}</span></div>`).join('')}</div>
    <div class="mlist">${cols.filter(c => c.v).map(c => `<span>${c.label} : <b>${money(c.v)}</b></span>`).join('')}</div>`;
  return cardHtml('Les revenus', 'Cachets des rôles obtenus', `
    <div class="tiles">${tile('Total', money(total))}${tile('Payé', money(paye))}${tile('À recevoir', money(total - paye))}${tile('Cachet moyen', money(nbCachets ? total/nbCachets : 0))}</div>
    <div class="sub">Cachets par ${parAn ? 'année' : 'mois'} de confirmation</div>
    ${cols.length && total ? graphique : '<p class="bn">Aucun cachet pour cette période.</p>'}`);
}

function bilanDepenses({S}){
  const deps = inYear('depenses'), total = sum(deps, 'montant'), cachets = sum(S, 'cachet');
  const rows = totauxParCategorie(deps), max = Math.max(1, ...rows.map(r => r[1]));
  return cardHtml('Les dépenses', 'Ce que le métier vous a coûté', `
    <div class="tiles">${tile('Dépenses', money(total), plural(deps.length, 'entrée'))}${tile('Cachets', money(cachets), 'rôles obtenus')}${tile('Cachets moins dépenses', money(cachets - total), 'avant impôts')}</div>
    ${rows.length
      ? `<div class="sub">Par catégorie</div><div class="rates" style="margin-top:0;grid-template-columns:1fr">${rows.map(([nom, v]) => barRow(esc(nom), v/max*100, money(v), 't')).join('')}</div>`
      : '<p class="bn">Aucune dépense pour cette période. Ajoutez-les dans l’onglet Dépenses.</p>'}`);
}

function bilanTaux({D}){
  const envoyes = D.filter(d => d.env);
  const bloc = (nom, valeur) => {
    const groupes = {};
    envoyes.forEach(d => {
      const k = valeur(d.src); if(!k) return;
      const g = groupes[k] ||= {env:0, obt:0};
      g.env++; if(d.obt) g.obt++;
    });
    const rows = Object.entries(groupes).map(([k, g]) => ({k, ...g, taux:pct(g.obt, g.env)})).sort((a, b) => b.taux - a.taux || b.env - a.env);
    return `<div><h4>${nom}</h4>${rows.map(g => barRow(esc(g.k), g.taux, `${g.obt}/${g.env} · ${g.taux} %`, 't')).join('') || '<p class="bn">Pas encore de données.</p>'}</div>`;
  };
  return cardHtml('Ce qui fonctionne', 'Taux de réussite par catégorie', `
    <div class="rates">${bloc('Type de projet', typeOf)}${bloc('Type de rôle', r => r.typeRole)}${bloc('Union', unionOf)}${bloc('Audition', r => r.audition)}</div>
    <p class="bn">Rôles obtenus ÷ candidatures. « 2/5 · 40 % » veut dire 2 rôles pour 5 candidatures.</p>`);
}

function bilanSources({D}){
  const sources = {};
  D.forEach(d => {
    const k = (d.src.source || '').trim(); if(!k) return;
    const s = sources[k] ||= {n:0, env:0, obt:0};
    s.n++; if(d.env) s.env++; if(d.obt) s.obt++;
  });
  const rows = Object.entries(sources).sort((a, b) => b[1].n - a[1].n);
  return cardHtml('Les sources', "D'où viennent les occasions", rows.length
    ? `<div class="tw">${tableHtml(plainTh('Reçu de','Projets','Candidatures','Rôles','Réussite'),
        rows.map(([nom, s]) => `<tr><td class="prod">${esc(nom)}</td><td>${s.n}</td><td>${s.env}</td><td>${s.obt}</td><td>${pctT(pct(s.obt, s.env))}</td></tr>`).join(''))}</div>`
    : '<p class="bn">Remplissez « Reçu de » dans vos projets pour voir quelles sources rapportent le plus.</p>');
}

function bilanSuivis({E, S}){
  /* Délai moyen en jours entre deux dates ; les délais inconnus ou négatifs sont ignorés */
  const delaiMoyen = paires => {
    const jours = paires.filter(([debut, fin]) => debut && fin).map(([debut, fin]) => dayDiff(fin, debut)).filter(n => n >= 0);
    return jours.length ? plural(Math.round(jours.reduce((a, n) => a + n, 0) / jours.length), 'jour') : '—';
  };
  const versCandidature = delaiMoyen(E.map(e => [findIn('recues', e.projetId)?.dateRecue, e.dateEnvoi]));
  const versRole = delaiMoyen(S.map(s => [findIn('envoyees', s.envoiId)?.dateEnvoi, s.dateConfirmation]));
  const part = statut => { const n = E.filter(e => e.statut === statut).length; return [pctT(pct(n, E.length)), `${n} sur ${E.length}`]; };
  const tournages = S.filter(r => r.debut), jours = tournages.reduce((a, r) => a + dayDiff(shootEnd(r), r.debut) + 1, 0);
  return cardHtml('Les suivis', 'Réponses, délais et tournages', `<div class="tiles">
    ${tile('Sans retour', ...part('Aucun retour'))}${tile('Non retenu·e', ...part('Non retenu·e'))}
    ${tile('Projet → candidature', versCandidature, 'délai moyen')}${tile('Candidature → rôle', versRole, 'délai moyen')}
    ${tile('Jours de tournage', jours, plural(tournages.length, 'tournage'))}</div>`);
}

function bilanComparaison(actuelle){
  if(year === 'all') return cardHtml('La comparaison', 'D’une année à l’autre', '<p class="bn">Choisissez une année en haut de la page pour la comparer avec la précédente.</p>');
  const prev = String(+year-1), avant = parcoursDe(prev), titre = `${esc(year)} par rapport à ${prev}`;
  if(!avant.R.length && !avant.E.length && !avant.S.length) return cardHtml('La comparaison', titre, `<p class="bn">Pas de données pour ${prev}.</p>`);

  /* [titre, calcul, affichage, affichage de l'écart] */
  const mesures = [
    ['Projets reçus', d => d.R.length],
    ['Candidatures', d => d.E.length],
    ['Rôles obtenus', d => d.S.length],
    ['Taux de réussite', d => pct(d.S.length, d.E.length), pctT, n => n + ' pts'],
    ['Cachets', d => sum(d.S, 'cachet'), money, money]
  ];
  const row = ([nom, calcul, texte = String, ecartTexte = String]) => {
    const a = calcul(avant), b = calcul(actuelle), ecart = b - a;
    let evolution = '—', cls = '';
    if(a !== null && b !== null){
      evolution = ecart === 0 ? '=' : (ecart > 0 ? '▲ +' : '▼ −') + ecartTexte(Math.abs(ecart));
      cls = ecart > 0 ? 'up' : ecart < 0 ? 'down' : '';
    }
    return `<tr><td>${nom}</td><td>${texte(a)}</td><td><strong>${texte(b)}</strong></td><td class="${cls}">${evolution}</td></tr>`;
  };
  return cardHtml('La comparaison', titre, `<div class="tw"><table><thead><tr>${plainTh('', prev, esc(year), 'Évolution')}</tr></thead><tbody>${mesures.map(row).join('')}</tbody></table></div>`);
}

function renderBilan(){
  const d = parcoursDe(year);
  const cartes = [bilanParcours, bilanRevenus, bilanDepenses, bilanTaux, bilanSources, bilanSuivis, bilanComparaison];
  return sectionHtml('bilan', {kicker:'Rétrospective', title:`Bilan · ${year === 'all' ? 'toutes les années' : esc(year)}`,
    intro:"Calculé à partir de vos sections. Changez l'année en haut de la page pour une autre période."},
    `<div class="bg">${cartes.map(carte => carte(d)).join('')}</div>`);
}


/* ==========================================================================
   11. AFFICHAGE DE LA PAGE
   ========================================================================== */

/* --- En-tête : profil, année et chiffres clés --- */
function renderHead(){
  const p = profil || {};
  $('#name').textContent = p.nom || 'Mon suivi';
  $('#kind').textContent = p.titre || '';
  $('#kind').hidden = !p.titre;
  $('#meta').textContent = joinDot([p.agence ? 'Agence : ' + p.agence : '', p.unions, p.ville]);
  document.title = p.nom ? `Book It · ${p.nom}` : 'Book It';

  const annees = [...new Set([thisYear(), ...ALL.flatMap(yearsOf)])].sort().reverse();
  if(!annees.includes(year)) year = 'all';
  $('#year').innerHTML = optionsHtml([['all', 'Toutes les années'], ...annees], year);

  const R = inYear('recues'), E = inYear('envoyees'), S = inYear('selections');
  const total = sum(S, 'cachet'), paye = sum(S.filter(r => r.paiement === 'Payé'), 'cachet');
  const attente = E.filter(r => ['En attente','Callback','Chemistry read'].includes(r.statut)).length;
  const aVenir = data.selections.filter(r => r.debut && shootEnd(r) >= today()).sort((a, b) => a.debut.localeCompare(b.debut));
  const stat = (label, n, detail, cls = '') => `<div class="stat ${cls}"><div class="lab">${label}</div><div class="n">${n}</div><div class="s">${detail}</div></div>`;
  $('#stats').innerHTML =
    stat('Projets', R.length, `${R.filter(r => r.statut === 'À envoyer').length} à envoyer`)
    + stat('Candidatures', E.length, `${attente} en attente de réponse`)
    + stat('Rôles obtenus', S.length, `Taux : ${pctT(pct(S.length, E.length))}`)
    + stat('Tournages à venir', aVenir.length, aVenir[0] ? `Prochain : ${fdate(aVenir[0].debut)} · ${esc(aVenir[0].production)}` : 'Aucun prévu')
    + stat('Cachets', money(total), `${money(paye)} reçus<br>${money(total - paye)} à recevoir`, 'hl');
}

/* --- Onglets --- */
const BICON = '<svg width="16" height="13" viewBox="0 0 16 13" aria-hidden="true"><rect x="1" y="7" width="3" height="6" rx="1" fill="currentColor"/><rect x="6.5" y="3.5" width="3" height="9.5" rx="1" fill="currentColor"/><rect x="12" y="0" width="3" height="13" rx="1" fill="currentColor"/></svg>';
function renderTabs(){
  const tab = (cat, content, cls = '') => `<button class="tab ${cls}" role="tab" aria-selected="${cat === current}" data-cat="${cat}">${content}</button>`;
  const noms = cat => CATS[cat] || {tab:'Dépenses', short:'Dépenses'};
  $('#tabs').innerHTML = ALL.map(cat => tab(cat, `<span class="tl">${noms(cat).tab}</span><span class="ts">${noms(cat).short}</span><span class="c">${inYear(cat).length}</span>`)).join('')
    + tab('bilan', `Bilan<span class="c bi">${BICON}</span>`, 'bil');
  document.body.classList.toggle('can-add', ['recues','depenses'].includes(current) && loaded);
  $('#fab').setAttribute('aria-label', current === 'depenses' ? 'Nouvelle dépense' : 'Nouveau projet');
}

/* --- Messages : sous les chiffres (#note) et en bas de page (#store) --- */
function setNote(){
  if(!loaded){ $('#note').textContent = 'Chargement de vos données…'; return; }
  const local = mode === 'cloud' && !ALL.some(cat => data[cat].length) ? readLocal() : null;
  const nLocal = ALL.reduce((n, cat) => n + (local?.data?.[cat]?.length || 0), 0);
  const exemples = ALL.some(cat => data[cat].some(r => r.exemple));
  $('#note').innerHTML = (exemples ? '<span>Ces entrées sont des exemples.</span><button data-g="clearEx">Retirer les exemples</button>' : '')
    + (nLocal ? `<span>${nLocal} entrée(s) trouvée(s) dans ce navigateur.</span><button data-g="fromLocal">Les ajouter à mon compte</button>` : '');
  $('#store').textContent = mode === 'cloud'
    ? `Connecté·e : ${user?.email || ''}. Vos données sont liées à votre compte et ne sont visibles par aucun autre utilisateur.`
    : 'Mode démonstration : les données restent dans ce navigateur seulement. Exportez une sauvegarde de temps à autre.';
}

/* --- Tout afficher --- */
function renderPanels(){
  $('#panels').innerHTML = current === 'bilan' ? renderBilan() : current === 'depenses' ? renderDepenses() : renderPanel(current);
}
function render(){ renderHead(); renderTabs(); renderPanels(); setNote(); }


/* ==========================================================================
   12. FORMULAIRES : PROJETS ET PROFIL
   Une seule fenêtre (#dlg) sert aux projets, au profil et aux dépenses.
   ========================================================================== */
const dlg = $('#dlg');
const formError = (message, color = 'var(--hot)') => { $('#derr').style.color = color; $('#derr').textContent = message; };
function openDialog(kicker, title, body, focus){
  $('#dk').textContent = kicker;
  $('#dt').textContent = title;
  formError('');
  $('#dbody').innerHTML = body;
  dlg.showModal();
  if(focus) setTimeout(() => $(focus)?.focus(), 30);
}

/* --- HTML d'un champ, selon son type --- */
function fieldHtml(f, rec){
  const id = 'f_' + f.k, v = (f.k === 'union' && UNION_OLD[rec?.union]) || (rec?.[f.k] ?? '');
  const block = (label, content) => `<div class="f ${f.w ? 'w' : ''}">${label}${content}</div>`;
  const details = (open, resume, content) => `<details class="cg" ${open ? 'open' : ''}><summary>${f.l} <span>${resume}</span></summary><div class="grid">${content}</div></details>`;
  const amountInput = (inputId, value) => `<div class="money-in"><input id="${inputId}" inputmode="decimal" placeholder="0,00" value="${moneyInput(value)}"><span>${deviseSigne()}</span></div>`;

  if(f.t === 'group'){
    const name = rec?.[f.sub[0].k] || '';
    return details(f.open || name, name ? esc(name) : (f.ph || 'Nom, rôle, équipe…'), f.sub.map(x => fieldHtml(x, rec)).join(''));
  }
  if(f.t === 'contact'){
    const rempli = hasC(v);
    return details(rempli, rempli ? esc(v.nom || v.entreprise || v.courriel) : 'Ajouter les coordonnées',
      CSUB.map(c => `<div class="f ${c.w ? 'w' : ''}"><label for="${id}_${c.k}">${c.l}</label><input id="${id}_${c.k}" type="${c.t}" value="${esc(v[c.k])}"></div>`).join(''));
  }
  if(f.t === 'check'){
    const montant = f.amount ? `<div class="amount" id="${id}_am" ${v === true ? '' : 'hidden'}><label class="fl" for="f_${f.amount}">Montant</label>${amountInput('f_' + f.amount, rec?.[f.amount])}</div>` : '';
    return block(`<span class="fl">${f.l}</span>`, `<div class="check-wrap">
      <label class="chk"><input type="checkbox" id="${id}" data-am="${f.amount ? id + '_am' : ''}" ${v === true ? 'checked' : ''}><span>${f.text}</span></label>
      ${f.hint ? `<span class="hint">${f.hint}</span>` : ''}</div>${montant}`);
  }

  let input;
  if(f.t === 'select'){
    const options = v && !f.o.includes(v) ? [...f.o, v] : f.o;
    input = `<select id="${id}"><option value=""></option>${optionsHtml(options, v)}</select>`;
    if(f.other) input += `<input class="other" id="f_${f.other}" placeholder="Préciser…" aria-label="${f.l} : préciser" data-ov="${OV(f)}" value="${esc(rec?.[f.other])}" ${v === OV(f) ? '' : 'hidden'}>`;
  }
  else if(f.t === 'textarea') input = `<textarea id="${id}">${esc(v)}</textarea>`;
  else if(f.t === 'money') input = amountInput(id, v);
  else input = `<input id="${id}" type="${f.t}" placeholder="${esc(f.ph)}" value="${esc(v)}">`;
  return block(`<label for="${id}">${f.l}${f.req ? ' *' : ''}</label>`, input);
}
const fieldsHtml = (fields, rec) => fields.map(f => fieldHtml(f, rec)).join('');

/* --- Lecture des champs remplis --- */
const inputValue = k => byId('f_' + k).value.trim();
function readField(f, rec){
  if(f.t === 'contact'){
    const o = Object.fromEntries(CSUB.map(c => [c.k, inputValue(`${f.k}_${c.k}`)]));
    rec[f.k] = hasC(o) ? o : null;
  }
  else if(f.t === 'check'){
    rec[f.k] = byId('f_' + f.k).checked;
    if(f.amount) rec[f.amount] = rec[f.k] ? parseMoney(inputValue(f.amount)) : '';
  }
  else{
    rec[f.k] = f.t === 'money' ? parseMoney(inputValue(f.k)) : inputValue(f.k);
    if(f.other) rec[f.other] = rec[f.k] === OV(f) ? inputValue(f.other) : '';
  }
}
/* Répond null (et affiche l'erreur) si un champ obligatoire est vide. */
function readFields(fields){
  const rec = {};
  for(const f of fields){
    readField(f, rec);
    if(f.req && !filled(rec[f.k])){
      const el = byId('f_' + f.k);
      formError(`« ${f.l} » est obligatoire.`);
      el.closest('details')?.setAttribute('open','');
      el.focus();
      return null;
    }
  }
  return rec;
}
/* Remplace l'entrée si elle existe déjà, sinon l'ajoute. */
function storeEntry(cat, id, rec){
  const i = data[cat].findIndex(r => r.id === id);
  if(i < 0){ data[cat].push({id, ...rec}); return data[cat].at(-1); }
  return data[cat][i] = {...data[cat][i], ...rec};
}

/* --- Projet, candidature ou rôle obtenu ---
   link (étape suivante) : extra = liens à garder, origin = entrée d'origine dont le statut change. */
function openForm(cat, rec, link){
  const cfg = CATS[cat], r = {...rec};
  editing = {type:'projet', cat, id:r.id || null, link};
  if(!r.id){ r[cfg.dk] ||= today(); r[cfg.sk] ||= cfg.st[0]; }
  openDialog(cfg.kicker, cfg.form[r.id ? 1 : 0], `<div class="grid">${fieldsHtml(cfg.fields, r)}</div>`, '#f_production');
}
async function saveProjet({cat, id, link}){
  const rec = readFields(fieldsOf(cat)); if(!rec) return;
  const saved = storeEntry(cat, id || uid(), id ? rec : {...rec, ...link?.extra});
  dlg.close(); current = cat; render(); toast('Enregistré');
  await putEntry(cat, saved);
  const origin = !id && link?.origin, source = origin && findIn(origin.cat, origin.id);
  if(source){ source.statut = origin.statut; render(); await putEntry(origin.cat, source); }
}

/* --- Étape suivante : le formulaire est prérempli avec l'entrée d'origine --- */
function promoteToEnvoi(id){
  const r = findIn('recues', id); if(!r) return;
  openForm('envoyees', {
    dateEnvoi:today(), moyen:r.audition, production:r.production, role:roleOf(r), type:r.type, typeAutre:r.typeAutre, statut:'En attente', notes:r.notes,
    contact: r.casting?.nom || r.casting?.entreprise || r.ressource?.nom || r.ressource?.courriel || r.source || ''
  }, {origin:{cat:'recues', id, statut:'Candidature envoyée'}, extra:{projetId:id}});
}
function promoteToRole(id){
  const r = findIn('envoyees', id); if(!r) return;
  const p = (r.projetId && findIn('recues', r.projetId)) || data.recues.find(x => x.production && x.production === r.production);
  let base = {};
  if(p){
    fieldsOf('selections').flatMap(f => [f.k, f.other]).forEach(k => { if(k && filled(p[k])) base[k] = clone(p[k]); });
    if(p.remunere === true && p.cachet !== '') base.cachet = p.cachet;
  }
  else base = {production:r.production, role:r.role, type:r.type, typeAutre:r.typeAutre, audition:r.moyen, ressource: r.contact ? {nom:r.contact} : null};
  openForm('selections', {...base, notes: base.notes || r.notes, dateConfirmation:today(), paiement: p?.remunere === false ? 'Non rémunéré' : 'À facturer'},
    {origin:{cat:'envoyees', id, statut:'Rôle obtenu'}, extra:{...(p ? {projetId:p.id} : {}), envoiId:id}});
}

/* --- Profil --- */
function openProfil(first){
  editing = {type:'profil'};
  const bienvenue = '<p class="hint">Ces renseignements personnalisent votre suivi : votre nom en en-tête, vos unions dans les listes et la devise de vos cachets. Vous pourrez les modifier plus tard.</p>';
  const compte = `<h4>Compte</h4><p class="hint">Connecté·e avec ${esc(user?.email)}.</p><button type="button" class="danger" id="delAcc">Supprimer mon compte et toutes mes données</button>`;
  openDialog(first ? 'Bienvenue' : 'Profil', first ? 'Créez votre profil' : 'Mon profil',
    `${first ? bienvenue : ''}<div class="grid">${fieldsHtml(PROF, profil || {devise:'CAD', unions:'UDA, ACTRA'})}</div>${!first && mode === 'cloud' ? compte : ''}`);
}
async function saveProfil(){
  const p = Object.fromEntries(PROF.map(f => [f.k, inputValue(f.k)]));
  if(!p.nom) return formError('Indiquez votre prénom et votre nom.');
  profil = p;
  dlg.close(); render(); toast('Profil enregistré');
  await putProfil();
}

/* --- Fenêtre de confirmation --- */
let onYes = null;
function ask(title, message, action){
  $('#ct').textContent = title;
  $('#cm').textContent = message;
  onYes = action;
  $('#conf').showModal();
}


/* ==========================================================================
   13. FORMULAIRE ET REÇUS DES DÉPENSES
   ========================================================================== */
function openDepense(rec, dossier){
  const r = rec ? {...rec} : {date:today(), dossier: dossier ?? (depFiltreProjet === DEP_GENERAL ? '' : depFiltreProjet)};
  editing = {type:'depense', id:r.id || null, recu:r.recu || null, retirer:false, fichier:null};
  const map = dossiersMap();
  const projets = dossiersNommes(map).sort((a, b) => b.date.localeCompare(a.date)).map(d => [d.key, `${d.production} · ${d.etape}`]);
  if(r.dossier && !map.has(r.dossier)) projets.push([r.dossier, r.production || 'Projet supprimé']);
  const [date, montant, ...autres] = DEP_FIELDS;
  openDialog('Dépense professionnelle', rec ? 'Modifier la dépense' : 'Nouvelle dépense', `<div class="grid">
    ${fieldsHtml([date, montant], r)}
    <div class="f w"><label for="f_dossier">Projet</label><select id="f_dossier"><option value="">Général (sans projet précis)</option>${optionsHtml(projets, r.dossier)}</select>
      <span class="hint">Les photos, cours, cotisations et abonnements vont souvent dans « Général ».</span></div>
    ${fieldsHtml(autres, r)}
    <p class="hint w" id="depLigne"></p>
    <details class="cg w" ${r.tps || r.tvq ? 'open' : ''}><summary>Taxes payées <span>Si vous êtes inscrit·e aux taxes</span></summary><div class="grid">${fieldsHtml(DEP_TAXES, r)}
      <p class="hint w">Seulement si vous percevez la TPS et la TVQ : ces montants servent à réclamer les crédits de taxe (CTI et RTI).</p></div></details>
    <div class="f w"><span class="fl">Reçu</span><div class="recu-box" id="recuBox"></div>
      <input type="file" id="f_recu" accept="image/*,application/pdf" hidden><span class="hint">Photo ou PDF. La photo est réduite avant l’envoi.</span></div>
    ${fieldHtml(NOTES, r)}</div>`, '#f_montant');
  majLigne();
  majRecuBox();
}
/* Ligne du T2125 suggérée sous la catégorie */
function majLigne(){
  const categorie = inputValue('categorie');
  if(!categorie){ $('#depLigne').textContent = ''; return; }
  const {no, nom} = depLigne(categorie);
  const conseil = {
    '8523':' En général, seulement 50 % des repas et frais de représentation sont déductibles.',
    '9281':' Notez aussi vos kilomètres : la partie professionnelle compte.'
  }[no] || '';
  $('#depLigne').textContent = `Ligne suggérée au formulaire T2125 : ${no} · ${nom}.${conseil}`;
}
async function saveDepense(ed){
  const rec = readFields([...DEP_FIELDS, ...DEP_TAXES, NOTES]); if(!rec) return;
  if(!(rec.montant > 0)){ formError('Indiquez un montant plus grand que zéro.'); $('#f_montant').focus(); return; }
  const id = ed.id || uid();
  rec.dossier = inputValue('dossier');
  rec.production = rec.dossier ? (dossiersMap().get(rec.dossier)?.production || findIn('depenses', ed.id)?.production || '') : '';
  rec.recu = ed.retirer ? null : ed.recu;
  if(ed.fichier){
    const btn = $('#frm button.main');
    btn.disabled = true;
    formError('Envoi du reçu…', 'var(--mute)');
    try{ rec.recu = await saveRecu(id, ed.fichier); formError(''); }
    catch(err){ console.error(err); formError(recuErr(err)); return; }
    finally{ btn.disabled = false; }
  }
  const saved = storeEntry('depenses', id, rec);
  dlg.close(); render(); renderProjDeps(); toast('Dépense enregistrée');
  await putEntry('depenses', saved);
  if(ed.recu?.path && ed.recu.path !== saved.recu?.path) await removeRecu(ed.recu.path);
}

/* --- Reçu dans le formulaire : joindre, voir, remplacer, retirer --- */
function majRecuBox(){
  const {fichier, recu, retirer} = editing;
  const btn = (action, text, cls = '', attrs = '') => `<button type="button" class="ico ${cls}" data-recu="${action}" ${attrs}>${text}</button>`;
  $('#recuBox').innerHTML = fichier ? pill(fichier.name, 'ok') + btn('choisir', 'Changer') + btn('annuler', '✕', 'x', 'aria-label="Retirer"')
    : recu && !retirer ? pill('Reçu joint', 'ok') + btn('voir', 'Voir') + btn('choisir', 'Remplacer') + btn('retirer', '✕', 'x', 'aria-label="Retirer le reçu"')
    : '<button type="button" class="btn" data-recu="choisir">📷 Joindre une photo ou un PDF</button>';
}
const RECU_ACTIONS = {
  choisir(){ $('#f_recu').click(); },
  voir(){ showRecu({recu:editing.recu, description:$('#f_description').value}); },
  annuler(){ editing.fichier = null; $('#f_recu').value = ''; majRecuBox(); },
  retirer(){ editing.retirer = true; majRecuBox(); }
};
function choisirRecu(input){
  const fichier = input.files[0]; if(!fichier) return;
  if(fichier.size > 15e6){ toast('Fichier trop lourd (15 Mo maximum).'); input.value = ''; return; }
  editing.fichier = fichier;
  majRecuBox();
}

/* --- Stockage des reçus : Supabase (dossier privé par compte) ou, en mode démonstration, ce navigateur --- */
const estPdf = recu => recu.type === 'application/pdf';
function recuErr(e){
  const message = e?.message || '';
  if(/bucket|not found/i.test(message)) return 'Le stockage des reçus n’est pas encore activé : exécutez mise-a-jour-depenses.sql dans Supabase.';
  if(/row-level|security|unauthorized|403/i.test(message)) return 'Envoi refusé : vérifiez que mise-a-jour-depenses.sql a bien été exécuté.';
  return e?.local || 'Le reçu n’a pas pu être envoyé. Vérifiez votre connexion et réessayez.';
}
/* Réduit une photo : côté le plus long = max pixels, qualité JPEG = q */
async function shrink(file, max, q){
  const url = URL.createObjectURL(file);
  try{
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', q));
  }
  finally{ URL.revokeObjectURL(url); }
}
const toDataUrl = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); });
async function saveRecu(id, file){
  const cloud = mode === 'cloud', pdf = estPdf(file) || /\.pdf$/i.test(file.name);
  let blob = file, type = pdf ? 'application/pdf' : 'image/jpeg';
  if(!pdf){
    try{ blob = await shrink(file, cloud ? 1800 : 1100, cloud ? .82 : .7); }
    catch(e){
      if(!cloud) throw {local:'Format d’image non reconnu. Essayez une photo JPEG ou PNG.'};
      type = file.type || 'image/jpeg'; // photo non lisible ici : envoyée telle quelle
    }
  }
  if(!cloud){
    if(blob.size > 1.5e6) throw {local:'En mode démonstration, le reçu doit faire moins de 1,5 Mo.'};
    return {local:await toDataUrl(blob), type, nom:file.name};
  }
  const ext = pdf ? 'pdf' : type === 'image/jpeg' ? 'jpg' : (file.name.split('.').pop() || 'img').toLowerCase();
  const path = `${user.id}/${id}-${Date.now().toString(36)}.${ext}`;
  const {error} = await sb.storage.from(BUCKET).upload(path, blob, {contentType:type, upsert:false});
  if(error) throw error;
  return {path, type, nom:file.name};
}
async function recuUrl(recu){
  if(recu.local) return recu.local;
  const {data:d, error} = await sb.storage.from(BUCKET).createSignedUrl(recu.path, 3600);
  if(error){ console.error(error); return ''; }
  return d.signedUrl;
}
async function removeRecu(path){
  if(mode !== 'cloud' || !path) return;
  const {error} = await sb.storage.from(BUCKET).remove([path]);
  if(error) console.error(error);
}
async function removeAllRecus(){
  if(mode !== 'cloud' || !user) return;
  try{
    for(let i = 0; i < 50; i++){
      const {data:fichiers, error} = await sb.storage.from(BUCKET).list(user.id, {limit:100});
      if(error || !fichiers?.length) break;
      await sb.storage.from(BUCKET).remove(fichiers.map(f => `${user.id}/${f.name}`));
    }
  }catch(e){ console.error(e); }
}

/* --- Fenêtre « Reçu » --- */
async function showRecu(r){
  if(!r?.recu) return;
  const {recu} = r, body = $('#rbody'), lien = $('#ropen');
  $('#rt').textContent = r.description || 'Reçu';
  body.innerHTML = '<p class="hint">Chargement…</p>';
  lien.hidden = true;
  $('#rdlg').showModal();
  const url = await recuUrl(recu);
  if(!url){ body.innerHTML = '<p class="hint">Impossible d’afficher le reçu pour le moment.</p>'; return; }
  lien.href = url;
  lien.hidden = false;
  if(recu.local) lien.setAttribute('download', recu.nom || 'recu'); else lien.removeAttribute('download');
  body.innerHTML = estPdf(recu)
    ? `<p class="hint">Reçu en PDF${recu.nom ? ` (${esc(recu.nom)})` : ''}. Ouvrez-le avec le bouton ci-dessous.</p>`
    : `<img class="recu-img" src="${esc(url)}" alt="Reçu">`;
}


/* ==========================================================================
   14. RAPPORT POUR LES IMPÔTS
   PDF (par l'impression du navigateur) ou Excel (CSV).
   ========================================================================== */

/* --- Fenêtre du rapport --- */
function openRapport(){
  const annees = [...new Set([thisYear(), ...yearsOf('depenses')])].sort().reverse();
  $('#rpyear').innerHTML = optionsHtml(annees, annees.includes(year) ? year : annees[0]);
  $('#rpavis').textContent = AVIS;
  majRapportInfo();
  $('#rpdlg').showModal();
}
function majRapportInfo(){
  const y = $('#rpyear').value, deps = inYear('depenses', y);
  $('#rpinfo').textContent = deps.length
    ? `${plural(deps.length, 'dépense')} en ${y}, pour un total de ${money(sum(deps, 'montant'))}. ${deps.filter(r => r.recu).length} reçu(s) joint(s).`
    : `Aucune dépense en ${y}.`;
}

/* --- Dépenses d'une année, regroupées par ligne du T2125 et par projet --- */
function depGroupes(y){
  const map = dossiersMap(), deps = inYear('depenses', y).sort((a, b) => (a.date||'').localeCompare(b.date||''));
  const totaux = items => ({total:sum(items, 'montant'), tps:sum(items, 'tps'), tvq:sum(items, 'tvq')});
  const grouper = keyOf => Object.values(deps.reduce((groupes, r) => { (groupes[keyOf(r)] ||= []).push(r); return groupes; }, {}));
  const lignes = grouper(r => depLigne(r.categorie).no)
    .map(items => ({...depLigne(items[0].categorie), categories:[...new Set(items.map(r => r.categorie))].join(', '), ...totaux(items)}))
    .sort((a, b) => a.no.localeCompare(b.no));
  const projets = grouper(r => r.dossier || '')
    .map(items => ({nom:depNom(items[0], map), general:!items[0].dossier, items, ...totaux(items)}))
    .sort((a, b) => a.general - b.general || a.nom.localeCompare(b.nom, 'fr'));
  return {map, deps, lignes, projets, ...totaux(deps)};
}

/* --- Excel (CSV) --- */
const csvLine = values => values.map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(';') + '\n';
const csvMontant = v => filled(v) ? num(v).toFixed(2).replace('.', ',') : '';
const csvMontants = o => [o.total ?? o.montant, o.tps, o.tvq].map(csvMontant);
function depCsv(y){
  const g = depGroupes(y), nom = profil?.nom;
  giveFile(`Dépenses ${y}${nom ? ' ' + nom : ''}.csv`, '\ufeff' + [
    csvLine([`DÉPENSES PROFESSIONNELLES ${y}${nom ? ' · ' + nom : ''}`]),
    csvLine(['Date','Projet','Catégorie','Ligne T2125','Description','Payé à','Montant','TPS/TVH','TVQ','Reçu joint','Notes']),
    ...g.deps.map(r => {
      const l = depLigne(r.categorie);
      return csvLine([r.date, depNom(r, g.map), r.categorie, `${l.no} ${l.nom}`, r.description, r.fournisseur, ...csvMontants(r), r.recu ? 'Oui' : 'Non', r.notes]);
    }),
    csvLine(['','','','','','Total', ...csvMontants(g)]), '\n',
    csvLine(['TOTAUX PAR LIGNE DU FORMULAIRE T2125']),
    csvLine(['Ligne','Nom de la ligne','Catégories','Montant','TPS/TVH','TVQ']),
    ...g.lignes.map(l => csvLine([l.no, l.nom, l.categories, ...csvMontants(l)])), '\n',
    csvLine(['TOTAUX PAR PROJET']),
    csvLine(['Projet','Nombre','Montant']),
    ...g.projets.map(p => csvLine([p.nom, p.items.length, csvMontant(p.total)])), '\n',
    csvLine([AVIS])
  ].join(''));
}

/* --- PDF : HTML du rapport --- */
function rapportHtml(y, g, recus){
  const p = profil || {}, taxes = g.tps || g.tvq;
  const roles = inYear('selections', y), paye = sum(roles.filter(r => r.paiement === 'Payé'), 'cachet');
  const repas = g.lignes.find(l => l.no === '8523');
  const right = text => `<td class="r">${text}</td>`;
  const montants = o => right(money(o.total)) + (taxes ? right(money(o.tps)) + right(money(o.tvq)) : '');
  const total = (label, value, note = '') => `<div><span class="lab">${label}</span><strong>${value}</strong>${note ? `<small>${note}</small>` : ''}</div>`;

  const ligne = l => `<tr><td>${l.no}</td><td>${esc(l.nom)}</td><td>${esc(l.categories)}</td>${montants(l)}</tr>`;
  const depense = r => `<tr><td class="nw">${fdate(r.date)}</td><td>${esc(r.categorie)}<small> · ${depLigne(r.categorie).no}</small></td><td>${esc(r.description)}${r.notes ? `<small><br>${esc(r.notes)}</small>` : ''}</td><td>${esc(r.fournisseur)}</td>${right(money(r.montant))}<td>${r.recu ? 'Oui' : '—'}</td></tr>`;
  const projet = pr => `<section class="rp-p"><h3>${esc(pr.nom)}<span>${money(pr.total)}</span></h3>
    <table class="rp-t"><thead><tr><th>Date</th><th>Catégorie</th><th>Description</th><th>Payé à</th><th class="r">Montant</th><th>Reçu</th></tr></thead><tbody>${pr.items.map(depense).join('')}</tbody></table></section>`;
  const recu = ({r, url}) => `<figure>${estPdf(r.recu) || !url ? '<div class="rp-pdf">Reçu en PDF : à ouvrir dans Book It</div>' : `<img src="${esc(url)}" alt="">`}<figcaption>${fdate(r.date)} · ${esc(depTitre(r))} · ${money(r.montant)}</figcaption></figure>`;

  return `<div class="rp-head"><img src="logo-fond-clair.svg" alt="Book It" class="rp-logo"><div><div class="lab">Dépenses professionnelles · travail autonome</div>
      <h1>Rapport des dépenses ${esc(y)}</h1><p>${esc(joinDot([p.nom, p.titre, p.ville]))}<br>Préparé le ${fdate(today())} avec Book It</p></div></div>
    <div class="rp-tot">${total('Total des dépenses', money(g.total))}${total('Nombre', g.deps.length)}
      ${taxes ? total('TPS/TVH · TVQ payées', `${money(g.tps)} · ${money(g.tvq)}`) : ''}
      ${total(`Pour référence : cachets ${esc(y)}`, money(sum(roles, 'cachet')), `${money(paye)} payés (section Rôles obtenus)`)}</div>
    <h2>Résumé par ligne du formulaire T2125</h2>
    <table class="rp-t"><thead><tr><th>Ligne</th><th>Nom de la ligne</th><th>Catégories incluses</th><th class="r">Montant</th>${taxes ? '<th class="r">TPS/TVH</th><th class="r">TVQ</th>' : ''}</tr></thead>
      <tbody>${g.lignes.map(ligne).join('')}</tbody><tfoot><tr><td colspan="3">Total</td>${montants(g)}</tr></tfoot></table>
    <p class="rp-note">Au Québec, les mêmes montants se reportent dans les postes correspondants du formulaire TP-80.${repas ? ` Repas et représentation : en général 50 % déductible, soit environ ${money(repas.total/2)} sur ${money(repas.total)}.` : ''}</p>
    <h2>Détail par projet</h2>
    ${g.projets.map(projet).join('')}
    <p class="rp-avis">${AVIS}</p>
    ${recus.length ? `<section class="rp-annexe"><h2>Annexe : reçus</h2>${recus.map(recu).join('')}</section>` : ''}`;
}

/* --- PDF : le rapport est ajouté à la page, imprimé, puis retiré --- */
async function depPdf(y, annexe){
  const g = depGroupes(y), el = $('#rapport');
  if(!g.deps.length) return toast(`Aucune dépense en ${y}.`);
  const recus = annexe ? await Promise.all(g.deps.filter(r => r.recu).map(async r => ({r, url:await recuUrl(r.recu)}))) : [];
  el.innerHTML = rapportHtml(y, g, recus);
  await Promise.all([...el.querySelectorAll('img')].map(img => img.decode().catch(() => {})));
  document.body.classList.add('rapport');
  addEventListener('afterprint', () => { document.body.classList.remove('rapport'); el.innerHTML = ''; }, {once:true});
  toast('Choisissez « Enregistrer en PDF » dans la fenêtre d’impression.');
  setTimeout(() => window.print(), 300);
}


/* ==========================================================================
   15. EXEMPLES, IMPORT ET EXPORT
   ========================================================================== */

/* --- Exemples (fictifs) --- */
async function samples(){
  const [p1, p2, p3, e1, e2, e3, s1, ...d] = [...'abcdefghijkl'].map(lettre => uid() + lettre);
  const phare = {production:'Les Saisons du phare', type:'Télévision'};
  const phareRole = {...phare, union:'UDA', role:'Mathilde', typeRole:'2e rôle', source:'Agence', audition:'Selftape', cachet:1250};
  const exemples = {
    recues:[
      {id:p1, ...phareRole, dateRecue:addDays(-40), statut:'Candidature envoyée', remunere:true, ressource:{nom:'Direction de casting (exemple)', entreprise:'Casting Nord'}},
      {id:p2, dateRecue:addDays(-6), echeance:addDays(4), production:'Publicité · Café du matin', statut:'Audition prévue', type:'Publicité', union:'UDA', typeRole:'1er rôle', source:'Agence', audition:'En personne', remunere:true, cachet:800},
      {id:p3, dateRecue:addDays(-2), production:'Nuit blanche (court métrage)', statut:'À envoyer', type:'Cinéma', union:'Non-Union', role:'Sam', typeRole:'1er rôle', source:'Réseau d’ancien·nes', audition:'Selftape', remunere:false, notes:'Tournage sur deux fins de semaine.'}],
    envoyees:[
      {id:e1, ...phare, projetId:p1, dateEnvoi:addDays(-36), moyen:'Selftape', role:'Mathilde · 2e rôle', contact:'Casting Nord', statut:'Rôle obtenu'},
      {id:e2, dateEnvoi:addDays(-20), moyen:'En personne', production:'Le Malade imaginaire (lecture)', role:'Toinette', type:'Théâtre', statut:'Callback'},
      {id:e3, dateEnvoi:addDays(-60), moyen:'Selftape', production:'Série web Colocs', type:'Série web', statut:'Aucun retour'}],
    selections:[
      {id:s1, ...phareRole, projetId:p1, envoiId:e1, dateConfirmation:addDays(-25), debut:addDays(9), fin:addDays(10), heure:'07:30', lieu:'Studio, Montréal', paiement:'À facturer', deplacements:false}],
    depenses:[
      {id:d[0], date:addDays(-38), dossier:p1, production:phare.production, categorie:'Selftapes (studio, lecteur·rice, matériel)', description:'Location du studio pour la selftape', fournisseur:'Studio Tape', montant:45},
      {id:d[1], date:addDays(-30), dossier:p1, production:phare.production, categorie:'Formation, cours et coaching', description:'Coaching pour le callback', fournisseur:'Coach (exemple)', montant:90},
      {id:d[2], date:addDays(-24), dossier:p1, production:phare.production, categorie:'Commission d’agence', description:'Commission sur le cachet', fournisseur:'Agence', montant:187.5},
      {id:d[3], date:addDays(-50), dossier:'', categorie:'Photos, démo et promotion', description:'Nouvelles photos de tête', fournisseur:'Photographe (exemple)', montant:350, tps:17.5, tvq:34.91},
      {id:d[4], date:addDays(-15), dossier:'', categorie:'Cotisations syndicales et professionnelles', description:'Cotisation annuelle', fournisseur:'Union', montant:210}]
  };
  const list = ALL.flatMap(cat => exemples[cat].map(r => [cat, {...r, exemple:true}]));
  list.forEach(([cat, r]) => data[cat].push(r));
  render(); toast('Exemples ajoutés');
  await putMany(list);
}
async function clearEx(){
  const ids = ALL.flatMap(cat => data[cat].filter(r => r.exemple).map(r => r.id));
  ALL.forEach(cat => data[cat] = data[cat].filter(r => !r.exemple));
  render();
  await delEntries(ids);
  toast('Exemples retirés');
}

/* --- Importation d'une sauvegarde (.json) --- */
const backupData = obj => obj?.data || obj?.db || obj;
/* Convertit les valeurs des anciennes versions */
function normalize(r){
  const x = clone(r);
  x.id = String(x.id || uid()).replace(/[^A-Za-z0-9_-]/g,'').slice(0,60) || uid();
  const convertir = (k, valeurs) => { if(valeurs[x[k]]) x[k] = valeurs[x[k]]; };
  convertir('statut', STATUT_OLD);
  convertir('audition', AUD_OLD);
  convertir('moyen', AUD_OLD);
  convertir('union', UNION_OLD);
  convertir('typeRole', ROLE_OLD);
  if(x.producteur && !hasC(x.producteurInfo)) x.producteurInfo = {entreprise:x.producteur};
  delete x.producteur;
  delete x.cat;
  return x;
}
async function importData(obj){
  const src = backupData(obj);
  if(!Array.isArray(src?.recues)) throw 0;
  let n = 0;
  for(const cat of ALL) for(const r of (src[cat] || [])){
    const x = normalize(r), i = data[cat].findIndex(y => y.id === x.id);
    if(i >= 0) data[cat][i] = x; else data[cat].push(x);
    n++;
  }
  if(obj.profil && !profil) profil = obj.profil;
  render();
  if(obj.profil) await putProfil();
  await putMany(ALL.flatMap(cat => data[cat].map(r => [cat, r])));
  return n;
}
function openBackup(file){
  const reader = new FileReader();
  reader.onload = () => {
    let obj, src;
    try{ obj = JSON.parse(reader.result); src = backupData(obj); if(!src?.recues) throw 0; }
    catch(err){ toast('Ce fichier n’est pas une sauvegarde valide.'); return; }
    const n = ALL.reduce((a, cat) => a + (src[cat] || []).length, 0);
    ask('Importer la sauvegarde ?', `${n} entrée(s) seront ajoutées à votre suivi. Les entrées déjà présentes avec le même identifiant seront remplacées.`,
      async () => toast(`${await importData(obj)} entrée(s) importée(s)`));
  };
  reader.readAsText(file);
}
/* Entrées restées dans ce navigateur, à copier dans le compte */
function importLocal(){
  const o = readLocal(); if(!o) return;
  ask('Ajouter à votre compte ?', 'Les entrées enregistrées dans ce navigateur seront copiées dans votre compte.', async () => {
    const n = await importData(o);
    try{ localStorage.removeItem(LKEY); }catch(e){}
    toast(`${n} entrée(s) ajoutée(s)`);
  });
}

/* --- Exportation : sauvegarde (.json) et tableur (.csv) --- */
const fileName = ext => `Suivi candidatures ${profil?.nom ? profil.nom + ' ' : ''}${today()}.${ext}`;
function giveFile(name, text){
  try{
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], {type: name.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'application/json'}));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('Fichier téléchargé');
  }catch(e){ // téléchargement impossible : texte à copier
    $('#xt').textContent = name;
    $('#xa').value = text;
    $('#txt').showModal();
  }
}
const exportJson = () => giveFile(fileName('json'), JSON.stringify({app:'suivi-comediens', version:1, profil, data}, null, 2));
function exportCsv(){
  const virgule = v => String(v ?? '').replace('.', ',');
  const titres = f => f.t === 'contact' ? CSUB.map(c => `${f.l} – ${c.l}`) : f.amount ? [f.l, 'Montant'] : [f.l];
  const valeurs = (r, f) => f.t === 'contact' ? CSUB.map(c => r[f.k]?.[c.k])
    : f.amount ? [fieldText(r, f), virgule(r[f.amount])]
    : [f.t === 'money' ? virgule(r[f.k]) : fieldText(r, f)];
  const section = cat => {
    const fields = fieldsOf(cat);
    return csvLine([CATS[cat].title.toUpperCase()]) + csvLine(fields.flatMap(titres)) + inYear(cat).map(r => csvLine(fields.flatMap(f => valeurs(r, f)))).join('') + '\n';
  };
  giveFile(fileName('csv'), '\ufeff' + ORDER.map(section).join(''));
}


/* ==========================================================================
   16. ACTIONS ET ÉVÉNEMENTS
   ========================================================================== */

/* --- Boutons des entrées : <button data-act="…" data-id="…"> --- */
const ACTIONS = {
  /* Projets, candidatures et rôles obtenus */
  add:() => openForm('recues'),
  edit:id => openForm(current, findIn(current, id)),
  toEnv:promoteToEnvoi,
  toSel:promoteToRole,
  del(id){
    const cat = current, r = findIn(cat, id);
    ask('Supprimer cette entrée ?', `« ${r.production || 'Sans titre'} » sera supprimé définitivement.`, async () => {
      data[cat] = data[cat].filter(x => x.id !== id);
      render(); toast('Supprimé');
      await delEntries([id]);
    });
  },
  /* Dépenses */
  depProj:(id, btn) => { if(loaded) openProjDeps(btn.dataset.k); },
  depAdd:() => openDepense(),
  depEdit:id => openDepense(findIn('depenses', id)),
  depRecu:id => showRecu(findIn('depenses', id)),
  depRapport:openRapport,
  depDel(id){
    const r = findIn('depenses', id); if(!r) return;
    ask('Supprimer cette dépense ?', `« ${depTitre(r)} » (${money(r.montant)}) sera supprimée définitivement${r.recu ? ', avec la photo du reçu' : ''}.`, async () => {
      data.depenses = data.depenses.filter(x => x.id !== id);
      render(); renderProjDeps(); toast('Dépense supprimée');
      await delEntries([id]);
      await removeRecu(r.recu?.path);
    });
  }
};
const runAction = btn => ACTIONS[btn.dataset.act]?.(btn.dataset.id, btn);

/* --- Boutons des messages : <button data-g="…"> --- */
const MESSAGE_ACTIONS = {
  reload:loadCloud,
  samples,
  clearEx:() => ask('Retirer les exemples ?', 'Les entrées d’exemple seront supprimées. Vos propres entrées restent.', clearEx),
  fromLocal:importLocal
};
document.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if(b) MESSAGE_ACTIONS[b.dataset.g]?.(); });

/* --- Raccourcis --- */
const onClick = (id, action) => $(id).onclick = () => action();
const whenLoaded = action => () => loaded ? action() : toast('Un instant, chargement…');

/* --- En-tête, onglets et bouton « + » --- */
onClick('#profBtn', () => loaded ? openProfil(false) : toast(loadErr ? loadErr + ' Cliquez sur « Réessayer ».' : 'Un instant, chargement…'));
onClick('#outBtn', () => sb.auth.signOut());
onClick('#fab', whenLoaded(() => current === 'depenses' ? openDepense() : openForm('recues')));
$('#year').onchange = e => { year = e.target.value; render(); };
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if(!b) return;
  current = b.dataset.cat;
  renderTabs(); renderPanels();
  if(MQ.matches){ const top = $('main').getBoundingClientRect().top + scrollY - 8; if(scrollY > top) scrollTo({top}); }
});
MQ.addEventListener ? MQ.addEventListener('change', renderPanels) : MQ.addListener(renderPanels);

/* --- Sections : tri, boutons, recherche et filtres --- */
$('#panels').addEventListener('click', e => {
  const th = e.target.closest('th[data-sort]'), btn = e.target.closest('button[data-act]');
  if(th){
    const k = th.dataset.sort, s = sortS[current];
    sortS[current] = {k, asc: s.k === k ? !s.asc : true};
    renderPanels();
  }
  else if(btn) runAction(btn);
});
$('#panels').addEventListener('input', e => {
  const cat = e.target.dataset.q; if(!cat) return;
  const pos = e.target.selectionStart;
  query[cat] = e.target.value;
  renderPanels();
  const el = $(`[data-q="${cat}"]`); // le champ vient d'être recréé : on y remet le curseur
  el.focus();
  el.setSelectionRange(pos, pos);
});
$('#panels').addEventListener('change', e => {
  const {value, dataset:{sf, so, dp}} = e.target;
  if(sf) sfilt[sf] = value;
  else if(so){ const [k, asc] = value.split('|'); sortS[so] = {k, asc: asc === '1'}; }
  else if(dp !== undefined) depFiltreProjet = value;
  else return;
  renderPanels();
});

/* --- Formulaires (projets, profil et dépenses) --- */
$('#frm').addEventListener('submit', e => {
  e.preventDefault();
  if(editing) ({projet:saveProjet, profil:saveProfil, depense:saveDepense})[editing.type](editing);
});
$('#dbody').addEventListener('change', e => {
  const t = e.target;
  if(t.dataset.am) byId(t.dataset.am).hidden = !t.checked;                 // montant sous « Projet rémunéré »
  const autre = t.tagName === 'SELECT' && t.nextElementSibling;            // champ « Préciser… »
  if(autre && autre.classList.contains('other')){ autre.hidden = t.value !== autre.dataset.ov; if(!autre.hidden) autre.focus(); }
  if(t.id === 'f_categorie') majLigne();
  if(t.id === 'f_recu') choisirRecu(t);
});
$('#dbody').addEventListener('click', e => {
  const btn = e.target.closest('[data-recu]');
  if(btn) RECU_ACTIONS[btn.dataset.recu]();
  if(e.target.id === 'delAcc'){
    dlg.close();
    ask('Supprimer votre compte ?', 'Votre compte, votre profil et toutes vos entrées seront effacés définitivement. Exportez d’abord une sauvegarde si vous voulez les garder.', deleteAccount);
  }
});

/* --- Boutons qui ferment une fenêtre --- */
for(const [btn, dialog] of [['#dcancel','#dlg'], ['#cno','#conf'], ['#xclose','#txt'], ['#pclose','#pdlg'], ['#rclose','#rdlg'], ['#rpclose','#rpdlg']])
  onClick(btn, () => $(dialog).close());
onClick('#cyes', () => { $('#conf').close(); onYes?.(); });

/* --- Dépenses du projet --- */
onClick('#padd', () => openDepense(null, projOuvert));
$('#pdlg').addEventListener('close', () => { projOuvert = null; });
$('#pbody').addEventListener('click', e => { const btn = e.target.closest('button[data-act]'); if(btn) runAction(btn); });

/* --- Rapport pour les impôts --- */
$('#rpyear').onchange = majRapportInfo;
onClick('#rpcsv', () => { $('#rpdlg').close(); depCsv($('#rpyear').value); });
onClick('#rppdf', () => { $('#rpdlg').close(); depPdf($('#rpyear').value, $('#rpannexe').checked); });

/* --- Pied de page : imprimer, exporter, importer --- */
onClick('#printBtn', () => { document.body.classList.remove('rapport'); window.print(); });
onClick('#csvBtn', exportCsv);
onClick('#jsonBtn', exportJson);
onClick('#impBtn', whenLoaded(() => $('#impFile').click()));
$('#impFile').onchange = e => { const file = e.target.files[0]; if(file) openBackup(file); e.target.value = ''; };
onClick('#xcopy', async () => {
  try{ await navigator.clipboard.writeText($('#xa').value); toast('Copié'); }
  catch(e){ $('#xa').select(); toast('Sélectionné : faites Ctrl + C'); }
});


/* ==========================================================================
   17. VERSION INSTALLABLE (PWA)
   ========================================================================== */
let installEv = null;
function setInstall(ev){ installEv = ev; $('#installBtn').hidden = !ev; }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); setInstall(e); });
addEventListener('appinstalled', () => { setInstall(null); toast('Book It est installée'); });
onClick('#installBtn', async () => { if(!installEv) return; installEv.prompt(); await installEv.userChoice; setInstall(null); });
if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});


/* ==========================================================================
   18. DÉMARRAGE
   ========================================================================== */
if(!(CFG.url && CFG.key)) document.body.classList.add('local');
render();
if(CFG.url && CFG.key && window.supabase?.createClient){
  sb = supabase.createClient(CFG.url, CFG.key);
  sb.auth.onAuthStateChange(onAuthChange);
}else{
  mode = 'local';
  localLoad();
  loaded = true;
  render();
  if(!profil) openProfil(true);
}

}
