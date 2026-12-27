'use strict';
const iPaths = {
  activity:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  pin:'<path d="M19.5 10c0 5.3-7.5 12-7.5 12S4.5 15.3 4.5 10a7.5 7.5 0 1 1 15 0z"/><circle cx="12" cy="10" r="2.6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  right:'<path d="m9 6 6 6-6 6"/>',
  left:'<path d="m15 6-6 6 6 6"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  refresh:'<path d="M20.5 10A8.5 8.5 0 0 0 5 7L3 10m0 0V4m0 6h6m-5.5 4A8.5 8.5 0 0 0 19 17l2-3m0 0v6m0-6h-6"/>',
  drop:'<path d="M12 2S4.8 10.2 4.8 14.6a7.2 7.2 0 0 0 14.4 0C19.2 10.2 12 2 12 2z"/><path d="M8.4 14.6a3.8 3.8 0 0 0 2.7 3.6"/>',
  rain:'<path d="M5.7 14a4 4 0 0 1 .1-8A6.2 6.2 0 0 1 17.5 8h.6a3.6 3.6 0 0 1 1.1 7M9.5 12.7l-1 3.2m5.6-3.2-1 3.2M7.8 19l-.7 2m9.7-4-.9 3M12 19l-.7 2"/>',
  wind:'<path d="M2 8h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h10a3 3 0 1 1-3 3"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h.2M8 17.5h1m3 0h1"/>',
  sun:'<circle cx="12" cy="12" r="4.4"/><path d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.5 4.5l1.8 1.8m11.4 11.4 1.8 1.8m0-15-1.8 1.8M6.3 17.7l-1.8 1.8"/>',
  map:'<path d="m2 5 6.5-2.5 7 2.5L22 2.5V19l-6.5 2.5-7-2.5L2 21.5zM8.5 2.5V19m7-14v16.5"/>',
  info:'<circle cx="12" cy="12" r="9.4"/><path d="M12 11v5.5M12 7.4v.1"/>',
  leaf:'<path d="M4 19C-.5 4 13 7 21 2c1 16-5 21-17 17Zm-2 3 12-11"/>',
  up:'<path d="M12 20V4m-6 6 6-6 6 6"/>',
  low:'<path d="M12 4v16m-6-6 6 6 6-6"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m16 16 5.5 5.5"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  clock:'<circle cx="12" cy="12" r="9.4"/><path d="M12 6.5V12l4 2"/>',
  external:'<path d="M14 3h7v7m0-7L10 14M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  minus:'<path d="M5 12h14"/>',
  list:'<path d="M4 6h.1M4 12h.1M4 18h.1M9 6h12M9 12h12M9 18h12"/>',
  offline:'<path d="M2 2l20 20M2 9a15 15 0 0 1 4-2.5M10.5 5A15 15 0 0 1 22 9M5 13a11 11 0 0 1 5-2.9M15 10.5a11 11 0 0 1 4 2.5M8 17q4-4 8 0M12 21v.1"/>',
  alert:'<path d="M10.3 3.9 2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4.5M12 17.2v.1"/>',
  shield:'<path d="M12 2.5 4.5 5.6v5.9c0 5 3.2 8.7 7.5 10 4.3-1.3 7.5-5 7.5-10V5.6L12 2.5Z"/><path d="M12 8v4m0 3.5v.1"/>',
  thermo:'<path d="M14 14.7V5a2 2 0 0 0-4 0v9.7a4 4 0 1 0 4 0Z"/><path d="M12 11v6"/>',
  uv:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2.4M12 19.6V22M4.9 4.9l1.7 1.7m10.8 10.8 1.7 1.7M2 12h2.4M19.6 12H22M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7"/>',
  vibrate:'<rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3.5 8v8M20.5 8v8M1.5 10v4M22.5 10v4"/>',
  phone:'<path d="M5.5 4h3l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5L16 14l4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 3.5 6.2 2 2 0 0 1 5.5 4Z"/>',
  source:'<ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v6.5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V5.5M4.5 12v6.5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V12"/>'
};
function icon(name,size=22) {
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+(iPaths[name]||iPaths.info)+'</svg>';
}
function condition(code,day) {
  if (code===0) return day ? 'Ensolarado' : 'Céu limpo';
  if (code===1) return 'Poucas nuvens';
  if (code===2) return 'Parcialmente nublado';
  if (code===3) return 'Nublado';
  if (code===45 || code===48) return 'Nevoeiro';
  if (code>=95) return 'Trovoadas';
  if (code>=80) return 'Pancadas de chuva';
  if (code>=71) return 'Neve';
  if (code>=65) return 'Chuva forte';
  if (code>=61) return code===61 ? 'Chuva fraca' : 'Chuva';
  if (code>=51) return 'Garoa';
  return 'Tempo variável';
}
function weather(code,day,size=34) {
  const sun = '<circle cx="20" cy="20" r="10" fill="#ffb628"/><circle cx="19" cy="18.5" r="8.3" fill="#ffca42"/><path d="M20 2v4m0 28v4M2 20h4m28 0h4M7 7l3 3m20 20 3 3m0-26-3 3M10 30l-3 3" stroke="#ffab16" stroke-width="2.6" stroke-linecap="round"/>';
  const moon = '<path fill="#7792ce" d="M30 30A15 15 0 0 1 11 8a15 15 0 1 0 19 22"/><path d="M28 4l1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5Z" fill="#ffbe33"/>';
  let body = day ? sun : moon;
  if (code!==0) {
    body = code===1 || code===2 ? '<g transform="translate(-1,-2) scale(.8)">'+body+'</g>' : '';
    body += '<g transform="'+(code===1 ? 'translate(9,11) scale(.80)' : code>=45?'translate(0,-6)':'')+'"><path fill="#86aec8" d="M10 33a8 8 0 1 1 0-16 11 11 0 0 1 21 1 7.5 7.5 0 1 1 0 15Z"/><path fill="'+(code>=51?'#9eb6cd':'#bfdbec')+'" d="M9 30a7 7 0 1 1 0-14 11.1 11.1 0 0 1 21.5 1A6.5 6.5 0 0 1 32 30Z"/></g>';
    if (code>=95) body+='<path d="M19 20h8l-6 9h5L14 40l3-9h-5z" fill="#ffb422"/>';
    else if (code>=51) body+='<path d="M11 30l-2 5m11-5-3 8m11-8-2 5" fill="none" stroke="#2c9bd8" stroke-width="3" stroke-linecap="round"/>';
    else if (code>=45) body+='<path d="M6 31h27m-21 5h16" stroke="#9eb6cd" stroke-width="3" stroke-linecap="round"/>';
  }
  return '<svg viewBox="0 0 40 40" width="'+size+'" height="'+size+'" role="img" aria-label="'+condition(code,day)+'">'+body+'</svg>';
}
