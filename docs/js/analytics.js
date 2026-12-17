let activeChartModalType = null;
let cacheDonneesAnalytics = [];
let periodeSliderRange = { startMois: null, endMois: null };
let bilanAnneeFiltre = "ALL";

const SLIDER_SESSION_KEY = "paie_periode_slider_range_session";

function chargerPeriodeSliderSession() {
  try {
    const raw = sessionStorage.getItem(SLIDER_SESSION_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      periodeSliderRange = {
        startMois: typeof parsed.startMois === "string" && parsed.startMois ? parsed.startMois : null,
        endMois: typeof parsed.endMois === "string" && parsed.endMois ? parsed.endMois : null
      };
    }
  } catch (_) { }
}

function sauvegarderPeriodeSliderSession() {
  try {
    sessionStorage.setItem(SLIDER_SESSION_KEY, JSON.stringify(periodeSliderRange));
  } catch (_) { }
}

const BILAN_COL = {
  semaine: "#f59e0b",
  we: "#8b5cf6",
  total: "#ef4444",
  normal: "#3b82f6",
  acqHors: "#10b981",
  acqFerie: "#047857",
  prisHors: "#fb923c",
  prisFerie: "#c2410c",
  solde: "#6366f1"
};

const BILAN_JOURS = [
  "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"
];

function bilanFmtH(v) {
  return num(v).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function bilanSigne(v) {
  const r = round2(v);
  return (r > 0 ? "+" : "") + r;
}

function bilanFmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || "");
}

function bilanEsc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

let expandedChartKey = null;
let lastAnalyticsRows = [];
let lastAnalyticsM = null;
let lastAnalyticsAllRows = [];
let sliderStartIdx = 0;
let sliderEndIdx = 0;
let bilanFeriesAnneeFiltre = "ALL";

function basculerVisibiliteAnalytics() {
  const body = document.getElementById("analyticsBody");
  const btn = document.getElementById("btnToggleAnalytics");
  if (!body || !btn) return;
  const hidden = body.classList.toggle("hidden");
  btn.textContent = hidden ? "Afficher" : "Masquer";
}

function afficherTooltipGraphique(evt, title, rows) {
  const tip = document.getElementById("chartTooltip");
  if (!tip) return;
  const rowsHtml = rows.map((r) => `
    <div class="chart-tooltip-row">
      <span class="chart-tooltip-lbl">
        ${r.color ? `<span class="legend-dot" style="background:${r.color}; margin:0;"></span>` : ""}
        <span>${r.label}</span>
      </span>
      <span class="chart-tooltip-val">${r.value}</span>
    </div>
  `).join("");
  tip.innerHTML = `<div class="chart-tooltip-title">${title}</div>${rowsHtml}`;
  tip.classList.remove("hidden");
  deplacerTooltipGraphique(evt);
}

function deplacerTooltipGraphique(evt) {
  const tip = document.getElementById("chartTooltip");
  if (!tip || tip.classList.contains("hidden")) return;
  const pad = 14;
  const rect = tip.getBoundingClientRect();
  let left = evt.clientX + pad;
  let top = evt.clientY + pad;
  if (left + rect.width > window.innerWidth - 10) {
    left = Math.max(10, evt.clientX - rect.width - pad);
  }
  if (top + rect.height > window.innerHeight - 10) {
    top = Math.max(10, evt.clientY - rect.height - pad);
  }
  tip.style.left = left + "px";
  tip.style.top = top + "px";
}

function masquerTooltipGraphique() {
  const tip = document.getElementById("chartTooltip");
  if (tip) tip.classList.add("hidden");
}

function ouvrirModalGraphique(type) {
  activeChartModalType = type;
  const overlay = document.getElementById("chartModalOverlay");
  if (!overlay) return;
  overlay.classList.remove("hidden");
  rendreContenuModalGraphique();
}

function fermerModalGraphique() {
  activeChartModalType = null;
  const overlay = document.getElementById("chartModalOverlay");
  if (overlay) overlay.classList.add("hidden");
  masquerTooltipGraphique();
}

function rendreContenuModalGraphique() {
  if (!activeChartModalType) return;
  const titleEl = document.getElementById("chartModalTitle");
  const legendEl = document.getElementById("chartModalLegend");
  const bodyId = "chartModalBody";
  const filtres = cacheDonneesAnalytics || [];
  const labels = filtres.map((d) => d.mois);

  if (activeChartModalType === "evolution") {
    titleEl.textContent = "1. Évolution mensuelle : Coût salarial, Brut, Net social & Net payé";
    legendEl.innerHTML = `
      <span><i class="legend-dot" style="background:#f97316;"></i>Coût salarial</span>
      <span><i class="legend-dot" style="background:#3b82f6;"></i>Salaire Brut</span>
      <span><i class="legend-dot" style="background:#8b5cf6;"></i>Net social</span>
      <span><i class="legend-dot" style="background:#10b981;"></i>Net payé</span>
    `;
    rendreSvgCourbesMultiples(bodyId, labels, [
      { name: "Coût salarial", color: "#f97316", values: filtres.map((d) => d.coutSalarial) },
      { name: "Salaire Brut", color: "#3b82f6", values: filtres.map((d) => d.brut) },
      { name: "Net social", color: "#8b5cf6", values: filtres.map((d) => d.netSocial) },
      { name: "Net payé", color: "#10b981", values: filtres.map((d) => d.netPaye) }
    ], "€", true, true);
  } else if (activeChartModalType === "decomposition") {
    titleEl.textContent = "2. Décomposition mensuelle du Salaire Brut";
    legendEl.innerHTML = `
      <span><i class="legend-dot" style="background:#10b981;"></i>Net payé</span>
      <span><i class="legend-dot" style="background:#f59e0b;"></i>PAS (Impôt)</span>
      <span><i class="legend-dot" style="background:#06b6d4;"></i>Tickets rest.</span>
      <span><i class="legend-dot" style="background:#ef4444;"></i>Cotisations sal.</span>
    `;
    rendreSvgBarresEmpilees(bodyId, filtres, true);
  } else if (activeChartModalType === "taux") {
    titleEl.textContent = "3. Taux effectifs : Cotisations salariales & PAS (%)";
    legendEl.innerHTML = `
      <span><i class="legend-dot" style="background:#ef4444;"></i>Cotisations / Brut (%)</span>
      <span><i class="legend-dot" style="background:#f59e0b;"></i>PAS / Net imposable (%)</span>
      <span><i class="legend-dot" style="background:#6366f1;"></i>Taux global de retenue (%)</span>
    `;
    rendreSvgCourbesMultiples(bodyId, labels, [
      { name: "Cotisations / Brut", color: "#ef4444", values: filtres.map((d) => d.tauxCotisPct) },
      { name: "PAS / Net imp.", color: "#f59e0b", values: filtres.map((d) => d.tauxPasPct) },
      { name: "Retenue globale", color: "#6366f1", values: filtres.map((d) => d.tauxRetenueGlobalePct) }
    ], "%", true, true);
  } else if (activeChartModalType === "sections") {
    const selMois = document.getElementById("filtreMoisCotisChart");
    const cibleTxt = selMois && selMois.value !== "ALL" ? `Mois ${selMois.value}` : `Cumul période (${filtres.length} mois)`;
    titleEl.textContent = `4. Répartition des cotisations salariales par section — ${cibleTxt}`;
    legendEl.innerHTML = "";
    rendreChartCotisationsSections(bodyId, true);
  }
}

function rendreSvgCourbesMultiples(containerId, labels, series, unit = "€", minZero = true, isLarge = false) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!labels.length) {
    el.innerHTML = `<p class="small" style="padding:16px 0; text-align:center;">Aucune donnée à afficher.</p>`;
    return;
  }

  const W = isLarge ? 1040 : 580;
  const H = isLarge ? 430 : 230;
  const padL = isLarge ? 68 : 56;
  const padR = isLarge ? 24 : 16;
  const padT = isLarge ? 24 : 16;
  const padB = isLarge ? 42 : 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const fontSize = isLarge ? 12 : 10;
  const rBase = isLarge ? 5 : 3.6;

  const allVals = series.flatMap((s) => s.values);
  let minV = minZero ? 0 : Math.min(...allVals);
  let maxV = Math.max(...allVals, 1);
  if (maxV === minV) maxV = minV + 1;
  const span = maxV - minV;

  const xPos = (i) => labels.length === 1 ? padL + plotW / 2 : padL + (i / (labels.length - 1)) * plotW;
  const yPos = (v) => padT + plotH - ((v - minV) / span) * plotH;

  let gridHtml = "";
  const ticks = isLarge ? 6 : 4;
  for (let t = 0; t <= ticks; t++) {
    const val = minV + (span * t) / ticks;
    const y = yPos(val);
    const lbl = unit === "€"
      ? Math.round(val).toLocaleString("fr-FR") + " €"
      : val.toFixed(1).replace(".", ",") + " %";
    gridHtml += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border-card)" stroke-dasharray="3,3" />`;
    gridHtml += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="${fontSize}" fill="var(--text-muted)">${lbl}</text>`;
  }

  let xLabelsHtml = "";
  const stepX = Math.max(1, Math.ceil(labels.length / (isLarge ? 14 : 8)));
  labels.forEach((lbl, i) => {
    if (i % stepX === 0 || i === labels.length - 1) {
      xLabelsHtml += `<text x="${xPos(i)}" y="${H - 12}" text-anchor="middle" font-size="${fontSize}" fill="var(--text-muted)">${lbl}</text>`;
    }
  });

  let linesHtml = "";
  series.forEach((s, sIdx) => {
    const pts = s.values.map((v, i) => `${xPos(i).toFixed(1)},${yPos(v).toFixed(1)}`).join(" ");
    if (s.values.length > 1) {
      linesHtml += `<polyline fill="none" stroke="${s.color}" stroke-width="${isLarge ? 3 : 2.4}" stroke-linejoin="round" stroke-linecap="round" points="${pts}" />`;
    }
    s.values.forEach((v, i) => {
      linesHtml += `<circle class="pt-s-${sIdx}-i-${i}" cx="${xPos(i).toFixed(1)}" cy="${yPos(v).toFixed(1)}" r="${rBase}" fill="${s.color}" stroke="var(--bg-card)" stroke-width="1.5" style="transition: r 0.1s;"></circle>`;
    });
  });

  // Guides verticaux et zones de survol interactives par colonne (mois)
  let hoverHtml = "";
  const slotW = labels.length === 1 ? plotW : plotW / (labels.length - 1);
  labels.forEach((lbl, i) => {
    const cx = xPos(i);
    const xStart = labels.length === 1 ? padL : Math.max(padL, cx - slotW / 2);
    const xEnd = labels.length === 1 ? padL + plotW : Math.min(padL + plotW, cx + slotW / 2);
    const wZone = Math.max(4, xEnd - xStart);

    hoverHtml += `<line class="guide-i-${i}" x1="${cx.toFixed(1)}" y1="${padT}" x2="${cx.toFixed(1)}" y2="${padT + plotH}" stroke="var(--accent-title)" stroke-width="1.5" stroke-dasharray="4,3" opacity="0" pointer-events="none" />`;
    hoverHtml += `<rect class="chart-hover-zone" data-idx="${i}" x="${xStart.toFixed(1)}" y="${padT}" width="${wZone.toFixed(1)}" height="${plotH}" fill="transparent" />`;
  });

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${gridHtml}${xLabelsHtml}${linesHtml}${hoverHtml}</svg>`;

  const svg = el.querySelector("svg");
  if (!svg) return;

  svg.querySelectorAll(".chart-hover-zone").forEach((zone) => {
    const i = Number.parseInt(zone.dataset.idx, 10);
    zone.addEventListener("mouseenter", (evt) => {
      const guide = svg.querySelector(`.guide-i-${i}`);
      if (guide) guide.setAttribute("opacity", "0.85");
      series.forEach((_, sIdx) => {
        const c = svg.querySelector(`.pt-s-${sIdx}-i-${i}`);
        if (c) c.setAttribute("r", String(rBase + 2.6));
      });
      const rows = series.map((s) => {
        const v = s.values[i];
        const valFmt = unit === "€" ? `${fmt(v)} €` : `${v.toFixed(2).replace(".", ",")} %`;
        return { color: s.color, label: s.name, value: valFmt };
      });
      afficherTooltipGraphique(evt, labels[i], rows);
    });
    zone.addEventListener("mousemove", (evt) => {
      deplacerTooltipGraphique(evt);
    });
    zone.addEventListener("mouseleave", () => {
      const guide = svg.querySelector(`.guide-i-${i}`);
      if (guide) guide.setAttribute("opacity", "0");
      series.forEach((_, sIdx) => {
        const c = svg.querySelector(`.pt-s-${sIdx}-i-${i}`);
        if (c) c.setAttribute("r", String(rBase));
      });
      masquerTooltipGraphique();
    });
  });
}

function rendreSvgBarresEmpilees(containerId, items, isLarge = false) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!items.length) {
    el.innerHTML = `<p class="small" style="padding:16px 0; text-align:center;">Aucune donnée à afficher.</p>`;
    return;
  }

  const W = isLarge ? 1040 : 580;
  const H = isLarge ? 430 : 230;
  const padL = isLarge ? 68 : 56;
  const padR = isLarge ? 24 : 16;
  const padT = isLarge ? 24 : 16;
  const padB = isLarge ? 42 : 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const fontSize = isLarge ? 12 : 10;

  const maxBrut = Math.max(...items.map((d) => Math.max(d.brut, d.netPaye + d.pas + d.montantTicketsMois + d.cotisations)), 1);
  const yPos = (v) => padT + plotH - (v / maxBrut) * plotH;

  let gridHtml = "";
  const ticks = isLarge ? 6 : 4;
  for (let t = 0; t <= ticks; t++) {
    const val = (maxBrut * t) / ticks;
    const y = yPos(val);
    gridHtml += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border-card)" stroke-dasharray="3,3" />`;
    gridHtml += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="${fontSize}" fill="var(--text-muted)">${Math.round(val).toLocaleString("fr-FR")} €</text>`;
  }

  const slotW = plotW / items.length;
  const barW = Math.min(isLarge ? 56 : 34, Math.max(10, slotW * 0.62));
  const stepX = Math.max(1, Math.ceil(items.length / (isLarge ? 14 : 8)));
  let barsHtml = "";

  items.forEach((d, i) => {
    const cx = padL + slotW * (i + 0.5);
    const x = cx - barW / 2;
    const slotX = padL + slotW * i;
    const segments = [
      { label: "Net payé", val: Math.max(0, d.netPaye), color: "#10b981" },
      { label: "PAS (Impôt)", val: Math.max(0, d.pas), color: "#f59e0b" },
      { label: "Tickets rest.", val: Math.max(0, d.montantTicketsMois), color: "#06b6d4" },
      { label: "Cotisations sal.", val: Math.max(0, d.cotisations), color: "#ef4444" }
    ];

    barsHtml += `<g class="chart-bar-slot" data-idx="${i}">`;
    barsHtml += `<rect class="slot-bg" x="${slotX.toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`;

    let cumul = 0;
    segments.forEach((seg) => {
      if (seg.val <= 0) return;
      const yTop = yPos(cumul + seg.val);
      const yBot = yPos(cumul);
      const h = Math.max(1, yBot - yTop);
      barsHtml += `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${seg.color}" />`;
      cumul += seg.val;
    });

    barsHtml += `</g>`;

    if (i % stepX === 0 || i === items.length - 1) {
      barsHtml += `<text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="${fontSize}" fill="var(--text-muted)">${d.mois}</text>`;
    }
  });

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${gridHtml}${barsHtml}</svg>`;

  const svg = el.querySelector("svg");
  if (!svg) return;

  svg.querySelectorAll(".chart-bar-slot").forEach((grp) => {
    const i = Number.parseInt(grp.dataset.idx, 10);
    const d = items[i];
    grp.addEventListener("mouseenter", (evt) => {
      const brutRef = d.brut > 0 ? d.brut : 1;
      const rows = [
        { color: "#3b82f6", label: "Salaire Brut", value: `${fmt(d.brut)} € (100 %)` },
        { color: "#10b981", label: "Net payé", value: `${fmt(d.netPaye)} € (${((d.netPaye / brutRef) * 100).toFixed(1)} %)` },
        { color: "#f59e0b", label: "PAS (Impôt)", value: `${fmt(d.pas)} € (${((d.pas / brutRef) * 100).toFixed(1)} %)` },
        { color: "#06b6d4", label: "Tickets rest.", value: `${d.montantTicketsMois} € (${((d.montantTicketsMois / brutRef) * 100).toFixed(1)} %)` },
        { color: "#ef4444", label: "Cotisations sal.", value: `${fmt(d.cotisations)} € (${((d.cotisations / brutRef) * 100).toFixed(1)} %)` }
      ];
      afficherTooltipGraphique(evt, d.mois, rows);
    });
    grp.addEventListener("mousemove", (evt) => deplacerTooltipGraphique(evt));
    grp.addEventListener("mouseleave", () => masquerTooltipGraphique());
  });
}

function rendreChartCotisationsSections(targetContainerId = "chartCotisationsSections", isLarge = false) {
  const el = document.getElementById(targetContainerId);
  const selMois = document.getElementById("filtreMoisCotisChart");
  if (!el || !selMois) return;

  const cible = selMois.value;
  const subset = cible === "ALL"
    ? cacheDonneesAnalytics
    : cacheDonneesAnalytics.filter((d) => d.mois === cible);

  if (!subset.length) {
    el.innerHTML = `<p class="small" style="padding:16px 0; text-align:center;">Aucune cotisation détaillée disponible.</p>`;
    return;
  }

  const mapSec = new Map();
  subset.forEach((d) => {
    (d.cotisSource || []).forEach((c) => {
      const sec = String(c.section || "Autres").trim() || "Autres";
      mapSec.set(sec, round2((mapSec.get(sec) || 0) + num(c.montant)));
    });
  });

  const entries = [...mapSec.entries()]
    .filter(([, val]) => val !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));

  if (!entries.length) {
    el.innerHTML = `<p class="small" style="padding:16px 0; text-align:center;">Aucune cotisation chiffrée sur cette sélection.</p>`;
    return;
  }

  const totalSec = entries.reduce((acc, [, v]) => acc + Math.max(0, v), 0) || 1;
  const maxVal = Math.max(...entries.map(([, v]) => Math.abs(v)), 1);
  const colors = ["#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#6366f1", "#64748b"];

  const rowH = isLarge ? 38 : 28;
  const W = isLarge ? 1040 : 580;
  const H = Math.max(isLarge ? 220 : 140, entries.length * rowH + 28);
  const labelW = isLarge ? 260 : 145;
  const valW = isLarge ? 155 : 115;
  const barMaxW = W - labelW - valW - 16;
  const barH = isLarge ? 22 : 15;
  const fontSize = isLarge ? 13 : 11;

  let rowsSvg = "";
  entries.forEach(([sec, val], idx) => {
    const y = 14 + idx * rowH;
    const w = Math.max(2, (Math.abs(val) / maxVal) * barMaxW);
    const partPct = (Math.max(0, val) / totalSec) * 100;
    const col = colors[idx % colors.length];
    const maxChars = isLarge ? 38 : 21;
    const secShort = sec.length > maxChars ? sec.slice(0, maxChars - 1) + "…" : sec;

    rowsSvg += `
      <g class="chart-sec-row" data-idx="${idx}">
        <rect class="sec-bg" x="4" y="${y}" width="${W - 8}" height="${rowH - 4}" rx="6" fill="var(--border-card)" opacity="0" />
        <text x="${labelW - 10}" y="${y + (barH / 2) + 6}" text-anchor="end" font-size="${fontSize}" font-weight="600" fill="var(--text-label)">${secShort}</text>
        <rect x="${labelW}" y="${y + 3}" width="${barMaxW}" height="${barH}" rx="5" fill="var(--border-card)" opacity="0.35" />
        <rect x="${labelW}" y="${y + 3}" width="${w.toFixed(1)}" height="${barH}" rx="5" fill="${col}" />
        <text x="${labelW + barMaxW + 10}" y="${y + (barH / 2) + 6}" text-anchor="start" font-size="${fontSize}" font-weight="700" fill="var(--text-main)">${fmt(val)} € (${partPct.toFixed(1)}%)</text>
      </g>
    `;
  });

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${rowsSvg}</svg>`;

  const svg = el.querySelector("svg");
  if (!svg) return;

  svg.querySelectorAll(".chart-sec-row").forEach((grp) => {
    const idx = Number.parseInt(grp.dataset.idx, 10);
    const [sec, val] = entries[idx];
    const partPct = (Math.max(0, val) / totalSec) * 100;
    const col = colors[idx % colors.length];
    grp.addEventListener("mouseenter", (evt) => {
      afficherTooltipGraphique(evt, sec, [
        { color: col, label: "Montant cotisations", value: `${fmt(val)} €` },
        { color: null, label: "Part du total", value: `${partPct.toFixed(2).replace(".", ",")} %` },
        { color: null, label: "Total toutes sections", value: `${fmt(totalSec)} €` }
      ]);
    });
    grp.addEventListener("mousemove", (evt) => deplacerTooltipGraphique(evt));
    grp.addEventListener("mouseleave", () => masquerTooltipGraphique());
  });
}
function rafraichirVuePeriode() {
  if (typeof rendreAnalytics === "function" && document.getElementById("panelAnalytics")) {
    rendreAnalytics();
  }
  if (typeof rendreBilanFeriesRecup === "function" && document.getElementById("panelBilanFeries")) {
    rendreBilanFeriesRecup();
  }
}

function appliquerRaccourciAnneeAnalytics() {
  const m = getMetriquesRef();
  const liste = Array.isArray(docJson.mois) ? docJson.mois : [];
  const tri = [...liste]
    .sort((a, b) => String(a.mois).localeCompare(String(b.mois)))
    .map((r) => enrichirMoisPourAnalyse(r, m));

  const selAnnee = document.getElementById("filtreAnneeAnalytics");
  const val = selAnnee ? selAnnee.value : "ALL";
  if (!tri.length) {
    periodeSliderRange = { startMois: null, endMois: null };
  } else if (val === "ALL") {
    periodeSliderRange = { startMois: tri[0].mois, endMois: tri[tri.length - 1].mois };
  } else {
    const sub = tri.filter((d) => d.annee === val);
    if (sub.length) {
      periodeSliderRange = { startMois: sub[0].mois, endMois: sub[sub.length - 1].mois };
    }
  }
  sauvegarderPeriodeSliderSession();
  rafraichirVuePeriode();
}

function onSliderPeriodeChange(source) {
  const m = getMetriquesRef();
  const liste = Array.isArray(docJson.mois) ? docJson.mois : [];
  const tri = [...liste]
    .sort((a, b) => String(a.mois).localeCompare(String(b.mois)))
    .map((r) => enrichirMoisPourAnalyse(r, m));
  if (!tri.length) return;

  const inpStart = document.getElementById("sliderMoisDebut");
  const inpEnd = document.getElementById("sliderMoisFin");
  let idxStart = Number.parseInt(inpStart.value, 10) || 0;
  let idxEnd = Number.parseInt(inpEnd.value, 10) || 0;

  if (source === "start" && idxStart > idxEnd) {
    idxEnd = idxStart;
    inpEnd.value = idxEnd;
  } else if (source === "end" && idxEnd < idxStart) {
    idxStart = idxEnd;
    inpStart.value = idxStart;
  }

  periodeSliderRange = {
    startMois: tri[idxStart].mois,
    endMois: tri[idxEnd].mois
  };
  sauvegarderPeriodeSliderSession();

  const selAnnee = document.getElementById("filtreAnneeAnalytics");
  if (selAnnee) {
    if (idxStart === 0 && idxEnd === tri.length - 1) {
      selAnnee.value = "ALL";
    } else if (tri[idxStart].annee === tri[idxEnd].annee) {
      const an = tri[idxStart].annee;
      const allAn = tri.filter((d) => d.annee === an);
      selAnnee.value = allAn.length === (idxEnd - idxStart + 1) ? an : "CUSTOM";
    } else {
      selAnnee.value = "CUSTOM";
    }
  }

  rafraichirVuePeriode();
}

function synchroniserSliderPeriode(tri) {
  if (!periodeSliderRange.startMois && !periodeSliderRange.endMois) {
    chargerPeriodeSliderSession();
  }

  const inpStart = document.getElementById("sliderMoisDebut");
  const inpEnd = document.getElementById("sliderMoisFin");
  const fillEl = document.getElementById("sliderPeriodeFill");
  const lblRange = document.getElementById("sliderPeriodeLabel");
  const lblCount = document.getElementById("sliderPeriodeCount");
  const selAnnee = document.getElementById("filtreAnneeAnalytics");

  let idxStart = 0;
  let idxEnd = Math.max(0, tri.length - 1);

  if (tri.length > 0) {
    const foundStart = periodeSliderRange.startMois
      ? tri.findIndex((d) => d.mois === periodeSliderRange.startMois)
      : 0;
    const foundEnd = periodeSliderRange.endMois
      ? tri.findIndex((d) => d.mois === periodeSliderRange.endMois)
      : tri.length - 1;
    idxStart = foundStart >= 0 ? foundStart : 0;
    idxEnd = foundEnd >= 0 ? foundEnd : tri.length - 1;
    if (idxStart > idxEnd) idxStart = idxEnd;
    periodeSliderRange = { startMois: tri[idxStart].mois, endMois: tri[idxEnd].mois };
  } else {
    periodeSliderRange = { startMois: null, endMois: null };
  }
  sauvegarderPeriodeSliderSession();

  if (inpStart && inpEnd) {
    const maxIdx = Math.max(0, tri.length - 1);
    inpStart.min = 0;
    inpStart.max = maxIdx;
    inpStart.value = idxStart;
    inpEnd.min = 0;
    inpEnd.max = maxIdx;
    inpEnd.value = idxEnd;
    inpStart.disabled = tri.length <= 1;
    inpEnd.disabled = tri.length <= 1;

    if (fillEl) {
      if (maxIdx === 0) {
        fillEl.style.left = "0%";
        fillEl.style.width = "100%";
      } else {
        const p1 = (idxStart / maxIdx) * 100;
        const p2 = (idxEnd / maxIdx) * 100;
        fillEl.style.left = `${p1}%`;
        fillEl.style.width = `${Math.max(0, p2 - p1)}%`;
      }
    }
  }

  if (selAnnee) {
    const annees = [...new Set(tri.map((d) => d.annee))].sort();
    selAnnee.innerHTML =
      `<option value="ALL">Toutes les années (${tri.length} mois)</option>` +
      annees.map((a) => `<option value="${a}">Année ${a}</option>`).join("") +
      `<option value="CUSTOM" disabled>Plage personnalisée</option>`;

    if (tri.length === 0 || (idxStart === 0 && idxEnd === tri.length - 1)) {
      selAnnee.value = "ALL";
    } else if (
      tri[idxStart].annee === tri[idxEnd].annee &&
      tri.filter((d) => d.annee === tri[idxStart].annee).length === (idxEnd - idxStart + 1)
    ) {
      selAnnee.value = tri[idxStart].annee;
    } else {
      selAnnee.value = "CUSTOM";
    }
  }

  const filtres = tri.length > 0 ? tri.slice(idxStart, idxEnd + 1) : [];

  if (lblRange && lblCount) {
    if (!filtres.length) {
      lblRange.textContent = "Plage : —";
      lblCount.textContent = "0 mois";
    } else if (filtres.length === 1) {
      lblRange.textContent = `Mois : ${filtres[0].mois}`;
      lblCount.textContent = "1 mois";
    } else {
      lblRange.textContent = `${filtres[0].mois} → ${filtres[filtres.length - 1].mois}`;
      lblCount.textContent = `${filtres.length} mois`;
    }
  }

  return filtres;
}

function rendreAnalytics() {
  if (!periodeSliderRange.startMois && !periodeSliderRange.endMois) {
    chargerPeriodeSliderSession();
  }

  const m = getMetriquesRef();
  const liste = Array.isArray(docJson.mois) ? docJson.mois : [];
  const tri = [...liste]
    .sort((a, b) => String(a.mois).localeCompare(String(b.mois)))
    .map((r) => enrichirMoisPourAnalyse(r, m));

  const inpStart = document.getElementById("sliderMoisDebut");
  const inpEnd = document.getElementById("sliderMoisFin");
  const fillEl = document.getElementById("sliderPeriodeFill");
  const lblRange = document.getElementById("sliderPeriodeLabel");
  const lblCount = document.getElementById("sliderPeriodeCount");

  let idxStart = 0;
  let idxEnd = Math.max(0, tri.length - 1);

  if (tri.length > 0) {
    const foundStart = periodeSliderRange.startMois
      ? tri.findIndex((d) => d.mois === periodeSliderRange.startMois)
      : 0;
    const foundEnd = periodeSliderRange.endMois
      ? tri.findIndex((d) => d.mois === periodeSliderRange.endMois)
      : tri.length - 1;
    idxStart = foundStart >= 0 ? foundStart : 0;
    idxEnd = foundEnd >= 0 ? foundEnd : tri.length - 1;
    if (idxStart > idxEnd) idxStart = idxEnd;
    periodeSliderRange = { startMois: tri[idxStart].mois, endMois: tri[idxEnd].mois };
  } else {
    periodeSliderRange = { startMois: null, endMois: null };
  }

  if (inpStart && inpEnd) {
    const maxIdx = Math.max(0, tri.length - 1);
    inpStart.min = 0;
    inpStart.max = maxIdx;
    inpStart.value = idxStart;
    inpEnd.min = 0;
    inpEnd.max = maxIdx;
    inpEnd.value = idxEnd;
    inpStart.disabled = tri.length <= 1;
    inpEnd.disabled = tri.length <= 1;

    if (fillEl) {
      if (maxIdx === 0) {
        fillEl.style.left = "0%";
        fillEl.style.width = "100%";
      } else {
        const p1 = (idxStart / maxIdx) * 100;
        const p2 = (idxEnd / maxIdx) * 100;
        fillEl.style.left = `${p1}%`;
        fillEl.style.width = `${Math.max(0, p2 - p1)}%`;
      }
    }
  }

  // Mise à jour du sélecteur d'année (raccourci + état personnalisé)
  const selAnnee = document.getElementById("filtreAnneeAnalytics");
  if (selAnnee) {
    const annees = [...new Set(tri.map((d) => d.annee))].sort();
    selAnnee.innerHTML =
      `<option value="ALL">Toutes les années (${tri.length} mois)</option>` +
      annees.map((a) => `<option value="${a}">Année ${a}</option>`).join("") +
      `<option value="CUSTOM" disabled>Plage personnalisée</option>`;

    if (tri.length === 0 || (idxStart === 0 && idxEnd === tri.length - 1)) {
      selAnnee.value = "ALL";
    } else if (tri[idxStart].annee === tri[idxEnd].annee && tri.filter((d) => d.annee === tri[idxStart].annee).length === (idxEnd - idxStart + 1)) {
      selAnnee.value = tri[idxStart].annee;
    } else {
      selAnnee.value = "CUSTOM";
    }
  }

  const filtres = tri.length > 0 ? tri.slice(idxStart, idxEnd + 1) : [];
  cacheDonneesAnalytics = filtres;

  if (lblRange && lblCount) {
    if (!filtres.length) {
      lblRange.textContent = "Plage : —";
      lblCount.textContent = "0 mois";
    } else if (filtres.length === 1) {
      lblRange.textContent = `Mois : ${filtres[0].mois}`;
      lblCount.textContent = "1 mois";
    } else {
      lblRange.textContent = `${filtres[0].mois} → ${filtres[filtres.length - 1].mois}`;
      lblCount.textContent = `${filtres.length} mois`;
    }
  }

  // Mise à jour du sélecteur de mois pour le graphique des cotisations par section
  const selMoisCotis = document.getElementById("filtreMoisCotisChart");
  if (selMoisCotis) {
    const prevMois = selMoisCotis.value || "ALL";
    selMoisCotis.innerHTML = `<option value="ALL">Cumul période (${filtres.length} mois)</option>` +
      filtres.map((d) => `<option value="${d.mois}">${d.mois}</option>`).join("");
    selMoisCotis.value = filtres.some((d) => d.mois === prevMois) ? prevMois : "ALL";
  }

  // 1. KPIs
  const kpiContainer = document.getElementById("analyticsKpis");
  if (kpiContainer) {
    if (!filtres.length) {
      kpiContainer.innerHTML = `<div class="kpi-card"><span class="kpi-label">Aucune donnée</span><span class="kpi-val">—</span><span class="kpi-sub">Ajoutez ou importez des bulletins pour activer l'analyse.</span></div>`;
    } else {
      const n = filtres.length;
      const sumHTrav = round2(filtres.reduce((a, d) => a + d.heuresTravaillees, 0));
      const sumHPay = round2(filtres.reduce((a, d) => a + d.heuresPayees, 0));
      const sumHAst = round2(filtres.reduce((a, d) => a + d.heuresAstreinte, 0));
      const diffHMaladie = round2(sumHPay - sumHTrav);
      const sumPlafondSS = round2(filtres.reduce((a, d) => a + d.plafondSS, 0));
      const sumBaseSS = round2(filtres.reduce((a, d) => a + d.baseSS, 0));
      const sumBrut = round2(filtres.reduce((a, d) => a + d.brut, 0));
      const sumCotisPat = round2(filtres.reduce((a, d) => a + d.cotisationsPatronales, 0));
      const sumCoutSal = round2(filtres.reduce((a, d) => a + d.coutSalarial, 0));
      const sumCotis = round2(filtres.reduce((a, d) => a + d.cotisations, 0));
      const sumNetSocial = round2(filtres.reduce((a, d) => a + d.netSocial, 0));
      const sumNetImp = round2(filtres.reduce((a, d) => a + d.netImposable, 0));
      const sumPas = round2(filtres.reduce((a, d) => a + d.pas, 0));
      const sumNetPaye = round2(filtres.reduce((a, d) => a + d.netPaye, 0));
      const dernier = filtres[filtres.length - 1];
      const avantDernier = filtres.length >= 2 ? filtres[filtres.length - 2] : null;
      const diffDernier = avantDernier ? round2(dernier.netPaye - avantDernier.netPaye) : null;
      const tauxCotisMoy = sumBrut > 0 ? (sumCotis / sumBrut) * 100 : 0;
      const tauxPasMoy = sumNetImp > 0 ? (sumPas / sumNetImp) * 100 : 0;
      const ratioNetBrut = sumBrut > 0 ? (sumNetPaye / sumBrut) * 100 : 0;

      kpiContainer.innerHTML = `
        <div class="kpi-card">
          <span class="kpi-label">Net payé moyen / mois</span>
          <span class="kpi-val" style="color:var(--ok-text);">${fmt(sumNetPaye / n)} €</span>
          <span class="kpi-sub">Dernier (${dernier.mois}) : <strong>${fmt(dernier.netPaye)} €</strong>${diffDernier !== null ? ` (${diffDernier >= 0 ? "+" : ""}${fmt(diffDernier)} €)` : ""}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Cumul Net payé</span>
          <span class="kpi-val">${fmt(sumNetPaye)} €</span>
          <span class="kpi-sub"><strong>${ratioNetBrut.toFixed(1)} %</strong> du Brut (${fmt(sumBrut)} €)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Cumul Coût salarial</span>
          <span class="kpi-val">${fmt(sumCoutSal)} €</span>
          <span class="kpi-sub">Brut ${fmt(sumBrut)} € + Cotisations pat. <strong>${fmt(sumCotisPat)} €</strong></span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Cumul Heures (Trav. / Payées)</span>
          <span class="kpi-val">${fmt(sumHTrav)} h / ${fmt(sumHPay)} h</span>
          <span class="kpi-sub">${diffHMaladie > 0 ? `Dont ${fmt(diffHMaladie)} h maladie/abs. payées` : "Aucune heure d'absence maladie"}</span>
          <span class="kpi-sub">${sumHAst > 0 ? `Cumul astreintes : <strong>${fmt(sumHAst)} h</strong>` : "Aucune heure d'astreinte"}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Cumul Base SS / Plafond SS</span>
          <span class="kpi-val">${fmt(sumBaseSS)} €</span>
          <span class="kpi-sub">Plafond SS cumulé : <strong>${fmt(sumPlafondSS)} €</strong></span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Cumul Net imposable</span>
          <span class="kpi-val">${fmt(sumNetImp)} €</span>
          <span class="kpi-sub">Net social cumulé : ${fmt(sumNetSocial)} €</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Taux moyen cotis. / PAS</span>
          <span class="kpi-val">${tauxCotisMoy.toFixed(2)} % · ${tauxPasMoy.toFixed(2)} %</span>
          <span class="kpi-sub">Cotisations sal. ${fmt(sumCotis)} € · PAS ${fmt(sumPas)} €</span>
        </div>
      `;
    }
  }

  // 2. Graphiques SVG
  const labels = filtres.map((d) => d.mois);
  rendreSvgCourbesMultiples("chartEvolutionSalaires", labels, [
    { name: "Coût salarial", color: "#f97316", values: filtres.map((d) => d.coutSalarial) },
    { name: "Salaire Brut", color: "#3b82f6", values: filtres.map((d) => d.brut) },
    { name: "Net social", color: "#8b5cf6", values: filtres.map((d) => d.netSocial) },
    { name: "Net payé", color: "#10b981", values: filtres.map((d) => d.netPaye) }
  ], "€", true);

  rendreSvgBarresEmpilees("chartDecompositionBrut", filtres);

  rendreSvgCourbesMultiples("chartTauxEffectifs", labels, [
    { name: "Cotisations / Brut", color: "#ef4444", values: filtres.map((d) => d.tauxCotisPct) },
    { name: "PAS / Net imp.", color: "#f59e0b", values: filtres.map((d) => d.tauxPasPct) },
    { name: "Retenue globale", color: "#6366f1", values: filtres.map((d) => d.tauxRetenueGlobalePct) }
  ], "%", true);

  rendreChartCotisationsSections();
  rendreContenuModalGraphique();

  // 3. Tableau récapitulatif annuel (filtré selon la période sélectionnée)
  const tbodyAnnuel = document.getElementById("tbodyAnnuel");
  if (tbodyAnnuel) {
    tbodyAnnuel.innerHTML = "";
    if (!filtres.length) {
      tbodyAnnuel.innerHTML = `<tr><td colspan="16" style="text-align:center; color:var(--text-muted); padding:12px;">Aucune donnée annuelle disponible.</td></tr>`;
      return;
    }

    const parAnnee = new Map();
    filtres.forEach((d) => {
      if (!parAnnee.has(d.annee)) parAnnee.set(d.annee, []);
      parAnnee.get(d.annee).push(d);
    });

    [...parAnnee.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([an, rowsAn]) => {
      const nbM = rowsAn.length;
      const totHTrav = round2(rowsAn.reduce((a, x) => a + x.heuresTravaillees, 0));
      const totHPay = round2(rowsAn.reduce((a, x) => a + x.heuresPayees, 0));
      const totPlafondSS = round2(rowsAn.reduce((a, x) => a + x.plafondSS, 0));
      const totBaseSS = round2(rowsAn.reduce((a, x) => a + x.baseSS, 0));
      const totBrut = round2(rowsAn.reduce((a, x) => a + x.brut, 0));
      const totCotisPat = round2(rowsAn.reduce((a, x) => a + x.cotisationsPatronales, 0));
      const totCoutSal = round2(rowsAn.reduce((a, x) => a + x.coutSalarial, 0));
      const totCotis = round2(rowsAn.reduce((a, x) => a + x.cotisations, 0));
      const totNetSoc = round2(rowsAn.reduce((a, x) => a + x.netSocial, 0));
      const totNetImp = round2(rowsAn.reduce((a, x) => a + x.netImposable, 0));
      const totPas = round2(rowsAn.reduce((a, x) => a + x.pas, 0));
      const totTr = round2(rowsAn.reduce((a, x) => a + x.montantTicketsMois, 0));
      const totNetPaye = round2(rowsAn.reduce((a, x) => a + x.netPaye, 0));

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${an}</strong></td>
        <td>${nbM}</td>
        <td>${fmt(totHTrav)} h</td>
        <td><strong>${fmt(totHPay)} h</strong></td>
        <td>${fmt(totPlafondSS)} €</td>
        <td><strong>${fmt(totBaseSS)} €</strong></td>
        <td>${fmt(totBrut)} €</td>
        <td>${fmt(totCotisPat)} €</td>
        <td><strong>${fmt(totCoutSal)} €</strong></td>
        <td>${fmt(totCotis)} €</td>
        <td>${fmt(totNetSoc)} €</td>
        <td><strong>${fmt(totNetImp)} €</strong></td>
        <td>${fmt(totPas)} €</td>
        <td>${fmt(totTr)} €</td>
        <td class="ok">${fmt(totNetPaye)} €</td>
        <td>${fmt(totNetPaye / nbM)} €</td>
      `;
      tbodyAnnuel.appendChild(tr);
    });
  }
}

function basculerBilanFeries() {
  const body = document.getElementById("bilanFeriesBody");
  const btn = document.getElementById("btnToggleBilanFeries");
  if (!body) return;
  body.classList.toggle("hidden");
  if (btn) btn.textContent = body.classList.contains("hidden") ? "Afficher" : "Masquer";
}

function changerAnneeBilanFeries() {
  const sel = document.getElementById("bilanFeriesAnnee");
  bilanAnneeFiltre = sel ? sel.value : "ALL";
  rendreBilanFeriesRecup();
}

function collecterBilanAstreintesRecups() {
  const jours = [];
  (Array.isArray(docJson.astreintes) ? docJson.astreintes : []).forEach((a) => {
    const dates = Array.isArray(a.dates) ? a.dates : [];
    const moisPaie = String(a.moisPaie || "").trim() || (dates[0] ? String(dates[0]).slice(0, 7) : "");
    detaillerHeuresAstreinteParJour(dates).forEach((j) => jours.push({ ...j, moisPaie }));
  });
  const recups = [];
  const map = getRecuperationsMap();
  Object.keys(map).sort().forEach((iso) => {
    const it = getRecuperationPourDate(iso);
    if (it) recups.push({ iso, type: it.type, heures: it.heures, ferie: estJourFerie(iso) });
  });
  return { jours, recups };
}

function bilanPlageMois(debut, fin) {
  const out = [];
  if (!debut || !fin) return out;
  let y = Number.parseInt(debut.slice(0, 4), 10);
  let m = Number.parseInt(debut.slice(5, 7), 10);
  const yF = Number.parseInt(fin.slice(0, 4), 10);
  const mF = Number.parseInt(fin.slice(5, 7), 10);
  let garde = 0;
  while ((y < yF || (y === yF && m <= mF)) && garde++ < 600) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

function bilanMessageVide(el, msg) {
  el.innerHTML = `<p class="small" style="padding:22px 0; text-align:center;">${msg}</p>`;
}

function bilanSvgBarres(containerId, labels, slots, line, msgVide) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!labels.length) { bilanMessageVide(el, msgVide || "Aucune donnée à afficher."); return; }

  const W = 580, H = 230, padL = 50, padR = 16, padT = 16, padB = 34, fs = 10;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const sums = slots.flatMap((s) => s.bars.map((b) => b.segs.reduce((a, x) => a + x.val, 0)));
  const lineVals = line ? line.values : [];
  const maxV = Math.max(...sums, ...lineVals, 1);
  const minV = Math.min(0, ...lineVals);
  const span = (maxV - minV) || 1;
  const yPos = (v) => padT + plotH - ((v - minV) / span) * plotH;

  let grid = "";
  for (let t = 0; t <= 4; t++) {
    const val = minV + (span * t) / 4;
    const y = yPos(val);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border-card)" stroke-dasharray="3,3" />`;
    grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="${fs}" fill="var(--text-muted)">${bilanFmtH(val)} h</text>`;
  }
  if (minV < 0) {
    grid += `<line x1="${padL}" y1="${yPos(0)}" x2="${W - padR}" y2="${yPos(0)}" stroke="var(--text-muted)" stroke-width="1.2" />`;
  }

  const slotW = plotW / labels.length;
  const nb = Math.max(...slots.map((s) => s.bars.length), 1);
  const barW = Math.min(30, (slotW * 0.8 - (nb - 1) * 3) / nb);
  const totW = nb * barW + (nb - 1) * 3;
  const stepX = Math.max(1, Math.ceil(labels.length / 8));
  let bars = "", pts = [];

  labels.forEach((lbl, i) => {
    const cx = padL + slotW * (i + 0.5);
    bars += `<g class="chart-bar-slot" data-idx="${i}"><rect class="slot-bg" x="${(padL + slotW * i).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />`;
    slots[i].bars.forEach((b, bi) => {
      const x = cx - totW / 2 + bi * (barW + 3);
      let cum = 0;
      b.segs.forEach((seg) => {
        if (seg.val <= 0) return;
        const yT = yPos(cum + seg.val), yB = yPos(cum);
        bars += `<rect x="${x.toFixed(1)}" y="${yT.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, yB - yT).toFixed(1)}" fill="${seg.color}" rx="1.5" />`;
        cum += seg.val;
      });
    });
    bars += `</g>`;
    if (i % stepX === 0 || i === labels.length - 1) {
      bars += `<text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="${fs}" fill="var(--text-muted)">${lbl}</text>`;
    }
    if (line) pts.push(`${cx.toFixed(1)},${yPos(line.values[i]).toFixed(1)}`);
  });

  let lineHtml = "";
  if (line) {
    if (pts.length > 1) lineHtml += `<polyline fill="none" stroke="${line.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(" ")}" pointer-events="none" />`;
    pts.forEach((p) => {
      const [px, py] = p.split(",");
      lineHtml += `<circle cx="${px}" cy="${py}" r="3.6" fill="${line.color}" stroke="var(--bg-card)" stroke-width="1.5" pointer-events="none" />`;
    });
  }

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${grid}${bars}${lineHtml}</svg>`;
  el.querySelectorAll(".chart-bar-slot").forEach((grp) => {
    const i = Number.parseInt(grp.dataset.idx, 10);
    grp.addEventListener("mouseenter", (evt) => afficherTooltipGraphique(evt, labels[i], slots[i].rows));
    grp.addEventListener("mousemove", (evt) => deplacerTooltipGraphique(evt));
    grp.addEventListener("mouseleave", () => masquerTooltipGraphique());
  });
}

function bilanSvgLignes(containerId, labels, series, msgVide) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!labels.length) { bilanMessageVide(el, msgVide || "Aucune donnée à afficher."); return; }

  const W = 580, H = 230, padL = 50, padR = 16, padT = 16, padB = 34, fs = 10;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const maxV = Math.max(...series.flatMap((s) => s.values), 1);
  const yPos = (v) => padT + plotH - (v / maxV) * plotH;
  const xPos = (i) => labels.length === 1 ? padL + plotW / 2 : padL + (i / (labels.length - 1)) * plotW;

  let grid = "";
  for (let t = 0; t <= 4; t++) {
    const val = (maxV * t) / 4;
    const y = yPos(val);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border-card)" stroke-dasharray="3,3" />`;
    grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="${fs}" fill="var(--text-muted)">${bilanFmtH(val)} h</text>`;
  }
  const stepX = Math.max(1, Math.ceil(labels.length / 8));
  let xl = "";
  labels.forEach((lbl, i) => {
    if (i % stepX === 0 || i === labels.length - 1) xl += `<text x="${xPos(i).toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="${fs}" fill="var(--text-muted)">${lbl}</text>`;
  });

  let lines = "";
  series.forEach((s) => {
    const pts = s.values.map((v, i) => `${xPos(i).toFixed(1)},${yPos(v).toFixed(1)}`).join(" ");
    if (s.values.length > 1) lines += `<polyline fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${pts}" />`;
    s.values.forEach((v, i) => {
      lines += `<circle cx="${xPos(i).toFixed(1)}" cy="${yPos(v).toFixed(1)}" r="3.6" fill="${s.color}" stroke="var(--bg-card)" stroke-width="1.5" />`;
    });
  });

  const slotW = labels.length === 1 ? plotW : plotW / (labels.length - 1);
  let hover = "";
  labels.forEach((lbl, i) => {
    const cx = xPos(i);
    const x0 = labels.length === 1 ? padL : Math.max(padL, cx - slotW / 2);
    const x1 = labels.length === 1 ? padL + plotW : Math.min(padL + plotW, cx + slotW / 2);
    hover += `<rect class="chart-hover-zone" data-idx="${i}" x="${x0.toFixed(1)}" y="${padT}" width="${Math.max(4, x1 - x0).toFixed(1)}" height="${plotH}" fill="transparent" />`;
  });

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${grid}${xl}${lines}${hover}</svg>`;
  el.querySelectorAll(".chart-hover-zone").forEach((z) => {
    const i = Number.parseInt(z.dataset.idx, 10);
    z.addEventListener("mouseenter", (evt) => afficherTooltipGraphique(evt, labels[i], series.map((s) => ({ color: s.color, label: s.name, value: `${s.values[i]} h` }))));
    z.addEventListener("mousemove", (evt) => deplacerTooltipGraphique(evt));
    z.addEventListener("mouseleave", () => masquerTooltipGraphique());
  });
}

function bilanSvgDonut(containerId, segs, centreTitre, msgVide) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const total = segs.reduce((a, s) => a + s.val, 0);
  if (total <= 0) { bilanMessageVide(el, msgVide || "Aucune heure d'astreinte à afficher."); return; }

  const W = 580, H = 230, cx = 125, cy = 115, r = 72, sw = 30;
  const C = 2 * Math.PI * r;
  let off = 0, arcs = "";
  segs.forEach((s, i) => {
    if (s.val <= 0) return;
    const len = (s.val / total) * C;
    arcs += `<circle class="bilan-arc" data-idx="${i}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${sw}" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" style="cursor:pointer;" />`;
    off += len;
  });
  let legend = "";
  segs.forEach((s, i) => {
    const y = 62 + i * 46;
    const p = total > 0 ? (s.val / total) * 100 : 0;
    legend += `<rect x="262" y="${y - 11}" width="12" height="12" rx="2" fill="${s.color}" />`;
    legend += `<text x="282" y="${y}" font-size="12" font-weight="700" fill="var(--text-main)">${s.name}</text>`;
    legend += `<text x="282" y="${y + 17}" font-size="11.5" fill="var(--text-muted)">${bilanFmtH(s.val)} h · ${p.toFixed(1).replace(".", ",")} %${s.sub ? " · " + s.sub : ""}</text>`;
  });
  const centre = `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="20" font-weight="800" fill="var(--text-main)">${bilanFmtH(total)} h</text>` +
    `<text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${centreTitre}</text>`;

  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${arcs}${centre}${legend}</svg>`;
  el.querySelectorAll(".bilan-arc").forEach((a) => {
    const s = segs[Number.parseInt(a.dataset.idx, 10)];
    a.addEventListener("mouseenter", (evt) => afficherTooltipGraphique(evt, s.name, [
      { color: s.color, label: "Heures", value: `${s.val} h` },
      { label: "Part du total", value: `${((s.val / total) * 100).toFixed(1).replace(".", ",")} %` }
    ]));
    a.addEventListener("mousemove", (evt) => deplacerTooltipGraphique(evt));
    a.addEventListener("mouseleave", () => masquerTooltipGraphique());
  });
}

function rendreBilanFeriesRecup() {
  const kpiEl = document.getElementById("bilanFeriesKpis");
  if (!kpiEl) return;
  const { jours: joursAll, recups: recupsAll } = collecterBilanAstreintesRecups();

  // Construire la liste triée des mois disponibles pour synchroniser le slider
  const mRef = typeof getMetriquesRef === "function" ? getMetriquesRef() : null;
  const moisSet = new Set([
    ...(Array.isArray(docJson.mois) ? docJson.mois.map((r) => String(r.mois || "").trim()) : []),
    ...joursAll.map((j) => String(j.moisPaie || j.iso || "").slice(0, 7)),
    ...recupsAll.map((r) => String(r.iso || "").slice(0, 7))
  ].filter(Boolean));

  const triMois = [...moisSet].sort().map((ym) => {
    const base = { mois: ym };
    return typeof enrichirMoisPourAnalyse === "function"
      ? enrichirMoisPourAnalyse(base, mRef)
      : { ...base, annee: ym.slice(0, 4) };
  });

  synchroniserSliderPeriode(triMois);

  // Sélecteur de période
  const startM = periodeSliderRange.startMois;
  const endM = periodeSliderRange.endMois;
  const inRange = (ym) => (!startM || ym >= startM) && (!endM || ym <= endM);

  const jours = joursAll.filter((j) => inRange(String(j.moisPaie || j.iso).slice(0, 7)));
  const recups = recupsAll.filter((r) => inRange(r.iso.slice(0, 7)));

  // --- Cumuls astreintes ---
  const somme = (arr, k) => round2(arr.reduce((a, x) => a + x[k], 0));
  const ferieJ = jours.filter((j) => j.ferie);
  const fSem = ferieJ.filter((j) => j.dow <= 4);
  const fWe = ferieJ.filter((j) => j.dow >= 5);
  const hFerieSem = somme(fSem, "heures"), majSem = somme(fSem, "maj");
  const hFerieWe = somme(fWe, "heures");
  const hFerieTot = round2(hFerieSem + hFerieWe);
  const hAstTot = somme(jours, "heures");
  const hHorsFerie = round2(hAstTot - hFerieTot);
  const partFerie = hAstTot > 0 ? (hFerieTot / hAstTot) * 100 : 0;

  // --- Cumuls récupérations ---
  const agg = { acq: { ferie: 0, hors: 0 }, pris: { ferie: 0, hors: 0 } };
  recups.forEach((r) => {
    const k = r.type === "prise" ? "pris" : "acq";
    agg[k][r.ferie ? "ferie" : "hors"] += r.heures;
  });
  ["acq", "pris"].forEach((k) => { agg[k].ferie = round2(agg[k].ferie); agg[k].hors = round2(agg[k].hors); });
  const totAcq = round2(agg.acq.ferie + agg.acq.hors);
  const totPris = round2(agg.pris.ferie + agg.pris.hors);
  const solde = round2(totAcq - totPris);

  const pillRecup = document.getElementById("recupSoldeGlobalPill");
  if (pillRecup) {
    let gAcq = 0;
    let gPris = 0;
    recupsAll.forEach((r) => {
      if (r.type === "prise") gPris += r.heures;
      else gAcq += r.heures;
    });
    gAcq = round2(gAcq);
    gPris = round2(gPris);
    const gSolde = round2(gAcq - gPris);
    pillRecup.className = gSolde >= 0 ? "ref-pill active" : "ref-pill inactive";
    pillRecup.textContent = `Solde Récup. : ${gSolde >= 0 ? "+" : ""}${gSolde} h (+${gAcq} h / −${gPris} h)`;
  }

  const pillAst = document.getElementById("astreintesGlobalStatusPill");
  if (pillAst && typeof getSyntheseAstreintesPourMois === "function") {
    const moisCtrlSet = new Set();
    (Array.isArray(docJson.mois) ? docJson.mois : []).forEach((m) => {
      if (m?.mois) moisCtrlSet.add(String(m.mois).trim());
    });
    (Array.isArray(docJson.astreintes) ? docJson.astreintes : []).forEach((a) => {
      if (a?.moisPaie) moisCtrlSet.add(String(a.moisPaie).trim());
    });
    const listeCtrl = [...moisCtrlSet].filter(Boolean).sort();
    if (!listeCtrl.length) {
      pillAst.className = "badge";
      pillAst.textContent = "Aucun mois enregistré";
    } else {
      const syntheses = listeCtrl.map((m) => getSyntheseAstreintesPourMois(m));
      const moisOk = syntheses.filter((s) => s.statut === "ok");
      const moisErreur = syntheses.filter((s) => s.statut === "erreur");
      if (moisErreur.length === 0) {
        pillAst.className = "ref-pill active";
        pillAst.textContent = `✓ Aucune erreur (${moisOk.length} mois conforme${moisOk.length > 1 ? "s" : ""})`;
      } else {
        pillAst.className = "ref-pill inactive";
        pillAst.textContent = `⚠️ ${moisErreur.length} mois en écart · ✓ ${moisOk.length} conforme${moisOk.length > 1 ? "s" : ""}`;
      }
    }
  }
  const soldeFerie = round2(agg.acq.ferie - agg.pris.ferie);
  const soldeHors = round2(agg.acq.hors - agg.pris.hors);
  const nbRecupJ = recups.length;

  kpiEl.innerHTML = `
    <div class="kpi-card k-ferie-tot">
      <span class="kpi-label">Astreintes en jour férié</span>
      <span class="kpi-val">${hFerieTot} h</span>
      <span class="kpi-sub">${ferieJ.length} jour${ferieJ.length > 1 ? "s" : ""} férié${ferieJ.length > 1 ? "s" : ""} · ${partFerie.toFixed(1).replace(".", ",")} % des ${hAstTot} h d'astreinte</span>
    </div>
    <div class="kpi-card k-ferie-sem">
      <span class="kpi-label">Férié en semaine (lun–ven)</span>
      <span class="kpi-val">${hFerieSem} h</span>
      <span class="kpi-sub">${fSem.length} jour${fSem.length > 1 ? "s" : ""} · dont ${majSem} h de majoration férié</span>
    </div>
    <div class="kpi-card k-ferie-we">
      <span class="kpi-label">Férié en week-end (sam–dim)</span>
      <span class="kpi-val">${hFerieWe} h</span>
      <span class="kpi-sub">${fWe.length} jour${fWe.length > 1 ? "s" : ""}</span>
    </div>
    <div class="kpi-card k-recup-acq">
      <span class="kpi-label">Récupération acquise</span>
      <span class="kpi-val">${totAcq} h</span>
      <span class="kpi-sub">Hors férié : <strong>${agg.acq.hors} h</strong> · Férié : <strong>${agg.acq.ferie} h</strong></span>
    </div>
    <div class="kpi-card k-recup-pris">
      <span class="kpi-label">Récupération prise</span>
      <span class="kpi-val">${totPris} h</span>
      <span class="kpi-sub">Hors férié : <strong>${agg.pris.hors} h</strong> · Férié : <strong>${agg.pris.ferie} h</strong></span>
    </div>
    <div class="kpi-card k-recup-solde">
      <span class="kpi-label">Solde de récupération</span>
      <span class="kpi-val ${solde < 0 ? "bilan-neg" : ""}">${bilanSigne(solde)} h</span>
      <span class="kpi-sub">Hors férié : ${bilanSigne(soldeHors)} h · Férié : ${bilanSigne(soldeFerie)} h</span>
    </div>
  `;

  // --- Graphique A : férié par mois de paie (barres empilées) ---
  const moisAst = [...new Set(jours.map((j) => j.moisPaie).filter(Boolean))].sort();
  const slotsA = moisAst.map((m) => {
    const dm = jours.filter((j) => j.moisPaie === m);
    const sem = somme(dm.filter((j) => j.ferie && j.dow <= 4), "heures");
    const we = somme(dm.filter((j) => j.ferie && j.dow >= 5), "heures");
    const nbF = dm.filter((j) => j.ferie).length;
    return {
      bars: [{ segs: [{ color: BILAN_COL.semaine, val: sem }, { color: BILAN_COL.we, val: we }] }],
      rows: [
        { color: BILAN_COL.semaine, label: "Férié en semaine", value: `${sem} h` },
        { color: BILAN_COL.we, label: "Férié en week-end", value: `${we} h` },
        { label: "Total férié", value: `${sem + we} h (${nbF} j)` },
        { label: "Astreinte du mois (tous jours)", value: `${somme(dm, "heures")} h` }
      ]
    };
  });
  bilanSvgBarres("chartBilanFeriesMois", moisAst, slotsA, null, "Aucune astreinte enregistrée sur cette période.");

  // --- Graphique B : cumul dans le temps ---
  let cS = 0, cW = 0;
  const serS = [], serW = [], serT = [];
  moisAst.forEach((m) => {
    const dm = jours.filter((j) => j.moisPaie === m && j.ferie);
    cS = round2(cS + somme(dm.filter((j) => j.dow <= 4), "heures"));
    cW = round2(cW + somme(dm.filter((j) => j.dow >= 5), "heures"));
    serS.push(cS); serW.push(cW); serT.push(round2(cS + cW));
  });
  bilanSvgLignes("chartBilanFeriesCumul", moisAst, [
    { name: "Cumul férié semaine", color: BILAN_COL.semaine, values: serS },
    { name: "Cumul férié week-end", color: BILAN_COL.we, values: serW },
    { name: "Cumul total férié", color: BILAN_COL.total, values: serT }
  ], "Aucune astreinte enregistrée sur cette période.");

  // --- Graphique C : anneau ---
  bilanSvgDonut("chartBilanFeriesDonut", [
    { name: "Hors jour férié", color: BILAN_COL.normal, val: Math.max(0, hHorsFerie) },
    { name: "Férié en semaine", color: BILAN_COL.semaine, val: hFerieSem, sub: `${fSem.length} j` },
    { name: "Férié en week-end", color: BILAN_COL.we, val: hFerieWe, sub: `${fWe.length} j` }
  ], "d'astreinte");

  // --- Graphique D : récupérations par mois ---
  const moisRecup = [...new Set(recups.map((r) => r.iso.slice(0, 7)))].sort();
  const plage = moisRecup.length ? bilanPlageMois(moisRecup[0], moisRecup[moisRecup.length - 1]) : [];
  let cumul = 0;
  const soldeCumul = [];
  const slotsD = plage.map((m) => {
    const rm = recups.filter((r) => r.iso.startsWith(m));
    const h = (type, ferie) => round2(rm.filter((r) => r.type === type && !!r.ferie === ferie).reduce((a, r) => a + r.heures, 0));
    const aH = h("acquise", false), aF = h("acquise", true), pH = h("prise", false), pF = h("prise", true);
    cumul = round2(cumul + aH + aF - pH - pF);
    soldeCumul.push(cumul);
    return {
      bars: [
        { segs: [{ color: BILAN_COL.acqHors, val: aH }, { color: BILAN_COL.acqFerie, val: aF }] },
        { segs: [{ color: BILAN_COL.prisHors, val: pH }, { color: BILAN_COL.prisFerie, val: pF }] }
      ],
      rows: [
        { color: BILAN_COL.acqHors, label: "Acquises hors férié", value: `${aH} h` },
        { color: BILAN_COL.acqFerie, label: "Acquises férié", value: `${aF} h` },
        { color: BILAN_COL.prisHors, label: "Prises hors férié", value: `${pH} h` },
        { color: BILAN_COL.prisFerie, label: "Prises férié", value: `${pF} h` },
        { color: BILAN_COL.solde, label: "Solde cumulé", value: `${bilanSigne(cumul)} h` }
      ]
    };
  });
  bilanSvgBarres("chartBilanRecups", plage, slotsD, plage.length ? { name: "Solde cumulé", color: BILAN_COL.solde, values: soldeCumul } : null,
    "Aucune récupération saisie. Utilisez le mode « Récupération » du calendrier.");

  // --- Tableau récupérations ---
  const tabRec = document.getElementById("bilanRecupTable");
  if (tabRec) {
    const cell = (v) => `<td style="text-align:right;">${v} h</td>`;
    const cellS = (v) => `<td style="text-align:right;" class="${v < 0 ? "bilan-neg" : (v > 0 ? "bilan-pos" : "")}">${bilanSigne(v)} h</td>`;
    tabRec.innerHTML = `
      <table class="bilan-table">
        <thead><tr><th>Type de jour</th><th style="text-align:right;">Acquises</th><th style="text-align:right;">Prises</th><th style="text-align:right;">Solde</th></tr></thead>
        <tbody>
          <tr><td><span class="bilan-tag" style="background:#64748b;">Hors jour férié</span></td>${cell(agg.acq.hors)}${cell(agg.pris.hors)}${cellS(soldeHors)}</tr>
          <tr><td><span class="bilan-tag" style="background:#d97706;">Jour férié</span></td>${cell(agg.acq.ferie)}${cell(agg.pris.ferie)}${cellS(soldeFerie)}</tr>
          <tr style="font-weight:800;"><td>Total (${nbRecupJ} jour${nbRecupJ > 1 ? "s" : ""})</td>${cell(totAcq)}${cell(totPris)}${cellS(solde)}</tr>
        </tbody>
      </table>`;
  }

  // --- Tableau détail jours fériés d'astreinte ---
  const tabDet = document.getElementById("bilanFeriesDetail");
  if (tabDet) {
    if (!ferieJ.length) {
      tabDet.innerHTML = `<p class="small" style="padding:16px 0; text-align:center;">Aucune astreinte sur jour férié pour cette période.</p>`;
    } else {
      const lignes = [...ferieJ].sort((a, b) => a.iso.localeCompare(b.iso)).map((j) => {
        const estWe = j.dow >= 5;
        return `<tr>
          <td>${bilanFmtDate(j.iso)}</td>
          <td>${BILAN_JOURS[j.dow]}</td>
          <td>${bilanEsc(j.ferie)}</td>
          <td><span class="bilan-tag" style="background:${estWe ? BILAN_COL.we : BILAN_COL.semaine};">${estWe ? "Week-end" : "Semaine"}</span></td>
          <td>${bilanEsc(j.moisPaie)}</td>
          <td style="text-align:right;"><strong>${j.heures} h</strong>${j.maj > 0 ? ` <span class="small">(dont +${j.maj} maj.)</span>` : ""}</td>
        </tr>`;
      }).join("");
      tabDet.innerHTML = `
        <table class="bilan-table">
          <thead><tr><th>Date</th><th>Jour</th><th>Jour férié</th><th>Type</th><th>Mois paie</th><th style="text-align:right;">Heures</th></tr></thead>
          <tbody>${lignes}</tbody>
          <tfoot><tr style="font-weight:800;"><td colspan="5">Total</td><td style="text-align:right;">${hFerieTot} h</td></tr></tfoot>
        </table>`;
    }
  }
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    fermerModalGraphique();
  }
});
