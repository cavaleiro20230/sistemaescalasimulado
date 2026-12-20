const PptxGenJS = require('pptxgenjs');
const AdmZip = require('adm-zip');

const C = {
  navy: '0F172A',
  navyLight: '1E293B',
  blue: '1D4ED8',
  blueSoft: 'DBEAFE',
  bluePale: 'EFF6FF',
  cyan: '0284C7',
  emerald: '059669',
  emeraldSoft: 'D1FAE5',
  amber: 'D97706',
  amberSoft: 'FEF3C7',
  purple: '7C3AED',
  purpleSoft: 'EDE9FE',
  rose: 'DC2626',
  roseSoft: 'FEE2E2',
  bg: 'F8FAFC',
  white: 'FFFFFF',
  border: 'CBD5E1',
  borderLight: 'E2E8F0',
  text: '0F172A',
  muted: '475569',
  subtle: '94A3B8',
};

const FONT = 'Arial';
const TOTAL_SLIDES = 14;

function addChrome(pres, slide, section, title, subtitle, slideNum) {
  slide.background = { color: C.bg };

  // Top accent line
  slide.addShape(pres.ShapeType.rect, {
    x: 0, y: 0, w: 13.333, h: 0.08,
    fill: { color: C.blue }, line: { type: 'none' },
  });

  // Section kicker
  slide.addText(section.toUpperCase(), {
    x: 0.55, y: 0.28, w: 9.5, h: 0.24,
    fontFace: FONT, fontSize: 10, bold: true, color: C.blue, charSpacing: 1.5,
  });

  // Title
  slide.addText(title, {
    x: 0.55, y: 0.50, w: 10.8, h: 0.44,
    fontFace: FONT, fontSize: 22, bold: true, color: C.navy,
  });

  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.55, y: 0.92, w: 11.2, h: 0.26,
      fontFace: FONT, fontSize: 11, color: C.muted,
    });
  }

  // Slide pill badge top-right
  slide.addShape(pres.ShapeType.roundRect, {
    x: 11.95, y: 0.38, w: 0.85, h: 0.34,
    fill: { color: C.bluePale }, line: { color: C.blueSoft, pt: 1 }, rectRadius: 0.08,
  });
  slide.addText(`${slideNum} / ${TOTAL_SLIDES}`, {
    x: 11.95, y: 0.38, w: 0.85, h: 0.34,
    fontFace: FONT, fontSize: 10, bold: true, color: C.blue,
    align: 'center', valign: 'middle',
  });

  // Footer
  slide.addShape(pres.ShapeType.line, {
    x: 0.55, y: 7.06, w: 12.23, h: 0,
    line: { color: C.borderLight, pt: 1 },
  });
  slide.addText('Empresa Modelo  •  Sistema de Gestão de Escalas Semanais (Modo Simulação)', {
    x: 0.55, y: 7.12, w: 9.0, h: 0.25,
    fontFace: FONT, fontSize: 9, color: C.subtle,
  });
  slide.addText(`Slide ${slideNum}`, {
    x: 11.2, y: 7.12, w: 1.58, h: 0.25,
    fontFace: FONT, fontSize: 9, color: C.subtle, align: 'right',
  });
}

function addBrowserFrame(pres, slide, x, y, w, h, urlText) {
  // Shadow frame
  slide.addShape(pres.ShapeType.roundRect, {
    x: x + 0.05, y: y + 0.06, w, h,
    fill: { color: 'E2E8F0' }, line: { type: 'none' }, rectRadius: 0.1,
  });
  // Main frame
  slide.addShape(pres.ShapeType.roundRect, {
    x, y, w, h,
    fill: { color: C.white }, line: { color: C.border, pt: 1 }, rectRadius: 0.1,
  });
  // Title bar
  slide.addShape(pres.ShapeType.rect, {
    x, y, w, h: 0.38,
    fill: { color: C.navy }, line: { type: 'none' },
  });
  // Traffic light dots
  [C.rose, C.amber, C.emerald].forEach((dotColor, i) => {
    slide.addShape(pres.ShapeType.ellipse, {
      x: x + 0.18 + i * 0.2, y: y + 0.13, w: 0.11, h: 0.11,
      fill: { color: dotColor }, line: { type: 'none' },
    });
  });
  // URL pill
  slide.addShape(pres.ShapeType.roundRect, {
    x: x + 0.9, y: y + 0.08, w: w - 1.2, h: 0.22,
    fill: { color: C.navyLight }, line: { type: 'none' }, rectRadius: 0.06,
  });
  slide.addText(urlText, {
    x: x + 1.0, y: y + 0.08, w: w - 1.4, h: 0.22,
    fontFace: FONT, fontSize: 8.5, color: 'CBD5E1', valign: 'middle',
  });
}

function addInfoColumn(pres, slide, x, y, w, h, blocks) {
  let cursorY = y;
  blocks.forEach((b) => {
    const blockH = b.height || 1.45;
    slide.addShape(pres.ShapeType.roundRect, {
      x, y: cursorY, w, h: blockH,
      fill: { color: b.bg || C.white },
      line: { color: b.border || C.borderLight, pt: 1 },
      rectRadius: 0.08,
    });
    // Left color accent bar
    slide.addShape(pres.ShapeType.rect, {
      x, y: cursorY + 0.12, w: 0.07, h: blockH - 0.24,
      fill: { color: b.accent || C.blue }, line: { type: 'none' },
    });
    slide.addText(b.title, {
      x: x + 0.22, y: cursorY + 0.12, w: w - 0.35, h: 0.26,
      fontFace: FONT, fontSize: 11.5, bold: true, color: b.titleColor || C.navy,
    });
    if (Array.isArray(b.bullets)) {
      const textItems = b.bullets.map((line) => ({
        text: line,
        options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10, color: C.muted, paraSpaceAfter: 4 },
      }));
      slide.addText(textItems, {
        x: x + 0.22, y: cursorY + 0.42, w: w - 0.36, h: blockH - 0.5,
        valign: 'top',
      });
    } else {
      slide.addText(b.text || '', {
        x: x + 0.22, y: cursorY + 0.42, w: w - 0.36, h: blockH - 0.52,
        fontFace: FONT, fontSize: 10, color: C.muted, valign: 'top', lineSpacingMultiple: 1.18,
      });
    }
    cursorY += blockH + 0.18;
  });
}

function addPill(pres, slide, x, y, w, h, label, bgColor, textColor, fontSize = 8.5) {
  slide.addShape(pres.ShapeType.roundRect, {
    x, y, w, h,
    fill: { color: bgColor }, line: { type: 'none' }, rectRadius: 0.05,
  });
  slide.addText(label, {
    x, y, w, h,
    fontFace: FONT, fontSize, bold: true, color: textColor,
    align: 'center', valign: 'middle',
  });
}

async function generatePresentationBuffer(state) {
  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE';
  pres.author = 'Empresa Modelo';
  pres.company = 'Empresa Modelo';
  pres.subject = 'Apresentação Funcional — Sistema de Gestão de Escalas Semanais';
  pres.title = 'Sistema de Gestão de Escalas Semanais — Empresa Modelo';

  const collabCount = state?.collaborators?.length || 24;
  const deptCount = state?.departments?.length || 6;
  const statusCount = state?.statuses?.length || 9;
  const holidayCount = state?.holidays?.length || 14;
  const permCount = state?.permissions?.length || 24;
  const userCount = state?.users?.length || 5;

  // =========================================================================
  // SLIDE 1 — CAPA EXECUTIVA
  // =========================================================================
  {
    const s = pres.addSlide();
    s.background = { color: C.navy };

    // Geometric background accents
    s.addShape(pres.ShapeType.rect, {
      x: 8.6, y: 0, w: 4.733, h: 7.5,
      fill: { color: '13213C' }, line: { type: 'none' },
    });
    s.addShape(pres.ShapeType.ellipse, {
      x: 9.2, y: 1.0, w: 5.2, h: 5.2,
      fill: { color: '1E3A8A', transparency: 72 }, line: { type: 'none' },
    });
    s.addShape(pres.ShapeType.rect, {
      x: 0.75, y: 1.55, w: 0.95, h: 0.08,
      fill: { color: '38BDF8' }, line: { type: 'none' },
    });

    // Badge
    addPill(pres, s, 0.75, 1.05, 3.15, 0.36, 'APRESENTAÇÃO DO PROJETO • 2026', '1E3A8A', 'BAE6FD', 9);

    s.addText('Sistema de Gestão de\nEscalas Semanais', {
      x: 0.75, y: 1.85, w: 7.6, h: 1.65,
      fontFace: FONT, fontSize: 40, bold: true, color: C.white, lineSpacingMultiple: 1.08,
    });

    s.addText('Controle integrado de trabalho presencial, home office, férias, feriados, aprovações, auditoria e BI gerencial em uma única plataforma web.', {
      x: 0.75, y: 3.65, w: 7.2, h: 0.95,
      fontFace: FONT, fontSize: 15, color: 'CBD5E1', lineSpacingMultiple: 1.25,
    });

    // Right side visual mini-cards
    const highlights = [
      { k: `${collabCount}`, label: 'Colaboradores\n(Simulação)', c: '38BDF8' },
      { k: `${deptCount}`, label: 'Setores /\nDepartamentos', c: '34D399' },
      { k: `${statusCount}`, label: 'Status e Regras\nCustomizáveis', c: 'FBBF24' },
      { k: `${permCount}`, label: 'Permissões\nRBAC Granulares', c: 'A78BFA' },
    ];
    highlights.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 9.15 + col * 1.92;
      const cy = 1.9 + row * 1.68;
      s.addShape(pres.ShapeType.roundRect, {
        x: cx, y: cy, w: 1.72, h: 1.45,
        fill: { color: C.navyLight }, line: { color: '334155', pt: 1 }, rectRadius: 0.12,
      });
      s.addText(item.k, {
        x: cx, y: cy + 0.22, w: 1.72, h: 0.58,
        fontFace: FONT, fontSize: 32, bold: true, color: item.c, align: 'center',
      });
      s.addText(item.label, {
        x: cx + 0.1, y: cy + 0.82, w: 1.52, h: 0.5,
        fontFace: FONT, fontSize: 10, color: 'CBD5E1', align: 'center',
      });
    });

    // Bottom metadata
    s.addShape(pres.ShapeType.line, {
      x: 0.75, y: 6.25, w: 7.4, h: 0, line: { color: '334155', pt: 1 },
    });
    s.addText('Empresa Modelo  •  Guia Completo de Telas e Funcionalidades', {
      x: 0.75, y: 6.45, w: 7.4, h: 0.35,
      fontFace: FONT, fontSize: 12, color: '94A3B8',
    });
    s.addText('Versão Neutra — Ambiente de Simulação', {
      x: 9.15, y: 6.45, w: 3.6, h: 0.35,
      fontFace: FONT, fontSize: 11, color: '94A3B8', align: 'right',
    });

    s.addNotes('Capa executiva do Sistema de Gestão de Escalas Semanais (Empresa Modelo). Apresenta os números atuais do ambiente de simulação e os objetivos da plataforma.');
  }

  // =========================================================================
  // SLIDE 2 — VISÃO GERAL & FLUXO OPERACIONAL
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '01 • Visão Geral', 'Por que este sistema existe e como funciona', 'Fluxo ponta a ponta da elaboração da escala semanal até os indicadores executivos e auditoria', 2);

    // 4-step process flow across top
    const steps = [
      { n: '1', t: 'Planejar & Editar', d: 'Gestor monta a semana com status, férias e feriados automáticos.', color: C.blue, soft: C.bluePale },
      { n: '2', t: 'Validar & Aprovar', d: 'Solicitação por e-mail com link assinado e checagem de pendências.', color: C.amber, soft: C.amberSoft },
      { n: '3', t: 'Publicar Oficial', d: 'Versão congelada (v1, v2...), PDF comprovante e consulta pública.', color: C.emerald, soft: C.emeraldSoft },
      { n: '4', t: 'Analisar & Auditar', d: 'BI de Ocupação, Carga Híbrida, SLA de gestores e trilha completa.', color: C.purple, soft: C.purpleSoft },
    ];
    steps.forEach((st, idx) => {
      const sx = 0.55 + idx * 3.12;
      s.addShape(pres.ShapeType.roundRect, {
        x: sx, y: 1.55, w: 2.86, h: 2.05,
        fill: { color: C.white }, line: { color: C.borderLight, pt: 1.2 }, rectRadius: 0.1,
      });
      s.addShape(pres.ShapeType.ellipse, {
        x: sx + 0.22, y: 1.78, w: 0.48, h: 0.48,
        fill: { color: st.color }, line: { type: 'none' },
      });
      s.addText(st.n, {
        x: sx + 0.22, y: 1.78, w: 0.48, h: 0.48,
        fontFace: FONT, fontSize: 16, bold: true, color: C.white, align: 'center', valign: 'middle',
      });
      s.addText(st.t, {
        x: sx + 0.22, y: 2.40, w: 2.42, h: 0.34,
        fontFace: FONT, fontSize: 13.5, bold: true, color: C.navy,
      });
      s.addText(st.d, {
        x: sx + 0.22, y: 2.78, w: 2.42, h: 0.65,
        fontFace: FONT, fontSize: 10, color: C.muted, lineSpacingMultiple: 1.2,
      });
      if (idx < 3) {
        s.addText('➔', {
          x: sx + 2.86, y: 2.38, w: 0.26, h: 0.4,
          fontFace: FONT, fontSize: 16, bold: true, color: C.subtle, align: 'center', valign: 'middle',
        });
      }
    });

    // Bottom 3 architecture cards
    const cards = [
      {
        title: 'Perfis de Acesso (RBAC)',
        accent: C.blue,
        items: [
          'Super Admin: controle total e infraestrutura',
          'Administrador: usuários, setores, status e relatórios',
          'Gestor de Setor: edita/publica apenas seus setores',
          'Consulta / Público: leitura segura sem edição',
        ],
      },
      {
        title: 'Arquitetura Moderna',
        accent: C.cyan,
        items: [
          'Frontend: React 19 + TypeScript + Tailwind + Recharts',
          'Backend: Node.js + Express + API REST segura (JWT)',
          'Banco: MySQL/MariaDB em produção ou Memória em simulação',
          'Exportações: PDF (jsPDF), CSV e Backup compactado (.ZIP)',
        ],
      },
      {
        title: 'Diferenciais Corporativos',
        accent: C.emerald,
        items: [
          'Regras automáticas: Feriado > Férias > Escala manual',
          'Auditoria pós-publicação com justificativa obrigatória',
          'Fila de e-mails resiliente com retry automático',
          'Integração pronta com AD/LDAP e ERP TOTVS RM',
        ],
      },
    ];
    cards.forEach((c, idx) => {
      const cx = 0.55 + idx * 4.16;
      s.addShape(pres.ShapeType.roundRect, {
        x: cx, y: 3.95, w: 3.91, h: 2.75,
        fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.1,
      });
      s.addShape(pres.ShapeType.rect, {
        x: cx, y: 3.95, w: 3.91, h: 0.08,
        fill: { color: c.accent }, line: { type: 'none' },
      });
      s.addText(c.title, {
        x: cx + 0.24, y: 4.18, w: 3.43, h: 0.34,
        fontFace: FONT, fontSize: 13.5, bold: true, color: C.navy,
      });
      s.addText(
        c.items.map((t) => ({
          text: t,
          options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 7 },
        })),
        { x: cx + 0.24, y: 4.62, w: 3.43, h: 1.9, valign: 'top' }
      );
    });

    s.addNotes('Este slide resume o ciclo de vida completo de uma escala semanal e a base tecnológica que sustenta a operação tanto em produção quanto em modo simulação.');
  }

  // =========================================================================
  // SLIDE 3 — TELA DE LOGIN & ACESSO SEGURO
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '02 • Autenticação & Entrada', 'Tela de Login & Acesso Seguro', 'Autenticação unificada, troca obrigatória de senha, consulta pública e contas rápidas de demonstração', 3);

    addBrowserFrame(pres, s, 0.55, 1.42, 7.1, 5.3, 'https://escalas.empresa.exemplo.br/login');
    // Dark backdrop simulation
    s.addShape(pres.ShapeType.rect, {
      x: 0.55, y: 1.80, w: 7.1, h: 4.92,
      fill: { color: '1E293B' }, line: { type: 'none' },
    });
    // Login white card
    s.addShape(pres.ShapeType.roundRect, {
      x: 2.35, y: 2.02, w: 3.5, h: 4.35,
      fill: { color: C.white }, line: { type: 'none' }, rectRadius: 0.16,
    });
    // Icon badge
    s.addShape(pres.ShapeType.roundRect, {
      x: 3.78, y: 2.18, w: 0.64, h: 0.64,
      fill: { color: C.blue }, line: { type: 'none' }, rectRadius: 0.12,
    });
    s.addText('EM', {
      x: 3.78, y: 2.18, w: 0.64, h: 0.64,
      fontFace: FONT, fontSize: 16, bold: true, color: C.white, align: 'center', valign: 'middle',
    });
    s.addText('Acesso ao Sistema', {
      x: 2.55, y: 2.88, w: 3.1, h: 0.3,
      fontFace: FONT, fontSize: 13, bold: true, color: C.navy, align: 'center',
    });
    s.addText('Gestão e Controle — Empresa Modelo', {
      x: 2.55, y: 3.16, w: 3.1, h: 0.2,
      fontFace: FONT, fontSize: 8.2, color: C.subtle, align: 'center',
    });
    // Form fields
    s.addText('USUÁRIO', { x: 2.65, y: 3.45, w: 2.0, h: 0.18, fontFace: FONT, fontSize: 7.5, bold: true, color: C.muted });
    s.addShape(pres.ShapeType.roundRect, { x: 2.65, y: 3.63, w: 2.9, h: 0.32, fill: { color: C.bg }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.05 });
    s.addText('admin.user', { x: 2.75, y: 3.63, w: 2.7, h: 0.32, fontFace: FONT, fontSize: 9, color: C.text, valign: 'middle' });

    s.addText('SENHA', { x: 2.65, y: 4.03, w: 1.5, h: 0.18, fontFace: FONT, fontSize: 7.5, bold: true, color: C.muted });
    s.addText('Esqueceu a senha?', { x: 4.15, y: 4.03, w: 1.4, h: 0.18, fontFace: FONT, fontSize: 7.2, color: C.blue, align: 'right' });
    s.addShape(pres.ShapeType.roundRect, { x: 2.65, y: 4.21, w: 2.9, h: 0.32, fill: { color: C.bg }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.05 });
    s.addText('••••••••', { x: 2.75, y: 4.21, w: 2.7, h: 0.32, fontFace: FONT, fontSize: 9, color: C.text, valign: 'middle' });

    // Primary button
    s.addShape(pres.ShapeType.roundRect, { x: 2.65, y: 4.66, w: 2.9, h: 0.36, fill: { color: C.blue }, line: { type: 'none' }, rectRadius: 0.07 });
    s.addText('Entrar no Sistema', { x: 2.65, y: 4.66, w: 2.9, h: 0.36, fontFace: FONT, fontSize: 9.5, bold: true, color: C.white, align: 'center', valign: 'middle' });

    // Demo pills
    s.addText('CONTAS DE TESTE (SIMULAÇÃO)', { x: 2.65, y: 5.10, w: 2.9, h: 0.18, fontFace: FONT, fontSize: 6.8, bold: true, color: C.amber, align: 'center' });
    addPill(pres, s, 2.65, 5.30, 1.4, 0.24, 'Super Admin', C.amberSoft, '92400E', 7.2);
    addPill(pres, s, 4.15, 5.30, 1.4, 0.24, 'Administrador', C.amberSoft, '92400E', 7.2);
    addPill(pres, s, 2.65, 5.58, 1.4, 0.24, 'Gestor TI', C.bg, C.muted, 7.2);
    addPill(pres, s, 4.15, 5.58, 1.4, 0.24, 'Gestor RH', C.bg, C.muted, 7.2);

    // Public button
    s.addShape(pres.ShapeType.roundRect, { x: 2.65, y: 5.93, w: 2.9, h: 0.28, fill: { color: C.white }, line: { color: C.border, pt: 1 }, rectRadius: 0.06 });
    s.addText('Visualizar Escalas Públicas', { x: 2.65, y: 5.93, w: 2.9, h: 0.28, fontFace: FONT, fontSize: 8, bold: true, color: C.muted, align: 'center', valign: 'middle' });

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'Objetivo da Tela',
        accent: C.blue,
        height: 1.32,
        text: 'Porta de entrada segura do sistema. Permite personalizar nome da organização, logotipo, fundo e link de intranet diretamente pelo painel administrativo.',
      },
      {
        title: 'Recursos de Segurança & UX',
        accent: C.emerald,
        height: 2.02,
        bullets: [
          'Autenticação JWT com suporte a Active Directory / LDAP',
          'Recuperação de senha por e-mail institucional',
          'Fluxo de troca obrigatória de senha no 1º acesso',
          'Visualização pública sem login (somente leitura)',
          'Atalhos de teste no modo simulação para cada perfil',
        ],
      },
      {
        title: 'Perfis Disponíveis na Simulação',
        accent: C.amber,
        height: 1.60,
        bullets: [
          'super.admin — acesso total ao sistema',
          'admin.user — gestão operacional completa',
          'gestor.ti / gestor.rh — visão restrita ao setor',
          'consulta.dir — visualização executiva sem edição',
        ],
      },
    ]);

    s.addNotes('Mostre a tela de login neutra, destacando a possibilidade de personalização visual (White-Label) e os 5 perfis RBAC prontos para teste.');
  }

  // =========================================================================
  // SLIDE 4 — CONSULTA PÚBLICA DE ESCALAS
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '03 • Acesso Público', 'Consulta Pública de Escalas', 'Qualquer colaborador consulta rapidamente quem está presencial, em home office, de férias ou em feriado', 4);

    addBrowserFrame(pres, s, 0.55, 1.42, 7.1, 5.3, 'https://escalas.empresa.exemplo.br/publico');
    // Header strip
    s.addShape(pres.ShapeType.rect, { x: 0.55, y: 1.80, w: 7.1, h: 0.44, fill: { color: C.navyLight }, line: { type: 'none' } });
    s.addText('SISTEMA DE ESCALAS  •  CONSULTA PÚBLICA', { x: 0.78, y: 1.80, w: 4.5, h: 0.44, fontFace: FONT, fontSize: 9.5, bold: true, color: C.white, valign: 'middle' });
    addPill(pres, s, 6.25, 1.89, 1.2, 0.25, 'Somente Leitura', '334155', 'E2E8F0', 7.5);

    // Filter bar
    s.addShape(pres.ShapeType.roundRect, { x: 0.78, y: 2.38, w: 6.64, h: 0.48, fill: { color: C.bg }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.06 });
    s.addText('‹  Semana: 21/12 a 27/12/2026  ›', { x: 0.92, y: 2.38, w: 2.8, h: 0.48, fontFace: FONT, fontSize: 9, bold: true, color: C.navy, valign: 'middle' });
    addPill(pres, s, 4.15, 2.48, 1.45, 0.28, 'Setor: TODOS', C.white, C.muted, 8);
    addPill(pres, s, 5.72, 2.48, 1.55, 0.28, 'Buscar colaborador...', C.white, C.subtle, 7.8);

    // Summary KPI cards
    const pubCards = [
      { label: 'Presencial (Sede)', count: '14', sub: 'Ver lista ↗', bg: C.bluePale, fg: C.blue, bd: C.blueSoft },
      { label: 'Home Office', count: '7', sub: 'Ver lista ↗', bg: C.emeraldSoft, fg: C.emerald, bd: 'A7F3D0' },
      { label: 'Férias / Licenças', count: '2', sub: 'Ver lista ↗', bg: C.amberSoft, fg: C.amber, bd: 'FDE68A' },
      { label: 'Feriados na Semana', count: '1', sub: 'Natal (25/12)', bg: C.purpleSoft, fg: C.purple, bd: 'DDD6FE' },
    ];
    pubCards.forEach((pc, idx) => {
      const px = 0.78 + idx * 1.69;
      s.addShape(pres.ShapeType.roundRect, { x: px, y: 3.00, w: 1.56, h: 1.05, fill: { color: pc.bg }, line: { color: pc.bd, pt: 1 }, rectRadius: 0.08 });
      s.addText(pc.count, { x: px, y: 3.09, w: 1.56, h: 0.44, fontFace: FONT, fontSize: 22, bold: true, color: pc.fg, align: 'center' });
      s.addText(pc.label, { x: px + 0.06, y: 3.53, w: 1.44, h: 0.22, fontFace: FONT, fontSize: 7.5, bold: true, color: C.navy, align: 'center' });
      s.addText(pc.sub, { x: px + 0.06, y: 3.76, w: 1.44, h: 0.18, fontFace: FONT, fontSize: 7.2, color: pc.fg, align: 'center' });
    });

    // Mini schedule preview table
    const pubRows = [
      ['Colaborador', 'Setor', 'SEG', 'TER', 'QUA', 'QUI', 'SEX'],
      ['Ana Paula Silva', 'TI', 'HOME', 'PRES.', 'PRES.', 'PRES.', 'FER.'],
      ['Bruno Rocha', 'TI', 'PRES.', 'HOME', 'PRES.', 'HOME', 'FER.'],
      ['Eduardo Santos', 'TI', 'FÉRIAS', 'FÉRIAS', 'FÉRIAS', 'FÉRIAS', 'FER.'],
      ['Fernanda Costa', 'RH', 'PRES.', 'PRES.', 'PRES.', 'HOME', 'FER.'],
      ['Ricardo Oliveira', 'FIN.', 'HOME', 'PRES.', 'PRES.', 'HOME', 'FER.'],
    ];
    s.addTable(
      pubRows.map((row, rIdx) =>
        row.map((cell, cIdx) => ({
          text: cell,
          options: {
            fontFace: FONT,
            fontSize: rIdx === 0 ? 8 : 7.8,
            bold: rIdx === 0 || cIdx >= 2,
            align: cIdx >= 2 ? 'center' : 'left',
            color:
              rIdx === 0 ? C.white
                : cell === 'PRES.' ? C.blue
                  : cell === 'HOME' ? C.emerald
                    : cell === 'FÉRIAS' ? '92400E'
                      : cell === 'FER.' ? C.purple
                        : C.text,
            fill: {
              color:
                rIdx === 0 ? C.navy
                  : cell === 'PRES.' ? C.bluePale
                    : cell === 'HOME' ? C.emeraldSoft
                      : cell === 'FÉRIAS' ? C.amberSoft
                        : cell === 'FER.' ? C.purpleSoft
                          : rIdx % 2 === 0 ? C.bg : C.white,
            },
            border: { color: C.borderLight, pt: 0.5 },
          },
        }))
      ),
      { x: 0.78, y: 4.22, w: 6.64, h: 2.25, colW: [1.85, 0.94, 0.77, 0.77, 0.77, 0.77, 0.77] }
    );

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'Transparência Sem Login',
        accent: C.blue,
        height: 1.45,
        text: 'Ideal para disponibilizar na intranet corporativa. Colaboradores e recepção consultam rapidamente quem estará na sede ou remoto no dia sem precisar de conta ou senha.',
      },
      {
        title: 'O que o Usuário Encontra',
        accent: C.emerald,
        height: 2.0,
        bullets: [
          'Cartões de resumo clicáveis com lista de nomes por dia',
          'Filtro dinâmico por setor e busca por colaborador',
          'Navegação entre semanas com calendário de feriados',
          'Destaque visual automático para férias e feriados',
          'Opção para ocultar/exibir totais (configurável pelo admin)',
        ],
      },
      {
        title: 'Segurança Garantida',
        accent: C.purple,
        height: 1.49,
        text: 'A rota pública expõe apenas status da escala, nomes e setores. Nenhuma informação sensível, auditoria, e-mail de gestão ou botão de edição fica disponível.',
      },
    ]);

    s.addNotes('A consulta pública reduz drasticamente perguntas internas sobre quem está presencial ou remoto e mantém proteção total de dados administrativos.');
  }

  // =========================================================================
  // SLIDE 5 — DASHBOARD EXECUTIVO & INDICADORES DIÁRIOS
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '04 • Visão Executiva', 'Dashboard Executivo & Indicadores do Dia', 'Resumo imediato de presença diária, comparação semanal e modal de detalhamento de pessoas', 5);

    addBrowserFrame(pres, s, 0.55, 1.42, 7.1, 5.3, 'https://escalas.empresa.exemplo.br/dashboard');
    // KPI row
    const kpis = [
      { label: 'Presencial Hoje', val: '15', pct: '62.5%', color: C.blue, bg: C.bluePale },
      { label: 'Home Office Hoje', val: '7', pct: '29.2%', color: C.emerald, bg: C.emeraldSoft },
      { label: 'Ausências / Férias', val: '2', pct: '8.3%', color: C.amber, bg: C.amberSoft },
    ];
    kpis.forEach((k, idx) => {
      const kx = 0.78 + idx * 2.26;
      s.addShape(pres.ShapeType.roundRect, { x: kx, y: 1.98, w: 2.1, h: 1.05, fill: { color: k.bg }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.08 });
      s.addText(k.label, { x: kx + 0.16, y: 2.1, w: 1.78, h: 0.22, fontFace: FONT, fontSize: 8.5, bold: true, color: C.muted });
      s.addText(k.val, { x: kx + 0.16, y: 2.34, w: 0.9, h: 0.48, fontFace: FONT, fontSize: 26, bold: true, color: k.color });
      addPill(pres, s, kx + 1.25, 2.48, 0.7, 0.26, k.pct, C.white, k.color, 8);
    });

    // Native Bar Chart inside browser frame
    s.addShape(pres.ShapeType.roundRect, { x: 0.78, y: 3.20, w: 4.18, h: 3.28, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.08 });
    s.addText('Distribuição Semanal (Presencial vs. Home)', { x: 0.95, y: 3.30, w: 3.8, h: 0.24, fontFace: FONT, fontSize: 9.2, bold: true, color: C.navy });
    s.addChart(
      pres.ChartType.bar,
      [
        { name: 'Presencial', labels: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'], values: [12, 16, 20, 15, 10] },
        { name: 'Home Office', labels: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'], values: [10, 6, 2, 7, 12] },
      ],
      {
        x: 0.88, y: 3.60, w: 3.98, h: 2.75,
        barGrouping: 'clustered',
        chartColors: [C.blue, C.emerald],
        showLegend: true, legendPos: 'b', legendFontSize: 8,
        catAxisLabelFontSize: 8.5, valAxisLabelFontSize: 8,
        valGridLine: { color: 'E2E8F0', pt: 0.5 },
        showValue: false,
      }
    );

    // Native Doughnut Chart
    s.addShape(pres.ShapeType.roundRect, { x: 5.12, y: 3.20, w: 2.30, h: 3.28, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.08 });
    s.addText('Composição Geral', { x: 5.25, y: 3.30, w: 2.04, h: 0.24, fontFace: FONT, fontSize: 9.2, bold: true, color: C.navy, align: 'center' });
    s.addChart(
      pres.ChartType.doughnut,
      [{ name: 'Composição', labels: ['Presencial', 'Home', 'Outros'], values: [62, 29, 9] }],
      {
        x: 5.22, y: 3.62, w: 2.1, h: 2.55,
        chartColors: [C.blue, C.emerald, C.amber],
        holeSize: 55, showLegend: true, legendPos: 'b', legendFontSize: 7.8,
        showPercent: true, dataLabelFontSize: 8, dataLabelColor: C.white,
      }
    );

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'Monitoramento em Tempo Real',
        accent: C.blue,
        height: 1.45,
        text: 'Consolida instantaneamente a distribuição da equipe na semana selecionada, respeitando filtros de setor e permissões do usuário logado.',
      },
      {
        title: 'Interatividade com 1 Clique',
        accent: C.emerald,
        height: 2.0,
        bullets: [
          'Clique em qualquer KPI ou barra para abrir a lista de pessoas',
          'Modal com busca, filtro por setor e cópia rápida da lista',
          'Gráficos responsivos renderizados via Recharts',
          'Adaptação automática ao Modo Claro e Modo Escuro',
          'Destaque visual para o dia fixo presencial da semana',
        ],
      },
      {
        title: 'Valor Gerencial',
        accent: C.cyan,
        height: 1.49,
        text: 'Facilita o planejamento de salas, estações de trabalho, reuniões presenciais e logística de infraestrutura logo ao abrir o sistema.',
      },
    ]);

    s.addNotes('Os gráficos deste slide são gráficos nativos do PowerPoint — totalmente editáveis pelo usuário. Na aplicação real, todos os KPIs são clicáveis.');
  }

  // =========================================================================
  // SLIDE 6 — GRADE SEMANAL & AÇÕES EM LOTE
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '05 • Operação Diária', 'Grade Semanal de Escalas & Ações em Lote', 'Principal tela de trabalho dos gestores: edição rápida, alertas de regras, comentários e cópia inteligente', 6);

    addBrowserFrame(pres, s, 0.55, 1.42, 7.1, 5.3, 'https://escalas.empresa.exemplo.br/escala');
    // Control bar
    s.addShape(pres.ShapeType.roundRect, { x: 0.72, y: 1.94, w: 6.76, h: 0.44, fill: { color: C.bg }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.06 });
    addPill(pres, s, 0.82, 2.03, 1.25, 0.26, '+ Colaborador', C.blue, C.white, 7.6);
    addPill(pres, s, 2.15, 2.03, 1.25, 0.26, 'Copiar Última', C.white, C.navy, 7.5);
    addPill(pres, s, 3.48, 2.03, 1.1, 0.26, 'Férias', C.amberSoft, '92400E', 7.5);
    addPill(pres, s, 4.66, 2.03, 1.32, 0.26, 'Salvar Rascunho', C.emerald, C.white, 7.4);
    addPill(pres, s, 6.06, 2.03, 1.32, 0.26, 'Publicar Oficial', C.navy, C.white, 7.4);

    // Grid table
    const gridRows = [
      ['☑', 'Colaborador', 'Setor', 'SEG', 'TER', 'QUA*', 'QUI', 'SEX'],
      ['☑', 'Ana Paula Silva', 'TI', 'HOME', 'PRES. 💬', 'PRES.', 'PRES.', 'HOME'],
      ['☑', 'Bruno Henrique', 'TI', 'PRES.', 'HOME', 'PRES.', 'HOME', 'PRES.'],
      ['☐', 'Carlos Mendes', 'TI', 'PRES.', 'PRES.', 'PRES.', 'HOME', 'HOME'],
      ['☐', 'Daniela Martins', 'TI', 'HOME', 'HOME', 'PRES.', 'PRES.', 'PRES.'],
      ['☐', 'Eduardo Santos', 'TI', 'FÉRIAS', 'FÉRIAS', 'FÉRIAS', 'FÉRIAS', 'FÉRIAS'],
      ['☐', 'Gabriel Lima', 'RH', 'PRES.', 'PRES.', 'PRES.', 'ATEST.', 'HOME'],
    ];
    s.addTable(
      gridRows.map((row, rIdx) =>
        row.map((cell, cIdx) => {
          const isPres = cell.startsWith('PRES.');
          const isHome = cell === 'HOME';
          const isFer = cell === 'FÉRIAS';
          const isAt = cell === 'ATEST.';
          return {
            text: cell,
            options: {
              fontFace: FONT,
              fontSize: rIdx === 0 ? 7.8 : 7.5,
              bold: rIdx === 0 || cIdx >= 3,
              align: cIdx === 0 || cIdx >= 3 ? 'center' : 'left',
              color:
                rIdx === 0 ? C.white
                  : isPres ? C.blue
                    : isHome ? C.emerald
                      : isFer ? '92400E'
                        : isAt ? C.rose
                          : C.text,
              fill: {
                color:
                  rIdx === 0 ? (cIdx === 5 ? C.blue : C.navy)
                    : isPres ? C.bluePale
                      : isHome ? C.emeraldSoft
                        : isFer ? C.amberSoft
                          : isAt ? C.roseSoft
                            : rIdx % 2 === 0 ? C.bg : C.white,
              },
              border: { color: C.borderLight, pt: 0.5 },
            },
          };
        })
      ),
      { x: 0.72, y: 2.52, w: 6.76, h: 2.9, colW: [0.38, 1.56, 0.62, 0.84, 0.84, 0.84, 0.84, 0.84] }
    );

    // Totais row strip
    s.addShape(pres.ShapeType.roundRect, { x: 0.72, y: 5.52, w: 6.76, h: 0.44, fill: { color: C.bluePale }, line: { color: C.blueSoft, pt: 1 }, rectRadius: 0.05 });
    s.addText('TOTAIS DIÁRIOS:   SEG: 2 Pres / 2 Home   •   TER: 2 Pres / 2 Home   •   QUA*: 5 Pres   •   QUI: 2 Pres / 2 Home   •   SEX: 1 Pres / 3 Home', {
      x: 0.82, y: 5.52, w: 6.56, h: 0.44, fontFace: FONT, fontSize: 7.4, bold: true, color: C.navy, valign: 'middle',
    });

    // Bulk action floating bar mockup
    s.addShape(pres.ShapeType.roundRect, { x: 1.45, y: 6.08, w: 5.3, h: 0.44, fill: { color: C.navy }, line: { type: 'none' }, rectRadius: 0.1 });
    s.addText('2 selecionados  |  De: SEG  até: SEX  |  Status: HOME  |  Aplicar em Lote', {
      x: 1.6, y: 6.08, w: 5.0, h: 0.44, fontFace: FONT, fontSize: 8.2, bold: true, color: C.white, align: 'center', valign: 'middle',
    });

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'Edição Ágil e Intuitiva',
        accent: C.blue,
        height: 1.82,
        bullets: [
          'Alteração de status por célula com cores configuráveis',
          'Observações/comentários por dia (salvos imediatamente)',
          'Clonar colaborador com sua escala completa em 1 clique',
          'Copiar automaticamente a última escala publicada do setor',
          'Totais diários recalculados em tempo real no rodapé',
        ],
      },
      {
        title: 'Barra de Ações em Lote',
        accent: C.navy,
        height: 1.4,
        text: 'Selecione vários colaboradores e aplique um mesmo status para um intervalo inteiro de dias (ex.: Segunda a Sexta) em segundos — ideal para semanas padrão ou feriados.',
      },
      {
        title: 'Regras & Alertas Automáticos',
        accent: C.amber,
        height: 1.72,
        bullets: [
          'Aviso de Home Office na segunda e sexta simultaneamente',
          'Destaque automático de trabalho marcado em dia de feriado',
          'Precedência automática: Feriado > Férias > Escala manual',
          'Campo de justificativa quando editado após publicação',
        ],
      },
    ]);

    s.addNotes('Destaque a velocidade operacional: copiar última semana + aplicar em lote + comentários por célula tornam o preenchimento semanal questão de minutos.');
  }

  // =========================================================================
  // SLIDE 7 — FÉRIAS & FERIADOS
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '06 • Calendário & Ausências', 'Gestão de Férias Programadas & Feriados', 'Automatize o preenchimento da escala e evite erros manuais com feriados oficiais e períodos de férias', 7);

    // Left top mockup: Férias Modal
    addBrowserFrame(pres, s, 0.55, 1.42, 7.1, 2.55, 'Módulo de Férias & Ausências Programadas');
    const vacRows = [
      ['Colaborador', 'Setor', 'Início', 'Término', 'Status', 'Observação'],
      ['Eduardo Santos', 'TI', '21/12/2026', '01/01/2027', 'FÉRIAS', '1º período regulamentar'],
      ['Lucas Carvalho', 'FINANC.', '04/01/2027', '15/01/2027', 'FÉRIAS', 'Férias programadas 15d'],
      ['Felipe Araujo', 'PROJETOS', '14/12/2026', '18/12/2026', 'FÉRIAS', 'Recesso programado'],
    ];
    s.addTable(
      vacRows.map((row, rIdx) =>
        row.map((cell) => ({
          text: cell,
          options: {
            fontFace: FONT, fontSize: 7.8,
            bold: rIdx === 0 || cell === 'FÉRIAS',
            align: cell === 'FÉRIAS' ? 'center' : 'left',
            color: rIdx === 0 ? C.white : cell === 'FÉRIAS' ? '92400E' : C.text,
            fill: { color: rIdx === 0 ? C.navy : cell === 'FÉRIAS' ? C.amberSoft : rIdx % 2 === 0 ? C.bg : C.white },
            border: { color: C.borderLight, pt: 0.5 },
          },
        }))
      ),
      { x: 0.75, y: 1.98, w: 6.7, h: 1.42, colW: [1.35, 0.78, 0.9, 0.9, 0.85, 1.92] }
    );
    addPill(pres, s, 0.75, 3.52, 2.1, 0.28, '+ Nova Programação de Férias', C.amber, C.white, 7.6);
    addPill(pres, s, 3.0, 3.52, 2.1, 0.28, 'Reaplicar nas Escalas', C.bluePale, C.blue, 7.6);

    // Left bottom mockup: Feriados
    addBrowserFrame(pres, s, 0.55, 4.18, 7.1, 2.54, 'Configurações → Calendário de Feriados (2026)');
    const holRows = [
      ['Data', 'Descrição do Feriado', 'Abrangência', 'Status Padrão'],
      ['01/01/2026', 'Confraternização Universal', 'NACIONAL', 'FERIADO'],
      ['21/04/2026', 'Tiradentes', 'NACIONAL', 'FERIADO'],
      ['23/04/2026', 'Feriado Estadual (RJ)', 'ESTADUAL', 'FERIADO'],
      ['01/05/2026', 'Dia do Trabalho', 'NACIONAL', 'FERIADO'],
      ['25/12/2026', 'Natal', 'NACIONAL', 'FERIADO'],
    ];
    s.addTable(
      holRows.map((row, rIdx) =>
        row.map((cell) => ({
          text: cell,
          options: {
            fontFace: FONT, fontSize: 7.7,
            bold: rIdx === 0 || cell === 'FERIADO',
            align: cell === 'NACIONAL' || cell === 'ESTADUAL' || cell === 'FERIADO' ? 'center' : 'left',
            color: rIdx === 0 ? C.white : cell === 'FERIADO' ? C.purple : C.text,
            fill: { color: rIdx === 0 ? C.purple : cell === 'FERIADO' ? C.purpleSoft : rIdx % 2 === 0 ? C.bg : C.white },
            border: { color: C.borderLight, pt: 0.5 },
          },
        }))
      ),
      { x: 0.75, y: 4.72, w: 6.7, h: 1.75, colW: [1.05, 2.95, 1.35, 1.35] }
    );

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'Regra de Precedência Inteligente',
        accent: C.purple,
        height: 1.32,
        text: 'Quando um feriado cai dentro do período de férias de um colaborador, o sistema aplica automaticamente a hierarquia oficial: Feriado > Férias > Escala Manual.',
      },
      {
        title: 'Férias Programadas',
        accent: C.amber,
        height: 1.82,
        bullets: [
          'Cadastro por colaborador, data inicial/final e status',
          'Aplicação automática em todas as semanas afetadas',
          'Opção de incluir ou ignorar finais de semana',
          'Opção de sobrescrever marcações já preenchidas',
          'Exclusão com limpeza opcional das escalas geradas',
        ],
      },
      {
        title: `Feriados (${holidayCount} pré-carregados)`,
        accent: C.blue,
        height: 1.80,
        bullets: [
          'Suporte a Nacional, Estadual, Municipal e Facultativo',
          'Sincronização automática via APIBrasil / BrasilAPI',
          'Replicação anual de feriados recorrentes',
          'Extração inteligente de datas a partir de texto (IA)',
          'Destaque roxo direto no calendário de navegação',
        ],
      },
    ]);

    s.addNotes('Este módulo elimina praticamente todo o retrabalho de atualização de férias e feriados ao longo do ano.');
  }

  // =========================================================================
  // SLIDE 8 — PUBLICAÇÃO, APROVAÇÃO & HISTÓRICO DE VERSÕES
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '07 • Governança de Versões', 'Publicação Oficial, Aprovação & Histórico', 'Rastreabilidade completa com revisões numeradas, solicitação por e-mail e comparação de versões', 8);

    addBrowserFrame(pres, s, 0.55, 1.42, 7.1, 5.3, 'Publicação Oficial • Fluxo de Aprovação • Histórico');
    // Top workflow banner inside mockup
    const wf = [
      { t: 'Rascunho', bg: C.bg, fg: C.muted },
      { t: 'Solicitar Aprovação', bg: C.amberSoft, fg: '92400E' },
      { t: 'Link Assinado (E-mail)', bg: C.bluePale, fg: C.blue },
      { t: 'Versão Oficial (v1)', bg: C.emeraldSoft, fg: C.emerald },
    ];
    wf.forEach((step, idx) => {
      const wx = 0.78 + idx * 1.7;
      addPill(pres, s, wx, 1.98, 1.5, 0.42, step.t, step.bg, step.fg, 7.6);
      if (idx < 3) {
        s.addText('→', { x: wx + 1.5, y: 1.98, w: 0.2, h: 0.42, fontFace: FONT, fontSize: 12, bold: true, color: C.subtle, align: 'center', valign: 'middle' });
      }
    });

    // Publish modal mock box
    s.addShape(pres.ShapeType.roundRect, { x: 0.78, y: 2.58, w: 3.18, h: 2.02, fill: { color: C.white }, line: { color: C.border, pt: 1 }, rectRadius: 0.08 });
    s.addText('Confirmação de Publicação', { x: 0.94, y: 2.7, w: 2.86, h: 0.25, fontFace: FONT, fontSize: 9.5, bold: true, color: C.navy });
    s.addText('Observações / Notas da versão', { x: 0.94, y: 3.0, w: 2.86, h: 0.18, fontFace: FONT, fontSize: 7.5, color: C.muted });
    s.addShape(pres.ShapeType.roundRect, { x: 0.94, y: 3.18, w: 2.86, h: 0.46, fill: { color: C.bg }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.04 });
    s.addText('Presença reforçada na quarta-feira.', { x: 1.02, y: 3.22, w: 2.7, h: 0.36, fontFace: FONT, fontSize: 7.5, color: C.text });
    s.addText('Cópia (CC): rh@empresa.exemplo.br', { x: 0.94, y: 3.74, w: 2.86, h: 0.22, fontFace: FONT, fontSize: 7.5, color: C.muted });
    addPill(pres, s, 0.94, 4.06, 2.86, 0.36, 'Confirmar e Publicar Oficialmente', C.emerald, C.white, 8);

    // Proof PDF mock box
    s.addShape(pres.ShapeType.roundRect, { x: 4.14, y: 2.58, w: 3.28, h: 2.02, fill: { color: C.white }, line: { color: C.border, pt: 1 }, rectRadius: 0.08 });
    s.addText('Comprovantes PDF Gerados', { x: 4.3, y: 2.7, w: 2.96, h: 0.25, fontFace: FONT, fontSize: 9.5, bold: true, color: C.navy });
    [
      '📄 Escala_TI_2026-12-21_v1.pdf',
      '📄 Escala_ADM_2026-12-21_v1.pdf',
      '📄 Escala_FIN_2026-12-21_v2.pdf',
    ].forEach((f, idx) => {
      s.addShape(pres.ShapeType.roundRect, { x: 4.3, y: 3.04 + idx * 0.46, w: 2.96, h: 0.36, fill: { color: C.bluePale }, line: { color: C.blueSoft, pt: 0.7 }, rectRadius: 0.05 });
      s.addText(f, { x: 4.4, y: 3.04 + idx * 0.46, w: 2.76, h: 0.36, fontFace: FONT, fontSize: 7.5, color: C.navy, valign: 'middle' });
    });

    // History table
    const histRows = [
      ['Rev.', 'Setor', 'Semana', 'Publicado por', 'Status SLA'],
      ['v1', 'TI', '21/12/2026', 'Carlos Mendes', 'NO PRAZO'],
      ['v1', 'ADMINISTRATIVO', '21/12/2026', 'Administrador Geral', 'NO PRAZO'],
      ['v2', 'FINANCEIRO', '21/12/2026', 'Administrador Geral', 'ATRASADO'],
      ['v1', 'RH', '14/12/2026', 'Fernanda Costa', 'ATRASADO'],
    ];
    s.addTable(
      histRows.map((row, rIdx) =>
        row.map((cell) => ({
          text: cell,
          options: {
            fontFace: FONT, fontSize: 7.8,
            bold: rIdx === 0 || cell === 'NO PRAZO' || cell === 'ATRASADO',
            align: cell === 'v1' || cell === 'v2' || cell === 'NO PRAZO' || cell === 'ATRASADO' ? 'center' : 'left',
            color: rIdx === 0 ? C.white : cell === 'NO PRAZO' ? C.emerald : cell === 'ATRASADO' ? C.rose : C.text,
            fill: { color: rIdx === 0 ? C.navy : cell === 'NO PRAZO' ? C.emeraldSoft : cell === 'ATRASADO' ? C.roseSoft : rIdx % 2 === 0 ? C.bg : C.white },
            border: { color: C.borderLight, pt: 0.5 },
          },
        }))
      ),
      { x: 0.78, y: 4.78, w: 6.64, h: 1.68, colW: [0.65, 1.55, 1.15, 1.99, 1.3] }
    );

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'Publicação & Comprovação',
        accent: C.emerald,
        height: 1.72,
        bullets: [
          'Salva automaticamente um snapshot imutável da semana',
          'Gera e armazena o PDF comprovante para download futuro',
          'Notifica RH e gestores em cópia (salva lista de CC)',
          'Versionamento automático (v1, v2, v3...) em republicações',
        ],
      },
      {
        title: 'Aprovação por Link Mágico',
        accent: C.amber,
        height: 1.55,
        text: 'Antes de publicar, o coordenador pode enviar a prévia por e-mail ao gestor superior. O aprovador valida ou recusa com apenas 1 clique no link seguro — sem precisar digitar senha.',
      },
      {
        title: 'Alterações Pós-Publicação',
        accent: C.rose,
        height: 1.67,
        bullets: [
          'Alerta visual indicando que a semana já foi publicada',
          'Registra quem mudou, valor antigo → novo e justificativa',
          'Alimenta automaticamente o BI de Governança (Fase 2)',
        ],
      },
    ]);

    s.addNotes('Este módulo garante conformidade de RH e auditoria: nenhuma alteração feita após a publicação oficial passa despercebida.');
  }

  // =========================================================================
  // SLIDE 9 — RELATÓRIOS OPERACIONAIS & EXPORTAÇÃO PDF/FOLHA
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '08 • Relatórios & Folha', 'Relatórios Operacionais, PDF & Fechamento RH', 'Consolidação por período, envio direto ao RH e exportações prontas para impressão e folha de pagamento', 9);

    addBrowserFrame(pres, s, 0.55, 1.42, 7.1, 5.3, 'Central de Relatórios • Consolidado por Período');
    // Tab pills
    const rTabs = ['Resumo Geral', 'Folha / RH', 'Ocupação (BI)', 'Híbrido (BI)', 'Governança (BI)', 'Ausências (BI)'];
    rTabs.forEach((t, idx) => {
      addPill(pres, s, 0.72 + idx * 1.13, 1.96, 1.07, 0.28, t, idx === 1 ? C.blue : C.bg, idx === 1 ? C.white : C.muted, 6.8);
    });

    // Period filter strip
    s.addShape(pres.ShapeType.roundRect, { x: 0.72, y: 2.38, w: 6.76, h: 0.42, fill: { color: C.bg }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.05 });
    s.addText('Período: 21/11/2026 a 20/12/2026 (Ciclo RH)   •   Setor: TODOS', { x: 0.88, y: 2.38, w: 4.1, h: 0.42, fontFace: FONT, fontSize: 8.2, bold: true, color: C.navy, valign: 'middle' });
    addPill(pres, s, 5.0, 2.46, 0.78, 0.26, 'PDF', C.rose, C.white, 7.5);
    addPill(pres, s, 5.85, 2.46, 0.72, 0.26, 'CSV', C.emerald, C.white, 7.5);
    addPill(pres, s, 6.64, 2.46, 0.75, 0.26, 'Enviar RH', C.navy, C.white, 7.2);

    // Report summary table
    const repRows = [
      ['Colaborador', 'Setor', 'Presencial', 'Home', 'Folgas/Fer.', 'Licenças', 'Total'],
      ['Ana Paula Silva', 'TI', '12', '8', '1', '0', '21'],
      ['Bruno Henrique Rocha', 'TI', '11', '9', '1', '0', '21'],
      ['Eduardo Santos', 'TI', '6', '5', '10', '0', '21'],
      ['Fernanda Costa', 'RH', '13', '7', '1', '0', '21'],
      ['Gabriel Lima', 'RH', '12', '7', '1', '1', '21'],
      ['Mariana Souza', 'FINANC.', '11', '8', '2', '0', '21'],
    ];
    s.addTable(
      repRows.map((row, rIdx) =>
        row.map((cell, cIdx) => ({
          text: cell,
          options: {
            fontFace: FONT, fontSize: 7.9,
            bold: rIdx === 0 || cIdx === 6,
            align: cIdx >= 2 ? 'center' : 'left',
            color: rIdx === 0 ? C.white : cIdx === 2 ? C.blue : cIdx === 3 ? C.emerald : C.text,
            fill: { color: rIdx === 0 ? C.navy : rIdx % 2 === 0 ? C.bg : C.white },
            border: { color: C.borderLight, pt: 0.5 },
          },
        }))
      ),
      { x: 0.72, y: 2.95, w: 6.76, h: 2.55, colW: [1.85, 0.9, 0.85, 0.75, 0.92, 0.82, 0.67] }
    );

    // Bottom legend preview
    s.addShape(pres.ShapeType.roundRect, { x: 0.72, y: 5.66, w: 6.76, h: 0.8, fill: { color: C.bluePale }, line: { color: C.blueSoft, pt: 1 }, rectRadius: 0.06 });
    s.addText('Legenda Automática incluída no PDF:', { x: 0.9, y: 5.75, w: 6.4, h: 0.2, fontFace: FONT, fontSize: 8.2, bold: true, color: C.navy });
    s.addText('• Presencial: dias nas instalações da sede   • Home Office: teletrabalho remoto   • Folgas/Fer.: descanso e feriados   • Licenças: atestados médicos', {
      x: 0.9, y: 6.0, w: 6.4, h: 0.36, fontFace: FONT, fontSize: 7.6, color: C.muted,
    });

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'Fechamento de RH Sem Planilhas',
        accent: C.blue,
        height: 1.55,
        text: 'Consolida semanas inteiras em um único clique — suportando ciclo mensal padrão, dias customizados (ex.: 21 a 20) ou intervalo específico de datas.',
      },
      {
        title: 'Exportações Flexíveis',
        accent: C.emerald,
        height: 1.85,
        bullets: [
          'PDF paisagem completo ou 1 PDF individual por colaborador',
          'Legenda de status e observações anexadas automaticamente',
          'Exportação CSV compatível com Excel para conferência',
          'Envio direto do relatório por e-mail para a equipe de RH',
          'Agendamento automático mensal (data e hora configuráveis)',
        ],
      },
      {
        title: 'Permissão Dedicada',
        accent: C.purple,
        height: 1.54,
        text: 'O perfil reports:read:payroll_only permite conceder acesso exclusivo aos relatórios de fechamento da folha sem liberar configurações administrativas.',
      },
    ]);

    s.addNotes('Mostre como a aba de Relatórios atende tanto a operação semanal quanto o fechamento mensal de benefícios (vale-transporte/refeição) do RH.');
  }

  // =========================================================================
  // SLIDE 10 — BI FASE 1: OCUPAÇÃO & CARGA HÍBRIDA
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '09 • Analytics & BI (Fase 1)', 'Ocupação Física & Distribuição da Carga Híbrida', 'Dimensione estações de trabalho, identifique dias de pico e acompanhe o equilíbrio entre remoto e presencial', 10);

    // Top mini KPI strip
    const b1Kpis = [
      { l: 'Presença Prevista', v: '61,4%', c: C.blue },
      { l: 'Dia de Pico', v: 'Quarta (20)', c: C.navy },
      { l: 'Média Home / Colab.', v: '1,9 dias/sem', c: C.emerald },
      { l: 'Concentração Seg/Sex', v: '58,0%', c: C.amber },
    ];
    b1Kpis.forEach((k, idx) => {
      const kx = 0.55 + idx * 3.12;
      s.addShape(pres.ShapeType.roundRect, { x: kx, y: 1.38, w: 2.86, h: 0.92, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.08 });
      s.addShape(pres.ShapeType.rect, { x: kx, y: 1.38, w: 2.86, h: 0.06, fill: { color: k.c }, line: { type: 'none' } });
      s.addText(k.l, { x: kx + 0.18, y: 1.52, w: 2.5, h: 0.22, fontFace: FONT, fontSize: 9.2, color: C.muted });
      s.addText(k.v, { x: kx + 0.18, y: 1.76, w: 2.5, h: 0.42, fontFace: FONT, fontSize: 20, bold: true, color: k.c });
    });

    // Left chart card: Occupancy by Weekday vs Capacity
    s.addShape(pres.ShapeType.roundRect, { x: 0.55, y: 2.50, w: 6.0, h: 4.30, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.1 });
    s.addText('Ocupação Física Prevista por Dia da Semana (%)', { x: 0.80, y: 2.66, w: 5.5, h: 0.28, fontFace: FONT, fontSize: 12, bold: true, color: C.navy });
    s.addText('Comparação entre taxa prevista e capacidade física configurada nos setores', { x: 0.80, y: 2.94, w: 5.5, h: 0.22, fontFace: FONT, fontSize: 9, color: C.subtle });
    s.addChart(
      pres.ChartType.bar,
      [
        { name: 'Ocupação Prevista (%)', labels: ['Seg', 'Ter', 'Qua (Pico)', 'Qui', 'Sex'], values: [54, 70, 88, 65, 42] },
      ],
      {
        x: 0.78, y: 3.30, w: 5.52, h: 3.25,
        chartColors: [C.blue],
        valAxisMaxVal: 100,
        catAxisLabelFontSize: 9.5, valAxisLabelFontSize: 8.5,
        showValue: true, dataLabelFontSize: 9, dataLabelColor: C.navy,
        valGridLine: { color: 'E2E8F0', pt: 0.5 },
        showLegend: false,
      }
    );

    // Right chart card: Hybrid distribution by sector
    s.addShape(pres.ShapeType.roundRect, { x: 6.78, y: 2.50, w: 6.0, h: 4.30, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.1 });
    s.addText('Equilíbrio Híbrido: Presencial × Home por Setor', { x: 7.03, y: 2.66, w: 5.5, h: 0.28, fontFace: FONT, fontSize: 12, bold: true, color: C.navy });
    s.addText('Feriados e férias são automaticamente excluídos da Base Aplicável', { x: 7.03, y: 2.94, w: 5.5, h: 0.22, fontFace: FONT, fontSize: 9, color: C.subtle });
    s.addChart(
      pres.ChartType.bar,
      [
        { name: 'Presencial (%)', labels: ['TI', 'RH', 'FINANC.', 'ADM', 'PROJETOS', 'JURÍD.'], values: [58, 65, 60, 72, 55, 64] },
        { name: 'Home Office (%)', labels: ['TI', 'RH', 'FINANC.', 'ADM', 'PROJETOS', 'JURÍD.'], values: [42, 35, 40, 28, 45, 36] },
      ],
      {
        x: 7.0, y: 3.30, w: 5.52, h: 3.25,
        barGrouping: 'stacked',
        chartColors: [C.blue, C.emerald],
        valAxisMaxVal: 100,
        catAxisLabelFontSize: 9, valAxisLabelFontSize: 8.5,
        showLegend: true, legendPos: 'b', legendFontSize: 9,
        valGridLine: { color: 'E2E8F0', pt: 0.5 },
      }
    );

    s.addNotes('A Fase 1 de BI ajuda a administração predial e o RH a otimizar o espaço físico da sede e garantir aderência à política híbrida (evitando esvaziamento excessivo em segundas/sextas).');
  }

  // =========================================================================
  // SLIDE 11 — BI FASE 2: GOVERNANÇA, ADERÊNCIA & AUSÊNCIAS
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '10 • Analytics & BI (Fase 2)', 'Governança, Aderência de Gestores & Ausências', 'Meça pontualidade na entrega das escalas, alterações retroativas e capacidade líquida operacional', 11);

    // Left: Manager Adherence Table Mockup
    s.addShape(pres.ShapeType.roundRect, { x: 0.55, y: 1.42, w: 7.1, h: 5.3, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.1 });
    s.addText('Aderência de Entrega por Gestor (SLA)', { x: 0.80, y: 1.62, w: 4.5, h: 0.28, fontFace: FONT, fontSize: 12.5, bold: true, color: C.navy });
    addPill(pres, s, 5.55, 1.60, 1.85, 0.28, '67% No Prazo (Meta 90%)', C.amberSoft, '92400E', 7.8);

    const adhRows = [
      ['Gestor / Setor', 'Entregas', 'No Prazo', 'Atraso', 'Pós-Pub.', 'Indicador'],
      ['Carlos Mendes (TI)', '2', '2', '0', '1', 'ATENÇÃO'],
      ['Administrador (ADM)', '1', '1', '0', '0', 'NO PRAZO'],
      ['Fernanda Costa (RH)', '2', '1', '1', '0', 'ATRASADO'],
      ['Financeiro', '1', '0', '1', '1', 'ATRASADO'],
    ];
    s.addTable(
      adhRows.map((row, rIdx) =>
        row.map((cell, cIdx) => ({
          text: cell,
          options: {
            fontFace: FONT, fontSize: 8.2,
            bold: rIdx === 0 || cIdx === 5,
            align: cIdx >= 1 ? 'center' : 'left',
            color:
              rIdx === 0 ? C.white
                : cell === 'NO PRAZO' ? C.emerald
                  : cell === 'ATENÇÃO' ? '92400E'
                    : cell === 'ATRASADO' ? C.rose
                      : C.text,
            fill: {
              color:
                rIdx === 0 ? C.navy
                  : cell === 'NO PRAZO' ? C.emeraldSoft
                    : cell === 'ATENÇÃO' ? C.amberSoft
                      : cell === 'ATRASADO' ? C.roseSoft
                        : rIdx % 2 === 0 ? C.bg : C.white,
            },
            border: { color: C.borderLight, pt: 0.5 },
          },
        }))
      ),
      { x: 0.80, y: 2.08, w: 6.6, h: 1.9, colW: [2.05, 0.8, 0.85, 0.72, 0.85, 1.33] }
    );

    // Bottom Left: Operational Net Capacity Chart
    s.addText('Capacidade Líquida Operacional por Setor (Dias)', { x: 0.80, y: 4.18, w: 5.5, h: 0.25, fontFace: FONT, fontSize: 10.5, bold: true, color: C.navy });
    s.addChart(
      pres.ChartType.bar,
      [
        { name: 'Capacidade Líquida', labels: ['TI', 'RH', 'FINANC.', 'ADM', 'PROJETOS', 'JURÍD.'], values: [92, 78, 76, 80, 74, 59] },
        { name: 'Ausências/Feriados', labels: ['TI', 'RH', 'FINANC.', 'ADM', 'PROJETOS', 'JURÍD.'], values: [13, 6, 8, 4, 10, 4] },
      ],
      {
        x: 0.75, y: 4.46, w: 6.65, h: 2.1,
        barGrouping: 'stacked',
        chartColors: [C.emerald, C.amber],
        catAxisLabelFontSize: 8.5, valAxisLabelFontSize: 8,
        showLegend: true, legendPos: 'b', legendFontSize: 8,
        valGridLine: { color: 'E2E8F0', pt: 0.5 },
      }
    );

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'SLA Configurável por Setor',
        accent: C.blue,
        height: 1.55,
        text: 'Cada departamento pode herdar o prazo global ou definir sua própria regra (semanal ou mensal), com deslocamento automático se o vencimento cair em feriado.',
      },
      {
        title: 'Trilha de Alterações Retroativas',
        accent: C.rose,
        height: 1.72,
        bullets: [
          'Detalha mudanças feitas após o fechamento oficial',
          'Exibe colaborador, dia, valor anterior e novo status',
          'Registra motivo informado pelo gestor e carimbo de hora',
          'Classifica automaticamente: No Prazo / Atenção / Atrasado',
        ],
      },
      {
        title: 'Impacto Real de Ausências',
        accent: C.emerald,
        height: 1.67,
        bullets: [
          'Separa feriados, férias, atestados médicos e folgas',
          'Calcula capacidade bruta vs. líquida e taxa de cobertura',
          'Visão consolidada por setor ou evolução mês a mês',
        ],
      },
    ]);

    s.addNotes('A Fase 2 transforma dados de escala em indicadores de governança executiva: disciplina de envio pelos gestores e perda real de capacidade por ausências.');
  }

  // =========================================================================
  // SLIDE 12 — AUDITORIA & ALERTAS DE ESCALAS INCOMPLETAS
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '11 • Controle & Compliance', 'Auditoria do Sistema & Alertas de Pendências', 'Histórico imutável de ações com resumo inteligente e detecção automática de escalas incompletas', 12);

    // Left top: Audit log mockup
    addBrowserFrame(pres, s, 0.55, 1.42, 7.1, 2.75, 'Histórico de Auditoria • Logs em Tempo Real');
    addPill(pres, s, 5.65, 1.92, 1.78, 0.28, '✨ Resumir com IA', C.purple, C.white, 7.8);
    const audRows = [
      ['Data/Hora', 'Usuário', 'Ação', 'Detalhes'],
      ['19/12 16:10', 'Carlos Mendes', 'PUBLISH', 'Publicou escala oficial TI'],
      ['19/12 15:40', 'Administrador', 'PUBLISH', 'Publicou escala ADMINISTRATIVO'],
      ['18/12 09:42', 'Administrador', 'POST_EDIT', 'Mariana (sex): HOME → FOLGA'],
      ['17/12 14:20', 'Fernanda Costa', 'VACATION', 'Férias Eduardo Santos (TI)'],
      ['17/12 11:05', 'Super Admin', 'TOTVS_SYNC', '24 colaboradores verificados'],
    ];
    s.addTable(
      audRows.map((row, rIdx) =>
        row.map((cell) => ({
          text: cell,
          options: {
            fontFace: FONT, fontSize: 7.4,
            bold: rIdx === 0 || cell === 'PUBLISH' || cell === 'POST_EDIT',
            color: rIdx === 0 ? C.white : cell === 'POST_EDIT' ? C.rose : cell === 'PUBLISH' ? C.emerald : C.text,
            fill: { color: rIdx === 0 ? C.navy : rIdx % 2 === 0 ? C.bg : C.white },
            border: { color: C.borderLight, pt: 0.5 },
          },
        }))
      ),
      { x: 0.75, y: 2.30, w: 6.7, h: 1.70, colW: [1.1, 1.35, 1.05, 3.2] }
    );

    // Left bottom: Incomplete Schedule Alert mockup
    addBrowserFrame(pres, s, 0.55, 4.35, 7.1, 2.37, 'Auditoria de Preenchimento Incompleto • Disparo ao RH');
    const incDepts = [
      { d: 'TI', p: '100%', st: 'COMPLETA', bg: C.emeraldSoft, fg: C.emerald },
      { d: 'RH', p: '100%', st: 'COMPLETA', bg: C.emeraldSoft, fg: C.emerald },
      { d: 'FINANCEIRO', p: '100%', st: 'COMPLETA', bg: C.emeraldSoft, fg: C.emerald },
      { d: 'JURÍDICO', p: '73,3%', st: '4 SLOTS "--"', bg: C.roseSoft, fg: C.rose },
    ];
    incDepts.forEach((id, idx) => {
      const dx = 0.78 + idx * 1.69;
      s.addShape(pres.ShapeType.roundRect, { x: dx, y: 4.92, w: 1.56, h: 0.92, fill: { color: id.bg }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.08 });
      s.addText(id.d, { x: dx, y: 5.0, w: 1.56, h: 0.22, fontFace: FONT, fontSize: 8.5, bold: true, color: C.navy, align: 'center' });
      s.addText(id.p, { x: dx, y: 5.22, w: 1.56, h: 0.34, fontFace: FONT, fontSize: 16, bold: true, color: id.fg, align: 'center' });
      s.addText(id.st, { x: dx, y: 5.58, w: 1.56, h: 0.18, fontFace: FONT, fontSize: 7.2, bold: true, color: id.fg, align: 'center' });
    });
    addPill(pres, s, 0.78, 6.02, 3.15, 0.36, 'Gerar Comunicado de Cobrança (IA)', C.blue, C.white, 8);
    addPill(pres, s, 4.10, 6.02, 3.30, 0.36, 'Disparar Alerta ao RH / Gestor em CC', C.rose, C.white, 8);

    addInfoColumn(pres, s, 7.95, 1.42, 4.83, 5.3, [
      {
        title: 'Auditoria Completa e Pesquisável',
        accent: C.navy,
        height: 1.72,
        bullets: [
          'Registra logins, criações, exclusões, publicações e sincronizações',
          'Filtros rápidos por tipo de ação, usuário e período',
          'Botão "Resumir com IA" gera síntese executiva instantânea',
          'Fundamental para compliance interno e auditorias externas',
        ],
      },
      {
        title: 'Monitoramento Proativo de Pendências',
        accent: C.rose,
        height: 1.72,
        bullets: [
          'Identifica exatamente quais colaboradores e dias estão sem escala (--)',
          'Desconta feriados e férias antes de cobrar o gestor',
          'Redige comunicado formal automaticamente e envia ao RH + gestor',
          'Suporta alerta agendado pós-prazo ou diário pós-expediente',
        ],
      },
      {
        title: 'Lembretes Automáticos aos Gestores',
        accent: C.amber,
        height: 1.50,
        text: 'Antes do vencimento configurado, o sistema dispara lembretes automáticos (ex.: 2 dias e 1 dia antes) apenas para gestores com setores ainda pendentes.',
      },
    ]);

    s.addNotes('Demonstra o rigor de governança do sistema: auditoria completa de ações e cobrança preventiva de escalas incompletas.');
  }

  // =========================================================================
  // SLIDE 13 — CONFIGURAÇÕES, RBAC, E-MAIL & BACKUP
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '12 • Administração & Segurança', 'Painel de Configurações, RBAC & Infraestrutura', 'Gestão centralizada de usuários, permissões granulares, setores, status, e-mail, LDAP e backup', 13);

    const tabs = [
      { t: 'Usuários & RBAC', d: `${userCount} contas demo e ${permCount} permissões granulares por módulo (leitura, edição, publicação, relatórios, backup e TOTVS).`, c: C.blue },
      { t: 'Setores & Capacidade', d: 'Cadastro de departamentos, e-mail do gestor, capacidade física de postos e regra própria de prazo de entrega.', c: C.cyan },
      { t: 'Status & Cores', d: 'Personalização livre de siglas, descrições, cores de fundo, texto e borda de cada status da grade semanal.', c: C.emerald },
      { t: 'Regras de Escala', d: 'Dia fixo presencial, dias úteis ativos, avisos de home em seg/sex, feriados automáticos e lembretes de prazo.', c: C.amber },
      { t: 'E-mail & Contingência', d: 'SMTP, App Password ou OAuth2 (Google/Microsoft) com Fila de Contingência e retry automático em instabilidades.', c: C.purple },
      { t: 'AD / LDAP', d: 'Integração direta com diretório corporativo, teste de conexão bind e sincronização de contas organizacionais.', c: C.navy },
      { t: 'Segurança & Identidade', d: 'Modo White-Label: nome do sistema, empresa, logotipo, imagem de fundo da tela de login e link da intranet.', c: '4F46E5' },
      { t: 'Backup & Restore', d: 'Backups manuais e agendados (.ZIP), download local, lista de arquivos no servidor e restauração segura.', c: C.rose },
    ];
    tabs.forEach((tab, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const tx = 0.55 + col * 3.12;
      const ty = 1.55 + row * 2.02;
      s.addShape(pres.ShapeType.roundRect, {
        x: tx, y: ty, w: 2.86, h: 1.78,
        fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.1,
      });
      s.addShape(pres.ShapeType.rect, {
        x: tx, y: ty, w: 2.86, h: 0.08,
        fill: { color: tab.c }, line: { type: 'none' },
      });
      addPill(pres, s, tx + 0.2, ty + 0.24, 0.34, 0.34, `${idx + 1}`, tab.c, C.white, 9.5);
      s.addText(tab.t, {
        x: tx + 0.64, y: ty + 0.24, w: 2.06, h: 0.34,
        fontFace: FONT, fontSize: 12, bold: true, color: C.navy, valign: 'middle',
      });
      s.addText(tab.d, {
        x: tx + 0.2, y: ty + 0.72, w: 2.46, h: 0.9,
        fontFace: FONT, fontSize: 9.6, color: C.muted, lineSpacingMultiple: 1.22,
      });
    });

    // Bottom highlight strip
    s.addShape(pres.ShapeType.roundRect, {
      x: 0.55, y: 5.72, w: 12.23, h: 1.0,
      fill: { color: C.navy }, line: { type: 'none' }, rectRadius: 0.1,
    });
    s.addText('MONITORAMENTO DE DISPONIBILIDADE & FILA RESILIENTE', {
      x: 0.85, y: 5.88, w: 11.6, h: 0.24,
      fontFace: FONT, fontSize: 9.5, bold: true, color: '38BDF8', charSpacing: 1.2,
    });
    s.addText('O sistema monitora a saúde do servidor, da rede e do SMTP em segundo plano. Caso um serviço de e-mail oscile, nenhuma notificação é perdida: tudo entra na fila de contingência com tentativas programadas.', {
      x: 0.85, y: 6.16, w: 11.6, h: 0.42,
      fontFace: FONT, fontSize: 10.5, color: 'E2E8F0',
    });

    s.addNotes('Mostra a amplitude administrativa do sistema: 8 grandes áreas configuráveis sem tocar em código.');
  }

  // =========================================================================
  // SLIDE 14 — INTEGRAÇÃO TOTVS RM, RECURSOS DE IA & ENCERRAMENTO
  // =========================================================================
  {
    const s = pres.addSlide();
    addChrome(pres, s, '13 • Integrações & Futuro', 'Integração ERP (TOTVS RM) & Recursos Inteligentes', 'Sincronização corporativa de colaboradores, assistência por IA e próximos passos para implantação', 14);

    // Left card: TOTVS RM
    s.addShape(pres.ShapeType.roundRect, { x: 0.55, y: 1.50, w: 5.95, h: 3.45, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.12 });
    s.addShape(pres.ShapeType.rect, { x: 0.55, y: 1.50, w: 5.95, h: 0.08, fill: { color: C.blue }, line: { type: 'none' } });
    addPill(pres, s, 0.82, 1.76, 1.9, 0.28, 'TOTVS RM • ONLINE', C.emeraldSoft, C.emerald, 8);
    s.addText('Integração Bidirecional com ERP', { x: 0.82, y: 2.15, w: 5.4, h: 0.34, fontFace: FONT, fontSize: 15, bold: true, color: C.navy });
    s.addText([
      { text: 'Sincronização automática (diária/semanal) ou manual de colaboradores e seções', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 6 } },
      { text: 'Filtros inteligentes de escopo (somente cadastrados, por setor ou exclusão por palavra-chave)', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 6 } },
      { text: 'Geração de layout de exportação para o ponto/folha', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 6 } },
      { text: 'Aba exclusiva para auditoria em massa das permissões totvs:manage e totvs:sync', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 6 } },
      { text: 'Banner de alerta automático e e-mail em caso de falha de comunicação', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 4 } },
    ], { x: 0.82, y: 2.60, w: 5.4, h: 2.15, valign: 'top' });

    // Right card: AI & Automation
    s.addShape(pres.ShapeType.roundRect, { x: 6.83, y: 1.50, w: 5.95, h: 3.45, fill: { color: C.white }, line: { color: C.borderLight, pt: 1 }, rectRadius: 0.12 });
    s.addShape(pres.ShapeType.rect, { x: 6.83, y: 1.50, w: 5.95, h: 0.08, fill: { color: C.purple }, line: { type: 'none' } });
    addPill(pres, s, 7.10, 1.76, 2.25, 0.28, '✨ INTELIGÊNCIA ARTIFICIAL', C.purpleSoft, C.purple, 8);
    s.addText('Produtividade & Automação', { x: 7.10, y: 2.15, w: 5.4, h: 0.34, fontFace: FONT, fontSize: 15, bold: true, color: C.navy });
    s.addText([
      { text: 'Gerador de Escala por Linguagem Natural: descreva a regra e a IA preenche a tabela', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 6 } },
      { text: 'Importação de PDF: extrai automaticamente nomes e setores de listas antigas', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 6 } },
      { text: 'Resumo Executivo de Auditoria: transforma centenas de logs em leitura gerencial', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 6 } },
      { text: 'Extração de Feriados a partir de decretos ou textos colados', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 6 } },
      { text: 'Redação automática de alertas de cobrança para escalas incompletas', options: { bullet: true, breakLine: true, fontFace: FONT, fontSize: 10.5, color: C.muted, paraSpaceAfter: 4 } },
    ], { x: 7.10, y: 2.60, w: 5.4, h: 2.15, valign: 'top' });

    // Closing banner
    s.addShape(pres.ShapeType.roundRect, { x: 0.55, y: 5.22, w: 12.23, h: 1.50, fill: { color: C.navy }, line: { type: 'none' }, rectRadius: 0.12 });
    s.addText('Pronto para Demonstração e Implantação', {
      x: 0.90, y: 5.48, w: 8.5, h: 0.42,
      fontFace: FONT, fontSize: 22, bold: true, color: C.white,
    });
    s.addText('Ambiente neutro de simulação totalmente navegável com dados fictícios realistas. Para produção, basta conectar MySQL, SMTP/OAuth2 e, opcionalmente, AD/LDAP, Gemini API e TOTVS RM.', {
      x: 0.90, y: 5.95, w: 8.4, h: 0.55,
      fontFace: FONT, fontSize: 10.5, color: 'CBD5E1', lineSpacingMultiple: 1.2,
    });
    addPill(pres, s, 9.65, 5.76, 2.75, 0.48, 'OBRIGADO! • DÚVIDAS?', C.blue, C.white, 11);

    s.addNotes('Slide final resumindo a integração com TOTVS RM, os recursos de IA embutidos e como migrar do ambiente de simulação para produção.');
  }

  const rawBuffer = await pres.write({ outputType: 'nodebuffer' });
  return sanitizePptxBuffer(rawBuffer);
}

/**
 * Corrige bugs conhecidos de empacotamento OOXML do pptxgenjs 4.0.1
 * que impedem a abertura no Microsoft PowerPoint:
 * 1. Overrides inexistentes (/ppt/slideMasters/slideMaster2..N.xml) em [Content_Types].xml
 * 2. IDs <p:cNvPr id="..."> duplicados em slides com tabelas
 * 3. Terceiro <c:axId> fantasma (eixo de série 3D) em gráficos <c:barChart> 2D
 * 4. Aspas simples sobrando no atributo ref="A1:C6'" de xl/tables/table*.xml nos .xlsx embutidos
 * 5. Caminhos absolutos (/ppt/charts/chartN.xml) em slide*.xml.rels e contadores crescentes
 * 6. Elementos <a:ln></a:ln> vazios em formas sem borda
 */
function sanitizeEmbeddedXlsx(xlsxBuffer) {
  const inZip = new AdmZip(xlsxBuffer);
  const outZip = new AdmZip();

  for (const entry of inZip.getEntries()) {
    if (entry.isDirectory) continue;
    const name = entry.entryName;
    if (/^xl\/tables\/table\d+\.xml$/.test(name)) {
      let xml = entry.getData().toString('utf8');
      xml = xml.replace(/(\bref="[^"']*)'(")/g, '$1$2');
      outZip.addFile(name, Buffer.from(xml, 'utf8'));
    } else {
      outZip.addFile(name, entry.getData());
    }
  }

  return outZip.toBuffer();
}

function sanitizeChartXml(xml) {
  // Coletar apenas os IDs de eixos realmente declarados em plotArea
  const declaredAxisIds = new Set();
  const axisBlockRe = /<c:(?:catAx|valAx|dateAx|serAx)\b[^>]*>[\s\S]*?<\/c:(?:catAx|valAx|dateAx|serAx)>/g;
  let axisMatch;
  while ((axisMatch = axisBlockRe.exec(xml)) !== null) {
    const idMatch = axisMatch[0].match(/<c:axId\s+val="(\d+)"\s*\/>/);
    if (idMatch) declaredAxisIds.add(idMatch[1]);
  }

  if (declaredAxisIds.size > 0) {
    xml = xml.replace(/<c:barChart\b[^>]*>[\s\S]*?<\/c:barChart>/g, (barBlock) =>
      barBlock.replace(/<c:axId\s+val="(\d+)"\s*\/>/g, (tag, id) =>
        declaredAxisIds.has(id) ? tag : ''
      )
    );
  }

  // Garantir <a:endParaRPr> em parágrafos de rótulos de dados (<c:txPr>)
  xml = xml.replace(/<c:txPr>([\s\S]*?)<\/c:txPr>/g, (block) =>
    block.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (pTag, inner) =>
      inner.includes('endParaRPr') ? pTag : `<a:p>${inner}<a:endParaRPr lang="en-US"/></a:p>`
    )
  );

  // Evitar <c:spPr/> vazio dentro de <c:dLbl>
  xml = xml.replace(/<c:dLbl>([\s\S]*?)<\/c:dLbl>/g, (block) =>
    block.replace('<c:spPr/>', '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>')
  );

  return xml;
}

function makeCNvPrIdsUnique(xml) {
  let nextId = 1;
  return xml.replace(/<p:cNvPr\b([^>]*?)\bid="\d+"([^>]*?)(\/?)>/g, (_m, before, after, selfClose) => {
    const id = nextId++;
    return `<p:cNvPr${before}id="${id}"${after}${selfClose}>`;
  });
}

function sanitizePptxBuffer(rawBuffer) {
  const inZip = new AdmZip(rawBuffer);
  const rawEntries = new Map();

  for (const entry of inZip.getEntries()) {
    if (entry.isDirectory) continue;
    rawEntries.set(entry.entryName, entry.getData());
  }

  // Mapear gráficos e planilhas embutidas para numeração determinística 1..N
  const chartOldNums = [];
  const xlsxOldNums = [];
  for (const name of rawEntries.keys()) {
    const cm = name.match(/^ppt\/charts\/chart(\d+)\.xml$/);
    if (cm) chartOldNums.push(Number(cm[1]));
    const xm = name.match(/^ppt\/embeddings\/Microsoft_Excel_Worksheet(\d+)\.xlsx$/);
    if (xm) xlsxOldNums.push(Number(xm[1]));
  }
  chartOldNums.sort((a, b) => a - b);
  xlsxOldNums.sort((a, b) => a - b);

  const chartRename = new Map();
  chartOldNums.forEach((oldNum, i) => chartRename.set(String(oldNum), String(i + 1)));

  const xlsxRename = new Map();
  xlsxOldNums.forEach((oldNum, i) => xlsxRename.set(String(oldNum), String(i + 1)));

  const outEntries = new Map();

  for (const [name, data] of rawEntries.entries()) {
    let targetName = name;
    let targetData = data;

    // Renomear e sanitizar gráficos
    const chartMatch = name.match(/^ppt\/charts\/chart(\d+)\.xml$/);
    if (chartMatch) {
      const newNum = chartRename.get(chartMatch[1]);
      targetName = `ppt/charts/chart${newNum}.xml`;
      const xml = sanitizeChartXml(data.toString('utf8'));
      targetData = Buffer.from(xml, 'utf8');
    } else if (/^ppt\/charts\/_rels\/chart(\d+)\.xml\.rels$/.test(name)) {
      const m = name.match(/^ppt\/charts\/_rels\/chart(\d+)\.xml\.rels$/);
      const newNum = chartRename.get(m[1]);
      targetName = `ppt/charts/_rels/chart${newNum}.xml.rels`;
      let xml = data.toString('utf8');
      xml = xml.replace(/Microsoft_Excel_Worksheet(\d+)\.xlsx/g, (full, oldNum) => {
        const mapped = xlsxRename.get(oldNum);
        return mapped ? `Microsoft_Excel_Worksheet${mapped}.xlsx` : full;
      });
      targetData = Buffer.from(xml, 'utf8');
    } else if (/^ppt\/embeddings\/Microsoft_Excel_Worksheet(\d+)\.xlsx$/.test(name)) {
      const m = name.match(/^ppt\/embeddings\/Microsoft_Excel_Worksheet(\d+)\.xlsx$/);
      const newNum = xlsxRename.get(m[1]);
      targetName = `ppt/embeddings/Microsoft_Excel_Worksheet${newNum}.xlsx`;
      targetData = sanitizeEmbeddedXlsx(data);
    } else if (/^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/.test(name)) {
      let xml = data.toString('utf8');
      // Normalizar caminho absoluto "/ppt/charts/chartN.xml" -> relativo "../charts/chartM.xml"
      xml = xml.replace(/Target="(?:\/ppt\/|\.\.\/)charts\/chart(\d+)\.xml"/g, (full, oldNum) => {
        const mapped = chartRename.get(oldNum) || oldNum;
        return `Target="../charts/chart${mapped}.xml"`;
      });
      targetData = Buffer.from(xml, 'utf8');
    } else if (
      /^ppt\/(slides\/slide\d+|slideMasters\/slideMaster\d+|slideLayouts\/slideLayout\d+|notesSlides\/notesSlide\d+|notesMasters\/notesMaster\d+)\.xml$/.test(name)
    ) {
      let xml = data.toString('utf8');
      xml = makeCNvPrIdsUnique(xml);
      // Substituir <a:ln></a:ln> vazio por preenchimento nulo explícito
      xml = xml.replace(/<a:ln><\/a:ln>/g, '<a:ln><a:noFill/></a:ln>');
      targetData = Buffer.from(xml, 'utf8');
    }

    outEntries.set(targetName, targetData);
  }

  // Corrigir [Content_Types].xml após todas as renomeações
  if (outEntries.has('[Content_Types].xml')) {
    let ct = outEntries.get('[Content_Types].xml').toString('utf8');
    ct = ct.replace(/PartName="\/ppt\/charts\/chart(\d+)\.xml"/g, (full, oldNum) => {
      const mapped = chartRename.get(oldNum);
      return mapped ? `PartName="/ppt/charts/chart${mapped}.xml"` : full;
    });

    const seenOverrides = new Set();
    ct = ct.replace(/<Override\b[^>]*PartName="([^"]+)"[^>]*\/>/g, (tag, partName) => {
      const zipPath = partName.replace(/^\/+/, '');
      if (!outEntries.has(zipPath) || seenOverrides.has(partName)) {
        return '';
      }
      seenOverrides.add(partName);
      return tag;
    });

    outEntries.set('[Content_Types].xml', Buffer.from(ct, 'utf8'));
  }

  const outZip = new AdmZip();
  const sortedNames = Array.from(outEntries.keys()).sort();
  for (const name of sortedNames) {
    outZip.addFile(name, outEntries.get(name));
  }
  return outZip.toBuffer();
}

module.exports = { generatePresentationBuffer };
