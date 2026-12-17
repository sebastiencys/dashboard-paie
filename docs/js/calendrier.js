const nowCalInit = new Date();
let calAstYear = nowCalInit.getFullYear();
let calAstMonth = nowCalInit.getMonth();
let calSelectedDates = new Set();
let calSelectedLabels = new Map();
let astreinteMoisPaieVerrouille = false;
let calActiveMode = null;

function escapeHtmlCal(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function remplirChampsCalendrierConfig() {
  const regles = getReglesCalendrier();
  const mapFields = {
    cal_astreinteHeuresSemaine: regles.hSem,
    cal_astreinteHeuresFerieSemaine: regles.hFerie,
    cal_astreinteHeuresWeekend: regles.hWe,
    cal_recuperationHeuresJour: regles.hRecupJour
  };
  Object.entries(mapFields).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  });
  const descAstEl = document.getElementById("astreintesReglesDesc");
  if (descAstEl) {
    descAstEl.innerHTML = `Astreinte : <strong>${regles.hSem} h/j</strong> sem. (<strong>+${regles.hFerie} h</strong> férié, <strong>${regles.hWe} h/j</strong> WE) · Récupération par défaut : <strong>${regles.hRecupJour} h/j</strong>. Activez un bouton (<strong>Férié</strong>, <strong>Astreinte</strong>, <strong>Récupération</strong>) pour éditer les dates.`;
  }
}

function basculerConfigCalendrier() {
  const panel = document.getElementById("calConfigPanel");
  if (!panel) return;
  panel.classList.toggle("hidden");
  if (!panel.classList.contains("hidden")) {
    remplirChampsCalendrierConfig();
  }
}

function sauvegarderParamsCalendrier() {
  if (!docJson.calendrierConfig || typeof docJson.calendrierConfig !== "object") {
    docJson.calendrierConfig = {};
  }
  docJson.calendrierConfig.astreinteHeuresSemaine = num(document.getElementById("cal_astreinteHeuresSemaine")?.value);
  docJson.calendrierConfig.astreinteHeuresFerieSemaine = num(document.getElementById("cal_astreinteHeuresFerieSemaine")?.value);
  docJson.calendrierConfig.astreinteHeuresWeekend = num(document.getElementById("cal_astreinteHeuresWeekend")?.value);
  docJson.calendrierConfig.recuperationHeuresJour = num(document.getElementById("cal_recuperationHeuresJour")?.value);

  remplirChampsCalendrierConfig();
  rendreCalendrierAstreintes();
  majCalculAstreinteSelectionnee();
  rendreResumeRecupGlobalEtMois();
}

function basculerModeCalendrier(mode) {
  calActiveMode = (calActiveMode === mode) ? null : mode;
  majInterfaceModeCalendrier();
}

function majInterfaceModeCalendrier() {
  const btnFerie = document.getElementById("btnModeFerie");
  const btnAst = document.getElementById("btnModeAstreinte");
  const btnRecup = document.getElementById("btnModeRecup");
  const btnOff = document.getElementById("btnModeOff");
  const btnCp = document.getElementById("btnModeCp");
  const banner = document.getElementById("calModeHelperBanner");

  if (btnFerie) btnFerie.className = "cal-mode-btn" + (calActiveMode === "ferie" ? " active-ferie" : "");
  if (btnAst) btnAst.className = "cal-mode-btn" + (calActiveMode === "astreinte" ? " active-astreinte" : "");
  if (btnRecup) btnRecup.className = "cal-mode-btn" + (calActiveMode === "recup" ? " active-recup" : "");
  if (btnOff) btnOff.className = "cal-mode-btn" + (calActiveMode === "off" ? " active-off" : "");
  if (btnCp) btnCp.className = "cal-mode-btn" + (calActiveMode === "cp" ? " active-cp" : "");

  if (!banner) return;
  if (calActiveMode === "ferie") {
    banner.innerHTML = `🟨 <strong>Mode Férié actif</strong> : cliquez sur un jour pour le basculer en <em>Férié</em> ou <em>Non férié</em> (enregistré dans le JSON). Recliquez sur <strong>Férié</strong> pour quitter ce mode.`;
  } else if (calActiveMode === "astreinte") {
    banner.innerHTML = `🟦 <strong>Mode Astreinte actif</strong> : cliquez sur les jours pour sélectionner ou désélectionner vos astreintes. Recliquez sur <strong>Astreinte</strong> pour quitter ce mode.`;
  } else if (calActiveMode === "recup") {
    const hDef = getReglesCalendrier().hRecupJour;
    banner.innerHTML = `🔄 <strong>Mode Récupération actif</strong> (${fmt(hDef)} h/j) : 1<sup>er</sup> clic = <strong>Récup. acquise (+${fmt(hDef)} h)</strong> · 2<sup>e</sup> clic = <strong>Récup. prise (−${fmt(hDef)} h)</strong> · 3<sup>e</sup> clic = <strong>Désélectionner</strong>. Recliquez sur <strong>Récupération</strong> pour quitter.`;
  } else if (calActiveMode === "off") {
    banner.innerHTML = `🚫 <strong>Mode Jour off actif</strong> : cliquez sur un jour pour l'ajouter ou le retirer des <em>Jours off</em> (sans ticket restaurant). Recliquez sur <strong>Jour off</strong> pour quitter ce mode.`;
  } else if (calActiveMode === "cp") {
    banner.innerHTML = `🏖️ <strong>Mode Congés payés actif</strong> : cliquez sur un jour pour l'ajouter ou le retirer des <em>Congés payés</em> (sans ticket restaurant). Recliquez sur <strong>Congés payés</strong> pour quitter ce mode.`;
  } else {
    banner.innerHTML = `Aucun mode d'édition actif — cliquez sur <strong>Férié</strong>, <strong>Astreinte</strong>, <strong>Récupération</strong>, <strong>Jour off</strong> ou <strong>Congés payés</strong> ci-dessus pour interagir avec les dates.`;
  }
}

function basculerVisibiliteAstreintes() {
  const body = document.getElementById("astreintesBody");
  const btn = document.getElementById("btnToggleAstreintesBody");
  if (!body || !btn) return;
  const hidden = body.classList.toggle("hidden");
  btn.textContent = hidden ? "Afficher" : "Masquer";
}

function toggleJourFerie(isoStr) {
  if (!docJson.joursFeriesCustom || typeof docJson.joursFeriesCustom !== "object") {
    docJson.joursFeriesCustom = {};
  }
  const annee = Number.parseInt(isoStr.slice(0, 4), 10);
  const legalLabel = Number.isFinite(annee) ? (getJoursFeriesFranceMap(annee).get(isoStr) || null) : null;
  const actuel = estJourFerie(isoStr);

  if (actuel) {
    // Était férié -> devient non férié : si légalement férié, on stocke false ; sinon on supprime la surcharge
    if (legalLabel) {
      docJson.joursFeriesCustom[isoStr] = false;
    } else {
      delete docJson.joursFeriesCustom[isoStr];
    }
  } else {
    // N'était pas férié -> devient férié : si légalement férié (masqué), on supprime la surcharge ; sinon on stocke "Férié"
    if (legalLabel) {
      delete docJson.joursFeriesCustom[isoStr];
    } else {
      docJson.joursFeriesCustom[isoStr] = "Férié";
    }
  }
  rendreCalendrierAstreintes();
  majCalculAstreinteSelectionnee();
  rendreBilanFeriesRecup();
}

function toggleJourOff(isoStr) {
  const map = getJoursOffMap();
  if (map[isoStr]) {
    delete map[isoStr];
  } else {
    map[isoStr] = true;
  }
  rendreCalendrierAstreintes();
}

function toggleJourCongePaye(isoStr) {
  const map = getJoursCongesPayesMap();
  if (map[isoStr]) {
    delete map[isoStr];
  } else {
    map[isoStr] = true;
  }
  rendreCalendrierAstreintes();
}

function cyclerRecuperationDate(isoStr) {
  const recups = getRecuperationsMap();
  const courant = getRecuperationPourDate(isoStr);
  const hDef = getReglesCalendrier().hRecupJour;

  if (!courant) {
    // 1er clic : Récupération acquise
    recups[isoStr] = { type: "acquise", heures: round2(hDef) };
  } else if (courant.type === "acquise") {
    // 2e clic : Récupération prise (conserve le nombre d'heures et le libellé saisis)
    const next = { type: "prise", heures: courant.heures };
    if (courant.libelle) next.libelle = courant.libelle;
    recups[isoStr] = next;
  } else {
    // 3e clic : Désélection
    delete recups[isoStr];
  }
  rendreCalendrierAstreintes();
  rendreResumeRecupGlobalEtMois();
}

function modifierHeuresRecuperationDate(isoStr, nouvellesHeuresRaw = null) {
  const recups = getRecuperationsMap();
  const courant = getRecuperationPourDate(isoStr);
  if (!courant) return;

  let val = nouvellesHeuresRaw;
  if (val === null) {
    const saisie = prompt(
      `Nombre d'heures de récupération (${courant.type === "acquise" ? "acquise" : "prise"}) pour le ${isoStr} :`,
      String(courant.heures)
    );
    if (saisie === null) return;
    val = saisie;
  }
  const parsed = Number.parseFloat(String(val).replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) {
    alert("Veuillez saisir un nombre d'heures valide (≥ 0).");
    return;
  }
  const next = { type: courant.type, heures: round2(parsed) };
  if (courant.libelle) next.libelle = courant.libelle;
  recups[isoStr] = next;
  rendreCalendrierAstreintes();
  rendreResumeRecupGlobalEtMois();
}

function modifierLibelleRecuperationDate(isoStr, nouveauLibelle) {
  const recups = getRecuperationsMap();
  const courant = getRecuperationPourDate(isoStr);
  if (!courant) return;
  const lib = String(nouveauLibelle || "").trim();
  const next = { type: courant.type, heures: courant.heures };
  if (lib) next.libelle = lib;
  recups[isoStr] = next;
  rendreCalendrierAstreintes();
  rendreResumeRecupGlobalEtMois();
}

function supprimerRecuperationDate(isoStr) {
  const recups = getRecuperationsMap();
  delete recups[isoStr];
  rendreCalendrierAstreintes();
  rendreResumeRecupGlobalEtMois();
}

function rendreResumeRecupGlobalEtMois() {
  if (typeof rendreBilanFeriesRecup === "function") {
    rendreBilanFeriesRecup();
  }
  const recups = getRecuperationsMap();
  const dates = Object.keys(recups).sort();

  let totalAcquises = 0;
  let totalPrises = 0;
  let moisAcquises = 0;
  let moisPrises = 0;

  const prefixMoisCal = `${calAstYear}-${String(calAstMonth + 1).padStart(2, "0")}`;
  const entriesMoisCal = [];

  dates.forEach((iso) => {
    const item = getRecuperationPourDate(iso);
    if (!item) return;
    if (item.type === "acquise") {
      totalAcquises += item.heures;
      if (iso.startsWith(prefixMoisCal)) moisAcquises += item.heures;
    } else if (item.type === "prise") {
      totalPrises += item.heures;
      if (iso.startsWith(prefixMoisCal)) moisPrises += item.heures;
    }
    if (iso.startsWith(prefixMoisCal)) {
      entriesMoisCal.push({ iso, ...item });
    }
  });

  totalAcquises = round2(totalAcquises);
  totalPrises = round2(totalPrises);
  moisAcquises = round2(moisAcquises);
  moisPrises = round2(moisPrises);
  const soldeGlobal = round2(totalAcquises - totalPrises);

  const pillGlobal = document.getElementById("recupSoldeGlobalPill");
  if (pillGlobal) {
    pillGlobal.className = soldeGlobal >= 0 ? "ref-pill active" : "ref-pill inactive";
    pillGlobal.textContent = `Récup. solde : ${soldeGlobal >= 0 ? "+" : ""}${fmt(soldeGlobal)} h (+${fmt(totalAcquises)} h / −${fmt(totalPrises)} h)`;
  }

  const badgeMois = document.getElementById("recupMoisBadge");
  if (badgeMois) {
    badgeMois.textContent = `${prefixMoisCal} : +${fmt(moisAcquises)} h / −${fmt(moisPrises)} h`;
  }

  const listeBox = document.getElementById("recupListeMois");
  if (!listeBox) return;

  if (!entriesMoisCal.length) {
    listeBox.innerHTML = `<span class="small">Aucune récupération enregistrée sur ${prefixMoisCal}.</span>`;
    return;
  }

  listeBox.innerHTML = "";
  entriesMoisCal.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "astreinte-item-card";
    row.style.padding = "6px 9px";

    const isAcq = entry.type === "acquise";
    const tagHtml = isAcq
      ? `<span class="cal-recup-tag acquise">+ Acquise</span>`
      : `<span class="cal-recup-tag prise">− Prise</span>`;

    const left = document.createElement("div");
    left.style.display = "flex";
    left.style.alignItems = "center";
    left.style.gap = "8px";
    left.style.flex = "1";
    left.style.minWidth = "0";
    left.innerHTML = `<strong style="font-size:12px; white-space:nowrap;">${entry.iso}</strong> ${tagHtml}`;

    const inpLib = document.createElement("input");
    inpLib.type = "text";
    inpLib.value = entry.libelle || "";
    inpLib.placeholder = "Libellé (optionnel)";
    inpLib.title = "Libellé optionnel pour cette récupération";
    inpLib.style.flex = "1";
    inpLib.style.minWidth = "110px";
    inpLib.style.padding = "3px 6px";
    inpLib.style.fontSize = "12px";
    inpLib.style.textAlign = "left";
    inpLib.onchange = () => modifierLibelleRecuperationDate(entry.iso, inpLib.value);
    left.appendChild(inpLib);

    const right = document.createElement("div");
    right.style.display = "flex";
    right.style.alignItems = "center";
    right.style.gap = "6px";

    const inpH = document.createElement("input");
    inpH.type = "number";
    inpH.step = "0.25";
    inpH.min = "0";
    inpH.value = entry.heures;
    inpH.style.width = "72px";
    inpH.style.padding = "3px 6px";
    inpH.style.fontSize = "12px";
    inpH.title = "Modifier le nombre d'heures de récupération pour cette date";
    inpH.onchange = () => modifierHeuresRecuperationDate(entry.iso, inpH.value);

    const unitSpan = document.createElement("span");
    unitSpan.className = "small";
    unitSpan.textContent = "h";

    const btnSup = document.createElement("button");
    btnSup.type = "button";
    btnSup.className = "del-btn";
    btnSup.style.padding = "2px 7px";
    btnSup.textContent = "×";
    btnSup.title = "Supprimer cette récupération";
    btnSup.onclick = () => supprimerRecuperationDate(entry.iso);

    right.appendChild(inpH);
    right.appendChild(unitSpan);
    right.appendChild(btnSup);
    row.appendChild(left);
    row.appendChild(right);
    listeBox.appendChild(row);
  });
}

function changerMoisCalendrierAstreinte(delta) {
  calAstMonth += delta;
  if (calAstMonth < 0) {
    calAstMonth = 11;
    calAstYear -= 1;
  } else if (calAstMonth > 11) {
    calAstMonth = 0;
    calAstYear += 1;
  }
  const qj = document.getElementById("calQuickJump");
  if (qj && !qj.classList.contains("hidden")) {
    calQuickJumpYear = calAstYear;
    rendreSelecteurMoisCalendrier();
  }
  rendreCalendrierAstreintes();
  rendreResumeRecupGlobalEtMois();
}

let calQuickJumpYear = nowCalInit.getFullYear();

function basculerSelecteurMoisCalendrier() {
  const box = document.getElementById("calQuickJump");
  if (!box) return;
  const isHidden = box.classList.toggle("hidden");
  if (!isHidden) {
    calQuickJumpYear = calAstYear;
    rendreSelecteurMoisCalendrier();
  }
}

function changerAnneeSelecteurMois(delta) {
  calQuickJumpYear += delta;
  rendreSelecteurMoisCalendrier();
}

function allerAuMoisCalendrier(year, monthIndex) {
  calAstYear = year;
  calAstMonth = monthIndex;
  const box = document.getElementById("calQuickJump");
  if (box) box.classList.add("hidden");
  rendreCalendrierAstreintes();
  rendreResumeRecupGlobalEtMois();
}

function rendreSelecteurMoisCalendrier() {
  const box = document.getElementById("calQuickJump");
  if (!box) return;
  const moisCourts = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Aoû", "Sep", "Oct", "Nov", "Déc"];

  box.innerHTML = `
    <div class="cal-quick-jump-header">
      <div class="bar" style="gap:6px;">
        <button type="button" class="ghost" style="padding:3px 8px;" onclick="changerAnneeSelecteurMois(-1)" title="Année précédente">◀</button>
        <strong style="min-width:52px; text-align:center; font-size:13px;">${calQuickJumpYear}</strong>
        <button type="button" class="ghost" style="padding:3px 8px;" onclick="changerAnneeSelecteurMois(1)" title="Année suivante">▶</button>
      </div>
      <button type="button" class="ghost" style="padding:3px 8px; font-size:11.5px;" onclick="basculerSelecteurMoisCalendrier()">Fermer ✕</button>
    </div>
    <div class="cal-quick-jump-grid">
      ${moisCourts.map((nom, idx) => {
        const isActive = calQuickJumpYear === calAstYear && idx === calAstMonth;
        return `<button type="button" class="${isActive ? "active-month" : "ghost"}" style="padding:6px 4px; font-size:12px;" onclick="allerAuMoisCalendrier(${calQuickJumpYear}, ${idx})">${nom}</button>`;
      }).join("")}
    </div>
  `;
}

function chargerDatesAstreintesPourMoisPaie(moisPaie, naviguerCalendrier = false) {
  calSelectedDates.clear();
  calSelectedLabels.clear();
  const astMois = (Array.isArray(docJson.astreintes) ? docJson.astreintes : [])
    .filter((a) => a.moisPaie === moisPaie);
  astMois.forEach((a) => {
    (Array.isArray(a.dates) ? a.dates : []).forEach((d) => calSelectedDates.add(d));
    if (a.libellesParJour && typeof a.libellesParJour === "object") {
      Object.entries(a.libellesParJour).forEach(([d, lib]) => {
        if (typeof lib === "string" && lib.trim()) {
          calSelectedLabels.set(d, lib.trim());
        }
      });
    }
  });

  if (naviguerCalendrier) {
    const datesTriees = [...calSelectedDates].sort();
    const cibleIso = datesTriees.length > 0 ? datesTriees[0] : (moisPaie ? `${moisPaie}-01` : null);
    if (cibleIso && /^\d{4}-\d{2}/.test(cibleIso)) {
      calAstYear = Number.parseInt(cibleIso.slice(0, 4), 10);
      calAstMonth = Number.parseInt(cibleIso.slice(5, 7), 10) - 1;
    }
  }

  rendreCalendrierAstreintes();
  majCalculAstreinteSelectionnee();
  rendreResumeRecupGlobalEtMois();
}

function effacerSelectionCalendrier() {
  calSelectedDates.clear();
  calSelectedLabels.clear();
  astreinteMoisPaieVerrouille = false;
  rendreCalendrierAstreintes();
  majCalculAstreinteSelectionnee();
}

function ouvrirCalendrierAstreintes() {
  const panel = document.getElementById("panelAstreintes");
  const body = document.getElementById("astreintesBody");
  const btn = document.getElementById("btnToggleAstreintesBody");
  if (panel) panel.classList.remove("hidden");
  if (body && body.classList.contains("hidden")) {
    body.classList.remove("hidden");
    if (btn) btn.textContent = "Masquer";
  }
  if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function selectionnerMoisPaieAstreinte(moisPaie) {
  const body = document.getElementById("astreintesBody");
  const btn = document.getElementById("btnToggleAstreintesBody");
  if (body && body.classList.contains("hidden")) {
    body.classList.remove("hidden");
    if (btn) btn.textContent = "Masquer";
  }
  const sel = document.getElementById("astreinteMoisPaie");
  if (sel) {
    if (![...sel.options].some((o) => o.value === moisPaie)) {
      const opt = document.createElement("option");
      opt.value = moisPaie;
      opt.textContent = moisPaie;
      sel.appendChild(opt);
    }
    sel.value = moisPaie;
  }
  astreinteMoisPaieVerrouille = true;
  chargerDatesAstreintesPourMoisPaie(moisPaie, true);
  rendreComparaisonAstreintesMois();
  rendreResumeGlobalAstreintes();
}

function rendreResumeGlobalAstreintes() {
  if (typeof rendreBilanFeriesRecup === "function") {
    rendreBilanFeriesRecup();
  }
  const pill = document.getElementById("astreintesGlobalStatusPill");
  const bar = document.getElementById("astreintesResumeGlobalBar");
  if (!pill || !bar) return;

  const moisSet = new Set();
  (Array.isArray(docJson.mois) ? docJson.mois : []).forEach((m) => {
    if (m?.mois) moisSet.add(String(m.mois).trim());
  });
  (Array.isArray(docJson.astreintes) ? docJson.astreintes : []).forEach((a) => {
    if (a?.moisPaie) moisSet.add(String(a.moisPaie).trim());
  });

  const listeMois = [...moisSet].filter(Boolean).sort();
  if (!listeMois.length) {
    pill.className = "badge";
    pill.textContent = "Aucun mois enregistré";
    bar.innerHTML = `<span class="small">Importez un fichier JSON ou ajoutez un mois pour voir le contrôle global des astreintes.</span>`;
    return;
  }

  const syntheses = listeMois.map((m) => getSyntheseAstreintesPourMois(m));
  const moisOk = syntheses.filter((s) => s.statut === "ok");
  const moisErreur = syntheses.filter((s) => s.statut === "erreur");
  const moisAvenir = syntheses.filter((s) => s.statut === "avenir" && (s.nbDates > 0 || s.totalCal > 0));

  if (moisErreur.length === 0) {
    pill.className = "ref-pill active";
    pill.textContent = `✓ Aucune erreur (${moisOk.length} mois conforme${moisOk.length > 1 ? "s" : ""})`;
  } else {
    pill.className = "ref-pill inactive";
    pill.textContent = `⚠️ ${moisErreur.length} mois en écart · ✓ ${moisOk.length} conforme${moisOk.length > 1 ? "s" : ""}`;
  }

  const moisActif = document.getElementById("astreinteMoisPaie")?.value || "";
  const visibles = syntheses.filter((s) => s.statut === "erreur" || (s.statut === "avenir" && (s.nbDates > 0 || s.totalCal > 0)));

  const chipsHtml = visibles.map((s) => {
    const isSelected = s.moisPaie === moisActif;
    let bg = "var(--bg-card)";
    let border = "var(--border-card)";
    let color = "var(--text-main)";
    let icon = "🕒";
    let detail = `${s.nbDates} j · ${fmt(s.totalCal)} h (à venir)`;

    if (s.statut === "erreur") {
      bg = "var(--diff-bg)";
      border = "#ef4444";
      color = "var(--diff-text)";
      icon = "⚠️";
      detail = `Cal. ${fmt(s.totalCal)} h (${s.nbDates} j) vs Bul. ${fmt(s.heuresBulletin)} h (${s.ecart >= 0 ? "+" : ""}${fmt(s.ecart)} h)`;
    }

    return `<button type="button" onclick="selectionnerMoisPaieAstreinte('${s.moisPaie}')" title="Cliquer pour ouvrir ${s.moisPaie} dans le calendrier" style="background:${bg}; color:${color}; border:${isSelected ? "2px" : "1px"} solid ${border}; border-radius:999px; padding:4px 10px; font-size:11.5px; font-weight:700; display:inline-flex; align-items:center; gap:5px;">
      <span>${icon} ${s.moisPaie}</span>
      <span style="font-weight:500; opacity:0.9;">(${detail})</span>
    </button>`;
  }).join("");

  const infoMasques = moisOk.length > 0
    ? `<span class="small" style="margin-left:auto;">✓ ${moisOk.length} mois conforme${moisOk.length > 1 ? "s" : ""} masqué${moisOk.length > 1 ? "s" : ""}</span>`
    : "";

  if (moisErreur.length > 0) {
    bar.innerHTML = `<span class="small" style="font-weight:700; color:var(--diff-text); margin-right:4px;">Écarts détectés :</span>` + chipsHtml;
  } else if (moisAvenir.length > 0) {
    bar.innerHTML = `<span class="small" style="font-weight:700; color:var(--ok-text); margin-right:4px;">✓ Aucun écart · À venir :</span>` + chipsHtml + infoMasques;
  } else {
    bar.innerHTML = `<span class="small" style="font-weight:700; color:var(--ok-text);">✓ Tous les mois contrôlés (${moisOk.length}) sont conformes.</span>`;
  }
}

function majSelecteurMoisPaieAstreinte() {
  const sel = document.getElementById("astreinteMoisPaie");
  if (!sel) return;
  const prev = sel.value;

  const moisSet = new Set();
  (Array.isArray(docJson.mois) ? docJson.mois : []).forEach((m) => {
    if (m?.mois) moisSet.add(String(m.mois).trim());
  });
  (Array.isArray(docJson.astreintes) ? docJson.astreintes : []).forEach((a) => {
    if (a?.moisPaie) moisSet.add(String(a.moisPaie).trim());
  });

  const calIsoMois = `${calAstYear}-${String(calAstMonth + 1).padStart(2, "0")}`;
  moisSet.add(calIsoMois);
  const suiv = moisSuivant(calIsoMois);
  if (suiv) moisSet.add(suiv);

  const moisBulletins = (Array.isArray(docJson.mois) ? docJson.mois : [])
    .map((m) => String(m?.mois || "").trim())
    .filter((m) => /^\d{4}-\d{2}$/.test(m))
    .sort();
  if (moisBulletins.length > 0) {
    const apresDernier = moisSuivant(moisBulletins[moisBulletins.length - 1]);
    if (apresDernier) moisSet.add(apresDernier);
  }

  const liste = [...moisSet].filter(Boolean).sort();
  sel.innerHTML = liste.map((m) => {
    const s = getSyntheseAstreintesPourMois(m);
    const infoDates = `${s.nbDates} date${s.nbDates > 1 ? "s" : ""} · ${fmt(s.totalCal)} h`;
    let etatTxt = "à venir";
    if (s.statut === "ok") {
      etatTxt = "✓ OK";
    } else if (s.statut === "erreur") {
      etatTxt = `⚠️ écart ${s.ecart >= 0 ? "+" : ""}${fmt(s.ecart)} h`;
    }
    return `<option value="${m}">${m} — ${infoDates} (${etatTxt})</option>`;
  }).join("");

  if (prev && liste.includes(prev)) {
    sel.value = prev;
  } else if (liste.includes(calIsoMois)) {
    sel.value = calIsoMois;
  }

  sel.onchange = () => {
    astreinteMoisPaieVerrouille = true;
    chargerDatesAstreintesPourMoisPaie(sel.value, true);
    rendreComparaisonAstreintesMois();
    rendreResumeGlobalAstreintes();
  };
}

function majCalculAstreinteSelectionnee() {
  const dates = [...calSelectedDates].sort();
  const inpHeures = document.getElementById("astreinteHeuresCalc");
  const detailBox = document.getElementById("astreinteDetailCalcul");
  const labelsBox = document.getElementById("astreinteJoursLabels");
  if (!inpHeures || !detailBox) return;

  if (!dates.length) {
    inpHeures.value = 0;
    detailBox.innerHTML = "Sélectionnez un ou plusieurs jours d'astreinte sur le calendrier à gauche.";
    if (labelsBox) labelsBox.innerHTML = "";
    return;
  }

  const res = calculerHeuresPourDatesAstreinte(dates);
  inpHeures.value = res.heures;
  detailBox.innerHTML = `
    <strong>Total calculé : ${fmt(res.heures)} h</strong> (${dates.length} jour(s))<br/>
    ${res.lignesDetail.map((l) => `• ${l}`).join("<br/>")}
  `;

  if (labelsBox) {
    labelsBox.innerHTML = "";
    dates.forEach((iso) => {
      const row = document.createElement("div");
      row.style.display = "flex";
      row.style.alignItems = "center";
      row.style.gap = "8px";

      const lblDate = document.createElement("strong");
      lblDate.style.fontSize = "12px";
      lblDate.style.minWidth = "82px";
      lblDate.textContent = iso;

      const inp = document.createElement("input");
      inp.type = "text";
      inp.value = calSelectedLabels.get(iso) || "";
      inp.placeholder = "Libellé optionnel pour ce jour...";
      inp.style.flex = "1";
      inp.style.padding = "4px 7px";
      inp.style.fontSize = "12px";
      inp.style.textAlign = "left";
      inp.oninput = () => {
        const val = inp.value.trim();
        if (val) calSelectedLabels.set(iso, inp.value);
        else calSelectedLabels.delete(iso);
      };
      inp.onchange = () => {
        const val = inp.value.trim();
        if (val) calSelectedLabels.set(iso, val);
        else calSelectedLabels.delete(iso);
      };

      row.appendChild(lblDate);
      row.appendChild(inp);
      labelsBox.appendChild(row);
    });
  }

  const sel = document.getElementById("astreinteMoisPaie");
  if (sel && !astreinteMoisPaieVerrouille) {
    const dernierJour = dates[dates.length - 1];
    const moisSuggere = dernierJour.slice(0, 7);
    if (![...sel.options].some((o) => o.value === moisSuggere)) {
      const opt = document.createElement("option");
      opt.value = moisSuggere;
      opt.textContent = `${moisSuggere} (à venir)`;
      sel.appendChild(opt);
    }
    sel.value = moisSuggere;
    rendreComparaisonAstreintesMois();
  }
}

function enregistrerAstreinteSelectionnee() {
  const dates = [...calSelectedDates].sort();
  const moisPaie = document.getElementById("astreinteMoisPaie")?.value || (dates.length ? dates[dates.length - 1].slice(0, 7) : "");
  if (!moisPaie) return;

  if (!Array.isArray(docJson.astreintes)) docJson.astreintes = [];
  const existantsMois = docJson.astreintes.filter((a) => a.moisPaie === moisPaie);

  if (!dates.length) {
    if (existantsMois.length > 0) {
      if (!confirm(`Aucune date n'est sélectionnée : voulez-vous retirer toutes les astreintes rattachées à ${moisPaie} ?`)) {
        return;
      }
      docJson.astreintes = docJson.astreintes.filter((a) => a.moisPaie !== moisPaie);
      majSelecteurMoisPaieAstreinte();
      rendreCalendrierAstreintes();
      majCalculAstreinteSelectionnee();
      rendreComparaisonAstreintesMois();
      rendreResumeGlobalAstreintes();
    } else {
      alert("Veuillez d'abord sélectionner au moins un jour d'astreinte sur le calendrier.");
    }
    return;
  }

  const heures = num(document.getElementById("astreinteHeuresCalc")?.value);
  const res = calculerHeuresPourDatesAstreinte(dates);
  const libelle = `Astreintes ${moisPaie} (${res.resumeCourt})`;

  const libellesParJour = {};
  dates.forEach((d) => {
    const val = String(calSelectedLabels.get(d) || "").trim();
    if (val) libellesParJour[d] = val;
  });

  docJson.astreintes = docJson.astreintes.filter((a) => a.moisPaie !== moisPaie);
  const entryAst = {
    id: "ast_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
    moisPaie,
    dates,
    heures: round2(heures),
    libelle
  };
  if (Object.keys(libellesParJour).length > 0) {
    entryAst.libellesParJour = libellesParJour;
  }
  docJson.astreintes.push(entryAst);

  majSelecteurMoisPaieAstreinte();
  rendreCalendrierAstreintes();
  majCalculAstreinteSelectionnee();
  rendreComparaisonAstreintesMois();
  rendreResumeGlobalAstreintes();
}

function supprimerAstreinte(id) {
  if (!Array.isArray(docJson.astreintes)) return;
  const cible = docJson.astreintes.find((a) => a.id === id);
  docJson.astreintes = docJson.astreintes.filter((a) => a.id !== id);
  const moisCourant = document.getElementById("astreinteMoisPaie")?.value;
  if (cible && cible.moisPaie === moisCourant) {
    chargerDatesAstreintesPourMoisPaie(moisCourant, false);
  } else {
    rendreCalendrierAstreintes();
  }
  majSelecteurMoisPaieAstreinte();
  rendreComparaisonAstreintesMois();
  rendreResumeGlobalAstreintes();
}

function appliquerHeuresAstreintesAuMois(moisPaie, totalHeuresAst) {
  if (!Array.isArray(docJson.mois)) docJson.mois = [];
  let row = docJson.mois.find((m) => m.mois === moisPaie);
  const mRef = getMetriquesRef();
  if (!row) {
    alert(`Le mois ${moisPaie} n'existe pas encore dans le tableau de bord. Ouverture du formulaire de création avec ${fmt(totalHeuresAst)} h d'astreinte préremplies.`);
    preparerNouveauMois();
    const f = document.getElementById("moisForm");
    f.elements.mois.value = moisPaie;
    const hCourant = lireHeuresMoisDepuisConteneur();
    const idxAst = hCourant.findIndex((x) => x.libelle.toLowerCase().includes("astreinte"));
    if (idxAst >= 0) {
      hCourant[idxAst].heures = round2(totalHeuresAst);
      hCourant[idxAst].favori = true;
    } else {
      hCourant.push({ libelle: "Astreintes", heures: round2(totalHeuresAst), favori: true });
    }
    rendreEditeurHeuresMois(hCourant, mRef ? mRef.tauxHoraires : []);
    calculerMoisDepuisComposantes();
    const panel = document.getElementById("panelMois");
    panel.classList.remove("hidden");
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (!Array.isArray(row.heuresParTaux)) row.heuresParTaux = [];
  const idxAst = row.heuresParTaux.findIndex((x) => String(x?.libelle || "").toLowerCase().includes("astreinte"));
  if (idxAst >= 0) {
    row.heuresParTaux[idxAst].heures = round2(totalHeuresAst);
    row.heuresParTaux[idxAst].favori = true;
  } else {
    const libRefAst = mRef?.tauxHoraires?.find((t) => t.libelle.toLowerCase().includes("astreinte"))?.libelle || "Astreintes";
    row.heuresParTaux.push({ libelle: libRefAst, heures: round2(totalHeuresAst), favori: true });
  }
  chargerMoisPourEdition(row);
  calculerMoisDepuisComposantes();
}

function rendreComparaisonAstreintesMois() {
  const moisPaie = document.getElementById("astreinteMoisPaie")?.value;
  const badge = document.getElementById("astreinteComparaisonBadge");
  const compDetail = document.getElementById("astreinteComparaisonDetail");
  const listeBox = document.getElementById("astreintesListeMois");
  if (!moisPaie || !badge || !compDetail || !listeBox) return;

  const astMois = (Array.isArray(docJson.astreintes) ? docJson.astreintes : [])
    .filter((a) => a.moisPaie === moisPaie);
  const totalCal = round2(astMois.reduce((acc, a) => acc + num(a.heures), 0));
  const { trouveBulletin, heuresBulletin, libellesTrouves } = getHeuresAstreinteBulletinMois(moisPaie);

  if (!trouveBulletin) {
    badge.className = "badge";
    badge.textContent = `Calendrier : ${fmt(totalCal)} h · Bulletin non saisi`;
    compDetail.innerHTML = `Aucun bulletin enregistré pour <strong>${moisPaie}</strong>. Total d'astreintes rattachées : <strong>${fmt(totalCal)} h</strong>.` +
      (totalCal > 0 ? ` <button type="button" class="edit-btn" style="margin-left:6px;" onclick="appliquerHeuresAstreintesAuMois('${moisPaie}', ${totalCal})">Créer le mois avec ${fmt(totalCal)} h</button>` : "");
  } else {
    const ecart = round2(totalCal - heuresBulletin);
    if (Math.abs(ecart) < 0.01) {
      badge.className = "ref-pill active";
      badge.textContent = `✓ Correspondance exacte (${fmt(totalCal)} h)`;
    } else {
      badge.className = "ref-pill inactive";
      badge.textContent = `⚠️ Écart : ${ecart >= 0 ? "+" : ""}${fmt(ecart)} h`;
    }
    const detailBulTxt = libellesTrouves.length ? libellesTrouves.join(", ") : "0,00 h sur le bulletin";
    compDetail.innerHTML = `
      Calendrier (${moisPaie}) : <strong>${fmt(totalCal)} h</strong> · Bulletin payé : <strong>${fmt(heuresBulletin)} h</strong> (${detailBulTxt})
      ${Math.abs(ecart) >= 0.01 ? `<br/><button type="button" class="edit-btn" style="margin-top:5px;" onclick="appliquerHeuresAstreintesAuMois('${moisPaie}', ${totalCal})">Reporter ${fmt(totalCal)} h dans le bulletin ${moisPaie}</button>` : ""}
    `;
  }

  if (!astMois.length) {
    listeBox.innerHTML = `<span class="small">Aucune astreinte rattachée à ${moisPaie}.</span>`;
    return;
  }

  listeBox.innerHTML = "";
  astMois.forEach((ast) => {
    const item = document.createElement("div");
    item.className = "astreinte-item-card";
    const libMap = ast.libellesParJour && typeof ast.libellesParJour === "object" ? ast.libellesParJour : {};
    const datesStr = Array.isArray(ast.dates)
      ? ast.dates.map((d) => (libMap[d] ? `${d} (${escapeHtmlCal(libMap[d])})` : d)).join(", ")
      : "";
    item.innerHTML = `
      <div>
        <div style="font-size:12.5px; font-weight:700;">${escapeHtmlCal(ast.libelle)} — <span style="color:var(--accent-title);">${fmt(ast.heures)} h</span></div>
        <div class="small">Jours : ${datesStr}</div>
      </div>
      <button type="button" class="del-btn" onclick="supprimerAstreinte('${ast.id}')">Supprimer</button>
    `;
    listeBox.appendChild(item);
  });
}

function rendreCalendrierAstreintes() {
  const grid = document.getElementById("calGridAstreintes");
  const titre = document.getElementById("calTitreMois");
  if (!grid || !titre) return;

  majInterfaceModeCalendrier();

  const nomsMois = [
    "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
    "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
  ];
  titre.textContent = `${nomsMois[calAstMonth]} ${calAstYear} ▾`;

  const savedDatesMap = new Map();
  const savedDayLabelsMap = new Map();
  (Array.isArray(docJson.astreintes) ? docJson.astreintes : []).forEach((a) => {
    const libMap = a.libellesParJour && typeof a.libellesParJour === "object" ? a.libellesParJour : {};
    (a.dates || []).forEach((d) => {
      savedDatesMap.set(d, a.moisPaie);
      if (typeof libMap[d] === "string" && libMap[d].trim()) {
        savedDayLabelsMap.set(d, libMap[d].trim());
      }
    });
  });

  grid.innerHTML = "";
  ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].forEach((j) => {
    const dowEl = document.createElement("div");
    dowEl.className = "cal-dow";
    dowEl.textContent = j;
    grid.appendChild(dowEl);
  });

  const firstDay = new Date(Date.UTC(calAstYear, calAstMonth, 1));
  const startOffset = (firstDay.getUTCDay() + 6) % 7; // Lundi = 0
  const daysInMonth = new Date(Date.UTC(calAstYear, calAstMonth + 1, 0)).getUTCDate();

  for (let i = 0; i < startOffset; i++) {
    const empty = document.createElement("div");
    empty.className = "cal-day empty";
    grid.appendChild(empty);
  }

  const { hSem, hFerie, hWe } = getReglesCalendrier();

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${calAstYear}-${String(calAstMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dow = getDayOfWeekMon0(iso);
    const ferie = estJourFerie(iso);
    const isSelected = calSelectedDates.has(iso);
    const savedMois = savedDatesMap.get(iso);
    const savedAstLabel = savedDayLabelsMap.get(iso) || "";
    const recup = getRecuperationPourDate(iso);
    const isOff = estJourOff(iso);
    const isCp = estJourCongePaye(iso);

    const cell = document.createElement("div");
    cell.className = "cal-day";
    if (dow >= 5) cell.classList.add("weekend");
    if (ferie) cell.classList.add("ferie");
    if (isSelected) cell.classList.add("selected");
    if (savedMois) cell.classList.add("saved-astreinte");
    if (recup) cell.classList.add(recup.type === "acquise" ? "recup-acquise" : "recup-prise");

    let hintHrs = "";
    if (dow <= 3) {
      hintHrs = ferie ? `${round2(hSem + hFerie)}h (${hSem}+${hFerie})` : `${hSem}h`;
    } else if (dow === 4) {
      hintHrs = ferie ? `${round2(hSem + hFerie)}h / WE` : `${hSem}h / WE`;
    } else {
      hintHrs = dow === 5 ? `Sam (${hWe}h)` : `Dim (${hWe}h)`;
    }

    cell.title = [
      iso,
      ferie ? `Jour férié : ${ferie}` : null,
      isOff ? "Jour off (sans ticket restaurant)" : null,
      isCp ? "Congé payé (sans ticket restaurant)" : null,
      savedMois ? `Astreinte enregistrée (paie ${savedMois})${savedAstLabel ? ` : ${savedAstLabel}` : ""}` : null,
      recup ? `Récupération ${recup.type} : ${fmt(recup.heures)} h${recup.libelle ? ` (${recup.libelle})` : ""}` : null,
      calActiveMode === "ferie" ? "Clic : basculer jour férié" :
      calActiveMode === "astreinte" ? "Clic : sélectionner/désélectionner astreinte" :
      calActiveMode === "recup" ? "Clic : cycle Récup. acquise → Récup. prise → Désélection" :
      calActiveMode === "off" ? "Clic : ajouter/retirer Jour off" :
      calActiveMode === "cp" ? "Clic : ajouter/retirer Congé payé" :
      "Activez un bouton Férié, Astreinte, Récupération, Jour off ou Congés payés pour éditer"
    ].filter(Boolean).join(" — ");

    const topDiv = document.createElement("div");
    topDiv.className = "cal-day-top";
    topDiv.innerHTML = `
      <span>${day}</span>
      ${ferie ? `<span class="cal-ferie-tag" title="${ferie}">Férié</span>` : (savedMois ? `<span class="small" style="font-size:9.5px;">✓</span>` : "")}
    `;
    cell.appendChild(topDiv);

    if (recup) {
      const recTag = document.createElement("span");
      recTag.className = `cal-recup-tag ${recup.type}`;
      recTag.textContent = `${recup.type === "acquise" ? "+" : "−"}${fmt(recup.heures)}h réc.`;
      recTag.title = "Cliquer pour modifier manuellement le nombre d'heures de récupération de cette date";
      recTag.onclick = (e) => {
        e.stopPropagation();
        modifierHeuresRecuperationDate(iso);
      };
      cell.appendChild(recTag);
    }

    if (isOff) {
      const offTag = document.createElement("span");
      offTag.className = "cal-off-tag";
      offTag.textContent = "🚫 Off";
      offTag.title = "Jour off (sans ticket restaurant) — cliquer pour retirer";
      offTag.onclick = (e) => {
        e.stopPropagation();
        toggleJourOff(iso);
      };
      cell.appendChild(offTag);
    }

    if (isCp) {
      const cpTag = document.createElement("span");
      cpTag.className = "cal-cp-tag";
      cpTag.textContent = "🏖️ CP";
      cpTag.title = "Congé payé (sans ticket restaurant) — cliquer pour retirer";
      cpTag.onclick = (e) => {
        e.stopPropagation();
        toggleJourCongePaye(iso);
      };
      cell.appendChild(cpTag);
    }

    const hrsDiv = document.createElement("div");
    hrsDiv.className = "cal-day-hrs";
    hrsDiv.textContent = hintHrs;
    cell.appendChild(hrsDiv);

    cell.onclick = () => {
      if (calActiveMode === "ferie") {
        toggleJourFerie(iso);
        return;
      }
      if (calActiveMode === "astreinte") {
        if (calSelectedDates.has(iso)) {
          calSelectedDates.delete(iso);
        } else {
          calSelectedDates.add(iso);
        }
        rendreCalendrierAstreintes();
        majCalculAstreinteSelectionnee();
        return;
      }
      if (calActiveMode === "recup") {
        cyclerRecuperationDate(iso);
        return;
      }
      if (calActiveMode === "off") {
        toggleJourOff(iso);
        return;
      }
      if (calActiveMode === "cp") {
        toggleJourCongePaye(iso);
        return;
      }
    };

    grid.appendChild(cell);
  }
}
