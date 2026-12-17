const unpilledHoursSet = new Set();
const collapsedSectionsOverride = new Map();
const expandedMoisSet = new Set();
let refCotisState = [];
let moisCotisState = [];

let editIndex = null;
const moisOuverts = new Set();
let moisHeuresCourantes = [];
let moisLignesCourantes = [];
let moisCotisCourantes = [];

function getSectionsCollapsedConfig() {
  const raw = docJson.reference?.sectionsCollapsed;
  if (Array.isArray(raw)) {
    return new Set(raw.map((s) => String(s).trim()).filter(Boolean));
  }
  return new Set(["Famille"]);
}

function isSectionCollapsedByDefault(sectionName, items = []) {
  const sec = String(sectionName || "Autres").trim() || "Autres";
  if (collapsedSectionsOverride.has(sec)) {
    return collapsedSectionsOverride.get(sec);
  }
  if (items.some((it) => it && it.collapsed === true)) {
    return true;
  }
  return getSectionsCollapsedConfig().has(sec);
}

function getHeuresBaseDepuisFormulaire(fallback = 0) {
  const firstInput = document.querySelector("#moisHeuresTauxContainer .dyn-row input[type='number']");
  if (firstInput && String(firstInput.value).trim() !== "") {
    return num(firstInput.value);
  }
  const m = getMetriquesRef();
  return m ? m.nbHeures : num(fallback);
}

function basculerPanneau(id, isNouveauMois = false) {
  const el = document.getElementById(id);
  if (!el) return;
  if (id === "panelMois" && isNouveauMois) {
    preparerNouveauMois();
    el.classList.remove("hidden");
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  el.classList.toggle("hidden");
  if (!el.classList.contains("hidden")) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function fermerPanneau(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("hidden");
}

function preparerNouveauMois() {
  const f = document.getElementById("moisForm");
  document.getElementById("panelMoisTitre").textContent = "Ajouter un mois";
  f.reset();
  unpilledHoursSet.clear();
  collapsedSectionsOverride.clear();

  const listeMois = Array.isArray(docJson.mois) ? docJson.mois : [];
  const tri = [...listeMois]
    .map((m) => String(m?.mois ?? "").trim())
    .filter((m) => /^\d{4}-\d{2}$/.test(m))
    .sort((a, b) => a.localeCompare(b));

  const dernierMois = tri.length > 0 ? tri[tri.length - 1] : null;
  const propose = dernierMois ? moisSuivant(dernierMois) : null;

  if (propose) {
    f.elements.mois.value = propose;
  } else {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    f.elements.mois.value = `${yyyy}-${mm}`;
  }

  f.elements.nbTicketsRestaurant.value = 0;
  if (f.elements.joursCongesPayes) {
    f.elements.joursCongesPayes.value = 0;
  }
  if (f.elements.nbTicketsRestaurantAttendus) {
    f.elements.nbTicketsRestaurantAttendus.value = "";
  }
  const mRefInit = getMetriquesRef();
  if (f.elements.tauxPasPct) {
    f.elements.tauxPasPct.value = mRefInit ? round2(mRefInit.tauxPas * 100) : 0;
  }
  if (f.elements.plafondSS) {
    f.elements.plafondSS.value = mRefInit && mRefInit.plafondSS > 0 ? mRefInit.plafondSS : 0;
  }
  if (f.elements.joursPresence) {
    f.elements.joursPresence.value = "";
  }
  majJoursPresenceMois(false);
  if (f.elements.cotisationsPatronales) {
    f.elements.cotisationsPatronales.value = 0;
  }
  reinitialiserHeuresDepuisRef();
  rechargerLignesDepuisRef();
  rechargerCotisDepuisRef();
  recalculerBaseSSDepuisBrutOuPlafond();
  recalculerCoutSalarial();
  majBadgeTicketsRestoMois();
}

function chargerMoisPourEdition(row) {
  const m = getMetriquesRef();
  const f = document.getElementById("moisForm");
  document.getElementById("panelMoisTitre").textContent = `Modifier le mois : ${row.mois ?? ""}`;
  unpilledHoursSet.clear();
  collapsedSectionsOverride.clear();

  Object.entries(row).forEach(([k, v]) => {
    if (f.elements[k]) f.elements[k].value = v;
  });
  if (f.elements.nbTicketsRestaurant && (row.nbTicketsRestaurant === undefined || row.nbTicketsRestaurant === null)) {
    f.elements.nbTicketsRestaurant.value = 0;
  }
  if (f.elements.joursCongesPayes) {
    f.elements.joursCongesPayes.value = (row.joursCongesPayes !== undefined && row.joursCongesPayes !== null && String(row.joursCongesPayes).trim() !== "")
      ? num(row.joursCongesPayes) : 0;
  }
  if (f.elements.nbTicketsRestaurantAttendus) {
    f.elements.nbTicketsRestaurantAttendus.value = (row.nbTicketsRestaurantAttendus !== undefined && row.nbTicketsRestaurantAttendus !== null && String(row.nbTicketsRestaurantAttendus).trim() !== "")
      ? num(row.nbTicketsRestaurantAttendus) : "";
  }
  const hNormEdit = normaliserHeuresParTaux(row.heuresParTaux, m ? m.tauxHoraires : [], num(row.nbHeures));
  const { heuresTravaillees: hTravDed, heuresPayees: hPayDed } = calculerHeuresTravailleesEtPayees(hNormEdit, row.nbHeures);
  if (f.elements.heuresTravaillees) {
    f.elements.heuresTravaillees.value = (row.heuresTravaillees !== undefined && row.heuresTravaillees !== null) ? num(row.heuresTravaillees) : hTravDed;
  }
  if (f.elements.heuresPayees) {
    f.elements.heuresPayees.value = (row.heuresPayees !== undefined && row.heuresPayees !== null) ? num(row.heuresPayees) : hPayDed;
  }
  const brutRowEdit = num(row.brut);
  const plafRowEdit = getPlafondSSMois(row, m);
  if (f.elements.plafondSS) f.elements.plafondSS.value = plafRowEdit;
  if (f.elements.joursPresence) {
    f.elements.joursPresence.value = (row.joursPresence !== undefined && row.joursPresence !== null && String(row.joursPresence).trim() !== "")
      ? num(row.joursPresence) : "";
  }
  majJoursPresenceMois(false);
  if (f.elements.baseSS) {
    f.elements.baseSS.value = getBaseSSMois(row);
  }
  const patTotEdit = num(row.cotisationsPatronales);
  if (f.elements.cotisationsPatronales) f.elements.cotisationsPatronales.value = patTotEdit;
  if (f.elements.coutSalarial) {
    f.elements.coutSalarial.value = (row.coutSalarial !== undefined && row.coutSalarial !== null)
      ? num(row.coutSalarial)
      : round2(brutRowEdit + patTotEdit);
  }
  if (f.elements.tauxPasPct) {
    if (row.tauxPasPct !== undefined && row.tauxPasPct !== null && String(row.tauxPasPct).trim() !== "") {
      f.elements.tauxPasPct.value = num(row.tauxPasPct);
    } else {
      const baseIrRow = num(row.netImposable);
      const pasRow = num(row.pas);
      f.elements.tauxPasPct.value = baseIrRow > 0
        ? round2((pasRow / baseIrRow) * 100)
        : (m ? round2(m.tauxPas * 100) : 0);
    }
  }
  rendreEditeurHeuresMois(normaliserHeuresParTaux(row.heuresParTaux, m ? m.tauxHoraires : [], num(row.nbHeures)), m ? m.tauxHoraires : []);
  rendreEditeurLignes("moisLignesContainer", row.lignesBrut, calculerMoisDepuisComposantes);

  const cotisMois = Array.isArray(row.lignesCotisations) && row.lignesCotisations.length > 0
    ? row.lignesCotisations.map((c) => ({
        ...normaliserLigneCotisationItem(c),
        base: num(c.base),
        montant: num(c.montant)
      }))
    : (m ? calculerGrilleCotisations(m.lignesCotisations, num(row.brut), calculerPartPatronaleCsg(m.lignesCotisations, num(row.brut))) : []);

  if (f.elements.partPatronaleMutuellePrevoyance) {
    const patCalc = calculerPartPatronaleCsg(cotisMois, num(row.brut));
    f.elements.partPatronaleMutuellePrevoyance.value = row.partPatronaleMutuellePrevoyance ?? (patCalc || (m ? m.partPatronaleMutuellePrevoyance : 0));
  }

  rendreEditeurCotisMois(cotisMois);
  majBadgeCotisMois();
  majBadgeTicketsRestoMois();

  const { csgNonDed, partPatImp } = calculerElementsNetImposable(cotisMois, num(row.brut));
  const infoImp = document.getElementById("moisNetImpInfo");
  if (infoImp) {
    infoImp.textContent = `Détail Net imposable : Net social ${fmt(num(row.netSocial))} € + CSG non déductible ${fmt(csgNonDed)} € + Part patronale santé ${fmt(partPatImp)} € = ${fmt(num(row.netImposable))} €`;
  }

  const panel = document.getElementById("panelMois");
  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function majBadgeTicketsRestoMois() {
  const m = getMetriquesRef();
  const f = document.getElementById("moisForm");
  const badge = document.getElementById("moisTicketsRestoInfo");
  if (!badge || !f) return;
  const nb = num(f.elements.nbTicketsRestaurant?.value);
  const taux = m ? m.ticketsRestaurantSalarial : 0;
  const mt = calculerMontantTicketsRestoMois(nb, taux, true);
  const hList = lireHeuresMoisDepuisConteneur();
  const { heuresTravaillees: hTravForm, heuresBase: hBaseForm, heuresMaladie: hMalForm } = calculerHeuresTravailleesEtPayees(hList, getHeuresBaseDepuisFormulaire(0));
  const { joursOuvres, joursOffMois, joursCongesPayes, isManualAttendus, ticketsAttendusExact } = calculerTicketsRestoAttendusMois(
    f.elements.mois?.value,
    {
      joursPresence: f.elements.joursPresence?.value,
      heuresTravaillees: hTravForm,
      heuresBase: hBaseForm,
      heuresMaladie: hMalForm,
      joursCongesPayes: f.elements.joursCongesPayes?.value,
      nbTicketsRestaurantAttendus: f.elements.nbTicketsRestaurantAttendus?.value
    }
  );
  const ecart = round2(nb - ticketsAttendusExact);
  const modeTxt = isManualAttendus
    ? "Attendus (manuel)"
    : `Théorique (${joursOuvres} j ouvrés${joursOffMois > 0 ? ` − ${joursOffMois} j off` : ""}${joursCongesPayes > 0 ? ` − ${joursCongesPayes} j CP` : ""})`;
  badge.textContent = `Tickets rest. sal. : ${fmt(mt)} € (${nb} × ${fmt(taux)} €) · ${modeTxt} : ${fmt(ticketsAttendusExact)} (écart : ${ecart >= 0 ? "+" : ""}${fmt(ecart)})`;
}

function recalculerDepuisTicketsRestaurant() {
  majBadgeTicketsRestoMois();
  recalculerDepuisNetSocial();
}

function recalculerDepuisNetSocial() {
  const m = getMetriquesRef();
  const f = document.getElementById("moisForm");
  if (!f) return;
  const netSocial = num(f.elements.netSocial.value);
  const brut = num(f.elements.brut.value);

  const nbTickets = num(f.elements.nbTicketsRestaurant?.value);
  const trSal = calculerMontantTicketsRestoMois(nbTickets, m ? m.ticketsRestaurantSalarial : 0, true);
  f.elements.netAvantImpot.value = round2(netSocial - trSal);

  const lignesCotis = lireCotisMoisDepuisConteneur();
  const sourceGrille = lignesCotis.length > 0
    ? lignesCotis
    : (m ? calculerGrilleCotisations(m.lignesCotisations, brut, getPartPatCsgMois(brut, m.lignesCotisations, false)) : []);
  const { csgNonDed, partPatImp } = calculerElementsNetImposable(sourceGrille, brut);
  const netImposable = round2(netSocial + csgNonDed + partPatImp);
  f.elements.netImposable.value = netImposable;

  const infoImp = document.getElementById("moisNetImpInfo");
  if (infoImp) {
    infoImp.textContent = `Détail Net imposable : Net social ${fmt(netSocial)} € + CSG non déductible ${fmt(csgNonDed)} € + Part patronale santé ${fmt(partPatImp)} € = ${fmt(netImposable)} €`;
  }

  calculerPasEtNetPaye();
}

function rendreEditeurTauxRef(tauxList) {
  const container = document.getElementById("refTauxContainer");
  container.innerHTML = "";
  normaliserTauxHoraires(tauxList).forEach((t) => {
    const div = document.createElement("div");
    div.className = "dyn-row";

    const inpLib = document.createElement("input");
    inpLib.type = "text";
    inpLib.placeholder = "Libellé du taux";
    inpLib.value = t.libelle;

    const inpTaux = document.createElement("input");
    inpTaux.type = "number";
    inpTaux.step = "0.000001";
    inpTaux.placeholder = "0.00";
    inpTaux.value = t.taux;

    const lblFav = document.createElement("label");
    lblFav.className = "chk-lbl";
    lblFav.title = "Afficher en ligne par défaut (sinon en pill cliquable)";
    const chkFav = document.createElement("input");
    chkFav.type = "checkbox";
    chkFav.checked = Boolean(t.favori);
    lblFav.appendChild(chkFav);
    lblFav.appendChild(document.createTextNode("Favori"));

    const btnSup = document.createElement("button");
    btnSup.type = "button";
    btnSup.className = "danger";
    btnSup.textContent = "×";
    btnSup.title = "Supprimer ce taux";
    btnSup.onclick = () => div.remove();

    div.appendChild(inpLib);
    div.appendChild(inpTaux);
    div.appendChild(lblFav);
    div.appendChild(btnSup);
    container.appendChild(div);
  });
}

function lireTauxRefDepuisConteneur() {
  return [...document.querySelectorAll("#refTauxContainer .dyn-row")].map((r) => {
    const inputs = r.querySelectorAll("input");
    return {
      libelle: inputs[0].value.trim(),
      taux: num(inputs[1].value),
      favori: Boolean(inputs[2]?.checked)
    };
  });
}

function ajouterTauxRef() {
  const liste = lireTauxRefDepuisConteneur();
  liste.push({ libelle: "", taux: 0, favori: true });
  rendreEditeurTauxRef(liste);
}

function rendreEditeurLignes(containerId, lignes, onChangeCallback) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  normaliserLignes(lignes).forEach((l) => {
    const div = document.createElement("div");
    div.className = "dyn-row";

    const inpLib = document.createElement("input");
    inpLib.type = "text";
    inpLib.placeholder = "Libellé de la ligne";
    inpLib.value = l.libelle;
    inpLib.oninput = () => onChangeCallback();

    const inpMt = document.createElement("input");
    inpMt.type = "number";
    inpMt.step = "0.01";
    inpMt.placeholder = "0.00";
    inpMt.value = l.montant;
    inpMt.oninput = () => onChangeCallback();

    const btnSup = document.createElement("button");
    btnSup.type = "button";
    btnSup.className = "danger";
    btnSup.textContent = "×";
    btnSup.title = "Supprimer cette ligne";
    btnSup.onclick = () => {
      div.remove();
      onChangeCallback();
    };

    div.appendChild(inpLib);
    div.appendChild(inpMt);
    div.appendChild(btnSup);
    container.appendChild(div);
  });
}

function lireLignesDepuisConteneur(containerId) {
  return [...document.querySelectorAll(`#${containerId} .dyn-row`)].map((r) => {
    const inputs = r.querySelectorAll("input");
    return { libelle: inputs[0].value.trim(), montant: num(inputs[1].value) };
  });
}

function majTotalRefLignes() {
  const total = sommeLignes(lireLignesDepuisConteneur("refLignesContainer"));
  document.getElementById("refLignesTotal").textContent = `Total des lignes : ${fmt(total)} €`;
}

function ajouterLigneRef() {
  const lignes = lireLignesDepuisConteneur("refLignesContainer");
  lignes.push({ libelle: "", montant: 0 });
  rendreEditeurLignes("refLignesContainer", lignes, majTotalRefLignes);
}

function ajouterLigneMois() {
  const lignes = lireLignesDepuisConteneur("moisLignesContainer");
  lignes.push({ libelle: "", montant: 0 });
  rendreEditeurLignes("moisLignesContainer", lignes, calculerMoisDepuisComposantes);
}

function rechargerLignesDepuisRef() {
  const refLignes = normaliserLignes(docJson.reference?.lignesBrut);
  rendreEditeurLignes("moisLignesContainer", refLignes, calculerMoisDepuisComposantes);
  calculerMoisDepuisComposantes();
}

function rendreEditeurCotisRef(cotisList) {
  refCotisState = normaliserLignesCotisationsRef(cotisList);
  const container = document.getElementById("refCotisContainer");
  container.innerHTML = "";
  const groupes = grouperParSection(refCotisState);
  const collapsedSet = getSectionsCollapsedConfig();

  groupes.forEach((items, sectionName) => {
    const box = document.createElement("div");
    box.className = "section-group";

    const hdr = document.createElement("div");
    hdr.className = "section-title";

    const leftSpan = document.createElement("span");
    leftSpan.textContent = sectionName;

    const rightBox = document.createElement("div");
    rightBox.style.display = "inline-flex";
    rightBox.style.alignItems = "center";
    rightBox.style.gap = "8px";

    const lblCol = document.createElement("label");
    lblCol.className = "chk-lbl";
    lblCol.title = "Replier cette section par défaut dans Détail des cotisations du mois";
    const chkCol = document.createElement("input");
    chkCol.type = "checkbox";
    chkCol.checked = collapsedSet.has(sectionName);
    chkCol.onchange = () => {
      const nextSet = getSectionsCollapsedConfig();
      if (chkCol.checked) nextSet.add(sectionName);
      else nextSet.delete(sectionName);
      docJson.reference.sectionsCollapsed = [...nextSet];
      collapsedSectionsOverride.set(sectionName, chkCol.checked);
    };
    lblCol.appendChild(chkCol);
    lblCol.appendChild(document.createTextNode("Replié par défaut"));

    const btnAddSec = document.createElement("button");
    btnAddSec.type = "button";
    btnAddSec.className = "ghost";
    btnAddSec.style.padding = "3px 8px";
    btnAddSec.style.fontSize = "11.5px";
    btnAddSec.textContent = "+ Ligne dans cette section";
    btnAddSec.onclick = () => {
      refCotisState.push({
        section: sectionName,
        libelle: "",
        plancher: 0,
        plafond: null,
        isBaseCsg: false,
        compteDansPartPatCsg: false,
        compteDansPartPatImposable: false,
        isCsgNonDeductible: false,
        taux: 0,
        tauxPatronalCsg: 0,
        montantFixe: 0,
        montantFixePatronalCsg: 0
      });
      rendreEditeurCotisRef(refCotisState);
      majResumeCotisRef();
    };

    rightBox.appendChild(lblCol);
    rightBox.appendChild(btnAddSec);
    hdr.appendChild(leftSpan);
    hdr.appendChild(rightBox);
    box.appendChild(hdr);

    const blocs = construireBlocsAffichageCotis(items);

    blocs.forEach((bloc) => {
      if (bloc.type === "group") {
        const row = document.createElement("div");
        row.className = "dyn-row agg-row";

        const inpLibGrp = document.createElement("input");
        inpLibGrp.type = "text";
        inpLibGrp.value = bloc.libelleGroupe;
        inpLibGrp.placeholder = "Libellé commun";
        inpLibGrp.title = "Libellé commun des lignes agrégées";
        inpLibGrp.oninput = () => {
          bloc.membres.forEach((mItem) => {
            refCotisState[mItem._idx].libelleGroupe = inpLibGrp.value;
          });
        };

        const badgeInfo = document.createElement("span");
        badgeInfo.className = "badge";
        badgeInfo.textContent = `${bloc.membres.length} lignes agrégées`;
        badgeInfo.title = bloc.membres.map((x) => `${x.libelle} (${x.taux} %)`).join(" + ");

        const mRef = getMetriquesRef();
        const brutSim = mRef && mRef.brutRef > 0 ? mRef.brutRef : 0;
        const patSim = calculerPartPatronaleCsg(refCotisState, brutSim);
        const mtSim = round2(bloc.membres.reduce((acc, x) => acc + calculerLigneCotisation(x, brutSim, patSim).montant, 0));

        const spanMt = document.createElement("span");
        spanMt.className = "small";
        spanMt.style.fontWeight = "700";
        spanMt.textContent = brutSim > 0 ? `Réf. : ${fmt(mtSim)} €` : "";

        const btnSplit = document.createElement("button");
        btnSplit.type = "button";
        btnSplit.className = "split-btn";
        btnSplit.textContent = "Dissocier";
        btnSplit.title = "Séparer à nouveau ces lignes";
        btnSplit.onclick = () => {
          bloc.membres.forEach((mItem) => {
            delete refCotisState[mItem._idx].groupeId;
            delete refCotisState[mItem._idx].libelleGroupe;
          });
          rendreEditeurCotisRef(refCotisState);
          majResumeCotisRef();
        };

        row.appendChild(inpLibGrp);
        row.appendChild(badgeInfo);
        row.appendChild(spanMt);
        row.appendChild(btnSplit);
        box.appendChild(row);
        return;
      }

      const item = bloc.item;
      const idx = item._idx;
      const row = document.createElement("div");
      row.className = "dyn-row";

      const chkSel = document.createElement("input");
      chkSel.type = "checkbox";
      chkSel.className = "ref-agg-chk";
      chkSel.dataset.idx = String(idx);
      chkSel.title = "Sélectionner pour agréger avec une autre ligne";
      chkSel.onchange = () => majVisibiliteAggToolbar("#refCotisContainer", ".ref-agg-chk", "refAggToolbar");

      const inpSec = document.createElement("input");
      inpSec.type = "text";
      inpSec.placeholder = "Section";
      inpSec.value = item.section;
      inpSec.style.flex = "0 1 130px";
      inpSec.title = "Section";
      inpSec.onchange = () => {
        refCotisState[idx].section = inpSec.value.trim() || "Autres";
        rendreEditeurCotisRef(refCotisState);
      };

      const inpLib = document.createElement("input");
      inpLib.type = "text";
      inpLib.placeholder = "Libellé cotisation";
      inpLib.value = item.libelle;
      inpLib.oninput = () => { refCotisState[idx].libelle = inpLib.value; };

      const inpPlancher = document.createElement("input");
      inpPlancher.type = "number";
      inpPlancher.step = "0.01";
      inpPlancher.placeholder = "Plancher €";
      inpPlancher.title = "Plancher de la base (€)";
      inpPlancher.value = item.plancher;
      inpPlancher.oninput = () => {
        refCotisState[idx].plancher = num(inpPlancher.value);
        majResumeCotisRef(true);
      };

      const inpPlafond = document.createElement("input");
      inpPlafond.type = "number";
      inpPlafond.step = "0.01";
      inpPlafond.placeholder = "Plafond €";
      inpPlafond.title = "Plafond optionnel de la base (€)";
      inpPlafond.value = item.plafond !== null ? item.plafond : "";
      inpPlafond.oninput = () => {
        refCotisState[idx].plafond = numNullable(inpPlafond.value);
        majResumeCotisRef(true);
      };

      const lblCsg = document.createElement("label");
      lblCsg.className = "chk-lbl";
      lblCsg.title = "Assiette CSG (98,25 % du brut + part patronale mutuelle/prévoyance)";
      const chkCsg = document.createElement("input");
      chkCsg.type = "checkbox";
      chkCsg.checked = item.isBaseCsg;
      chkCsg.onchange = () => {
        refCotisState[idx].isBaseCsg = chkCsg.checked;
        majResumeCotisRef(true);
      };
      lblCsg.appendChild(chkCsg);
      lblCsg.appendChild(document.createTextNode("CSG"));

      const lblPatCsg = document.createElement("label");
      lblPatCsg.className = "chk-lbl";
      lblPatCsg.title = "Inclure la part patronale dans la base CSG";
      const chkPatCsg = document.createElement("input");
      chkPatCsg.type = "checkbox";
      chkPatCsg.checked = item.compteDansPartPatCsg;
      chkPatCsg.onchange = () => {
        refCotisState[idx].compteDansPartPatCsg = chkPatCsg.checked;
        majResumeCotisRef(true);
      };
      lblPatCsg.appendChild(chkPatCsg);
      lblPatCsg.appendChild(document.createTextNode("Part pat. CSG"));

      const lblPatImp = document.createElement("label");
      lblPatImp.className = "chk-lbl";
      lblPatImp.title = "Inclure la part patronale dans le Net imposable (mutuelle santé)";
      const chkPatImp = document.createElement("input");
      chkPatImp.type = "checkbox";
      chkPatImp.checked = item.compteDansPartPatImposable;
      chkPatImp.onchange = () => {
        refCotisState[idx].compteDansPartPatImposable = chkPatImp.checked;
        majResumeCotisRef(true);
      };
      lblPatImp.appendChild(chkPatImp);
      lblPatImp.appendChild(document.createTextNode("Part pat. Imp."));

      const lblCsgNonDed = document.createElement("label");
      lblCsgNonDed.className = "chk-lbl";
      lblCsgNonDed.title = "CSG/CRDS non déductible ajoutée au Net imposable";
      const chkCsgNonDed = document.createElement("input");
      chkCsgNonDed.type = "checkbox";
      chkCsgNonDed.checked = item.isCsgNonDeductible;
      chkCsgNonDed.onchange = () => {
        refCotisState[idx].isCsgNonDeductible = chkCsgNonDed.checked;
        majResumeCotisRef(true);
      };
      lblCsgNonDed.appendChild(chkCsgNonDed);
      lblCsgNonDed.appendChild(document.createTextNode("CSG non déduc."));

      const inpTaux = document.createElement("input");
      inpTaux.type = "number";
      inpTaux.step = "0.0001";
      inpTaux.placeholder = "Taux sal. %";
      inpTaux.title = "Taux salarial (%)";
      inpTaux.value = item.taux;
      inpTaux.oninput = () => {
        refCotisState[idx].taux = num(inpTaux.value);
        majResumeCotisRef(true);
      };

      const inpTauxPat = document.createElement("input");
      inpTauxPat.type = "number";
      inpTauxPat.step = "0.0001";
      inpTauxPat.placeholder = "Taux pat. %";
      inpTauxPat.title = "Taux patronal (%)";
      inpTauxPat.value = item.tauxPatronalCsg;
      inpTauxPat.oninput = () => {
        refCotisState[idx].tauxPatronalCsg = num(inpTauxPat.value);
        majResumeCotisRef(true);
      };

      const inpFixe = document.createElement("input");
      inpFixe.type = "number";
      inpFixe.step = "0.01";
      inpFixe.placeholder = "Fixe sal. €";
      inpFixe.title = "Montant forfaitaire salarial (€) si taux salarial = 0";
      inpFixe.value = item.montantFixe;
      inpFixe.oninput = () => {
        refCotisState[idx].montantFixe = num(inpFixe.value);
        majResumeCotisRef(true);
      };

      const inpFixePat = document.createElement("input");
      inpFixePat.type = "number";
      inpFixePat.step = "0.01";
      inpFixePat.placeholder = "Fixe pat. €";
      inpFixePat.title = "Montant forfaitaire patronal (€) si taux patronal = 0";
      inpFixePat.value = item.montantFixePatronalCsg;
      inpFixePat.oninput = () => {
        refCotisState[idx].montantFixePatronalCsg = num(inpFixePat.value);
        majResumeCotisRef(true);
      };

      const btnSup = document.createElement("button");
      btnSup.type = "button";
      btnSup.className = "danger";
      btnSup.textContent = "×";
      btnSup.onclick = () => {
        refCotisState.splice(idx, 1);
        rendreEditeurCotisRef(refCotisState);
        majResumeCotisRef();
      };

      row.appendChild(chkSel);
      row.appendChild(inpSec);
      row.appendChild(inpLib);
      row.appendChild(inpPlancher);
      row.appendChild(inpPlafond);
      row.appendChild(lblCsg);
      row.appendChild(lblPatCsg);
      row.appendChild(lblPatImp);
      row.appendChild(lblCsgNonDed);
      row.appendChild(inpTaux);
      row.appendChild(inpTauxPat);
      row.appendChild(inpFixe);
      row.appendChild(inpFixePat);
      row.appendChild(btnSup);
      box.appendChild(row);
    });

    container.appendChild(box);
  });
  majResumeCotisRef();
  majVisibiliteAggToolbar("#refCotisContainer", ".ref-agg-chk", "refAggToolbar");
}

function majVisibiliteAggToolbar(containerSelector, chkSelector, toolbarId) {
  const toolbar = document.getElementById(toolbarId);
  if (!toolbar) return;
  const nbChecked = document.querySelectorAll(`${containerSelector} ${chkSelector}:checked`).length;
  toolbar.classList.toggle("hidden", nbChecked < 2);
}

function agregerSelectionRef() {
  const checked = [...document.querySelectorAll("#refCotisContainer .ref-agg-chk:checked")];
  if (checked.length < 2) {
    alert("Cochez au moins 2 lignes de cotisation à agréger.");
    return;
  }
  const indices = checked.map((c) => Number.parseInt(c.dataset.idx, 10)).filter((n) => Number.isFinite(n));
  const libInput = document.getElementById("refAggLibelle");
  const libCommun = (libInput?.value || "").trim() || refCotisState[indices[0]]?.libelle || "Cotisation agrégée";
  const grpId = genGroupeId();
  const secCible = refCotisState[indices[0]]?.section || "Autres";

  indices.forEach((i) => {
    if (refCotisState[i]) {
      refCotisState[i].section = secCible;
      refCotisState[i].groupeId = grpId;
      refCotisState[i].libelleGroupe = libCommun;
    }
  });
  if (libInput) libInput.value = "";
  rendreEditeurCotisRef(refCotisState);
  majResumeCotisRef();
  majVisibiliteAggToolbar("#refCotisContainer", ".ref-agg-chk", "refAggToolbar");
}

function majVisibiliteAggToolbar(containerSelector, chkSelector, toolbarId) {
  const toolbar = document.getElementById(toolbarId);
  if (!toolbar) return;
  const nbChecked = document.querySelectorAll(`${containerSelector} ${chkSelector}:checked`).length;
  toolbar.classList.toggle("hidden", nbChecked < 2);
}

function lireCotisRefDepuisConteneur() {
  return normaliserLignesCotisationsRef(refCotisState);
}

function ajouterLigneCotisRef() {
  refCotisState.push({
    section: "Santé",
    libelle: "",
    plancher: 0,
    plafond: null,
    isBaseCsg: false,
    compteDansPartPatCsg: false,
    compteDansPartPatImposable: false,
    isCsgNonDeductible: false,
    taux: 0,
    tauxPatronalCsg: 0,
    montantFixe: 0,
    montantFixePatronalCsg: 0
  });
  rendreEditeurCotisRef(refCotisState);
}

function majResumeCotisRef(syncChampPat = false) {
  const m = getMetriquesRef();
  const el = document.getElementById("refCotisResume");
  if (!el) return;
  const lignesCourantes = lireCotisRefDepuisConteneur();
  const brutRef = m && m.brutRef > 0 ? m.brutRef : 0;
  const patCsgCalc = calculerPartPatronaleCsg(lignesCourantes, brutRef);
  const refPatInput = document.getElementById("ref_partPatronaleMutuellePrevoyance");
  if (refPatInput && syncChampPat && brutRef > 0) {
    refPatInput.value = patCsgCalc;
  }
  if (!m || brutRef <= 0) {
    el.textContent = "Simulation indisponible (référence non définie)";
    return;
  }
  const calc = calculerGrilleCotisations(lignesCourantes, brutRef, patCsgCalc);
  const tot = sommeCotisations(calc);
  const pctEff = (tot / brutRef) * 100;
  el.textContent = `Part patronale CSG calculée de référence : ${fmt(patCsgCalc)} € (JSON : ${fmt(num(refPatInput?.value))}) · Cotisation salariale de référence : ${fmt(tot)} € (${pctEff.toFixed(2)} %)`;
}

function rendreEditeurCotisMois(lignesMois) {
  moisCotisState = (Array.isArray(lignesMois) ? lignesMois : []).map((item) => ({
    ...normaliserLigneCotisationItem(item),
    base: num(item.base),
    montant: num(item.montant)
  }));

  const container = document.getElementById("moisCotisContainer");
  container.innerHTML = "";
  const groupes = grouperParSection(moisCotisState);

  groupes.forEach((items, sectionName) => {
    const isCollapsed = isSectionCollapsedByDefault(sectionName, items);
    const box = document.createElement("div");
    box.className = `section-group${isCollapsed ? " collapsed" : ""}`;
    box.dataset.section = sectionName;

    const hdr = document.createElement("div");
    hdr.className = "section-title clickable";
    const sousTot = round2(items.reduce((a, x) => a + num(x.montant), 0));

    const titleLeft = document.createElement("span");
    titleLeft.innerHTML = `<span class="chevron" style="transform:${isCollapsed ? "rotate(0deg)" : "rotate(90deg)"}">▶</span> ${sectionName}`;

    const titleRight = document.createElement("span");
    titleRight.style.display = "inline-flex";
    titleRight.style.alignItems = "center";
    titleRight.style.gap = "8px";

    const subSpan = document.createElement("span");
    subSpan.className = "small sec-subtot";
    subSpan.textContent = `Sous-total : ${fmt(sousTot)} €`;

    const btnToggle = document.createElement("button");
    btnToggle.type = "button";
    btnToggle.className = "sec-toggle-btn";
    btnToggle.textContent = isCollapsed ? "Déplier" : "Replier";
    btnToggle.onclick = (ev) => {
      ev.stopPropagation();
      const nextState = !box.classList.contains("collapsed");
      collapsedSectionsOverride.set(sectionName, nextState);
      box.classList.toggle("collapsed", nextState);
      btnToggle.textContent = nextState ? "Déplier" : "Replier";
      const chev = titleLeft.querySelector(".chevron");
      if (chev) chev.style.transform = nextState ? "rotate(0deg)" : "rotate(90deg)";
    };

    hdr.onclick = () => btnToggle.click();

    titleRight.appendChild(subSpan);
    titleRight.appendChild(btnToggle);
    hdr.appendChild(titleLeft);
    hdr.appendChild(titleRight);
    box.appendChild(hdr);

    const bodyDiv = document.createElement("div");
    bodyDiv.className = "section-body";

    const blocs = construireBlocsAffichageCotis(items);

    blocs.forEach((bloc) => {
      if (bloc.type === "group") {
        const row = document.createElement("div");
        row.className = "dyn-row agg-row";

        const inpLibGrp = document.createElement("input");
        inpLibGrp.type = "text";
        inpLibGrp.value = bloc.libelleGroupe;
        inpLibGrp.placeholder = "Libellé commun";
        inpLibGrp.title = "Libellé commun des lignes agrégées";
        inpLibGrp.oninput = () => {
          bloc.membres.forEach((mItem) => {
            moisCotisState[mItem._idx].libelleGroupe = inpLibGrp.value;
          });
        };

        const badgeInfo = document.createElement("span");
        badgeInfo.className = "badge";
        badgeInfo.textContent = `${bloc.membres.length} lignes`;
        badgeInfo.title = bloc.membres.map((x) => `${x.libelle} : ${fmt(x.montant)} €`).join(" + ");

        const sommeGrp = round2(bloc.membres.reduce((acc, x) => acc + num(x.montant), 0));

        const inpMt = document.createElement("input");
        inpMt.type = "number";
        inpMt.step = "0.01";
        inpMt.value = sommeGrp;
        inpMt.title = "Montant total agrégé (€) — modifiable manuellement";
        inpMt.style.fontWeight = "700";
        inpMt.oninput = () => {
          const nouveauTotal = num(inpMt.value);
          const ancienTotal = bloc.membres.reduce((acc, x) => acc + num(x.montant), 0);
          if (ancienTotal !== 0) {
            let cumul = 0;
            bloc.membres.forEach((mItem, i) => {
              if (i === bloc.membres.length - 1) {
                moisCotisState[mItem._idx].montant = round2(nouveauTotal - cumul);
              } else {
                const part = round2(nouveauTotal * (num(mItem.montant) / ancienTotal));
                moisCotisState[mItem._idx].montant = part;
                cumul = round2(cumul + part);
              }
            });
          } else {
            moisCotisState[bloc.membres[0]._idx].montant = round2(nouveauTotal);
            for (let i = 1; i < bloc.membres.length; i++) {
              moisCotisState[bloc.membres[i]._idx].montant = 0;
            }
          }
          majSousTotauxSectionsMois();
          synchroniserTotalCotisationsDepuisLignes();
        };

        const btnSplit = document.createElement("button");
        btnSplit.type = "button";
        btnSplit.className = "split-btn";
        btnSplit.textContent = "Dissocier";
        btnSplit.title = "Dissocier ces lignes pour afficher base, taux et montant par tranche";
        btnSplit.onclick = () => {
          bloc.membres.forEach((mItem) => {
            delete moisCotisState[mItem._idx].groupeId;
            delete moisCotisState[mItem._idx].libelleGroupe;
          });
          rendreEditeurCotisMois(moisCotisState);
        };

        row.appendChild(inpLibGrp);
        row.appendChild(badgeInfo);
        row.appendChild(inpMt);
        row.appendChild(btnSplit);
        bodyDiv.appendChild(row);
        return;
      }

      const item = bloc.item;
      const idx = item._idx;
      const row = document.createElement("div");
      row.className = "dyn-row";

      const chkSel = document.createElement("input");
      chkSel.type = "checkbox";
      chkSel.className = "mois-agg-chk";
      chkSel.dataset.idx = String(idx);
      chkSel.title = "Cocher pour agréger avec une autre ligne";
      chkSel.onchange = () => majVisibiliteAggToolbar("#moisCotisContainer", ".mois-agg-chk", "moisAggToolbar");

      const inpLib = document.createElement("input");
      inpLib.type = "text";
      inpLib.value = item.libelle || "";
      inpLib.placeholder = "Libellé";
      inpLib.title = "Libellé de la ligne";
      inpLib.oninput = () => { moisCotisState[idx].libelle = inpLib.value; };

      const inpBase = document.createElement("input");
      inpBase.type = "number";
      inpBase.step = "0.01";
      inpBase.value = round2(item.base);
      inpBase.title = "Base calculée (€) — modifiable manuellement";

      const inpTaux = document.createElement("input");
      inpTaux.type = "number";
      inpTaux.step = "0.0001";
      inpTaux.value = num(item.taux);
      inpTaux.title = "Taux salarial (%)";

      const inpMt = document.createElement("input");
      inpMt.type = "number";
      inpMt.step = "0.01";
      inpMt.value = round2(item.montant);
      inpMt.title = "Montant cotisation salariale (€) — modifiable manuellement";
      inpMt.style.fontWeight = "700";

      const majDepuisBaseOuTaux = () => {
        moisCotisState[idx].base = num(inpBase.value);
        moisCotisState[idx].taux = num(inpTaux.value);
        if (num(moisCotisState[idx].montantFixe) !== 0 && num(inpTaux.value) === 0) return;
        const mtCalc = round2(num(inpBase.value) * (num(inpTaux.value) / 100));
        inpMt.value = mtCalc;
        moisCotisState[idx].montant = mtCalc;
        majSousTotauxSectionsMois();
        synchroniserTotalCotisationsDepuisLignes();
      };
      inpBase.oninput = majDepuisBaseOuTaux;
      inpTaux.oninput = majDepuisBaseOuTaux;

      inpMt.oninput = () => {
        moisCotisState[idx].montant = num(inpMt.value);
        majSousTotauxSectionsMois();
        synchroniserTotalCotisationsDepuisLignes();
      };

      const btnSup = document.createElement("button");
      btnSup.type = "button";
      btnSup.className = "danger";
      btnSup.textContent = "×";
      btnSup.onclick = () => {
        moisCotisState.splice(idx, 1);
        rendreEditeurCotisMois(moisCotisState);
        synchroniserTotalCotisationsDepuisLignes();
      };

      row.appendChild(chkSel);
      row.appendChild(inpLib);
      row.appendChild(inpBase);
      row.appendChild(inpTaux);
      row.appendChild(inpMt);
      row.appendChild(btnSup);
      bodyDiv.appendChild(row);
    });

    box.appendChild(bodyDiv);
    container.appendChild(box);
  });

  majBadgeCotisMois();
  majVisibiliteAggToolbar("#moisCotisContainer", ".mois-agg-chk", "moisAggToolbar");
}

function majSousTotauxSectionsMois() {
  const groupes = grouperParSection(moisCotisState);
  const secTitles = document.querySelectorAll("#moisCotisContainer .section-group .sec-subtot");
  let i = 0;
  groupes.forEach((items) => {
    const sousTot = round2(items.reduce((a, x) => a + num(x.montant), 0));
    if (secTitles[i]) {
      secTitles[i].textContent = `Sous-total : ${fmt(sousTot)} €`;
    }
    i += 1;
  });
}

function agregerSelectionMois() {
  const checked = [...document.querySelectorAll("#moisCotisContainer .mois-agg-chk:checked")];
  if (checked.length < 2) {
    alert("Cochez au moins 2 lignes de cotisation à agréger.");
    return;
  }
  const indices = checked.map((c) => Number.parseInt(c.dataset.idx, 10)).filter((n) => Number.isFinite(n));
  const libInput = document.getElementById("moisAggLibelle");
  const libCommun = (libInput?.value || "").trim() || moisCotisState[indices[0]]?.libelle || "Cotisation agrégée";
  const grpId = genGroupeId();
  const secCible = moisCotisState[indices[0]]?.section || "Autres";

  indices.forEach((i) => {
    if (moisCotisState[i]) {
      moisCotisState[i].section = secCible;
      moisCotisState[i].groupeId = grpId;
      moisCotisState[i].libelleGroupe = libCommun;
    }
  });
  if (libInput) libInput.value = "";
  rendreEditeurCotisMois(moisCotisState);
}

function lireCotisMoisDepuisConteneur() {
  return moisCotisState.map((item) => {
    const out = {
      section: item.section || "Autres",
      libelle: String(item.libelle || "").trim(),
      plancher: num(item.plancher),
      plafond: numNullable(item.plafond),
      isBaseCsg: Boolean(item.isBaseCsg),
      compteDansPartPatCsg: Boolean(item.compteDansPartPatCsg),
      compteDansPartPatImposable: Boolean(item.compteDansPartPatImposable),
      isCsgNonDeductible: Boolean(item.isCsgNonDeductible),
      base: num(item.base),
      taux: num(item.taux),
      tauxPatronalCsg: num(item.tauxPatronalCsg),
      montantFixe: num(item.montantFixe),
      montantFixePatronalCsg: num(item.montantFixePatronalCsg),
      montant: num(item.montant)
    };
    if (item.collapsed === true) out.collapsed = true;
    if (item.groupeId) {
      out.groupeId = item.groupeId;
      out.libelleGroupe = item.libelleGroupe || out.libelle;
    }
    return out;
  });
}

function ajouterLigneCotisMois() {
  const brut = num(document.getElementById("moisForm").elements.brut.value);
  moisCotisState.push({
    section: "Autres",
    libelle: "Nouvelle cotisation",
    plancher: 0,
    plafond: null,
    isBaseCsg: false,
    compteDansPartPatCsg: false,
    compteDansPartPatImposable: false,
    isCsgNonDeductible: false,
    base: brut,
    taux: 0,
    tauxPatronalCsg: 0,
    montantFixe: 0,
    montantFixePatronalCsg: 0,
    montant: 0
  });
  rendreEditeurCotisMois(moisCotisState);
}

function majBadgeCotisMois() {
  const lignes = lireCotisMoisDepuisConteneur();
  const tot = sommeCotisations(lignes);
  const badge = document.getElementById("moisCotisTotalBadge");
  if (badge) badge.textContent = `Total cotis. : ${fmt(tot)} €`;
}

function synchroniserTotalCotisationsDepuisLignes() {
  const lignes = lireCotisMoisDepuisConteneur();
  const tot = sommeCotisations(lignes);
  const f = document.getElementById("moisForm");
  f.elements.cotisations.value = tot;
  majBadgeCotisMois();
  recalculerNetsDepuisCotisations();
}

function rechargerCotisDepuisRef() {
  const m = getMetriquesRef();
  const f = document.getElementById("moisForm");
  const brut = num(f.elements.brut.value);
  if (!m) return;
  const patCsg = calculerPartPatronaleCsg(m.lignesCotisations, brut);
  if (f.elements.partPatronaleMutuellePrevoyance) {
    f.elements.partPatronaleMutuellePrevoyance.value = patCsg;
  }
  const grille = calculerGrilleCotisations(
    m.lignesCotisations,
    brut,
    patCsg
  );
  rendreEditeurCotisMois(grille);
  f.elements.cotisations.value = sommeCotisations(grille);
  recalculerNetsDepuisCotisations();
}

function rendreEditeurHeuresMois(heuresList, refTaux = []) {
  const container = document.getElementById("moisHeuresTauxContainer");
  const pillsContainer = document.getElementById("moisHeuresPillsContainer");
  container.innerHTML = "";
  if (pillsContainer) pillsContainer.innerHTML = "";

  const refNorm = normaliserTauxHoraires(refTaux);
  const tauxMap = new Map(refNorm.map((x) => [x.libelle, x.taux]));
  const favMap = new Map(refNorm.map((x) => [x.libelle, x.favori]));

  (heuresList || []).forEach((hItem, idx) => {
    const tauxAssocie = tauxMap.get(hItem.libelle) ?? (hItem.taux !== undefined ? num(hItem.taux) : undefined);
    const estFavoriConfig = hItem.favori !== undefined
      ? Boolean(hItem.favori)
      : (favMap.has(hItem.libelle) ? Boolean(favMap.get(hItem.libelle)) : (idx < 2));
    const estDeplie = estFavoriConfig || unpilledHoursSet.has(hItem.libelle);

    const heuresVal = num(hItem.heures);
    const montantVal = tauxAssocie !== undefined ? round2(heuresVal * tauxAssocie) : 0;

    if (!estDeplie && pillsContainer) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "hour-pill";
      pill.dataset.libelle = hItem.libelle;
      pill.dataset.heures = String(heuresVal);
      if (tauxAssocie !== undefined) pill.dataset.taux = String(tauxAssocie);
      pill.title = "Cliquer pour afficher en ligne et saisir les heures";

      const mtTxt = tauxAssocie !== undefined ? `${fmt(montantVal)} €` : "—";
      pill.innerHTML = `
        <span>${hItem.libelle || "Taux"}</span>
        <span class="pill-meta">· ${fmt(heuresVal)} h</span>
        <span class="pill-meta">· ${mtTxt}</span>
        <span class="pill-action">✎</span>
      `;

      pill.onclick = () => {
        unpilledHoursSet.add(hItem.libelle);
        const courant = lireHeuresMoisDepuisConteneur();
        rendreEditeurHeuresMois(courant, refTaux);
      };

      pillsContainer.appendChild(pill);
      return;
    }

    const div = document.createElement("div");
    div.className = "dyn-row";

    const spanLib = document.createElement("span");
    spanLib.className = "lib-label";
    spanLib.textContent = tauxAssocie !== undefined
      ? `${hItem.libelle} (${tauxAssocie} €/h)`
      : hItem.libelle;
    spanLib.dataset.libelle = hItem.libelle;
    spanLib.dataset.favori = String(estFavoriConfig);
    if (tauxAssocie !== undefined) spanLib.dataset.taux = tauxAssocie;

    const inpHeures = document.createElement("input");
    inpHeures.type = "number";
    inpHeures.step = "0.01";
    inpHeures.value = heuresVal;
    inpHeures.oninput = () => {
      if (tauxAssocie !== undefined) {
        spanMt.textContent = `${fmt(round2(num(inpHeures.value) * tauxAssocie))} €`;
      }
      calculerMoisDepuisComposantes();
    };

    const spanMt = document.createElement("span");
    spanMt.className = "small";
    spanMt.style.minWidth = "95px";
    spanMt.style.textAlign = "right";
    spanMt.textContent = tauxAssocie !== undefined
      ? `${fmt(montantVal)} €`
      : "";

    div.appendChild(spanLib);
    div.appendChild(inpHeures);
    div.appendChild(spanMt);
    container.appendChild(div);
  });
}

function lireHeuresMoisDepuisConteneur() {
  const lignesActives = [...document.querySelectorAll("#moisHeuresTauxContainer .dyn-row")].map((r) => {
    const lbl = r.querySelector(".lib-label");
    const lib = lbl.dataset.libelle;
    const h = num(r.querySelector("input").value);
    const obj = {
      libelle: lib,
      heures: h,
      favori: lbl.dataset.favori === "true"
    };
    if (lbl.dataset.taux !== undefined) obj.taux = num(lbl.dataset.taux);
    return obj;
  });

  const pillsActives = [...document.querySelectorAll("#moisHeuresPillsContainer .hour-pill")].map((p) => {
    const obj = {
      libelle: p.dataset.libelle,
      heures: num(p.dataset.heures),
      favori: false
    };
    if (p.dataset.taux !== undefined) obj.taux = num(p.dataset.taux);
    return obj;
  });

  const byLib = new Map();
  [...lignesActives, ...pillsActives].forEach((x) => {
    byLib.set(x.libelle, x);
  });

  const refTaux = normaliserTauxHoraires(docJson.reference?.tauxHoraires);
  if (!refTaux.length) return [...byLib.values()];

  const ordered = [];
  refTaux.forEach((rt) => {
    if (byLib.has(rt.libelle)) {
      ordered.push(byLib.get(rt.libelle));
      byLib.delete(rt.libelle);
    }
  });
  byLib.forEach((val) => ordered.push(val));
  return ordered;
}

function reinitialiserHeuresDepuisRef() {
  const m = getMetriquesRef();
  const hTrav = m ? m.nbHeures : 0;
  unpilledHoursSet.clear();
  const baseList = normaliserHeuresParTaux([], m ? m.tauxHoraires : [], hTrav);
  rendreEditeurHeuresMois(baseList, m ? m.tauxHoraires : []);
  calculerMoisDepuisComposantes();
}

function majJoursPresenceMois(recalculerSiRenseigne = true) {
  const f = document.getElementById("moisForm");
  if (!f || !f.elements.joursPresence) return;
  const joursMois = getJoursDansMois(f.elements.mois?.value);
  f.elements.joursPresence.max = String(joursMois);
  f.elements.joursPresence.placeholder = `Mois complet (${joursMois} j)`;
  if (recalculerSiRenseigne && numNullable(f.elements.joursPresence.value) !== null) {
    recalculerPlafondSSDepuisPresence();
  }
  majBadgeTicketsRestoMois();
}

function recalculerPlafondSSDepuisPresence() {
  const f = document.getElementById("moisForm");
  if (!f || !f.elements.plafondSS) return;
  const pmssRef = getPlafondSSRef();
  const joursMois = getJoursDansMois(f.elements.mois?.value);
  const jp = numNullable(f.elements.joursPresence?.value);

  if (jp === null) {
    f.elements.plafondSS.value = round2(pmssRef);
  } else {
    const jpClamped = Math.max(0, Math.min(joursMois, jp));
    f.elements.plafondSS.value = round2((pmssRef * jpClamped) / joursMois);
  }
  recalculerBaseSSDepuisBrutOuPlafond();
  majBadgeTicketsRestoMois();
}

function recalculerBaseSSDepuisBrutOuPlafond() {
  const f = document.getElementById("moisForm");
  if (!f || !f.elements.baseSS) return;
  const brut = num(f.elements.brut?.value);
  const plaf = num(f.elements.plafondSS?.value);
  f.elements.baseSS.value = calculerBaseSS(brut, plaf);
}

function recalculerCoutSalarial() {
  const f = document.getElementById("moisForm");
  if (!f || !f.elements.coutSalarial) return;
  const brut = num(f.elements.brut?.value);
  const cotisPat = num(f.elements.cotisationsPatronales?.value);
  f.elements.coutSalarial.value = round2(brut + cotisPat);
}

function remplirChampsReference() {
  const r = docJson.reference || {};
  for (const k of CHAMPS_REF) {
    const el = document.getElementById("ref_" + k);
    if (!el) continue;
    if (k === "plafondSS") {
      el.value = getPlafondSSRef(r);
    } else {
      el.value = r[k] ?? 0;
    }
  }
  if (typeof remplirChampsCalendrierConfig === "function") {
    remplirChampsCalendrierConfig();
  }
  rendreEditeurTauxRef(r.tauxHoraires);
  rendreEditeurLignes("refLignesContainer", r.lignesBrut, majTotalRefLignes);
  majTotalRefLignes();
  rendreEditeurCotisRef(r.lignesCotisations);

  const m = getMetriquesRef();
  const pill = document.getElementById("refStatusPill");
  const banner = document.getElementById("noRefBanner");
  const btnRef = document.getElementById("btnToggleRef");
  if (m) {
    if (pill) {
      pill.className = "ref-pill active";
      pill.textContent = `✓ Réf. active (${m.nbHeures}h · Brut ${fmt(m.brutRef)} €)`;
    }
    if (banner) banner.classList.add("hidden");
    if (btnRef) btnRef.textContent = "Références (active)";
  } else {
    if (pill) {
      pill.className = "ref-pill inactive";
      pill.textContent = "⚠️ Aucune référence";
    }
    if (banner) banner.classList.remove("hidden");
    if (btnRef) btnRef.textContent = "Définir les références";
  }

  majBadgeTicketsRestoMois();
}

function enregistrerReference() {
  const cotisLignes = lireCotisRefDepuisConteneur();
  const sectionsCollapsedArr = Array.isArray(docJson.reference?.sectionsCollapsed)
    ? [...new Set(docJson.reference.sectionsCollapsed)]
    : ["Famille"];
  const maj = {
    sectionsCollapsed: sectionsCollapsedArr,
    tauxHoraires: lireTauxRefDepuisConteneur(),
    lignesBrut: lireLignesDepuisConteneur("refLignesContainer"),
    lignesCotisations: cotisLignes
  };
  for (const k of CHAMPS_REF) {
    maj[k] = num(document.getElementById("ref_" + k).value);
  }
  const taux0 = maj.tauxHoraires.length > 0 ? num(maj.tauxHoraires[0].taux) : 0;
  const brutRef = round2(maj.nbHeures * taux0 + sommeLignes(maj.lignesBrut));
  if (brutRef > 0) {
    maj.partPatronaleMutuellePrevoyance = calculerPartPatronaleCsg(cotisLignes, brutRef);
  }
  docJson.reference = maj;
  unpilledHoursSet.clear();
  collapsedSectionsOverride.clear();
  rendrePageCourante();
  const courant = lireHeuresMoisDepuisConteneur();
  rendreEditeurHeuresMois(normaliserHeuresParTaux(courant, maj.tauxHoraires, maj.nbHeures), maj.tauxHoraires);
  rechargerCotisDepuisRef();
  fermerPanneau("panelRef");
}

function calculerPasEtNetPaye() {
  const f = document.getElementById("moisForm");
  const netImp = num(f.elements.netImposable.value);
  const netAvImp = num(f.elements.netAvantImpot.value);
  const tauxPas = getTauxPasMoisDecimal();
  const pasEst = round2(netImp * tauxPas);
  f.elements.pas.value = pasEst;
  f.elements.netPaye.value = round2(netAvImp - pasEst);
}

function calculerPasDepuisTaux() {
  const f = document.getElementById("moisForm");
  const netImp = num(f.elements.netImposable.value);
  const netAvImp = num(f.elements.netAvantImpot.value);
  const tauxPct = num(f.elements.tauxPasPct.value);
  const pasCalc = round2(netImp * (tauxPct / 100));
  f.elements.pas.value = pasCalc;
  f.elements.netPaye.value = round2(netAvImp - pasCalc);
}

function calculerTauxEtNetPayeDepuisPas() {
  const f = document.getElementById("moisForm");
  const netImp = num(f.elements.netImposable.value);
  const netAvImp = num(f.elements.netAvantImpot.value);
  const pas = num(f.elements.pas.value);
  if (f.elements.tauxPasPct) {
    f.elements.tauxPasPct.value = netImp > 0 ? round2((pas / netImp) * 100) : 0;
  }
  f.elements.netPaye.value = round2(netAvImp - pas);
}

function recalculerNetsDepuisCotisations() {
  const f = document.getElementById("moisForm");
  const brut = num(f.elements.brut.value);
  const cotis = num(f.elements.cotisations.value);

  const netSocial = round2(brut - cotis);
  f.elements.netSocial.value = netSocial;
  majBadgeTicketsRestoMois();
  recalculerDepuisNetSocial();
}

function recalculerCotisationsMoisDepuisBrut(forceManuel = false) {
  const m = getMetriquesRef();
  const f = document.getElementById("moisForm");
  const brut = num(f.elements.brut.value);
  recalculerBaseSSDepuisBrutOuPlafond();
  recalculerCoutSalarial();
  if (!m) return;

  const lignesActuelles = lireCotisMoisDepuisConteneur();
  const baseGrille = lignesActuelles.length > 0 ? lignesActuelles : m.lignesCotisations;
  const patCsg = getPartPatCsgMois(brut, baseGrille, forceManuel);
  const grilleCalculee = calculerGrilleCotisations(
    baseGrille,
    brut,
    patCsg
  );
  rendreEditeurCotisMois(grilleCalculee);
  f.elements.cotisations.value = sommeCotisations(grilleCalculee);
  recalculerNetsDepuisCotisations();
}

function calculerMoisDepuisComposantes() {
  const m = getMetriquesRef();
  const f = document.getElementById("moisForm");
  if (!m) return;

  const heuresList = lireHeuresMoisDepuisConteneur();
  const { heuresTravaillees, heuresPayees } = calculerHeuresTravailleesEtPayees(heuresList, m.nbHeures);
  if (f.elements.heuresTravaillees) f.elements.heuresTravaillees.value = heuresTravaillees;
  if (f.elements.heuresPayees) f.elements.heuresPayees.value = heuresPayees;

  const totalHeuresBrut = heuresList.reduce((acc, hItem) => {
    const taux = m.tauxMap.get(hItem.libelle) ?? (hItem.taux !== undefined ? num(hItem.taux) : 0);
    return acc + (num(hItem.heures) * taux);
  }, 0);

  const totalLignes = sommeLignes(lireLignesDepuisConteneur("moisLignesContainer"));
  f.elements.brut.value = round2(totalHeuresBrut + totalLignes);
  recalculerCotisationsMoisDepuisBrut(false);
}

function supprimerMois(moisKey) {
  if (!confirm(`Voulez-vous vraiment supprimer le mois ${moisKey} ?`)) return;
  docJson.mois = (Array.isArray(docJson.mois) ? docJson.mois : []).filter((x) => x.mois !== moisKey);
  expandedMoisSet.delete(moisKey);
  rendrePageCourante();
}

function construireBlocDetailsMois(row, hList, lignesMois, cotisSource, infoCalc) {
  const m = getMetriquesRef();
  const { brut, cotisations, cotisationsPatronales, coutSalarial, heuresTravaillees, heuresPayees, plafondSS, baseSS, netSocial, netImposable, netAvantImpot, pas, netPaye, csgNonDed, partPatImp, nbTicketsMois, montantTicketsMois, patCsgMois } = infoCalc;

  const hListNonZero = hList.filter((h) => {
    const taux = m ? (m.tauxMap.get(h.libelle) ?? 0) : 0;
    const mt = round2(num(h.heures) * taux);
    return num(h.heures) !== 0 || mt !== 0;
  });

  const heuresItemsHtml = hListNonZero.length > 0
    ? hListNonZero.map((h) => {
        const taux = m ? (m.tauxMap.get(h.libelle) ?? 0) : 0;
        const mt = round2(num(h.heures) * taux);
        return `<li><span>${h.libelle || "Heures"} (${fmt(num(h.heures))} h × ${taux} €/h)</span><strong>${fmt(mt)} €</strong></li>`;
      }).join("")
    : `<li><span class="small">Aucun détail horaire</span><span>—</span></li>`;

  const lignesMoisNonZero = lignesMois.filter((l) => num(l.montant) !== 0);

  const brutItemsHtml = lignesMoisNonZero.length > 0
    ? lignesMoisNonZero.map((l) => `<li><span>${l.libelle || "Ligne brut"}</span><strong>${fmt(l.montant)} €</strong></li>`).join("")
    : "";

  const groupesCotis = grouperParSection(cotisSource);
  let cotisSectionsHtml = "";
  groupesCotis.forEach((items, secName) => {
    const sousTot = round2(items.reduce((a, x) => a + num(x.montant), 0));
    const blocs = construireBlocsAffichageCotis(items);
    const rowsHtml = blocs.map((bloc) => {
      if (bloc.type === "group") {
        const totGrp = round2(bloc.membres.reduce((a, x) => a + num(x.montant), 0));
        return `<li><span>${bloc.libelleGroupe || "Cotisation agrégée"} <span class="badge">${bloc.membres.length} lignes</span></span><strong>${fmt(totGrp)} €</strong></li>`;
      }
      const c = bloc.item;
      const baseStr = num(c.base) > 0 ? `Base ${fmt(c.base)} €` : "Forfait";
      const tauxStr = num(c.taux) !== 0 ? ` · ${num(c.taux)} %` : "";
      return `<li><span>${c.libelle || "Cotisation"} <span class="small">(${baseStr}${tauxStr})</span></span><strong>${fmt(c.montant)} €</strong></li>`;
    }).join("");
    cotisSectionsHtml += `
      <div class="detail-card">
        <h4>Cotisations — ${secName} (${fmt(sousTot)} €)</h4>
        <ul class="detail-list">${rowsHtml}</ul>
      </div>`;
  });

  return `
    <div class="detail-grid">
      <div class="detail-card">
        <h4>Rémunération, Heures & Coût Employeur</h4>
        <ul class="detail-list">
          ${heuresItemsHtml}
          ${brutItemsHtml}
          <li class="total-step"><span><strong>Total Salaire Brut</strong></span><strong>${fmt(brut)} €</strong></li>
          <li><span>Heures travaillées / Heures payées</span><span>${fmt(heuresTravaillees)} h / <strong>${fmt(heuresPayees)} h</strong></span></li>
          <li><span>Plafond SS / Base SS</span><span>${fmt(plafondSS)} € / <strong>${fmt(baseSS)} €</strong></span></li>
          <li><span>Total cotisations patronales</span><span>+ ${fmt(cotisationsPatronales)} €</span></li>
          <li class="grand-total"><span><strong>= Coût salarial total</strong></span><strong>${fmt(coutSalarial)} €</strong></li>
        </ul>
      </div>
      <div class="detail-card">
        <h4>Synthèse fiscale & Nets</h4>
        <ul class="detail-list">
          <li class="sub-header"><span>1. Du Brut au Net social</span></li>
          <li><span>Salaire Brut</span><span>${fmt(brut)} €</span></li>
          <li><span>Total cotisations salariales</span><span>− ${fmt(cotisations)} €</span></li>
          <li class="total-step"><span><strong>= Net social</strong></span><strong>${fmt(netSocial)} €</strong></li>

          <li class="sub-header"><span>2. Du Net social au Net payé</span></li>
          <li><span>Net social</span><span>${fmt(netSocial)} €</span></li>
          <li><span>Tickets restaurant (${nbTicketsMois} ticket(s))</span><span>− ${fmt(montantTicketsMois)} €</span></li>
          <li class="total-step"><span><strong>= Net avant impôt</strong></span><strong>${fmt(netAvantImpot)} €</strong></li>
          <li><span>Prélèvement à la source (PAS — ${(netImposable > 0 ? ((pas / netImposable) * 100) : 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %)</span><span>− ${fmt(pas)} €</span></li>
          <li class="grand-total"><span><strong>= Net payé</strong></span><strong>${fmt(netPaye)} €</strong></li>

          <li class="sub-header"><span>3. Calcul de la base fiscale (Net imposable)</span></li>
          <li><span>Net social</span><span>${fmt(netSocial)} €</span></li>
          <li><span>CSG/CRDS non déductible</span><span>+ ${fmt(csgNonDed)} €</span></li>
          <li><span>Part patronale santé imposable</span><span>+ ${fmt(partPatImp)} €</span></li>
          <li class="total-step"><span><strong>= Net imposable (Base IR PAS)</strong></span><strong>${fmt(netImposable)} €</strong></li>
          <li><span class="small">Info : Part patronale mutuelle/prév. CSG</span><span class="small">${fmt(patCsgMois)} €</span></li>
        </ul>
      </div>
      ${cotisSectionsHtml}
    </div>
  `;
}

function rendreTableau() {
  const m = getMetriquesRef();
  const tol = Math.max(0, num(document.getElementById("tolerancePct").value)) / 100;
  const tbody = document.getElementById("tbody");
  tbody.innerHTML = "";

  const liste = Array.isArray(docJson.mois) ? docJson.mois : [];
  const tri = [...liste].sort((a, b) => String(a.mois).localeCompare(String(b.mois)));

  if (tri.length === 0) {
    const trVide = document.createElement("tr");
    trVide.innerHTML = `<td colspan="18" style="text-align:center; padding:18px; color:var(--text-muted);">Aucun mois enregistré. Cliquez sur <strong>+ Ajouter un mois</strong> ou importez un fichier JSON.</td>`;
    tbody.appendChild(trVide);
  }

  let cumulTicketsDelivres = 0;
  let cumulTicketsAttendus = 0;

  tri.forEach((row) => {
    const moisKey = String(row.mois ?? "");
    const isExpanded = expandedMoisSet.has(moisKey);

    const hList = normaliserHeuresParTaux(row.heuresParTaux, m ? m.tauxHoraires : [], num(row.nbHeures) || (m ? m.nbHeures : 0));
    const { heuresTravaillees: hTravDed, heuresPayees: hPayDed, heuresBase: hBaseDed, heuresMaladie: hMalDed } = calculerHeuresTravailleesEtPayees(hList, num(row.nbHeures));
    const heuresTravaillees = (row.heuresTravaillees !== undefined && row.heuresTravaillees !== null) ? num(row.heuresTravaillees) : hTravDed;
    const heuresPayees = (row.heuresPayees !== undefined && row.heuresPayees !== null) ? num(row.heuresPayees) : hPayDed;
    const detailHeuresTxt = hList.filter((x) => num(x.heures) !== 0).map((x) => `${x.libelle}: ${x.heures}h`).join(" · ") || "—";

    const lignesMois = normaliserLignes(row.lignesBrut);
    const totalLignesMois = sommeLignes(lignesMois);

    const brut = num(row.brut);
    const plafondSS = getPlafondSSMois(row, m);
    const baseSS = getBaseSSMois(row);
    const cotisationsPatronales = num(row.cotisationsPatronales);
    const coutSalarial = (row.coutSalarial !== undefined && row.coutSalarial !== null) ? num(row.coutSalarial) : round2(brut + cotisationsPatronales);
    const cotisations = num(row.cotisations);
    const netSocial = num(row.netSocial);
    const pas = num(row.pas);
    const netPaye = num(row.netPaye);

    const cotisSource = Array.isArray(row.lignesCotisations) && row.lignesCotisations.length > 0
      ? row.lignesCotisations
      : (m ? calculerGrilleCotisations(m.lignesCotisations, brut, calculerPartPatronaleCsg(m.lignesCotisations, brut)) : []);
    const patCsgMois = row.partPatronaleMutuellePrevoyance !== undefined && row.partPatronaleMutuellePrevoyance !== null
      ? num(row.partPatronaleMutuellePrevoyance)
      : calculerPartPatronaleCsg(cotisSource, brut);
    const { csgNonDed, partPatImp } = calculerElementsNetImposable(cotisSource, brut);
    const netImposable = row.netImposable !== undefined && row.netImposable !== null
      ? num(row.netImposable)
      : round2(netSocial + csgNonDed + partPatImp);

    const hasExplicitTickets = row.nbTicketsRestaurant !== undefined && row.nbTicketsRestaurant !== null && String(row.nbTicketsRestaurant).trim() !== "";
    const nbTicketsMois = hasExplicitTickets ? num(row.nbTicketsRestaurant) : 0;
    const montantTicketsMois = calculerMontantTicketsRestoMois(
      nbTicketsMois,
      m ? m.ticketsRestaurantSalarial : 0,
      hasExplicitTickets
    );
    const { joursOuvres, joursOffMois, ratioPresence, joursCongesPayes, isManualAttendus, ticketsAttendusExact } = calculerTicketsRestoAttendusMois(moisKey, {
      joursPresence: row.joursPresence,
      heuresTravaillees,
      heuresBase: hBaseDed,
      heuresMaladie: hMalDed,
      joursCongesPayes: row.joursCongesPayes,
      nbTicketsRestaurantAttendus: row.nbTicketsRestaurantAttendus
    });
    const ecartTicketsMois = round2(nbTicketsMois - ticketsAttendusExact);
    cumulTicketsDelivres = round2(cumulTicketsDelivres + nbTicketsMois);
    cumulTicketsAttendus = round2(cumulTicketsAttendus + ticketsAttendusExact);
    const ecartTicketsCumul = round2(cumulTicketsDelivres - cumulTicketsAttendus);

    const netAvantImpot = row.netAvantImpot !== undefined && row.netAvantImpot !== null
      ? num(row.netAvantImpot)
      : round2(netSocial - montantTicketsMois);

    const ticketsClasse = Math.abs(ecartTicketsMois) >= 1 ? "diff" : "ok";
    const modeAttendusTxt = isManualAttendus
      ? "Attendus (manuel)"
      : `Attendus (${joursOuvres} j ouvrés hors fériés${joursOffMois > 0 ? `, −${joursOffMois} j off` : ""}${joursCongesPayes > 0 ? `, −${joursCongesPayes} j CP` : ""}${ratioPresence < 1 ? `, prorata ${(ratioPresence * 100).toFixed(1)}%` : ""})`;
    const ticketsTitle = [
      `Délivrés : ${nbTicketsMois} (${fmt(montantTicketsMois)} €)`,
      `${modeAttendusTxt} : ${fmt(ticketsAttendusExact)}`,
      `Écart mois : ${ecartTicketsMois >= 0 ? "+" : ""}${fmt(ecartTicketsMois)}`,
      `Écart cumulé à date : ${ecartTicketsCumul >= 0 ? "+" : ""}${fmt(ecartTicketsCumul)}`
    ].join(" · ");
    const ticketsTxt = hasExplicitTickets
      ? `${nbTicketsMois} / ${fmt(ticketsAttendusExact)} (${ecartTicketsMois >= 0 ? "+" : ""}${fmt(ecartTicketsMois)})`
      : `0 / ${fmt(ticketsAttendusExact)} (${fmt(montantTicketsMois)} €)`;

    const tauxCotis = brut ? cotisations / brut : 0;
    const tauxPasMois = netImposable ? pas / netImposable : 0;

    let ecartCotisTxt = pct(tauxCotis);
    let statutTxt = "Réf. inactive";
    let statutClasse = "";

    if (m) {
      const patMoisAttendue = calculerPartPatronaleCsg(m.lignesCotisations, brut);
      const cotisAttendues = sommeCotisations(
        calculerGrilleCotisations(m.lignesCotisations, brut, patMoisAttendue || m.partPatronaleMutuellePrevoyance)
      );
      const diffCotisEur = round2(cotisations - cotisAttendues);
      ecartCotisTxt = `${pct(tauxCotis)} (${diffCotisEur >= 0 ? "+" : ""}${fmt(diffCotisEur)} €)`;

      const ecarts = [];
      if (cotisAttendues > 0 && Math.abs(diffCotisEur) / cotisAttendues > tol) {
        ecarts.push(`Cotis. ${diffCotisEur >= 0 ? "+" : ""}${fmt(diffCotisEur)} €`);
      }
      const ecartPasPts = (tauxPasMois - m.tauxPas) * 100;
      if (m.tauxPas > 0 && Math.abs(tauxPasMois - m.tauxPas) > tol) {
        ecarts.push(`PAS ${ecartPasPts >= 0 ? "+" : ""}${ecartPasPts.toFixed(2)} pts`);
      }

      const brutAttendu = hList.reduce((acc, x) => acc + (num(x.heures) * (m.tauxMap.get(x.libelle) ?? 0)), 0) + totalLignesMois;
      if (brutAttendu > 0 && Math.abs(brut - brutAttendu) / brutAttendu > tol) {
        const diffBrutPct = ((brut - brutAttendu) / brutAttendu) * 100;
        ecarts.push(`Brut ${diffBrutPct >= 0 ? "+" : ""}${diffBrutPct.toFixed(1)}%`);
      }

      statutTxt = ecarts.length ? `Diffère (${ecarts.join(", ")})` : "Identique réf.";
      statutClasse = ecarts.length ? "diff" : "ok";
    }

    const ecartHeures = Math.abs(heuresTravaillees - heuresPayees) >= 0.01;
    const heuresCellClasse = ecartHeures ? "diff" : "ok";
    const heuresCellTitle = ecartHeures
      ? `Écart entre heures travaillées (${fmt(heuresTravaillees)} h) et heures payées (${fmt(heuresPayees)} h)`
      : "Heures travaillées et heures payées identiques";

    const tr = document.createElement("tr");
    tr.className = `mois-row${isExpanded ? " expanded" : ""}`;
    tr.title = "Cliquer pour afficher ou masquer le détail complet de ce mois";
    tr.innerHTML = `
      <td><span class="chevron">▶</span> <strong>${moisKey}</strong></td>
      <td class="${heuresCellClasse}" title="${heuresCellTitle}">${fmt(heuresTravaillees)} / <strong>${fmt(heuresPayees)}</strong> h</td>
      <td>${fmt(plafondSS)} / <strong>${fmt(baseSS)}</strong></td>
      <td class="${ticketsClasse}" title="${ticketsTitle}">${ticketsTxt}</td>
      <td style="text-align:left">${detailHeuresTxt}</td>
      <td>${fmt(totalLignesMois)}</td>
      <td>${fmt(brut)}</td>
      <td>${fmt(cotisationsPatronales)}</td>
      <td><strong>${fmt(coutSalarial)}</strong></td>
      <td>${fmt(cotisations)}</td>
      <td>${ecartCotisTxt}</td>
      <td>${fmt(netSocial)}</td>
      <td>${fmt(netImposable)}</td>
      <td>${fmt(netAvantImpot)}</td>
      <td>${fmt(pas)}</td>
      <td><strong>${fmt(netPaye)}</strong></td>
      <td class="${statutClasse}">${statutTxt}</td>
      <td style="text-align:center;"></td>
    `;

    tr.onclick = () => {
      if (expandedMoisSet.has(moisKey)) {
        expandedMoisSet.delete(moisKey);
      } else {
        expandedMoisSet.add(moisKey);
      }
      rendreTableau();
    };

    const actionBox = document.createElement("div");
    actionBox.className = "action-cell";

    const btnEdit = document.createElement("button");
    btnEdit.type = "button";
    btnEdit.className = "edit-btn";
    btnEdit.textContent = "Edit";
    btnEdit.title = `Modifier ${moisKey}`;
    btnEdit.onclick = (e) => {
      e.stopPropagation();
      chargerMoisPourEdition(row);
    };

    const btnDel = document.createElement("button");
    btnDel.type = "button";
    btnDel.className = "del-btn";
    btnDel.textContent = "Supprimer";
    btnDel.title = `Supprimer ${moisKey}`;
    btnDel.onclick = (e) => {
      e.stopPropagation();
      supprimerMois(moisKey);
    };

    actionBox.appendChild(btnEdit);
    actionBox.appendChild(btnDel);
    tr.lastElementChild.appendChild(actionBox);
    tbody.appendChild(tr);

    if (isExpanded) {
      const trDetail = document.createElement("tr");
      trDetail.className = "detail-row";
      const tdDetail = document.createElement("td");
      tdDetail.colSpan = 18;
      tdDetail.innerHTML = construireBlocDetailsMois(row, hList, lignesMois, cotisSource, {
        brut,
        cotisations,
        cotisationsPatronales,
        coutSalarial,
        heuresTravaillees,
        heuresPayees,
        plafondSS,
        baseSS,
        netSocial,
        netImposable,
        netAvantImpot,
        pas,
        netPaye,
        csgNonDed,
        partPatImp,
        nbTicketsMois,
        montantTicketsMois,
        patCsgMois
      });
      trDetail.appendChild(tdDetail);
      tbody.appendChild(trDetail);
    }
  });

  const pillTickets = document.getElementById("ticketsRestoCumulPill");
  if (pillTickets) {
    if (tri.length === 0) {
      pillTickets.className = "ref-pill active";
      pillTickets.textContent = "Tickets rest. cumulés : —";
    } else {
      const ecartCumulTotal = round2(cumulTicketsDelivres - cumulTicketsAttendus);
      const discordance = Math.abs(ecartCumulTotal) >= 1;
      pillTickets.className = discordance ? "ref-pill inactive" : "ref-pill active";
      pillTickets.textContent = `${discordance ? "⚠️ Discordance" : "✓ Cohérent"} tickets rest. cumulés : ${cumulTicketsDelivres} délivrés / ${fmt(cumulTicketsAttendus)} attendus (écart : ${ecartCumulTotal >= 0 ? "+" : ""}${fmt(ecartCumulTotal)})`;
    }
  }

  document.getElementById("status").textContent = `${tri.length} mois`;
}

document.getElementById("moisForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const lignesCotis = lireCotisMoisDepuisConteneur();
  const heuresList = lireHeuresMoisDepuisConteneur();
  const brutVal = num(fd.get("brut"));
  const nbTicketsVal = num(fd.get("nbTicketsRestaurant"));
  const joursCongesVal = numNullable(fd.get("joursCongesPayes"));
  const nbTicketsAttendusVal = numNullable(fd.get("nbTicketsRestaurantAttendus"));
  const nbHeuresVal = heuresList.length > 0 ? num(heuresList[0].heures) : getHeuresBaseDepuisFormulaire(0);
  const { heuresTravaillees: hTravCalc, heuresPayees: hPayCalc } = calculerHeuresTravailleesEtPayees(heuresList, nbHeuresVal);
  const hTravVal = String(fd.get("heuresTravaillees") ?? "").trim() !== "" ? num(fd.get("heuresTravaillees")) : hTravCalc;
  const hPayVal = String(fd.get("heuresPayees") ?? "").trim() !== "" ? num(fd.get("heuresPayees")) : hPayCalc;
  const plafSSVal = num(fd.get("plafondSS"));
  const joursPresenceVal = numNullable(fd.get("joursPresence"));
  const baseSSVal = String(fd.get("baseSS") ?? "").trim() !== "" ? num(fd.get("baseSS")) : calculerBaseSS(brutVal, plafSSVal);
  const cotisPatVal = num(fd.get("cotisationsPatronales"));
  const coutSalVal = round2(brutVal + cotisPatVal);

  const item = {
    mois: fd.get("mois").trim(),
    nbHeures: nbHeuresVal,
    heuresTravaillees: hTravVal,
    heuresPayees: hPayVal,
    plafondSS: plafSSVal,
    ...(joursPresenceVal !== null ? { joursPresence: round2(joursPresenceVal) } : {}),
    baseSS: baseSSVal,
    nbTicketsRestaurant: nbTicketsVal,
    ...(joursCongesVal !== null && joursCongesVal > 0 ? { joursCongesPayes: round2(joursCongesVal) } : {}),
    ...(nbTicketsAttendusVal !== null ? { nbTicketsRestaurantAttendus: round2(nbTicketsAttendusVal) } : {}),
    partPatronaleMutuellePrevoyance: getPartPatCsgMois(brutVal, lignesCotis, true),
    heuresParTaux: heuresList,
    lignesBrut: lireLignesDepuisConteneur("moisLignesContainer"),
    lignesCotisations: lignesCotis,
    brut: brutVal,
    cotisationsPatronales: cotisPatVal,
    coutSalarial: coutSalVal,
    cotisations: num(fd.get("cotisations")),
    netSocial: num(fd.get("netSocial")),
    netImposable: num(fd.get("netImposable")),
    netAvantImpot: num(fd.get("netAvantImpot")),
    tauxPasPct: num(fd.get("tauxPasPct")),
    pas: num(fd.get("pas")),
    netPaye: num(fd.get("netPaye"))
  };
  if (!Array.isArray(docJson.mois)) docJson.mois = [];
  const idx = docJson.mois.findIndex((x) => x.mois === item.mois);
  if (idx >= 0) docJson.mois[idx] = item;
  else docJson.mois.push(item);
  rendrePageCourante();
  fermerPanneau("panelMois");
});
