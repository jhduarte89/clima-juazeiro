'use strict';
const OMS = (() => {
  const finite = Number.isFinite;

  const LEVELS = {
    normal:     { rank: 0, key: 'normal',     label: 'Normal',     color: '#006e5b', bg: '#e3f3ec' },
    atencao:    { rank: 1, key: 'atencao',    label: 'Atenção',    color: '#8a5200', bg: '#fff3cf' },
    alerta:     { rank: 2, key: 'alerta',     label: 'Alerta',     color: '#a83c00', bg: '#ffe3cc' },
    emergencia: { rank: 3, key: 'emergencia', label: 'Emergência', color: '#9c1018', bg: '#ffd9dc' }
  };

  const UV_SCALE = [
    { min: 11, level: 'emergencia', badge: 'Extremo',    color: '#6b1d9b', bg: '#f1dffb', range: '11+' },
    { min: 8,  level: 'emergencia', badge: 'Muito Alto', color: '#b5141c', bg: '#ffd9dc', range: '8–10' },
    { min: 6,  level: 'alerta',     badge: 'Alto',       color: '#b84700', bg: '#ffe3cc', range: '6–7' },
    { min: 3,  level: 'normal',     badge: 'Moderado',   color: '#8a6200', bg: '#fff5cc', range: '3–5' },
    { min: 0,  level: 'normal',     badge: 'Baixo',      color: '#1b6e44', bg: '#e2f4ea', range: '0–2' }
  ];

  const REFERENCES = [
    {
      id: 'who-heat',
      org: 'OMS (WHO)',
      title: 'Heat and Health — Orientações oficiais para calor extremo',
      url: 'https://www.who.int/news-room/fact-sheets/detail/climate-change-heat-and-health'
    },
    {
      id: 'wmo-who-hhws',
      org: 'OMM / OMS (WMO/WHO)',
      title: 'Heatwaves and Health: Guidance on Warning-System Development',
      url: 'https://library.wmo.int/idurl/4/54887'
    },
    {
      id: 'who-uv-guide',
      org: 'OMS / OMM / PNUMA / ICNIRP',
      title: 'Global Solar UV Index: A Practical Guide (Escala UV e proteção UVA/UVB)',
      url: 'https://iris.who.int/handle/10665/42459'
    },
    {
      id: 'who-uv-fact',
      org: 'OMS (INTERSUN)',
      title: 'Ultraviolet Radiation — Proteção solar e saúde ocular/cutânea',
      url: 'https://www.who.int/news-room/fact-sheets/detail/ultraviolet-radiation'
    },
    {
      id: 'inmet-portal',
      org: 'INMET',
      title: 'Portal Oficial do Instituto Nacional de Meteorologia (Alert-AS)',
      url: 'https://portal.inmet.gov.br/'
    },
    {
      id: 'cptec-inpe',
      org: 'CPTEC / INPE',
      title: 'Centro de Previsão de Tempo e Estudos Climáticos (INPE)',
      url: 'https://www.cptec.inpe.br/'
    }
  ];

  const PROTOCOLS = {
    calor: {
      id: 'calor',
      icon: 'thermo',
      titulo: 'Temperatura Muito Alta e Calor Extremo',
      base: 'OMS (WHO Heat and Health; OMM/OMS Heatwaves and Health)',
      criterio: 'Atenção ≥ 35 °C (ou sensação ≥ 36 °C) · Alerta ≥ 38 °C · Emergência ≥ 40 °C ou aviso oficial INMET de Onda de Calor.',
      acoes: [
        'Beba água regularmente ao longo do dia, mesmo sem sentir sede. Evite bebidas alcoólicas, açucaradas ou com excesso de cafeína.',
        'Evite exposição direta ao sol e suspenda atividades físicas ou trabalho pesado ao ar livre nos horários mais quentes (10h às 16h).',
        'Evite andar ou permanecer em vias abertas, asfaltadas e locais com alta exposição solar e pouca arborização. Se possível, passe 2 a 3 horas por dia em local fresco ou climatizado.',
        'Use roupas leves, largas e de cores claras; refresque o corpo com banhos frios ou compressas úmidas na nuca, rosto e punhos.',
        'Feche cortinas e persianas voltadas ao sol durante o dia e ventile os ambientes à noite. Atenção (OMS): acima de 35 °C ventiladores perdem eficácia protetora e acima de 40 °C podem aquecer o corpo em vez de resfriar.',
        'Nunca deixe crianças, idosos ou animais dentro de veículos estacionados. Acompanhe de perto idosos, gestantes, crianças pequenas e pessoas com doenças cardíacas, renais ou respiratórias.'
      ],
      emergencia: 'Sinais de golpe de calor / insolação (pele muito quente, tontura, confusão mental, dor de cabeça forte, náusea ou desmaio): leve a pessoa à sombra, resfrie o corpo imediatamente com água fria e ligue para o SAMU (192).'
    },
    umidade: {
      id: 'umidade',
      icon: 'drop',
      titulo: 'Baixa Umidade Relativa do Ar',
      base: 'OMS (Umidade ideal > 60%) · Protocolos INMET e Defesa Civil',
      criterio: 'Atenção: 21% a 30% · Alerta: 12% a 20% · Emergência: abaixo de 12%.',
      acoes: [
        'Reforce a hidratação bebendo água em pequenos goles frequentes ao longo de todo o dia, mesmo sem sede.',
        'Evite exercícios físicos intensos ao ar livre entre 11h e 15h (em Atenção: 21–30%) e suspenda atividades físicas ou esforços ao ar livre das 10h às 16h em Alerta (12–20%) ou Emergência (< 12%).',
        'Umidifique ambientes internos (especialmente dormitórios) com umidificador limpo, toalhas molhadas ou bacias com água; evite longos períodos em salas fechadas com ar-condicionado muito seco.',
        'Proteja olhos e vias aéreas com soro fisiológico (0,9%) nas narinas e colírio lubrificante/soro nos olhos; aplique hidratante corporal para prevenir ressecamento da pele.',
        'Evite aglomerações em locais fechados e jamais faça queimadas ou limpezas com fogo (risco elevado de incêndios em vegetação seca).'
      ],
      emergencia: 'Em caso de falta de ar, crise de asma persistente ou sangramento nasal intenso, procure atendimento de saúde (SAMU 192). Para focos de incêndio ou risco ambiental, acione Bombeiros (193) ou Defesa Civil (199).'
    },
    uv: {
      id: 'uv',
      icon: 'uv',
      titulo: 'Alto Índice UV e Radiação UVA',
      base: 'OMS / OMM / PNUMA / ICNIRP (Global Solar UV Index e Programa INTERSUN)',
      criterio: 'Proteção a partir de UV 3 · Alerta: UV 6–7 (Alto) ou UVA ≥ 30 W/m² · Alerta Forte: UV 8–10 (Muito Alto) ou UVA ≥ 45 W/m² · Emergência: UV ≥ 11 (Extremo) ou UVA ≥ 55 W/m².',
      acoes: [
        'Evite exposição solar direta no pico de radiação (10h às 16h). Em UV Muito Alto (8–10) e Extremo (11+), a pele desprotegida pode sofrer queimaduras em poucos minutos.',
        'Evite circular em locais abertos de alta exposição solar e superfícies que refletem UV (concreto claro, areia e água da orla). Prefira trajetos sombreados e áreas arborizadas.',
        'Aplique protetor solar de amplo espectro (proteção UVA + UVB, FPS ≥ 30) 15 a 20 minutos antes de sair e reaplique a cada 2 horas ou após suor intenso. Segundo a OMS, o protetor não deve ser usado para prolongar o tempo ao sol.',
        'Proteção contra UVA (315–400 nm): cerca de 95% da radiação UV que chega ao solo é UVA, que penetra profundamente na pele, atravessa nuvens e vidros comuns e contribui para câncer de pele e envelhecimento precoce — mantenha filtro UVA/amplo espectro mesmo em dias parcialmente nublados.',
        'Use barreiras físicas recomendadas pela OMS: roupas leves de trama fechada (mangas longas/proteção UV), chapéu de aba larga (cobrindo rosto, orelhas e nuca) e óculos escuros com proteção 99–100% UVA/UVB (UV400).',
        'Cuidado especial com crianças e bebês: mantenha lactentes fora do sol direto; queimaduras solares na infância elevam de forma expressiva o risco de melanoma na vida adulta.'
      ],
      emergencia: 'Queimadura solar extensa com bolhas, febre, calafrios ou dor ocular intensa (fotoqueratite) após exposição solar requer avaliação médica (SAMU 192 em casos graves).'
    }
  };

  function uvClass(uv) {
    if (!finite(uv)) return { level: 'normal', badge: '—', color: '#536d77', bg: '#eef3f1', range: '—' };
    const rounded = Math.max(0, uv);
    for (let i = 0; i < UV_SCALE.length; i++) {
      if (rounded >= UV_SCALE[i].min) return UV_SCALE[i];
    }
    return UV_SCALE[UV_SCALE.length - 1];
  }

  function uvaClass(wm2) {
    if (!finite(wm2) || wm2 <= 0) return { level: 'normal', badge: 'Nula', color: '#536d77', bg: '#eef3f1' };
    if (wm2 >= 55) return { level: 'emergencia', badge: 'Extrema', color: '#6b1d9b', bg: '#f1dffb' };
    if (wm2 >= 45) return { level: 'emergencia', badge: 'Muito Alta', color: '#b5141c', bg: '#ffd9dc' };
    if (wm2 >= 30) return { level: 'alerta', badge: 'Alta', color: '#b84700', bg: '#ffe3cc' };
    if (wm2 >= 15) return { level: 'normal', badge: 'Moderada', color: '#8a6200', bg: '#fff5cc' };
    return { level: 'normal', badge: 'Baixa', color: '#1b6e44', bg: '#e2f4ea' };
  }

  function inmetSeverityLevel(sev, idSev) {
    const s = (sev || '').toLowerCase();
    if (idSev >= 8 || s.includes('grande perigo')) return 'emergencia';
    if (idSev >= 7 || (s.includes('perigo') && !s.includes('potencial'))) return 'alerta';
    return 'atencao';
  }

  function maxLevel(a, b) {
    return LEVELS[a].rank >= LEVELS[b].rank ? a : b;
  }

  function format1(v) {
    return finite(v) ? v.toFixed(1).replace('.', ',') : '—';
  }

  function avaliar(ctx) {
    // ctx: { temp, apparent, humidity, uvNow, uvMaxToday, uvaNow, uvaMaxToday, isDay, cloud,
    //        inmetAlerts, inmetToday, chosenNeighborhood }
    const alerts = [];
    const monitors = {};
    const inmetAlerts = Array.isArray(ctx.inmetAlerts) ? ctx.inmetAlerts : [];

    // Classifica avisos oficiais INMET por tema (evita classificar Declínio de Temperatura como calor)
    const isHeatAlert = a => {
      const desc = a && a.descricao ? a.descricao : '';
      return /onda de calor|calor/i.test(desc) ||
        (/temperatura/i.test(desc) && !/decl[ií]nio|baixa|queda|frio|geada/i.test(desc));
    };
    const isHumAlert = a => /umidade|ar seco|tempo seco/i.test(a && a.descricao ? a.descricao : '');
    const sortBySeverity = list => list.slice().sort((a, b) =>
      LEVELS[inmetSeverityLevel(b.severidade, b.id_severidade)].rank -
      LEVELS[inmetSeverityLevel(a.severidade, a.id_severidade)].rank
    );
    const inmetHeat = sortBySeverity(inmetAlerts.filter(isHeatAlert));
    const inmetHum = sortBySeverity(inmetAlerts.filter(a => !isHeatAlert(a) && isHumAlert(a)));
    const inmetOther = inmetAlerts.filter(a => !isHeatAlert(a) && !isHumAlert(a));

    // 1. MONITOR DE TEMPERATURA / CALOR EXTREMO (OMS + INMET)
    let heatLevel = 'normal';
    let heatTag = 'Dentro do habitual';
    let heatReason = [];
    if (finite(ctx.temp) || finite(ctx.apparent)) {
      const t = finite(ctx.temp) ? ctx.temp : -99;
      const ap = finite(ctx.apparent) ? ctx.apparent : -99;
      if (t >= 40 || ap >= 41) {
        heatLevel = 'emergencia';
        heatTag = 'Calor Extremo (≥ 40 °C)';
        heatReason.push('Temperatura em ' + format1(ctx.temp) + ' °C' + (finite(ctx.apparent) ? ' (sensação ' + format1(ctx.apparent) + ' °C)' : ''));
      } else if (t >= 38 || ap >= 39) {
        heatLevel = 'alerta';
        heatTag = 'Calor Muito Alto (≥ 38 °C)';
        heatReason.push('Temperatura em ' + format1(ctx.temp) + ' °C' + (finite(ctx.apparent) ? ' (sensação ' + format1(ctx.apparent) + ' °C)' : ''));
      } else if (t >= 35 || ap >= 36) {
        heatLevel = 'atencao';
        heatTag = 'Calor Elevado (≥ 35 °C)';
        heatReason.push('Temperatura em ' + format1(ctx.temp) + ' °C' + (finite(ctx.apparent) ? ' (sensação ' + format1(ctx.apparent) + ' °C)' : ''));
      }
    }
    if (inmetHeat.length) {
      const top = inmetHeat[0];
      const lv = inmetSeverityLevel(top.severidade, top.id_severidade);
      const prevRank = LEVELS[heatLevel].rank;
      heatLevel = maxLevel(heatLevel, lv);
      if (LEVELS[lv].rank >= prevRank) heatTag = top.descricao + ' · ' + (top.severidade || 'INMET');
      const prefix = top.vigencia === 'futuro' ? 'Aviso futuro do INMET: ' : 'Aviso oficial do INMET: ';
      heatReason.push(prefix + top.descricao + ' (' + (top.severidade || 'Vigente') + ')');
    }
    monitors.calor = {
      level: heatLevel,
      badge: heatLevel === 'normal' ? 'Normal' : heatTag,
      value: finite(ctx.temp) ? format1(ctx.temp) + ' °C' : '—',
      sub: finite(ctx.apparent) ? 'Sensação ' + format1(ctx.apparent) + ' °C' : 'Monitor OMS/INMET'
    };
    if (heatLevel !== 'normal') {
      const extra = [];
      const seenExtra = new Set();
      const pushExtra = txt => { if (txt && !seenExtra.has(txt)) { seenExtra.add(txt); extra.push(txt); } };
      if (ctx.chosenNeighborhood && finite(ctx.chosenNeighborhood.urbanTreePct) && ctx.chosenNeighborhood.urbanTreePct < 3) {
        pushExtra('Atenção no bairro ' + ctx.chosenNeighborhood.name + ': baixa cobertura arbórea (' + format1(ctx.chosenNeighborhood.urbanTreePct) + '%), o que aumenta o aquecimento local à tarde. Evite caminhar em vias abertas sem sombra.');
      }
      inmetHeat.forEach(item => {
        if (item.inicio && item.fim) pushExtra('Vigência oficial INMET: ' + item.inicio + ' até ' + item.fim + '.');
        if (Array.isArray(item.riscos)) {
          item.riscos.forEach(r => { if (r && String(r).trim()) pushExtra('INMET: ' + String(r).trim()); });
        }
      });
      alerts.push({
        id: 'calor',
        type: 'calor',
        level: heatLevel,
        title: heatTag,
        metric: finite(ctx.temp) ? format1(ctx.temp) + ' °C' : 'Onda de Calor',
        summary: heatReason.join(' · ') + '.',
        source: inmetHeat.length ? 'OMS / INMET (Aviso Oficial)' : 'Critério OMS / OMM',
        extraNotes: extra,
        protocol: PROTOCOLS.calor
      });
    }

    // 2. MONITOR DE BAIXA UMIDADE RELATIVA DO AR (OMS + INMET)
    let humLevel = 'normal';
    let humTag = 'Adequada';
    let humReason = [];
    if (finite(ctx.humidity)) {
      const h = ctx.humidity;
      if (h < 12) {
        humLevel = 'emergencia';
        humTag = 'Umidade em Emergência (< 12%)';
        humReason.push('Umidade relativa agora em ' + Math.round(h) + '% (nível crítico desértico)');
      } else if (h <= 20) {
        humLevel = 'alerta';
        humTag = 'Umidade em Alerta (12%–20%)';
        humReason.push('Umidade relativa agora em ' + Math.round(h) + '%');
      } else if (h <= 30) {
        humLevel = 'atencao';
        humTag = 'Baixa Umidade · Atenção (21%–30%)';
        humReason.push('Umidade relativa agora em ' + Math.round(h) + '% (OMS recomenda > 60%)');
      } else if (h < 40) {
        humTag = 'Ar seco (' + Math.round(h) + '%)';
      }
    }
    if (inmetHum.length) {
      const top = inmetHum[0];
      const lv = inmetSeverityLevel(top.severidade, top.id_severidade);
      const prevRank = LEVELS[humLevel].rank;
      humLevel = maxLevel(humLevel, lv);
      if (LEVELS[lv].rank >= prevRank) humTag = top.descricao + ' · ' + (top.severidade || 'INMET');
      const prefix = top.vigencia === 'futuro' ? 'Aviso futuro do INMET: ' : 'Aviso oficial do INMET: ';
      humReason.push(prefix + top.descricao + ' (' + (top.severidade || 'Vigente') + ')');
    } else if (ctx.inmetToday && finite(ctx.inmetToday.umidade_min) && ctx.inmetToday.umidade_min <= 20 && humLevel === 'normal') {
      humLevel = 'atencao';
      humTag = 'Previsão de Umidade Crítica (' + Math.round(ctx.inmetToday.umidade_min) + '%)';
      humReason.push('INMET prevê mínima de umidade de ' + Math.round(ctx.inmetToday.umidade_min) + '% hoje em Juazeiro');
    }
    monitors.umidade = {
      level: humLevel,
      badge: humLevel === 'normal' ? humTag : LEVELS[humLevel].label,
      value: finite(ctx.humidity) ? Math.round(ctx.humidity) + '%' : '—',
      sub: ctx.inmetToday && finite(ctx.inmetToday.umidade_min)
        ? 'Mín. prevista INMET: ' + Math.round(ctx.inmetToday.umidade_min) + '%'
        : 'Ideal OMS: > 60%'
    };
    if (humLevel !== 'normal') {
      const extra = [];
      const seenExtra = new Set();
      const pushExtra = txt => { if (txt && !seenExtra.has(txt)) { seenExtra.add(txt); extra.push(txt); } };
      inmetHum.forEach(item => {
        if (item.inicio && item.fim) pushExtra('Vigência oficial INMET: ' + item.inicio + ' até ' + item.fim + '.');
        if (Array.isArray(item.riscos)) {
          item.riscos.forEach(r => { if (r && String(r).trim()) pushExtra('INMET: ' + String(r).trim()); });
        }
      });
      alerts.push({
        id: 'umidade',
        type: 'umidade',
        level: humLevel,
        title: humTag,
        metric: finite(ctx.humidity) ? Math.round(ctx.humidity) + '%' : 'Ar Seco',
        summary: humReason.join(' · ') + '.',
        source: inmetHum.length ? 'OMS / INMET (Aviso Oficial)' : 'Critério OMS / Defesa Civil',
        extraNotes: extra,
        protocol: PROTOCOLS.umidade
      });
    }

    // 3. MONITOR DE ÍNDICE UV E RADIAÇÃO UVA (OMS / ICNIRP / CAMS)
    const uvc = uvClass(ctx.uvNow);
    const uvac = uvaClass(ctx.uvaNow);
    let uvLevel = 'normal';
    let uvTitle = 'Radiação UV ' + uvc.badge;
    let uvReason = [];

    if (ctx.isDay !== 0) {
      if (finite(ctx.uvNow) && ctx.uvNow >= 11) {
        uvLevel = 'emergencia';
        uvTitle = 'Índice UV Extremo (' + format1(ctx.uvNow) + ') & UVA';
        uvReason.push('Índice UV agora em ' + format1(ctx.uvNow) + ' (escala OMS 11+ Extremo)');
      } else if (finite(ctx.uvNow) && ctx.uvNow >= 8) {
        uvLevel = 'emergencia';
        uvTitle = 'Índice UV Muito Alto (' + format1(ctx.uvNow) + ') & UVA';
        uvReason.push('Índice UV agora em ' + format1(ctx.uvNow) + ' (escala OMS 8–10 Muito Alto)');
      } else if (finite(ctx.uvNow) && ctx.uvNow >= 6) {
        uvLevel = 'alerta';
        uvTitle = 'Índice UV Alto (' + format1(ctx.uvNow) + ') & UVA';
        uvReason.push('Índice UV agora em ' + format1(ctx.uvNow) + ' (escala OMS 6–7 Alto)');
      } else if (finite(ctx.uvaNow) && ctx.uvaNow >= 30) {
        uvLevel = maxLevel(uvLevel, uvac.level === 'normal' ? 'atencao' : uvac.level);
        uvTitle = 'Radiação UVA ' + uvac.badge + ' (' + Math.round(ctx.uvaNow) + ' W/m²)';
        uvReason.push('Irradiância UVA estimada em ' + Math.round(ctx.uvaNow) + ' W/m² — UVA atravessa nuvens e vidros');
      }
    }

    if (uvLevel !== 'normal' && finite(ctx.uvaNow) && ctx.uvaNow > 0) {
      uvReason.push('UVA estimado agora: ' + Math.round(ctx.uvaNow) + ' W/m² (' + uvac.badge + ' · ~95% do UV solar)');
    }

    const uvMaxC = uvClass(ctx.uvMaxToday);
    monitors.uv = {
      level: uvLevel,
      badge: ctx.isDay ? uvc.badge : 'Noite (Pico ' + (finite(ctx.uvMaxToday) ? format1(ctx.uvMaxToday) : '—') + ')',
      value: ctx.isDay === 0 ? '0,0' : (finite(ctx.uvNow) ? format1(ctx.uvNow) : '—'),
      sub: ctx.isDay
        ? ('UVA ~' + (finite(ctx.uvaNow) ? Math.round(ctx.uvaNow) : 0) + ' W/m² · ' + uvac.badge)
        : ('Máx. hoje: UV ' + (finite(ctx.uvMaxToday) ? format1(ctx.uvMaxToday) + ' (' + uvMaxC.badge + ')' : '—'))
    };

    if (uvLevel !== 'normal') {
      const extra = [];
      if (finite(ctx.cloud) && ctx.cloud >= 40) {
        extra.push('Mesmo com ' + Math.round(ctx.cloud) + '% de nuvens, a radiação UVA atravessa a nebulosidade e exige protetor solar de amplo espectro (UVA+UVB).');
      }
      if (ctx.chosenNeighborhood && finite(ctx.chosenNeighborhood.urbanTreePct) && ctx.chosenNeighborhood.urbanTreePct < 3) {
        extra.push('O bairro ' + ctx.chosenNeighborhood.name + ' tem apenas ' + format1(ctx.chosenNeighborhood.urbanTreePct) + '% de cobertura arbórea — evite deslocamentos a pé sem sombra nos horários de pico.');
      }
      alerts.push({
        id: 'uv',
        type: 'uv',
        level: uvLevel,
        title: uvTitle,
        metric: 'UV ' + format1(ctx.uvNow),
        summary: uvReason.join(' · ') + '.',
        source: 'OMS / ICNIRP · Copernicus CAMS',
        extraNotes: extra,
        protocol: PROTOCOLS.uv
      });
    }

    // 4. OUTROS AVISOS OFICIAIS DO INMET (ex: Tempestade, Chuvas Intensas, Vendaval)
    inmetOther.forEach(a => {
      const lv = inmetSeverityLevel(a.severidade, a.id_severidade);
      const acoes = (Array.isArray(a.instrucoes) ? a.instrucoes : [])
        .map(s => String(s || '').trim())
        .filter(Boolean);
      const riscos = (Array.isArray(a.riscos) ? a.riscos : [])
        .map(s => String(s || '').trim())
        .filter(Boolean);
      alerts.push({
        id: 'inmet-' + a.id,
        type: 'inmet',
        level: lv,
        title: (a.descricao || 'Aviso INMET') + ' · ' + (a.severidade || 'Oficial'),
        metric: 'INMET',
        summary: riscos[0] || ('Aviso oficial vigente do INMET para Juazeiro-BA (' + (a.inicio || '') + ' até ' + (a.fim || '') + ').'),
        source: 'INMET — Aviso Oficial',
        extraNotes: a.inicio && a.fim ? ['Vigência oficial: ' + a.inicio + ' até ' + a.fim + '.'] : [],
        protocol: {
          id: 'inmet-' + a.id,
          icon: 'alert',
          titulo: a.descricao || 'Aviso Meteorológico Oficial (INMET)',
          base: 'Instituto Nacional de Meteorologia (INMET — Alert-AS)',
          criterio: 'Severidade: ' + (a.severidade || 'Vigente') + (a.fim ? ' · Até ' + a.fim : ''),
          acoes: acoes.length ? acoes : [
            'Acompanhe atualizações da Defesa Civil (199) e do Portal do INMET.',
            'Evite áreas de risco e siga as recomendações das autoridades locais.'
          ],
          emergencia: 'Em caso de emergência, ligue para a Defesa Civil (199), Corpo de Bombeiros (193) ou SAMU (192).'
        }
      });
    });

    alerts.sort((a, b) => LEVELS[b.level].rank - LEVELS[a.level].rank);

    const highest = alerts.length ? alerts[0].level : 'normal';
    const signature = alerts.map(a => a.id + ':' + a.level).join('|');

    return {
      highest,
      highestMeta: LEVELS[highest],
      count: alerts.length,
      alerts,
      monitors,
      inmetAlerts,
      signature,
      uvPeakToday: {
        uv: ctx.uvMaxToday,
        cls: uvMaxC,
        uva: ctx.uvaMaxToday
      }
    };
  }

  function simular(chosenNeighborhood) {
    return avaliar({
      temp: 40.4,
      apparent: 41.8,
      humidity: 16,
      uvNow: 12.1,
      uvMaxToday: 12.6,
      uvaNow: 54,
      uvaMaxToday: 57,
      isDay: 1,
      cloud: 15,
      inmetAlerts: [{
        id: 99999,
        descricao: 'Onda de Calor (Simulação)',
        severidade: 'Grande Perigo',
        id_severidade: 8,
        inicio: 'Agora',
        fim: 'Simulação de teste',
        riscos: ['Simulação de alerta crítico para testar o aviso na tela, a vibração e os protocolos da OMS.'],
        instrucoes: ['Esta é uma simulação demonstrativa. Os dados reais da cidade continuam intactos.']
      }],
      inmetToday: { umidade_min: 16 },
      chosenNeighborhood
    });
  }

  return { LEVELS, PROTOCOLS, REFERENCES, uvClass, uvaClass, avaliar, simular };
})();
if (typeof module !== 'undefined') module.exports = OMS;
