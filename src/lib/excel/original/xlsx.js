// Copia literal de xlsx.js de la web original (efectibank-reporteria-excel-v2).
// No editar a mano: solo cambia la primera línea, de window.bpXlsx a export.

// ===== Generador de Excel (.xlsx) con estilos, tablas con filtro, formato condicional y gráficos =====
export const bpXlsx = (() => {
  const enc = new TextEncoder();
  const T = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc32 = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const zip = (files) => {
    const parts = [], central = []; let off = 0;
    for (const f of files) {
      const nm = enc.encode(f.name), d = enc.encode(f.text), crc = crc32(d);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(lh.buffer), nm, d);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), nm);
      off += 30 + nm.length + d.length;
    }
    const size = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)]);
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const ref = (c, r) => colName(c) + (r + 1);
  const absRef = (sheet, c1, r1, c2, r2) => `'${sheet.replace(/'/g, "''")}'!$${colName(c1)}$${r1 + 1}:$${colName(c2)}$${r2 + 1}`;
  const serial = (v) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v || ''); return m ? (Date.UTC(+m[3], +m[2] - 1, +m[1]) - Date.UTC(1899, 11, 30)) / 86400000 : null; };
  const argb = (h) => 'FF' + String(h).replace('#', '').toUpperCase();

  // ---- Estilos con registro y deduplicación ----
  const mkStyles = () => {
    const fonts = ['<font><sz val="10"/><color rgb="FF002849"/><name val="Calibri"/><family val="2"/></font>'];
    const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    const numFmts = []; const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    const dxfs = []; const memo = new Map();
    const idx = (arr, x) => { let i = arr.indexOf(x); if (i < 0) { arr.push(x); i = arr.length - 1; } return i; };
    const fmtId = (code) => { const b = { '0': 1, '#,##0': 3, '0%': 9 }[code]; if (b) return b; let i = numFmts.findIndex((f) => f.code === code); if (i < 0) { numFmts.push({ code, id: 164 + numFmts.length }); i = numFmts.length - 1; } return numFmts[i].id; };
    const s = (o = {}) => {
      const key = JSON.stringify(o); if (memo.has(key)) return memo.get(key);
      const f = o.font || {};
      const font = `<font>${f.b ? '<b/>' : ''}${f.i ? '<i/>' : ''}${f.u ? '<u/>' : ''}<sz val="${f.sz || 10}"/><color rgb="${argb(f.color || '#002849')}"/><name val="Calibri"/><family val="2"/></font>`;
      const fontId = idx(fonts, font);
      const fillId = o.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(o.fill)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      let borderId = 0;
      if (o.border) { const b = o.border, side = (n) => (b[n] ? `<${n} style="${b[n][0]}"><color rgb="${argb(b[n][1])}"/></${n}>` : `<${n}/>`); borderId = idx(borders, `<border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border>`); }
      const nf = o.numFmt ? fmtId(o.numFmt) : 0;
      const a = o.align || {};
      const al = (a.h || a.v || a.wrap || a.indent) ? `<alignment${a.h ? ` horizontal="${a.h}"` : ''}${a.v ? ` vertical="${a.v}"` : ''}${a.wrap ? ' wrapText="1"' : ''}${a.indent ? ` indent="${a.indent}"` : ''}/>` : '';
      xfs.push(`<xf numFmtId="${nf}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyFont="1"${o.fill ? ' applyFill="1"' : ''}${o.border ? ' applyBorder="1"' : ''}${nf ? ' applyNumberFormat="1"' : ''}${al ? ' applyAlignment="1"' : ''}>${al}</xf>`);
      memo.set(key, xfs.length - 1); return xfs.length - 1;
    };
    const dxf = (o) => { dxfs.push(`<dxf>${o.color ? `<font>${o.b ? '<b/>' : ''}<color rgb="${argb(o.color)}"/></font>` : ''}${o.fill ? `<fill><patternFill patternType="solid"><fgColor rgb="${argb(o.fill)}"/><bgColor rgb="${argb(o.fill)}"/></patternFill></fill>` : ''}</dxf>`); return dxfs.length - 1; };
    const xml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.map((f) => `<numFmt numFmtId="${f.id}" formatCode="${esc(f.code)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="${dxfs.length}">${dxfs.join('')}</dxfs><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>`;
    return { s, dxf, xml };
  };

  // ---- Hoja ----
  // cells: Map "r,c" -> {v, s}; rows heights; merges; widths; freeze {row,col}; table; cf; charts
  const mkSheet = (name) => ({ name, cells: new Map(), heights: {}, merges: [], widths: [], freeze: null, table: null, cf: [], charts: [], tab: null });
  const put = (sh, r, c, v, s) => { sh.cells.set(`${r},${c}`, { v, s }); };
  let SST = null;
  const sIdx = (t) => { const k = String(t); if (!SST.map.has(k)) { SST.map.set(k, SST.list.length); SST.list.push(k); } SST.count++; return SST.map.get(k); };
  const cellXml = (r, c, x) => {
    const R = ref(c, r);
    if (!x || x.v === '' || x.v == null) return x && x.s ? `<c r="${R}" s="${x.s}"/>` : '';
    if (typeof x.v === 'number' && isFinite(x.v)) return `<c r="${R}" s="${x.s || 0}"><v>${x.v}</v></c>`;
    if (typeof x.v === 'object' && x.v.f) return `<c r="${R}" s="${x.s || 0}"${x.v.t === 'str' ? ' t="str"' : ''}><f>${esc(x.v.f)}</f>${x.v.cache != null ? `<v>${esc(x.v.cache)}</v>` : ''}</c>`;
    return `<c r="${R}" s="${x.s || 0}" t="s"><v>${sIdx(x.v)}</v></c>`;
  };
  const sheetXml = (sh, rels) => {
    let maxR = 0; const byRow = new Map();
    for (const [k, x] of sh.cells) { const [r, c] = k.split(',').map(Number); maxR = Math.max(maxR, r); if (!byRow.has(r)) byRow.set(r, []); byRow.get(r).push([c, x]); }
    Object.keys(sh.heights).forEach((r) => { if (!byRow.has(+r)) byRow.set(+r, []); });
    const rowsXml = [...byRow.keys()].sort((a, b) => a - b).map((r) => {
      const cs = byRow.get(r).sort((a, b) => a[0] - b[0]).map(([c, x]) => cellXml(r, c, x)).join('');
      const h = sh.heights[r];
      return `<row r="${r + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cs}</row>`;
    }).join('');
    const cols = sh.widths.length ? `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${sh.hiddenCols && sh.hiddenCols.has(i) ? ' hidden="1"' : ''}/>`).join('')}</cols>` : '';
    const fz = sh.freeze ? `<pane${sh.freeze.col ? ` xSplit="${sh.freeze.col}"` : ''} ySplit="${sh.freeze.row}" topLeftCell="${ref(sh.freeze.col || 0, sh.freeze.row)}" activePane="${sh.freeze.col ? 'bottomRight' : 'bottomLeft'}" state="frozen"/><selection pane="${sh.freeze.col ? 'bottomRight' : 'bottomLeft'}"/>` : '';
    const merges = sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    let prio = 1;
    const cf = sh.cf.map((c) => {
      if (c.type === 'dataBar') return `<conditionalFormatting sqref="${c.ref}"><cfRule type="dataBar" priority="${prio++}"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="${argb(c.color)}"/></dataBar></cfRule></conditionalFormatting>`;
      if (c.type === 'equal') return `<conditionalFormatting sqref="${c.ref}"><cfRule type="cellIs" dxfId="${c.dxf}" priority="${prio++}" operator="equal"><formula>"${esc(c.text)}"</formula></cfRule></conditionalFormatting>`;
      return '';
    }).join('');
    // Listas desplegables y enlaces dentro del libro
    const dv = sh.dv && sh.dv.length ? `<dataValidations count="${sh.dv.length}">${sh.dv.map((d) => `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1"${d.prompt ? ` promptTitle="${esc(d.title || '')}" prompt="${esc(d.prompt)}"` : ''} sqref="${d.ref}"><formula1>${esc(d.list)}</formula1></dataValidation>`).join('')}</dataValidations>` : '';
    const links = sh.links && sh.links.length ? `<hyperlinks>${sh.links.map((l) => `<hyperlink ref="${l.ref}" location="${esc(l.loc)}" display="${esc(l.display || '')}"/>`).join('')}</hyperlinks>` : '';
    const drawing = rels.drawing ? `<drawing r:id="${rels.drawing}"/>` : '';
    const tablePart = rels.table ? `<tableParts count="1"><tablePart r:id="${rels.table}"/></tableParts>` : '';
    const tab = sh.tab ? `<sheetPr><tabColor rgb="${argb(sh.tab)}"/></sheetPr>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${tab}<dimension ref="A1:${ref(Math.max(0, sh.widths.length - 1), maxR)}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"${sh.zoom ? ` zoomScale="${sh.zoom}"` : ''}>${fz}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rowsXml}</sheetData>${merges}${cf}${dv}${links}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>${drawing}${tablePart}</worksheet>`;
  };

  // ---- Gráficos ----
  const txPr = (sz, color, b) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}" b="${b ? 1 : 0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:defRPr></a:pPr><a:endParaRPr lang="es-PE"/></a:p></c:txPr>`;
  const titleXml = (t) => `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"><a:solidFill><a:srgbClr val="002849"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="es-PE" sz="1200" b="1"><a:solidFill><a:srgbClr val="002849"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${esc(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
  const strCache = (vals) => `<c:strCache><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(v)}</c:v></c:pt>`).join('')}</c:strCache>`;
  const numCache = (vals) => `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache>`;
  const fill = (hex) => `<c:spPr><a:solidFill><a:srgbClr val="${hex.replace('#', '')}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>`;
  const ser = (s, i, extra = '') => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx>${s.nameRef ? `<c:strRef><c:f>${s.nameRef}</c:f>${strCache([s.name])}</c:strRef>` : `<c:v>${esc(s.name)}</c:v>`}</c:tx>${s.color ? fill(s.color) : ''}${extra}<c:cat><c:strRef><c:f>${s.catRef}</c:f>${strCache(s.cats)}</c:strRef></c:cat><c:val><c:numRef><c:f>${s.valRef}</c:f>${numCache(s.vals)}</c:numRef></c:val></c:ser>`;
  const dLbls = (pos, color = '002849', show = { val: 1 }) => `<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(900, color, 1)}${pos ? `<c:dLblPos val="${pos}"/>` : ''}<c:showLegendKey val="0"/><c:showVal val="${show.val ? 1 : 0}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${show.pct ? 1 : 0}"/><c:showBubbleSize val="0"/></c:dLbls>`;
  const axes = (barDir) => {
    const cat = `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="${barDir === 'bar' ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${barDir === 'bar' ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="DBE3EA"/></a:solidFill></a:ln></c:spPr>${txPr(900, '4C6980')}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`;
    const val = `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="1"/><c:axPos val="${barDir === 'bar' ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="EEF2F5"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111"/><c:crosses val="${barDir === 'bar' ? 'autoZero' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
    return cat + val;
  };
  const legend = (pos) => `<c:legend><c:legendPos val="${pos}"/><c:overlay val="0"/>${txPr(900, '4C6980')}</c:legend>`;
  const chartXml = (ch) => {
    let plot = '';
    if (ch.type === 'doughnut' || ch.type === 'pie') {
      const s = ch.series[0];
      const pts = s.colors.map((c, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="${c.replace('#', '')}"/></a:solidFill><a:ln w="19050"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt>`).join('');
      const tag = ch.type === 'pie' ? 'pieChart' : 'doughnutChart';
      plot = `<c:${tag}><c:varyColors val="1"/>${ser({ ...s, color: null }, 0, pts + dLbls(ch.type === 'pie' ? 'bestFit' : null, 'FFFFFF', { pct: 1 }))}<c:firstSliceAng val="0"/>${ch.type === 'doughnut' ? '<c:holeSize val="58"/>' : ''}</c:${tag}>`;
    } else {
      const dir = ch.type === 'bar' ? 'bar' : 'col';
      const grouping = ch.stacked ? 'stacked' : 'clustered';
      const ss = ch.series.map((s, i) => ser(s, i, ch.labels !== false ? dLbls(ch.stacked ? 'ctr' : 'outEnd', ch.stacked ? 'FFFFFF' : '002849') : '')).join('');
      plot = `<c:barChart><c:barDir val="${dir}"/><c:grouping val="${grouping}"/><c:varyColors val="0"/>${ss}<c:gapWidth val="${ch.gap || 60}"/>${ch.stacked ? '<c:overlap val="100"/>' : ''}<c:axId val="111"/><c:axId val="222"/></c:barChart>${axes(dir === 'bar' ? 'bar' : 'col')}`;
    }
    const showLegend = ch.legend || (ch.series.length > 1 ? 'b' : null);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:date1904 val="0"/><c:lang val="es-PE"/><c:roundedCorners val="0"/><c:chart>${titleXml(ch.title)}<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>${showLegend ? legend(showLegend) : ''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="DBE3EA"/></a:solidFill></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr><a:latin typeface="Calibri"/></a:defRPr></a:pPr><a:endParaRPr lang="es-PE"/></a:p></c:txPr></c:chartSpace>`;
  };
  const drawingXml = (charts, base) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${charts.map((ch, i) => `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${ch.at[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${ch.at[2]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at[3]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${base + i + 2}" name="Gráfico ${base + i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')}</xdr:wsDr>`;
  const tableXml = (t, id) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${t.name}" displayName="${t.name}" ref="${t.ref}" totalsRowShown="0"><autoFilter ref="${t.ref}"/><tableColumns count="${t.cols.length}">${t.cols.map((c, i) => `<tableColumn id="${i + 1}" name="${esc(c)}"/>`).join('')}</tableColumns><tableStyleInfo name="${t.style || 'TableStyleLight1'}" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`;
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels = (list) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map((r) => `<Relationship Id="${r.id}" Type="${REL}/${r.type}" Target="${r.target}"/>`).join('')}</Relationships>`;

  const workbook = (sheets, styles, props = {}) => {
    const files = [], ct = [];
    SST = { map: new Map(), list: [], count: 0 };
    let chartN = 0, drawN = 0, tableN = 0;
    sheets.forEach((sh, i) => {
      const n = i + 1, rl = [], r = {};
      if (sh.charts.length) {
        drawN++; r.drawing = `rId${rl.length + 1}`; rl.push({ id: r.drawing, type: 'drawing', target: `../drawings/drawing${drawN}.xml` });
        const base = chartN;
        files.push({ name: `xl/drawings/drawing${drawN}.xml`, text: drawingXml(sh.charts, base) });
        ct.push(`<Override PartName="/xl/drawings/drawing${drawN}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
        const drl = sh.charts.map((ch, j) => { chartN++; files.push({ name: `xl/charts/chart${chartN}.xml`, text: chartXml(ch) }); ct.push(`<Override PartName="/xl/charts/chart${chartN}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`); return { id: `rId${j + 1}`, type: 'chart', target: `../charts/chart${chartN}.xml` }; });
        files.push({ name: `xl/drawings/_rels/drawing${drawN}.xml.rels`, text: rels(drl) });
      }
      if (sh.table) {
        tableN++; r.table = `rId${rl.length + 1}`; rl.push({ id: r.table, type: 'table', target: `../tables/table${tableN}.xml` });
        files.push({ name: `xl/tables/table${tableN}.xml`, text: tableXml(sh.table, tableN) });
        ct.push(`<Override PartName="/xl/tables/table${tableN}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>`);
      }
      files.push({ name: `xl/worksheets/sheet${n}.xml`, text: sheetXml(sh, r) });
      if (rl.length) files.push({ name: `xl/worksheets/_rels/sheet${n}.xml.rels`, text: rels(rl) });
      ct.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    });
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    files.unshift(
      { name: '[Content_Types].xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${ct.join('')}</Types>` },
      { name: '_rels/.rels', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>` },
      { name: 'docProps/core.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(props.title || 'Reporte')}</dc:title><dc:creator>Efectibank – Riesgos</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>` },
      { name: 'docProps/app.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>` },
      { name: 'xl/workbook.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', text: rels([...sheets.map((s, i) => ({ id: `rId${i + 1}`, type: 'worksheet', target: `worksheets/sheet${i + 1}.xml` })), { id: `rId${sheets.length + 1}`, type: 'styles', target: 'styles.xml' }, { id: `rId${sheets.length + 2}`, type: 'sharedStrings', target: 'sharedStrings.xml' }]) },
      { name: 'xl/styles.xml', text: styles.xml() },
      { name: 'xl/sharedStrings.xml', text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${SST.count}" uniqueCount="${SST.list.length}">${SST.list.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>` },
    );
    return zip(files);
  };
  return { mkStyles, mkSheet, put, workbook, serial, colName, ref, absRef };
})();
