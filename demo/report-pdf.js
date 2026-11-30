/* Generador de PDF mínimo (sin dependencias) para el informe del turno.
   Escribe un PDF 1.4 con fuentes Type1 (Helvetica / Helvetica-Bold) y WinAnsi. */
(function (global) {
  'use strict';

  const PW = 595.28, PH = 841.89, M = 42, CW = PW - M * 2;

  const INK = [16, 34, 48], MUT = [108, 128, 143];
  const BRONZE = [154, 116, 26];
  const SOFT = [244, 248, 251], LINE = [223, 232, 239], WHITE = [255, 255, 255];
  const RED = [196, 32, 84], AMB = [172, 120, 12], GRN = [18, 138, 98];

  /* paleta de marca (encabezado) */
  const BLACK = [10, 10, 12], GOLD = [201, 162, 39], GOLD_SOFT = [212, 188, 128];
  const ORANGE = [240, 138, 36], BLUE = [30, 118, 188], SILVER = [231, 232, 235];
  const GRAPH = [148, 158, 170];

  const SEV = { critical: ['CRÍTICA', RED], medium: ['MEDIA', AMB], low: ['BAJA', GRN] };
  const ST = { new: 'NUEVO', review: 'REVISIÓN', closed: 'CERRADO' };

  const num = n => (Math.round(n * 100) / 100).toString();
  const rgb = c => `${(c[0] / 255).toFixed(3)} ${(c[1] / 255).toFixed(3)} ${(c[2] / 255).toFixed(3)}`;
  const esc = s => String(s).replace(/[\\()]/g, c => '\\' + c);
  const clean = s => String(s == null ? '' : s).replace(/[^\x00-\xFF]/g, '?');
  const soft = s => String(s == null ? '' : s)
    .replace(/[—–]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...')
    .replace(/\s+/g, ' ').trim();

  let mctx = null;
  function measure(str, size, bold, italic) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = (italic ? 'italic ' : '') + (bold ? '700 ' : '400 ') + size + 'px Helvetica, Arial, sans-serif';
    return mctx.measureText(str).width;
  }
  function widthOf(str, size, o) {
    o = o || {};
    const t = soft(str);
    return measure(t, size, o.bold, o.italic) + (o.track ? t.length * o.track : 0);
  }
  function clipText(str, maxW, size, bold) {    let s = String(str);
    if (measure(s, size, bold) <= maxW) return s;
    while (s.length > 1 && measure(s + '...', size, bold) > maxW) s = s.slice(0, -1);
    return s + '...';
  }

  /* constructor de trazos en notación postfija de PDF */
  function pen() {
    const parts = [];
    const num6 = a => a.map(num).join(' ');
    return {
      m(x, y) { parts.push(num(x) + ' ' + num(y) + ' m'); return this; },
      l(x, y) { parts.push(num(x) + ' ' + num(y) + ' l'); return this; },
      c(x1, y1, x2, y2, x3, y3) { parts.push(num6([x1, y1, x2, y2, x3, y3]) + ' c'); return this; },
      h() { parts.push('h'); return this; },
      re(x, y, w, h) { parts.push(num6([x, y, w, h]) + ' re'); return this; },
      str() { return parts.join(' '); }
    };
  }

  function makeDoc(data) {
    const pages = [];
    const images = [];
    let ops = null;

    const api = {
      page() {
        ops = [];
        pages.push(ops);
        api.tbox(0, 0, PW, PH, WHITE);
      },
      tbox(x, top, w, h, c) {
        ops.push(`${rgb(c)} rg ${num(x)} ${num(PH - top - h)} ${num(w)} ${num(h)} re f`);
      },
      tframe(x, top, w, h, c, lw) {
        ops.push(`${rgb(c)} RG ${num(lw || 0.6)} w ${num(x)} ${num(PH - top - h)} ${num(w)} ${num(h)} re S`);
      },
      tline(x1, t1, x2, t2, c, lw) {
        ops.push(`${rgb(c)} RG ${num(lw || 0.6)} w ${num(x1)} ${num(PH - t1)} m ${num(x2)} ${num(PH - t2)} l S`);
      },
      ttxt(x, top, size, c, str, o) {
        o = o || {};
        const font = o.italic ? 'F3' : o.bold ? 'F2' : 'F1';
        ops.push(`BT ${rgb(c)} rg /${font} ${num(size)} Tf ${num(o.track || 0)} Tc ${num(x)} ${num(PH - top)} Td (${esc(soft(str))}) Tj ET`);
      },
      ttxtRight(xr, top, size, c, str, o) {
        api.ttxt(xr - widthOf(str, size, o), top, size, c, str, o);
      },
      ttxtCenter(xc, top, size, c, str, o) {
        api.ttxt(xc - widthOf(str, size, o) / 2, top, size, c, str, o);
      },
      /* dibujo vectorial: coordenadas con origen arriba (igual que el layout) */
      path(cmds, color, lw, fill) {
        const paint = fill ? `${rgb(color)} rg f` : `${rgb(color)} RG ${num(lw || 1)} w S`;
        ops.push(`${cmds} ${paint}`);
      },
      circle(cx, top, r, color, lw, fill) {
        const k = 0.5523 * r, y = PH - top;
        const p = pen()
          .m(cx - r, y)
          .c(cx - r, y + k, cx - k, y + r, cx, y + r)
          .c(cx + k, y + r, cx + r, y + k, cx + r, y)
          .c(cx + r, y - k, cx + k, y - r, cx, y - r)
          .c(cx - k, y - r, cx - r, y - k, cx - r, y)
          .h();
        api.path(p.str(), color, lw, fill);
      },
      arc(cx, top, r, a0, a1, color, lw) {
        const y0 = PH - top, rad = Math.PI / 180;
        const seg = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90));
        const d = (a1 - a0) / seg;
        let a = a0;
        let px = cx + r * Math.cos(a * rad), py = y0 + r * Math.sin(a * rad);
        const p = pen().m(px, py);
        for (let i = 0; i < seg; i++) {
          const b = a + d;
          const k = (4 / 3) * Math.tan((b - a) * rad / 4) * r;
          const x1 = px - k * Math.sin(a * rad), y1 = py + k * Math.cos(a * rad);
          const nx = cx + r * Math.cos(b * rad), ny = y0 + r * Math.sin(b * rad);
          const x2 = nx + k * Math.sin(b * rad), y2 = ny - k * Math.cos(b * rad);
          p.c(x1, y1, x2, y2, nx, ny);
          a = b; px = nx; py = ny;
        }
        api.path(p.str(), color, lw);
      },
      ty(t) { return PH - t; },
      /* imagen JPEG (DCTDecode) desde window.BRAND_LOGOS */
      image(key, x, top, w, h) {
        const src = (global.BRAND_LOGOS || {})[key];
        if (!src || !src.b64) return false;
        let rec = images.find(r => r.key === key);
        if (!rec) {
          rec = { key: key, w: src.w, h: src.h, bytes: atob(src.b64), name: 'Im' + (images.length + 1) };
          images.push(rec);
        }
        ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(PH - top - h)} cm /${rec.name} Do Q`);
        return true;
      },
      ensure(top, h) {
        if (top + h <= PH - 62) return top;
        const n = pages.length + 1;
        api.page();
        api.tbox(0, 0, PW, 44, BLACK);
        api.tbox(0, 44, PW, 2, GOLD);
        api.ttxt(M, 19, 7.4, GOLD_SOFT, 'ALTIPAL  ·  SISTEMA DE SEGURIDAD CCTV', { bold: true, track: 1.6 });
        api.ttxt(M, 32, 6.6, GRAPH, 'Informe operativo del turno · continuación (página ' + n + ')');
        api.ttxtRight(PW - M, 28, 6.6, GRAPH, data.ref);
        return 62;
      },
      eachPage(fn) { pages.forEach((p, i) => { const prev = ops; ops = p; fn(i, pages.length); ops = prev; }); },
      output() {
        const objs = [];
        const reserve = () => { objs.push(''); return objs.length; };
        const put = body => { objs.push(body); return objs.length; };

        const catN = reserve();
        const pagesN = reserve();
        const f1 = put('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
        const f2 = put('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
        const f3 = put('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>');
        const infoN = put('<< /Producer (DSS Pro HMI) /Title (' + esc(soft(data.title)) + ') /Creator (DSS Pro) >>');

        const xres = images.map(img => {
          const n = put('<< /Type /XObject /Subtype /Image /Width ' + img.w + ' /Height ' + img.h +
            ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.bytes.length + ' >>\nstream\n' +
            img.bytes + '\nendstream');
          return '/' + img.name + ' ' + n + ' 0 R';
        });

        const pageNums = [];
        pages.forEach(p => {
          const pageN = reserve();
          const content = clean(p.join('\n'));
          const contentN = put('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
          objs[pageN - 1] = '<< /Type /Page /Parent ' + pagesN + ' 0 R /MediaBox [0 0 ' + num(PW) + ' ' + num(PH) + ']' +
            ' /Resources << /Font << /F1 ' + f1 + ' 0 R /F2 ' + f2 + ' 0 R /F3 ' + f3 + ' 0 R >>' +
            (xres.length ? ' /XObject << ' + xres.join(' ') + ' >>' : '') + ' >>' +
            ' /Contents ' + contentN + ' 0 R >>';
          pageNums.push(pageN);
        });
        objs[catN - 1] = '<< /Type /Catalog /Pages ' + pagesN + ' 0 R >>';
        objs[pagesN - 1] = '<< /Type /Pages /Kids [' + pageNums.map(n => n + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>';

        let file = '%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n';
        const xref = [];
        let off = file.length;
        for (let n = 1; n <= objs.length; n++) {
          const body = clean(objs[n - 1]);
          xref[n] = off;
          const chunk = n + ' 0 obj\n' + body + '\nendobj\n';
          file += chunk;
          off += chunk.length;
        }
        const start = off;
        file += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
        for (let n = 1; n <= objs.length; n++) file += String(xref[n]).padStart(10, '0') + ' 00000 n \n';
        file += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + catN + ' 0 R /Info ' + infoN + ' 0 R >>\nstartxref\n' + start + '\n%%EOF\n';

        const bytes = new Uint8Array(file.length);
        for (let i = 0; i < file.length; i++) bytes[i] = file.charCodeAt(i) & 0xff;
        return new Blob([bytes], { type: 'application/pdf' });
      }
    };
    return api;
  }

  /* ---------- bloques de composición ---------- */
  const BAND_H = 204;

  function brandHeader(d) {
    d.tbox(0, 0, PW, BAND_H, BLACK);
    d.tbox(0, BAND_H, PW, 2.6, GOLD);
    // brillo tenue superior
    d.tbox(0, 0, PW, 1.2, [46, 38, 20]);

    /* --- ALTIPAL (logotipo oficial sobre negro) --- */
    const altW = 156;
    if (!d.image('altipal', M, 34, altW, altW * 175 / 480)) {
      d.tbox(M - 12, 56, 2.6, 32, GOLD);
      d.ttxt(M, 78, 24, WHITE, 'ALTIPAL', { bold: true, italic: true, track: 0.6 });
      d.ttxt(M + 1, 97, 6.2, GOLD_SOFT, 'Un salto adelante en distribución y servicio', { track: 0.5 });
    }

    // separador vertical
    d.tline(222, 26, 222, 96, [70, 62, 44], 0.9);

    /* --- FUNDASERINCO (logotipo oficial) --- */
    const funW = 118;
    if (!d.image('fundaserinco', 240, 26, funW, funW * 355 / 613)) {
      const fx = 240, fcy = 46;
      d.arc(fx + 11, fcy, 9.6, 62, 350, BLUE, 3.6);
      d.ttxt(fx + 26, 53, 15.5, WHITE, 'fund', { bold: true });
      d.ttxt(fx + 26 + widthOf('fund', 15.5, { bold: true }), 53, 15.5, ORANGE, 'aserinco', { bold: true });
    }
    d.ttxt(374, 62, 6.4, GRAPH, 'Ingeniería y tecnología verificables', { track: 0.3 });
    d.ttxt(374, 74, 5.4, GOLD_SOFT, 'PEREIRA · RISARALDA · COLOMBIA', { bold: true, track: 1.1 });

    /* --- SISTEMA DE SEGURIDAD --- */
    const label = 'SISTEMA DE SEGURIDAD';
    const lw2 = widthOf(label, 8.4, { bold: true, track: 3.6 });
    const cy = 122, gap = 16;
    d.ttxtCenter(PW / 2, cy, 8.4, GOLD_SOFT, label, { bold: true, track: 3.6 });
    d.tline(M + 4, cy - 3, PW / 2 - lw2 / 2 - gap, cy - 3, [96, 82, 46], 0.9);
    d.tline(PW / 2 + lw2 / 2 + gap, cy - 3, PW - M - 4, cy - 3, [96, 82, 46], 0.9);

    /* --- CCTV --- */
    d.ttxtCenter(PW / 2, 158, 28, SILVER, 'CCTV', { bold: true, track: 12 });

    /* --- pilares --- */
    const items = [['SEGURIDAD', 'INTELIGENTE', 'shield'], ['VIGILANCIA', 'EN TIEMPO REAL', 'monitor'], ['PROTECCIÓN', 'CONTINUA', '247']];
    items.forEach(([l1, l2, icon], i) => {
      const cx = M + CW * (i * 2 + 1) / 6;
      iconShield(d, cx, 178, icon);
      d.ttxtCenter(cx, 192, 5.8, GRAPH, l1, { bold: true, track: 1.5 });
      d.ttxtCenter(cx, 200, 5.8, GRAPH, l2, { bold: true, track: 1.5 });
      if (i < 2) d.tline(M + CW * (i * 2 + 2) / 6, 176, M + CW * (i * 2 + 2) / 6, 200, [58, 52, 38], 0.8);
    });
  }

  function iconShield(d, cx, top, kind) {
    const y = d.ty(top);
    if (kind === 'shield') {
      const p = pen()
        .m(cx - 6.4, y + 8)
        .l(cx + 6.4, y + 8)
        .l(cx + 6.4, y + 0.5)
        .c(cx + 6.4, y - 4, cx + 3, y - 7, cx, y - 8.4)
        .c(cx - 3, y - 7, cx - 6.4, y - 4, cx - 6.4, y + 0.5)
        .h();
      d.path(p.str(), GOLD, 1.1);
      d.circle(cx, top + 1.4, 1.7, GOLD, 1, true);
      d.tline(cx, top + 3.1, cx, top + 6, GOLD, 1);
    } else if (kind === 'monitor') {
      d.tframe(cx - 7, top - 8.6, 14, 10.4, GOLD, 1.1);
      d.circle(cx, top - 3.4, 1.9, GOLD, 1, false);
      d.circle(cx, top - 3.4, 0.7, GOLD, 0.8, true);
      d.tline(cx - 5, top + 4.4, cx + 5, top + 4.4, GOLD, 1);
      d.tline(cx, top + 1.8, cx, top + 4.4, GOLD, 1);
    } else {
      d.circle(cx, top - 1.6, 6.6, GOLD, 1.1, false);
      d.ttxtCenter(cx, top + 0.4, 5.6, GOLD, '24/7', { bold: true });
      const p = pen()
        .m(cx + 4.4, y + 7.4)
        .l(cx + 7.2, y + 9.7)
        .l(cx + 4.0, y + 10.9)
        .h();
      d.path(p.str(), GOLD, 0, true);
    }
  }

  function header(d, data) {
    brandHeader(d);

    const t = BAND_H + 22;
    d.ttxt(M, t, 8.2, BRONZE, 'INFORME OPERATIVO DEL TURNO', { bold: true, track: 1.8 });
    d.ttxtRight(PW - M, t, 7.6, MUT, data.ref + '   ·   ' + data.generatedAt + '   ·   ' + data.shift.toUpperCase());
    d.tline(M, t + 8, PW - M, t + 8, LINE, 0.8);
  }

  function kpis(d, top, items) {
    const gap = 9, w = (CW - gap * 3) / 4, h = 50;
    items.forEach(([label, value], i) => {
      const x = M + i * (w + gap);
      d.tbox(x, top, w, h, SOFT);
      d.tframe(x, top, w, h, LINE, 0.6);
      d.tbox(x, top, 3, h, GOLD);
      d.ttxt(x + 12, top + 15, 6.8, MUT, String(label).toUpperCase(), { track: 1.2 });
      d.ttxt(x + 12, top + 37, 18, INK, String(value), { bold: true });
    });
    return top + h;
  }

  function section(d, top, title) {
    d.ttxt(M, top, 7.5, BRONZE, String(title).toUpperCase(), { bold: true, track: 1.6 });
    d.tline(M, top + 6, M + CW, top + 6, LINE, 0.8);
    return top + 22;
  }

  function kvGrid(d, top, rows) {
    const colW = CW / 2, rh = 16;
    rows.forEach(([label, value], i) => {
      const col = i % 2, line = Math.floor(i / 2);
      const x = M + col * colW, y = top + line * rh;
      if (col === 0) d.tline(M, y - 4, M + CW, y - 4, [238, 243, 247], 0.5);
      d.ttxt(x, y, 8.4, MUT, label);
      d.ttxtRight(x + colW - 22, y, 8.8, INK, String(value), { bold: true });
    });
    const lines = Math.ceil(rows.length / 2);
    return top + lines * rh;
  }

  function alertsTable(d, top, alerts) {
    const cols = [['HORA', 38], ['SEVERIDAD', 60], ['TIPO', 150], ['PERSONA', 100], ['SECTOR', 100], ['ESTADO', 63]];
    const rh = 17;

    const drawHead = t => {
      d.tbox(M, t, CW, 15, [236, 242, 247]);
      let x = M + 6;
      cols.forEach(([label, w]) => { d.ttxt(x, t + 10.5, 6.6, MUT, label, { bold: true, track: 1.1 }); x += w; });
      return t + 15;
    };

    if (!alerts.length) {
      top = d.ensure(top, 40);
      d.ttxt(M, top + 12, 8.5, MUT, 'Sin alertas registradas en el turno.');
      return top + 22;
    }

    top = d.ensure(top, 34);
    top = drawHead(top);

    alerts.forEach(a => {
      if (top + rh > PH - 62) {
        top = d.ensure(top, 34);
        top = drawHead(top);
      }
      const sev = SEV[a.severity] || ['INFO', MUT];
      let x = M + 6;
      d.ttxt(x, top + 11.5, 8.2, INK, a.time); x += cols[0][1];
      d.ttxt(x, top + 11.5, 7.4, sev[1], sev[0], { bold: true, track: 0.8 }); x += cols[1][1];
      d.ttxt(x, top + 11.5, 8.2, INK, clipText(a.type, cols[2][1] - 8, 8.2)); x += cols[2][1];
      d.ttxt(x, top + 11.5, 8.2, INK, clipText(a.person || '—', cols[3][1] - 8, 8.2)); x += cols[3][1];
      d.ttxt(x, top + 11.5, 8, MUT, clipText(a.zone || '—', cols[4][1] - 8, 8)); x += cols[4][1];
      d.ttxt(x, top + 11.5, 7.4, a.status === 'closed' ? GRN : MUT, ST[a.status] || a.status, { bold: a.status !== 'closed' });
      d.tline(M, top + rh, M + CW, top + rh, [236, 242, 247], 0.5);
      top += rh;
    });
    return top;
  }

  function vehiclesTable(d, top, rows) {
    const cols = [['HORA', 38], ['PLACA', 64], ['TIPO', 76], ['EMPRESA', 168], ['MOVIMIENTO', 74], ['RESULTADO', 91]];
    const rh = 17;

    const drawHead = t => {
      d.tbox(M, t, CW, 15, [236, 242, 247]);
      let x = M + 6;
      cols.forEach(([label, w]) => { d.ttxt(x, t + 10.5, 6.6, MUT, label, { bold: true, track: 1.1 }); x += w; });
      return t + 15;
    };

    if (!rows || !rows.length) {
      top = d.ensure(top, 40);
      d.ttxt(M, top + 12, 8.5, MUT, 'Sin movimientos vehiculares registrados en el turno.');
      return top + 22;
    }

    top = d.ensure(top, 34);
    top = drawHead(top);

    rows.forEach(v => {
      if (top + rh > PH - 62) {
        top = d.ensure(top, 34);
        top = drawHead(top);
      }
      const ink = v.direction === 'in' ? [22, 120, 156] : AMB;
      const res = v.result === 'RECHAZADO' ? RED : GRN;
      let x = M + 6;
      d.ttxt(x, top + 11.5, 8.2, INK, v.time); x += cols[0][1];
      d.ttxt(x, top + 11.5, 8.4, INK, v.plate, { bold: true, track: 0.6 }); x += cols[1][1];
      d.ttxt(x, top + 11.5, 8.2, INK, clipText(v.type, cols[2][1] - 8, 8.2)); x += cols[2][1];
      d.ttxt(x, top + 11.5, 8, MUT, clipText(v.company, cols[3][1] - 8, 8)); x += cols[3][1];
      d.ttxt(x, top + 11.5, 7.4, ink, v.direction === 'in' ? 'INGRESO' : 'SALIDA', { bold: true, track: 0.8 }); x += cols[4][1];
      d.ttxt(x, top + 11.5, 7.4, res, v.result === 'RECHAZADO' ? 'RECHAZADO' : 'AUTORIZADO', { bold: true, track: 0.6 });
      d.tline(M, top + rh, M + CW, top + rh, [236, 242, 247], 0.5);
      top += rh;
    });
    return top;
  }

  function logList(d, top, log) {
    log.forEach(l => {
      top = d.ensure(top, 18);
      d.ttxt(M, top + 10, 8.2, BRONZE, l.time, { bold: true });
      d.ttxt(M + 54, top + 10, 8.4, INK, l.action);
      d.ttxtRight(M + CW, top + 10, 8.2, MUT, l.alertId);
      d.tline(M, top + 15, M + CW, top + 15, [238, 243, 247], 0.5);
      top += 18;
    });
    return top;
  }

  function footers(d, data) {
    d.eachPage((i, total) => {
      d.tline(M, PH - 44, M + CW, PH - 44, LINE, 0.6);
      d.ttxt(M, PH - 32, 6.8, MUT, 'ALTIPAL · Fundaserinco · Sistema de seguridad CCTV · Datos simulados con fines de demostración · Ley 1581 de 2012');
      d.ttxtRight(M + CW, PH - 32, 7, MUT, data.ref + '   ·   Página ' + (i + 1) + ' de ' + total);
    });
  }

  function build(data) {
    const d = makeDoc(data);
    d.page();
    header(d, data);

    let top = BAND_H + 40;
    top = kpis(d, top, data.kpis);
    top = section(d, top + 22, 'Resumen de alertas');
    top = kvGrid(d, top, data.summary);
    top = section(d, top + 14, 'Personal y accesos');
    top = kvGrid(d, top, data.people);
    top = section(d, top + 14, 'Alertas del turno');
    top = alertsTable(d, top, data.alerts);
    top = section(d, top + 22, 'Control de acceso vehicular');
    top = kvGrid(d, top, data.vehicleStats || []);
    top += 8;
    top = vehiclesTable(d, top, data.vehicles || []);
    if (data.log.length) {
      top = section(d, top + 28, 'Registro de acciones del operador');
      top = logList(d, top, data.log);
    }
    if (top < PH - 170) {
      const sy = Math.max(top + 30, PH - 152);
      const w = (CW - 48) / 3;
      const names = ['Operador de turno', 'Supervisor de seguridad', 'Jefe de operaciones'];
      ['ELABORADO POR', 'REVISADO POR', 'APROBADO POR'].forEach((label, i) => {
        const x = M + i * (w + 24);
        d.ttxt(x, sy, 7.2, INK, names[i]);
        d.tline(x, sy + 8, x + w, sy + 8, [186, 196, 206], 0.8);
        d.ttxt(x, sy + 19, 6.2, MUT, label, { track: 1.2 });
      });
      d.tline(M, sy + 40, M + CW, sy + 40, [232, 238, 243], 0.6);
      d.ttxtCenter(PW / 2, sy + 56, 6.4, MUT, 'Documento generado automáticamente por el SISTEMA DE SEGURIDAD CCTV · Altipal Girardota · Fundaserinco');
    }
    footers(d, data);

    const blob = d.output();
    return { blob: blob, filename: data.filename, size: blob.size, pages: 0 };
  }

  global.ReportPdf = { build: build };
})(window);
