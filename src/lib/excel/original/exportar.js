// Copia literal de exportar.js de la web original (efectibank-reporteria-excel-v2),
// sin el manejador del botón (usaba la API de descargas del artifact). No editar
// a mano: el código original queda envuelto en una función que recibe lo que
// antes leía de window (bpXlsx, bpFiltroTexto, bpArchivo, bpFmt, bpWide, bpIso)
// y de dash, y devuelve bpLibro y bpLibroResumen.

export function crearLibros(window, dash) {
// ===== Descargar Excel desde "Resumen ejecutivo": libro navegable con gráficos que se filtran =====
// Hojas: Resumen (selectores + cifras + índice), una hoja por gráfico, Datos y Listas (oculta).
// Las cifras y los gráficos usan fórmulas (CONTAR.SI.CONJUNTO) sobre la hoja Datos; sin macros.
window.bpLibroResumen = (src) => {
  const X = window.bpXlsx, st = X.mkStyles(), S = st.s;
  const { rows } = src;
  const NAVY = '#002849', DOT = '#FCD700', LINE = '#DBE3EA', MUTED = '#5B7082', BG = '#F3F6F9', LINK = '#0071CE';
  const EST = { 'Producción': '#00A36C', 'Pre-Producción': '#F2A600', 'Sin estado': '#7FB8D8', 'Desestimado': '#B14AC9', 'Atendido No Productivo': '#0071CE' };
  const TINT = { 'Producción': '#E3F5EC', 'Pre-Producción': '#FDF1D6', 'Sin estado': '#E6F2F9', 'Desestimado': '#F4E6F8', 'Atendido No Productivo': '#E1EEFA' };
  const ORD = ['Producción', 'Pre-Producción', 'Desestimado', 'Atendido No Productivo', 'Sin estado'];
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
  const TODOS = '(Todos)';
  const vacio = (v) => !v || /^-+$/.test(String(v).trim());
  const now = new Date();
  const fecha = `${now.toLocaleDateString('es-PE')} ${now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
  const filtros = window.bpFiltroTexto ? window.bpFiltroTexto() : [];
  const q = (t) => `"${String(t).replace(/"/g, '""')}"`;

  // ---------- Datos normalizados ----------
  const datos = rows.map((r) => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(r.fecha_produccion || '').trim());
    return {
      sol: String(r.id_solicitud || '').trim(), eq: vacio(r.dirigido) ? 'Sin dato' : String(r.dirigido).trim(),
      est: vacio(r.estado) ? 'Sin estado' : String(r.estado).trim(), us: vacio(r.usuario) ? 'Sin usuario' : String(r.usuario).trim(),
      nom: r.nombre_solicitud || '', fp: String(r.fecha_produccion || '').trim(), anio: m ? m[3] : 'Sin fecha', mes: m ? `${m[3]}-${m[2].padStart(2, '0')}` : '',
    };
  });
  const hay = datos.length > 0;
  const N = Math.max(datos.length, 1), D0 = 4;
  const rg = (col) => `Datos!$${col}$${D0 + 1}:$${col}$${D0 + N}`;
  const INC = rg('I');
  const SEL = { eq: 'Resumen!$B$8', est: 'Resumen!$E$8', anio: 'Resumen!$H$8' };
  const conteo = (fn) => { const m = new Map(); datos.forEach((d) => { const k = fn(d); m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const porEq = conteo((d) => d.eq), porEst = conteo((d) => d.est), porUs = conteo((d) => d.us);
  const estados = [...porEst.keys()].sort((a, b) => (ORD.indexOf(a) + 1 || 99) - (ORD.indexOf(b) + 1 || 99) || a.localeCompare(b, 'es'));
  const equipos = [...porEq.keys()].sort((a, b) => porEq.get(b) - porEq.get(a));
  const anios = [...new Set(datos.map((d) => d.anio))].filter((a) => a !== 'Sin fecha').sort().reverse().concat(datos.some((d) => d.anio === 'Sin fecha') ? ['Sin fecha'] : []);
  const usuarios = [...porUs.keys()].sort((a, b) => a.localeCompare(b, 'es'));
  const total = datos.length, unicas = new Set(datos.map((d) => d.sol)).size;

  // ---------- Estilos ----------
  const sBan = S({ font: { b: 1, sz: 20, color: '#FFFFFF' }, fill: NAVY, align: { v: 'center', indent: 1 } });
  const sSub = S({ font: { sz: 10, color: '#A9DCF5' }, fill: NAVY, align: { v: 'top', indent: 1 } });
  const sDot = S({ fill: DOT });
  const sNotaF = S({ font: { i: 1, sz: 9, color: MUTED }, align: { v: 'center', wrap: 1, indent: 1 } });
  const sSec = S({ font: { b: 1, sz: 13, color: NAVY }, align: { v: 'bottom' }, border: { bottom: ['medium', DOT] } });
  const sLab = S({ font: { b: 1, sz: 9, color: '#4C6980' }, align: { v: 'bottom', indent: 1 } });
  const bSel = { top: ['medium', NAVY], bottom: ['medium', NAVY], left: ['medium', NAVY], right: ['medium', NAVY] };
  const sSel = S({ font: { b: 1, sz: 12, color: NAVY }, fill: '#FFF6CC', align: { v: 'center', indent: 1 }, border: bSel });
  const sHint = S({ font: { i: 1, sz: 9, color: MUTED }, align: { v: 'center', wrap: 1 } });
  const sLink = S({ font: { b: 1, u: 1, sz: 11, color: LINK }, fill: BG, align: { v: 'center', indent: 1 }, border: { bottom: ['thin', LINE] } });
  const sLinkD = S({ font: { sz: 10, color: MUTED }, fill: BG, align: { v: 'center', indent: 1, wrap: 1 }, border: { bottom: ['thin', LINE] } });
  const sBack = S({ font: { b: 1, u: 1, sz: 10, color: LINK }, align: { v: 'center', indent: 1 } });
  const sVer = S({ font: { b: 1, sz: 10, color: NAVY }, fill: '#FFF6CC', align: { v: 'center', indent: 1 } });
  const sHead = S({ font: { b: 1, sz: 10, color: '#FFFFFF' }, fill: NAVY, align: { v: 'center', indent: 1 } });
  const sHeadN = S({ font: { b: 1, sz: 10, color: '#FFFFFF' }, fill: NAVY, align: { h: 'right', v: 'center' } });
  const bTop = { bottom: ['thin', LINE] };
  const sTxt = (z) => S({ font: { sz: 10 }, fill: z ? BG : null, align: { v: 'center', indent: 1 }, border: bTop });
  const sNum = (z) => S({ font: { sz: 10 }, fill: z ? BG : null, numFmt: '#,##0', align: { v: 'center' }, border: bTop });
  const sPct = (z) => S({ font: { sz: 10, color: MUTED }, fill: z ? BG : null, numFmt: '0.0%', align: { v: 'center' }, border: bTop });
  const sTot = S({ font: { b: 1, sz: 10 }, numFmt: '#,##0', border: { top: ['thin', NAVY] }, align: { v: 'center' } });
  const sTotT = S({ font: { b: 1, sz: 10 }, border: { top: ['thin', NAVY] }, align: { v: 'center', indent: 1 } });
  const sTotP = S({ font: { b: 1, sz: 10 }, numFmt: '0.0%', border: { top: ['thin', NAVY] }, align: { v: 'center' } });
  const sNota = S({ font: { i: 1, sz: 9, color: MUTED } });
  const F = (f, cache, t) => ({ f, cache, t });

  // Encabezado común (banda azul de B a M)
  const B = 1, LAST = 12;
  const banda = (sh, r, txt, style, h) => { for (let c = B; c <= LAST; c++) X.put(sh, r, c, c === B ? txt : '', style); sh.merges.push(`${X.ref(B, r)}:${X.ref(LAST, r)}`); if (h) sh.heights[r] = h; };
  const une = (sh, r, c0, c1, v, s) => { for (let c = c0; c <= c1; c++) X.put(sh, r, c, c === c0 ? v : '', s); if (c1 > c0) sh.merges.push(`${X.ref(c0, r)}:${X.ref(c1, r)}`); };
  const nueva = (name, tab) => { const sh = X.mkSheet(name); sh.tab = tab; sh.zoom = 90; sh.dv = []; sh.links = []; sh.hiddenCols = new Set(); return sh; };

  // ---------- Hoja Resumen ----------
  const R = nueva('Resumen', NAVY);
  R.widths = [2, ...Array(12).fill(11.5), 2];
  banda(R, 1, 'Resumen ejecutivo', sBan, 42);
  banda(R, 2, `Efectibank · Área de Riesgos · Solicitudes – Balas de plata · Generado el ${fecha}`, sSub, 22);
  banda(R, 3, '', sDot, 5);
  banda(R, 4, `Datos de origen: ${filtros.length ? 'filtros del dashboard ' + filtros.join(' · ') : 'toda la hoja Reqs_instalados_V1, sin filtros del dashboard'}. Fuente: ${(window.bpArchivo && window.bpArchivo.nombre) || 'archivo cargado'}.`, sNotaF, 30);
  banda(R, 5, 'Elige qué ver', sSec, 26);
  [[B, 'Equipo'], [B + 3, 'Estado'], [B + 6, 'Año de producción']].forEach(([c, t]) => X.put(R, 6, c, t, sLab));
  R.heights[6] = 18; R.heights[7] = 28;
  une(R, 7, B, B + 2, TODOS, sSel); une(R, 7, B + 3, B + 5, TODOS, sSel); une(R, 7, B + 6, B + 8, TODOS, sSel);
  une(R, 7, B + 9, LAST, '◄ Toca la flecha de cada casilla para elegir', sHint);
  une(R, 8, B, LAST, 'Las cifras de abajo y los gráficos de cada hoja se recalculan solos al cambiar estas casillas. Elige (Todos) para quitar el filtro.', sNota);
  const L = nueva('Listas', MUTED); L.hidden = true; L.widths = [24, 24, 16];
  const listas = [['Equipo', [TODOS, ...equipos]], ['Estado', [TODOS, ...estados]], ['Año', [TODOS, ...anios]]];
  listas.forEach(([h, vals], c) => { X.put(L, 0, c, h, sHead); vals.forEach((v, i) => X.put(L, i + 1, c, v, sTxt(false))); });
  [['B8', 'A', 'Equipo'], ['E8', 'B', 'Estado'], ['H8', 'C', 'Año de producción']].forEach(([ref, col, t], i) => R.dv.push({ ref, list: `Listas!$${col}$2:$${col}$${listas[i][1].length + 1}`, title: t, prompt: 'Elige un valor de la lista. (Todos) quita el filtro.' }));

  // Tarjetas con fórmulas
  const reg = `SUM(${INC})`;
  const card = (i, lab, f, cache, nota, color, tint) => {
    const c0 = B + i * 2, c1 = c0 + 1, sides = { left: ['thin', LINE], right: ['thin', LINE] };
    const sL = S({ font: { b: 1, sz: 9, color }, fill: tint, align: { v: 'center', indent: 1 }, border: { top: ['thick', color], ...sides } });
    const sV = S({ font: { b: 1, sz: 22, color: NAVY }, fill: tint, numFmt: '#,##0', align: { v: 'center', indent: 1 }, border: sides });
    const sN = S({ font: { sz: 9, color: MUTED }, fill: tint, numFmt: '0.0% "de los registros"', align: { v: 'top', indent: 1 }, border: { ...sides, bottom: ['thin', LINE] } });
    une(R, 10, c0, c1, lab, sL); une(R, 11, c0, c1, F(f, cache), sV);
    une(R, 12, c0, c1, nota === 'p' ? F(`IF(${reg}=0,0,${X.ref(c0, 11)}/${reg})`, total ? cache / total : 0) : nota, sN);
  };
  R.heights[10] = 22; R.heights[11] = 38; R.heights[12] = 20;
  const cEst = (e) => [`COUNTIFS(${rg('C')},${q(e)},${INC},1)`, porEst.get(e) || 0];
  card(0, 'Solicitudes únicas', `SUMPRODUCT(${INC}/(COUNTIFS(${rg('A')},${rg('A')},${INC},1)+(${INC}=0)))`, unicas, 'números de solicitud distintos', NAVY, '#E8EEF4');
  card(1, 'Registros', reg, total, 'filas por equipo', NAVY, '#E8EEF4');
  [['En Producción', 'Producción', EST['Producción']], ['En Pre-Producción', 'Pre-Producción', EST['Pre-Producción']], ['Desestimadas', 'Desestimado', EST['Desestimado']], ['Sin estado', 'Sin estado', '#3D8AB8']].forEach(([lab, e, col], i) => card(i + 2, lab, ...cEst(e), 'p', col, TINT[e]));

  // Índice de gráficos
  banda(R, 14, 'Gráficos – toca uno para abrirlo', sSec, 26);
  const HOJAS = [
    ['Estado', 'Registros por estado', 'Distribución de los registros por estado, en una dona.'],
    ['Pases por mes', 'Pases a producción por mes', 'Con (Todos): últimos 12 meses con datos. Con un año elegido: sus 12 meses.'],
    ['Equipos', 'Registros por equipo y estado', 'Barras apiladas: Producción, Pre-Producción y otros estados.'],
    ['Solicitantes', 'Top 10 solicitantes', 'Los 10 usuarios con más registros en la selección.'],
    ['Datos', 'Datos del resumen', 'Las filas que alimentan el resumen, con flechas para filtrar.'],
  ];
  HOJAS.forEach(([hoja, t, d], i) => {
    const r = 15 + i;
    une(R, r, B, B + 4, `${t}  ›`, sLink); une(R, r, B + 5, LAST, d, sLinkD); R.heights[r] = 24;
    R.links.push({ ref: X.ref(B, r), loc: `'${hoja}'!A1`, display: t });
  });
  X.put(R, 21, B, 'Cada hoja de gráfico tiene un enlace “‹ Volver al Resumen”. Las fórmulas se recalculan al abrir el archivo en Excel.', sNota);
  R.freeze = null;

  // ---------- Hojas de gráficos ----------
  const verTxt = `"Viendo: Equipo "&${SEL.eq}&"  ·  Estado "&${SEL.est}&"  ·  Año "&${SEL.anio}&"   (cámbialo en la hoja Resumen)"`;
  const verCache = `Viendo: Equipo ${TODOS}  ·  Estado ${TODOS}  ·  Año ${TODOS}   (cámbialo en la hoja Resumen)`;
  const hojaG = (name, titulo, tab, widths) => {
    const sh = nueva(name, tab);
    sh.widths = widths;
    banda(sh, 0, titulo, sBan, 36);
    X.put(sh, 1, B, '‹ Volver al Resumen', sBack); sh.links.push({ ref: X.ref(B, 1), loc: "'Resumen'!B8", display: 'Volver al Resumen' });
    une(sh, 1, B + 1, LAST, F(verTxt, verCache, 'str'), sVer); sh.heights[1] = 24;
    return sh;
  };
  const W = [2, 24, 12, 13, 12, 12, 2, 11.5, 11.5, 11.5, 11.5, 11.5, 11.5, 2];
  const encab = (sh, r, hs) => hs.forEach((h, j) => X.put(sh, r, B + j, h, j ? sHeadN : sHead));
  const SH = (sh) => sh.name;

  // Estado
  const GE = hojaG('Estado', 'Registros por estado', '#00A36C', W);
  encab(GE, 3, ['Estado', 'Registros', '% del total']);
  estados.forEach((e, i) => {
    const r = 4 + i, z = i % 2 === 1, n = porEst.get(e) || 0;
    X.put(GE, r, B, e, S({ font: { b: 1, sz: 10, color: EST[e] || NAVY }, fill: TINT[e] || (z ? BG : null), align: { v: 'center', indent: 1 }, border: bTop }));
    X.put(GE, r, B + 1, F(`COUNTIFS(${rg('C')},${X.ref(B, r)},${INC},1)`, n), sNum(z));
    X.put(GE, r, B + 2, F(`IF(${reg}=0,0,${X.ref(B + 1, r)}/${reg})`, total ? n / total : 0), sPct(z));
  });
  const eF = 4 + estados.length;
  if (estados.length) {
    X.put(GE, eF, B, 'Total', sTotT); X.put(GE, eF, B + 1, F(`SUM(${X.ref(B + 1, 4)}:${X.ref(B + 1, eF - 1)})`, total), sTot); X.put(GE, eF, B + 2, F(`IF(${reg}=0,0,1)`, total ? 1 : 0), sTotP);
    GE.cf.push({ type: 'dataBar', ref: `${X.ref(B + 1, 4)}:${X.ref(B + 1, eF - 1)}`, color: '#7FB8D8' });
    GE.charts.push({ type: 'doughnut', title: 'Distribución por estado', legend: 'r', at: [7, 3, 13, 22], series: [{ name: 'Registros', catRef: X.absRef(SH(GE), B, 4, B, eF - 1), valRef: X.absRef(SH(GE), B + 1, 4, B + 1, eF - 1), cats: estados, vals: estados.map((e) => porEst.get(e) || 0), colors: estados.map((e) => EST[e] || '#9AA6B2') }] });
  }

  // Pases por mes
  const GP = hojaG('Pases por mes', 'Pases a producción por mes', '#0071CE', W);
  GP.hiddenCols.add(B + 3); GP.hiddenCols.add(B + 4);
  X.put(GP, 2, B, 'Con (Todos) se ven los últimos 12 meses con datos; al elegir un año en Resumen se ven sus 12 meses.', sNota);
  encab(GP, 3, ['Mes', 'Pases']);
  const pm = conteo((d) => d.mes);
  const conMes = datos.filter((d) => d.mes).map((d) => d.mes).sort();
  let [y, mo] = (conMes.length ? conMes[conMes.length - 1] : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`).split('-').map(Number);
  const meses = [];
  for (let i = 0; i < 12; i++) { meses.unshift(`${y}-${String(mo).padStart(2, '0')}`); mo -= 1; if (!mo) { mo = 12; y -= 1; } }
  const nomMes = (k) => `${MES[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`;
  const choose = MES.map(q).join(',');
  meses.forEach((k, i) => {
    const r = 4 + i, z = i % 2 === 1, kc = X.ref(B + 3, r);
    X.put(GP, r, B + 4, k, sTxt(false));
    X.put(GP, r, B + 3, F(`IF(OR(${SEL.anio}="${TODOS}",${SEL.anio}="Sin fecha"),${X.ref(B + 4, r)},${SEL.anio}&"-"&TEXT(${i + 1},"00"))`, k, 'str'), sTxt(false));
    X.put(GP, r, B, F(`IFERROR(CHOOSE(VALUE(RIGHT(${kc},2)),${choose})&" "&LEFT(${kc},4),${kc})`, nomMes(k), 'str'), sTxt(z));
    X.put(GP, r, B + 1, F(`COUNTIFS(${rg('H')},${kc},${INC},1)`, pm.get(k) || 0), sNum(z));
  });
  X.put(GP, 16, B, 'Total', sTotT); X.put(GP, 16, B + 1, F(`SUM(${X.ref(B + 1, 4)}:${X.ref(B + 1, 15)})`, meses.reduce((a, k) => a + (pm.get(k) || 0), 0)), sTot);
  GP.cf.push({ type: 'dataBar', ref: `${X.ref(B + 1, 4)}:${X.ref(B + 1, 15)}`, color: '#00A36C' });
  GP.charts.push({ type: 'col', title: 'Pases a producción por mes', gap: 45, at: [7, 3, 13, 22], series: [{ name: 'Pases', catRef: X.absRef(SH(GP), B, 4, B, 15), valRef: X.absRef(SH(GP), B + 1, 4, B + 1, 15), cats: meses.map(nomMes), vals: meses.map((k) => pm.get(k) || 0), color: NAVY }] });

  // Equipos
  const GQ = hojaG('Equipos', 'Registros por equipo y estado', '#F2A600', W);
  encab(GQ, 3, ['Equipo', 'Producción', 'Pre-Producción', 'Otros', 'Total']);
  const eqVals = equipos.map((e) => { const ds = datos.filter((d) => d.eq === e); const p = ds.filter((d) => d.est === 'Producción').length, pp = ds.filter((d) => d.est === 'Pre-Producción').length; return [p, pp, ds.length - p - pp, ds.length]; });
  equipos.forEach((e, i) => {
    const r = 4 + i, z = i % 2 === 1, ec = X.ref(B, r);
    X.put(GQ, r, B, e, sTxt(z));
    X.put(GQ, r, B + 1, F(`COUNTIFS(${rg('B')},${ec},${rg('C')},"Producción",${INC},1)`, eqVals[i][0]), sNum(z));
    X.put(GQ, r, B + 2, F(`COUNTIFS(${rg('B')},${ec},${rg('C')},"Pre-Producción",${INC},1)`, eqVals[i][1]), sNum(z));
    X.put(GQ, r, B + 4, F(`COUNTIFS(${rg('B')},${ec},${INC},1)`, eqVals[i][3]), sNum(z));
    X.put(GQ, r, B + 3, F(`${X.ref(B + 4, r)}-${X.ref(B + 1, r)}-${X.ref(B + 2, r)}`, eqVals[i][2]), sNum(z));
  });
  const qF = 4 + equipos.length;
  if (equipos.length) {
    X.put(GQ, qF, B, 'Total', sTotT); [1, 2, 3, 4].forEach((j) => X.put(GQ, qF, B + j, F(`SUM(${X.ref(B + j, 4)}:${X.ref(B + j, qF - 1)})`, eqVals.reduce((a, v) => a + v[j - 1], 0)), sTot));
    GQ.cf.push({ type: 'dataBar', ref: `${X.ref(B + 4, 4)}:${X.ref(B + 4, qF - 1)}`, color: '#002849' });
    GQ.charts.push({ type: 'bar', stacked: true, title: 'Registros por equipo y estado', gap: 50, at: [7, 3, 13, 22], series: [['Producción', 1, EST['Producción']], ['Pre-Producción', 2, EST['Pre-Producción']], ['Otros', 3, '#9FB4C6']].map(([n, j, c]) => ({ name: n, nameRef: X.absRef(SH(GQ), B + j, 3, B + j, 3).replace(/:.*$/, ''), catRef: X.absRef(SH(GQ), B, 4, B, qF - 1), valRef: X.absRef(SH(GQ), B + j, 4, B + j, qF - 1), cats: equipos, vals: eqVals.map((v) => v[j - 1]), color: c })) });
  }

  // Solicitantes: top 10 que cambia con la selección (bloque auxiliar oculto en O:Q)
  const GS = hojaG('Solicitantes', 'Top 10 solicitantes', '#B14AC9', [...W, 24, 10, 12]);
  [B + 3, 14, 15, 16].forEach((c) => GS.hiddenCols.add(c));
  encab(GS, 3, ['Usuario', 'Registros', '% del total']);
  ['Usuario', 'Registros', 'Orden'].forEach((h, j) => X.put(GS, 3, 14 + j, h, sHead));
  const U0 = 4, U1 = 4 + Math.max(usuarios.length, 1) - 1;
  usuarios.forEach((u, i) => {
    const r = 4 + i;
    X.put(GS, r, 14, u, sTxt(false));
    X.put(GS, r, 15, F(`COUNTIFS(${rg('D')},${X.ref(14, r)},${INC},1)`, porUs.get(u) || 0), sNum(false));
    X.put(GS, r, 16, F(`${X.ref(15, r)}+ROW()/100000`, (porUs.get(u) || 0) + (r + 1) / 100000), sNum(false));
  });
  const ordR = `$Q$${U0 + 1}:$Q$${U1 + 1}`, usR = `$O$${U0 + 1}:$O$${U1 + 1}`;
  const top = usuarios.map((u, i) => [u, (porUs.get(u) || 0) + (4 + i + 1) / 100000]).sort((a, b) => b[1] - a[1]).slice(0, 10);
  for (let k = 0; k < 10; k++) {
    const r = 4 + k, z = k % 2 === 1, t = top[k], n = t ? Math.floor(t[1]) : 0;
    X.put(GS, r, B + 3, F(`IFERROR(LARGE(${ordR},${k + 1}),0)`, t ? t[1] : 0), sNum(false));
    X.put(GS, r, B + 1, F(`INT(${X.ref(B + 3, r)})`, n), sNum(z));
    X.put(GS, r, B, F(`IF(${X.ref(B + 1, r)}=0,"",INDEX(${usR},MATCH(${X.ref(B + 3, r)},${ordR},0)))`, n ? t[0] : '', 'str'), sTxt(z));
    X.put(GS, r, B + 2, F(`IF(${reg}=0,0,${X.ref(B + 1, r)}/${reg})`, total ? n / total : 0), sPct(z));
  }
  GS.cf.push({ type: 'dataBar', ref: `${X.ref(B + 1, 4)}:${X.ref(B + 1, 13)}`, color: '#F2A600' });
  GS.charts.push({ type: 'bar', title: 'Top 10 solicitantes', gap: 40, at: [7, 3, 13, 22], series: [{ name: 'Registros', catRef: X.absRef(SH(GS), B, 4, B, 13), valRef: X.absRef(SH(GS), B + 1, 4, B + 1, 13), cats: Array.from({ length: 10 }, (_, k) => (top[k] && Math.floor(top[k][1]) ? top[k][0] : '')), vals: Array.from({ length: 10 }, (_, k) => (top[k] ? Math.floor(top[k][1]) : 0)), color: '#F2A600' }] });

  // ---------- Hoja Datos ----------
  const DT = nueva('Datos', DOT);
  const dc = ['Solicitud', 'Equipo', 'Estado', 'Usuario', 'Nombre de la solicitud', 'Fecha de producción', 'Año', 'Mes', 'Incluida'];
  DT.widths = [12, 12, 18, 20, 48, 14, 10, 10, 10];
  const dTit = S({ font: { b: 1, sz: 16, color: '#FFFFFF' }, fill: NAVY, align: { v: 'center', indent: 1 } });
  const dSub = S({ font: { sz: 9, color: '#A9DCF5' }, fill: NAVY, align: { v: 'center', indent: 1 } });
  une(DT, 0, 0, dc.length - 1, 'Datos del resumen', dTit); DT.heights[0] = 32;
  une(DT, 1, 0, dc.length - 1, `${total} registros del dashboard. “Incluida” vale 1 si la fila entra en lo elegido en la hoja Resumen.`, dSub); DT.heights[1] = 20;
  X.put(DT, 2, 0, '‹ Volver al Resumen', sBack); DT.links.push({ ref: 'A3', loc: "'Resumen'!B8", display: 'Volver al Resumen' });
  dc.forEach((h, j) => X.put(DT, 3, j, h, sHead)); DT.heights[3] = 24;
  const cT = S({ font: { sz: 10 }, align: { v: 'top' } }), cW = S({ font: { sz: 10 }, align: { v: 'top', wrap: 1 } });
  const cF = S({ font: { sz: 10 }, numFmt: 'dd/mm/yyyy', align: { h: 'center', v: 'top' } }), cId = S({ font: { b: 1, sz: 10, color: LINK }, align: { v: 'top' } });
  const cInc = S({ font: { b: 1, sz: 10 }, align: { h: 'center', v: 'top' } });
  (hay ? datos : [null]).forEach((d, i) => {
    const r = D0 + i, n = r + 1;
    if (!d) { dc.forEach((_, j) => X.put(DT, r, j, j === 8 ? 0 : '', j === 8 ? cInc : cT)); return; }
    X.put(DT, r, 0, /^\d+$/.test(d.sol) ? Number(d.sol) : d.sol, cId);
    X.put(DT, r, 1, d.eq, cT); X.put(DT, r, 2, d.est, cT); X.put(DT, r, 3, d.us, cT); X.put(DT, r, 4, d.nom, cW);
    const fs = X.serial(d.fp); X.put(DT, r, 5, fs != null ? fs : d.fp, fs != null ? cF : cT);
    X.put(DT, r, 6, d.anio, cT); X.put(DT, r, 7, d.mes, cT);
    X.put(DT, r, 8, F(`IF(AND(OR(${SEL.eq}="${TODOS}",B${n}=${SEL.eq}),OR(${SEL.est}="${TODOS}",C${n}=${SEL.est}),OR(${SEL.anio}="${TODOS}",G${n}&""=${SEL.anio}&"")),1,0)`, 1), cInc);
  });
  DT.table = { name: 'DatosResumen', ref: `A4:${X.ref(dc.length - 1, D0 + N - 1)}`, cols: dc, style: 'TableStyleLight9' };
  DT.freeze = { row: 4, col: 0 };

  return X.workbook([R, GE, GP, GQ, GS, DT, L], st, { title: 'Resumen ejecutivo' });
};

// ===== Descargar Excel: reporte ejecutivo con resumen, gráficos y detalle filtrable =====
window.bpLibro = (src) => {
  if (src.modo === 'resumen' && window.bpLibroResumen) return window.bpLibroResumen(src);
  const X = window.bpXlsx, st = X.mkStyles(), S = st.s;
  const { rows, cols, heads, nombre } = src;
  const NAVY = '#002849', DOT = '#FCD700', LINE = '#DBE3EA', MUTED = '#5B7082', BG = '#F3F6F9';
  const EST = { 'Producción': '#00A36C', 'Pre-Producción': '#F2A600', 'Sin estado': '#7FB8D8', 'Desestimado': '#B14AC9', 'Atendido No Productivo': '#0071CE' };
  const TINT = { 'Producción': '#E3F5EC', 'Pre-Producción': '#FDF1D6', 'Sin estado': '#E6F2F9', 'Desestimado': '#F4E6F8', 'Atendido No Productivo': '#E1EEFA' };
  const vacio = (v) => !v || /^-+$/.test(String(v).trim());
  const total = rows.length, unicas = new Set(rows.map((r) => r.id_solicitud)).size;
  const now = new Date();
  const fecha = `${now.toLocaleDateString('es-PE')} ${now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
  const filtros = window.bpFiltroTexto ? window.bpFiltroTexto() : [];
  const cuenta = (fn) => { const m = new Map(); rows.forEach((r) => { const k = fn(r); if (k != null) m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const porEstado = cuenta((r) => (vacio(r.estado) ? 'Sin estado' : r.estado));
  const pct = (n) => (total ? n / total : 0);

  // ---------- Hoja 1: Resumen ejecutivo ----------
  const R = X.mkSheet('Resumen ejecutivo'); R.tab = NAVY; R.zoom = 90;
  R.widths = [2, ...Array(12).fill(11.5), 2];
  const B = 1, LAST = 12; // columnas B..M
  const fila = (r, h) => { R.heights[r] = h; };
  const banda = (r, txt, style, h) => { for (let c = B; c <= LAST; c++) X.put(R, r, c, c === B ? txt : '', style); R.merges.push(`${X.ref(B, r)}:${X.ref(LAST, r)}`); if (h) fila(r, h); };
  banda(1, `${nombre}`, S({ font: { b: 1, sz: 20, color: '#FFFFFF' }, fill: NAVY, align: { v: 'center', indent: 1 } }), 42);
  banda(2, `Efectibank · Área de Riesgos · Solicitudes – Balas de plata · Generado el ${fecha}`, S({ font: { sz: 10, color: '#A9DCF5' }, fill: NAVY, align: { v: 'top', indent: 1 } }), 22);
  banda(3, '', S({ fill: DOT }), 5);
  banda(4, `Filtros aplicados: ${filtros.length ? filtros.join(' · ') : 'ninguno (toda la hoja)'}.   Fuente: ${(window.bpArchivo && window.bpArchivo.nombre) || 'archivo cargado'}, hoja Reqs_instalados_V1.`, S({ font: { i: 1, sz: 9, color: MUTED }, align: { v: 'center', wrap: 1, indent: 1 } }), 30);

  // Tarjetas de indicadores
  const cards = [
    ['Solicitudes únicas', unicas, null, NAVY, '#E8EEF4'],
    ['Registros', total, 1, NAVY, '#E8EEF4'],
    ['En Producción', porEstado.get('Producción') || 0, 'p', EST['Producción'], TINT['Producción']],
    ['En Pre-Producción', porEstado.get('Pre-Producción') || 0, 'p', EST['Pre-Producción'], TINT['Pre-Producción']],
    ['Desestimadas', porEstado.get('Desestimado') || 0, 'p', EST['Desestimado'], TINT['Desestimado']],
    ['Sin estado', porEstado.get('Sin estado') || 0, 'p', '#3D8AB8', TINT['Sin estado']],
  ];
  fila(6, 22); fila(7, 38); fila(8, 20);
  cards.forEach(([lab, val, nota, color, tint], i) => {
    const c0 = B + i * 2, c1 = c0 + 1;
    const top = { top: ['thick', color] }, sides = { left: ['thin', LINE], right: ['thin', LINE] };
    const sL = S({ font: { b: 1, sz: 9, color }, fill: tint, align: { v: 'center', indent: 1 }, border: { ...top, ...sides } });
    const sV = S({ font: { b: 1, sz: 22, color: NAVY }, fill: tint, numFmt: '#,##0', align: { v: 'center', indent: 1 }, border: sides });
    const sN = S({ font: { sz: 9, color: MUTED }, fill: tint, numFmt: '0.0% "de los registros"', align: { v: 'top', indent: 1 }, border: { ...sides, bottom: ['thin', LINE] } });
    [[6, lab, sL], [7, val, sV], [8, nota === 'p' ? pct(val) : nota === 1 ? 'filas por equipo' : 'números de solicitud distintos', sN]].forEach(([r, v, s]) => { X.put(R, r, c0, v, s); X.put(R, r, c1, '', s); R.merges.push(`${X.ref(c0, r)}:${X.ref(c1, r)}`); });
  });

  // Estilos de tablas del resumen
  const sSec = S({ font: { b: 1, sz: 13, color: NAVY }, align: { v: 'bottom' }, border: { bottom: ['medium', DOT] } });
  const sHead = S({ font: { b: 1, sz: 10, color: '#FFFFFF' }, fill: NAVY, align: { v: 'center', indent: 1 } });
  const sHeadN = S({ font: { b: 1, sz: 10, color: '#FFFFFF' }, fill: NAVY, align: { h: 'right', v: 'center' } });
  const bTop = { bottom: ['thin', LINE] };
  const sTxt = (zebra) => S({ font: { sz: 10 }, fill: zebra ? BG : null, align: { v: 'center', indent: 1 }, border: bTop });
  const sNum = (zebra) => S({ font: { sz: 10 }, fill: zebra ? BG : null, numFmt: '#,##0', align: { v: 'center' }, border: bTop });
  const sPct = (zebra) => S({ font: { sz: 10, color: MUTED }, fill: zebra ? BG : null, numFmt: '0.0%', align: { v: 'center' }, border: bTop });
  const sTot = S({ font: { b: 1, sz: 10 }, numFmt: '#,##0', border: { top: ['thin', NAVY] }, align: { v: 'center' } });
  const sTotT = S({ font: { b: 1, sz: 10 }, border: { top: ['thin', NAVY] }, align: { v: 'center', indent: 1 } });
  const sNota = S({ font: { i: 1, sz: 9, color: MUTED } });
  const SH = R.name;
  let r = 10;
  // Escribe una tabla: etiqueta en B:C (unidas) y valores en D, E, ...; devuelve filas de datos
  const tabla = (titulo, nota, encabezados, datos, opts = {}) => {
    banda(r, titulo, sSec, 26); r++;
    if (nota) { X.put(R, r, B, nota, sNota); r++; }
    const r0 = r;
    X.put(R, r, B, encabezados[0], sHead); X.put(R, r, B + 1, '', sHead); R.merges.push(`${X.ref(B, r)}:${X.ref(B + 1, r)}`);
    encabezados.slice(1).forEach((h, j) => X.put(R, r, B + 2 + j, h, sHeadN)); fila(r, 20); r++;
    datos.forEach((d, i) => {
      const z = i % 2 === 1;
      const lab = opts.color && opts.color(d[0]) ? S({ font: { b: 1, sz: 10, color: opts.color(d[0]) }, fill: opts.tint ? opts.tint(d[0]) : (z ? BG : null), align: { v: 'center', indent: 1 }, border: bTop }) : sTxt(z);
      X.put(R, r, B, d[0], lab); X.put(R, r, B + 1, '', lab); R.merges.push(`${X.ref(B, r)}:${X.ref(B + 1, r)}`);
      d.slice(1).forEach((v, j) => X.put(R, r, B + 2 + j, v, (opts.pctCol === j ? sPct : sNum)(z)));
      fila(r, 18); r++;
    });
    if (opts.total) { X.put(R, r, B, 'Total', sTotT); X.put(R, r, B + 1, '', sTotT); R.merges.push(`${X.ref(B, r)}:${X.ref(B + 1, r)}`); opts.total.forEach((v, j) => X.put(R, r, B + 2 + j, v, opts.pctCol === j ? S({ font: { b: 1, sz: 10 }, numFmt: '0.0%', border: { top: ['thin', NAVY] } }) : sTot)); r++; }
    if (opts.bar != null && datos.length) R.cf.push({ type: 'dataBar', ref: `${X.ref(B + 2 + opts.bar, r0 + 1)}:${X.ref(B + 2 + opts.bar, r0 + datos.length)}`, color: opts.barColor || '#7FB8D8' });
    return { r0: r0 + 1, r1: r0 + datos.length, n: datos.length };
  };
  const bloque = (inicio, chart) => { const alto = Math.max(r - inicio, 15); if (chart) { chart.at = [8, inicio, 13, inicio + alto]; R.charts.push(chart); } r = inicio + alto + 2; };
  const ORD = ['Producción', 'Pre-Producción', 'Desestimado', 'Atendido No Productivo', 'Sin estado'];
  const estados = [...porEstado].sort((a, b) => (ORD.indexOf(a[0]) + 1 || 99) - (ORD.indexOf(b[0]) + 1 || 99));

  // 1. Por estado + dona
  let ini = r;
  const t1 = tabla('Registros por estado', 'Cada solicitud cuenta una vez por equipo (MOTOR, BI…).', ['Estado', 'Registros', '% del total'], estados.map(([e, n]) => [e, n, pct(n)]), { pctCol: 1, color: (e) => EST[e] || NAVY, tint: (e) => TINT[e], total: [total, total ? 1 : 0], bar: 0, barColor: '#7FB8D8' });
  if (t1.n) bloque(ini, { type: 'doughnut', title: 'Distribución por estado', legend: 'r', series: [{ name: 'Registros', catRef: X.absRef(SH, B, t1.r0, B, t1.r1), valRef: X.absRef(SH, B + 2, t1.r0, B + 2, t1.r1), cats: estados.map((e) => e[0]), vals: estados.map((e) => e[1]), colors: estados.map((e) => EST[e[0]] || '#9AA6B2') }] });
  else bloque(ini, null);

  // 2. Pases a producción por mes (últimos 12 meses con datos)
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
  const pm = new Map(); rows.forEach((x) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(x.fecha_produccion || ''); if (m) { const k = `${m[3]}-${m[2].padStart(2, '0')}`; pm.set(k, (pm.get(k) || 0) + 1); } });
  if (pm.size) {
    let [y, mo] = [...pm.keys()].sort().pop().split('-').map(Number); const meses = [];
    for (let i = 0; i < 12; i++) { const k = `${y}-${String(mo).padStart(2, '0')}`; meses.unshift([`${MES[mo - 1]} ${y}`, pm.get(k) || 0]); mo -= 1; if (!mo) { mo = 12; y -= 1; } }
    ini = r;
    const t2 = tabla('Pases a producción por mes', 'Registros con fecha de producción, últimos 12 meses con datos.', ['Mes', 'Pases'], meses, { total: [meses.reduce((a, b) => a + b[1], 0)], bar: 0, barColor: '#00A36C' });
    bloque(ini, { type: 'col', title: 'Pases a producción por mes', gap: 45, series: [{ name: 'Pases', catRef: X.absRef(SH, B, t2.r0, B, t2.r1), valRef: X.absRef(SH, B + 2, t2.r0, B + 2, t2.r1), cats: meses.map((m) => m[0]), vals: meses.map((m) => m[1]), color: NAVY }] });
  }

  // 3. Por equipo y estado (barras apiladas)
  const eqs = new Map(); rows.forEach((x) => { const e = vacio(x.dirigido) ? 'Sin dato' : x.dirigido; const s = vacio(x.estado) ? 'Sin estado' : x.estado; if (!eqs.has(e)) eqs.set(e, new Map()); const m = eqs.get(e); m.set(s, (m.get(s) || 0) + 1); });
  const eqRows = [...eqs].map(([e, m]) => { const p = m.get('Producción') || 0, pp = m.get('Pre-Producción') || 0, t = [...m.values()].reduce((a, b) => a + b, 0); return [e, p, pp, t - p - pp, t]; }).sort((a, b) => b[4] - a[4]);
  if (eqRows.length) {
    ini = r;
    const t3 = tabla('Registros por equipo', null, ['Equipo', 'Producción', 'Pre-Prod.', 'Otros', 'Total'], eqRows, { total: [1, 2, 3, 4].map((j) => eqRows.reduce((a, b) => a + b[j], 0)), bar: 3, barColor: '#002849' });
    const cats = eqRows.map((e) => e[0]);
    bloque(ini, { type: 'bar', stacked: true, title: 'Registros por equipo y estado', gap: 50, series: [['Producción', 1, EST['Producción']], ['Pre-Producción', 2, EST['Pre-Producción']], ['Otros', 3, '#9FB4C6']].map(([n, j, c]) => ({ name: n, nameRef: X.absRef(SH, B + 1 + j, t3.r0 - 1, B + 1 + j, t3.r0 - 1).replace(/:.*$/, ''), catRef: X.absRef(SH, B, t3.r0, B, t3.r1), valRef: X.absRef(SH, B + 1 + j, t3.r0, B + 1 + j, t3.r1), cats, vals: eqRows.map((e) => e[j]), color: c })) });
  }

  // 4. Top 10 solicitantes
  const us = [...cuenta((x) => (vacio(x.usuario) ? null : x.usuario))].sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (us.length) {
    ini = r;
    const t4 = tabla('Top 10 solicitantes', null, ['Usuario', 'Registros', '% del total'], us.map(([u, n]) => [u, n, pct(n)]), { pctCol: 1, bar: 0, barColor: '#F2A600' });
    bloque(ini, { type: 'bar', title: 'Top 10 solicitantes', gap: 40, series: [{ name: 'Registros', catRef: X.absRef(SH, B, t4.r0, B, t4.r1), valRef: X.absRef(SH, B + 2, t4.r0, B + 2, t4.r1), cats: us.map((u) => u[0]), vals: us.map((u) => u[1]), color: '#F2A600' }] });
  }
  X.put(R, r, B, 'Reporte generado desde el dashboard Solicitudes – Balas de plata (pestaña Resumen ejecutivo), con los filtros indicados arriba.', sNota);

  // ---------- Hoja 2: Detalle (tabla de Excel con filtros) ----------
  const D = X.mkSheet('Detalle'); D.tab = DOT; D.zoom = 90;
  const nc = cols.length;
  D.widths = cols.map((c) => (window.bpWide && window.bpWide.has(c) ? 46 : /^fecha/.test(c) ? 14 : c === 'id_solicitud' ? 12 : Math.max(12, Math.min(28, String(heads[c] || c).length + 4))));
  const dT = S({ font: { b: 1, sz: 16, color: '#FFFFFF' }, fill: NAVY, align: { v: 'center', indent: 1 } });
  const dS = S({ font: { sz: 9, color: '#A9DCF5' }, fill: NAVY, align: { v: 'center', indent: 1 } });
  const titulo = (rr, txt, s, h) => { for (let c = 0; c < Math.max(nc, 1); c++) X.put(D, rr, c, c ? '' : txt, s); if (nc > 1) D.merges.push(`${X.ref(0, rr)}:${X.ref(nc - 1, rr)}`); D.heights[rr] = h; };
  titulo(0, /detalle/i.test(nombre) ? nombre : `${nombre} – detalle`, dT, 32);
  titulo(1, `${window.bpFmt ? window.bpFmt(total) : total} registros · Generado el ${fecha} · Usa las flechas del encabezado para filtrar u ordenar`, dS, 20);
  const HR = 3;
  const usados = new Set();
  const nombres = cols.map((c) => { let n = String(heads[c] || c).trim() || c, k = n, i = 2; while (usados.has(k.toLowerCase())) k = `${n} ${i++}`; usados.add(k.toLowerCase()); return k; });
  const hS = S({ font: { b: 1, sz: 10, color: '#FFFFFF' }, fill: NAVY, align: { v: 'center', wrap: 1 } });
  nombres.forEach((n, c) => X.put(D, HR, c, n, hS)); D.heights[HR] = 30;
  const cT = S({ font: { sz: 10 }, align: { v: 'top' } }), cW = S({ font: { sz: 10 }, align: { v: 'top', wrap: 1 } });
  const cF = S({ font: { sz: 10 }, numFmt: 'dd/mm/yyyy', align: { h: 'center', v: 'top' } }), cId = S({ font: { b: 1, sz: 10, color: '#0071CE' }, align: { v: 'top' } });
  const lista = rows.length ? rows : [{}];
  lista.forEach((x, i) => cols.forEach((c, j) => {
    const v = x[c] == null ? '' : x[c];
    if (/^fecha/.test(c)) { const s = X.serial(v); if (s != null) { X.put(D, HR + 1 + i, j, s, cF); return; } }
    X.put(D, HR + 1 + i, j, v, c === 'id_solicitud' ? cId : window.bpWide && window.bpWide.has(c) ? cW : cT);
  }));
  const lastRow = HR + lista.length;
  if (nc) {
    D.table = { name: 'Solicitudes', ref: `${X.ref(0, HR)}:${X.ref(nc - 1, lastRow)}`, cols: nombres, style: 'TableStyleLight9' };
    D.freeze = { row: HR + 1, col: cols.includes('id_solicitud') ? 1 : 0 };
    const ie = cols.indexOf('estado');
    if (ie >= 0) Object.keys(EST).forEach((e) => D.cf.push({ type: 'equal', ref: `${X.ref(ie, HR + 1)}:${X.ref(ie, lastRow)}`, text: e, dxf: st.dxf({ color: EST[e], b: 1, fill: TINT[e] }) }));
  }
  // ---------- Hoja 3: Tareas (hijas de cada solicitud, de la hoja Tareas) ----------
  // Solo se descarga el cuadro de la pestaña en la que está el usuario
  const libros = src.modo === 'resumen' ? [R] : src.modo === 'tareas' ? [] : [D];
  const tdat = typeof dash !== 'undefined' ? dash.data('tareas_sol') : null;
  if (src.modo === 'todo' && tdat && tdat.status === 'ok' && tdat.data) {
    // Cada tarea pertenece a una sola fila (solicitud + equipo), así no se repite
    const lst = [];
    const pf = tdat.data.porFila || {};
    rows.forEach((x) => { const g = pf[x.fila]; if (g) g.items.forEach((t) => lst.push(['Con SOL', String(x.id_solicitud || '').trim(), t])); });
    (tdat.data.sinSol || []).forEach((t) => lst.push(['Tareas sin SOL', /^-*$/.test(String(t.solicitud || '').trim()) ? '' : String(t.solicitud).trim(), t]));
    const TK = X.mkSheet('Tareas'); TK.tab = '#00A36C'; TK.zoom = 90;
    const tc = ['Grupo', 'Solicitud', 'Equipo', 'Nombre de la solicitud', 'Tarea', 'Estado', 'Fecha fin', 'Responsable', 'Comentarios', 'Observación'];
    TK.widths = [16, 12, 12, 42, 46, 14, 13, 16, 60, 40];
    const tit = (rr, txt, s, h) => { tc.forEach((_, c) => X.put(TK, rr, c, c ? '' : txt, s)); TK.merges.push(`${X.ref(0, rr)}:${X.ref(tc.length - 1, rr)}`); TK.heights[rr] = h; };
    const pendN = lst.filter((x) => x[2].pend).length;
    tit(0, 'Tareas por solicitud', dT, 32);
    tit(1, `${lst.length} tareas · ${pendN} pendientes · Cada tarea va en la fila de su solicitud y equipo (hoja Tareas). Las que aún no tienen número van como “Tareas sin SOL”.`, dS, 20);
    tc.forEach((h, c) => X.put(TK, HR, c, h, hS)); TK.heights[HR] = 24;
    const gS = S({ font: { b: 1, sz: 10, color: '#8A5A00' }, fill: '#FDF1D6', align: { v: 'top' } });
    const lt = lst.length ? lst : [['', '', {}]];
    lt.forEach(([g, s, t], i) => {
      const rr = HR + 1 + i;
      X.put(TK, rr, 0, g, g === 'Tareas sin SOL' ? gS : cT);
      X.put(TK, rr, 1, s && /^\d+$/.test(s) ? Number(s) : s, cId);
      X.put(TK, rr, 2, t.equipo || (t.tarea ? 'Sin equipo' : ''), cT);
      X.put(TK, rr, 3, t.nombre_solicitud || '', cW);
      X.put(TK, rr, 4, t.tarea || '', cW);
      X.put(TK, rr, 5, t.estado_tarea_solicitud || '', cT);
      const fs = X.serial(t.fecha_fin_tarea); X.put(TK, rr, 6, fs != null ? fs : (t.fecha_fin_tarea || ''), fs != null ? cF : cT);
      X.put(TK, rr, 7, t.Responsable || '', cT);
      X.put(TK, rr, 8, t.Comentarios || '', cW);
      X.put(TK, rr, 9, t.aviso || '', cW);
    });
    const ultima = HR + lt.length;
    TK.table = { name: 'TablaTareas', ref: `${X.ref(0, HR)}:${X.ref(tc.length - 1, ultima)}`, cols: tc, style: 'TableStyleLight9' };
    TK.freeze = { row: HR + 1, col: 0 };
    [['Concluido', '#00A36C', '#E3F5EC'], ['Pendiente', '#8A5A00', '#FDF1D6']].forEach(([e, c, f]) => TK.cf.push({ type: 'equal', ref: `${X.ref(5, HR + 1)}:${X.ref(5, ultima)}`, text: e, dxf: st.dxf({ color: c, b: 1, fill: f }) }));
    libros.push(TK);
  }
  // ---------- Pestaña Tareas Solicitudes: todas las columnas de la hoja Tareas ----------
  if (src.modo === 'tareas') {
    const TK = X.mkSheet('Tareas Solicitudes'); TK.tab = '#00A36C'; TK.zoom = 90;
    const tn = cols.length, ancho = (c) => /nombre|^tarea$|Comentarios/.test(c);
    TK.widths = cols.map((c) => (ancho(c) ? 46 : /fecha/i.test(c) ? 13 : c === 'solicitud' ? 15 : /^id_/.test(c) ? 15 : Math.max(12, Math.min(24, String(heads[c] || c).length + 4))));
    const tit = (rr, txt, s, h) => { cols.forEach((_, c) => X.put(TK, rr, c, c ? '' : txt, s)); if (tn > 1) TK.merges.push(`${X.ref(0, rr)}:${X.ref(tn - 1, rr)}`); TK.heights[rr] = h; };
    const esPend = (t) => !/conclu/i.test(t.estado_tarea_solicitud || '') && !/^s[ií]$/i.test(t.flag_eliminado || '');
    const fx = src.filtros || [];
    tit(0, nombre, dT, 32);
    tit(1, `${rows.length} tareas · ${rows.filter(esPend).length} pendientes · Generado el ${fecha} · ${fx.length ? 'Filtros: ' + fx.join(' · ') : 'Sin filtros'}`, dS, 20);
    const thn = cols.map((c) => String(heads[c] || c));
    thn.forEach((h, j) => X.put(TK, HR, j, h, hS)); TK.heights[HR] = 24;
    const gS = S({ font: { b: 1, sz: 10, color: '#8A5A00' }, fill: '#FDF1D6', align: { v: 'top' } });
    const lt = rows.length ? rows : [{}];
    lt.forEach((t, i) => cols.forEach((c, j) => {
      const rr = HR + 1 + i, v = t[c] == null ? '' : String(t[c]).trim();
      if (c === 'solicitud') { if (!rows.length) X.put(TK, rr, j, '', cT); else if (vacio(v)) X.put(TK, rr, j, 'Tareas sin SOL', gS); else X.put(TK, rr, j, /^\d+$/.test(v) ? Number(v) : v, cId); return; }
      if (/fecha/i.test(c)) { const fs = X.serial(v); X.put(TK, rr, j, fs != null ? fs : v, fs != null ? cF : cT); return; }
      X.put(TK, rr, j, v, ancho(c) ? cW : cT);
    }));
    const ultima = HR + lt.length;
    if (tn) {
      TK.table = { name: 'TablaTareas', ref: `${X.ref(0, HR)}:${X.ref(tn - 1, ultima)}`, cols: thn, style: 'TableStyleLight9' };
      TK.freeze = { row: HR + 1, col: 0 };
      const ie = cols.indexOf('estado_tarea_solicitud');
      if (ie >= 0) [['Concluido', '#00A36C', '#E3F5EC'], ['Pendiente', '#8A5A00', '#FDF1D6']].forEach(([e, c, f]) => TK.cf.push({ type: 'equal', ref: `${X.ref(ie, HR + 1)}:${X.ref(ie, ultima)}`, text: e, dxf: st.dxf({ color: c, b: 1, fill: f }) }));
    }
    libros.push(TK);
  }
  return X.workbook(libros, st, { title: nombre });
};
  return { bpLibro: window.bpLibro, bpLibroResumen: window.bpLibroResumen };
}
