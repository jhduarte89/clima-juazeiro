'use strict';
const Clima = (() => {
  const forecastUrl = 'https://api.open-meteo.com/v1/forecast?latitude=-9.43&longitude=-40.503' +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,shortwave_radiation,direct_radiation,diffuse_radiation' +
    '&hourly=temperature_2m,weather_code,precipitation_probability,precipitation,wind_speed_10m,relative_humidity_2m,cloud_cover,is_day,uv_index,uv_index_clear_sky,shortwave_radiation' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset,uv_index_max,uv_index_clear_sky_max' +
    '&timezone=America%2FBahia&forecast_days=7';

  const airQualityUrl = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=-9.43&longitude=-40.503' +
    '&current=uv_index,uv_index_clear_sky&hourly=uv_index,uv_index_clear_sky&timezone=America%2FBahia&forecast_days=4';

  const inmetForecastUrl = '/api/inmet/previsao';
  const inmetAlertsUrl = '/api/inmet/avisos';
  const cptecForecastUrl = '/api/cptec/previsao';

  const hour = 3600000;
  const localDay = now => new Date(now - 3 * hour).toISOString().slice(0, 10);
  const timestamp = t => Date.parse(t + ':00-03:00');
  const iso = t => typeof t === 'string' && /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(t);
  const minutes = t => iso(t) ? Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16)) : NaN;
  const finite = Number.isFinite;
  const toNum = v => (v === null || v === undefined || (typeof v === 'string' && !v.trim())) ? NaN : Number(v);

  const CPTEC_CODES = {
    ec: 'Encoberto com chuvas isoladas',
    ci: 'Chuvas isoladas',
    c: 'Chuva',
    in: 'Instável',
    pp: 'Possibilidade de pancadas de chuva',
    cm: 'Chuva pela manhã',
    cn: 'Chuva à noite',
    pt: 'Pancadas de chuva à tarde',
    pm: 'Pancadas de chuva pela manhã',
    np: 'Nublado e pancadas de chuva',
    pc: 'Pancadas de chuva',
    pn: 'Parcialmente nublado',
    cv: 'Chuvisco',
    ch: 'Chuvoso',
    t: 'Tempestade',
    ps: 'Predomínio de sol',
    e: 'Encoberto',
    n: 'Nublado',
    cl: 'Céu claro',
    nv: 'Nevoeiro',
    g: 'Geada',
    ne: 'Neve',
    nd: 'Não definido',
    pnt: 'Pancadas de chuva à noite',
    psc: 'Possibilidade de chuva',
    pcm: 'Possibilidade de chuva pela manhã',
    pct: 'Possibilidade de chuva à tarde',
    pcn: 'Possibilidade de chuva à noite',
    npt: 'Nublado com pancadas à tarde',
    npn: 'Nublado com pancadas à noite',
    ncn: 'Nublado com possibilidade de chuva à noite',
    nct: 'Nublado com possibilidade de chuva à tarde',
    ncm: 'Nublado com possibilidade de chuva pela manhã',
    npm: 'Nublado com pancadas pela manhã',
    npp: 'Nublado com possibilidade de chuva',
    vn: 'Variação de nebulosidade',
    ct: 'Chuva à tarde',
    ppn: 'Possibilidade de pancadas à noite',
    ppt: 'Possibilidade de pancadas à tarde',
    ppm: 'Possibilidade de pancadas pela manhã'
  };

  function cptecDesc(code) {
    const k = String(code || '').trim().toLowerCase();
    return CPTEC_CODES[k] || 'Condição variável';
  }

  // Estimativa física de irradiância UVA (315-400 nm) em W/m².
  // Em superfície terrestre, a fração UVA/GHI varia tipicamente de ~4,7% em céu claro
  // a ~5,5% sob nebulosidade (nuvens atenuam menos o UVA que o infravermelho próximo).
  function uvaWm2(shortwave, cloud, uvIndex, isDay) {
    if (isDay === 0) return 0;
    if (finite(shortwave) && shortwave > 0) {
      const cFrac = finite(cloud) ? Math.min(1, Math.max(0, cloud / 100)) : 0;
      const frac = 0.047 + 0.008 * cFrac;
      return Math.round(shortwave * frac * 10) / 10;
    }
    if (finite(uvIndex) && uvIndex > 0) {
      return Math.round(uvIndex * 4.5 * 10) / 10;
    }
    return 0;
  }

  // A mesma referência regional alimenta todos os bairros. A classe de árvores
  // é um indicador aproximado da fração de copa. As demais classes não recebem
  // coeficientes de resfriamento, dada a variação entre tipos de vegetação.
  function ajuste(area, local, time, cloud, rise, set) {
    if (!local || !finite(local.urbanTreePct) || !finite(cloud) || !rise || !set) return 0;
    const t = minutes(time), a = minutes(rise), b = minutes(set), peak = 14 * 60;
    if (!finite(t + a + b) || t <= a || t >= b || a >= peak || b <= peak) return 0;
    const daylight = t <= peak ? (t - a) / (peak - a) : (b - t) / (b - peak);
    const sun = daylight * Math.min(1, Math.max(0, 1 - cloud / 100));
    // Krayenhoff et al. (2021), doi:10.1088/1748-9326/abdcf1.
    const delta = 0.03 * (area.city.urbanTreePct - local.urbanTreePct) * sun;
    return Math.max(-1, Math.min(1, delta));
  }

  function valid(data, now = Date.now()) {
    if (!data || data.utc_offset_seconds !== -10800) return false;
    const { current: c, daily: d, hourly: h } = data;
    if (!c || !d || !h || !iso(c.time) || !finite(c.temperature_2m)) return false;
    if (!['relative_humidity_2m', 'wind_speed_10m', 'precipitation', 'weather_code', 'is_day',
      'apparent_temperature', 'wind_direction_10m', 'interval'].every(k => c[k] === null || finite(c[k]))) return false;
    const age = now - timestamp(c.time);
    if (!finite(age) || age < -hour || age > 6 * hour) return false;
    const check = (group, fields, n) => fields.every(k => Array.isArray(group[k]) && group[k].length === n);
    if (!check(d, ['time', 'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum',
      'precipitation_probability_max', 'sunrise', 'sunset'], 7) ||
      !check(h, ['time', 'temperature_2m', 'weather_code', 'precipitation_probability', 'precipitation',
        'wind_speed_10m', 'relative_humidity_2m', 'cloud_cover', 'is_day'], 168)) return false;
    const today = localDay(now);
    const sameDay = c.time.slice(0, 10) === today;
    if (!sameDay && !(age >= 0 && age <= 45 * 60000 && d.time.includes(today))) return false;
    return [d.sunrise, d.sunset].every(series => series.every((t, i) =>
        t === null || (iso(t) && t.slice(0, 10) === d.time[i]))) &&
      d.time[0] === c.time.slice(0, 10) && d.time.every((t, i) => typeof t === 'string' &&
        t === localDay(timestamp(c.time) + i * 24 * hour)) &&
      h.time.every((t, i) => typeof t === 'string' &&
        t === d.time[Math.floor(i / 24)] + 'T' + ('0' + i % 24).slice(-2) + ':00');
  }

  function mergeCamsUv(forecastData, aqData) {
    if (!forecastData || !forecastData.hourly) return forecastData;
    const h = forecastData.hourly;
    const d = forecastData.daily;
    const c = forecastData.current;

    const uvHourly = Array.isArray(h.uv_index) ? h.uv_index.slice() : new Array(h.time.length).fill(null);
    const uvClearHourly = Array.isArray(h.uv_index_clear_sky) ? h.uv_index_clear_sky.slice() : new Array(h.time.length).fill(null);
    let camsUsed = false;

    if (aqData && aqData.hourly && Array.isArray(aqData.hourly.time) && Array.isArray(aqData.hourly.uv_index)) {
      const aqMap = new Map();
      aqData.hourly.time.forEach((t, i) => {
        aqMap.set(t, {
          uv: aqData.hourly.uv_index[i],
          uvc: aqData.hourly.uv_index_clear_sky ? aqData.hourly.uv_index_clear_sky[i] : null
        });
      });
      h.time.forEach((t, i) => {
        const hit = aqMap.get(t);
        if (hit && finite(hit.uv)) {
          // Conservador para saúde pública: usa o maior valor entre CAMS/ECMWF e Forecast
          uvHourly[i] = finite(uvHourly[i]) ? Math.max(uvHourly[i], hit.uv) : hit.uv;
          if (finite(hit.uvc)) {
            uvClearHourly[i] = finite(uvClearHourly[i]) ? Math.max(uvClearHourly[i], hit.uvc) : hit.uvc;
          }
          camsUsed = true;
        }
      });
    }

    h.uv_index = uvHourly;
    h.uv_index_clear_sky = uvClearHourly;

    // Recalcula UV máximo diário incluindo CAMS
    const uvMaxDaily = [];
    for (let day = 0; day < 7; day++) {
      const slice = uvHourly.slice(day * 24, day * 24 + 24).filter(finite);
      const baseMax = d.uv_index_max && finite(d.uv_index_max[day]) ? d.uv_index_max[day] : null;
      const calcMax = slice.length ? Math.max(...slice) : null;
      uvMaxDaily.push(finite(calcMax) && finite(baseMax) ? Math.max(calcMax, baseMax) : (finite(calcMax) ? calcMax : baseMax));
    }
    d.uv_index_max = uvMaxDaily;

    // Determina UV atual (interpola ou pega hora corrente + CAMS current)
    const curHourPrefix = c.time.slice(0, 13) + ':00';
    const curIdx = h.time.indexOf(curHourPrefix);
    let uvNow = curIdx >= 0 && finite(uvHourly[curIdx]) ? uvHourly[curIdx] : null;
    if (aqData && aqData.current && finite(aqData.current.uv_index)) {
      uvNow = finite(uvNow) ? Math.max(uvNow, aqData.current.uv_index) : aqData.current.uv_index;
      camsUsed = true;
    }
    if (c.is_day === 0) uvNow = 0;

    c.uv_index = finite(uvNow) ? uvNow : 0;
    const sw = finite(c.shortwave_radiation) ? c.shortwave_radiation :
      (curIdx >= 0 && h.shortwave_radiation && finite(h.shortwave_radiation[curIdx]) ? h.shortwave_radiation[curIdx] : 0);
    c.uva_wm2 = uvaWm2(sw, c.cloud_cover, c.uv_index, c.is_day);

    // UVA horário e máximo diário
    const swArr = Array.isArray(h.shortwave_radiation) ? h.shortwave_radiation : [];
    h.uva_wm2 = h.time.map((t, i) => uvaWm2(swArr[i], h.cloud_cover[i], uvHourly[i], h.is_day[i]));
    d.uva_wm2_max = [];
    for (let day = 0; day < 7; day++) {
      const s = h.uva_wm2.slice(day * 24, day * 24 + 24).filter(finite);
      d.uva_wm2_max.push(s.length ? Math.max(...s) : 0);
    }

    forecastData._cams = camsUsed;
    return forecastData;
  }

  function dateBrFromIso(isoDate) {
    // '2026-12-25' -> '25/12/2026'
    if (!isoDate || isoDate.length < 10) return '';
    return isoDate.slice(8, 10) + '/' + isoDate.slice(5, 7) + '/' + isoDate.slice(0, 4);
  }

  function extractInmetDay(inmetForecast, isoDate) {
    if (!inmetForecast || !inmetForecast.dias) return null;
    const key = dateBrFromIso(isoDate);
    const entry = inmetForecast.dias[key];
    if (!entry) return null;
    if (entry.manha || entry.tarde || entry.noite) {
      const parts = [entry.manha, entry.tarde, entry.noite].filter(Boolean);
      const tMax = Math.max(...parts.map(p => toNum(p.temp_max)).filter(finite));
      const tMin = Math.min(...parts.map(p => toNum(p.temp_min)).filter(finite));
      const uMax = Math.max(...parts.map(p => toNum(p.umidade_max)).filter(finite));
      const uMin = Math.min(...parts.map(p => toNum(p.umidade_min)).filter(finite));
      const isToday = isoDate === localDay(Date.now());
      const nowHour = Number((new Date(Date.now() - 3 * hour)).toISOString().slice(11, 13));
      const currentPart = isToday
        ? (nowHour < 12 ? (entry.manha || parts[0]) : (nowHour < 18 ? (entry.tarde || parts[0]) : (entry.noite || parts[0])))
        : (entry.tarde || entry.manha || parts[0]);
      return {
        temp_max: finite(tMax) ? tMax : null,
        temp_min: finite(tMin) ? tMin : null,
        umidade_max: finite(uMax) ? uMax : null,
        umidade_min: finite(uMin) ? uMin : null,
        resumo: currentPart.resumo || '',
        dir_vento: currentPart.dir_vento || '',
        int_vento: currentPart.int_vento || '',
        periodos: entry
      };
    }
    const eMax = toNum(entry.temp_max), eMin = toNum(entry.temp_min);
    const euMax = toNum(entry.umidade_max), euMin = toNum(entry.umidade_min);
    return {
      temp_max: finite(eMax) ? eMax : null,
      temp_min: finite(eMin) ? eMin : null,
      umidade_max: finite(euMax) ? euMax : null,
      umidade_min: finite(euMin) ? euMin : null,
      resumo: entry.resumo || '',
      dir_vento: entry.dir_vento || '',
      int_vento: entry.int_vento || ''
    };
  }

  function extractCptecDay(cptecForecast, isoDate) {
    if (!cptecForecast || !Array.isArray(cptecForecast.dias)) return null;
    const hit = cptecForecast.dias.find(x => x && x.dia === isoDate);
    if (!hit) return null;
    const cMax = toNum(hit.maxima), cMin = toNum(hit.minima), cIuv = toNum(hit.iuv);
    return {
      temp_max: finite(cMax) ? cMax : null,
      temp_min: finite(cMin) ? cMin : null,
      resumo: cptecDesc(hit.tempo),
      codigo: hit.tempo || '',
      iuv: finite(cIuv) && cIuv > 0 ? cIuv : null
    };
  }

  function forecast(data, area, local) {
    const { current: c, hourly: h, daily: d } = data;
    function at(t, clouds, i) {
      return ajuste(area, local, t, clouds, d.sunrise[i], d.sunset[i]);
    }
    const delta = at(c.time, c.cloud_cover, 0);
    const now = c.temperature_2m + delta;
    const temps = h.temperature_2m.map((v, i) => finite(v) ?
      v + at(h.time[i], h.cloud_cover[i], Math.floor(i / 24)) : null);
    function extreme(daily, i, op) {
      if (!finite(daily)) return null;
      if (!local) return daily;
      const start = i * 24, end = start + 24;
      const raw = h.temperature_2m.slice(start, end);
      if (!raw.every(finite)) return daily;
      return daily + (op(...temps.slice(start, end)) - op(...raw));
    }
    const startIdx = h.time.findIndex(t => t > c.time);
    return {
      now, delta, temps, start: startIdx >= 0 ? startIdx : h.time.length,
      max: d.temperature_2m_max.map((v, i) => extreme(v, i, Math.max)),
      min: d.temperature_2m_min.map((v, i) => extreme(v, i, Math.min))
    };
  }

  async function fetchJson(url, timeoutMs) {
    let timer;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Tempo de consulta excedido'));
          if (controller) controller.abort();
        }, timeoutMs);
      });
      const req = fetch(url, controller ? { signal: controller.signal } : {}).then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      });
      return await Promise.race([timeout, req]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchAll() {
    const [omRes, aqRes, inmetPrevRes, inmetAlertRes, cptecRes] = await Promise.all([
      fetchJson(forecastUrl, 15000),
      fetchJson(airQualityUrl, 12000),
      fetchJson(inmetForecastUrl, 12000),
      fetchJson(inmetAlertsUrl, 14000),
      fetchJson(cptecForecastUrl, 12000)
    ].map(request => request.then(
      value => ({ status: 'fulfilled', value }),
      reason => ({ status: 'rejected', reason })
    )));

    if (omRes.status !== 'fulfilled' || !valid(omRes.value)) {
      throw new Error('Falha ao obter dados meteorológicos principais');
    }

    const aq = aqRes.status === 'fulfilled' ? aqRes.value : null;
    const base = mergeCamsUv(omRes.value, aq);

    const inmetForecast = inmetPrevRes.status === 'fulfilled' && inmetPrevRes.value && inmetPrevRes.value.ok ? inmetPrevRes.value : null;
    const inmetAlerts = inmetAlertRes.status === 'fulfilled' && inmetAlertRes.value && inmetAlertRes.value.ok && Array.isArray(inmetAlertRes.value.avisos)
      ? inmetAlertRes.value.avisos : null;
    const cptecForecast = cptecRes.status === 'fulfilled' && cptecRes.value && cptecRes.value.ok &&
      Array.isArray(cptecRes.value.dias) && cptecRes.value.dias.length > 0 ? cptecRes.value : null;

    base._sources = {
      openMeteo: true,
      camsUv: Boolean(base._cams),
      inmetForecast: Boolean(inmetForecast),
      inmetAlerts: inmetAlerts !== null,
      cptec: Boolean(cptecForecast),
      fetchedAt: Date.now()
    };
    base._inmetForecast = inmetForecast;
    base._inmetAlerts = inmetAlerts || [];
    base._cptecForecast = cptecForecast;

    return base;
  }

  return {
    url: forecastUrl,
    timestamp,
    localDay,
    valid,
    forecast,
    ajuste,
    uvaWm2,
    cptecDesc,
    extractInmetDay,
    extractCptecDay,
    mergeCamsUv,
    fetchAll
  };
})();
if (typeof module !== 'undefined') module.exports = Clima;
