const PDFDocument = require('pdfkit');

const C = {
  navy: '#0F172A',
  navyMid: '#13213C',
  navyLight: '#1E293B',
  blue: '#1D4ED8',
  blueDark: '#1E3A8A',
  blueSoft: '#DBEAFE',
  bluePale: '#EFF6FF',
  cyan: '#0284C7',
  cyanBright: '#38BDF8',
  emerald: '#059669',
  emeraldSoft: '#D1FAE5',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  purple: '#7C3AED',
  purpleSoft: '#EDE9FE',
  rose: '#DC2626',
  roseSoft: '#FEE2E2',
  bg: '#F8FAFC',
  white: '#FFFFFF',
  border: '#CBD5E1',
  borderLight: '#E2E8F0',
  text: '#0F172A',
  muted: '#475569',
  subtle: '#94A3B8',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
};

const W = 960; // 13.333 in * 72
const H = 540; // 7.5 in * 72
const TOTAL_SLIDES = 14;
const FONT_REG = 'Helvetica';
const FONT_BOLD = 'Helvetica-Bold';

// Helpers de posicionamento em pontos (16:9 widescreen)
function drawRoundedRect(doc, x, y, w, h, r, fill, stroke, strokeWidth = 0.75) {
  doc.save();
  doc.roundedRect(x, y, w, h, r);
  if (fill && stroke) {
    doc.lineWidth(strokeWidth).fillAndStroke(fill, stroke);
  } else if (fill) {
    doc.fill(fill);
  } else if (stroke) {
    doc.lineWidth(strokeWidth).stroke(stroke);
  }
  doc.restore();
}

function drawText(doc, text, x, y, w, opts = {}) {
  const {
    size = 10,
    color = C.text,
    bold = false,
    align = 'left',
    lineGap = 1.5,
    h = undefined,
    lineBreak = true,
  } = opts;
  doc.save();
  doc.font(bold ? FONT_BOLD : FONT_REG).fontSize(size).fillColor(color);
  const textOpts = { width: w, align, lineGap, lineBreak };
  if (h !== undefined) textOpts.height = h;
  doc.text(String(text), x, y, textOpts);
  doc.restore();
}

function drawPill(doc, x, y, w, h, label, bgColor, textColor, fontSize = 7.5) {
  drawRoundedRect(doc, x, y, w, h, h / 2, bgColor, null);
  const ty = y + (h - fontSize) / 2 - 1;
  drawText(doc, label, x + 2, ty, w - 4, {
    size: fontSize,
    color: textColor,
    bold: true,
    align: 'center',
    lineBreak: false,
  });
}

function drawRightArrow(doc, x, y, len, color) {
  doc.save();
  doc.strokeColor(color).fillColor(color).lineWidth(1.5);
  doc.moveTo(x, y).lineTo(x + len - 4, y).stroke();
  doc.moveTo(x + len, y)
    .lineTo(x + len - 5, y - 3.5)
    .lineTo(x + len - 5, y + 3.5)
    .closePath()
    .fill();
  doc.restore();
}

function drawNeutralBadge(doc, x, y, size) {
  drawRoundedRect(doc, x, y, size, size, size * 0.24, C.blue, null);
  const pad = size * 0.22;
  const barW = size - pad * 2;
  const barH = Math.max(2, size * 0.11);
  drawRoundedRect(doc, x + pad, y + pad, barW, barH, barH / 2, C.white, null);
  drawRoundedRect(doc, x + pad, y + pad + barH * 1.65, barW * 0.68, barH, barH / 2, '#93C5FD', null);
  drawRoundedRect(doc, x + pad, y + pad + barH * 3.3, barW * 0.85, barH, barH / 2, '#6EE7B7', null);
}

function addChrome(doc, section, title, subtitle, slideNum) {
  doc.addPage({ size: [W, H], margin: 0 });
  // Background
  doc.save().rect(0, 0, W, H).fill(C.bg).restore();
  // Top accent bar
  doc.save().rect(0, 0, W, 5.5).fill(C.blue).restore();

  // Section kicker
  drawText(doc, section.toUpperCase(), 40, 20, 680, {
    size: 8.5,
    bold: true,
    color: C.blue,
    lineBreak: false,
  });

  // Title
  drawText(doc, title, 40, 34, 780, {
    size: 20,
    bold: true,
    color: C.navy,
    lineBreak: false,
  });

  if (subtitle) {
    drawText(doc, subtitle, 40, 60, 800, {
      size: 10,
      color: C.muted,
      lineBreak: false,
    });
  }

  // Slide pill badge top-right
  drawRoundedRect(doc, 860, 26, 60, 24, 6, C.bluePale, C.blueSoft, 0.9);
  drawText(doc, `${slideNum} / ${TOTAL_SLIDES}`, 860, 33, 60, {
    size: 9,
    bold: true,
    color: C.blue,
    align: 'center',
    lineBreak: false,
  });

  // Footer
  doc.save()
    .strokeColor(C.borderLight)
    .lineWidth(0.9)
    .moveTo(40, 508)
    .lineTo(920, 508)
    .stroke()
    .restore();

  drawText(doc, 'Empresa Modelo  •  Sistema de Gestão de Escalas Semanais (Modo Simulação)', 40, 515, 650, {
    size: 8,
    color: C.subtle,
    lineBreak: false,
  });
  drawText(doc, `Slide ${slideNum} de ${TOTAL_SLIDES}`, 810, 515, 110, {
    size: 8,
    color: C.subtle,
    align: 'right',
    lineBreak: false,
  });
}

function drawBrowserFrame(doc, x, y, w, h, urlText) {
  // Subtle shadow
  drawRoundedRect(doc, x + 3, y + 4, w, h, 7, '#E2E8F0', null);
  // Frame body
  drawRoundedRect(doc, x, y, w, h, 7, C.white, C.border, 0.9);
  // Top chrome bar
  doc.save();
  doc.roundedRect(x, y, w, 26, 7, C.navy);
  doc.clip();
  doc.rect(x, y, w, 26).fill(C.navy);
  doc.restore();
  // Square off bottom of top bar
  doc.save().rect(x, y + 16, w, 10).fill(C.navy).restore();

  // Dots
  [C.rose, C.amber, C.emerald].forEach((dot, i) => {
    doc.save().circle(x + 14 + i * 13, y + 13, 3.6).fill(dot).restore();
  });

  // URL pill
  drawRoundedRect(doc, x + 60, y + 5.5, w - 76, 15, 4, C.navyLight, null);
  drawText(doc, urlText, x + 68, y + 9, w - 92, {
    size: 7.5,
    color: C.slate300,
    lineBreak: false,
  });
}

function drawInfoColumn(doc, x, y, w, blocks) {
  let cy = y;
  blocks.forEach((b) => {
    const accent = b.accent || C.blue;
    drawRoundedRect(doc, x, cy, w, b.height, 7, C.white, C.borderLight, 0.8);
    doc.save().rect(x, cy + 7, 3.5, b.height - 14).fill(accent).restore();
    drawText(doc, b.title, x + 13, cy + 9, w - 22, {
      size: 10.5,
      bold: true,
      color: C.navy,
      lineBreak: false,
    });
    let by = cy + 25;
    b.items.forEach((item) => {
      doc.save().circle(x + 16, by + 4.5, 1.8).fill(accent).restore();
      drawText(doc, item, x + 23, by, w - 33, {
        size: 8.6,
        color: C.muted,
        lineGap: 1.5,
      });
      const approxLines = Math.max(1, Math.ceil(item.length / Math.max(24, Math.floor((w - 33) / 4.2))));
      by += approxLines * 11.2 + 3.5;
    });
    cy += b.height + 9;
  });
}

function drawTable(doc, x, y, colWidths, rows, opts = {}) {
  const {
    rowHeight = 20,
    headerHeight = 22,
    headerBg = C.navy,
    headerColor = C.white,
    fontSize = 7.4,
    headerFontSize = 7.3,
    stripeBg = '#F8FAFC',
    borderColor = C.borderLight,
  } = opts;

  let curY = y;
  rows.forEach((row, rIdx) => {
    const isHeader = rIdx === 0;
    const rh = isHeader ? headerHeight : rowHeight;
    let curX = x;

    row.forEach((cell, cIdx) => {
      const cw = colWidths[cIdx];
      const cellObj = typeof cell === 'object' && cell !== null ? cell : { text: String(cell) };
      const bg = cellObj.bg || (isHeader ? headerBg : rIdx % 2 === 0 ? stripeBg : C.white);
      const fg = cellObj.color || (isHeader ? headerColor : C.text);
      const bold = cellObj.bold !== undefined ? cellObj.bold : isHeader;
      const align = cellObj.align || (isHeader && cIdx > 0 ? 'center' : 'left');
      const sz = cellObj.size || (isHeader ? headerFontSize : fontSize);

      doc.save()
        .rect(curX, curY, cw, rh)
        .fillAndStroke(bg, borderColor)
        .restore();

      const ty = curY + (rh - sz) / 2 - 1;
      drawText(doc, cellObj.text, curX + 4, ty, cw - 8, {
        size: sz,
        color: fg,
        bold,
        align,
        lineBreak: false,
      });
      curX += cw;
    });
    curY += rh;
  });
}

// Gráfico de barras (agrupadas ou empilhadas) nativo em PDFKit
function drawBarChart(doc, x, y, w, h, config) {
  const {
    title,
    categories,
    series, // [{ name, color, values }]
    stacked = false,
    maxVal = null,
    suffix = '',
    showValues = false,
    showLegend = true,
  } = config;

  drawRoundedRect(doc, x, y, w, h, 6, C.white, C.borderLight, 0.7);
  let top = y + 8;
  if (title) {
    drawText(doc, title, x + 10, top, w - 20, {
      size: 8.5,
      bold: true,
      color: C.navy,
      lineBreak: false,
    });
    top += 15;
  }

  const legendH = showLegend ? 18 : 4;
  const padL = 28;
  const padR = 10;
  const padB = 18 + legendH;
  const plotX = x + padL;
  const plotY = top + 4;
  const plotW = w - padL - padR;
  const plotH = Math.max(40, y + h - padB - plotY);

  // Calcular máximo
  let computedMax = 0;
  if (maxVal !== null) {
    computedMax = maxVal;
  } else if (stacked) {
    categories.forEach((_, i) => {
      const sum = series.reduce((acc, s) => acc + (s.values[i] || 0), 0);
      if (sum > computedMax) computedMax = sum;
    });
    computedMax = Math.ceil((computedMax || 10) / 10) * 10;
  } else {
    series.forEach((s) => {
      s.values.forEach((v) => {
        if (v > computedMax) computedMax = v;
      });
    });
    computedMax = Math.ceil((computedMax || 10) / 5) * 5;
  }
  if (computedMax <= 0) computedMax = 10;

  // Gridlines e labels Y
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const val = Math.round((computedMax * i) / steps);
    const gy = plotY + plotH - (plotH * i) / steps;
    doc.save()
      .strokeColor(i === 0 ? C.border : C.borderLight)
      .lineWidth(i === 0 ? 0.8 : 0.5)
      .moveTo(plotX, gy)
      .lineTo(plotX + plotW, gy)
      .stroke()
      .restore();
    drawText(doc, `${val}${suffix}`, x + 2, gy - 4, padL - 5, {
      size: 6.5,
      color: C.subtle,
      align: 'right',
      lineBreak: false,
    });
  }

  // Barras
  const groupW = plotW / categories.length;
  categories.forEach((cat, i) => {
    const gx = plotX + i * groupW;
    if (stacked) {
      const barW = Math.min(34, groupW * 0.58);
      const bx = gx + (groupW - barW) / 2;
      let accY = plotY + plotH;
      series.forEach((s) => {
        const val = s.values[i] || 0;
        const bh = (val / computedMax) * plotH;
        if (bh > 0) {
          doc.save().rect(bx, accY - bh, barW, bh).fill(s.color).restore();
          if (showValues && bh >= 11) {
            drawText(doc, `${val}${suffix}`, bx, accY - bh + bh / 2 - 3.5, barW, {
              size: 6.3,
              bold: true,
              color: C.white,
              align: 'center',
              lineBreak: false,
            });
          }
          accY -= bh;
        }
      });
    } else {
      const innerGap = 2;
      const barW = Math.min(24, (groupW * 0.68 - innerGap * (series.length - 1)) / series.length);
      const totalBarsW = barW * series.length + innerGap * (series.length - 1);
      const startX = gx + (groupW - totalBarsW) / 2;
      series.forEach((s, sIdx) => {
        const val = s.values[i] || 0;
        const bh = (val / computedMax) * plotH;
        const bx = startX + sIdx * (barW + innerGap);
        if (bh > 0) {
          doc.save().rect(bx, plotY + plotH - bh, barW, bh).fill(s.color).restore();
          if (showValues) {
            drawText(doc, `${val}${suffix}`, bx - 4, plotY + plotH - bh - 9, barW + 8, {
              size: 6.2,
              bold: true,
              color: C.navy,
              align: 'center',
              lineBreak: false,
            });
          }
        }
      });
    }

    drawText(doc, cat, gx, plotY + plotH + 4, groupW, {
      size: 6.8,
      color: C.muted,
      align: 'center',
      lineBreak: false,
    });
  });

  // Legenda
  if (showLegend) {
    const ly = y + h - 14;
    const itemW = Math.min(115, (w - 20) / series.length);
    const totalW = itemW * series.length;
    let lx = x + (w - totalW) / 2;
    series.forEach((s) => {
      doc.save().rect(lx, ly + 1.5, 7, 7).fill(s.color).restore();
      drawText(doc, s.name, lx + 10, ly + 1, itemW - 12, {
        size: 6.8,
        color: C.muted,
        lineBreak: false,
      });
      lx += itemW;
    });
  }
}

// Gráfico de rosca (doughnut) nativo em PDFKit via fatias poligonais suaves
function drawDoughnutChart(doc, x, y, w, h, config) {
  const { title, segments } = config; // [{ label, value, color }]
  drawRoundedRect(doc, x, y, w, h, 6, C.white, C.borderLight, 0.7);
  if (title) {
    drawText(doc, title, x + 8, y + 8, w - 16, {
      size: 8.5,
      bold: true,
      color: C.navy,
      align: 'center',
      lineBreak: false,
    });
  }

  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;
  const cx = x + w / 2;
  const cy = y + 26 + (h - 56) / 2;
  const outerR = Math.min(w * 0.36, (h - 62) * 0.48);
  const innerR = outerR * 0.56;

  let startAngle = -Math.PI / 2;
  segments.forEach((seg) => {
    const sweep = (seg.value / total) * Math.PI * 2;
    const endAngle = startAngle + sweep;
    const steps = Math.max(8, Math.ceil((sweep / (Math.PI * 2)) * 64));

    doc.save();
    doc.fillColor(seg.color);
    doc.moveTo(cx + Math.cos(startAngle) * outerR, cy + Math.sin(startAngle) * outerR);
    for (let i = 1; i <= steps; i++) {
      const a = startAngle + (sweep * i) / steps;
      doc.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
    }
    for (let i = steps; i >= 0; i--) {
      const a = startAngle + (sweep * i) / steps;
      doc.lineTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
    }
    doc.closePath().fill();
    doc.restore();

    // Percentual dentro da fatia se >= 12%
    const pct = Math.round((seg.value / total) * 100);
    if (pct >= 12) {
      const midA = startAngle + sweep / 2;
      const lr = (outerR + innerR) / 2;
      drawText(doc, `${pct}%`, cx + Math.cos(midA) * lr - 12, cy + Math.sin(midA) * lr - 3.5, 24, {
        size: 6.5,
        bold: true,
        color: C.white,
        align: 'center',
        lineBreak: false,
      });
    }

    startAngle = endAngle;
  });

  // Total no centro
  drawText(doc, '100%', cx - 22, cy - 5, 44, {
    size: 9,
    bold: true,
    color: C.navy,
    align: 'center',
    lineBreak: false,
  });

  // Legenda embaixo
  let ly = y + h - 22;
  const itemW = (w - 12) / segments.length;
  segments.forEach((seg, i) => {
    const lx = x + 6 + i * itemW;
    doc.save().rect(lx + 2, ly + 2, 6, 6).fill(seg.color).restore();
    drawText(doc, `${seg.label}`, lx + 10, ly + 1.5, itemW - 10, {
      size: 6.3,
      color: C.muted,
      lineBreak: false,
    });
  });
}

function generatePdfPresentationBuffer(state) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [W, H],
      margin: 0,
      autoFirstPage: false,
      info: {
        Title: 'Sistema de Gestão de Escalas Semanais — Empresa Modelo',
        Author: 'Empresa Modelo',
        Subject: 'Apresentação Funcional Completa do Projeto (14 Slides)',
        Creator: 'Sistema de Gestão de Escalas Semanais',
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const activeCollabs = (state?.collaborators || []).filter((c) => c.active !== false).length || 24;
    const deptCount = (state?.departments || []).length || 6;
    const statusCount = (state?.statuses || []).filter((s) => s.active !== false).length || 9;
    const holidayCount = (state?.holidays || []).filter((h) => h.active !== false).length || 14;
    const versionCount = (state?.versions || []).length || 6;
    const vacationCount = (state?.vacations || []).filter((v) => v.active !== false).length || 3;

    // =========================================================================
    // SLIDE 1 — CAPA EXECUTIVA
    // =========================================================================
    {
      doc.addPage({ size: [W, H], margin: 0 });
      doc.save().rect(0, 0, W, H).fill(C.navy).restore();
      doc.save().rect(566, 0, W - 566, H).fill(C.navyMid).restore();
      doc.save().circle(790, 240, 175).fillOpacity(0.28).fill(C.blueDark).restore();
      doc.save().rect(50, 102, 62, 5).fill(C.cyanBright).restore();

      // Brand header
      drawNeutralBadge(doc, 50, 46, 30);
      drawText(doc, 'EMPRESA MODELO  •  PLATAFORMA CORPORATIVA', 90, 56, 360, {
        size: 9.5,
        bold: true,
        color: C.slate300,
        lineBreak: false,
      });

      // Main title
      drawText(doc, 'Sistema de Gestão\nde Escalas Semanais', 50, 126, 490, {
        size: 38,
        bold: true,
        color: C.white,
        lineGap: 3,
      });

      drawText(
        doc,
        'Apresentação funcional completa com todas as telas, fluxos operacionais, relatórios de BI, governança de versões, auditoria e integrações corporativas.',
        50, 232, 470,
        { size: 12.5, color: C.slate300, lineGap: 3.5 }
      );

      // KPI Strip
      const kpis = [
        { val: String(activeCollabs), lbl: 'Colaboradores' },
        { val: String(deptCount), lbl: 'Departamentos' },
        { val: String(statusCount), lbl: 'Status Ativos' },
        { val: String(holidayCount), lbl: 'Feriados' },
      ];
      kpis.forEach((k, i) => {
        const kx = 50 + i * 118;
        drawRoundedRect(doc, kx, 326, 108, 62, 8, C.navyLight, '#334155', 0.9);
        drawText(doc, k.val, kx + 6, 336, 96, {
          size: 22, bold: true, color: C.cyanBright, align: 'center', lineBreak: false,
        });
        drawText(doc, k.lbl, kx + 6, 366, 96, {
          size: 9, color: C.slate300, align: 'center', lineBreak: false,
        });
      });

      // Right card — Deck overview
      drawRoundedRect(doc, 608, 120, 302, 290, 12, '#0B1224', '#1E3A8A', 1.1);
      drawText(doc, 'CONTEÚDO DA APRESENTAÇÃO', 632, 144, 254, {
        size: 8.5, bold: true, color: C.cyanBright, lineBreak: false,
      });
      const topics = [
        'Visão Geral e Fluxo Operacional',
        'Login Seguro e Consulta Pública',
        'Dashboard Executivo e Grade Semanal',
        'Férias, Feriados e Publicação Oficial',
        'Relatórios PDF, Folha e BI (Fases 1 e 2)',
        'Auditoria, RBAC, E-mail e Backup',
        'Integração TOTVS RM e Recursos de IA',
      ];
      let ty = 172;
      topics.forEach((t, idx) => {
        drawRoundedRect(doc, 632, ty, 20, 20, 5, C.blueDark, null);
        drawText(doc, `0${idx + 1}`, 632, ty + 6, 20, {
          size: 7.5, bold: true, color: C.cyanBright, align: 'center', lineBreak: false,
        });
        drawText(doc, t, 660, ty + 5, 232, {
          size: 9.8, color: C.slate200, lineBreak: false,
        });
        ty += 31;
      });

      // Bottom strip
      doc.save().strokeColor('#1E293B').lineWidth(0.9).moveTo(50, 466).lineTo(910, 466).stroke().restore();
      drawText(doc, 'Ambiente de Simulação  •  Dados Neutros & Fictícios  •  14 Slides', 50, 480, 520, {
        size: 9.5, color: C.subtle, lineBreak: false,
      });
      drawText(doc, 'Empresa Modelo', 740, 480, 170, {
        size: 9.5, bold: true, color: C.slate300, align: 'right', lineBreak: false,
      });
    }

    // =========================================================================
    // SLIDE 2 — VISÃO GERAL & FLUXO OPERACIONAL
    // =========================================================================
    {
      addChrome(
        doc,
        '01 • Visão Geral',
        'Por que este sistema existe e como funciona',
        'Fluxo ponta a ponta da elaboração da escala semanal até os indicadores executivos e auditoria',
        2
      );

      // Flow bar title
      drawText(doc, 'CICLO COMPLETO DA ESCALA SEMANAL', 40, 92, 400, {
        size: 8.5, bold: true, color: C.muted, lineBreak: false,
      });

      const steps = [
        { num: '1', title: 'Planejar', desc: 'Gestor monta a grade semanal de presença e home office', color: C.blue },
        { num: '2', title: 'Automatizar', desc: 'Feriados e férias preenchidos automaticamente', color: C.cyan },
        { num: '3', title: 'Validar', desc: 'Alertas de regras e pendências antes do envio', color: C.amber },
        { num: '4', title: 'Publicar', desc: 'Geração de versão oficial e solicitação de aprovação', color: C.purple },
        { num: '5', title: 'Consultar', desc: 'Equipes visualizam a escala pública em tempo real', color: C.emerald },
        { num: '6', title: 'Analisar', desc: 'Relatórios, BI Fase 1/2, folha e trilha de auditoria', color: C.navy },
      ];

      const cardW = 136;
      const gap = 21;
      steps.forEach((st, i) => {
        const sx = 40 + i * (cardW + gap);
        drawRoundedRect(doc, sx, 112, cardW, 118, 9, C.white, C.borderLight, 0.9);
        doc.save().rect(sx, 112, cardW, 5).fill(st.color).restore();
        drawRoundedRect(doc, sx + 12, 128, 24, 24, 12, st.color, null);
        drawText(doc, st.num, sx + 12, 135, 24, {
          size: 10, bold: true, color: C.white, align: 'center', lineBreak: false,
        });
        drawText(doc, st.title, sx + 12, 162, cardW - 24, {
          size: 11.5, bold: true, color: C.navy, lineBreak: false,
        });
        drawText(doc, st.desc, sx + 12, 180, cardW - 24, {
          size: 8.5, color: C.muted, lineGap: 1.8,
        });
        if (i < steps.length - 1) {
          drawRightArrow(doc, sx + cardW + 3, 171, gap - 6, C.subtle);
        }
      });

      // Lower section: Perfis de Acesso
      drawText(doc, 'PERFIS & VALOR PARA CADA PÚBLICO', 40, 256, 400, {
        size: 8.5, bold: true, color: C.muted, lineBreak: false,
      });

      const profiles = [
        {
          role: 'Colaboradores (Público)',
          badge: 'SEM LOGIN',
          bg: C.emeraldSoft, fg: C.emerald,
          points: [
            'Consulta rápida de quem está presencial, remoto ou de férias',
            'Filtros por nome, setor e semana vigente',
            'Transparência imediata sem expor dados sensíveis',
          ],
        },
        {
          role: 'Gestores de Setor',
          badge: 'EDIÇÃO DA EQUIPE',
          bg: C.blueSoft, fg: C.blue,
          points: [
            'Edição intuitiva da própria equipe em poucos cliques',
            'Ações em lote, cópia da semana anterior e comentários',
            'Alertas de dias fixos e solicitação de aprovação por e-mail',
          ],
        },
        {
          role: 'RH & Diretoria',
          badge: 'ANALYTICS & FOLHA',
          bg: C.purpleSoft, fg: C.purple,
          points: [
            'Dashboards executivos, ocupação física e carga híbrida',
            'Acompanhamento de aderência de prazos e ausências',
            'Exportações em PDF e fechamento mensal para folha',
          ],
        },
        {
          role: 'Administradores / TI',
          badge: 'GOVERNANÇA TOTAL',
          bg: C.amberSoft, fg: C.amber,
          points: [
            'Controle granular de permissões (RBAC) e setores',
            'Integração opcional com AD/LDAP, SMTP e TOTVS RM',
            'Backups programados, fila de e-mail e auditoria imutável',
          ],
        },
      ];

      profiles.forEach((p, i) => {
        const px = 40 + i * 224;
        drawRoundedRect(doc, px, 276, 210, 152, 9, C.white, C.borderLight, 0.9);
        drawPill(doc, px + 12, 290, 108, 17, p.badge, p.bg, p.fg, 6.8);
        drawText(doc, p.role, px + 12, 315, 186, {
          size: 11, bold: true, color: C.navy, lineBreak: false,
        });
        let py = 336;
        p.points.forEach((pt) => {
          doc.save().circle(px + 15, py + 4.5, 1.8).fill(p.fg).restore();
          drawText(doc, pt, px + 22, py, 174, {
            size: 8.3, color: C.muted, lineGap: 1.5,
          });
          py += 29;
        });
      });

      // Bottom highlight banner
      drawRoundedRect(doc, 40, 444, 880, 48, 8, C.navy, null);
      drawText(doc, 'MODO SIMULAÇÃO 100% INTERATIVO', 58, 454, 420, {
        size: 8.2, bold: true, color: C.cyanBright, lineBreak: false,
      });
      drawText(
        doc,
        `Carregado com ${activeCollabs} colaboradores, ${deptCount} setores, ${versionCount} versões publicadas, ${vacationCount} férias programadas e ${holidayCount} feriados — sem exigir banco externo.`,
        58, 469, 840,
        { size: 9.2, color: C.slate200, lineBreak: false }
      );
    }

    // =========================================================================
    // SLIDE 3 — TELA DE LOGIN & ACESSO SEGURO
    // =========================================================================
    {
      addChrome(
        doc,
        '02 • Autenticação & Entrada',
        'Tela de Login & Acesso Seguro',
        'Autenticação unificada, troca obrigatória de senha, consulta pública e contas rápidas de demonstração',
        3
      );

      drawBrowserFrame(doc, 40, 92, 515, 392, 'https://escalas.empresa.exemplo.br/login');
      // Inside mockup background
      doc.save().rect(41, 118, 513, 365).fill('#EEF2FF').restore();
      // Left dark hero panel inside browser
      drawRoundedRect(doc, 72, 148, 212, 304, 10, C.navy, null);
      drawNeutralBadge(doc, 92, 170, 26);
      drawText(doc, 'Empresa Modelo', 126, 179, 140, { size: 11, bold: true, color: C.white, lineBreak: false });
      drawText(doc, 'Gestão Inteligente\nde Escalas Semanais', 92, 214, 172, {
        size: 16, bold: true, color: C.white, lineGap: 2,
      });
      drawText(doc, 'Planeje equipes híbridas, automatize férias e feriados e acompanhe indicadores em tempo real.', 92, 268, 172, {
        size: 8.5, color: C.slate300, lineGap: 2,
      });
      drawPill(doc, 92, 336, 146, 20, 'AMBIENTE DE SIMULAÇÃO', C.blueDark, C.cyanBright, 7);
      drawText(doc, '• Troca de senha segura\n• Suporte AD / LDAP\n• Consulta pública livre', 92, 372, 170, {
        size: 8, color: C.slate200, lineGap: 4,
      });

      // Right login form card inside browser
      drawRoundedRect(doc, 296, 148, 228, 304, 10, C.white, C.borderLight, 0.9);
      drawText(doc, 'Acessar Plataforma', 316, 170, 188, { size: 13, bold: true, color: C.navy, lineBreak: false });
      drawText(doc, 'Entre com seu usuário corporativo', 316, 189, 188, { size: 8, color: C.muted, lineBreak: false });

      // Username input
      drawText(doc, 'USUÁRIO OU E-MAIL', 316, 212, 120, { size: 6.5, bold: true, color: C.muted, lineBreak: false });
      drawRoundedRect(doc, 316, 223, 188, 24, 5, '#F8FAFC', C.border, 0.8);
      drawText(doc, 'admin.user', 324, 231, 170, { size: 8.5, color: C.navy, lineBreak: false });

      // Password input
      drawText(doc, 'SENHA', 316, 256, 120, { size: 6.5, bold: true, color: C.muted, lineBreak: false });
      drawRoundedRect(doc, 316, 267, 188, 24, 5, '#F8FAFC', C.border, 0.8);
      drawText(doc, '••••••••••', 324, 275, 170, { size: 8.5, color: C.navy, lineBreak: false });

      // Primary login button
      drawRoundedRect(doc, 316, 302, 188, 26, 6, C.blue, null);
      drawText(doc, 'Entrar no Sistema', 316, 311, 188, {
        size: 8.8, bold: true, color: C.white, align: 'center', lineBreak: false,
      });

      // Demo quick accounts
      drawText(doc, 'CONTAS RÁPIDAS (SIMULAÇÃO)', 316, 338, 188, { size: 6.5, bold: true, color: C.subtle, lineBreak: false });
      const demos = ['super.admin', 'admin.user', 'gestor.ti', 'gestor.rh'];
      demos.forEach((d, idx) => {
        const dx = 316 + (idx % 2) * 96;
        const dy = 351 + Math.floor(idx / 2) * 21;
        drawRoundedRect(doc, dx, dy, 92, 17, 4, C.bluePale, C.blueSoft, 0.7);
        drawText(doc, d, dx, dy + 5, 92, { size: 7, bold: true, color: C.blue, align: 'center', lineBreak: false });
      });

      // Public query & downloads
      drawRoundedRect(doc, 316, 401, 188, 19, 5, C.emeraldSoft, null);
      drawText(doc, 'Consulta Pública da Escala', 316, 407, 188, { size: 7.4, bold: true, color: C.emerald, align: 'center', lineBreak: false });
      drawRoundedRect(doc, 316, 425, 91, 18, 5, C.bluePale, C.blueSoft, 0.7);
      drawText(doc, 'Slides (.pptx)', 316, 430.5, 91, { size: 7, bold: true, color: C.blue, align: 'center', lineBreak: false });
      drawRoundedRect(doc, 413, 425, 91, 18, 5, C.roseSoft, '#FECACA', 0.7);
      drawText(doc, 'Slides (.pdf)', 413, 430.5, 91, { size: 7, bold: true, color: C.rose, align: 'center', lineBreak: false });

      // Right info column
      drawInfoColumn(doc, 578, 92, 342, [
        {
          title: 'Autenticação Flexível & Segura',
          accent: C.blue,
          height: 122,
          items: [
            'Login unificado por usuário local ou diretório corporativo AD/LDAP.',
            'Sessão protegida via JWT com bloqueio automático de contas inativas.',
            'Fluxo completo de recuperação de senha por e-mail e troca obrigatória no primeiro acesso.',
          ],
        },
        {
          title: 'Contas Rápidas para Demonstração',
          accent: C.purple,
          height: 124,
          items: [
            'super.admin: controle total, segurança, backup e integrações.',
            'admin.user: gestão operacional completa, relatórios e publicações.',
            'gestor.ti / gestor.rh: visão restrita aos próprios departamentos.',
            'consulta.dir: perfil somente leitura para acompanhamento executivo.',
          ],
        },
        {
          title: 'Entrada Pública & Materiais de Apoio',
          accent: C.emerald,
          height: 118,
          items: [
            'Botão direto para a Consulta Pública sem necessidade de login.',
            'Link configurável para a Intranet Corporativa da empresa.',
            'Download imediato desta apresentação em PowerPoint (.pptx) e PDF (.pdf).',
          ],
        },
      ]);
    }

    // =========================================================================
    // SLIDE 4 — CONSULTA PÚBLICA DE ESCALAS
    // =========================================================================
    {
      addChrome(
        doc,
        '03 • Acesso Público',
        'Consulta Pública de Escalas',
        'Qualquer colaborador consulta rapidamente quem está presencial, em home office, de férias ou em feriado',
        4
      );

      drawBrowserFrame(doc, 40, 92, 525, 392, 'https://escalas.empresa.exemplo.br/?modo=publico');

      // Public header bar
      drawRoundedRect(doc, 56, 130, 493, 36, 6, C.white, C.borderLight, 0.8);
      drawText(doc, 'Escala Semanal Pública — Empresa Modelo', 68, 140, 260, { size: 10, bold: true, color: C.navy, lineBreak: false });
      drawPill(doc, 382, 139, 154, 18, 'SEMANA VIGENTE • PUBLICADA', C.emeraldSoft, C.emerald, 6.8);

      // Search & filters bar
      drawRoundedRect(doc, 56, 174, 210, 22, 5, '#F8FAFC', C.border, 0.7);
      drawText(doc, 'Buscar colaborador por nome...', 65, 181.5, 190, { size: 7.5, color: C.subtle, lineBreak: false });
      drawRoundedRect(doc, 274, 174, 128, 22, 5, '#F8FAFC', C.border, 0.7);
      drawText(doc, 'Setor: Todos (6)', 282, 181.5, 112, { size: 7.5, color: C.navy, lineBreak: false });
      drawRoundedRect(doc, 410, 174, 139, 22, 5, '#F8FAFC', C.border, 0.7);
      drawText(doc, 'Filtro: Todos os Status', 418, 181.5, 123, { size: 7.5, color: C.navy, lineBreak: false });

      // Mini KPI counters
      const pubKpis = [
        { lbl: 'Presencial Hoje', val: '14', bg: C.bluePale, fg: C.blue },
        { lbl: 'Home Office', val: '7', bg: C.emeraldSoft, fg: C.emerald },
        { lbl: 'Férias / Licença', val: '2', bg: C.amberSoft, fg: C.amber },
        { lbl: 'Externo', val: '1', bg: C.purpleSoft, fg: C.purple },
      ];
      pubKpis.forEach((k, i) => {
        const kx = 56 + i * 125;
        drawRoundedRect(doc, kx, 204, 118, 38, 6, k.bg, null);
        drawText(doc, k.val, kx + 10, 210, 42, { size: 15, bold: true, color: k.fg, lineBreak: false });
        drawText(doc, k.lbl, kx + 46, 218, 68, { size: 7.2, bold: true, color: k.fg, lineBreak: false });
      });

      // Public table
      const pubRows = [
        ['Colaborador', 'Setor', 'SEG', 'TER', 'QUA', 'QUI', 'SEX'],
        ['Ana Martins', 'TI', { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }],
        ['Bruno Oliveira', 'RH', { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }],
        ['Carla Souza', 'Financeiro', { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }],
        ['Daniel Ferreira', 'Projetos', { text: 'EXT', bg: C.purpleSoft, color: C.purple, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'EXT', bg: C.purpleSoft, color: C.purple, bold: true, align: 'center' }],
        ['Fernanda Lima', 'Jurídico', { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['Gabriel Rocha', 'Administrativo', { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }],
        ['Helena Costa', 'TI', { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }],
      ];
      drawTable(doc, 56, 252, [123, 80, 58, 58, 58, 58, 58], pubRows, { rowHeight: 24, headerHeight: 24, fontSize: 7.2 });

      // Legend footer
      drawText(doc, 'PRES = Presencial   •   HOME = Home Office   •   EXT = Externo   •   FERIAS = Férias Programadas', 56, 456, 493, {
        size: 7.2, color: C.subtle, align: 'center', lineBreak: false,
      });

      // Right info column
      drawInfoColumn(doc, 586, 92, 334, [
        {
          title: 'Transparência sem Fricção',
          accent: C.emerald,
          height: 118,
          items: [
            'Acesso imediato à escala publicada sem criar senhas para todos os colaboradores.',
            'Exibição limpa e somente leitura — impossível alterar dados acidentalmente.',
            'Totalmente responsiva para consulta rápida pelo celular ou desktop.',
          ],
        },
        {
          title: 'Privacidade Configurável pelo Admin',
          accent: C.blue,
          height: 122,
          items: [
            'Opção nas Configurações para exibir ou ocultar contadores totais no modo público.',
            'Comentários internos e justificativas restritas não são expostos publicamente.',
            'Apenas a versão oficialmente publicada aparece na visualização externa.',
          ],
        },
        {
          title: 'Busca & Filtros Instantâneos',
          accent: C.purple,
          height: 118,
          items: [
            'Pesquisa instantânea por nome do colaborador.',
            'Filtragem combinada por departamento e status de trabalho.',
            'Navegação entre semanas publicadas anteriores e futuras.',
          ],
        },
      ]);
    }

    // =========================================================================
    // SLIDE 5 — DASHBOARD EXECUTIVO & INDICADORES DO DIA
    // =========================================================================
    {
      addChrome(
        doc,
        '04 • Visão Executiva',
        'Dashboard Executivo & Indicadores do Dia',
        'Resumo imediato de presença diária, comparação semanal e modal de detalhamento de pessoas',
        5
      );

      drawBrowserFrame(doc, 40, 92, 525, 392, 'https://escalas.empresa.exemplo.br/dashboard');

      // KPI Row inside dashboard
      const dashKpis = [
        { label: 'TOTAL ATIVOS', val: String(activeCollabs), color: C.navy, bg: '#F1F5F9' },
        { label: 'PRESENCIAL', val: '15', color: C.blue, bg: C.bluePale },
        { label: 'HOME OFFICE', val: '7', color: C.emerald, bg: C.emeraldSoft },
        { label: 'AUSÊNCIAS', val: '2', color: C.amber, bg: C.amberSoft },
      ];
      dashKpis.forEach((k, i) => {
        const kx = 56 + i * 125;
        drawRoundedRect(doc, kx, 132, 117, 56, 6, k.bg, C.borderLight, 0.7);
        drawText(doc, k.label, kx + 10, 142, 98, { size: 6.5, bold: true, color: C.muted, lineBreak: false });
        drawText(doc, k.val, kx + 10, 155, 98, { size: 20, bold: true, color: k.color, lineBreak: false });
      });

      // Clustered Bar Chart
      drawBarChart(doc, 56, 200, 326, 224, {
        title: 'Distribuição Semanal (Presencial x Home Office)',
        categories: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'],
        series: [
          { name: 'Presencial', color: C.blue, values: [14, 15, 17, 15, 13] },
          { name: 'Home Office', color: C.emerald, values: [8, 7, 5, 7, 9] },
        ],
        maxVal: 20,
      });

      // Doughnut Chart
      drawDoughnutChart(doc, 392, 200, 157, 224, {
        title: 'Composição do Dia',
        segments: [
          { label: 'Presencial', value: 62, color: C.blue },
          { label: 'Home', value: 29, color: C.emerald },
          { label: 'Outros', value: 9, color: C.amber },
        ],
      });

      // Interactive drill-down note inside browser
      drawRoundedRect(doc, 56, 434, 493, 34, 6, C.bluePale, C.blueSoft, 0.7);
      drawText(doc, 'Modal de Pessoas Interativo:', 68, 446, 150, { size: 7.8, bold: true, color: C.blue, lineBreak: false });
      drawText(doc, 'Clique em qualquer barra ou card para listar imediatamente os nomes por status e setor.', 182, 446, 355, {
        size: 7.8, color: C.navy, lineBreak: false,
      });

      drawInfoColumn(doc, 586, 92, 334, [
        {
          title: 'Leitura Imediata para Liderança',
          accent: C.blue,
          height: 118,
          items: [
            'Visão consolidada do dia selecionado com atualização em tempo real.',
            'Comparativo instantâneo de ocupação entre os dias úteis da semana.',
            'Destaque automático para férias, feriados, folgas e serviços externos.',
          ],
        },
        {
          title: 'Detalhamento em 1 Clique',
          accent: C.emerald,
          height: 120,
          items: [
            'Ao clicar nos cartões de status, abre o modal SchedulePeopleModal.',
            'Lista todos os colaboradores daquele status com setor e observação.',
            'Permite cópia rápida da lista para reuniões ou comunicação interna.',
          ],
        },
        {
          title: 'Alertas Operacionais no Topo',
          accent: C.amber,
          height: 120,
          items: [
            'Banner de status automático se a integração TOTVS RM oscilar.',
            'Indicador visual de alterações feitas após a publicação oficial.',
            'Atalho rápido para os relatórios executivos e grade de edição.',
          ],
        },
      ]);
    }

    // =========================================================================
    // SLIDE 6 — GRADE SEMANAL & AÇÕES EM LOTE
    // =========================================================================
    {
      addChrome(
        doc,
        '05 • Operação Diária',
        'Grade Semanal de Escalas & Ações em Lote',
        'Principal tela de trabalho dos gestores: edição rápida, alertas de regras, comentários e cópia inteligente',
        6
      );

      drawBrowserFrame(doc, 40, 92, 525, 392, 'https://escalas.empresa.exemplo.br/escala');

      // Toolbar
      drawRoundedRect(doc, 56, 130, 493, 30, 5, '#F1F5F9', C.borderLight, 0.7);
      drawPill(doc, 64, 137, 94, 16, '< Semana Atual >', C.white, C.navy, 6.8);
      drawPill(doc, 166, 137, 96, 16, 'Copiar Anterior', C.bluePale, C.blue, 6.8);
      drawPill(doc, 270, 137, 86, 16, 'Ações em Lote', C.purpleSoft, C.purple, 6.8);
      drawPill(doc, 364, 137, 82, 16, 'Gerar com IA', C.amberSoft, C.amber, 6.8);
      drawPill(doc, 454, 137, 88, 16, 'Publicar Versão', C.emerald, C.white, 6.8);

      // Matrix table
      const gridRows = [
        ['Sel.  Colaborador', 'Fixo', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'Obs.'],
        ['[x]  Ana Martins (TI)', 'Qua', { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: '2 notas', align: 'center', color: C.blue }],
        ['[x]  Bruno Oliveira (RH)', 'Ter', { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: '-', align: 'center', color: C.subtle }],
        ['[ ]  Carla Souza (Fin.)', 'Seg', { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'FERIAS', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, { text: 'Auto', align: 'center', color: C.amber }],
        ['[ ]  Daniel Ferreira (Proj.)', 'Qua', { text: 'EXT', bg: C.purpleSoft, color: C.purple, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME !', bg: C.roseSoft, color: C.rose, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'Alerta', align: 'center', color: C.rose }],
        ['[ ]  Eduarda Alves (Adm.)', 'Qui', { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'FERIADO', bg: '#E2E8F0', color: C.navy, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'Auto', align: 'center', color: C.muted }],
        ['[ ]  Felipe Santos (TI)', 'Qua', { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'PRES', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, { text: '--', bg: '#F8FAFC', color: C.subtle, bold: true, align: 'center' }, { text: 'HOME', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, { text: 'Pend.', align: 'center', color: C.amber }],
      ];
      drawTable(doc, 56, 170, [130, 38, 54, 54, 56, 54, 54, 53], gridRows, { rowHeight: 32, headerHeight: 24, fontSize: 6.8 });

      // Bulk actions floating bar
      drawRoundedRect(doc, 82, 412, 440, 36, 8, C.navy, null);
      drawText(doc, '2 selecionados:', 98, 426, 95, { size: 8, bold: true, color: C.white, lineBreak: false });
      drawPill(doc, 186, 421, 84, 18, 'Aplicar Status', C.blue, C.white, 7);
      drawPill(doc, 278, 421, 86, 18, 'Definir Semana', C.emerald, C.white, 7);
      drawPill(doc, 372, 421, 72, 18, 'Limpar Dia', '#334155', C.slate200, 7);
      drawPill(doc, 452, 421, 56, 18, 'Fechar', '#1E293B', C.subtle, 7);

      drawText(doc, 'Destaque em vermelho sinaliza violação do dia fixo presencial cadastrado para o colaborador.', 56, 458, 493, {
        size: 7.1, color: C.rose, align: 'center', lineBreak: false,
      });

      drawInfoColumn(doc, 586, 92, 334, [
        {
          title: 'Edição Ágil & Visual',
          accent: C.blue,
          height: 118,
          items: [
            'Seletor de status por célula com cores configuráveis pelo administrador.',
            'Comentários específicos por colaborador e por dia da semana.',
            'Auto-preenchimento de feriados oficiais e férias cadastradas.',
          ],
        },
        {
          title: 'Produtividade em Escala',
          accent: C.purple,
          height: 120,
          items: [
            'Barra flutuante de ações em lote para atualizar várias pessoas juntas.',
            'Botão "Copiar Semana Anterior" respeitando férias e feriados atuais.',
            'Filtros por departamento, status, pendências e busca por nome.',
          ],
        },
        {
          title: 'Regras & Controle de Qualidade',
          accent: C.rose,
          height: 120,
          items: [
            'Alerta visual imediato quando um colaborador descumpre o dia fixo presencial.',
            'Destaque para células vazias ("--") que impedem o fechamento da escala.',
            'Marcação automática de alterações realizadas após a publicação oficial.',
          ],
        },
      ]);
    }

    // =========================================================================
    // SLIDE 7 — GESTÃO DE FÉRIAS & FERIADOS
    // =========================================================================
    {
      addChrome(
        doc,
        '06 • Calendário & Ausências',
        'Gestão de Férias Programadas & Feriados',
        'Automatize o preenchimento da escala e evite erros manuais com feriados oficiais e períodos de férias',
        7
      );

      // Left card: Férias Programadas
      drawRoundedRect(doc, 40, 96, 428, 308, 10, C.white, C.borderLight, 0.9);
      doc.save().rect(40, 96, 428, 5).fill(C.amber).restore();
      drawPill(doc, 58, 114, 134, 17, 'FÉRIAS PROGRAMADAS', C.amberSoft, C.amber, 6.8);
      drawText(doc, 'Controle de Períodos & Auto-Preenchimento', 58, 138, 388, { size: 12.5, bold: true, color: C.navy, lineBreak: false });

      const vacRows = [
        ['Colaborador', 'Setor', 'Início', 'Término', 'Dias', 'Status'],
        ['Carla Souza', 'Financeiro', '15/12/26', '29/12/26', '15', { text: 'Em curso', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }],
        ['Lucas Mendes', 'TI', '04/01/27', '18/01/27', '15', { text: 'Programada', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }],
        ['Mariana Pires', 'RH', '11/01/27', '25/01/27', '15', { text: 'Programada', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }],
        ['Rafael Torres', 'Projetos', '01/02/27', '15/02/27', '15', { text: 'Agendada', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
      ];
      drawTable(doc, 58, 168, [96, 72, 62, 62, 34, 66], vacRows, { rowHeight: 28, headerHeight: 24, fontSize: 7.2 });

      drawText(doc, 'Recursos de Férias:', 58, 316, 380, { size: 9, bold: true, color: C.navy, lineBreak: false });
      drawText(
        doc,
        '• Ao cadastrar um período, os dias correspondentes são marcados como FÉRIAS na grade.\n• Gestores enxergam imediatamente quem estará ausente na semana planejada.\n• Impacto calculado automaticamente no relatório de Ausências (BI Fase 2).',
        58, 333, 392,
        { size: 8.5, color: C.muted, lineGap: 3.5 }
      );

      // Right card: Feriados
      drawRoundedRect(doc, 492, 96, 428, 308, 10, C.white, C.borderLight, 0.9);
      doc.save().rect(492, 96, 428, 5).fill(C.cyan).restore();
      drawPill(doc, 510, 114, 152, 17, 'CALENDÁRIO DE FERIADOS', C.bluePale, C.cyan, 6.8);
      drawText(doc, 'Feriados Nacionais, Estaduais e Internos', 510, 138, 388, { size: 12.5, bold: true, color: C.navy, lineBreak: false });

      const holRows = [
        ['Data', 'Descrição', 'Abrangência', 'Ação'],
        ['01/01', 'Confraternização Universal', 'Nacional', { text: 'Auto', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['21/04', 'Tiradentes', 'Nacional', { text: 'Auto', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['01/05', 'Dia do Trabalho', 'Nacional', { text: 'Auto', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['07/09', 'Independência do Brasil', 'Nacional', { text: 'Auto', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['25/12', 'Natal', 'Nacional', { text: 'Auto', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
      ];
      drawTable(doc, 510, 168, [54, 184, 92, 62], holRows, { rowHeight: 24, headerHeight: 24, fontSize: 7.2 });

      drawText(doc, 'Recursos de Feriados:', 510, 320, 380, { size: 9, bold: true, color: C.navy, lineBreak: false });
      drawText(
        doc,
        '• Importação automática via API externa (APIBrasil) ou cadastro manual.\n• Extração inteligente por IA a partir de textos e decretos municipais colados.\n• Desconto automático dos dias não úteis na capacidade líquida da empresa.',
        510, 337, 392,
        { size: 8.5, color: C.muted, lineGap: 3.5 }
      );

      // Bottom summary banner
      drawRoundedRect(doc, 40, 422, 880, 66, 9, C.navy, null);
      drawText(doc, 'INTEGRAÇÃO DIRETA COM A GRADE & OS RELATÓRIOS', 60, 436, 520, {
        size: 8.5, bold: true, color: C.cyanBright, lineBreak: false,
      });
      drawText(
        doc,
        'Qualquer feriado ou férias cadastrado reflete em três frentes ao mesmo tempo: (1) auto-preenchimento da grade semanal sem retrabalho, (2) bloqueio visual de edições incorretas e (3) recálculo exato das taxas de ocupação e absenteísmo nos painéis de BI.',
        60, 453, 840,
        { size: 9.2, color: C.slate200, lineGap: 2.2 }
      );
    }

    // =========================================================================
    // SLIDE 8 — PUBLICAÇÃO, APROVAÇÃO & HISTÓRICO DE VERSÕES
    // =========================================================================
    {
      addChrome(
        doc,
        '07 • Governança de Versões',
        'Publicação Oficial, Aprovação & Histórico',
        'Rastreabilidade completa com revisões numeradas, solicitação por e-mail e comparação de versões',
        8
      );

      drawBrowserFrame(doc, 40, 92, 525, 392, 'https://escalas.empresa.exemplo.br/historico-versoes');

      // Workflow stepper inside browser
      const wf = [
        { lbl: '1. Rascunho', bg: '#F1F5F9', fg: C.muted },
        { lbl: '2. Aprovação', bg: C.amberSoft, fg: C.amber },
        { lbl: '3. Publicada', bg: C.emeraldSoft, fg: C.emerald },
        { lbl: '4. Pós-Edição', bg: C.roseSoft, fg: C.rose },
      ];
      wf.forEach((step, i) => {
        const wx = 56 + i * 126;
        drawRoundedRect(doc, wx, 134, 112, 26, 13, step.bg, null);
        drawText(doc, step.lbl, wx, 143, 112, { size: 7.8, bold: true, color: step.fg, align: 'center', lineBreak: false });
        if (i < wf.length - 1) drawRightArrow(doc, wx + 114, 147, 10, C.subtle);
      });

      // Versions table
      drawText(doc, 'HISTÓRICO DE REVISÕES PUBLICADAS', 56, 174, 300, { size: 7.5, bold: true, color: C.muted, lineBreak: false });
      const verRows = [
        ['Versão', 'Semana Ref.', 'Responsável', 'Data / Hora', 'Status'],
        ['v6 (Atual)', '14/12 a 20/12', 'admin.user', '14/12 09:12', { text: 'Oficial', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['v5', '07/12 a 13/12', 'admin.user', '07/12 08:45', { text: 'Arquivada', bg: '#F1F5F9', color: C.muted, bold: true, align: 'center' }],
        ['v4', '30/11 a 06/12', 'gestor.ti', '30/11 10:02', { text: 'Arquivada', bg: '#F1F5F9', color: C.muted, bold: true, align: 'center' }],
        ['v3', '23/11 a 29/11', 'admin.user', '23/11 09:30', { text: 'Arquivada', bg: '#F1F5F9', color: C.muted, bold: true, align: 'center' }],
        ['v2', '16/11 a 22/11', 'gestor.rh', '16/11 11:18', { text: 'Arquivada', bg: '#F1F5F9', color: C.muted, bold: true, align: 'center' }],
        ['v1', '09/11 a 15/11', 'admin.user', '09/11 08:55', { text: 'Arquivada', bg: '#F1F5F9', color: C.muted, bold: true, align: 'center' }],
      ];
      drawTable(doc, 56, 188, [78, 92, 96, 102, 125], verRows, { rowHeight: 26, headerHeight: 24, fontSize: 7.3 });

      // Approval email preview box
      drawRoundedRect(doc, 56, 384, 493, 82, 7, C.bluePale, C.blueSoft, 0.8);
      drawText(doc, 'SOLICITAÇÃO DE APROVAÇÃO POR E-MAIL (CC CONFIGURÁVEL)', 70, 396, 390, { size: 7.2, bold: true, color: C.blue, lineBreak: false });
      drawText(doc, 'Para: diretoria@empresa.exemplo.br   |   CC: rh@empresa.exemplo.br, gestor.ti@empresa.exemplo.br', 70, 412, 465, { size: 7.5, color: C.navy, lineBreak: false });
      drawText(doc, 'Assunto: [Escalas] Solicitação de Aprovação — Semana 14/12 a 20/12 (Revisão v6)', 70, 427, 465, { size: 7.5, bold: true, color: C.muted, lineBreak: false });
      drawText(doc, 'Inclui resumo de pendências, link direto para conferência e registro automático em auditoria.', 70, 444, 465, { size: 7.3, color: C.subtle, lineBreak: false });

      drawInfoColumn(doc, 586, 92, 334, [
        {
          title: 'Publicação Segura & Versionada',
          accent: C.emerald,
          height: 118,
          items: [
            'Cada publicação congela uma fotografia completa da semana em versão numerada.',
            'Histórico preserva autor, data/hora e observação de publicação.',
            'Garante que a Consulta Pública exiba sempre a versão homologada.',
          ],
        },
        {
          title: 'Fluxo de Aprovação Formal',
          accent: C.amber,
          height: 120,
          items: [
            'Modal dedicado para enviar pedido de aprovação por e-mail com cópias (CC).',
            'Lembretes automáticos para gestores próximos ao prazo de fechamento.',
            'Registro rastreável das solicitações enviadas via fila de e-mail resiliente.',
          ],
        },
        {
          title: 'Rastreamento Pós-Publicação',
          accent: C.rose,
          height: 120,
          items: [
            'Qualquer mudança feita após a publicação gera um selo de alteração retroativa.',
            'Compara o antes e depois de cada célula alterada.',
            'Alimenta diretamente o indicador de estabilidade no BI Fase 2.',
          ],
        },
      ]);
    }

    // =========================================================================
    // SLIDE 9 — RELATÓRIOS OPERACIONAIS & EXPORTAÇÃO PDF/FOLHA
    // =========================================================================
    {
      addChrome(
        doc,
        '08 • Relatórios & Folha',
        'Relatórios Operacionais, PDF & Fechamento RH',
        'Consolidação por período, envio direto ao RH e exportações prontas para impressão e folha de pagamento',
        9
      );

      drawBrowserFrame(doc, 40, 92, 525, 392, 'https://escalas.empresa.exemplo.br/relatorios');

      // Tab bar inside ReportsModal
      const tabs = ['Operacional', 'Folha / RH', 'Ocupação (BI 1)', 'Carga Híbrida', 'Aderência (BI 2)'];
      tabs.forEach((t, i) => {
        const tx = 56 + i * 98;
        drawRoundedRect(doc, tx, 130, 93, 21, 5, i === 0 ? C.blue : '#F1F5F9', null);
        drawText(doc, t, tx, 137, 93, { size: 6.6, bold: true, color: i === 0 ? C.white : C.muted, align: 'center', lineBreak: false });
      });

      // Summary table
      drawText(doc, 'CONSOLIDAÇÃO MENSAL POR COLABORADOR (EXEMPLO DE EXPORTAÇÃO)', 56, 162, 460, { size: 7.4, bold: true, color: C.muted, lineBreak: false });
      const repRows = [
        ['Colaborador', 'Setor', 'Pres.', 'Home', 'Ext.', 'Férias', 'Folga'],
        ['Ana Martins', 'TI', { text: '12', align: 'center' }, { text: '8', align: 'center' }, { text: '0', align: 'center' }, { text: '0', align: 'center' }, { text: '0', align: 'center' }],
        ['Bruno Oliveira', 'RH', { text: '11', align: 'center' }, { text: '9', align: 'center' }, { text: '0', align: 'center' }, { text: '0', align: 'center' }, { text: '0', align: 'center' }],
        ['Carla Souza', 'Financeiro', { text: '7', align: 'center' }, { text: '3', align: 'center' }, { text: '0', align: 'center' }, { text: '10', align: 'center' }, { text: '0', align: 'center' }],
        ['Daniel Ferreira', 'Projetos', { text: '10', align: 'center' }, { text: '5', align: 'center' }, { text: '5', align: 'center' }, { text: '0', align: 'center' }, { text: '0', align: 'center' }],
        ['Eduarda Alves', 'Adm.', { text: '14', align: 'center' }, { text: '5', align: 'center' }, { text: '0', align: 'center' }, { text: '0', align: 'center' }, { text: '1', align: 'center' }],
        ['Felipe Santos', 'TI', { text: '12', align: 'center' }, { text: '8', align: 'center' }, { text: '0', align: 'center' }, { text: '0', align: 'center' }, { text: '0', align: 'center' }],
      ];
      drawTable(doc, 56, 178, [135, 93, 53, 53, 53, 53, 53], repRows, { rowHeight: 26, headerHeight: 24, fontSize: 7.3 });

      // Export action cards inside browser
      const exports = [
        { title: 'Relatório PDF', desc: 'Formatado para impressão e assinatura gerencial', bg: C.roseSoft, fg: C.rose },
        { title: 'Planilha / CSV', desc: 'Compatível com Excel e importação de folha', bg: C.emeraldSoft, fg: C.emerald },
        { title: 'Envio Automático RH', desc: 'Disparo mensal agendado por e-mail', bg: C.bluePale, fg: C.blue },
      ];
      exports.forEach((ex, i) => {
        const exX = 56 + i * 168;
        drawRoundedRect(doc, exX, 386, 157, 74, 7, ex.bg, null);
        drawText(doc, ex.title, exX + 12, 400, 133, { size: 10, bold: true, color: ex.fg, lineBreak: false });
        drawText(doc, ex.desc, exX + 12, 419, 133, { size: 7.8, color: C.navy, lineGap: 1.5 });
      });

      drawInfoColumn(doc, 586, 92, 334, [
        {
          title: 'Filtros de Período Flexíveis',
          accent: C.blue,
          height: 118,
          items: [
            'Geração semanal, mensal, intervalo livre ou datas específicas.',
            'Filtro combinado por departamento, colaborador e tipo de status.',
            'Respeita estritamente as permissões RBAC de cada perfil logado.',
          ],
        },
        {
          title: 'Pronto para o Fechamento de Folha',
          accent: C.emerald,
          height: 120,
          items: [
            'Permissão dedicada para exportação do relatório de folha/benefícios.',
            'Contabilização separada de presencial, home office, férias e feriados.',
            'Integração com layout de exportação para ERP / TOTVS RM.',
          ],
        },
        {
          title: 'PDFs Comprovantes Arquivados',
          accent: C.rose,
          height: 120,
          items: [
            'Geração e listagem de PDFs comprovantes dentro do próprio sistema.',
            'Possibilidade de importar escalas antigas em PDF com extração automática.',
            'Disparo agendado mensal para o e-mail do RH sem ação manual.',
          ],
        },
      ]);
    }

    // =========================================================================
    // SLIDE 10 — BI FASE 1: OCUPAÇÃO & CARGA HÍBRIDA
    // =========================================================================
    {
      addChrome(
        doc,
        '09 • Analytics & BI (Fase 1)',
        'Ocupação Física & Distribuição da Carga Híbrida',
        'Dimensione estações de trabalho, identifique dias de pico e acompanhe o equilíbrio entre remoto e presencial',
        10
      );

      // Left chart card
      drawBarChart(doc, 40, 96, 428, 286, {
        title: 'Taxa de Ocupação Física por Dia da Semana (%)',
        categories: ['Seg', 'Ter', 'Qua (Pico)', 'Qui', 'Sex'],
        series: [{ name: 'Ocupação Prevista (%)', color: C.blue, values: [58, 63, 79, 64, 52] }],
        maxVal: 100,
        suffix: '%',
        showValues: true,
        showLegend: false,
      });

      // Right chart card
      drawBarChart(doc, 492, 96, 428, 286, {
        title: 'Carga Híbrida por Departamento (Presencial vs Remoto %)',
        categories: ['TI', 'RH', 'Financ.', 'Adm.', 'Projetos', 'Juríd.'],
        series: [
          { name: 'Presencial (%)', color: C.blue, values: [58, 65, 60, 72, 55, 64] },
          { name: 'Home Office (%)', color: C.emerald, values: [42, 35, 40, 28, 45, 36] },
        ],
        stacked: true,
        maxVal: 100,
        suffix: '%',
      });

      // Bottom 3 insight cards
      const insights1 = [
        {
          tag: 'DIA DE PICO',
          title: 'Quarta-feira concentra 79% da equipe',
          body: 'Permite planejar salas de reunião, limpeza, climatização e número ideal de estações presenciais.',
          bg: C.bluePale, fg: C.blue,
        },
        {
          tag: 'EQUILÍBRIO HÍBRIDO',
          title: 'Média corporativa 62% presencial / 38% remoto',
          body: 'Identifica desvios entre setores e apoia políticas de trabalho híbrido baseadas em dados reais.',
          bg: C.emeraldSoft, fg: C.emerald,
        },
        {
          tag: 'NOTA METODOLÓGICA',
          title: 'Cálculo auditável em cada tela',
          body: 'Componente MethodologyNote explica exatamente numerador, denominador e período considerado.',
          bg: C.amberSoft, fg: C.amber,
        },
      ];
      insights1.forEach((ins, i) => {
        const ix = 40 + i * 300;
        drawRoundedRect(doc, ix, 400, 280, 92, 9, C.white, C.borderLight, 0.9);
        drawPill(doc, ix + 14, 414, 112, 16, ins.tag, ins.bg, ins.fg, 6.7);
        drawText(doc, ins.title, ix + 14, 437, 252, { size: 10, bold: true, color: C.navy, lineBreak: false });
        drawText(doc, ins.body, ix + 14, 455, 252, { size: 8.2, color: C.muted, lineGap: 1.5 });
      });
    }

    // =========================================================================
    // SLIDE 11 — BI FASE 2: GOVERNANÇA, ADERÊNCIA & AUSÊNCIAS
    // =========================================================================
    {
      addChrome(
        doc,
        '10 • Analytics & BI (Fase 2)',
        'Governança, Aderência de Gestores & Ausências',
        'Meça pontualidade na entrega das escalas, alterações retroativas e capacidade líquida operacional',
        11
      );

      // Left table: Manager Adherence
      drawRoundedRect(doc, 40, 96, 445, 294, 9, C.white, C.borderLight, 0.9);
      drawText(doc, 'ADERÊNCIA & PONTUALIDADE DOS GESTORES', 56, 112, 340, { size: 8.5, bold: true, color: C.navy, lineBreak: false });
      const adhRows = [
        ['Departamento', 'No Prazo', 'Retroativas', 'Completude', 'Status'],
        ['TI', { text: '100%', align: 'center' }, { text: '1', align: 'center' }, { text: '100%', align: 'center' }, { text: 'Excelente', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['RH', { text: '100%', align: 'center' }, { text: '0', align: 'center' }, { text: '100%', align: 'center' }, { text: 'Excelente', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['Financeiro', { text: '83%', align: 'center' }, { text: '2', align: 'center' }, { text: '98%', align: 'center' }, { text: 'Bom', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }],
        ['Administrativo', { text: '100%', align: 'center' }, { text: '1', align: 'center' }, { text: '100%', align: 'center' }, { text: 'Excelente', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
        ['Projetos', { text: '67%', align: 'center' }, { text: '4', align: 'center' }, { text: '92%', align: 'center' }, { text: 'Atenção', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }],
        ['Jurídico', { text: '100%', align: 'center' }, { text: '0', align: 'center' }, { text: '100%', align: 'center' }, { text: 'Excelente', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }],
      ];
      drawTable(doc, 56, 134, [110, 68, 74, 78, 83], adhRows, { rowHeight: 28, headerHeight: 24, fontSize: 7.3 });
      drawText(doc, 'Critério: prazo limite configurável nas Configurações Gerais (ex.: sexta-feira às 17h).', 56, 356, 412, {
        size: 7.5, color: C.subtle, lineBreak: false,
      });

      // Right chart: Absence Impact & Net Capacity
      drawBarChart(doc, 505, 96, 415, 294, {
        title: 'Impacto de Ausências vs Capacidade Líquida (dias/pessoa)',
        categories: ['TI', 'RH', 'Financ.', 'Adm.', 'Projetos', 'Juríd.'],
        series: [
          { name: 'Capacidade Líquida', color: C.emerald, values: [92, 78, 76, 80, 74, 59] },
          { name: 'Ausências/Feriados', color: C.amber, values: [13, 6, 8, 4, 10, 4] },
        ],
        stacked: true,
        maxVal: 120,
      });

      // Bottom 4 KPI cards
      const govKpis = [
        { val: '91,7%', lbl: 'Aderência Média ao Prazo', color: C.emerald, bg: C.emeraldSoft },
        { val: '8', lbl: 'Edições Pós-Publicação', color: C.amber, bg: C.amberSoft },
        { val: '98,3%', lbl: 'Completude da Grade', color: C.blue, bg: C.bluePale },
        { val: '91,1%', lbl: 'Capacidade Líquida Média', color: C.purple, bg: C.purpleSoft },
      ];
      govKpis.forEach((k, i) => {
        const kx = 40 + i * 224;
        drawRoundedRect(doc, kx, 408, 210, 78, 9, C.white, C.borderLight, 0.9);
        doc.save().rect(kx, 408, 6, 78).fill(k.color).restore();
        drawText(doc, k.val, kx + 20, 422, 175, { size: 22, bold: true, color: k.color, lineBreak: false });
        drawText(doc, k.lbl, kx + 20, 456, 175, { size: 8.8, color: C.muted, lineBreak: false });
      });
    }

    // =========================================================================
    // SLIDE 12 — AUDITORIA & ALERTAS DE ESCALAS INCOMPLETAS
    // =========================================================================
    {
      addChrome(
        doc,
        '11 • Controle & Compliance',
        'Auditoria do Sistema & Alertas de Pendências',
        'Histórico imutável de ações com resumo inteligente e detecção automática de escalas incompletas',
        12
      );

      // Left browser: Audit Log
      drawBrowserFrame(doc, 40, 94, 520, 390, 'https://escalas.empresa.exemplo.br/auditoria');
      drawText(doc, 'REGISTROS IMUTÁVEIS DE ATIVIDADE', 56, 132, 260, { size: 7.5, bold: true, color: C.muted, lineBreak: false });
      drawPill(doc, 412, 129, 132, 16, 'RESUMO POR IA ATIVO', C.purpleSoft, C.purple, 6.5);

      const audRows = [
        ['Data/Hora', 'Usuário', 'Ação', 'Resumo'],
        ['19/12 10:14', 'admin.user', { text: 'PUBLISH', bg: C.emeraldSoft, color: C.emerald, bold: true, align: 'center' }, 'Publicou versão v6 da semana'],
        ['19/12 09:50', 'gestor.ti', { text: 'UPDATE', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, 'Atualizou escala de Ana Martins'],
        ['18/12 17:42', 'gestor.rh', { text: 'VACATION', bg: C.amberSoft, color: C.amber, bold: true, align: 'center' }, 'Cadastrou férias (15 dias)'],
        ['18/12 15:10', 'super.admin', { text: 'BACKUP', bg: C.purpleSoft, color: C.purple, bold: true, align: 'center' }, 'Gerou backup completo manual'],
        ['18/12 11:05', 'admin.user', { text: 'EMAIL', bg: C.bluePale, color: C.blue, bold: true, align: 'center' }, 'Enviou relatório mensal ao RH'],
        ['17/12 16:30', 'gestor.ti', { text: 'COMMENT', bg: '#F1F5F9', color: C.muted, bold: true, align: 'center' }, 'Adicionou observação na quarta'],
        ['17/12 08:12', 'super.admin', { text: 'RBAC', bg: C.roseSoft, color: C.rose, bold: true, align: 'center' }, 'Atualizou permissões de perfil'],
      ];
      drawTable(doc, 56, 152, [74, 78, 72, 264], audRows, { rowHeight: 33, headerHeight: 24, fontSize: 7.2 });

      drawText(doc, 'Filtros por usuário, ação, data e texto livre. Exportação disponível para compliance.', 56, 456, 488, {
        size: 7.1, color: C.subtle, align: 'center', lineBreak: false,
      });

      // Right card: Incomplete Schedule Alerts
      drawBrowserFrame(doc, 582, 94, 338, 390, 'https://escalas.empresa.exemplo.br/alertas');
      drawPill(doc, 598, 134, 150, 17, 'ALERTA AUTOMÁTICO AO RH', C.roseSoft, C.rose, 6.8);
      drawText(doc, 'Escalas Incompletas Detectadas', 598, 158, 306, { size: 12, bold: true, color: C.navy, lineBreak: false });

      const pend = [
        { dept: 'Projetos', info: '3 colaboradores com dias vazios ("--")', tag: 'CRÍTICO', bg: C.roseSoft, fg: C.rose },
        { dept: 'TI', info: '1 colaborador sem sexta preenchida', tag: 'ATENÇÃO', bg: C.amberSoft, fg: C.amber },
        { dept: 'RH / Fin. / Adm. / Jur.', info: '100% preenchidos no prazo', tag: 'OK', bg: C.emeraldSoft, fg: C.emerald },
      ];
      pend.forEach((p, i) => {
        const py = 188 + i * 56;
        drawRoundedRect(doc, 598, py, 306, 46, 6, '#F8FAFC', C.borderLight, 0.8);
        drawText(doc, p.dept, 610, py + 10, 200, { size: 9.2, bold: true, color: C.navy, lineBreak: false });
        drawText(doc, p.info, 610, py + 25, 210, { size: 7.7, color: C.muted, lineBreak: false });
        drawPill(doc, 828, py + 14, 64, 17, p.tag, p.bg, p.fg, 6.5);
      });

      drawRoundedRect(doc, 598, 368, 306, 98, 7, C.bluePale, C.blueSoft, 0.8);
      drawText(doc, 'Ações Rápidas de Cobrança', 612, 382, 278, { size: 9.2, bold: true, color: C.blue, lineBreak: false });
      drawText(
        doc,
        '• Envia notificação individual aos gestores pendentes.\n• Agendamento automático semanal (ex.: quinta-feira 14h).\n• Opção de gerar texto de cobrança amigável com IA.',
        612, 402, 278,
        { size: 8, color: C.navy, lineGap: 3.5 }
      );
    }

    // =========================================================================
    // SLIDE 13 — CONFIGURAÇÕES, RBAC, E-MAIL & BACKUP
    // =========================================================================
    {
      addChrome(
        doc,
        '12 • Administração & Segurança',
        'Painel de Configurações, RBAC & Infraestrutura',
        'Gestão centralizada de usuários, permissões granulares, setores, status, e-mail, LDAP e backup',
        13
      );

      const modules = [
        { title: 'Usuários & Perfis', desc: 'Cadastro, bloqueio, redefinição de senha e vínculo aos departamentos geridos.', color: C.blue, tag: 'RBAC' },
        { title: 'Manual de Permissões', desc: 'Matriz visual explicando cada permissão granular e o impacto por função.', color: C.purple, tag: 'MATRIZ' },
        { title: 'Departamentos', desc: 'Criação de setores, e-mail do gestor responsável e ativação/desativação.', color: C.cyan, tag: 'ESTRUTURA' },
        { title: 'Status de Escala', desc: 'Tipos customizados com cor, sigla, descrição e regras de contagem.', color: C.emerald, tag: 'CUSTOM' },
        { title: 'Regras da Escala', desc: 'Prazos de envio de gestores, visibilidade pública e fuso horário padrão.', color: C.amber, tag: 'REGRAS' },
        { title: 'E-mail & Fila SMTP', desc: 'Suporte a SMTP ou OAuth2, relatórios agendados e fila resiliente de retry.', color: C.rose, tag: 'NOTIF.' },
        { title: 'Diretório AD / LDAP', desc: 'Autenticação corporativa opcional com mapeamento automático de grupos.', color: C.navy, tag: 'SSO/LDAP' },
        { title: 'Backup & Recuperação', desc: 'Backups automáticos agendados, download em ZIP e restauração segura.', color: C.blueDark, tag: 'BACKUP' },
      ];

      modules.forEach((m, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const mx = 40 + col * 224;
        const my = 104 + row * 144;
        drawRoundedRect(doc, mx, my, 208, 128, 9, C.white, C.borderLight, 0.9);
        doc.save().rect(mx, my, 208, 5).fill(m.color).restore();
        drawPill(doc, mx + 14, my + 18, 72, 16, m.tag, '#F1F5F9', m.color, 6.6);
        drawText(doc, m.title, mx + 14, my + 44, 180, { size: 11.5, bold: true, color: C.navy, lineBreak: false });
        drawText(doc, m.desc, mx + 14, my + 66, 180, { size: 8.6, color: C.muted, lineGap: 2 });
      });

      // Bottom highlight strip
      drawRoundedRect(doc, 40, 412, 880, 74, 9, C.navy, null);
      drawText(doc, 'MONITORAMENTO DE DISPONIBILIDADE & FILA RESILIENTE', 60, 427, 600, {
        size: 8.5, bold: true, color: C.cyanBright, lineBreak: false,
      });
      drawText(
        doc,
        'O sistema monitora a saúde do servidor, da rede e do SMTP em segundo plano. Caso um serviço de e-mail oscile, nenhuma notificação é perdida: tudo entra automaticamente na fila de contingência com tentativas programadas.',
        60, 446, 840,
        { size: 9.5, color: C.slate200, lineGap: 2 }
      );
    }

    // =========================================================================
    // SLIDE 14 — INTEGRAÇÃO TOTVS RM, RECURSOS DE IA & ENCERRAMENTO
    // =========================================================================
    {
      addChrome(
        doc,
        '13 • Integrações & Futuro',
        'Integração ERP (TOTVS RM) & Recursos Inteligentes',
        'Sincronização corporativa de colaboradores, assistência por IA e próximos passos para implantação',
        14
      );

      // Left card: TOTVS RM
      drawRoundedRect(doc, 40, 108, 428, 250, 10, C.white, C.borderLight, 0.9);
      doc.save().rect(40, 108, 428, 5).fill(C.blue).restore();
      drawPill(doc, 58, 126, 134, 18, 'TOTVS RM • ONLINE', C.emeraldSoft, C.emerald, 7);
      drawText(doc, 'Integração Bidirecional com ERP', 58, 154, 388, { size: 13.5, bold: true, color: C.navy, lineBreak: false });
      const totvsPts = [
        'Sincronização automática (diária/semanal) ou manual de colaboradores e seções.',
        'Filtros inteligentes de escopo (somente cadastrados, por setor ou exclusão).',
        'Geração de layout de exportação pronto para o ponto e folha de pagamento.',
        'Aba exclusiva para auditoria das permissões totvs:manage e totvs:sync.',
        'Banner de alerta automático e e-mail em caso de falha de comunicação.',
      ];
      let ty1 = 186;
      totvsPts.forEach((p) => {
        doc.save().circle(62, ty1 + 4.5, 2).fill(C.blue).restore();
        drawText(doc, p, 70, ty1, 378, { size: 9.1, color: C.muted, lineGap: 1.8 });
        ty1 += 31;
      });

      // Right card: IA
      drawRoundedRect(doc, 492, 108, 428, 250, 10, C.white, C.borderLight, 0.9);
      doc.save().rect(492, 108, 428, 5).fill(C.purple).restore();
      drawPill(doc, 510, 126, 156, 18, 'INTELIGÊNCIA ARTIFICIAL', C.purpleSoft, C.purple, 7);
      drawText(doc, 'Produtividade & Automação', 510, 154, 388, { size: 13.5, bold: true, color: C.navy, lineBreak: false });
      const aiPts = [
        'Gerador de Escala por Linguagem Natural: descreva a regra e a IA preenche.',
        'Importação de PDF: extrai automaticamente nomes e setores de listas antigas.',
        'Resumo Executivo de Auditoria: transforma centenas de logs em leitura clara.',
        'Extração de Feriados a partir de decretos ou textos colados.',
        'Redação automática de alertas de cobrança para escalas incompletas.',
      ];
      let ty2 = 186;
      aiPts.forEach((p) => {
        doc.save().circle(514, ty2 + 4.5, 2).fill(C.purple).restore();
        drawText(doc, p, 522, ty2, 378, { size: 9.1, color: C.muted, lineGap: 1.8 });
        ty2 += 31;
      });

      // Closing banner
      drawRoundedRect(doc, 40, 382, 880, 106, 10, C.navy, null);
      drawText(doc, 'Pronto para Demonstração e Implantação', 66, 402, 580, {
        size: 19, bold: true, color: C.white, lineBreak: false,
      });
      drawText(
        doc,
        'Ambiente neutro de simulação totalmente navegável com dados fictícios realistas. Para produção, basta conectar MySQL, SMTP/OAuth2 e, opcionalmente, AD/LDAP, Gemini API e TOTVS RM.',
        66, 434, 590,
        { size: 9.8, color: C.slate300, lineGap: 2.5 }
      );
      drawRoundedRect(doc, 694, 418, 198, 36, 18, C.blue, null);
      drawText(doc, 'OBRIGADO!  •  DÚVIDAS?', 694, 431, 198, {
        size: 9.8, bold: true, color: C.white, align: 'center', lineBreak: false,
      });
    }

    doc.end();
  });
}

module.exports = { generatePdfPresentationBuffer };
