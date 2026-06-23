'use strict';
const PptxGenJS = require('./node_modules/pptxgenjs');
const path = require('path');

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE'; // 13.33 × 7.5 inches

const T = '/tmp/claude-1000/-home-manicguy-Desktop-R2/d4d92662-3416-498c-a7aa-78e135d8e202/scratchpad';
const I = {
  map: path.join(T, 'pptx_map.jpg'),        // 948×980  ratio 0.9673
  ana: path.join(T, 'pptx_analytics.jpg'),  // 948×980  ratio 0.9673
  pre: path.join(T, 'pptx_predictive.jpg'), // 1400×719 ratio 1.9471
  inf: path.join(T, 'pptx_infra.jpg'),      // 1400×719 ratio 1.9471
  zon: path.join(T, 'pptx_zone.jpg'),       // 1400×719 ratio 1.9471
  roi: path.join(T, 'pptx_roi.jpg'),        // 1400×719 ratio 1.9471
  bg1: path.join(T, 'pptx_bg1.jpg'),
};

// ── Palette ──────────────────────────────────────────────────────────────────
const C = {
  gnd: '0D1B2A',  // ground
  pnl: '06101C',  // darker left panels
  txt: 'E8EDF2',  // primary text
  acc: 'F97316',  // amber accent
  a2:  '3B82F6',  // blue accent
  mut: '4A6080',  // muted text
  dim: '7A9BBF',  // dim text
  d2:  'A8C0D8',  // lighter dim
  crd: '0F1E30',  // card bg
  bdr: '1E3A5F',  // border
  frm: '060F1C',  // screenshot frame bg
};
const CAL = 'Calibri';
const MNO = 'Courier New';

// ── Helpers ───────────────────────────────────────────────────────────────────

function accentBar(s) {
  s.addShape('rect', { x: 0, y: 0, w: 13.33, h: 0.055, fill: { color: C.acc }, line: { color: C.acc } });
}

function rect(s, x, y, w, h, fill, lineColor, lineW) {
  const opts = { x, y, w, h, fill: { color: fill } };
  opts.line = lineColor ? { color: lineColor, width: lineW || 0.75 } : { color: fill };
  s.addShape('rect', opts);
}

function txt(s, text, x, y, w, h, opts) {
  s.addText(text, { x, y, w, h, fontFace: CAL, ...opts });
}

function mono(s, text, x, y, w, h, opts) {
  s.addText(text, { x, y, w, h, fontFace: MNO, ...opts });
}

function tag(s, label, x, y, w) {
  rect(s, x, y, w, 0.24, C.gnd, C.acc, 0.75);
  mono(s, label, x, y, w, 0.24, { fontSize: 6, color: C.acc, bold: true, align: 'center', valign: 'middle' });
}

function hdiv(s, x, y, w) {
  rect(s, x, y, w, 0.01, C.bdr, C.bdr, 0);
}

function card(s, x, y, w, h, bg, bdrColor) {
  rect(s, x, y, w, h, bg || C.crd, bdrColor || C.bdr, 0.75);
}

// Screenshot frame: dark bg + image with aspect-ratio sizing
function frame(s, imgPath, x, y, w, h) {
  rect(s, x - 0.05, y - 0.05, w + 0.1, h + 0.1, C.frm, C.bdr, 0.75);
  s.addImage({ path: imgPath, x, y, w, h, sizing: { type: 'contain', w, h } });
}

function bul(s, text, x, y, w) {
  s.addText(
    [{ text: '▸  ', options: { color: C.acc, bold: true } }, { text: text, options: { color: C.dim } }],
    { x, y, w, h: 0.44, fontFace: CAL, fontSize: 9.5, valign: 'top' }
  );
}

function cap(s, text, x, y, w) {
  mono(s, text, x, y, w, 0.22, { fontSize: 6.2, color: C.mut, align: 'center' });
}

// ═══════════════════════════════════════════════════════════════════════════
// S1 · Title — The Enforcement Blind Spot
// ═══════════════════════════════════════════════════════════════════════════
{
  const s = pptx.addSlide();
  s.background = { color: C.gnd };

  // Blurred map texture + heavy dark overlay
  s.addImage({ path: I.bg1, x: 0, y: 0, w: 13.33, h: 7.5 });
  rect(s, 0, 0, 13.33, 7.5, C.gnd, C.gnd);  // solid overlay so text is readable

  accentBar(s);

  // Left darker panel
  rect(s, 0, 0.055, 5.5, 7.445, C.pnl, C.pnl);

  // Vertical divider
  rect(s, 5.5, 0.1, 0.01, 7.3, C.bdr, C.bdr);

  // ── LEFT ──────────────────────────────────────────────────
  mono(s, 'GRIDLOCK 2.0 · PROBLEM STATEMENT 01', 0.42, 0.28, 4.7, 0.22,
    { fontSize: 6, color: C.acc, bold: true });

  s.addText(
    [
      { text: 'Park', options: { color: C.txt } },
      { text: 'Sense', options: { color: C.acc, breakLine: true } },
      { text: 'AI', options: { color: C.txt } },
    ],
    { x: 0.42, y: 0.58, w: 4.75, h: 2.25, fontFace: CAL, fontSize: 50, bold: true, valign: 'top' }
  );

  txt(s, 'Parking Intelligence &\nEnforcement Prioritization Engine',
    0.42, 2.85, 4.7, 0.75, { fontSize: 10, color: C.dim, italic: true });

  hdiv(s, 0.42, 3.75, 4.65);

  // Stats row
  [{ v: '298K', l: 'Records' }, { v: '703', l: 'Clusters' }, { v: '50', l: 'Hotspots' }]
    .forEach(({ v, l }, i) => {
      const bx = 0.42 + i * 1.52;
      mono(s, v, bx, 3.88, 1.4, 0.65, { fontSize: 21, bold: true, color: C.txt, align: 'center' });
      mono(s, l, bx, 4.5, 1.4, 0.24, { fontSize: 6.2, color: C.mut, align: 'center' });
    });

  hdiv(s, 0.42, 4.85, 4.65);

  mono(s, 'Dataset  ·  BTP Violations + ASTraM Events\nCity        ·  Bengaluru, Karnataka\nPeriod   ·  Jan – May 2025  (5 months)',
    0.42, 5.0, 4.7, 0.95, { fontSize: 7.5, color: C.mut });

  // ── RIGHT ─────────────────────────────────────────────────
  tag(s, 'THE BLIND SPOT', 5.85, 0.22, 2.25);

  txt(s, 'Illegal Parking\nChokes the City.',
    5.85, 0.55, 7.15, 2.2, { fontSize: 44, bold: true, color: C.txt, valign: 'top' });

  txt(s, 'But where do we deploy first?',
    5.85, 2.72, 7.15, 0.42, { fontSize: 14, color: C.acc, italic: true });

  bul(s, 'Enforcement is patrol-based — reactive, zero data intelligence layer', 5.85, 3.2, 7.15);
  bul(s, 'No map linking parking violations to actual congestion impact on roads', 5.85, 3.66, 7.15);
  bul(s, 'Every zone looks equally urgent — impossible to prioritize deployments', 5.85, 4.12, 7.15);

  // Callout box
  card(s, 5.85, 4.78, 7.15, 1.8, '0F1A28', C.acc);
  rect(s, 5.85, 4.78, 0.07, 1.8, C.acc, C.acc);  // left accent strip
  mono(s, 'HOW WE ANSWER THIS', 6.08, 4.92, 6.8, 0.24, { fontSize: 6, color: C.acc, bold: true });
  txt(s, 'AI spatial clustering + live Mappls congestion measurement to detect illegal parking hotspots, quantify their traffic impact, and produce a ranked enforcement priority list — deployable today.',
    6.08, 5.22, 6.82, 1.22, { fontSize: 10.5, color: C.d2 });
}


// ═══════════════════════════════════════════════════════════════════════════
// S2 · DBSCAN Clustering
// ═══════════════════════════════════════════════════════════════════════════
{
  const s = pptx.addSlide();
  s.background = { color: C.gnd };
  accentBar(s);

  // Left content panel
  const LW = 5.8;
  const LX = 0.35;

  tag(s, 'STAGE 1 · AI ENGINE', LX, 0.16, 2.5);
  txt(s, 'From 298K Noise to\n50 Actionable Hotspots',
    LX, 0.52, LW, 1.25, { fontSize: 24, bold: true, color: C.txt, valign: 'top' });
  txt(s, 'DBSCAN Spatial Clustering — Unsupervised ML on Bengaluru violation data',
    LX, 1.75, LW, 0.35, { fontSize: 8.5, color: C.mut, italic: true });

  // Pipeline steps
  const steps = [
    { n: '01', t: 'Ingest', b: '298,450 anonymized records — 5 months, Bengaluru city-wide' },
    { n: '02', t: 'DBSCAN Cluster', b: 'Density-Based Spatial Clustering — no pre-set zone count required' },
    { n: '03', t: 'Denoise', b: '13,000+ outlier points eliminated — only recurring violations form hotspots' },
    { n: '04', t: 'Rank & Prioritize', b: '703 clusters → 5-factor score → top 50 enforcement priority zones' },
  ];

  steps.forEach(({ n, t, b }, i) => {
    const sy = 2.22 + i * 1.12;
    const isLast = i === 3;

    // Step box
    card(s, LX, sy, LW, 1.0, C.crd, C.bdr);

    // Step number (left strip)
    rect(s, LX, sy, 0.85, 1.0, '0A1626', C.crd);
    mono(s, n, LX, sy, 0.85, 1.0, { fontSize: 16, bold: true, color: C.acc, align: 'center', valign: 'middle' });

    // Vertical line connecting steps
    if (!isLast) {
      rect(s, LX + 0.42, sy + 1.0, 0.01, 0.12, C.bdr, C.bdr);
    }

    // Content
    txt(s, t, LX + 1.0, sy + 0.12, LW - 1.1, 0.3, { fontSize: 10, bold: true, color: C.txt });
    txt(s, b, LX + 1.0, sy + 0.44, LW - 1.1, 0.48, { fontSize: 9, color: C.dim });
  });

  // Priority formula
  rect(s, LX, 6.72, LW, 0.5, '091828', '3B82F6', 0.75);
  rect(s, LX, 6.72, 0.055, 0.5, C.a2, C.a2);
  mono(s, 'SCORE = Violation Density (30%) + CDI (25%) + POI Proximity (20%) + Peak Hours (15%) + Events (10%)',
    LX + 0.2, 6.72, LW - 0.25, 0.5, { fontSize: 6.5, color: '93C5FD', valign: 'middle' });

  // Right: map screenshot
  // Map ratio: 948/980 = 0.9673 (near square)
  // Right area: x=6.35 to 13.1 = 6.75" wide
  // h = 6.75/0.9673 = 6.98" → from y=0.13 to y=7.11 ✓
  frame(s, I.map, 6.4, 0.18, 6.65, 6.88);
  cap(s, '703 recurring hotspot clusters across Bengaluru, ranked by multi-factor priority score', 6.35, 7.1, 6.7);
}


// ═══════════════════════════════════════════════════════════════════════════
// S3 · CDI Metric
// ═══════════════════════════════════════════════════════════════════════════
{
  const s = pptx.addSlide();
  s.background = { color: C.gnd };
  accentBar(s);

  const LX = 0.35, LW = 5.05;

  tag(s, 'STAGE 2 · MAPPLS API', LX, 0.16, 2.55);
  txt(s, 'Quantifying Congestion —\nThe CDI', LX, 0.52, LW, 1.1, { fontSize: 24, bold: true, color: C.txt, valign: 'top' });
  txt(s, 'Mappls Distance Matrix · Static ETA vs. Live Traffic ETA · CDI = Live ÷ Static',
    LX, 1.6, LW, 0.32, { fontSize: 8, color: C.mut, italic: true });

  hdiv(s, LX, 2.0, LW);

  txt(s, '"The dataset has no traffic speed data. How do we prove parking causes congestion?"',
    LX, 2.12, LW, 0.62, { fontSize: 9, color: C.dim, italic: true });

  bul(s, 'Query Mappls Distance Matrix in Static Mode → baseline travel time', LX, 2.85, LW);
  bul(s, 'Query same route in Live Traffic Mode → real congestion delay measured', LX, 3.3, LW);
  bul(s, 'CDI = Live ETA ÷ Static ETA — above 1.0 confirms parking-induced delay', LX, 3.75, LW);

  hdiv(s, LX, 4.28, LW);

  // Big CDI stat
  card(s, LX, 4.42, LW, 1.12, C.crd, C.bdr);
  mono(s, '5.55×', LX + 0.1, 4.52, 2.1, 0.72, { fontSize: 38, bold: true, color: C.acc });
  txt(s, 'Peak CDI', LX + 2.25, 4.55, 2.4, 0.28, { fontSize: 8, bold: true, color: C.txt });
  txt(s, 'Sagar Theatre Junction\n58,852 violations · 10 POIs nearby\nPriority Score: 49.3', LX + 2.25, 4.82, 2.7, 0.6, { fontSize: 7.5, color: C.dim });

  // Two smaller CDI cards
  card(s, LX, 5.65, (LW - 0.1) / 2, 1.0, C.crd, C.bdr);
  mono(s, '1.32×', LX + 0.1, 5.75, (LW - 0.1) / 2 - 0.1, 0.5, { fontSize: 26, bold: true, color: C.txt });
  txt(s, 'Average CDI\nacross all 50 hotspots', LX + 0.1, 6.24, (LW - 0.1) / 2 - 0.1, 0.32, { fontSize: 7.5, color: C.dim });

  const rx = LX + (LW - 0.1) / 2 + 0.1;
  card(s, rx, 5.65, (LW - 0.1) / 2, 1.0, C.crd, C.bdr);
  mono(s, '488', rx + 0.1, 5.75, (LW - 0.1) / 2 - 0.1, 0.5, { fontSize: 26, bold: true, color: C.txt });
  txt(s, 'ASTraM events\ncross-correlated', rx + 0.1, 6.24, (LW - 0.1) / 2 - 0.1, 0.32, { fontSize: 7.5, color: C.dim });

  // Right: zone detail screenshot
  // Zone ratio: 1400/719 = 1.9471 (wide)
  // Right area: x=5.6 to 13.1 = 7.5" wide
  // h = 7.5/1.9471 = 3.85"
  frame(s, I.zon, 5.65, 0.18, 7.3, 3.75);
  cap(s, 'Sagar Theatre Junction · Priority Score 49.3 · 58,852 violations · CDI: 1.06×', 5.6, 3.97, 7.4);

  // Info box below zone image on right
  card(s, 5.65, 4.22, 7.3, 2.6, '091828', C.a2);
  rect(s, 5.65, 4.22, 0.055, 2.6, C.a2, C.a2);
  mono(s, 'HOW THE PRIORITY SCORE IS BUILT', 5.85, 4.34, 7.0, 0.24, { fontSize: 5.8, color: C.a2, bold: true });
  txt(s, 'Each of the 50 hotspots receives a composite score from five weighted factors:',
    5.85, 4.65, 7.0, 0.32, { fontSize: 9, color: C.d2 });

  const factors = [
    ['30%', 'Violation Density', 'Spatial cluster size from DBSCAN'],
    ['25%', 'Congestion Delay Index', 'Mappls live vs. static ETA ratio'],
    ['20%', 'POI Proximity', 'Metro, hospital, school density via Mappls Nearby'],
    ['15%', 'Peak Concentration', 'Ratio of violations during rush hours'],
    ['10%', 'Event Correlation', 'Proximity to ASTraM breakdown events'],
  ];
  factors.forEach(([pct, label, desc], i) => {
    const fy = 5.05 + i * 0.32;
    mono(s, pct, 5.85, fy, 0.55, 0.28, { fontSize: 8, bold: true, color: C.acc });
    txt(s, label, 6.42, fy, 2.4, 0.28, { fontSize: 8, bold: true, color: C.txt });
    txt(s, desc, 8.85, fy, 4.0, 0.28, { fontSize: 7.5, color: C.dim });
  });
}


// ═══════════════════════════════════════════════════════════════════════════
// S4 · Infrastructure Gaps
// ═══════════════════════════════════════════════════════════════════════════
{
  const s = pptx.addSlide();
  s.background = { color: C.gnd };
  accentBar(s);

  const LX = 0.35, LW = 4.5;

  tag(s, 'STAGE 3 · ROOT CAUSE', LX, 0.16, 2.55);
  txt(s, 'The Problem\nIs Structural', LX, 0.52, LW, 1.1, { fontSize: 24, bold: true, color: C.txt, valign: 'top' });
  txt(s, 'Mappls Nearby API · 500m POI scan around every priority hotspot',
    LX, 1.62, LW, 0.32, { fontSize: 8, color: C.mut, italic: true });

  hdiv(s, LX, 2.02, LW);

  bul(s, 'Mapped legal parking POIs within 500m of all 50 hotspots via Mappls Nearby API', LX, 2.14, LW);
  bul(s, 'Cross-referenced high-violation zones against available legal parking alternatives', LX, 2.6, LW);
  bul(s, 'Discovery: several critical zones have zero legal parking within 500m radius', LX, 3.06, LW);
  bul(s, 'Illegally parked drivers often have no legal option — this is an urban planning failure', LX, 3.52, LW);

  hdiv(s, LX, 4.06, LW);

  // Key insight box
  card(s, LX, 4.2, LW, 2.65, '091828', C.a2);
  rect(s, LX, 4.2, 0.055, 2.65, C.a2, C.a2);
  mono(s, 'KEY INSIGHT', LX + 0.2, 4.34, LW - 0.25, 0.24, { fontSize: 5.8, color: C.a2, bold: true });
  txt(s, 'ParkSense is a tool for both the Traffic Police and urban planners.',
    LX + 0.2, 4.65, LW - 0.28, 0.36, { fontSize: 10, bold: true, color: C.txt });
  txt(s, 'Pulsing amber markers on the Infrastructure Gaps layer tell BBMP exactly where new parking infrastructure must be built. Enforcement alone cannot solve a structural gap — zones where no legal parking alternative exists within 500m will continue to generate violations regardless of patrol frequency.',
    LX + 0.2, 5.1, LW - 0.28, 1.6, { fontSize: 9.5, color: C.d2 });

  // Right: infra gaps screenshot
  // Infra ratio: 1400/719 = 1.9471 (wide)
  // Right area: x=5.05 to 13.1 = 8.05" wide
  // h = 8.05/1.9471 = 4.13"
  frame(s, I.inf, 5.1, 0.18, 7.85, 4.03);
  cap(s, 'Amber pulsing markers · zones with zero legal parking within 500m radius', 5.05, 4.25, 7.95);
}


// ═══════════════════════════════════════════════════════════════════════════
// S5 · Command Center Dashboard
// ═══════════════════════════════════════════════════════════════════════════
{
  const s = pptx.addSlide();
  s.background = { color: C.gnd };
  accentBar(s);

  // Header row
  tag(s, 'LIVE DASHBOARD', 0.35, 0.1, 2.2);
  txt(s, 'The ParkSense Command Center', 2.75, 0.08, 8.0, 0.52, { fontSize: 20, bold: true, color: C.txt });
  txt(s, '·  Time Slider  ·  Zone Detail Panel  ·  Layer Toggle  ·  ROI Simulator',
    2.75, 0.56, 10.0, 0.28, { fontSize: 8, color: C.mut, italic: true });

  hdiv(s, 0.3, 0.9, 12.7);

  // Analytics screenshot (near-square, left)
  // ana ratio: 948/980 = 0.9673
  // Area: x=0.3, h=6.08" → w = 6.08*0.9673 = 5.88"
  frame(s, I.ana, 0.35, 1.0, 5.88, 6.08);

  // Callout cards (right)
  const calls = [
    { tag: '01 · TIME SLIDER', body: 'Heatmap animates hour-by-hour from 6AM to 10PM. Watch 50,000 data points flow across Bengaluru in real time.' },
    { tag: '02 · ZONE DETAIL', body: 'Click any hotspot: priority score, CDI value, vehicle type breakdown, nearby POI count, linked police junction.' },
    { tag: '03 · LAYER TOGGLE', body: 'Switch between violation clusters, ASTraM traffic events, and infrastructure gap markers in a single click.' },
    { tag: '04 · ROI SIMULATOR', body: '10 officers at Top 5 zones → 68% citywide violation coverage. Model any deployment and see the predicted CDI reduction.' },
  ];

  calls.forEach(({ tag: t, body }, i) => {
    const cy = 1.0 + i * 1.54;
    card(s, 6.48, cy, 6.55, 1.42, C.crd, C.bdr);
    mono(s, t, 6.65, cy + 0.12, 6.3, 0.24, { fontSize: 6, color: C.acc, bold: true });
    txt(s, body, 6.65, cy + 0.42, 6.25, 0.85, { fontSize: 9.5, color: C.dim });
  });
}


// ═══════════════════════════════════════════════════════════════════════════
// S6 · Predictive AI
// ═══════════════════════════════════════════════════════════════════════════
{
  const s = pptx.addSlide();
  s.background = { color: C.gnd };
  accentBar(s);

  // Left: predictive screenshot
  // pre ratio: 1400/719 = 1.9471 (wide)
  // Left area w=7.8", h = 7.8/1.9471 = 4.01"
  frame(s, I.pre, 0.35, 0.18, 7.65, 3.93);
  cap(s, 'Predictive AI layer · purple glow marks forecast congestion zones 2 hours before formation', 0.3, 4.15, 7.75);

  // Right text
  const RX = 8.25, RW = 4.75;

  tag(s, 'VISION · NEXT PHASE', RX, 0.16, 2.6);
  txt(s, 'From Reactive\nto Proactive', RX, 0.52, RW, 1.12, { fontSize: 24, bold: true, color: C.txt, valign: 'top' });
  txt(s, 'LSTM Time-Series Forecasting · Predict hotspot formation 2 hours in advance',
    RX, 1.65, RW, 0.36, { fontSize: 8, color: C.mut, italic: true });

  hdiv(s, RX, 2.1, RW);

  // Phase boxes
  const phases = [
    { tag: 'TODAY', fill: C.crd, bdr: C.bdr, tc: C.mut, bc: '6A8BA6',
      body: 'Officers respond after gridlock has formed. Data is 24 hours stale. Enforcement is always chasing the problem.' },
    { tag: 'NEXT PHASE', fill: '0F1A28', bdr: C.acc, tc: C.acc, bc: C.d2,
      body: 'LSTM models trained on temporal violation patterns predict where a hotspot will form 2 hours before it chokes the carriageway.' },
    { tag: 'OUTCOME', fill: '091828', bdr: C.a2, tc: C.a2, bc: C.d2,
      body: 'Officers arrive before the gridlock does. True proactive enforcement at city scale — Bengaluru leads the region.' },
  ];

  phases.forEach(({ tag: t, fill, bdr, tc, bc, body }, i) => {
    const py = 2.28 + i * 1.58;
    card(s, RX, py, RW, 1.45, fill, bdr);
    mono(s, t, RX + 0.15, py + 0.14, RW - 0.2, 0.25, { fontSize: 5.8, color: tc, bold: true });
    txt(s, body, RX + 0.15, py + 0.46, RW - 0.2, 0.85, { fontSize: 9.5, color: bc });
  });

  // Below screenshot on left: infrastructure note
  txt(s, 'The purple glow in the dashboard\'s Predictive AI mode represents forecast hotspot probability — LSTM models learn from 5 months of temporal violation patterns to anticipate where illegal parking will form before it blocks traffic.',
    0.35, 4.42, 7.65, 1.05, { fontSize: 9, color: C.dim });

  txt(s, 'Current Status: Stage 1–3 pipeline is fully deployed. Predictive layer is the next development milestone.',
    0.35, 5.55, 7.65, 0.45, { fontSize: 8.5, color: C.mut, italic: true });

  // Final callout box on left bottom
  card(s, 0.35, 6.12, 7.65, 1.0, '091828', C.acc);
  rect(s, 0.35, 6.12, 0.055, 1.0, C.acc, C.acc);
  txt(s, 'Today: AI-ranked hotspots · live CDI dashboard · ROI simulator — all deployable now.\nNext: LSTM prediction engine → shift from reactive to predictive enforcement.',
    0.55, 6.22, 7.35, 0.78, { fontSize: 9.5, color: C.d2 });
}


// ═══════════════════════════════════════════════════════════════════════════
// S7 · ROI & Impact Summary
// ═══════════════════════════════════════════════════════════════════════════
{
  const s = pptx.addSlide();
  s.background = { color: C.gnd };
  accentBar(s);

  // Left: title + ROI screenshot
  const LX = 0.35, LW = 6.45;

  tag(s, 'IMPACT · SUMMARY', LX, 0.16, 2.35);
  txt(s, 'Smarter Policing.\nFlowing Roads.', LX, 0.52, LW, 1.08, { fontSize: 24, bold: true, color: C.txt, valign: 'top' });
  txt(s, 'Data-driven · Mappls-powered · Actionable today',
    LX, 1.6, LW, 0.3, { fontSize: 8, color: C.mut, italic: true });

  // ROI screenshot
  // roi ratio: 1400/719 = 1.9471 (wide)
  // w=6.4", h = 6.4/1.9471 = 3.29"
  frame(s, I.roi, LX, 2.0, LW - 0.05, 3.27);
  cap(s, '10 officers at Top 5 zones → 68% citywide violation coverage + CDI reduction', LX, 5.32, LW - 0.05);

  // Summary bullets bottom-left
  bul(s, '3-stage pipeline: cluster → quantify congestion → root cause analysis', LX, 5.6, LW);
  bul(s, 'Mappls Distance Matrix + Nearby API — live data without camera infrastructure', LX, 6.04, LW);
  bul(s, 'Web dashboard with ROI forecasting, accessible from any modern browser today', LX, 6.48, LW);

  // Right: stat cards + closing bar
  const RX = 7.1, RW = 5.9;

  const stats = [
    { v: '300K+', l: 'Records\nIngested & Processed' },
    { v: '50',    l: 'Priority Zones\nRanked by Impact Score' },
    { v: '5.55×', l: 'Max Congestion\nDelay Quantified' },
    { v: '68%',   l: 'Coverage with\n10 Officers, Top 5 Zones' },
  ];

  stats.forEach(({ v, l }, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const cx = RX + col * (RW / 2 + 0.05);
    const cy = 0.12 + row * 2.6;
    card(s, cx, cy, RW / 2 - 0.05, 2.48, C.crd, C.bdr);
    mono(s, v, cx, cy + 0.22, RW / 2 - 0.05, 1.0, { fontSize: 30, bold: true, color: C.txt, align: 'center' });
    txt(s, l, cx, cy + 1.18, RW / 2 - 0.05, 0.9, { fontSize: 8.5, color: C.dim, align: 'center' });
  });

  hdiv(s, RX, 5.38, RW);

  // Three pipeline pillars
  const pillars = [
    { n: '01', h: 'Cluster', b: 'DBSCAN on 298K records' },
    { n: '02', h: 'Quantify', b: 'CDI via Mappls API' },
    { n: '03', h: 'Deploy', b: 'Command center + ROI sim' },
  ];
  pillars.forEach(({ n, h, b }, i) => {
    const px = RX + i * (RW / 3 + 0.02);
    const pw = RW / 3 - 0.05;
    card(s, px, 5.5, pw, 1.45, C.crd, C.bdr);
    mono(s, n, px, 5.57, pw, 0.35, { fontSize: 14, bold: true, color: C.acc, align: 'center' });
    txt(s, h, px, 5.9, pw, 0.3, { fontSize: 9, bold: true, color: C.txt, align: 'center' });
    txt(s, b, px, 6.18, pw, 0.65, { fontSize: 7.5, color: C.dim, align: 'center' });
  });

  // Closing bar
  rect(s, RX, 7.05, RW, 0.38, '0A1624', C.acc, 0.75);
  mono(s, 'ParkSense AI  ·  Gridlock 2.0  ·  PS1  ·  Built for Bengaluru Traffic Police',
    RX + 0.15, 7.05, RW - 0.2, 0.38, { fontSize: 7.2, color: C.acc, valign: 'middle', align: 'center' });
}


// ── Write file ────────────────────────────────────────────────────────────────
const outPath = path.join(__dirname, 'ParkSense_AI_Presentation.pptx');
pptx.writeFile({ fileName: outPath })
  .then(() => console.log('✓ Written:', outPath))
  .catch(e => { console.error(e); process.exit(1); });
