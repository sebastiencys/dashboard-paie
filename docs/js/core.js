const STORAGE_KEY = "paie_dashboard_docJson_v1";

const CHAMPS_REF = [
  "nbHeures", "plafondSS", "partPatronaleMutuellePrevoyance",
  "ticketsRestaurantSalarial", "tauxPasPct"
];

const num = (v) => {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const numNullable = (v) => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : null;
};
const round2 = (v) => +(num(v)).toFixed(2);
const fmt = (v) => num(v).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v) => (num(v) * 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " %";
const genGroupeId = () => "grp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);

function creerDocJsonVide() {
  return {
    reference: { sectionsCollapsed: ["Famille"] },
    calendrierConfig: {
      astreinteHeuresSemaine: 16,
      astreinteHeuresFerieSemaine: 7,
      astreinteHeuresWeekend: 24,
      recuperationHeuresJour: 7
    },
    mois: [],
    astreintes: [],
    joursFeriesCustom: {},
    joursOff: {},
    joursCongesPayes: {},
    recuperations: {}
  };
}

let docJson = creerDocJsonVide();

function sauvegarderDansStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(docJson));
  } catch (e) {
    console.warn("Stockage local plein ou indisponible :", e);
  }
}

function chargerDepuisStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      docJson = {
        reference: parsed.reference || { sectionsCollapsed: ["Famille"] },
        calendrierConfig: parsed.calendrierConfig || {
          astreinteHeuresSemaine: 16,
          astreinteHeuresFerieSemaine: 7,
          astreinteHeuresWeekend: 24,
          recuperationHeuresJour: 7
        },
        mois: Array.isArray(parsed.mois) ? parsed.mois : [],
        astreintes: Array.isArray(parsed.astreintes) ? parsed.astreintes : [],
        joursFeriesCustom: parsed.joursFeriesCustom || {},
        joursOff: normaliserDatesMap(parsed.joursOff),
        joursCongesPayes: normaliserDatesMap(parsed.joursCongesPayes),
        recuperations: parsed.recuperations || {}
      };
      return true;
    }
  } catch { }
  return false;
}

/* --- INJECTION DE L'EN-TÊTE ET DE LA BARRE D'ACTIONS COMMUNE --- */
function afficherErreurImportJson(titre, detailTechnique, extraitTexte = "") {
  const errBox = document.getElementById("jsonImportErrorBox");
  const statusEl = document.getElementById("status");

  if (statusEl) {
    statusEl.textContent = "Erreur import JSON";
    statusEl.style.color = "var(--diff-text)";
    statusEl.style.fontWeight = "700";
  }

  if (errBox) {
    const safeTitre = String(titre || "Erreur d'import JSON").replace(/</g, "&lt;");
    const safeDetail = String(detailTechnique || "Erreur inconnue").replace(/</g, "&lt;");
    const safeExtrait = extraitTexte
      ? `<pre class="json-error-snippet">${String(extraitTexte).slice(0, 600).replace(/</g, "&lt;")}${extraitTexte.length > 600 ? "\n…" : ""}</pre>`
      : "";

    errBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
        <div>
          <strong>❌ ${safeTitre}</strong>
          <div style="margin-top:4px; font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:12px;">${safeDetail}</div>
          ${safeExtrait}
        </div>
        <button type="button" class="ghost" style="padding:3px 8px; font-size:11.5px;" onclick="effacerErreurImportJson()">Masquer ✕</button>
      </div>
    `;
    errBox.classList.remove("hidden");
  } else {
    alert(`${titre}\n\n${detailTechnique}`);
  }
}

function effacerErreurImportJson() {
  const errBox = document.getElementById("jsonImportErrorBox");
  const statusEl = document.getElementById("status");
  if (errBox) {
    errBox.innerHTML = "";
    errBox.classList.add("hidden");
  }
  if (statusEl) {
    statusEl.style.color = "";
    statusEl.style.fontWeight = "";
  }
}

function monterBarreCommune(activePage) {
  const host = document.getElementById("appHeaderHost");
  if (!host) return;

  const isIndex = activePage === "index";
  host.innerHTML = `
    <div class="header-top">
      <div>
        <h1>Dashboard de suivi de paie</h1>
      </div>
      <button type="button" class="ghost" id="btnDarkMode" onclick="basculerModeSombre()">🌙 Mode sombre</button>
    </div>

    <div class="card">
      <nav class="app-nav">
        <a href="./index.html" class="nav-link ${activePage === "index" ? "active" : ""}">📋 Détails des mois</a>
        <a href="./calendrier.html" class="nav-link ${activePage === "calendrier" ? "active" : ""}">📅 Calendrier (Astreintes & Récup.)</a>
        <a href="./bilan-feries.html" class="nav-link ${activePage === "bilan" ? "active" : ""}">🏖️ Bilan Astreintes & Récupérations</a>
        <a href="./analytics.html" class="nav-link ${activePage === "analytics" ? "active" : ""}">📊 Analyse & Graphiques</a>
      </nav>

      <div class="bar">

        <button type="button" class="ghost" onclick="document.getElementById('jsonImport').click()">Importer JSON</button>
        <input type="file" id="jsonImport" accept=".json,application/json" style="display:none" />

        <label style="flex-direction:row; align-items:center; gap:6px;">
          Export :
          <input id="nomExport" type="text" value="paie.json" style="width:155px; text-align:left;" />
        </label>
        <button type="button" class="ghost" onclick="exporterJson()">Exporter JSON</button>
        <button type="button" class="ghost" onclick="remettreAZeroJson()" title="Effacer toutes les données chargées et repartir à zéro">🗑️ Remettre à zéro</button>

        <span id="refStatusPill" class="ref-pill inactive" style="margin-left:auto;">⚠️ Aucune référence</span>

        <span id="status" class="small"></span>
      </div>
      <div id="noRefBanner" class="small" style="margin-top:10px; padding:8px 12px; border-radius:6px; background:var(--bg-sub); border:1px dashed var(--border-input);">
        Aucune référence active : importez un fichier JSON contenant un bloc <code>reference</code> ou ouvrez <strong>Liste des mois & Références</strong>.
      </div>
	  <div id="jsonImportErrorBox" class="json-error-box hidden" role="alert"></div>
    </div>
  `;

  const showPeriodeSlider = activePage === "analytics" || activePage === "bilan";
  if (showPeriodeSlider) {
    const periodDiv = document.createElement("div");
    periodDiv.className = "period-controls";
    periodDiv.style.marginTop = "10px";
    periodDiv.innerHTML = `
      <label style="flex-direction:row; align-items:center; gap:6px;">
        Période :
        <select id="filtreAnneeAnalytics" onchange="appliquerRaccourciAnneeAnalytics()">
          <option value="ALL">Toutes les années</option>
        </select>
      </label>
      <div class="range-slider-box">
        <div class="range-slider-header">
          <span id="sliderPeriodeLabel">Plage : —</span>
          <span id="sliderPeriodeCount" class="badge">0 mois</span>
        </div>
        <div class="dual-range">
          <div class="dual-range-track"></div>
          <div id="sliderPeriodeFill" class="dual-range-fill"></div>
          <input type="range" id="sliderMoisDebut" min="0" max="0" value="0" oninput="onSliderPeriodeChange('start')" />
          <input type="range" id="sliderMoisFin" min="0" max="0" value="0" oninput="onSliderPeriodeChange('end')" />
        </div>
      </div>
    `;
    host.querySelector(".card")?.appendChild(periodDiv);
  }

  const inputImport = document.getElementById("jsonImport");
  inputImport.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    effacerErreurImportJson();
    document.getElementById("nomExport").value = file.name;

    const reader = new FileReader();

    reader.onerror = () => {
      const errMsg = reader.error
        ? `${reader.error.name}: ${reader.error.message}`
        : "Impossible de lire le fichier sur le disque.";
      console.error("[Import JSON] Erreur FileReader :", reader.error);
      afficherErreurImportJson(
        `Lecture impossible du fichier « ${file.name} » (${file.size} octets)`,
        errMsg
      );
      e.target.value = "";
    };

    reader.onload = () => {
      const rawText = typeof reader.result === "string" ? reader.result : "";
      let parsed;

      try {
        if (!rawText.trim()) {
          throw new Error("Le fichier est vide (0 caractère).");
        }
        parsed = JSON.parse(rawText);
      } catch (parseErr) {
        console.error("[Import JSON] Erreur JSON.parse :", parseErr);
        afficherErreurImportJson(
          `JSON invalide dans « ${file.name} »`,
          `${parseErr.name || "SyntaxError"} : ${parseErr.message}`,
          rawText
        );
        e.target.value = "";
        return;
      }

      try {
        appliquerDonneesJson(parsed, file.name);
      } catch (applyErr) {
        console.error("[Import JSON] Erreur lors de l'application des données :", applyErr);
        afficherErreurImportJson(
          `Erreur de structure ou d'affichage pour « ${file.name} »`,
          `${applyErr.name || "Error"} : ${applyErr.message}\n${applyErr.stack || ""}`
        );
      } finally {
        // Permet de réimporter le même fichier après correction
        e.target.value = "";
      }
    };

    reader.readAsText(file, "UTF-8");
  });
}

function majStatutGlobalBarre() {
  const m = getMetriquesRef();
  const pill = document.getElementById("refStatusPill");
  const banner = document.getElementById("noRefBanner");
  const btnRef = document.getElementById("btnToggleRef");
  const statusEl = document.getElementById("status");
  const nbMois = Array.isArray(docJson.mois) ? docJson.mois.length : 0;

  if (statusEl) statusEl.textContent = `${nbMois} mois`;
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
}

function getReglesCalendrier() {
  const calCfg = docJson.calendrierConfig || {};
  const r = docJson.reference || {};
  const readVal = (key, defVal) => {
    if (calCfg[key] !== undefined && calCfg[key] !== null && String(calCfg[key]).trim() !== "") {
      return num(calCfg[key]);
    }
    if (r[key] !== undefined && r[key] !== null && String(r[key]).trim() !== "") {
      return num(r[key]);
    }
    return defVal;
  };
  const hSem = readVal("astreinteHeuresSemaine", 16);
  const hFerie = readVal("astreinteHeuresFerieSemaine", 7);
  const hWe = readVal("astreinteHeuresWeekend", 24);
  const hRecupJour = readVal("recuperationHeuresJour", 7);
  const hWeComplet = round2(hSem + 2 * hWe);
  return { hSem, hFerie, hWe, hWeComplet, hRecupJour };
}

function getReglesAstreinteRef() {
  return getReglesCalendrier();
}

const THEME_STORAGE_KEY = "paie_theme_mode";

function mettreAJourBoutonTheme(isDark) {
  const btn = document.getElementById("btnDarkMode");
  if (!btn) return;
  btn.textContent = isDark ? "☀️ Mode clair" : "🌙 Mode sombre";
}

function appliquerTheme(mode, sauvegarder = false) {
  const isDark =
    typeof mode === "boolean" ? mode : mode === "dark";

  document.body?.classList.toggle("dark", isDark);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
  mettreAJourBoutonTheme(isDark);

  if (sauvegarder) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
    } catch (_) { }
  }
}

function initialiserTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (!saved) {
      const legacy = localStorage.getItem("paie_dashboard_theme");
      if (legacy === "dark" || legacy === "light") saved = legacy;
    }
    if (!saved) {
      const legacyDark = localStorage.getItem("paie_dark_mode");
      if (legacyDark === "1") saved = "dark";
      else if (legacyDark === "0") saved = "light";
    }
  } catch (_) { }

  if (saved !== "dark" && saved !== "light") {
    saved =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  }

  // On applique le thème sans écraser localStorage tant que l'utilisateur n'a pas cliqué
  appliquerTheme(saved, false);
}

function basculerModeSombre() {
  const isCurrentlyDark = document.body?.classList.contains("dark");
  appliquerTheme(!isCurrentlyDark, true);
}

function basculerTheme() {
  basculerModeSombre();
}

function calculerMontantTicketsRestoMois(nbTickets, refTauxTicket, hasExplicitNbTickets = true) {
  const nb = num(nbTickets);
  const taux = num(refTauxTicket);
  if (hasExplicitNbTickets) {
    return round2(nb * taux);
  }
  return round2(taux);
}

function estLigneCsgNonDeductible(l) {
  if (l?.isCsgNonDeductible !== undefined) return Boolean(l.isCsgNonDeductible);
  const lib = String(l?.libelle || "").toLowerCase();
  return lib.includes("non déductible") || lib.includes("non deductible");
}

function estLignePartPatImposable(l) {
  if (l?.compteDansPartPatImposable !== undefined) return Boolean(l.compteDansPartPatImposable);
  const lib = String(l?.libelle || "").toLowerCase();
  return lib.includes("complémentaire santé") || lib.includes("complementaire sante");
}

function calculerElementsNetImposable(lignesCotis, brut) {
  const liste = Array.isArray(lignesCotis) ? lignesCotis : [];
  const csgNonDed = round2(liste.reduce((acc, l) => {
    if (!estLigneCsgNonDeductible(l)) return acc;
    return acc + num(l.montant);
  }, 0));

  const partPatImp = round2(liste.reduce((acc, l) => {
    if (!estLignePartPatImposable(l)) return acc;
    if (num(l.montantFixePatronalCsg) !== 0 && num(l.tauxPatronalCsg) === 0) {
      return acc + round2(l.montantFixePatronalCsg);
    }
    const base = calculerBaseLigne(l, brut, 0);
    return acc + round2(base * (num(l.tauxPatronalCsg) / 100));
  }, 0));

  return { csgNonDed, partPatImp };
}

function normaliserTauxHoraires(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map((item, idx) => ({
    libelle: String(item?.libelle ?? "").trim(),
    taux: num(item?.taux),
    favori: item?.favori !== undefined ? Boolean(item.favori) : (idx < 2)
  }));
}

function normaliserLignes(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map((item) => ({
    libelle: String(item?.libelle ?? "").trim(),
    montant: num(item?.montant)
  }));
}

function normaliserLigneCotisationItem(item) {
  const grpId = item?.groupeId ? String(item.groupeId).trim() : null;
  const libGrp = item?.libelleGroupe ? String(item.libelleGroupe).trim() : "";
  const out = {
    section: String(item?.section ?? "Autres").trim() || "Autres",
    libelle: String(item?.libelle ?? "").trim(),
    plancher: num(item?.plancher),
    plafond: numNullable(item?.plafond),
    isBaseCsg: Boolean(item?.isBaseCsg),
    compteDansPartPatCsg: Boolean(item?.compteDansPartPatCsg),
    compteDansPartPatImposable: estLignePartPatImposable(item),
    isCsgNonDeductible: estLigneCsgNonDeductible(item),
    taux: num(item?.taux),
    tauxPatronalCsg: item?.tauxPatronalCsg !== undefined ? num(item?.tauxPatronalCsg) : (item?.compteDansPartPatCsg ? num(item?.taux) : 0),
    montantFixe: num(item?.montantFixe),
    montantFixePatronalCsg: item?.montantFixePatronalCsg !== undefined ? num(item?.montantFixePatronalCsg) : (item?.compteDansPartPatCsg ? num(item?.montantFixe) : 0)
  };
  if (item?.collapsed === true) out.collapsed = true;
  if (grpId) {
    out.groupeId = grpId;
    out.libelleGroupe = libGrp || out.libelle;
  }
  return out;
}

function normaliserLignesCotisationsRef(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map(normaliserLigneCotisationItem);
}

function calculerBaseLigne(ligne, brut, partPatCsg) {
  const b = num(brut);
  const brutAbattu = round2(b * 0.9825);
  const assiette = ligne.isBaseCsg ? round2(brutAbattu + round2(partPatCsg)) : round2(b);
  const plancher = Math.max(0, num(ligne.plancher));
  const plafond = (ligne.plafond !== null && ligne.plafond !== undefined && num(ligne.plafond) > 0)
    ? num(ligne.plafond)
    : Infinity;
  const borneSup = Math.min(assiette, plafond);
  return round2(Math.max(0, borneSup - plancher));
}

function calculerPartPatronaleCsg(lignesRef, brut) {
  const liste = normaliserLignesCotisationsRef(lignesRef);
  return round2(liste.reduce((acc, l) => {
    if (!l.compteDansPartPatCsg) return acc;
    if (num(l.montantFixePatronalCsg) !== 0 && num(l.tauxPatronalCsg) === 0) {
      return acc + round2(l.montantFixePatronalCsg);
    }
    const base = calculerBaseLigne(l, brut, 0);
    return acc + round2(base * (num(l.tauxPatronalCsg) / 100));
  }, 0));
}

function calculerLigneCotisation(ligne, brut, partPatCsg) {
  if (num(ligne.montantFixe) !== 0 && num(ligne.taux) === 0) {
    return { ...ligne, base: 0, montant: round2(ligne.montantFixe) };
  }
  const base = calculerBaseLigne(ligne, brut, partPatCsg);
  const montant = round2(base * (num(ligne.taux) / 100));
  return { ...ligne, base, montant };
}

function calculerGrilleCotisations(lignesRef, brut, partPatCsg) {
  return normaliserLignesCotisationsRef(lignesRef).map((l) =>
    calculerLigneCotisation(l, brut, partPatCsg)
  );
}

function sommeCotisations(lignes) {
  return round2((Array.isArray(lignes) ? lignes : []).reduce((acc, l) => acc + num(l.montant), 0));
}

function normaliserHeuresParTaux(arr, refTaux = [], nbHeuresDefaut = 0) {
  const refList = normaliserTauxHoraires(refTaux);
  const refFavoriMap = new Map(refList.map((x) => [x.libelle, x.favori]));
  const mapExistant = new Map(
    (Array.isArray(arr) ? arr : []).map((x) => [
      String(x?.libelle ?? "").trim(),
      {
        heures: num(x?.heures),
        favori: x?.favori !== undefined ? Boolean(x.favori) : undefined
      }
    ])
  );

  if (!refList.length) {
    return (Array.isArray(arr) ? arr : []).map((x, idx) => ({
      libelle: String(x?.libelle ?? "").trim(),
      heures: num(x?.heures),
      favori: x?.favori !== undefined ? Boolean(x.favori) : (idx < 2)
    }));
  }

  const resultat = refList.map((rt, idx) => {
    const exist = mapExistant.get(rt.libelle);
    const fav = exist?.favori !== undefined ? exist.favori : rt.favori;
    if (exist !== undefined) {
      return { libelle: rt.libelle, heures: exist.heures, favori: fav };
    }
    return { libelle: rt.libelle, heures: idx === 0 ? num(nbHeuresDefaut) : 0, favori: fav };
  });

  mapExistant.forEach((val, lib) => {
    if (!refFavoriMap.has(lib)) {
      resultat.push({
        libelle: lib,
        heures: val.heures,
        favori: val.favori !== undefined ? val.favori : false
      });
    }
  });

  return resultat;
}

function sommeLignes(lignes) {
  return normaliserLignes(lignes).reduce((acc, l) => acc + num(l.montant), 0);
}

function grouperParSection(lignes) {
  const map = new Map();
  lignes.forEach((l, idx) => {
    const sec = String(l.section || "Autres").trim() || "Autres";
    if (!map.has(sec)) map.set(sec, []);
    map.get(sec).push({ ...l, _idx: idx });
  });
  return map;
}

function construireBlocsAffichageCotis(itemsWithIdx) {
  const grpCounts = new Map();
  itemsWithIdx.forEach((it) => {
    if (it.groupeId) {
      grpCounts.set(it.groupeId, (grpCounts.get(it.groupeId) || 0) + 1);
    }
  });

  const blocs = [];
  const seenGroups = new Set();

  itemsWithIdx.forEach((it) => {
    if (it.groupeId && (grpCounts.get(it.groupeId) || 0) >= 2) {
      if (seenGroups.has(it.groupeId)) return;
      seenGroups.add(it.groupeId);
      const membres = itemsWithIdx.filter((x) => x.groupeId === it.groupeId);
      blocs.push({
        type: "group",
        groupeId: it.groupeId,
        libelleGroupe: it.libelleGroupe || membres[0].libelle,
        section: it.section,
        membres
      });
    } else {
      blocs.push({
        type: "single",
        item: it
      });
    }
  });

  return blocs;
}

function estLibelleSalaireDeBase(libelle) {
  const s = String(libelle || "").toLowerCase().trim();
  return s === "salaire de base" || s.includes("salaire de base");
}

function estLibelleAbsenceEntreeSortie(libelle) {
  const s = String(libelle || "").toLowerCase();
  return s.includes("entrée") || s.includes("entree") || s.includes("sortie");
}

function estLibelleAbsenceMaladie(libelle) {
  const s = String(libelle || "").toLowerCase();
  if (estLibelleAbsenceEntreeSortie(s)) return false;
  return s.includes("maladie") || s.includes("arrêt") || s.includes("arret") || s.includes("absence");
}

function calculerHeuresTravailleesEtPayees(hList, fallbackHeures = 0) {
  const liste = Array.isArray(hList) ? hList : [];
  if (!liste.length) {
    const fb = round2(num(fallbackHeures));
    return { heuresTravaillees: fb, heuresPayees: fb, heuresMaladie: 0 };
  }
  let heuresBase = 0;
  let heuresAbsenceMaladie = 0;
  let heuresAbsenceEntreeSortie = 0;
  let hasBase = false;
  liste.forEach((item) => {
    const h = num(item.heures);
    if (estLibelleSalaireDeBase(item.libelle)) {
      heuresBase += h;
      hasBase = true;
    } else if (estLibelleAbsenceEntreeSortie(item.libelle)) {
      heuresAbsenceEntreeSortie += h;
    } else if (estLibelleAbsenceMaladie(item.libelle)) {
      heuresAbsenceMaladie += h;
    }
  });
  if (!hasBase) {
    heuresBase = num(fallbackHeures);
  }
  const heuresPayees = round2(heuresBase + heuresAbsenceEntreeSortie);
  const heuresTravaillees = round2(heuresPayees + heuresAbsenceMaladie);
  return {
    heuresTravaillees,
    heuresPayees,
    heuresMaladie: round2(heuresAbsenceMaladie),
    heuresEntreeSortie: round2(heuresAbsenceEntreeSortie),
    heuresBase: round2(heuresBase)
  };
}

function deduirePlafondSSDepuisLignes(lignesCotis, brut = null) {
  const liste = Array.isArray(lignesCotis) ? lignesCotis : [];
  if (!liste.length) return 0;
  const cible = liste.find((l) => {
    const lib = String(l?.libelle || "").toLowerCase();
    return lib.includes("sécurité sociale (tr 1)") ||
      lib.includes("securite sociale (tr 1)") ||
      lib.includes("complémentaire (tr 1)") ||
      lib.includes("complementaire (tr 1)");
  }) || liste.find((l) => num(l?.plancher) === 0 && num(l?.plafond) > 0);

  if (!cible) return 0;
  const plafLigne = num(cible.plafond);
  const baseLigne = num(cible.base);
  if (brut !== null && num(brut) > 0 && baseLigne > 0 && baseLigne < num(brut)) {
    return round2(baseLigne);
  }
  if (plafLigne > 0) return round2(plafLigne);
  if (baseLigne > 0) return round2(baseLigne);
  return 0;
}

function getPlafondSSRef(r = docJson.reference) {
  const ref = r || {};
  if (ref.plafondSS !== undefined && ref.plafondSS !== null && String(ref.plafondSS).trim() !== "" && num(ref.plafondSS) > 0) {
    return num(ref.plafondSS);
  }
  return deduirePlafondSSDepuisLignes(ref.lignesCotisations, null);
}

function getPlafondSSMois(row, m = null) {
  if (row && row.plafondSS !== undefined && row.plafondSS !== null && String(row.plafondSS).trim() !== "" && num(row.plafondSS) > 0) {
    return num(row.plafondSS);
  }
  const brut = row ? num(row.brut) : null;
  const deduitMois = deduirePlafondSSDepuisLignes(row?.lignesCotisations, brut);
  if (deduitMois > 0) return deduitMois;
  if (m && num(m.plafondSS) > 0) return num(m.plafondSS);
  return getPlafondSSRef();
}

function getBaseSSMois(row) {
  if (row && row.baseSS !== undefined && row.baseSS !== null && String(row.baseSS).trim() !== "" && num(row.baseSS) > 0) {
    return num(row.baseSS);
  }
  const liste = Array.isArray(row?.lignesCotisations) ? row.lignesCotisations : [];
  const ligneTot = liste.find((l) => {
    const lib = String(l?.libelle || "").toLowerCase().trim();
    return (lib === "sécurité sociale" || lib === "securite sociale" || lib.includes("sécurité sociale (tot")) && num(l?.base) > 0;
  });
  if (ligneTot) return round2(num(ligneTot.base));
  return round2(Math.max(0, num(row?.brut)));
}

function calculerBaseSS(brut, plafondSS) {
  return round2(Math.max(0, num(brut)));
}

function getMetriquesRef() {
  const r = docJson.reference || {};
  const h = num(r.nbHeures);
  const tauxList = normaliserTauxHoraires(r.tauxHoraires);
  const lignes = normaliserLignes(r.lignesBrut);
  const cotisList = normaliserLignesCotisationsRef(r.lignesCotisations);
  if (h <= 0 && tauxList.length === 0 && lignes.length === 0 && cotisList.length === 0) return null;

  const brutBaseHeures = tauxList.length > 0 ? h * num(tauxList[0].taux) : 0;
  const totalLignesBrut = sommeLignes(lignes);
  const brutRef = round2(brutBaseHeures + totalLignesBrut);
  const patCsgCalc = calculerPartPatronaleCsg(cotisList, brutRef);
  const patCsg = patCsgCalc > 0 ? patCsgCalc : num(r.partPatronaleMutuellePrevoyance);
  const cotisRefSim = sommeCotisations(calculerGrilleCotisations(cotisList, brutRef, patCsg));

  return {
    nbHeures: h,
    plafondSS: getPlafondSSRef(r),
    partPatronaleMutuellePrevoyance: patCsg,
    ticketsRestaurantSalarial: num(r.ticketsRestaurantSalarial),
    tauxHoraires: tauxList,
    tauxMap: new Map(tauxList.filter((x) => x.libelle).map((x) => [x.libelle, x.taux])),
    lignesBrut: lignes,
    totalLignesBrut,
    brutRef,
    lignesCotisations: cotisList,
    cotisRefSim,
    tauxCotisationsEffRef: brutRef > 0 ? cotisRefSim / brutRef : 0,
    tauxPas: num(r.tauxPasPct) / 100
  };
}

function getTauxPasMoisDecimal() {
  const m = getMetriquesRef();
  const f = document.getElementById("moisForm");
  const rawTaux = f?.elements?.tauxPasPct?.value;
  if (rawTaux !== undefined && String(rawTaux).trim() !== "") {
    return num(rawTaux) / 100;
  }
  return m ? m.tauxPas : 0;
}

function getPartPatCsgMois(brut, grilleSource, forceManuel = false) {
  const f = document.getElementById("moisForm");
  const m = getMetriquesRef();
  const lignesRef = Array.isArray(grilleSource) && grilleSource.length > 0
    ? grilleSource
    : (m ? m.lignesCotisations : []);
  const patCalculee = calculerPartPatronaleCsg(lignesRef, brut);
  const raw = f?.elements?.partPatronaleMutuellePrevoyance?.value;

  if (!forceManuel && patCalculee > 0) {
    if (f?.elements?.partPatronaleMutuellePrevoyance) {
      f.elements.partPatronaleMutuellePrevoyance.value = patCalculee;
    }
    return patCalculee;
  }
  if (raw !== undefined && String(raw).trim() !== "") return num(raw);
  return m ? m.partPatronaleMutuellePrevoyance : 0;
}

function enrichirMoisPourAnalyse(row, m) {
  const brut = num(row.brut);
  const cotisations = num(row.cotisations);
  const cotisationsPatronales = num(row.cotisationsPatronales);
  const coutSalarial = (row.coutSalarial !== undefined && row.coutSalarial !== null)
    ? num(row.coutSalarial)
    : round2(brut + cotisationsPatronales);
  const plafondSS = getPlafondSSMois(row, m);
  const baseSS = getBaseSSMois(row);
  const netSocial = num(row.netSocial);
  const pas = num(row.pas);
  const netPaye = num(row.netPaye);

  const hList = normaliserHeuresParTaux(
    row.heuresParTaux,
    m ? m.tauxHoraires : [],
    num(row.nbHeures) || (m ? m.nbHeures : 0)
  );
  const { heuresTravaillees: hTravDed, heuresPayees: hPayDed } = calculerHeuresTravailleesEtPayees(hList, num(row.nbHeures));
  const heuresTravaillees = (row.heuresTravaillees !== undefined && row.heuresTravaillees !== null) ? num(row.heuresTravaillees) : hTravDed;
  const heuresPayees = (row.heuresPayees !== undefined && row.heuresPayees !== null) ? num(row.heuresPayees) : hPayDed;
  const heuresAstreinte = round2(
    hList
      .filter((x) => String(x?.libelle || "").toLowerCase().includes("astreinte"))
      .reduce((acc, x) => acc + num(x.heures), 0)
  );
  const totalHeures = round2(hList.reduce((acc, x) => acc + num(x.heures), 0));

  const cotisSource = Array.isArray(row.lignesCotisations) && row.lignesCotisations.length > 0
    ? row.lignesCotisations
    : (m ? calculerGrilleCotisations(m.lignesCotisations, brut, calculerPartPatronaleCsg(m.lignesCotisations, brut)) : []);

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
  const netAvantImpot = row.netAvantImpot !== undefined && row.netAvantImpot !== null
    ? num(row.netAvantImpot)
    : round2(netSocial - montantTicketsMois);

  const moisKey = String(row.mois ?? "").trim();
  const annee = /^(\d{4})/.test(moisKey) ? moisKey.slice(0, 4) : "Autre";

  return {
    mois: moisKey,
    annee,
    heuresTravaillees,
    heuresPayees,
    heuresAstreinte,
    totalHeures,
    plafondSS,
    baseSS,
    brut,
    cotisationsPatronales,
    coutSalarial,
    cotisations,
    netSocial,
    netImposable,
    netAvantImpot,
    pas,
    montantTicketsMois,
    netPaye,
    cotisSource,
    tauxCotisPct: brut > 0 ? (cotisations / brut) * 100 : 0,
    tauxPasPct: netImposable > 0 ? (pas / netImposable) * 100 : 0,
    tauxRetenueGlobalePct: brut > 0 ? ((brut - netPaye) / brut) * 100 : 0
  };
}

function calculerPaques(annee) {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31); // 3=Mars, 4=Avril
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(annee, mois - 1, jour));
}

function formatIsoDateUtc(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDaysIso(isoStr, days) {
  const [y, m, d] = isoStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return formatIsoDateUtc(dt);
}

function getJoursFeriesFranceMap(annee) {
  const map = new Map([
    [`${annee}-01-01`, "Jour de l'an"],
    [`${annee}-05-01`, "Fête du Travail"],
    [`${annee}-05-08`, "Victoire 1945"],
    [`${annee}-07-14`, "Fête nationale"],
    [`${annee}-08-15`, "Assomption"],
    [`${annee}-11-01`, "Toussaint"],
    [`${annee}-11-11`, "Armistice 1918"],
    [`${annee}-12-25`, "Noël"]
  ]);
  const paques = calculerPaques(annee);
  const paquesIso = formatIsoDateUtc(paques);
  map.set(addDaysIso(paquesIso, 1), "Lundi de Pâques");
  map.set(addDaysIso(paquesIso, 39), "Ascension");
  map.set(addDaysIso(paquesIso, 50), "Lundi de Pentecôte");
  return map;
}

function estJourFerie(isoStr) {
  const custom = docJson.joursFeriesCustom || {};
  if (Object.prototype.hasOwnProperty.call(custom, isoStr)) {
    return custom[isoStr] ? String(custom[isoStr]) : null;
  }
  const annee = Number.parseInt(isoStr.slice(0, 4), 10);
  if (!Number.isFinite(annee)) return null;
  return getJoursFeriesFranceMap(annee).get(isoStr) || null;
}

function normaliserDatesMap(raw) {
  const out = {};
  if (Array.isArray(raw)) {
    raw.forEach((d) => {
      const iso = String(d || "").trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) out[iso] = true;
    });
  } else if (raw && typeof raw === "object") {
    Object.entries(raw).forEach(([k, v]) => {
      if (v && /^\d{4}-\d{2}-\d{2}$/.test(k)) out[k] = true;
    });
  }
  return out;
}

function getJoursOffMap() {
  if (!docJson.joursOff || typeof docJson.joursOff !== "object" || Array.isArray(docJson.joursOff)) {
    docJson.joursOff = normaliserDatesMap(docJson.joursOff);
  }
  return docJson.joursOff;
}

function estJourOff(isoStr) {
  return Boolean(getJoursOffMap()[isoStr]);
}

function getNbJoursOffDansMois(aaaaMm) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(aaaaMm || "").trim());
  if (!match) return 0;
  const prefix = `${match[1]}-${match[2]}-`;
  const map = getJoursOffMap();
  let count = 0;
  Object.keys(map).forEach((iso) => {
    if (map[iso] && iso.startsWith(prefix) && getDayOfWeekMon0(iso) <= 4 && !estJourFerie(iso)) {
      count += 1;
    }
  });
  return count;
}

function getJoursCongesPayesMap() {
  if (!docJson.joursCongesPayes || typeof docJson.joursCongesPayes !== "object" || Array.isArray(docJson.joursCongesPayes)) {
    docJson.joursCongesPayes = normaliserDatesMap(docJson.joursCongesPayes);
  }
  return docJson.joursCongesPayes;
}

function estJourCongePaye(isoStr) {
  return Boolean(getJoursCongesPayesMap()[isoStr]);
}

function getNbJoursCongesPayesDansMois(aaaaMm) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(aaaaMm || "").trim());
  if (!match) return 0;
  const prefix = `${match[1]}-${match[2]}-`;
  const map = getJoursCongesPayesMap();
  let count = 0;
  Object.keys(map).forEach((iso) => {
    if (map[iso] && iso.startsWith(prefix) && getDayOfWeekMon0(iso) <= 4 && !estJourFerie(iso) && !estJourOff(iso)) {
      count += 1;
    }
  });
  return count;
}

function getNbJoursRecupPriseDansMois(aaaaMm) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(aaaaMm || "").trim());
  if (!match) return 0;
  const prefix = `${match[1]}-${match[2]}-`;
  const hJour = getReglesCalendrier().hRecupJour || 7;
  const map = getRecuperationsMap();
  let count = 0;
  Object.keys(map).forEach((iso) => {
    if (!iso.startsWith(prefix)) return;
    if (getDayOfWeekMon0(iso) > 4 || estJourFerie(iso) || estJourOff(iso) || estJourCongePaye(iso)) return;
    const recup = getRecuperationPourDate(iso);
    if (recup && recup.type === "prise" && recup.heures > 0) {
      count += Math.min(1, recup.heures / hJour);
    }
  });
  return round2(count);
}

function getRecuperationsMap() {
  if (!docJson.recuperations || typeof docJson.recuperations !== "object" || Array.isArray(docJson.recuperations)) {
    docJson.recuperations = {};
  }
  return docJson.recuperations;
}

function getRecuperationPourDate(isoStr) {
  const recups = getRecuperationsMap();
  const entry = recups[isoStr];
  if (!entry || typeof entry !== "object") return null;
  const type = entry.type === "prise" ? "prise" : (entry.type === "acquise" ? "acquise" : null);
  if (!type) return null;
  const hDef = getReglesCalendrier().hRecupJour;
  const heures = (entry.heures !== undefined && entry.heures !== null && String(entry.heures).trim() !== "")
    ? num(entry.heures) : hDef;
  const libelle = typeof entry.libelle === "string" ? entry.libelle.trim() : "";
  return { type, heures: round2(heures), libelle };
}

function getDayOfWeekMon0(isoStr) {
  // 0 = Lundi, 1 = Mardi, 2 = Mercredi, 3 = Jeudi, 4 = Vendredi, 5 = Samedi, 6 = Dimanche
  const [y, m, d] = isoStr.split("-").map(Number);
  const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (jsDay + 6) % 7;
}

function calculerHeuresPourDatesAstreinte(datesArray) {
  const sorted = [...new Set(datesArray)].sort();
  if (!sorted.length) {
    return { heures: 0, lignesDetail: [], resumeCourt: "" };
  }

  const { hSem, hFerie, hWe, hWeComplet } = getReglesCalendrier();
  const setDates = new Set(sorted);
  const consumed = new Set();
  const lignesDetail = [];
  let totalHeures = 0;

  // 1. Détection des week-ends complets Vendredi + Samedi + Dimanche (hSem + 2 * hWe)
  for (const iso of sorted) {
    if (consumed.has(iso)) continue;
    const dow = getDayOfWeekMon0(iso); // 4 = Vendredi
    if (dow === 4) {
      const sam = addDaysIso(iso, 1);
      const dim = addDaysIso(iso, 2);
      if (setDates.has(sam) && setDates.has(dim)) {
        consumed.add(iso);
        consumed.add(sam);
        consumed.add(dim);
        const ferieVen = estJourFerie(iso);
        if (ferieVen) {
          const totWeFerie = round2(hWeComplet + hFerie);
          totalHeures += totWeFerie;
          lignesDetail.push(`Week-end ${iso} → ${dim} (Ven. férié ${ferieVen}) : ${hWeComplet} h + ${hFerie} h = ${totWeFerie} h`);
        } else {
          totalHeures += hWeComplet;
          lignesDetail.push(`Week-end ${iso} → ${dim} (Ven. soir → Lun. matin) : ${hWeComplet} h`);
        }
      }
    }
  }

  // 2. Traitement des jours restants (Lundi à Jeudi, ou jours isolés)
  const nomsJours = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
  for (const iso of sorted) {
    if (consumed.has(iso)) continue;
    consumed.add(iso);
    const dow = getDayOfWeekMon0(iso);
    const nomJ = nomsJours[dow];
    const ferie = estJourFerie(iso);

    if (dow >= 0 && dow <= 3) {
      if (ferie) {
        const hJourFerie = round2(hSem + hFerie);
        totalHeures += hJourFerie;
        lignesDetail.push(`${nomJ} ${iso} (Férié : ${ferie}) : ${hSem} h + ${hFerie} h = ${hJourFerie} h`);
      } else {
        totalHeures += hSem;
        lignesDetail.push(`${nomJ} ${iso} (Semaine) : ${hSem} h`);
      }
    } else if (dow === 4) {
      if (ferie) {
        const hJourFerie = round2(hSem + hFerie);
        totalHeures += hJourFerie;
        lignesDetail.push(`${nomJ} ${iso} (Férié : ${ferie}) : ${hSem} h + ${hFerie} h = ${hJourFerie} h`);
      } else {
        totalHeures += hSem;
        lignesDetail.push(`${nomJ} ${iso} (Vendredi seul — cochez Sam & Dim pour le forfait ${hWeComplet} h) : ${hSem} h`);
      }
    } else {
      totalHeures += hWe;
      lignesDetail.push(`${nomJ} ${iso} (Jour WE — cochez Ven à Dim pour ${hWeComplet} h) : ${hWe} h`);
    }
  }

  const resumeCourt = sorted.length === 1
    ? sorted[0]
    : `${sorted[0]} → ${sorted[sorted.length - 1]} (${sorted.length} j)`;

  return { heures: round2(totalHeures), lignesDetail, resumeCourt };
}

function getSyntheseAstreintesPourMois(moisPaie) {
  const astMois = (Array.isArray(docJson.astreintes) ? docJson.astreintes : [])
    .filter((a) => a.moisPaie === moisPaie);
  const datesUniques = new Set();
  astMois.forEach((a) => {
    (Array.isArray(a.dates) ? a.dates : []).forEach((d) => datesUniques.add(d));
  });
  const nbDates = datesUniques.size;
  const totalCal = round2(astMois.reduce((acc, a) => acc + num(a.heures), 0));
  const { trouveBulletin, heuresBulletin, libellesTrouves } = getHeuresAstreinteBulletinMois(moisPaie);
  const ecart = round2(totalCal - heuresBulletin);

  let statut = "avenir"; // "ok" | "erreur" | "avenir"
  if (trouveBulletin) {
    statut = Math.abs(ecart) < 0.01 ? "ok" : "erreur";
  }
  return {
    moisPaie,
    nbDates,
    totalCal,
    trouveBulletin,
    heuresBulletin,
    libellesTrouves,
    ecart,
    statut
  };
}

function getHeuresAstreinteBulletinMois(moisPaie) {
  const row = (Array.isArray(docJson.mois) ? docJson.mois : []).find((m) => m.mois === moisPaie);
  if (!row) return { trouveBulletin: false, heuresBulletin: 0, libellesTrouves: [] };

  const hList = Array.isArray(row.heuresParTaux) ? row.heuresParTaux : [];
  const lignesAst = hList.filter((h) => String(h?.libelle || "").toLowerCase().includes("astreinte"));
  const heuresBulletin = round2(lignesAst.reduce((acc, h) => acc + num(h.heures), 0));
  return {
    trouveBulletin: true,
    heuresBulletin,
    libellesTrouves: lignesAst.map((h) => `${h.libelle} (${fmt(num(h.heures))} h)`)
  };
}

function detaillerHeuresAstreinteParJour(datesArray) {
  const sorted = [...new Set(datesArray)].sort();
  const { hSem, hFerie, hWe } = getReglesCalendrier();
  const setDates = new Set(sorted);
  const consumed = new Set();
  const res = [];
  const push = (iso, base, majorable) => {
    const ferie = estJourFerie(iso);
    const maj = (ferie && majorable) ? hFerie : 0;
    res.push({ iso, dow: getDayOfWeekMon0(iso), ferie, base: round2(base), maj: round2(maj), heures: round2(base + maj) });
  };
  // Week-ends complets Ven + Sam + Dim : Ven = hSem (+ majoration si férié), Sam/Dim = hWe
  for (const iso of sorted) {
    if (consumed.has(iso)) continue;
    if (getDayOfWeekMon0(iso) === 4) {
      const sam = addDaysIso(iso, 1);
      const dim = addDaysIso(iso, 2);
      if (setDates.has(sam) && setDates.has(dim)) {
        consumed.add(iso); consumed.add(sam); consumed.add(dim);
        push(iso, hSem, true);
        push(sam, hWe, false);
        push(dim, hWe, false);
      }
    }
  }
  for (const iso of sorted) {
    if (consumed.has(iso)) continue;
    consumed.add(iso);
    const dow = getDayOfWeekMon0(iso);
    if (dow <= 4) push(iso, hSem, true);
    else push(iso, hWe, false);
  }
  return res.sort((a, b) => a.iso.localeCompare(b.iso));
}

function exporterJson() {
  const nom = (document.getElementById("nomExport").value || "paie.json").trim();
  const finalName = nom.endsWith(".json") ? nom : nom + ".json";
  const blob = new Blob([JSON.stringify(docJson, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = finalName;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Réinitialise l'ensemble des données en mémoire et dans le stockage local
 * afin de ne plus prendre en compte aucun JSON précédemment importé ou chargé.
 */
function remettreAZeroJson() {
  if (!confirm("Voulez-vous vraiment remettre toutes les données à zéro (mois, référence, astreintes, récupérations) ?")) {
    return;
  }

  docJson = creerDocJsonVide();
  effacerErreurImportJson();

  const inputImport = document.getElementById("jsonImport");
  if (inputImport) inputImport.value = "";
  const nomExport = document.getElementById("nomExport");
  if (nomExport) nomExport.value = "paie.json";

  try {
    sessionStorage.removeItem("paie_periode_slider_range_session");
  } catch { }

  sauvegarderDansStorage();
  rendrePageCourante();
}

function appliquerDonneesJson(parsed, fileName = "") {
  if (!parsed || typeof parsed !== "object") {
    throw new TypeError(
      `La racine du JSON${fileName ? ` (${fileName})` : ""} doit être un objet ou un tableau (reçu : ${typeof parsed}).`
    );
  }

  const refObj = parsed?.reference && typeof parsed.reference === "object" ? parsed.reference : {};
  refObj.tauxHoraires = normaliserTauxHoraires(refObj.tauxHoraires);
  refObj.lignesBrut = normaliserLignes(refObj.lignesBrut);
  refObj.lignesCotisations = normaliserLignesCotisationsRef(refObj.lignesCotisations);
  refObj.sectionsCollapsed = Array.isArray(refObj.sectionsCollapsed)
    ? refObj.sectionsCollapsed.map((s) => String(s).trim()).filter(Boolean)
    : ["Famille"];

  const calCfgObj = parsed?.calendrierConfig && typeof parsed.calendrierConfig === "object"
    ? { ...parsed.calendrierConfig } : {};
  if (calCfgObj.astreinteHeuresSemaine === undefined) calCfgObj.astreinteHeuresSemaine = 16;
  if (calCfgObj.astreinteHeuresFerieSemaine === undefined) calCfgObj.astreinteHeuresFerieSemaine = 7;
  if (calCfgObj.astreinteHeuresWeekend === undefined) calCfgObj.astreinteHeuresWeekend = 24;
  if (calCfgObj.recuperationHeuresJour === undefined) calCfgObj.recuperationHeuresJour = 7;

  docJson = {
    reference: refObj,
    calendrierConfig: calCfgObj,
    mois: Array.isArray(parsed?.mois) ? parsed.mois : (Array.isArray(parsed) ? parsed : []),
    astreintes: Array.isArray(parsed?.astreintes) ? parsed.astreintes : [],
    joursFeriesCustom: parsed?.joursFeriesCustom && typeof parsed.joursFeriesCustom === "object" ? parsed.joursFeriesCustom : {},
    joursOff: normaliserDatesMap(parsed?.joursOff),
    joursCongesPayes: normaliserDatesMap(parsed?.joursCongesPayes),
    recuperations: parsed?.recuperations && typeof parsed.recuperations === "object" && !Array.isArray(parsed.recuperations) ? parsed.recuperations : {}
  };

  sauvegarderDansStorage();
  rendrePageCourante();
}

function rendrePageCourante() {
  majStatutGlobalBarre();
  if (typeof window.rendreVueSpecifique === "function") {
    window.rendreVueSpecifique();
  }
}

async function initialiserApplication(activePage) {
  monterBarreCommune(activePage);
  initialiserTheme();

  const chargeLocal = chargerDepuisStorage();
  if (!chargeLocal && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
    try {
      const resp = await fetch("./paie.json", { cache: "no-store" });
      if (resp.ok) {
        appliquerDonneesJson(await resp.json());
        return;
      }
    } catch { }
  }
  rendrePageCourante();
}

window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEY) {
    chargerDepuisStorage();
    rendrePageCourante();
  }
});

function getJoursDansMois(aaaaMm) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(aaaaMm || "").trim());
  if (!match) return 30;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (month < 1 || month > 12) return 30;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getJoursOuvresDansMois(aaaaMm) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(aaaaMm || "").trim());
  if (!match) return 20;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (month < 1 || month > 12) return 20;
  const nbJours = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  let joursOuvres = 0;
  for (let d = 1; d <= nbJours; d++) {
    const iso = `${year}-${mm}-${String(d).padStart(2, "0")}`;
    if (getDayOfWeekMon0(iso) <= 4 && !estJourFerie(iso)) {
      joursOuvres += 1;
    }
  }
  return joursOuvres;
}

function calculerTicketsRestoAttendusMois(aaaaMm, opts = {}) {
  const joursOuvres = getJoursOuvresDansMois(aaaaMm);
  const joursMois = getJoursDansMois(aaaaMm);
  const joursOffMois = getNbJoursOffDansMois(aaaaMm);
  const cp = getNbJoursCongesPayesDansMois(aaaaMm);
  const recupPriseMois = getNbJoursRecupPriseDansMois(aaaaMm);
  const hJour = getReglesCalendrier().hRecupJour || 7;
  const isObj = opts && typeof opts === "object";
  const jp = numNullable(isObj ? opts.joursPresence : opts);
  const hTrav = isObj ? numNullable(opts.heuresTravaillees) : null;
  const hMaladie = isObj ? num(opts.heuresMaladie) : 0;
  const hEntreeSortie = isObj ? num(opts.heuresEntreeSortie) : 0;
  const manuelAttendus = isObj ? numNullable(opts.nbTicketsRestaurantAttendus) : null;

  const joursMaladie = hMaladie < 0 ? round2(Math.abs(hMaladie) / hJour) : 0;

  let ratioPresence = 1;
  if (jp !== null) {
    ratioPresence = Math.max(0, Math.min(joursMois, jp)) / joursMois;
  }

  if (manuelAttendus !== null) {
    return {
      joursOuvres,
      joursMois,
      joursOffMois,
      joursMaladie,
      ratioPresence,
      joursCongesPayes: cp,
      joursRecupPriseMois: recupPriseMois,
      isManualAttendus: true,
      ticketsAttendusExact: round2(Math.max(0, manuelAttendus))
    };
  }

  let joursBaseTravailles = joursOuvres;
  if (jp !== null) {
    joursBaseTravailles = Math.max(0, joursOuvres * ratioPresence - joursMaladie);
  } else if (hEntreeSortie < 0 && hTrav !== null) {
    joursBaseTravailles = Math.min(joursOuvres, Math.max(0, round2(hTrav / hJour)));
  } else {
    joursBaseTravailles = Math.max(0, joursOuvres - joursMaladie);
  }

  const ticketsAttendusExact = round2(Math.max(0, joursBaseTravailles - joursOffMois - cp - recupPriseMois));
  return {
    joursOuvres,
    joursMois,
    joursOffMois,
    joursMaladie,
    ratioPresence,
    joursCongesPayes: cp,
    joursRecupPriseMois: recupPriseMois,
    isManualAttendus: false,
    ticketsAttendusExact
  };
}

function moisSuivant(aaaaMm) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(aaaaMm || "").trim());
  if (!match) return null;
  let year = Number.parseInt(match[1], 10);
  let month = Number.parseInt(match[2], 10);
  if (month < 1 || month > 12) return null;
  month += 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}