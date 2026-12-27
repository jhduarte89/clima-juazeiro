'use strict';
const $ = selector => document.querySelector(selector);
const app = $('#app'), nav = $('#nav'), shade = $('#shade');
const finite = Number.isFinite;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const label = (v, n = 0) => finite(v) ? v.toFixed(n).replace('.', ',') : '—';
const temp = (v, n = 0) => finite(v) ? label(v, n) + '°' : '—';
function pct(v) { return v > 0 && v < 0.05 ? '<0,1%' : label(v, 1) + '%'; }
function amount(v) { return finite(v) ? label(v, v % 1 ? 1 : 0) + ' mm' : '—'; }
const fold = v => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
const rows = AREA.neighborhoods.slice().sort(byName);
const find = id => rows.find(b => b.code === id);
const city = 'Juazeiro, BA';
const weekdays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function dateText(t, short = false) {
  if (!t || typeof t !== 'string' || t.length < 10) return '—';
  const d = new Date(t.slice(0, 10) + 'T12:00:00Z');
  if (!Number.isFinite(d.getTime())) return '—';
  const n = d.getUTCDate(), m = months[d.getUTCMonth()];
  if (short) return n + ' ' + m;
  const day = d.getUTCDay();
  return weekdays[day] + (day > 0 && day < 6 ? '-feira' : '') + ', ' + n + ' de ' + m + '.';
}

function appVersion() {
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.versaoApp === 'function') {
      const v = String(window.AndroidBridge.versaoApp() || '').trim();
      if (v) return v;
    }
  } catch (e) {}
  return '2.5.1';
}

const SCENES = [
  { file: 'cena-orla.webp', label: 'Orla de Juazeiro' },
  { file: 'cena-ilha-fogo.webp', label: 'Ilha do Fogo' },
  { file: 'cena-vaporzinho.webp', label: 'Vaporzinho Saldanha' },
  { file: 'cena-rodeadouro.webp', label: 'Ilha do Rodeadouro' },
  { file: 'cena-joao-gilberto.webp', label: 'Casa de João Gilberto' },
  { file: 'cena-paco.webp', label: 'Paço Municipal' },
  { file: 'cena-barracas.webp', label: 'Praia do Rodeadouro' }
];
const SHIFT_LABELS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
const SCENE_INTERVAL = 10000;
const savedSceneIdx = Number(storage('heroSceneIdx'));
let sceneIdx = Number.isInteger(savedSceneIdx) && savedSceneIdx >= 0 ? (savedSceneIdx + 1) % SCENES.length : 0;
storage('heroSceneIdx', sceneIdx);
let sceneSlot = 'a';
let sceneStep = 0;
let sceneBusy = false;

function storage(key, value) {
  try {
    if (value === undefined) return JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { return null; }
}

const defaultPrefs = { vibrate: true, autoPopup: true };
let prefs = Object.assign({}, defaultPrefs, storage('alertPrefs2') || {});
function savePrefs() { storage('alertPrefs2', prefs); }

let data = storage('tempo3');
if (!Clima.valid(data)) data = null;
let chosen = find(storage('bairro')), tab = 0, modal = '', query = '', sort = 'name', period = 'now';
let busy = false, failed = false, cached = Boolean(data), lastTry = 0, toastTimer, lastFocus;
let lastAlertSig = storage('lastAlertSig2') || '';
let lastAlertAt = Number(storage('lastAlertAt2') || 0);
let pendingAlertEval = null;

function isSplashActive() {
  try {
    return Boolean(window.AndroidBridge && typeof window.AndroidBridge.aberturaAtiva === 'function' && window.AndroidBridge.aberturaAtiva());
  } catch (e) { return false; }
}

window.aoTerminarAbertura = () => {
  if (pendingAlertEval) {
    const ev = pendingAlertEval;
    pendingAlertEval = null;
    maybeNotifyAlerts(ev, false);
  }
};

const forecast = b => Clima.forecast(data, AREA, b);
const selection = () => chosen ? chosen.name : city;
const digits = () => chosen ? 1 : 0;
const settings = [
  ['sun', 'Agora'],
  ['shield', 'Alertas'],
  ['calendar', '7 dias'],
  ['map', 'Bairros'],
  ['info', 'Sobre'],
  ['activity', 'Dengue']
];

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').className = '', 3200);
}

function triggerVibration(level) {
  const lv = level || 'alerta';
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.vibrar === 'function') {
      return Boolean(window.AndroidBridge.vibrar(lv));
    }
  } catch (e) {}
  try {
    if (navigator && typeof navigator.vibrate === 'function') {
      const patterns = {
        emergencia: [480, 140, 480, 140, 480, 180, 650],
        alerta: [340, 130, 340, 130, 420],
        atencao: [220, 110, 220],
        teste: [260, 110, 360]
      };
      return navigator.vibrate(patterns[lv] || patterns.alerta);
    }
  } catch (e) {}
  return false;
}

function evaluateHealth() {
  if (!data) return null;
  const c = data.current, d = data.daily;
  const f = forecast(chosen);
  const inmetToday = Clima.extractInmetDay(data._inmetForecast, d.time[0]);
  const uvNow = finite(c.uv_index) ? c.uv_index : 0;
  const uvMaxToday = d.uv_index_max && finite(d.uv_index_max[0]) ? d.uv_index_max[0] : uvNow;
  const uvaNow = finite(c.uva_wm2) ? c.uva_wm2 : Clima.uvaWm2(c.shortwave_radiation, c.cloud_cover, uvNow, c.is_day);
  const uvaMaxToday = d.uva_wm2_max && finite(d.uva_wm2_max[0]) ? d.uva_wm2_max[0] : uvaNow;
  return OMS.avaliar({
    temp: f.now,
    apparent: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    uvNow,
    uvMaxToday,
    uvaNow,
    uvaMaxToday,
    isDay: c.is_day,
    cloud: c.cloud_cover,
    inmetAlerts: data._inmetAlerts || [],
    inmetToday,
    chosenNeighborhood: chosen || null
  });
}

function maybeNotifyAlerts(evalRes, forceOnManual) {
  if (!evalRes || !evalRes.count) return;
  if (!forceOnManual && isSplashActive()) {
    pendingAlertEval = evalRes;
    return;
  }
  const now = Date.now();
  const changed = evalRes.signature !== lastAlertSig;
  const expired = (now - lastAlertAt) > 3 * 3600000; // relembra a cada 3h se persistir crítico
  const shouldTrigger = forceOnManual || changed || expired;
  if (!shouldTrigger) return;

  lastAlertSig = evalRes.signature;
  lastAlertAt = now;
  storage('lastAlertSig2', lastAlertSig);
  storage('lastAlertAt2', lastAlertAt);

  if (prefs.vibrate) {
    triggerVibration(evalRes.highest);
  }
  if (prefs.autoPopup && !modal) {
    openAlertModal(evalRes, false);
  }
}

function refreshButton() {
  return '<button class="refresh circle" data-do="refreshMenu" aria-label="Opções de atualização">' + icon('refresh', 21) + '</button>';
}
function updateMenu() {
  return '<div class="prose"><button class="primary full" data-do="refreshWeather">Atualizar previsão do tempo</button>' +
    '<p>Consulta as condições atuais e os alertas meteorológicos oficiais.</p>' +
    '<button class="outline full" style="margin-top:12px" data-do="appUpdate">Atualizar aplicativo</button>' +
    '<p>Verifique novas versões do Clima Juazeiro ou ative o download automático em Wi-Fi.</p></div>';
}
function picker() {
  return '<button class="picker" data-do="locations">' + icon('pin', 22) + '<b>' + esc(selection()) + '</b>' + icon('down', 17) + '</button>';
}
function pageHead(title, subtitle) {
  return '<header class="page-head"><div><h1>' + title + '</h1>' + subtitle + '</div>' + refreshButton() + '</header>';
}
function status() {
  if (data && (failed || cached)) {
    return '<button data-do="update" class="notice">' + icon(failed ? 'offline' : 'clock', 16) +
      'Dados salvos às ' + esc(data.current.time.slice(11)) + (busy ? ' · Atualizando…' : ' · Tentar atualizar') + '</button>';
  }
  return '';
}
function activeSourceNames() {
  if (!data || !data._sources) return 'INMET · CPTEC/INPE · CAMS';
  const s = data._sources;
  const list = [];
  if (s.inmetForecast || s.inmetAlerts) list.push('INMET');
  if (s.cptec) list.push('CPTEC/INPE');
  list.push(s.camsUv ? 'CAMS/Open-Meteo' : 'Open-Meteo');
  return list.join(' · ');
}
function stamp() {
  return '<div class="stamp">' + esc(activeSourceNames()) + ' · ' + (cached ? 'Dados salvos' : 'Atualização') + ' às ' + esc(data.current.time.slice(11)) + ' · Horário da Bahia</div>';
}
function dayShift(c) {
  if (c && c.is_day === 0) return 'noite';
  let h;
  if (c && typeof c.time === 'string' && c.time.length >= 13) {
    h = Number(c.time.slice(11, 13));
  } else {
    h = Number(new Date(Date.now() - 3 * 3600000).toISOString().slice(11, 13));
  }
  if (!finite(h)) return 'manha';
  if (h < 5 || h >= 18) return 'noite';
  if (h < 12) return 'manha';
  return 'tarde';
}
function situation(c) {
  const shift = dayShift(c);
  const cover = c.weather_code >= 3;
  return ' shift-' + shift + (cover ? ' clouds' : '') + (c.weather_code >= 51 ? ' rainy' : '');
}
function landscape(c) {
  const current = SCENES[sceneIdx] || SCENES[0];
  const next = SCENES[(sceneIdx + 1) % SCENES.length];
  const ken = sceneStep % 2 === 0 ? 'ken-a' : 'ken-b';
  const aShow = sceneSlot === 'a';
  return '<div class="scene" aria-hidden="true">' +
    '<div class="scene-slides">' +
      '<img class="scene-img a' + (aShow ? ' show ' + ken : '') + '" src="' + (aShow ? current.file : next.file) + '" alt="">' +
      '<img class="scene-img b' + (!aShow ? ' show ' + ken : '') + '" src="' + (!aShow ? current.file : next.file) + '" alt="">' +
    '</div>' +
    '<div class="scene-glow"></div>' +
    '<div class="scene-scrim"></div>' +
    '<div class="scene-fx"><svg viewBox="0 0 400 390" preserveAspectRatio="xMidYMin slice">' +
      '<g class="fx-stars" fill="#fffdf0">' +
        '<path d="M326 112a16 16 0 1 0 18 18 12.5 12.5 0 1 1-18-18z" opacity=".88"/>' +
        '<circle cx="244" cy="48" r="1.6"/><circle cx="288" cy="74" r="1.3"/><circle cx="356" cy="148" r="1.4"/>' +
        '<circle cx="210" cy="86" r="1.2"/><circle cx="302" cy="158" r="1.3"/><circle cx="268" cy="124" r="1.1"/>' +
        '<circle cx="348" cy="82" r="1.4"/><circle cx="232" cy="138" r="1.1"/>' +
      '</g>' +
      '<g class="fx-cloud" fill="#f7faf9">' +
        '<path d="M236 172Q236 150 258 150Q263 128 282 128Q308 94 331 139Q362 134 360 172Z"/>' +
      '</g>' +
      '<path class="fx-rain" stroke="#cfe8f8" stroke-width="2.2" stroke-linecap="round" d="M238 78l-8 24m28-14l-9 26m31-20l-8 24m30-16l-9 26m32-22l-8 24m30-14l-9 26m-130 34l-8 24m34-16l-9 26m35-20l-8 24m36-14l-9 26"/>' +
    '</svg></div></div>';
}
function scenePill(c) {
  const current = SCENES[sceneIdx] || SCENES[0];
  const shift = dayShift(c);
  return '<button class="scene-pill" data-do="nextScene" aria-label="Trocar paisagem de Juazeiro"><i></i><span>' +
    esc(current.label) + ' · ' + SHIFT_LABELS[shift] + '</span></button>';
}
function advanceScene(manual = false) {
  if (sceneBusy) return;
  if (!manual && (tab !== 0 || document.hidden || modal || isSplashActive())) return;
  const imgA = $('.scene-img.a');
  const imgB = $('.scene-img.b');
  if (!imgA || !imgB) return;
  const nextIdx = (sceneIdx + 1) % SCENES.length;
  const next = SCENES[nextIdx];
  const incoming = sceneSlot === 'a' ? imgB : imgA;
  const outgoing = sceneSlot === 'a' ? imgA : imgB;
  sceneBusy = true;
  const finishSwap = () => {
    sceneIdx = nextIdx;
    sceneSlot = sceneSlot === 'a' ? 'b' : 'a';
    sceneStep++;
    storage('heroSceneIdx', sceneIdx);
    const ken = sceneStep % 2 === 0 ? 'ken-a' : 'ken-b';
    incoming.src = next.file;
    incoming.classList.remove('ken-a', 'ken-b', 'show');
    void incoming.offsetWidth;
    incoming.classList.add('show', ken);
    outgoing.classList.remove('show');
    const pillSpan = $('.scene-pill span');
    if (pillSpan) {
      const c = data ? data.current : { is_day: 1, weather_code: 0 };
      pillSpan.textContent = next.label + ' · ' + SHIFT_LABELS[dayShift(c)];
    }
    setTimeout(() => { sceneBusy = false; }, 900);
  };
  const pre = new Image();
  pre.onload = finishSwap;
  pre.onerror = () => { sceneBusy = false; };
  pre.src = next.file;
}

function shortAlertName(a) {
  if (!a) return '';
  if (a.type === 'umidade') return 'Umidade ' + (a.metric || 'baixa');
  if (a.type === 'uv') return a.title.replace(/\s*\([^)]*\)/g, '').replace(/\s*&\s*UVA/i, '').replace(/^Índice\s+/i, '').trim() + (a.metric ? ' (' + a.metric.replace(/^UV\s*/i, '') + ')' : '');
  if (a.type === 'calor') return 'Calor ' + (a.metric || 'elevado');
  return a.title.split(' · ')[0];
}
function alertBanner(ev) {
  if (!ev || !ev.count) return '';
  const titles = ev.alerts.slice(0, 2).map(shortAlertName).join(' · ');
  const extraCount = ev.count > 2 ? ' (+' + (ev.count - 2) + ')' : '';
  return '<button class="alert-banner lv-' + ev.highest + '" data-do="openAlerts">' +
    '<span class="ab-ico">' + icon(ev.highest === 'emergencia' ? 'alert' : 'shield', 20) + '</span>' +
    '<span class="ab-body">' +
      '<span class="ab-kicker">Aviso OMS · ' + esc(ev.highestMeta.label) + (ev.count > 1 ? ' · ' + ev.count + ' alertas' : '') + '</span>' +
      '<b>' + esc(titles + extraCount) + '</b>' +
      '<small>Toque para ver orientações da OMS</small>' +
    '</span>' +
    icon('right', 17) +
  '</button>';
}

function metric(symbol, title, value, unit, pillHtml) {
  return '<span>' + icon(symbol, 24) + '<b>' + value + '<small>' + unit + '</small></b><span>' + title + '</span>' + (pillHtml || '') + '</span>';
}

function metrics(ev) {
  const c = data.current, d = data.daily;
  const humLv = ev ? ev.monitors.umidade.level : 'normal';
  const humMeta = OMS.LEVELS[humLv];
  const humPill = humLv !== 'normal'
    ? '<em class="pill-mini" style="background:' + humMeta.bg + ';color:' + humMeta.color + '">' + humMeta.label + ' OMS</em>'
    : '<em class="pill-mini" style="background:#eef5f2;color:#3d635c">OMS > 60%</em>';

  const uvNow = finite(c.uv_index) ? c.uv_index : 0;
  const uvMax = d.uv_index_max && finite(d.uv_index_max[0]) ? d.uv_index_max[0] : uvNow;
  const uvaNow = finite(c.uva_wm2) ? c.uva_wm2 : 0;
  const uvc = OMS.uvClass(c.is_day ? uvNow : uvMax);
  const uvLabel = c.is_day ? 'UV ' + label(uvNow, 1) : 'UV 0';
  const uvSub = c.is_day
    ? '<em class="pill-mini" style="background:' + uvc.bg + ';color:' + uvc.color + '">' + uvc.badge + ' · UVA ' + Math.round(uvaNow) + ' W/m²</em>'
    : '<em class="pill-mini" style="background:' + uvc.bg + ';color:' + uvc.color + '">Pico hoje ' + label(uvMax, 1) + ' (' + uvc.badge + ')</em>';

  return '<button data-do="details" class="panel full"><span class="metrics">' +
    metric('drop', 'Umidade do ar', label(c.relative_humidity_2m), '%', humPill) +
    metric('uv', 'Índice UV & UVA', uvLabel, '', uvSub) +
    metric('rain', c.interval ? 'Chuva · ' + Math.round(c.interval / 60) + ' min' : 'Chuva', label(c.precipitation, c.precipitation % 1 ? 1 : 0), ' mm', '') +
    metric('wind', 'Vento', label(c.wind_speed_10m), ' km/h', '') +
    '</span></button>';
}

function sourcesStrip() {
  if (!data || !data._sources) return '';
  const s = data._sources;
  const inmetToday = Clima.extractInmetDay(data._inmetForecast, data.daily.time[0]);
  const cptecNext = data._cptecForecast && Array.isArray(data._cptecForecast.dias) ? data._cptecForecast.dias[0] : null;
  let note = '';
  if (inmetToday) {
    note = 'INMET hoje: ' + esc(inmetToday.resumo || 'Juazeiro') +
      (finite(inmetToday.temp_min) && finite(inmetToday.temp_max) ? ' · ' + Math.round(inmetToday.temp_min) + '° a ' + Math.round(inmetToday.temp_max) + '°' : '') +
      (finite(inmetToday.umidade_min) ? ' · Umid. mín. ' + Math.round(inmetToday.umidade_min) + '%' : '');
  } else if (cptecNext) {
    const cRange = finite(cptecNext.minima) && finite(cptecNext.maxima)
      ? ' · ' + temp(cptecNext.minima) + ' a ' + temp(cptecNext.maxima) : '';
    note = 'CPTEC/INPE (' + esc(dateText(cptecNext.dia, true)) + '): ' + esc(Clima.cptecDesc(cptecNext.tempo)) + cRange;
  }
  return '<button class="sources-strip" data-do="sources">' +
    '<div class="row"><h3>Fontes oficiais monitoradas</h3><span class="more">Comparar ' + icon('right', 14) + '</span></div>' +
    '<div class="source-chips">' +
      '<span class="source-chip ' + (s.inmetForecast || s.inmetAlerts ? 'ok' : 'off') + '"><i></i>INMET</span>' +
      '<span class="source-chip ' + (s.cptec ? 'ok' : 'off') + '"><i></i>CPTEC/INPE</span>' +
      '<span class="source-chip ' + (s.camsUv ? 'ok' : 'off') + '"><i></i>Copernicus CAMS UV</span>' +
      '<span class="source-chip ok"><i></i>Open-Meteo</span>' +
    '</div>' +
    (note ? '<div class="inmet-line">' + note + '</div>' : '') +
  '</button>';
}

function hourly(f) {
  const { current: c, hourly: h } = data;
  let slots = '';
  for (let j = 0; j < 24; j++) {
    const k = f.start + j - 1;
    if (j > 0 && (k < 0 || k >= h.time.length)) break;
    const t = j ? h.time[k].slice(11, 13) + 'h' : (failed ? c.time.slice(11) : 'Agora');
    const code = j ? h.weather_code[k] : c.weather_code;
    const day = j ? h.is_day[k] : c.is_day;
    const v = j ? f.temps[k] : f.now;
    const uv = j ? (h.uv_index ? h.uv_index[k] : null) : c.uv_index;
    const uvc = OMS.uvClass(uv);
    const uvBadge = day && finite(uv) && uv >= 3
      ? '<span class="slot-uv" style="background:' + (j === 0 ? 'rgba(255,255,255,.22)' : uvc.bg) + ';color:' + (j === 0 ? '#fff' : uvc.color) + '">UV ' + Math.round(uv) + '</span>'
      : '';
    slots += '<button class="slot" data-do="hours" data-id="' + (j ? k : -1) + '"><span>' + t + '</span>' + weather(code, day, 28) + '<b>' + temp(v, digits()) + '</b>' + uvBadge + '</button>';
  }
  return '<section><div class="row head"><h2>Próximas horas</h2><button class="link" data-do="hours">Ver 24 h' + icon('right', 16) + '</button></div><div class="slots">' + slots + '</div></section>';
}

function miniMap() {
  return '<svg aria-hidden="true" class="mini" viewBox="175 -8 385 240">' + paths(null) + '</svg>';
}

function compareCard() {
  if (chosen && data) {
    const adj = forecast(chosen).delta;
    return '<button class="green-card" data-do="method"><span>' + icon('leaf', 21) + '<b>Estimativa do bairro</b><small>' + pct(chosen.urbanTreePct) + ' de cobertura arbórea · 2021</small><small>' +
      (Math.abs(adj) < .05 ? 'Ajuste menor que 0,1 °C' : (adj < 0 ? '−' : '+') + label(Math.abs(adj), 1) + ' °C em relação à cidade') +
      '</small></span>' + icon('right', 18) + '</button>';
  }
  return '<button class="green-card" data-do="locations"><span><b>Temperatura e sombra por bairro</b><small>Compare os ' + rows.length + ' bairros de Juazeiro</small></span>' + miniMap() + icon('right', 18) + '</button>';
}

function offline() {
  return '<div class="panel empty">' + (busy ? '<div class="spinner"></div><h2>Consultando INMET, CPTEC/INPE e previsão…</h2>' :
    icon('offline', 33) + '<h2>Previsão indisponível</h2><p>Verifique sua conexão e tente de novo. Os guias oficiais da OMS e a cobertura vegetal dos bairros continuam disponíveis sem internet.</p><button class="primary" data-do="update">Tentar novamente</button>') + '</div>';
}

function home() {
  const c = data ? data.current : { is_day: 1, weather_code: 0 };
  const f = data ? forecast(chosen) : null;
  const ev = data ? evaluateHealth() : null;
  const t = c.time || Clima.localDay(Date.now());
  let reading = '';
  if (data) {
    reading = '<div class="reading' + (chosen ? ' decimal' : '') + '"><div class="temperature">' + label(f.now, digits()) + '<span>°C</span></div>' +
      '<div class="condition">' + condition(c.weather_code, c.is_day) + '</div>' +
      '<div class="hero-foot"><div class="highlow">' + icon('up', 15) + temp(f.max[0], digits()) + icon('low', 15) + temp(f.min[0], digits()) + '</div>' +
      scenePill(c) + '</div></div>';
  } else {
    reading = '<div class="hero-foot hero-foot-only">' + scenePill(c) + '</div>';
  }
  return '<div class="hero' + situation(c) + '">' + landscape(c) + '<div class="hero-inner"><div class="row"><div class="place">' + picker() +
    '<div class="date">' + (chosen ? 'Juazeiro, BA · ' + dateText(t, true) : dateText(t)) + (data ? ' · ' + esc(c.time.slice(11)) : '') + '</div></div>' + refreshButton() + '</div>' +
    (chosen ? '<button class="tag" data-do="method">' + icon('leaf', 14) + 'Estimativa experimental</button>' : '') +
    reading + '</div></div>' +
    '<div class="content overlap">' +
    (data ? alertBanner(ev) + metrics(ev) + status() + (chosen ? '<p class="note">Umidade, UV/UVA, chuva e vento de Juazeiro</p>' : '') + hourly(f) + sourcesStrip() : offline()) +
    compareCard() + '<button class="dg-entry" data-do="tab" data-id="5"><span><b>Dengue em Juazeiro</b><small>Registros por bairro e histórico de chuva</small></span>' + icon('right', 18) + '</button>' + (data ? stamp() : '') + '</div>';
}

function alertsPage() {
  const ev = data ? evaluateHealth() : null;
  let result = pageHead('Alertas OMS', '<p>Monitoramento de calor, umidade, UV e UVA</p>');

  if (ev) {
    const m = ev.monitors;
    result += '<div class="monitor-grid">' +
      '<button class="monitor-card lv-' + m.calor.level + '" data-do="guide" data-id="calor">' + icon('thermo', 22) + '<span class="mc-title">Calor</span><strong>' + esc(m.calor.value) + '</strong><small>' + esc(m.calor.badge) + '</small></button>' +
      '<button class="monitor-card lv-' + m.umidade.level + '" data-do="guide" data-id="umidade">' + icon('drop', 22) + '<span class="mc-title">Umidade</span><strong>' + esc(m.umidade.value) + '</strong><small>' + esc(m.umidade.badge) + '</small></button>' +
      '<button class="monitor-card lv-' + m.uv.level + '" data-do="guide" data-id="uv">' + icon('uv', 22) + '<span class="mc-title">UV & UVA</span><strong>' + esc(m.uv.value) + '</strong><small>' + esc(m.uv.badge) + '</small></button>' +
      '</div>';

    if (ev.count > 0) {
      result += ev.alerts.map(a =>
        '<article class="alert-card lv-' + a.level + '">' +
          '<div class="alert-head-row"><span class="alert-pill lv-' + a.level + '">' + icon('alert', 13) + OMS.LEVELS[a.level].label + '</span><strong>' + esc(a.metric) + '</strong></div>' +
          '<h3>' + esc(a.title) + '</h3>' +
          '<p>' + esc(a.summary) + '</p>' +
          '<div class="src">Fonte: ' + esc(a.source) + '</div>' +
          '<div class="act-row"><button class="primary" data-do="openAlerts">Ver como proceder (OMS)</button></div>' +
        '</article>'
      ).join('');
    } else {
      const peakUv = ev.uvPeakToday && finite(ev.uvPeakToday.uv) ? label(ev.uvPeakToday.uv, 1) + ' (' + ev.uvPeakToday.cls.badge + ')' : '—';
      result += '<div class="ok-box"><h3>Nenhum alerta crítico ativo neste momento</h3>' +
        '<p>Temperatura, umidade e índice UV/UVA estão abaixo dos patamares de alerta agora. Pico de UV previsto para hoje: <b>' + esc(peakUv) + '</b> (proteja-se entre 10h e 16h).</p></div>';
    }
  } else {
    result += status() || '<div class="panel empty"><p>Conecte-se à internet para avaliar os alertas meteorológicos em tempo real. Os protocolos oficiais da OMS abaixo estão sempre disponíveis offline.</p></div>';
  }

  result += '<div class="panel ctrl-panel">' +
    '<h3>Avisos na tela e vibração</h3>' +
    '<div class="toggle-row"><div><b>Vibrar celular nos alertas</b><small>Vibração diferenciada para Atenção, Alerta e Emergência</small></div>' +
      '<button class="switch-btn" data-do="togglePref" data-id="vibrate" aria-label="Vibrar celular nos alertas" aria-pressed="' + Boolean(prefs.vibrate) + '"></button></div>' +
    '<div class="toggle-row"><div><b>Abrir aviso automático na tela</b><small>Exibe o alerta e as orientações da OMS ao detectar risco</small></div>' +
      '<button class="switch-btn" data-do="togglePref" data-id="autoPopup" aria-label="Abrir aviso automático na tela" aria-pressed="' + Boolean(prefs.autoPopup) + '"></button></div>' +
    '<button class="outline test-btn" data-do="testAlert">' + icon('vibrate', 18) + 'Testar aviso na tela + vibração</button>' +
  '</div>';

  result += '<div class="panel" style="margin-top:15px">' +
    '<div style="padding:15px 17px 6px"><h3>Protocolos Oficiais da OMS</h3><p class="note" style="text-align:left;margin:4px 0 0">Orientações baseadas em documentos científicos oficiais</p></div>' +
    ['calor', 'umidade', 'uv'].map(k => {
      const p = OMS.PROTOCOLS[k];
      return '<button class="guide-btn" data-do="guide" data-id="' + k + '">' +
        '<span class="g-ico">' + icon(p.icon, 20) + '</span>' +
        '<span class="g-txt"><b>' + esc(p.titulo) + '</b><small>' + esc(p.base) + '</small></span>' +
        icon('right', 17) +
      '</button>';
    }).join('') +
  '</div>';

  if (data) result += sourcesStrip() + stamp();
  return result;
}

function aboutDelta() {
  return chosen ? '<button class="notice neutral" data-do="method">' + icon('leaf', 17) + 'Estimativa experimental do bairro ' + icon('info', 15) + '</button>' : '';
}

function week() {
  let result = pageHead('Próximos 7 dias', picker());
  if (!data) return result + offline();
  const f = forecast(chosen), d = data.daily;
  let days = '';
  for (let i = 0; i < 7; i++) {
    const day = i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : weekdays[new Date(d.time[i] + 'T12:00Z').getUTCDay()];
    const uvMax = d.uv_index_max && finite(d.uv_index_max[i]) ? d.uv_index_max[i] : null;
    const uvc = OMS.uvClass(uvMax);
    const uvTag = finite(uvMax)
      ? '<span class="day-uv" style="background:' + uvc.bg + ';color:' + uvc.color + '">UV ' + Math.round(uvMax) + '</span>'
      : '';
    days += '<button class="day-button full" data-do="day" data-id="' + i + '"><span class="day"><span><b>' + day + '</b><small>' + dateText(d.time[i], true) + uvTag + '</small></span>' +
      weather(d.weather_code[i], 1, 30) +
      '<span class="prob">' + icon('drop', 14) + label(d.precipitation_probability_max[i]) + '%</span>' +
      '<span class="range"><b>' + temp(f.min[i], digits()) + '</b><b>' + temp(f.max[i], digits()) + '</b></span>' + icon('right', 15) + '</span></button>';
  }
  return result + status() + aboutDelta() + '<div class="week-head"><span>Dia</span><span>Chuva</span><span>Mín. &nbsp; Máx.</span></div><div class="panel days">' + days + '</div>' +
    '<p class="note">Toque em um dia para ver previsão hora a hora, Índice UV, UVA e comparativo INMET / CPTEC-INPE.</p>' + sourcesStrip() + stamp();
}

function paths(active) {
  return rows.map(b => {
    const c = ['#d1eada', '#92d5b0', '#42b38c', '#13816b', '#095446'][b.urbanTreePct < 1 ? 0 : b.urbanTreePct < 3 ? 1 : b.urbanTreePct < 8 ? 2 : b.urbanTreePct < 15 ? 3 : 4];
    return '<path d="' + b.path + '" fill="' + (b === active ? '#ffa73b' : c) + '" data-do="polygon" data-id="' + b.code + '"/>';
  }).join('');
}

function neighborhoodItem(b, selected, v) {
  const c = !b ? 'city' : b.code;
  return '<button class="area-item full' + (selected ? ' selected' : '') + '" data-do="choose" data-id="' + c + '"><span class="area-content"><span><b>' + esc(b ? b.name : city) + '</b>' +
    '<small>' + (b ? icon('leaf', 14) + pct(b.urbanTreePct) + ' de árvores' + (b.urbanTreePct < 1 ? ' · Alta exposição solar' : '') : 'Previsão da cidade') + '</small></span>' +
    (finite(v) ? '<strong>' + temp(v, 1) + '</strong>' : '') + icon(selected ? 'check' : 'right', 18) + '</span></button>';
}

function areaValue(b) {
  if (!data) return null;
  if (period === 'now') {
    const c = data.current, d = data.daily;
    return c.temperature_2m + Clima.ajuste(AREA, b, c.time, c.cloud_cover, d.sunrise[0], d.sunset[0]);
  }
  const f = forecast(b);
  return f.max[Number(period)];
}

function areaRows() {
  if (!data && sort === 'hot') sort = 'name';
  let list = rows.filter(b => fold(b.name).includes(fold(query))).map(b => ({ b, v: areaValue(b) }));
  if (sort === 'green') list.sort((a, b) => b.b.urbanTreePct - a.b.urbanTreePct);
  if (sort === 'hot') list.sort((a, b) => b.v - a.v);
  const cityRow = (!query || fold(city).includes(fold(query))) ? neighborhoodItem(null, !chosen, areaValue(null)) : '';
  return cityRow + list.map(item => neighborhoodItem(item.b, item.b === chosen, item.v)).join('') ||
    '<div class="empty">Nenhum bairro encontrado. Tente outro nome.</div>';
}

function neighborhoods() {
  return '<div class="row page-head"><div><h1>Bairros</h1><p>' + (data ? 'Estimativas para ' + rows.length + ' bairros' : 'Juazeiro, BA · ' + rows.length + ' bairros') + '</p></div>' +
    '<button class="outline" data-do="map">' + icon('map', 18) + 'Mapa</button></div>' + status() +
    '<label class="search">' + icon('search', 21) + '<input aria-label="Buscar bairro" id="search" type="search" placeholder="Buscar bairro" autocomplete="off"></label>' +
    (data ? '<div class="switch">' + [['now', 'Agora'], ['0', 'Máx. hoje'], ['1', 'Máx. amanhã']].map(([i, t]) =>
      '<button data-do="period" data-id="' + i + '" aria-pressed="' + (period === i) + '">' + t + '</button>').join('') + '</div>' : '') +
    '<div class="row options"><button class="link" data-do="method">' + icon('info', 16) + 'Árvores · ' + AREA.year + '</button>' +
    '<label>Ordenar <select aria-label="Ordenar bairros" id="sort">' + [['name', 'A – Z'], ['green', 'Mais árvores'], ['hot', 'Mais quente']].filter(([i]) => i !== 'hot' || data).map(([i, t]) =>
      '<option value="' + i + '" ' + (sort === i ? 'selected' : '') + '>' + t + '</option>').join('') + '</select></label></div>' +
    (data && period === 'now' && !data.current.is_day ? '<p class="note">À noite o ajuste é zero. Compare as máximas de amanhã.</p>' : '') +
    (!data ? '<button class="notice" data-do="update">' + (busy ? 'Atualizando…' : 'Sem previsão · Tentar novamente') + '</button>' : '') +
    '<div class="panel areas" id="list">' + areaRows() + '</div><p class="note">Limites do IBGE · Censo 2022</p>';
}

function link(text, url) {
  return '<a href="' + url + '">' + text + ' ' + icon('external', 14) + '</a>';
}

function method() {
  const cityTrees = pct(AREA.city.urbanTreePct);
  return '<div class="prose">' + (chosen ? '<h3>' + esc(chosen.name) + '</h3><p>O satélite classificou <b>' + pct(chosen.urbanTreePct) +
    '</b> da área analisada como árvores e <b>' + pct(chosen.urbanVegPct) + '</b> como vegetação no total, incluindo as árvores.</p>' : '') +
    '<h3>Como estimamos a temperatura</h3><p>A previsão de Juazeiro é a referência para os ' + rows.length + ' bairros. Em tardes de sol, o cálculo reduz um pouco a temperatura nos bairros com mais árvores que a média urbana (' + cityTrees + '). Nos demais, ela pode subir um pouco.</p>' +
    '<p><b>É uma estimativa experimental.</b> Ainda não foi validada com termômetros nos bairros. A diferença pode ser menor que o erro da previsão. Umidade, UV, chuva e vento são os mesmos em toda a cidade.</p>' +
    '<h3>O que o satélite viu</h3><p>Usamos o ESA WorldCover de 2021, com resolução de 10 m, e os limites do IBGE de 2022. Contamos a terra até 100 m de áreas construídas em cada bairro, sem água permanente. Na cidade, ' + pct(AREA.city.urbanVegPct) + ' dessa área tem vegetação, incluindo cultivos.</p>' +
    '<h3>Quanto muda</h3><p>Para cada 10 pontos percentuais de árvores acima da média, o resfriamento chega a 0,3 °C. Esse valor vem da revisão de ' + link('Krayenhoff e colegas (2021)', 'https://doi.org/10.1088/1748-9326/abdcf1') + ' para tardes claras de verão.</p>' +
    '<p>O app supõe que o efeito cresce do nascer do sol até as 14h e cai até o pôr do sol. Uma cobertura de nuvens de 50% reduz o efeito à metade. À noite, com céu totalmente encoberto ou sem dados de nuvens, o ajuste é zero. O limite é de 1 °C para mais ou para menos.</p></div>';
}

function about() {
  return '<div class="page-head"><div><h1>Sobre o app</h1><p>Clima Juazeiro · Versão ' + esc(appVersion()) + ' (Alertas e Dengue)</p></div></div>' +
    '<div class="panel prose"><h3>Atualizações do aplicativo</h3>' +
    '<p>Verifique se há uma nova versão do Clima Juazeiro ou configure o download automático em rede sem cobrança de dados.</p>' +
    '<button class="outline full" data-do="appUpdate">Verificar atualizações do aplicativo</button></div>' +
    '<div class="panel prose"><h3>Fontes climáticas oficiais e confiáveis</h3>' +
    '<p>O aplicativo coleta e cruza automaticamente dados de órgãos meteorológicos oficiais e modelos atmosféricos científicos abertos para Juazeiro, BA (IBGE 2918407 · 9,430° S, 40,503° O):</p>' +
    '<p>• ' + link('Portal do INMET', 'https://portal.inmet.gov.br/') + ' — Previsão oficial do município (manhã, tarde e noite) e <b>Avisos Meteorológicos Oficiais (Alert-AS)</b> vigentes para Juazeiro-BA (como Baixa Umidade e Onda de Calor).</p>' +
    '<p>• ' + link('CPTEC / INPE', 'https://www.cptec.inpe.br/') + ' — Previsão oficial de 7 dias do Instituto Nacional de Pesquisas Espaciais (localidade 2825).</p>' +
    '<p>• ' + link('Copernicus CAMS (ECMWF)', 'https://atmosphere.copernicus.eu/') + ' e ' + link('Open-Meteo', 'https://open-meteo.com/') + ' — Leitura em intervalos de 15 minutos, série horária de 7 dias, <b>Índice UV atmosférico</b> e radiação solar global para estimativa física da exposição <b>UVA (315–400 nm)</b>.</p>' +
    '<p><small>Nota sobre Climatempo e Google Clima: suas APIs comerciais exigem chave privada/faturamento e não podem ser embutidas em aplicativo aberto sem servidor próprio. Você pode consultá-las diretamente pelo navegador: ' +
    link('Climatempo Juazeiro', 'https://www.climatempo.com.br/previsao-do-tempo/cidade/60/juazeiro-ba') + ' · ' +
    link('Google Clima Juazeiro', 'https://www.google.com/search?q=clima+juazeiro+ba') + '.</small></p></div>' +
    '<div class="panel prose"><h3>Critérios científicos e pareceres da OMS</h3>' +
    '<p>Todos os alertas na tela, padrões de vibração e recomendações de autoproteção seguem publicações oficiais da <b>Organização Mundial da Saúde (OMS / WHO)</b>, <b>Organização Meteorológica Mundial (OMM / WMO)</b>, <b>ICNIRP</b> e <b>INMET</b>:</p>' +
    '<div class="ref-list">' + OMS.REFERENCES.map(r =>
      '<a class="ref-item" href="' + r.url + '"><b>' + esc(r.org) + ' ' + icon('external', 12) + '</b>' + esc(r.title) + '</a>'
    ).join('') + '</div></div>' +
    '<div class="panel">' + method() + '</div>' +
    '<div class="panel prose"><h3>Dados territoriais e privacidade</h3><p>' +
    link('IBGE, Censo 2022', 'https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/26565-malhas-de-setores-censitarios-divisoes-intramunicipais.html') + ' · Recorte dos bairros de Juazeiro.</p><p>' +
    link('ESA WorldCover 2021 v200', 'https://doi.org/10.5281/zenodo.7254221') + ' · Percentuais arbóreos por bairro.</p><small>' + esc(AREA.credit) + '</small>' +
    '<h3>Privacidade</h3><p>O app usa coordenadas fixas de Juazeiro, não acessa GPS nem coleta dados pessoais. Suas preferências de alerta/vibração, bairro selecionado e último cache ficam apenas no aparelho.</p>' +
    '<small>Manrope © 2018 The Manrope Project Authors · SIL Open Font License 1.1.</small></div>';
}

function details() {
  const { current: c, daily: d } = data;
  const dir = finite(c.wind_direction_10m) ? ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][((Math.round(c.wind_direction_10m / 45) % 8) + 8) % 8] : '';
  const interval = c.interval ? Math.round(c.interval / 60) + ' min' : 'intervalo atual';
  const uvNow = finite(c.uv_index) ? c.uv_index : 0;
  const uvMax = d.uv_index_max && finite(d.uv_index_max[0]) ? d.uv_index_max[0] : uvNow;
  const uvaNow = finite(c.uva_wm2) ? c.uva_wm2 : 0;
  const uvaMax = d.uva_wm2_max && finite(d.uva_wm2_max[0]) ? d.uva_wm2_max[0] : uvaNow;
  const uvcNow = OMS.uvClass(uvNow);
  const uvcMax = OMS.uvClass(uvMax);
  const uvac = OMS.uvaClass(uvaNow);
  const inmetToday = Clima.extractInmetDay(data._inmetForecast, d.time[0]);

  const pairs = [
    ['Sensação térmica', finite(c.apparent_temperature) ? label(c.apparent_temperature, 1) + ' °C' : '—'],
    ['Umidade relativa do ar', label(c.relative_humidity_2m) + '% (OMS ideal > 60%)'],
    ['Índice UV agora (OMS)', label(uvNow, 1) + ' · ' + uvcNow.badge],
    ['Pico UV hoje (CAMS/OM)', label(uvMax, 1) + ' · ' + uvcMax.badge],
    ['Irradiância UVA agora (~95% UV)', Math.round(uvaNow) + ' W/m² · ' + uvac.badge],
    ['Pico UVA estimado hoje', Math.round(uvaMax) + ' W/m²'],
    ['Radiação solar global', finite(c.shortwave_radiation) ? Math.round(c.shortwave_radiation) + ' W/m²' : '—'],
    ['Vento', label(c.wind_speed_10m, 1) + ' km/h ' + (dir || '')],
    ['Chuva em ' + interval, amount(c.precipitation)],
    ['Chuva prevista hoje', amount(d.precipitation_sum[0])],
    ['Maior chance de chuva hoje', label(d.precipitation_probability_max[0]) + '%'],
    ['Nascer / Pôr do sol', (d.sunrise[0] ? d.sunrise[0].slice(11) : '—') + ' · ' + (d.sunset[0] ? d.sunset[0].slice(11) : '—')]
  ];
  if (inmetToday) {
    pairs.push(['INMET hoje (oficial)', esc(inmetToday.resumo || '—') + (finite(inmetToday.umidade_min) ? ' · Umid. mín. ' + Math.round(inmetToday.umidade_min) + '%' : '')]);
  }
  return '<p class="note">Juazeiro, BA · ' + esc(c.time.slice(11)) + '</p><dl>' +
    pairs.map(pair => '<div><dt>' + pair[0] + '</dt><dd>' + pair[1] + '</dd></div>').join('') +
    '</dl><p class="note" style="text-align:left;margin-top:10px">Estimativa UVA (315–400 nm) derivada da irradiância solar global e nebulosidade (fração ~4,7%–5,5% da radiação global; ~95% do UV terrestre segundo OMS/ICNIRP).</p>';
}

function sourcesSheet() {
  const d = data.daily;
  const s = data._sources || {};
  const todayIso = d.time[0];
  const tomorrowIso = d.time[1];
  const inmet0 = Clima.extractInmetDay(data._inmetForecast, todayIso);
  const inmet1 = Clima.extractInmetDay(data._inmetForecast, tomorrowIso);
  const cptec0 = Clima.extractCptecDay(data._cptecForecast, todayIso);
  const cptec1 = Clima.extractCptecDay(data._cptecForecast, tomorrowIso);

  const rowHtml = (name, ok, todayTxt, tomTxt) =>
    '<tr><td><b>' + name + '</b><small>' + (ok ? 'Conectada' : 'Indisponível') + '</small></td><td>' + todayTxt + '</td><td>' + tomTxt + '</td></tr>';

  const uv0 = d.uv_index_max && finite(d.uv_index_max[0]) ? label(d.uv_index_max[0], 1) : '—';
  const uv1 = d.uv_index_max && finite(d.uv_index_max[1]) ? label(d.uv_index_max[1], 1) : '—';
  const om0 = temp(d.temperature_2m_min[0]) + ' a ' + temp(d.temperature_2m_max[0]) + '<small>UV máx. ' + uv0 + '</small>';
  const om1 = temp(d.temperature_2m_min[1]) + ' a ' + temp(d.temperature_2m_max[1]) + '<small>UV máx. ' + uv1 + '</small>';

  const hum0Txt = inmet0 && finite(inmet0.umidade_min)
    ? ' · Umid. ' + Math.round(inmet0.umidade_min) + (finite(inmet0.umidade_max) ? '–' + Math.round(inmet0.umidade_max) : '') + '%'
    : '';
  const in0 = inmet0
    ? temp(inmet0.temp_min) + ' a ' + temp(inmet0.temp_max) + '<small>' + esc(inmet0.resumo) + hum0Txt + '</small>'
    : '—';
  const in1 = inmet1
    ? temp(inmet1.temp_min) + ' a ' + temp(inmet1.temp_max) + '<small>' + esc(inmet1.resumo) + '</small>'
    : '—';

  const cp0 = cptec0 ? temp(cptec0.temp_min) + ' a ' + temp(cptec0.temp_max) + '<small>' + esc(cptec0.resumo) + '</small>' : '<small>Previsão inicia amanhã</small>';
  const cp1 = cptec1 ? temp(cptec1.temp_min) + ' a ' + temp(cptec1.temp_max) + '<small>' + esc(cptec1.resumo) + '</small>' : '—';

  const avisosCount = (data._inmetAlerts || []).length;

  return '<p class="note">Comparativo em tempo real das bases meteorológicas oficiais para Juazeiro, BA (IBGE 2918407 · CPTEC 2825).</p>' +
    '<div class="panel"><table class="src-table"><thead><tr><th>Fonte</th><th>Hoje (' + dateText(todayIso, true) + ')</th><th>Amanhã (' + dateText(tomorrowIso, true) + ')</th></tr></thead><tbody>' +
    rowHtml('INMET (Oficial)', s.inmetForecast || s.inmetAlerts, in0, in1) +
    rowHtml('CPTEC / INPE', s.cptec, cp0, cp1) +
    rowHtml('CAMS / Open-Meteo', true, om0, om1) +
    '</tbody></table></div>' +
    '<div class="proto-block" style="margin-top:12px"><h4>Avisos oficiais do INMET</h4>' +
    '<p style="font-size:13px;color:#324d55">' + (s.inmetAlerts
      ? (avisosCount ? avisosCount + ' aviso(s) oficial(is) vigente(s) para Juazeiro-BA integrados diretamente ao motor de alertas OMS.' : 'Nenhum aviso severo oficial do INMET vigente para Juazeiro-BA no momento.')
      : 'Serviço de avisos do INMET temporariamente indisponível; o monitoramento pelos critérios diretos da OMS segue ativo.') + '</p></div>' +
    '<div class="ref-list">' +
      '<a class="ref-item" href="https://portal.inmet.gov.br/"><b>Portal do INMET ' + icon('external', 12) + '</b>Consultar boletins e alertas oficiais</a>' +
      '<a class="ref-item" href="https://www.cptec.inpe.br/"><b>CPTEC / INPE ' + icon('external', 12) + '</b>Consultar previsão estendida e satélite</a>' +
      '<a class="ref-item" href="https://www.climatempo.com.br/previsao-do-tempo/cidade/60/juazeiro-ba"><b>Climatempo — Juazeiro, BA ' + icon('external', 12) + '</b>Abrir consulta complementar no navegador</a>' +
      '<a class="ref-item" href="https://www.google.com/search?q=clima+juazeiro+ba"><b>Google Clima — Juazeiro, BA ' + icon('external', 12) + '</b>Abrir consulta complementar no navegador</a>' +
    '</div>';
}

function hourlyTable(i, highlight) {
  const { hourly: h, daily: d } = data;
  const f = forecast(chosen), start = i === null ? f.start : i * 24;
  let content = '<p class="note">' + esc(selection()) + (chosen ? ' · Temperatura estimada' : '') + '</p>';
  if (i !== null) {
    const uvMax = d.uv_index_max && finite(d.uv_index_max[i]) ? d.uv_index_max[i] : null;
    const uvc = OMS.uvClass(uvMax);
    const inmetDay = Clima.extractInmetDay(data._inmetForecast, d.time[i]);
    const cptecDay = Clima.extractCptecDay(data._cptecForecast, d.time[i]);
    content += '<div class="summary">' + weather(d.weather_code[i], 1, 39) +
      '<span>' + condition(d.weather_code[i], 1) + '<b>' + temp(f.min[i], digits()) + ' a ' + temp(f.max[i], digits()) + '</b></span>' +
      '<span>UV máx.<b style="color:' + uvc.color + '">' + (finite(uvMax) ? label(uvMax, 1) + ' ' + uvc.badge : '—') + '</b></span></div>';
    if (inmetDay || cptecDay) {
      const parts = [];
      if (inmetDay) parts.push('INMET: ' + temp(inmetDay.temp_min) + ' a ' + temp(inmetDay.temp_max) + (finite(inmetDay.umidade_min) ? ' (umid. mín. ' + Math.round(inmetDay.umidade_min) + '%)' : ''));
      if (cptecDay) parts.push('CPTEC/INPE: ' + temp(cptecDay.temp_min) + ' a ' + temp(cptecDay.temp_max));
      content += '<p class="note" style="text-align:left;margin:0 0 10px">' + esc(parts.join(' · ')) + '</p>';
    }
  }
  content += '<div class="table-scroll"><table class="hourly-table"><thead><tr><th>Hora</th><th>Temp.</th><th>UV</th><th>Umid.</th><th>Chuva</th><th>Vento</th></tr></thead><tbody>';
  for (let k = start; k < start + 24 && k < h.time.length; k++) {
    if (i === null && h.time[k].endsWith('00:00')) content += '<tr class="next"><td colspan="6">Amanhã · ' + dateText(h.time[k], true) + '</td></tr>';
    const uvRaw = h.uv_index && finite(h.uv_index[k]) ? h.uv_index[k] : 0;
    const uv = h.is_day[k] ? uvRaw : 0;
    const uvc = OMS.uvClass(uv);
    const hum = h.relative_humidity_2m[k];
    const humStyle = finite(hum) && hum <= 20 ? ' style="color:#9a3400;font-weight:800"' : (finite(hum) && hum <= 30 ? ' style="color:#8a5200;font-weight:800"' : '');
    content += '<tr' + (k === highlight ? ' class="highlight"' : '') + '><td>' + h.time[k].slice(11, 13) + 'h</td>' +
      '<td><div>' + weather(h.weather_code[k], h.is_day[k], 20) + temp(f.temps[k], digits()) + '</div></td>' +
      '<td style="color:' + (uv >= 6 ? uvc.color : 'inherit') + ';font-weight:' + (uv >= 6 ? 800 : 600) + '">' + (h.is_day[k] ? label(uv, 0) : '0') + '</td>' +
      '<td' + humStyle + '>' + label(hum) + '%</td>' +
      '<td>' + label(h.precipitation_probability[k]) + '%<small>' + amount(h.precipitation[k]) + '</small></td>' +
      '<td>' + label(h.wind_speed_10m[k]) + '<small>km/h</small></td></tr>';
  }
  return content + '</tbody></table></div>' + (chosen ? '<p class="note">UV, umidade, chuva e vento de Juazeiro</p>' : '');
}

function protocolBlockHtml(proto, extraNotes) {
  const extras = (extraNotes || []).map(n => '<div class="proto-extra">' + esc(n) + '</div>').join('');
  return '<div class="proto-block">' +
    '<h4>Como proceder · ' + esc(proto.titulo) + '</h4>' +
    '<div class="proto-meta">' + esc(proto.base) + '<br>' + esc(proto.criterio) + '</div>' +
    extras +
    '<ul class="proto-list">' + proto.acoes.map(a => '<li>' + esc(a) + '</li>').join('') + '</ul>' +
    (proto.emergencia ? '<div class="proto-emerg"><b>Sinais de emergência:</b> ' + esc(proto.emergencia) + '</div>' : '') +
  '</div>';
}

function emergencyButtonsHtml() {
  return '<div class="emergency-calls">' +
    '<a class="call-btn" href="tel:192">' + icon('phone', 14) + 'SAMU 192</a>' +
    '<a class="call-btn" href="tel:199">' + icon('phone', 14) + 'Defesa Civil 199</a>' +
    '<a class="call-btn" href="tel:193">' + icon('phone', 14) + 'Bombeiros 193</a>' +
  '</div>';
}

function openAlertModal(ev, isSim) {
  const meta = ev.highestMeta;
  let body = (isSim ? '<span class="sim-tag">SIMULAÇÃO DE TESTE · DADOS REAIS INALTERADOS</span>' : '') +
    '<div class="modal-hero lv-' + ev.highest + '">' +
      '<div class="mh-top">' + icon('alert', 28) +
        '<div><div class="mh-kicker">Aviso de Saúde Climática · OMS & INMET</div>' +
        '<h3>Nível ' + esc(meta.label) + ' em ' + esc(selection()) + '</h3></div>' +
      '</div>' +
      '<p>' + ev.count + ' condição(ões) acima dos critérios oficiais de segurança. Siga as recomendações científicas abaixo para proteger sua saúde.</p>' +
    '</div>';

  ev.alerts.forEach(a => {
    body += '<div class="alert-card lv-' + a.level + '" style="margin-bottom:10px">' +
      '<div class="alert-head-row"><span class="alert-pill lv-' + a.level + '">' + esc(OMS.LEVELS[a.level].label) + '</span><strong>' + esc(a.metric) + '</strong></div>' +
      '<h3>' + esc(a.title) + '</h3>' +
      '<p>' + esc(a.summary) + '</p>' +
      '<div class="src">Fonte: ' + esc(a.source) + '</div>' +
    '</div>' +
    protocolBlockHtml(a.protocol, a.extraNotes);
  });

  body += emergencyButtonsHtml() +
    '<div class="modal-actions">' +
      '<button class="primary full" data-do="close">Entendi · Fechar aviso</button>' +
    '</div>' +
    '<p class="note" style="text-align:left;margin-top:12px">Referências oficiais: ' +
    link('OMS Heat & Health', OMS.REFERENCES[0].url) + ' · ' +
    link('OMS UV Index', OMS.REFERENCES[2].url) + ' · ' +
    link('Portal INMET', OMS.REFERENCES[4].url) + '</p>';

  openSheet('alertModal', isSim ? 'Teste de Alerta OMS' : 'Alerta Climático OMS', body);
}

function openGuideModal(key) {
  const proto = OMS.PROTOCOLS[key];
  if (!proto) return;
  const body = protocolBlockHtml(proto, []) +
    emergencyButtonsHtml() +
    '<div class="ref-list">' + OMS.REFERENCES.slice(0, 5).map(r =>
      '<a class="ref-item" href="' + r.url + '"><b>' + esc(r.org) + ' ' + icon('external', 12) + '</b>' + esc(r.title) + '</a>'
    ).join('') + '</div>';
  openSheet('guide', 'Diretriz Oficial da OMS', body);
}

let focusArea, box, pointer;
function mapPanel() {
  focusArea = chosen || rows.find(b => b.name === 'Centro') || rows[0];
  box = { x: 393, y: 166, w: 560 };
  return '<p class="note">Árvores perto de construções · ESA 2021</p><div class="map-box"><svg id="map" aria-label="Mapa dos bairros" viewBox="113 -44 560 420"></svg><div class="zoom"><button aria-label="Ampliar" data-do="zoomIn">' + icon('plus') + '</button><button aria-label="Reduzir" data-do="zoomOut">' + icon('minus') + '</button></div></div>' +
    '<div class="scale"><span>Menos árvores</span><i></i><span>Mais árvores</span></div><div id="map-item"></div><p class="note">Arraste o mapa e toque em um bairro. Áreas mais claras têm menos sombra arbórea e maior exposição solar.</p>';
}

function drawMap() {
  const map = $('#map');
  if (!map) return;
  box.x = Math.max(0, Math.min(995, box.x));
  box.y = Math.max(0, Math.min(685, box.y));
  map.setAttribute('viewBox', [box.x - box.w / 2, box.y - box.w * .375, box.w, box.w * .75].join(' '));
  if (!pointer) {
    map.innerHTML = paths(focusArea);
    $('#map-item').innerHTML = neighborhoodItem(focusArea, false, data ? forecast(focusArea).now : null);
  }
}

function openSheet(type, title, content) {
  modal = type;
  lastFocus = document.activeElement;
  document.body.classList.add('locked');
  shade.innerHTML = '<section role="dialog" aria-modal="true" aria-label="' + esc(title) + '" class="sheet"><div class="row sheet-head"><h2>' + esc(title) + '</h2><button class="circle" data-do="close" aria-label="Fechar">' + icon('close') + '</button></div>' + content + '</section>';
  shade.hidden = false;
  $('.sheet-head button').focus();
  if ($('.highlight')) $('.highlight').scrollIntoView({ block: 'center' });
  if (type === 'map') drawMap();
}

function closeSheet() {
  modal = '';
  pointer = null;
  shade.hidden = true;
  shade.innerHTML = '';
  document.body.classList.remove('locked');
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
}

function render(keepDenguePage = false) {
  if (tab !== 3) query = '';
  const wasSearching = document.activeElement === $('#search');
  const prev = $('.slots') ? $('.slots').scrollLeft : 0;
  const pages = [home, alertsPage, week, neighborhoods, about, Dengue.page];
  if (tab !== 5 || !keepDenguePage) {
    app.innerHTML = tab === 0 ? home() : '<div class="content page">' + pages[tab]() + '</div>';
  }
  if ($('#search')) {
    $('#search').value = query;
    if (wasSearching) $('#search').focus({ preventScroll: true });
  }
  if ($('.slots')) $('.slots').scrollLeft = prev;

  const ev = data ? evaluateHealth() : null;
  nav.innerHTML = settings.map(([s, t], i) => {
    const badge = i === 1 && ev && ev.count > 0
      ? '<i class="nav-badge lv-' + ev.highest + '">' + ev.count + '</i>'
      : '';
    return '<button data-do="tab" data-id="' + i + '" ' + (i === tab ? 'aria-current="page"' : '') + '><span>' + icon(s, 21) + badge + '</span>' + t + '</button>';
  }).join('');
  document.body.classList.toggle('busy', busy);
}

function go(n) {
  if (modal) closeSheet();
  tab = n;
  render();
  window.scrollTo(0, 0);
}

window.voltar = () => {
  if (modal) closeSheet();
  else if (tab !== 0) go(0);
  else if (chosen) {
    chosen = undefined;
    storage('bairro', null);
    go(0);
  } else return false;
  return true;
};

document.addEventListener('input', e => {
  if (e.target.id === 'search') {
    query = e.target.value;
    $('#list').innerHTML = areaRows();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'sort') {
    sort = e.target.value;
    $('#list').innerHTML = areaRows();
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') window.voltar();
  if (modal && e.key === 'Tab') {
    const buttons = Array.from(shade.querySelectorAll('button,a,input,select,summary'));
    if (!buttons.length) return;
    const i = buttons.indexOf(document.activeElement);
    e.preventDefault();
    buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
  }
});
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#map')) return;
  pointer = { x: e.clientX, y: e.clientY, cx: box.x, cy: box.y, drag: false, id: e.pointerId };
});
document.addEventListener('pointermove', e => {
  if (!pointer || pointer.id !== e.pointerId) return;
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
  if (Math.abs(dx) + Math.abs(dy) > 6) pointer.drag = true;
  if (pointer.drag) {
    const scale = box.w / $('#map').getBoundingClientRect().width;
    box.x = pointer.cx - dx * scale;
    box.y = pointer.cy - dy * scale;
    drawMap();
  }
});
let lastDrag = 0;
function release() {
  if (pointer && pointer.drag) lastDrag = Date.now();
  pointer = null;
}
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);

document.addEventListener('click', e => {
  if (e.target === shade) return closeSheet();
  const btn = e.target.closest('[data-do]');
  if (!btn) return;
  const id = btn.dataset.id;
  switch (btn.dataset.do) {
    case 'tab': {
      const nextTab = Number(id);
      if (nextTab >= 0 && nextTab < settings.length) go(nextTab);
      break;
    }
    case 'nextScene': advanceScene(true); break;
    case 'dengueAno': Dengue.changeYear(id); break;
    case 'dengueBairro': Dengue.choose(id); break;
    case 'locations': go(3); break;
    case 'choose':
      chosen = find(id);
      storage('bairro', chosen ? chosen.code : null);
      go(0);
      if (data) maybeNotifyAlerts(evaluateHealth(), false);
      break;
    case 'period':
      period = id;
      render();
      break;
    case 'refreshMenu': openSheet('refreshMenu', 'Atualizar', updateMenu()); break;
    case 'refreshWeather':
      closeSheet();
      update(true);
      break;
    case 'appUpdate':
      closeSheet();
      if (window.ClimaUpdate && typeof window.ClimaUpdate.abrir === 'function') {
        window.ClimaUpdate.abrir();
      } else {
        toast('A atualização do aplicativo está disponível no Android.');
      }
      break;
    case 'update': update(true); break;
    case 'details': if (data) openSheet('details', 'Condições agora', details()); break;
    case 'sources': if (data) openSheet('sources', 'Fontes Oficiais', sourcesSheet()); break;
    case 'openAlerts': {
      const ev = evaluateHealth();
      if (ev && ev.count) openAlertModal(ev, false);
      else go(1);
      break;
    }
    case 'guide': openGuideModal(id); break;
    case 'togglePref':
      prefs[id] = !prefs[id];
      savePrefs();
      if (id === 'vibrate' && prefs.vibrate) triggerVibration('teste');
      render();
      break;
    case 'testAlert': {
      const sim = OMS.simular(chosen || null);
      const vib = prefs.vibrate ? triggerVibration('emergencia') : false;
      openAlertModal(sim, true);
      toast(prefs.vibrate ? (vib ? 'Alerta de teste exibido com vibração' : 'Alerta de teste exibido (sem motor de vibração)') : 'Alerta de teste exibido (vibração desativada)');
      break;
    }
    case 'hours':
      if (!data) break;
      if (id === '-1') openSheet('details', 'Condições agora', details());
      else openSheet('hours', 'Próximas 24 horas', hourlyTable(null, id !== undefined ? Number(id) : -1));
      break;
    case 'day': {
      const idx = Number(id);
      if (data && idx >= 0 && idx < data.daily.time.length) openSheet('day', dateText(data.daily.time[idx]), hourlyTable(idx));
      break;
    }
    case 'method': openSheet('method', 'Vegetação e temperatura', method()); break;
    case 'map': openSheet('map', 'Cobertura arbórea', mapPanel()); break;
    case 'zoomIn': box.w = Math.max(100, box.w / 1.55); drawMap(); break;
    case 'zoomOut': box.w = Math.min(1150, box.w * 1.55); drawMap(); break;
    case 'polygon': if (Date.now() - lastDrag > 180) { focusArea = find(id); drawMap(); } break;
    case 'close': closeSheet(); break;
  }
});

async function update(manual) {
  if (busy) return;
  busy = true;
  lastTry = Date.now();
  if (!Clima.valid(data)) data = null;
  if (!data) render(true);
  document.body.classList.add('busy');
  try {
    const fresh = await Clima.fetchAll();
    data = fresh;
    storage('tempo3', fresh);
    cached = false;
    failed = false;
    if (manual) toast('Atualizado (' + activeSourceNames() + ') às ' + data.current.time.slice(11));
  } catch (err) {
    if (!Clima.valid(data)) data = null;
    failed = true;
    cached = Boolean(data);
    if (manual || tab === 3) toast('Não foi possível atualizar a previsão');
  } finally {
    busy = false;
    if (modal && !data && modal !== 'map' && modal !== 'method' && modal !== 'guide' && modal !== 'alertModal' && modal !== 'dengueBairro' && modal !== 'refreshMenu') closeSheet();
    render(true);
    if (modal === 'map') drawMap();
    if (data) {
      const ev = evaluateHealth();
      maybeNotifyAlerts(ev, Boolean(manual));
    }
  }
}

window.retomar = () => {
  if (document.hidden || busy) return;
  const age = Date.now() - lastTry;
  if (age >= 900000 || (failed && age >= 60000) || (data && !Clima.valid(data))) update(false);
};
window.addEventListener('online', () => { if (failed || !data) update(false); });
document.addEventListener('visibilitychange', window.retomar);
setInterval(window.retomar, 60000);
setInterval(() => advanceScene(false), SCENE_INTERVAL);
render();
update(false);
