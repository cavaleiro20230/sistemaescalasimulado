const express = require('express');
const jwt = require('jsonwebtoken');
const AdmZip = require('adm-zip');
const multer = require('multer');
const {
  WEEKDAY_KEYS,
  getMondayIso,
  addDaysIso,
  createInitialState,
} = require('./simulationData');

const upload = multer({ storage: multer.memoryStorage() });
const SIM_JWT_SECRET = process.env.JWT_SECRET || 'empresa-modelo-simulation-secret';

const normalizeIso = (val) => {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const ptBr = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (ptBr) return `${ptBr[3]}-${ptBr[2]}-${ptBr[1]}`;
  return null;
};

const blankSchedule = () => ({
  seg: '--',
  ter: '--',
  qua: '--',
  qui: '--',
  sex: '--',
  sab: '--',
  dom: '--',
  seg_comment: '',
  ter_comment: '',
  qua_comment: '',
  qui_comment: '',
  sex_comment: '',
  sab_comment: '',
  dom_comment: '',
});

const getHolidayMapForWeek = (state, weekStartDate) => {
  const map = new Map();
  if (!weekStartDate) return map;
  WEEKDAY_KEYS.forEach((dayKey, idx) => {
    const iso = addDaysIso(weekStartDate, idx);
    const matches = state.holidays.filter(
      (h) => h.active && h.holiday_date === iso
    );
    if (matches.length > 0) {
      map.set(dayKey, matches.find((h) => h.scope === 'NACIONAL') || matches[0]);
    }
  });
  return map;
};

const getVacationsInRange = (state, startDate, endDate, allowedDepts = null) => {
  return state.vacations.filter((v) => {
    if (!v.active) return false;
    if (v.end_date < startDate || v.start_date > endDate) return false;
    if (allowedDepts && !allowedDepts.includes(v.collaborator_department)) return false;
    return true;
  });
};

const getHolidaysInRange = (state, startDate, endDate) => {
  return state.holidays
    .filter((h) => h.active && h.holiday_date >= startDate && h.holiday_date <= endDate)
    .sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
};

const isBusinessDay = (isoDate) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const day = d.getUTCDay();
  return day !== 0 && day !== 6;
};

const listDatesInRange = (startDate, endDate) => {
  const out = [];
  let cur = startDate;
  let guard = 0;
  while (cur <= endDate && guard < 400) {
    out.push(cur);
    cur = addDaysIso(cur, 1);
    guard++;
  }
  return out;
};

const dayKeyFromIso = (isoDate) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const map = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
  return map[d.getUTCDay()] || 'seg';
};

const createSimulationRouter = () => {
  const router = express.Router();
  let state = createInitialState();

  const logAudit = (user, action_type, details) => {
    state.auditLogs.unshift({
      id: state.nextIds.audit++,
      action_type,
      details,
      timestamp: new Date().toISOString(),
      userName: user?.name || 'Sistema',
      userEmail: user?.email || 'sistema@empresa.exemplo.br',
    });
  };

  const getScheduleFor = (collabId, weekStart) => {
    const key = `${collabId}::${weekStart}`;
    if (!state.schedules[key]) {
      const sched = blankSchedule();
      // Auto-preencher feriados e férias na primeira abertura da semana
      const holidayMap = getHolidayMapForWeek(state, weekStart);
      WEEKDAY_KEYS.forEach((dayKey, idx) => {
        const iso = addDaysIso(weekStart, idx);
        const vac = state.vacations.find(
          (v) => v.active && v.collaborator_id === collabId && iso >= v.start_date && iso <= v.end_date
        );
        if (vac && (idx < 5 || vac.include_weekends)) {
          sched[dayKey] = vac.status_name || 'FÉRIAS';
          sched[`${dayKey}_comment`] = vac.notes || 'Férias programadas';
        }
        const hol = holidayMap.get(dayKey);
        if (hol && state.settings.auto_fill_holidays !== false) {
          sched[dayKey] = hol.default_status || state.settings.holiday_default_status || 'FERIADO';
          sched[`${dayKey}_comment`] = `${hol.name} (${hol.scope})`;
        }
      });
      state.schedules[key] = sched;
    }
    return { ...state.schedules[key] };
  };

  const deriveRole = (perms = []) => {
    const s = new Set(perms);
    if (s.has('settings:manage:smtp')) return 'Super Admin';
    if (s.has('users:manage')) return 'Administrador';
    if (s.has('schedule:edit:own')) return 'Gestor de Setor';
    if (s.has('schedule:read:own') || s.has('schedule:read:all-viewonly')) return 'Consulta';
    return 'Colaborador';
  };

  const buildPublicSettings = () => ({
    ...state.settings,
    smtpPass: '',
    ldapBindPass: '',
    totvs_pass: '',
    holiday_apibrasil_token: '',
    holiday_apibrasil_device_token: '',
    simulationMode: true,
  });

  const requireAuth = (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      return res.status(401).json({ message: 'Token de autenticação não fornecido.' });
    }
    try {
      const decoded = jwt.verify(token, SIM_JWT_SECRET);
      const user = state.users.find((u) => u.id === decoded.id);
      if (!user) {
        return res.status(401).json({ message: 'Usuário não encontrado na simulação.' });
      }
      if (user.is_blocked) {
        return res.status(403).json({ message: 'Usuário bloqueado.' });
      }
      req.user = user;
      next();
    } catch {
      return res.status(401).json({ message: 'Sessão inválida ou expirada.' });
    }
  };

  const getAllowedDeptsForUser = (user) => {
    const perms = user.permissions || [];
    const canReadAll =
      user.isSuperAdmin ||
      perms.includes('schedule:read:all') ||
      perms.includes('schedule:read:all-viewonly') ||
      perms.includes('reports:read');
    if (canReadAll) return null;
    return Array.from(new Set([user.department, ...(user.managed_departments || [])].filter(Boolean)));
  };

  // --- Health & Info ---
  router.get('/health', (req, res) => {
    res.json({ status: 'ok', simulationMode: true });
  });

  // --- PowerPoint Presentation Download ---
  router.get('/presentation/download', async (req, res) => {
    try {
      const { generatePresentationBuffer } = require('./presentationGenerator');
      const buffer = await generatePresentationBuffer(state);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Apresentacao_Sistema_de_Escalas_Empresa_Modelo.pptx"'
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(buffer);
    } catch (error) {
      console.error('Erro ao gerar apresentação PowerPoint:', error);
      res.status(500).json({ message: 'Erro ao gerar apresentação PowerPoint.' });
    }
  });

  // --- PDF Presentation Download ---
  router.get('/presentation/download-pdf', async (req, res) => {
    try {
      const { generatePdfPresentationBuffer } = require('./pdfPresentationGenerator');
      const buffer = await generatePdfPresentationBuffer(state);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Apresentacao_Sistema_de_Escalas_Empresa_Modelo.pdf"'
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(buffer);
    } catch (error) {
      console.error('Erro ao gerar apresentação PDF:', error);
      res.status(500).json({ message: 'Erro ao gerar apresentação PDF.' });
    }
  });

  // --- Auth ---
  router.post('/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ message: 'Informe usuário e senha.' });
    }
    const normalized = String(username).trim().toLowerCase();
    const user = state.users.find(
      (u) => u.username.toLowerCase() === normalized || u.email.toLowerCase() === normalized
    );
    if (!user) {
      return res.status(401).json({
        message: 'Usuário não encontrado. Em modo simulação, use: admin.user, super.admin, gestor.ti, gestor.rh ou consulta.dir.',
      });
    }
    if (user.is_blocked) {
      return res.status(403).json({ message: 'Esta conta está bloqueada.' });
    }
    // Modo simulação: aceita qualquer senha não vazia para facilitar testes
    const token = jwt.sign({ id: user.id, username: user.username }, SIM_JWT_SECRET, { expiresIn: '24h' });
    logAudit(user, 'LOGIN', `Login realizado em modo simulação (${user.username}).`);
    res.json({ token, user: { ...user } });
  });

  router.post('/auth/forgot-password', (req, res) => {
    const { email } = req.body || {};
    res.json({
      message: `[Simulação] Se o e-mail "${email || ''}" estiver cadastrado, as instruções de redefinição seriam enviadas.`,
    });
  });

  router.post('/auth/change-password', requireAuth, (req, res) => {
    req.user.mustChangePassword = false;
    logAudit(req.user, 'PASSWORD_CHANGE', `Senha alterada (simulado) para ${req.user.username}.`);
    res.json({ message: 'Senha atualizada com sucesso (modo simulação).' });
  });

  // --- Public Schedule ---
  router.get('/schedule/public', (req, res) => {
    const targetDate = normalizeIso(req.query.weekStartDate) || state.baseMonday;
    const weekEndDate = addDaysIso(targetDate, 6);
    const collaborators = state.collaborators.map((c) => ({
      ...c,
      schedule: getScheduleFor(c.id, targetDate),
    }));
    res.json({
      collaborators,
      settings: buildPublicSettings(),
      statuses: state.statuses,
      departments: state.departments,
      weekHolidays: getHolidaysInRange(state, targetDate, weekEndDate),
      weekVacations: getVacationsInRange(state, targetDate, weekEndDate),
    });
  });

  // --- Initial Data ---
  router.get('/data/initial', requireAuth, (req, res) => {
    const targetDate = normalizeIso(req.query.weekStartDate) || state.baseMonday;
    const weekEndDate = addDaysIso(targetDate, 6);
    const allowedDepts = getAllowedDeptsForUser(req.user);

    const collaborators = state.collaborators
      .filter((c) => !allowedDepts || allowedDepts.includes(c.department))
      .map((c) => ({
        ...c,
        schedule: getScheduleFor(c.id, targetDate),
      }));

    const departments = state.departments.filter(
      (d) => !allowedDepts || allowedDepts.includes(d.name)
    );

    const publishedDepartmentsForWeek = Array.from(
      new Set(
        state.scheduleVersions
          .filter((v) => v.week_start_date === targetDate)
          .map((v) => v.department)
      )
    );

    res.json({
      user: { ...req.user },
      collaborators,
      settings: buildPublicSettings(),
      statuses: state.statuses,
      departments,
      weekHolidays: getHolidaysInRange(state, targetDate, weekEndDate),
      weekVacations: getVacationsInRange(state, targetDate, weekEndDate, allowedDepts),
      publishedDepartmentsForWeek,
    });
  });

  // --- Period Data (Reports) ---
  router.get('/data/period', requireAuth, (req, res) => {
    const startDate = normalizeIso(req.query.startDate) || state.prevMonday;
    const endDate = normalizeIso(req.query.endDate) || addDaysIso(state.baseMonday, 6);
    const allowedDepts = getAllowedDeptsForUser(req.user);

    const firstMonday = getMondayIso(new Date(`${startDate}T00:00:00Z`));
    const lastMonday = getMondayIso(new Date(`${endDate}T00:00:00Z`));
    const weeks = [];
    let w = firstMonday;
    let guard = 0;
    while (w <= lastMonday && guard < 60) {
      weeks.push(w);
      w = addDaysIso(w, 7);
      guard++;
    }

    const result = state.collaborators
      .filter((c) => !allowedDepts || allowedDepts.includes(c.department))
      .map((c) => ({
        id: c.id,
        name: c.name,
        department: c.department,
        schedules: weeks.map((wk) => ({
          week_start_date: wk,
          ...getScheduleFor(c.id, wk),
        })),
      }));

    res.json(result);
  });

  // --- Schedule Save / Comment / Publish / History ---
  router.post('/schedule/save', requireAuth, (req, res) => {
    const { collaborators = [], weekStartDate, department, changeReason } = req.body || {};
    const targetDate = normalizeIso(weekStartDate) || state.baseMonday;
    const isPublished = state.scheduleVersions.some(
      (v) => v.week_start_date === targetDate && (v.department === department || v.department === 'TODOS')
    );

    let postPublishCount = 0;
    collaborators.forEach((c) => {
      const existing = state.collaborators.find((item) => item.id === c.id);
      if (existing) {
        if (c.name) existing.name = c.name;
        if (c.department) existing.department = c.department;
      }
      const key = `${c.id}::${targetDate}`;
      const prev = state.schedules[key] || blankSchedule();
      const next = { ...prev, ...(c.schedule || {}) };

      if (isPublished) {
        WEEKDAY_KEYS.forEach((dayKey) => {
          if (prev[dayKey] !== next[dayKey]) {
            postPublishCount++;
            state.postPublishChanges.unshift({
              id: `sim-ppc-${Date.now()}-${c.id}-${dayKey}`,
              weekStartDate: targetDate,
              department: c.department || department || 'GERAL',
              collaboratorId: c.id,
              collaboratorName: c.name,
              dayKey,
              fieldChanged: 'status',
              oldValue: prev[dayKey] || '--',
              newValue: next[dayKey] || '--',
              changeReason: changeReason || 'Ajuste salvo após publicação (simulação)',
              changedByUserId: req.user.id,
              changedByName: req.user.name,
              versionIdAtChange: null,
              changedAt: new Date().toISOString(),
            });
          }
        });
      }
      state.schedules[key] = next;
    });

    logAudit(
      req.user,
      postPublishCount > 0 ? 'SCHEDULE_POST_PUBLISH_EDIT' : 'SCHEDULE_SAVE',
      `Salvou rascunho da escala (${department || 'TODOS'}) para semana ${targetDate}${changeReason ? ` — Motivo: ${changeReason}` : ''}.`
    );

    res.json({ message: 'Escala salva com sucesso (modo simulação)!', postPublishEditsRecorded: postPublishCount });
  });

  router.post('/schedule/comment', requireAuth, (req, res) => {
    const { collaboratorId, weekStartDate, day, comment } = req.body || {};
    const targetDate = normalizeIso(weekStartDate) || state.baseMonday;
    const key = `${collaboratorId}::${targetDate}`;
    const prev = state.schedules[key] || blankSchedule();
    state.schedules[key] = { ...prev, [`${day}_comment`]: comment || '' };
    logAudit(req.user, 'COMMENT_UPDATE', `Atualizou observação do colaborador ID ${collaboratorId} (${day}, ${targetDate}).`);
    res.json({ message: 'Comentário salvo com sucesso.' });
  });

  router.post('/schedule/publish', requireAuth, (req, res) => {
    const { collaborators = [], weekStartDate, weekEndDate, notes, ccEmails, saveCcEmails, department } = req.body || {};
    const targetStart = normalizeIso(weekStartDate) || state.baseMonday;
    const targetEnd = normalizeIso(weekEndDate) || addDaysIso(targetStart, 6);
    const dept = department || req.user.department || 'TODOS';

    if (saveCcEmails && typeof ccEmails === 'string') {
      req.user.saved_cc_emails = ccEmails;
    }

    const prevVersions = state.scheduleVersions.filter(
      (v) => v.week_start_date === targetStart && v.department === dept
    );
    const nextRev = prevVersions.length + 1;
    const versionId = state.nextIds.version++;
    const nowIso = new Date().toISOString();

    const version = {
      id: versionId,
      published_by_user_id: req.user.id,
      published_at: nowIso,
      submitted_at: nowIso,
      week_start_date: targetStart,
      week_end_date: targetEnd,
      department: dept,
      notes: notes || '',
      publisherName: req.user.name,
      revision_number: nextRev,
      supersedes_version_id: prevVersions[0]?.id || null,
      deadline_at: `${addDaysIso(targetStart, -3)}T17:00:00Z`,
      is_late_submission: 0,
      delay_minutes: 0,
    };
    state.scheduleVersions.unshift(version);

    const list = collaborators.length > 0
      ? collaborators
      : state.collaborators.filter((c) => dept === 'TODOS' || c.department === dept);

    state.scheduleVersionData[versionId] = list.map((c, idx) => {
      const s = c.schedule || getScheduleFor(c.id, targetStart);
      if (c.schedule) {
        state.schedules[`${c.id}::${targetStart}`] = { ...s };
      }
      return {
        id: versionId * 1000 + idx + 1,
        version_id: versionId,
        collaborator_id: c.id,
        collaborator_name: c.name,
        collaborator_department: c.department,
        ...s,
      };
    });

    state.proofPdfs.unshift({
      id: state.nextIds.proofPdf++,
      file_name: `Escala_${dept}_${targetStart}_v${nextRev}.pdf`,
      generated_at: nowIso,
      user_name: req.user.name,
      department: dept,
      week_start_date: targetStart,
      week_end_date: targetEnd,
    });

    state.emailQueue.unshift({
      id: state.nextIds.emailQueue++,
      email_type: 'SCHEDULE_PUBLISH',
      context_label: `Publicação ${dept} (${targetStart})`,
      recipient_to: state.settings.hrEmail,
      recipient_cc: ccEmails || null,
      subject: `[Simulação] Escala Oficial Publicada — ${dept} (${targetStart})`,
      status: 'SENT',
      attempts: 1,
      max_attempts: 72,
      last_error: null,
      next_retry_at: null,
      created_at: nowIso,
      sent_at: nowIso,
      has_attachments: 1,
    });

    logAudit(req.user, 'SCHEDULE_PUBLISH', `Publicou escala oficial de ${dept} (${targetStart}) — Revisão ${nextRev}.`);
    res.json({ message: 'Escala publicada com sucesso (simulação)!', versionId, revisionNumber: nextRev });
  });

  router.get('/schedule/history', requireAuth, (req, res) => {
    res.json(state.scheduleVersions);
  });

  router.get('/schedule/history/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    res.json(state.scheduleVersionData[id] || []);
  });

  router.get('/schedule/latest-published', requireAuth, (req, res) => {
    const dept = String(req.query.department || '').trim();
    const version = state.scheduleVersions.find((v) => !dept || dept === 'TODOS' || v.department === dept);
    if (!version) return res.json([]);
    const rows = state.scheduleVersionData[version.id] || [];
    res.json(
      rows.map((r) => ({
        name: r.collaborator_name,
        department: r.collaborator_department,
        schedule: {
          seg: r.seg, ter: r.ter, qua: r.qua, qui: r.qui, sex: r.sex, sab: r.sab, dom: r.dom,
          seg_comment: r.seg_comment || '', ter_comment: r.ter_comment || '', qua_comment: r.qua_comment || '',
          qui_comment: r.qui_comment || '', sex_comment: r.sex_comment || '', sab_comment: r.sab_comment || '', dom_comment: r.dom_comment || '',
        },
      }))
    );
  });

  router.post('/schedule/request-approval', requireAuth, (req, res) => {
    const { managerEmail, department, weekStartDate } = req.body || {};
    state.emailQueue.unshift({
      id: state.nextIds.emailQueue++,
      email_type: 'APPROVAL_REQUEST',
      context_label: `Aprovação ${department || 'TODOS'} (${weekStartDate})`,
      recipient_to: managerEmail || 'gestor@empresa.exemplo.br',
      recipient_cc: req.body?.ccEmails || null,
      subject: `[Simulação] Solicitação de Aprovação — ${department || 'TODOS'}`,
      status: 'SENT',
      attempts: 1,
      max_attempts: 72,
      last_error: null,
      next_retry_at: null,
      created_at: new Date().toISOString(),
      sent_at: new Date().toISOString(),
      has_attachments: 0,
    });
    logAudit(req.user, 'APPROVAL_REQUEST', `Solicitou aprovação de escala para ${managerEmail} (${department}).`);
    res.json({ message: 'Solicitação de aprovação registrada com sucesso (simulação)!' });
  });

  router.get('/schedule/approve/:token', (req, res) => {
    res.send('<h1>Aprovação simulada registrada com sucesso!</h1><p>Você já pode fechar esta janela.</p>');
  });

  router.post('/schedule/generate-with-ai', requireAuth, (req, res) => {
    const { collaborators = [] } = req.body || {};
    const updated = collaborators.map((c, idx) => ({
      ...c,
      schedule: {
        ...c.schedule,
        seg: idx % 2 === 0 ? 'HOME' : 'PRESENCIAL',
        ter: 'PRESENCIAL',
        qua: 'PRESENCIAL',
        qui: idx % 2 === 0 ? 'PRESENCIAL' : 'HOME',
        sex: idx % 3 === 0 ? 'PRESENCIAL' : 'HOME',
      },
    }));
    logAudit(req.user, 'AI_SCHEDULE_GENERATE', `Gerou sugestão simulada de escala balanceada para ${updated.length} colaboradores.`);
    res.json(updated);
  });

  router.post('/schedule/import-pdf', requireAuth, upload.single('pdfFile'), (req, res) => {
    res.json([
      { name: 'Novo Colaborador Importado 1', department: req.user.department || 'TI' },
      { name: 'Novo Colaborador Importado 2', department: req.user.department || 'TI' },
    ]);
  });

  // --- Collaborators ---
  router.post('/collaborators', requireAuth, (req, res) => {
    const { name, department } = req.body || {};
    const collab = {
      id: state.nextIds.collaborator++,
      name: name || 'NOVO COLABORADOR',
      department: department || req.user.department || 'ADMINISTRATIVO',
    };
    state.collaborators.push(collab);
    logAudit(req.user, 'COLLABORATOR_CREATE', `Adicionou colaborador '${collab.name}' (${collab.department}).`);
    res.status(201).json({ ...collab, schedule: blankSchedule() });
  });

  router.delete('/collaborators/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const idx = state.collaborators.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ message: 'Colaborador não encontrado.' });
    const [removed] = state.collaborators.splice(idx, 1);
    logAudit(req.user, 'COLLABORATOR_DELETE', `Removeu colaborador '${removed.name}' (${removed.department}).`);
    res.json({ message: 'Colaborador removido com sucesso.' });
  });

  // --- Proof PDFs ---
  router.get('/proof-pdfs', requireAuth, (req, res) => {
    res.json(state.proofPdfs);
  });

  router.get('/proof-pdfs/:id/download', requireAuth, (req, res) => {
    const pdf = state.proofPdfs.find((p) => p.id === Number(req.params.id));
    if (!pdf) return res.status(404).json({ message: 'Comprovante não encontrado.' });
    const content = `Comprovante Simulado - ${pdf.file_name}\nSetor: ${pdf.department}\nPeríodo: ${pdf.week_start_date} a ${pdf.week_end_date}\n`;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${pdf.file_name.replace(/\.pdf$/i, '')}.txt"`);
    res.send(content);
  });

  router.delete('/proof-pdfs/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    state.proofPdfs = state.proofPdfs.filter((p) => p.id !== id);
    res.status(204).send();
  });

  router.post('/proof-pdfs/manual', requireAuth, (req, res) => {
    const item = {
      id: state.nextIds.proofPdf++,
      file_name: req.body?.fileName || `Comprovante_Manual_${Date.now()}.pdf`,
      generated_at: new Date().toISOString(),
      user_name: req.user.name,
      department: req.body?.department || 'TODOS',
      week_start_date: req.body?.weekStartDate || state.baseMonday,
      week_end_date: req.body?.weekEndDate || addDaysIso(state.baseMonday, 6),
    };
    state.proofPdfs.unshift(item);
    res.status(201).json(item);
  });

  // --- Users & Permissions ---
  router.get('/users', requireAuth, (req, res) => {
    res.json(state.users);
  });

  router.post('/users', requireAuth, (req, res) => {
    const body = req.body || {};
    const perms = Array.isArray(body.permissions) ? body.permissions : [];
    const newUser = {
      id: state.nextIds.user++,
      username: body.username || `usuario.${state.nextIds.user}`,
      name: body.name || 'Novo Usuário',
      email: body.email || 'novo@empresa.exemplo.br',
      role: deriveRole(perms),
      department: body.department || 'ADMINISTRATIVO',
      managed_departments: Array.isArray(body.managed_departments) ? body.managed_departments : [],
      permissions: perms,
      mustChangePassword: false,
      saved_cc_emails: '',
      isSuperAdmin: false,
      is_super_admin: false,
      is_blocked: !!body.is_blocked,
    };
    state.users.push(newUser);
    logAudit(req.user, 'USER_CREATE', `Criou usuário '${newUser.name}' (@${newUser.username}).`);
    res.status(201).json(newUser);
  });

  router.put('/users/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const user = state.users.find((u) => u.id === id);
    if (!user) return res.status(404).json({ message: 'Usuário não encontrado.' });
    const body = req.body || {};
    Object.assign(user, {
      name: body.name ?? user.name,
      username: body.username ?? user.username,
      email: body.email ?? user.email,
      department: body.department ?? user.department,
      managed_departments: Array.isArray(body.managed_departments) ? body.managed_departments : user.managed_departments,
      permissions: Array.isArray(body.permissions) ? body.permissions : user.permissions,
      is_blocked: body.is_blocked !== undefined ? !!body.is_blocked : user.is_blocked,
    });
    user.role = deriveRole(user.permissions);
    logAudit(req.user, 'USER_UPDATE', `Atualizou usuário '${user.name}' (@${user.username}).`);
    res.json(user);
  });

  router.delete('/users/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    state.users = state.users.filter((u) => u.id !== id);
    logAudit(req.user, 'USER_DELETE', `Removeu usuário ID ${id}.`);
    res.status(204).send();
  });

  router.post('/users/:id/reset-password', requireAuth, (req, res) => {
    const tempPass = `Demo@${Math.floor(1000 + Math.random() * 9000)}`;
    res.json({ message: 'Senha redefinida (simulação).', newPassword: tempPass });
  });

  router.get('/permissions', requireAuth, (req, res) => {
    res.json(state.permissions);
  });

  router.get('/permissions/totvs-users', requireAuth, (req, res) => {
    res.json(
      state.users.map((u) => ({
        id: u.id,
        name: u.name,
        username: u.username,
        email: u.email,
        department: u.department,
        is_blocked: !!u.is_blocked,
        totvs_manage: u.permissions.includes('totvs:manage'),
        totvs_sync: u.permissions.includes('totvs:sync'),
        all_permissions: u.permissions,
      }))
    );
  });

  router.put('/permissions/totvs-users/bulk', requireAuth, (req, res) => {
    const { userIds = [], totvs_manage, totvs_sync } = req.body || {};
    state.users.forEach((u) => {
      if (!userIds.includes(u.id)) return;
      const set = new Set(u.permissions.filter((p) => p !== 'totvs:manage' && p !== 'totvs:sync'));
      if (totvs_manage) set.add('totvs:manage');
      if (totvs_sync) set.add('totvs:sync');
      u.permissions = Array.from(set);
    });
    res.json({ success: true, message: `Permissões TOTVS atualizadas para ${userIds.length} usuários (simulação).` });
  });

  router.put('/permissions/totvs-users/:userId', requireAuth, (req, res) => {
    const id = Number(req.params.userId);
    const { totvs_manage, totvs_sync } = req.body || {};
    const u = state.users.find((x) => x.id === id);
    if (!u) return res.status(404).json({ message: 'Usuário não encontrado.' });
    const set = new Set(u.permissions.filter((p) => p !== 'totvs:manage' && p !== 'totvs:sync'));
    if (totvs_manage) set.add('totvs:manage');
    if (totvs_sync) set.add('totvs:sync');
    u.permissions = Array.from(set);
    res.json({ success: true, message: 'Permissões TOTVS atualizadas (simulação).' });
  });

  // --- Departments ---
  router.get('/departments', requireAuth, (req, res) => {
    res.json(state.departments);
  });

  router.post('/departments', requireAuth, (req, res) => {
    const dept = {
      id: state.nextIds.department++,
      name: String(req.body?.name || 'NOVO SETOR').toUpperCase(),
      manager_email: req.body?.manager_email || '',
      physical_capacity: req.body?.physical_capacity ?? null,
      deadline_mode: req.body?.deadline_mode || 'inherit',
      deadline_weekday: req.body?.deadline_weekday || null,
      deadline_day: req.body?.deadline_day ?? null,
      deadline_time: req.body?.deadline_time || null,
      deadline_week_offset: req.body?.deadline_week_offset ?? -1,
      deadline_shift_on_holiday: req.body?.deadline_shift_on_holiday ?? 1,
    };
    state.departments.push(dept);
    logAudit(req.user, 'DEPT_CREATE', `Criou setor '${dept.name}'.`);
    res.status(201).json(dept);
  });

  router.put('/departments/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const dept = state.departments.find((d) => d.id === id);
    if (!dept) return res.status(404).json({ message: 'Setor não encontrado.' });
    Object.assign(dept, req.body || {});
    logAudit(req.user, 'DEPT_UPDATE', `Atualizou setor '${dept.name}'.`);
    res.json(dept);
  });

  router.delete('/departments/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    state.departments = state.departments.filter((d) => d.id !== id);
    res.status(204).send();
  });

  // --- Statuses ---
  router.get('/statuses', requireAuth, (req, res) => {
    res.json(state.statuses);
  });

  router.post('/statuses', requireAuth, (req, res) => {
    const status = {
      id: state.nextIds.status++,
      name: req.body?.name || 'NOVO',
      abbreviation: req.body?.abbreviation || '',
      description: req.body?.description || '',
      backgroundColor: req.body?.backgroundColor || 'bg-slate-200',
      textColor: req.body?.textColor || 'text-slate-800',
      borderColor: req.body?.borderColor || 'border-slate-300',
    };
    state.statuses.push(status);
    logAudit(req.user, 'STATUS_CREATE', `Criou status '${status.name}'.`);
    res.status(201).json(status);
  });

  router.put('/statuses/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const status = state.statuses.find((s) => s.id === id);
    if (!status) return res.status(404).json({ message: 'Status não encontrado.' });
    Object.assign(status, req.body || {});
    logAudit(req.user, 'STATUS_UPDATE', `Atualizou status '${status.name}'.`);
    res.json(status);
  });

  router.delete('/statuses/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    state.statuses = state.statuses.filter((s) => s.id !== id);
    res.status(204).send();
  });

  // --- Holidays ---
  router.get('/holidays/public', (req, res) => {
    const { year, startDate, endDate } = req.query;
    if (startDate && endDate) {
      return res.json(getHolidaysInRange(state, String(startDate), String(endDate)));
    }
    if (year) {
      return res.json(
        state.holidays.filter((h) => h.active && h.holiday_date.startsWith(`${year}-`))
      );
    }
    res.json(state.holidays.filter((h) => h.active));
  });

  router.get('/holidays', requireAuth, (req, res) => {
    const { year } = req.query;
    const list = year
      ? state.holidays.filter((h) => h.holiday_date.startsWith(`${year}-`))
      : state.holidays;
    res.json([...list].sort((a, b) => a.holiday_date.localeCompare(b.holiday_date)));
  });

  router.post('/holidays', requireAuth, (req, res) => {
    const h = {
      id: state.nextIds.holiday++,
      holiday_date: normalizeIso(req.body?.holiday_date) || state.baseMonday,
      name: req.body?.name || 'Feriado',
      scope: req.body?.scope || 'MUNICIPAL',
      state_uf: req.body?.state_uf || null,
      city_name: req.body?.city_name || null,
      is_recurring: req.body?.is_recurring ? 1 : 0,
      default_status: req.body?.default_status || state.settings.holiday_default_status || 'FERIADO',
      active: req.body?.active === false || req.body?.active === 0 ? 0 : 1,
    };
    state.holidays.push(h);
    res.status(201).json(h);
  });

  router.put('/holidays/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const h = state.holidays.find((x) => x.id === id);
    if (!h) return res.status(404).json({ message: 'Feriado não encontrado.' });
    Object.assign(h, req.body || {});
    res.json(h);
  });

  router.delete('/holidays/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    state.holidays = state.holidays.filter((x) => x.id !== id);
    res.status(204).send();
  });

  router.post('/holidays/sync-national', requireAuth, (req, res) => {
    res.json({ success: true, importedCount: 0, message: '[Simulação] Todos os feriados nacionais já estão sincronizados.' });
  });

  router.post('/holidays/test-api', requireAuth, (req, res) => {
    res.json({ success: true, provider: 'simulação-local', sampleCount: state.holidays.length, message: 'Conexão simulada com API de feriados OK!' });
  });

  router.post('/holidays/replicate-recurring', requireAuth, (req, res) => {
    res.json({ success: true, replicatedCount: 0, message: '[Simulação] Feriados recorrentes verificados.' });
  });

  router.post('/holidays/bulk-default-status', requireAuth, (req, res) => {
    const targetStatus = req.body?.default_status || 'FERIADO';
    state.holidays.forEach((h) => { h.default_status = targetStatus; });
    res.json({ success: true, updatedCount: state.holidays.length, message: `Status padrão atualizado para ${targetStatus}.` });
  });

  router.post('/holidays/default-status-setting', requireAuth, (req, res) => {
    state.settings.holiday_default_status = req.body?.default_status || 'FERIADO';
    res.json({ success: true, holiday_default_status: state.settings.holiday_default_status });
  });

  router.post('/holidays/extract-ai', requireAuth, (req, res) => {
    res.json({ holidays: [], message: '[Simulação] Extração de feriados por IA disponível com GEMINI_API_KEY configurada.' });
  });

  // --- Vacations ---
  router.get('/vacations', requireAuth, (req, res) => {
    res.json(state.vacations);
  });

  router.post('/vacations', requireAuth, (req, res) => {
    const body = req.body || {};
    const collab = state.collaborators.find((c) => c.id === Number(body.collaborator_id));
    if (!collab) return res.status(404).json({ message: 'Colaborador não encontrado.' });
    const vac = {
      id: state.nextIds.vacation++,
      collaborator_id: collab.id,
      collaborator_name: collab.name,
      collaborator_department: collab.department,
      start_date: normalizeIso(body.start_date) || state.baseMonday,
      end_date: normalizeIso(body.end_date) || addDaysIso(state.baseMonday, 4),
      status_name: body.status_name || 'FÉRIAS',
      notes: body.notes || null,
      overwrite_existing: body.overwrite_existing !== false ? 1 : 0,
      include_weekends: body.include_weekends ? 1 : 0,
      active: 1,
      created_by_user_id: req.user.id,
      created_by_name: req.user.name,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    state.vacations.unshift(vac);
    logAudit(req.user, 'VACATION_CREATE', `Programou ${vac.status_name} para ${collab.name} (${vac.start_date} a ${vac.end_date}).`);
    res.status(201).json({ vacation: vac, appliedDays: 5, message: 'Férias cadastradas e aplicadas (simulação).' });
  });

  router.put('/vacations/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const vac = state.vacations.find((v) => v.id === id);
    if (!vac) return res.status(404).json({ message: 'Registro não encontrado.' });
    Object.assign(vac, req.body || {}, { updated_at: new Date().toISOString() });
    res.json({ vacation: vac, message: 'Férias atualizadas (simulação).' });
  });

  router.post('/vacations/:id/apply', requireAuth, (req, res) => {
    res.json({ success: true, appliedDays: 5, message: 'Férias reaplicadas na escala (simulação).' });
  });

  router.delete('/vacations/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    state.vacations = state.vacations.filter((v) => v.id !== id);
    res.json({ success: true, message: 'Registro de férias removido (simulação).' });
  });

  // --- Audit Logs ---
  router.get('/audit-logs', requireAuth, (req, res) => {
    res.json(state.auditLogs);
  });

  router.post('/audit-logs/summarize', requireAuth, (req, res) => {
    const total = state.auditLogs.length;
    const summary = `**Resumo Executivo (Modo Simulação)**\n\nForam analisados **${total} eventos** registrados no ambiente de demonstração.\n\n- Publicações oficiais ativas: **${state.scheduleVersions.length}**\n- Alterações pós-publicação registradas: **${state.postPublishChanges.length}**\n- Colaboradores monitorados: **${state.collaborators.length}** em **${state.departments.length}** setores\n- Férias ativas programadas: **${state.vacations.length}**\n\nNenhuma anomalia crítica detectada.`;
    res.json({ summary });
  });

  // --- Settings & Integrations ---
  router.get('/settings/public', (req, res) => {
    res.json(buildPublicSettings());
  });

  router.get('/settings', requireAuth, (req, res) => {
    res.json(buildPublicSettings());
  });

  router.post('/settings/save', requireAuth, (req, res) => {
    state.settings = { ...state.settings, ...(req.body || {}) };
    logAudit(req.user, 'SETTINGS_UPDATE', 'Configurações do sistema atualizadas (modo simulação).');
    res.json({ message: 'Configurações salvas (simulação)!', settings: buildPublicSettings() });
  });

  router.post('/settings/test-smtp', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Conexão SMTP validada com sucesso!' });
  });

  router.post('/settings/test-ldap', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Bind LDAP validado com sucesso (24 contas encontradas).' });
  });

  router.post('/settings/sync-ldap', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Sincronização LDAP concluída: 0 novos usuários pendentes.' });
  });

  router.post('/settings/send-report-to-hr', requireAuth, (req, res) => {
    state.emailQueue.unshift({
      id: state.nextIds.emailQueue++,
      email_type: 'HR_REPORT',
      context_label: 'Envio manual de relatório ao RH',
      recipient_to: state.settings.hrEmail,
      recipient_cc: null,
      subject: '[Simulação] Relatório de Escalas para o RH',
      status: 'SENT',
      attempts: 1,
      max_attempts: 72,
      last_error: null,
      next_retry_at: null,
      created_at: new Date().toISOString(),
      sent_at: new Date().toISOString(),
      has_attachments: 1,
    });
    res.json({ success: true, message: '[Simulação] Relatório enviado para o e-mail do RH!' });
  });

  router.get('/settings/manager-reminders/summary', requireAuth, (req, res) => {
    const depts = state.departments.map((d) => {
      const members = state.collaborators.filter((c) => c.department === d.name);
      const filled = members.filter((c) => {
        const s = getScheduleFor(c.id, state.nextMonday);
        return ['seg', 'ter', 'qua', 'qui', 'sex'].every((k) => s[k] && s[k] !== '--');
      }).length;
      return {
        id: d.id,
        name: d.name,
        manager_email: d.manager_email,
        totalCollaborators: members.length,
        filledCollaborators: filled,
        status: filled === members.length ? 'COMPLETED' : 'PENDING',
      };
    });
    const pendingCount = depts.filter((d) => d.status === 'PENDING').length;
    res.json({
      enabled: !!state.settings.manager_schedule_deadline_enabled,
      deadlineType: state.settings.manager_schedule_deadline_type || 'weekly',
      deadlineWeekday: state.settings.manager_schedule_deadline_weekday || 'sex',
      deadlineWeekdayName: 'Sexta-feira',
      deadlineDay: state.settings.manager_schedule_deadline_day || 25,
      deadlineTime: state.settings.manager_schedule_deadline_time || '17:00',
      reminderSendTime: state.settings.manager_schedule_reminder_send_time || '09:00',
      deadlineFormatted: `${addDaysIso(state.nextMonday, -3)} às 17:00`,
      deadlineDateIso: addDaysIso(state.nextMonday, -3),
      daysBefore: state.settings.manager_schedule_reminder_days_before || '2,1',
      customMessage: state.settings.manager_schedule_reminder_custom_message || '',
      referenceMonth: state.nextMonday,
      referenceMonthYear: state.nextMonday.slice(0, 7),
      referencePeriodType: 'weekly',
      totalDepartments: depts.length,
      pendingDepartmentsCount: pendingCount,
      completedDepartmentsCount: depts.length - pendingCount,
      departments: depts,
      managers: depts.map((d) => ({
        name: d.manager_email.split('@')[0],
        email: d.manager_email,
        departments: [d.name],
        pendingDepartments: d.status === 'PENDING' ? [d.name] : [],
        completedDepartments: d.status === 'COMPLETED' ? [d.name] : [],
        hasPendingDept: d.status === 'PENDING',
      })),
      totalManagersCount: depts.length,
      pendingManagersCount: pendingCount,
      upcomingHolidays: getHolidaysInRange(state, state.baseMonday, addDaysIso(state.baseMonday, 30)),
      lastAlertSent: null,
      lastAlertDetails: null,
    });
  });

  router.post('/settings/manager-reminders/send-now', requireAuth, (req, res) => {
    res.json({ success: true, sentCount: 1, message: '[Simulação] Lembretes disparados para gestores com pendência.' });
  });

  router.get('/settings/hr-incomplete-alert/status', requireAuth, (req, res) => {
    res.json({
      enabled: !!state.settings.hr_incomplete_alert_enabled,
      mode: state.settings.hr_incomplete_alert_mode || 'after_deadline',
      alertTime: state.settings.hr_incomplete_alert_time || '18:00',
      delayMinutes: state.settings.hr_incomplete_alert_delay_minutes || 30,
      ccManager: !!state.settings.hr_incomplete_alert_cc_manager,
      skipHolidays: !!state.settings.hr_incomplete_alert_skip_holidays,
      hrEmail: state.settings.hrEmail,
      activeWeekdays: state.settings.activeWeekdays,
      timezone: state.settings.timezone,
      lastSentAt: null,
      lastDetails: 'Monitoramento em modo simulação',
    });
  });

  router.post('/settings/hr-incomplete-alert/run-now', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Verificação de escalas incompletas executada.' });
  });

  router.get('/settings/system-recovery/status', requireAuth, (req, res) => {
    res.json({
      isOnline: true,
      powerAlertEnabled: !!state.settings.system_recovery_email_enabled,
      networkAlertEnabled: !!state.settings.system_recovery_network_email_enabled,
      uptimeSeconds: Math.floor((Date.now() - state.bootTime) / 1000),
      bootTimestamp: new Date(state.bootTime).toISOString(),
      lastHeartbeat: new Date().toISOString(),
      lastDowntimeMinutes: 0,
      lastNotificationSentAt: null,
      lastShutdownReason: null,
      serverStatus: 'SIMULATION',
      networkStatus: 'ONLINE',
      networkLatencyMs: 12,
      networkTestedTarget: 'Simulação Local',
      recipientsCount: { total: 2, admins: 1, managers: 1, hr: true, additional: 0 },
      sampleRecipients: ['admin@empresa.exemplo.br', 'rh@empresa.exemplo.br'],
      allRecipients: ['admin@empresa.exemplo.br', 'rh@empresa.exemplo.br'],
    });
  });

  router.post('/settings/system-recovery/test-notification', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] E-mail de teste de disponibilidade enviado.' });
  });

  router.get('/settings/system-recovery/network-test', requireAuth, (req, res) => {
    res.json({ success: true, online: true, latencyMs: 12, message: '[Simulação] Conectividade de rede estável (12ms).' });
  });

  router.get('/settings/email-queue', requireAuth, (req, res) => {
    const items = state.emailQueue;
    res.json({
      smtpStatus: 'ONLINE',
      lastSmtpCheck: new Date().toISOString(),
      lastError: null,
      smtpHost: state.settings.smtpHost,
      pendingCount: items.filter((i) => i.status === 'PENDING' || i.status === 'RETRYING').length,
      sentCount: items.filter((i) => i.status === 'SENT').length,
      failedCount: items.filter((i) => i.status === 'FAILED').length,
      items,
    });
  });

  router.post('/settings/email-queue/check-smtp', requireAuth, (req, res) => {
    res.json({ success: true, smtpStatus: 'ONLINE', message: '[Simulação] Servidor SMTP online.' });
  });

  router.post('/settings/email-queue/process', requireAuth, (req, res) => {
    state.emailQueue.forEach((i) => {
      if (i.status === 'PENDING' || i.status === 'RETRYING') {
        i.status = 'SENT';
        i.attempts += 1;
        i.sent_at = new Date().toISOString();
      }
    });
    res.json({ success: true, message: '[Simulação] Fila processada e e-mails enviados!' });
  });

  router.post('/settings/email-queue/:id/retry', requireAuth, (req, res) => {
    const item = state.emailQueue.find((i) => i.id === Number(req.params.id));
    if (item) {
      item.status = 'SENT';
      item.attempts += 1;
      item.sent_at = new Date().toISOString();
    }
    res.json({ success: true, message: '[Simulação] E-mail reenviado com sucesso!' });
  });

  router.delete('/settings/email-queue/:id', requireAuth, (req, res) => {
    state.emailQueue = state.emailQueue.filter((i) => i.id !== Number(req.params.id));
    res.json({ success: true });
  });

  router.post('/settings/email-queue/clear-completed', requireAuth, (req, res) => {
    state.emailQueue = state.emailQueue.filter((i) => i.status !== 'SENT' && i.status !== 'CANCELLED');
    res.json({ success: true, message: 'Histórico concluído limpo.' });
  });

  // --- TOTVS RM ---
  router.get('/totvs/status', requireAuth, (req, res) => {
    res.json({
      totvs_enabled: !!state.settings.totvs_enabled,
      isOnline: !!state.settings.totvs_enabled,
      statusText: state.settings.totvs_enabled ? 'Online' : 'Desativado',
      statusMessage: state.settings.totvs_enabled ? 'Conectado ao ERP RM (Simulação)' : 'Integração desativada',
      alertMessage: null,
      totvs_last_sync: state.settings.totvs_last_sync,
    });
  });

  router.get('/totvs/permissions-summary', requireAuth, (req, res) => {
    const withManage = state.users.filter((u) => u.permissions.includes('totvs:manage')).length;
    const withSync = state.users.filter((u) => u.permissions.includes('totvs:sync')).length;
    res.json({
      totalUsers: state.users.length,
      totvsManageCount: withManage,
      totvsSyncCount: withSync,
      alertsEnabled: !!state.settings.totvs_permission_alerts_enabled,
    });
  });

  router.post('/totvs/toggle-permission-alerts', requireAuth, (req, res) => {
    state.settings.totvs_permission_alerts_enabled = !!req.body?.enabled;
    res.json({ success: true, totvs_permission_alerts_enabled: state.settings.totvs_permission_alerts_enabled });
  });

  router.post('/totvs/test-connection', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Conexão com TOTVS RM validada com sucesso (24 colaboradores ativos).' });
  });

  router.post('/totvs/sync', requireAuth, (req, res) => {
    state.settings.totvs_last_sync = new Date().toISOString();
    logAudit(req.user, 'TOTVS_SYNC', `Sincronização simulada com TOTVS RM: ${state.collaborators.length} colaboradores conferidos.`);
    res.json({
      success: true,
      syncedCount: state.collaborators.length,
      updatedCount: 0,
      createdCount: 0,
      message: `[Simulação] Sincronização concluída! ${state.collaborators.length} colaboradores verificados.`,
    });
  });

  router.post('/totvs/export-layout', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Layout de exportação gerado para TOTVS RM.' });
  });

  router.post('/totvs/test-alert-email', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] E-mail de alerta TOTVS enviado!' });
  });

  router.post('/totvs/check-permissions', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Auditoria de permissões TOTVS concluída sem divergências.' });
  });

  // --- Backup ---
  router.get('/backup/list-server-backups', requireAuth, (req, res) => {
    res.json(state.serverBackups);
  });

  router.post('/backup/create', requireAuth, (req, res) => {
    const zip = new AdmZip();
    zip.addFile('simulation_snapshot.json', Buffer.from(JSON.stringify({
      exportedAt: new Date().toISOString(),
      mode: 'SIMULATION',
      departments: state.departments,
      collaborators: state.collaborators,
      statuses: state.statuses,
      holidays: state.holidays,
      vacations: state.vacations,
      scheduleVersions: state.scheduleVersions,
    }, null, 2), 'utf8'));
    const buffer = zip.toBuffer();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="backup-simulacao-${state.baseMonday}.zip"`);
    res.send(buffer);
  });

  router.post('/backup/run-server-side', requireAuth, (req, res) => {
    const fname = `backup-manual-${new Date().toISOString().split('T')[0]}-${Date.now().toString().slice(-4)}.zip`;
    state.serverBackups.unshift({ filename: fname, size: '1.5 MB', createdAt: new Date().toISOString() });
    res.json({ success: true, filename: fname });
  });

  router.get('/backup/download-server-backup/:filename', requireAuth, (req, res) => {
    const zip = new AdmZip();
    zip.addFile('README.txt', Buffer.from(`Backup simulado: ${req.params.filename}\n`, 'utf8'));
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.filename}"`);
    res.send(zip.toBuffer());
  });

  router.delete('/backup/delete-server-backup/:filename', requireAuth, (req, res) => {
    state.serverBackups = state.serverBackups.filter((b) => b.filename !== req.params.filename);
    res.json({ success: true });
  });

  router.post('/backup/restore', requireAuth, upload.single('backupFile'), (req, res) => {
    state = createInitialState();
    res.json({ success: true, message: '[Simulação] Dados restaurados para o estado inicial de demonstração.' });
  });

  router.post('/backup/restore-server-file', requireAuth, (req, res) => {
    state = createInitialState();
    res.json({ success: true, message: '[Simulação] Dados restaurados para o estado inicial de demonstração.' });
  });

  router.post('/backup/email', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Backup enviado por e-mail!' });
  });

  router.post('/backup/email-hr-report', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Relatório mensal do RH enviado por e-mail!' });
  });

  router.post('/backup/run-hr-monthly', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Fechamento mensal do RH disparado!' });
  });

  router.get('/backup/debug-scheduler', requireAuth, (req, res) => {
    res.json({ mode: 'SIMULATION', status: 'ok' });
  });

  // --- Phase 1 Analytics ---
  router.get('/reports/phase1-analytics', requireAuth, (req, res) => {
    const startDate = normalizeIso(req.query.startDate) || state.prevMonday;
    const endDate = normalizeIso(req.query.endDate) || addDaysIso(state.baseMonday, 6);
    const allowedDepts = getAllowedDeptsForUser(req.user);

    const firstMonday = getMondayIso(new Date(`${startDate}T00:00:00Z`));
    const lastMonday = getMondayIso(new Date(`${endDate}T00:00:00Z`));
    const weeks = [];
    let w = firstMonday;
    let guard = 0;
    while (w <= lastMonday && guard < 60) {
      weeks.push(w);
      w = addDaysIso(w, 7);
      guard++;
    }

    const collaborators = state.collaborators
      .filter((c) => !allowedDepts || allowedDepts.includes(c.department))
      .map((c) => ({
        id: c.id,
        name: c.name,
        department: c.department,
        schedules: weeks.map((wk) => ({
          week_start_date: wk,
          ...getScheduleFor(c.id, wk),
        })),
      }));

    const departments = state.departments.filter(
      (d) => !allowedDepts || allowedDepts.includes(d.name)
    );

    res.json({
      collaborators,
      departments,
      holidays: getHolidaysInRange(state, startDate, endDate),
      vacations: getVacationsInRange(state, startDate, endDate, allowedDepts),
      governance: {
        postPublishEditsCount: state.postPublishChanges.length,
        republicationsCount: state.scheduleVersions.filter((v) => v.revision_number > 1).length,
      },
    });
  });

  // --- Phase 2 Governance Analytics ---
  router.get('/reports/phase2-governance', requireAuth, (req, res) => {
    const startDate = normalizeIso(req.query.startDate) || addDaysIso(state.baseMonday, -28);
    const endDate = normalizeIso(req.query.endDate) || addDaysIso(state.baseMonday, 6);
    const allowedDepts = getAllowedDeptsForUser(req.user);

    const submissions = state.scheduleVersions
      .filter((v) => v.week_start_date <= endDate && v.week_end_date >= startDate)
      .filter((v) => !allowedDepts || allowedDepts.includes(v.department))
      .map((v) => {
        const deptObj = state.departments.find((d) => d.name === v.department);
        const postCount = state.postPublishChanges.filter(
          (c) => c.weekStartDate === v.week_start_date && c.department === v.department
        ).length;
        const statusIndicator = v.is_late_submission
          ? 'ATRASADO'
          : postCount > 0
            ? 'ATENCAO'
            : 'NO_PRAZO';
        return {
          versionId: v.id,
          weekStartDate: v.week_start_date,
          weekEndDate: v.week_end_date,
          department: v.department,
          managerName: v.publisherName || 'Gestor',
          managerEmail: deptObj?.manager_email || '',
          publisherName: v.publisherName || 'Gestor',
          submittedAt: v.submitted_at,
          isLegacyTimestamp: false,
          effectiveDeadlineAt: v.deadline_at,
          deadlineShiftedReason: null,
          deadlineMode: deptObj?.deadline_mode || 'inherit',
          isLate: !!v.is_late_submission,
          delayMinutes: v.delay_minutes || 0,
          revisionNumber: v.revision_number || 1,
          postPublishChangesCount: postCount,
          statusIndicator,
          notes: v.notes || '',
        };
      });

    const allDates = listDatesInRange(startDate, endDate).filter(isBusinessDay);
    const holidays = getHolidaysInRange(state, startDate, endDate);
    const holidaySet = new Set(holidays.map((h) => h.holiday_date));
    const vacations = getVacationsInRange(state, startDate, endDate, allowedDepts);

    const buildAbsenceRow = (deptName, datesSubset, monthKey = null) => {
      const members = state.collaborators.filter((c) => c.department === deptName);
      const businessDaysCount = datesSubset.length;
      const grossCapacityDays = members.length * businessDaysCount;
      let holidayDays = 0;
      let vacationDays = 0;
      let medicalLeaveDays = 0;
      let otherAbsenceDays = 0;
      let scheduledWorkDays = 0;
      let unscheduledDays = 0;

      members.forEach((c) => {
        datesSubset.forEach((iso) => {
          const wk = getMondayIso(new Date(`${iso}T00:00:00Z`));
          const dk = dayKeyFromIso(iso);
          const sched = getScheduleFor(c.id, wk);
          const val = String(sched[dk] || '--').trim().toUpperCase();
          if (holidaySet.has(iso) || val === 'FERIADO') {
            holidayDays++;
          } else if (val === 'FÉRIAS' || val === 'FERIAS') {
            vacationDays++;
          } else if (val.includes('ATESTADO') || val.includes('LICEN')) {
            medicalLeaveDays++;
          } else if (val === 'FOLGA') {
            otherAbsenceDays++;
          } else if (!val || val === '--') {
            unscheduledDays++;
          } else {
            scheduledWorkDays++;
          }
        });
      });

      const totalAbsenceDays = holidayDays + vacationDays + medicalLeaveDays + otherAbsenceDays;
      const netOperationalCapacityDays = Math.max(0, grossCapacityDays - totalAbsenceDays);
      return {
        department: deptName,
        monthKey,
        collaboratorsCount: members.length,
        businessDaysCount,
        grossCapacityDays,
        holidayDays,
        vacationDays,
        medicalLeaveDays,
        otherAbsenceDays,
        totalAbsenceDays,
        netOperationalCapacityDays,
        netOperationalCapacityPct: grossCapacityDays > 0 ? Number(((netOperationalCapacityDays / grossCapacityDays) * 100).toFixed(1)) : 0,
        absenteeismLossPct: grossCapacityDays > 0 ? Number(((totalAbsenceDays / grossCapacityDays) * 100).toFixed(1)) : 0,
        scheduledWorkDays,
        unscheduledDays,
        netCoveragePct: netOperationalCapacityDays > 0 ? Number(((scheduledWorkDays / netOperationalCapacityDays) * 100).toFixed(1)) : 0,
      };
    };

    const deptList = state.departments.filter((d) => !allowedDepts || allowedDepts.includes(d.name));
    const byDepartment = deptList.map((d) => buildAbsenceRow(d.name, allDates, null));

    const months = Array.from(new Set(allDates.map((iso) => iso.slice(0, 7))));
    const byDepartmentMonth = [];
    months.forEach((m) => {
      const mDates = allDates.filter((iso) => iso.startsWith(m));
      deptList.forEach((d) => byDepartmentMonth.push(buildAbsenceRow(d.name, mDates, m)));
    });

    res.json({
      startDate,
      endDate,
      adherence: {
        submissions,
        retroactiveChanges: state.postPublishChanges.filter(
          (c) => !allowedDepts || allowedDepts.includes(c.department)
        ),
        legacyTimestampCount: 0,
        departmentsConfig: deptList.map((d) => ({
          id: d.id,
          name: d.name,
          manager_email: d.manager_email,
          deadline_mode: d.deadline_mode || 'inherit',
          deadline_weekday: d.deadline_weekday || null,
          deadline_day: d.deadline_day ?? null,
          deadline_time: d.deadline_time || null,
          deadline_week_offset: d.deadline_week_offset ?? -1,
          deadline_shift_on_holiday: !!d.deadline_shift_on_holiday,
        })),
      },
      absenceImpact: {
        businessDaysCount: allDates.length,
        byDepartment,
        byDepartmentMonth,
        holidaysCount: holidays.length,
        vacationsCount: vacations.length,
      },
    });
  });

  // --- Incomplete Schedules Audit ---
  router.get('/reports/incomplete-schedules-audit', requireAuth, (req, res) => {
    const weekStartDate = normalizeIso(req.query.weekStartDate) || state.nextMonday;
    const weekEndDate = addDaysIso(weekStartDate, 6);
    const deptFilter = req.query.department && req.query.department !== 'TODOS' ? String(req.query.department) : null;

    const depts = state.departments
      .filter((d) => !deptFilter || d.name === deptFilter)
      .map((d) => {
        const members = state.collaborators.filter((c) => c.department === d.name);
        const totalBusinessSlots = members.length * 5;
        let filledSlots = 0;
        const pendingCollaborators = [];

        members.forEach((c) => {
          const s = getScheduleFor(c.id, weekStartDate);
          const missingDays = ['seg', 'ter', 'qua', 'qui', 'sex'].filter((k) => !s[k] || s[k] === '--');
          filledSlots += 5 - missingDays.length;
          if (missingDays.length > 0) {
            pendingCollaborators.push({
              collaboratorId: c.id,
              name: c.name,
              department: d.name,
              missingDays,
            });
          }
        });

        const missingSlots = totalBusinessSlots - filledSlots;
        const pub = state.scheduleVersions.find(
          (v) => v.week_start_date === weekStartDate && v.department === d.name
        );

        return {
          department: d.name,
          managerName: (d.manager_email || '').split('@')[0] || 'Gestor',
          managerEmail: d.manager_email || '',
          isPublished: !!pub,
          publishedAt: pub?.published_at || null,
          revisionNumber: pub?.revision_number || 0,
          effectiveDeadlineAt: `${addDaysIso(weekStartDate, -3)}T17:00:00Z`,
          deadlineShiftedReason: null,
          isDeadlineExpired: false,
          totalCollaborators: members.length,
          totalBusinessSlots,
          excusedSlots: 0,
          applicableSlots: totalBusinessSlots,
          filledSlots,
          missingSlots,
          completionRatePct: totalBusinessSlots > 0 ? Number(((filledSlots / totalBusinessSlots) * 100).toFixed(1)) : 100,
          isIncomplete: missingSlots > 0,
          pendingCollaborators,
        };
      });

    const totalSlots = depts.reduce((acc, d) => acc + d.applicableSlots, 0);
    const totalFilled = depts.reduce((acc, d) => acc + d.filledSlots, 0);

    res.json({
      weekStartDate,
      weekEndDate,
      generatedAt: new Date().toISOString(),
      departments: depts,
      summary: {
        totalDepartments: depts.length,
        incompleteDepartmentsCount: depts.filter((d) => d.isIncomplete).length,
        unsubmittedCount: depts.filter((d) => !d.isPublished).length,
        overallCompletionRatePct: totalSlots > 0 ? Number(((totalFilled / totalSlots) * 100).toFixed(1)) : 100,
      },
    });
  });

  router.post('/reports/incomplete-schedules/generate-notification', requireAuth, (req, res) => {
    const dept = req.body?.department || 'JURÍDICO';
    const weekStartDate = normalizeIso(req.body?.weekStartDate) || state.nextMonday;
    const deptObj = state.departments.find((d) => d.name === dept) || state.departments[0];
    const bodyMarkdown = `Prezados,\n\nIdentificamos pendências de preenchimento na escala do setor **${dept}** para a semana iniciando em **${weekStartDate}**.\n\nSolicitamos a conclusão e publicação da escala o quanto antes.\n\nAtenciosamente,\nRH Empresa Modelo`;
    res.json({
      success: true,
      subject: `[Empresa Modelo] Pendência de preenchimento de escala — ${dept} (${weekStartDate})`,
      summary: `Notificação gerada em modo simulação para ${dept}.`,
      bodyMarkdown,
      bodyHtml: `<p>${bodyMarkdown.replace(/\n\n/g, '</p><p>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</p>`,
      usedAi: false,
      model: 'simulacao-local',
      hrEmail: state.settings.hrEmail,
      suggestedCc: deptObj?.manager_email || '',
      audit: {
        department: dept,
        managerName: (deptObj?.manager_email || '').split('@')[0] || 'Gestor',
        managerEmail: deptObj?.manager_email || '',
        isPublished: false,
        publishedAt: null,
        revisionNumber: 0,
        effectiveDeadlineAt: null,
        deadlineShiftedReason: null,
        isDeadlineExpired: false,
        totalCollaborators: 0,
        totalBusinessSlots: 0,
        excusedSlots: 0,
        applicableSlots: 0,
        filledSlots: 0,
        missingSlots: 0,
        completionRatePct: 0,
        isIncomplete: true,
        pendingCollaborators: [],
      },
    });
  });

  router.post('/reports/incomplete-schedules/send-alert', requireAuth, (req, res) => {
    res.json({ success: true, message: '[Simulação] Alerta de escala incompleta enviado com sucesso!' });
  });

  return router;
};

module.exports = { createSimulationRouter };
