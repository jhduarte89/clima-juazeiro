'use strict';
const Dengue = (() => {
  let year = '2026', order = 'registros', area = '', search = '', series = 's';
  const info = DENGUE_DADOS;
  const labels = {s:'Classificados como dengue', a:'Notificações não descartadas'};
  const dates = iso => (typeof iso === 'string' && iso.length >= 10)
    ? iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4) : '—';
  const fmt = (v, digits=0) => Number.isFinite(v) ? v.toLocaleString('pt-BR', {
    minimumFractionDigits:digits, maximumFractionDigits:digits
  }) : '—';
  const range = (v, digits=0) => v[0]===v[1] ? fmt(v[0],digits) :
    fmt(v[0],digits)+'–'+fmt(v[1],digits);
  const rate = ({p,n}) => p > 0 ? n.map(v => v * 100000 / p) : [0, 0];
  function recordLabel(data) {
    if (!data || !Array.isArray(data.n)) return '0 registros';
    if (data.n[0] !== data.n[1]) return fmt(data.n[0])+' a '+fmt(data.n[1])+' registros';
    return fmt(data.n[0])+(data.n[0]===1?' registro':' registros');
  }
  const rateLabel = data => range(rate(data),1)+' por 100 mil moradores';
  const tier = row => {
    const levels = [0,10,50,100];
    const upper = rate(row)[1];
    return levels.reduce((i, boundary, j) => upper > boundary ? j+1 : i, 0);
  };
  const palette = ['#e9efed','#b7e5de','#65c5b6','#289787','#006557'];
  const weak = d => Boolean(d && Array.isArray(d.n) && d.n[0] !== d.n[1]);
  const fill = d => 'fill="'+(weak(d)?'url(#dgHatch)':palette[tier(d)])+'"';
  const yearData = () => info.periods[year];
  const item = code => (yearData() && yearData().areas && yearData().areas[code]) || {p:0, n:[0,0]};

  function stats() {
    const d=yearData();
    const notes=[];
    if (d.code8) notes.push(fmt(d.code8)+' têm código 8 e permanecem separadas dos registros classificados como dengue.');
    if (d.unclassified || !d.code8) notes.push(fmt(d.unclassified)+' ficaram sem classificação final.');
    return '<div class="dg-stats"><article><b>'+fmt(d.cases)+'</b><span>Registros não descartados</span></article>'+
      '<article><b>'+fmt(d.strict)+'</b><span>Classificados como dengue</span></article>'+
      '<article><b>'+fmt(d.unmapped)+'</b><span>Registros sem bairro no mapa</span></article></div>'+
      '<p class="dg-caption">Das '+fmt(d.all)+' notificações, '+fmt(d.removed)+' foram descartadas. '+
      notes.join(' ')+' A lista e o mapa agrupam os registros pelo bairro onde a pessoa mora.</p>';
  }

  function list() {
    const filtered=rows.filter(b=>fold(b.name).includes(fold(search)));
    if (order !== 'nome') filtered.sort((a,b) => {
      const da=item(a.code), db=item(b.code);
      const va=order==='incidencia' ? rate(da) : da.n;
      const vb=order==='incidencia' ? rate(db) : db.n;
      return vb[0]-va[0] || vb[1]-va[1] || byName(a,b);
    });
    return filtered.map(b=>{
      const d=item(b.code);
      return '<button class="dg-item" data-do="dengueBairro" data-id="'+b.code+'">'+
        '<span class="dg-row-main"><b>'+esc(b.name)+'</b><strong>'+recordLabel(d)+'</strong></span>'+
        '<small>Taxa de '+rateLabel(d)+'</small></button>';
    }).join('') || '<p class="empty">Nenhum bairro encontrado.</p>';
  }

  function readingGuide() {
    return '<details class="dg-reading"><summary>Como ler os números</summary>'+
      '<dl><dt>Registros</dt><dd>São as notificações do período que a Vigilância não descartou. Algumas ainda estão sem confirmação.</dd>'+
      '<dt>Faixa de 1 a 4 registros</dt><dd>O app agrupa contagens pequenas para proteger a privacidade. A faixa da taxa acompanha a faixa dos registros.</dd>'+
      '<dt>Taxa por 100 mil moradores</dt><dd>Para comparar bairros de tamanhos diferentes, o app divide os registros pelo número de moradores e multiplica por 100 mil. A população vem do Censo 2022.</dd></dl></details>';
  }

  function selectedMarkup() {
    const b=find(area);
    if (!b) return '<p class="dg-caption">Toque em um bairro no mapa ou escolha na lista.</p>';
    const d=item(b.code);
    return '<div class="dg-selected"><b>'+esc(b.name)+'</b><span>'+
      recordLabel(d)+' · Taxa de '+rateLabel(d)+'</span></div>';
  }

  function map() {
    const ordered = area ? rows.filter(v => v.code !== area).concat(rows.filter(v => v.code === area)) : rows;
    return '<div class="panel dg-card"><h2>Mapa dos bairros</h2>'+
      '<p class="dg-caption">As cores mostram a taxa por 100 mil moradores.</p>'+
      '<div class="dg-map"><svg viewBox="-12 -10 1018 713" aria-label="Mapa de incidência dos bairros de Juazeiro" role="img">'+
      '<defs><pattern id="dgHatch" patternUnits="userSpaceOnUse" width="16" height="16" patternTransform="rotate(45)"><rect width="16" height="16" fill="#b4e2da"/><path d="M0 0V16" stroke="#297f72" stroke-width="4"/></pattern></defs>'+
      ordered.map(v=>'<path d="'+v.path+'" '+fill(item(v.code))+' class="'+(area===v.code?'dg-active':'')+
      '" data-do="dengueBairro" data-id="'+v.code+'"/>').join('')+'</svg></div>'+
      '<div class="dg-legend"><span><i style="background:'+palette[0]+'"></i>0 registros na base</span>'+
      '<span><i style="background:'+palette[1]+'"></i>Até 10</span>'+
      '<span><i style="background:'+palette[2]+'"></i>10–50</span>'+
      '<span><i style="background:'+palette[3]+'"></i>50–100</span>'+
      '<span><i style="background:'+palette[4]+'"></i>Acima de 100</span>'+
      '<span><i class="dg-hatched"></i>De 1 a 4 registros</span></div><div id="dg-selected-box">'+selectedMarkup()+'</div>'+
      '<p class="dg-caption">A área listrada indica de 1 a 4 registros. Zero significa que nenhum registro da base foi associado ao bairro.</p></div>';
  }

  function chart(tableOpen = false) {
    const w=info.weeks.filter(row=>row.d.slice(0,4)===year);
    if (!w.length) {
      return '<div class="panel dg-card"><h2>Chuva e dengue por semana</h2><p class="dg-caption">Sem dados semanais disponíveis para este período.</p></div>';
    }
    const rains=w.map(row=>row.r);
    const maximumRain=Math.ceil(Math.max(1,...rains.filter(Number.isFinite))/20)*20;
    const maximumCases=Math.max(2,...w.map(row=>row[series]));
    const chartWidth=500, padLeft=41, plot=442, rainY=102, casesY=196, sh=68;
    const px=i=>padLeft+(i+.5)*plot/w.length;
    let grid='', bars='', segments=[], points=[], segment=[], ticks='';
    function split() {
      if(segment.length===1) points.push(segment[0]);
      else if(segment.length>1) segments.push(segment.map(pt=>pt[0]+','+pt[1]).join(' '));
      segment=[];
    }
    for(let i=0;i<=2;i++){
      const upper=rainY-i*sh/2, lower=casesY-i*sh/2;
      grid+='<path d="M'+padLeft+' '+upper+'h'+plot+'M'+padLeft+' '+lower+'h'+plot+'"/>';
      ticks+='<text x="33" y="'+(upper+4)+'">'+(maximumRain*i/2)+'</text>';
      if(i!==1 || maximumCases%2===0) ticks+='<text x="33" y="'+(lower+4)+'">'+(maximumCases*i/2)+'</text>';
    }
    w.forEach((row,i)=>{
      const x=px(i), height=Math.max(0,sh*row[series]/maximumCases), bWidth=plot/w.length*.72;
      if(i%8===0) ticks+='<text x="'+x.toFixed(1)+'" y="214" class="dg-tick-date">'+row.d.slice(8,10)+'/'+row.d.slice(5,7)+'</text>';
      if(row.r!==null && Number.isFinite(row.r)) segment.push([x.toFixed(1),(rainY-sh*row.r/maximumRain).toFixed(1)]); else split();
      if(height>0) bars+='<rect x="'+(x-bWidth*.5).toFixed(1)+'" y="'+(casesY-height).toFixed(1)+'" width="'+bWidth.toFixed(1)+'" height="'+height.toFixed(1)+'" rx="2"/>';
    });
    split();
    const rr=info.models[series];
    const details=rr ? '<div class="dg-estimate"><span>Razão de incidência por +10 mm nas 3 semanas anteriores</span>'+
      '<strong>'+fmt(rr.rr[0],3)+'</strong><span>IC 95% '+fmt(rr.rr[1],3)+' a '+fmt(rr.rr[2],3)+'</span>'+
      '<small>'+rr.n+' semanas completas de 2025–2026 · '+rr.cases+' registros na análise</small></div>'+
      '<p class="dg-caption">'+(rr.rr[1]<=1 && rr.rr[2]>=1 ?
        'Os dados do período não permitem concluir se mais chuva esteve ligada a mais ou menos registros de dengue.' :
        'O intervalo exclui 1 neste ajuste exploratório. Isso não estabelece causalidade.')+'</p>' :
      '<p class="dg-caption">Dados insuficientes para calcular a razão de incidência.</p>';
    return '<div class="panel dg-card"><h2>Chuva e dengue por semana</h2><p class="dg-caption">Juazeiro · semana de início dos sintomas</p>'+
      '<label class="dg-control">Mostrar <select id="dg-series"><option value="s"'+(series==='s'?' selected':'')+'>'+labels.s+
      '</option><option value="a"'+(series==='a'?' selected':'')+'>'+labels.a+'</option></select></label>'+
      '<div class="dg-chart"><svg viewBox="0 0 '+chartWidth+' 228" role="img" aria-label="Dois gráficos semanais, chuva em milímetros e contagem de casos">'+
      '<g class="dg-grid">'+grid+'</g><g class="dg-axis">'+ticks+'</g>'+
      '<text x="41" y="21" class="dg-rain-label">Chuva na semana (mm)</text><text x="41" y="123" class="dg-case-label">Registros de dengue</text>'+
      '<g class="dg-rain">'+segments.map(p=>'<polyline points="'+p+'"/>').join('')+
      points.map(pt=>'<circle cx="'+pt[0]+'" cy="'+pt[1]+'" r="2.2"/>').join('')+'</g><g class="dg-bars">'+bars+'</g></svg></div>'+
      '<details class="dg-week-table"'+(tableOpen?' open':'')+'><summary>Ver dados semanais</summary><div class="table-scroll"><table><thead><tr><th>Início (domingo)</th><th>Chuva</th><th>Chuva prévia*</th><th>Registros</th></tr></thead><tbody>'+
      w.map(row=>'<tr><td>'+dates(row.d)+'</td><td>'+(row.r===null?'—':fmt(row.r,1)+' mm')+'</td><td>'+
      (row.l===null?'—':fmt(row.l,1)+' mm')+'</td><td>'+row[series]+'</td></tr>').join('')+
      '</tbody></table></div><p class="dg-caption">* Chuva somada nos 21 dias anteriores ao início da semana.</p></details>'+
      details+'<p class="dg-caption">O gráfico mostra a chuva na própria semana. O modelo usa a chuva das três semanas anteriores, com ajuste por temperatura média, ano e sazonalidade. A análise cobre o município e usa a precipitação estimada por reanálise ERA5.</p></div>';
  }

  function page() {
    const d=yearData();
    return '<div class="dg-page"><header class="dg-heading"><h1>Dengue em Juazeiro</h1><p>Registros por bairro e histórico de chuva</p></header>'+
      '<div class="switch dg-years">'+Object.keys(info.periods).map(y=>'<button data-do="dengueAno" data-id="'+y+
      '" aria-pressed="'+(year===y)+'">'+y+'</button>').join('')+'</div>'+
      '<div class="dg-caption dg-date">'+dates(d.begin)+' a '+dates(d.end)+' · Período dos registros</div>'+
      stats()+'<div class="panel dg-card"><h2>Dengue por bairro</h2><p class="dg-caption">Veja quantos registros houve e use a taxa para comparar bairros.</p>'+readingGuide()+
      '<label class="search">'+icon('search',20)+'<input id="dg-search" aria-label="Buscar bairro" placeholder="Buscar bairro" type="search" autocomplete="off" value="'+esc(search)+'"></label>'+
      '<label class="dg-control">Ordenar <select id="dg-order"><option value="registros"'+(order==='registros'?' selected':'')+'>Mais registros</option><option value="incidencia"'+(order==='incidencia'?' selected':'')+'>Maior taxa</option><option value="nome"'+(order==='nome'?' selected':'')+'>A–Z</option></select></label>'+
      '<div id="dg-list">'+list()+'</div></div>'+map()+chart()+
      '<details class="panel dg-card dg-method"><summary>Fontes e método</summary>'+
      '<p>Contagens consolidadas a partir das duas bases fornecidas, com recorte de residentes de Juazeiro. População por bairro do Censo 2022 (IBGE). Os anos têm períodos diferentes e proporções diferentes de registros sem classificação de dengue.</p>'+
      '<p>O campo CLASSI_FIN do SINAN indica descarte com código 5, dengue com 10, dengue com sinais de alarme com 11 e dengue grave com 12. O total não descartado segue a definição informada pela Prefeitura e inclui códigos diferentes de 5, mesmo sem classificação final. O modelo da série classificada usa apenas 10, 11 e 12. A outra série permite verificar a sensibilidade a essa escolha.</p>'+
      '<p>Para as séries semanais, foram usadas apenas semanas completas, de domingo a sábado, dentro do recorte de cada arquivo. Datas de início ausentes, inconsistentes ou fora desse recorte ficaram fora do gráfico e do modelo. Semanas completas sem registros elegíveis foram contadas como zero.</p>'+
      '<p>A regressão de Poisson combina os dois períodos. Usa temperatura média nos 21 dias prévios, um termo por ano e o ciclo anual em seno e cosseno. O intervalo de confiança usa erros robustos com correção para dependência de até três semanas.</p>'+
      '<p>A chuva vem do ERA5 (ECMWF/Copernicus), via Open-Meteo, na célula de grade mais próxima da área urbana. A série é uma estimativa de precipitação regional. A análise não produz previsão de casos ou risco de dengue por bairro.</p></details></div>';
  }

  document.addEventListener('input', e=>{
    if(e.target.id==='dg-search'){
      search=e.target.value;
      const listEl=document.querySelector('#dg-list');
      if(listEl) listEl.innerHTML=list();
    }
  });

  document.addEventListener('change', e=>{
    if(e.target.id==='dg-order'){
      order=e.target.value;
      const listEl=document.querySelector('#dg-list');
      if(listEl) listEl.innerHTML=list();
    }
    if(e.target.id==='dg-series'){
      series=e.target.value;
      const card=e.target.closest('.dg-card');
      if(!card) return;
      const tableEl=card.querySelector('.dg-week-table');
      const tableOpen=Boolean(tableEl && tableEl.open);
      card.outerHTML=chart(tableOpen);
      const sel=document.querySelector('#dg-series');
      if(sel) sel.focus();
    }
  });

  function syncMapSelection(id) {
    const svg=document.querySelector('.dg-map svg');
    if (svg) {
      svg.querySelectorAll('path.dg-active').forEach(p=>p.classList.remove('dg-active'));
      const hit=svg.querySelector('path[data-id="'+id+'"]');
      if (hit) {
        hit.classList.add('dg-active');
        svg.appendChild(hit);
      }
    }
    const selBox=document.querySelector('#dg-selected-box');
    if (selBox) selBox.innerHTML=selectedMarkup();
  }

  function choose(id) {
    const b=find(id);
    if(!b) return;
    area=id;
    syncMapSelection(id);
    const d=item(id);
    const period=yearData();
    openSheet('dengueBairro',b.name,'<div class="dg-popup"><p>'+dates(period.begin)+' a '+dates(period.end)+'</p>'+
      '<p class="dg-popup-count"><b>'+recordLabel(d)+'</b></p>'+
      '<p>São notificações que a Vigilância não descartou. Algumas ainda estão sem confirmação.</p>'+
      (weak(d)?'<p>A contagem aparece de 1 a 4 para proteger a privacidade.</p>':'')+
      '<p><b>Taxa de '+rateLabel(d)+'</b></p>'+
      '<p>O bairro tinha '+fmt(d.p)+' moradores no Censo 2022. A taxa leva essa população em conta para comparar bairros.</p></div>');
  }

  function changeYear(id) {
    if(!info.periods[id]) return;
    year=id;
    area='';
    search='';
    render();
  }

  return {page,choose,changeYear};
})();
