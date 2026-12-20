// Dados e utilitários em memória para o Modo Simulação (Empresa Modelo 2026)

const WEEKDAY_KEYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

const toIsoDate = (d) => d.toISOString().split('T')[0];

const getMondayIso = (refDate = new Date()) => {
  const d = new Date(Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate()));
  const day = d.getUTCDay();
  const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
  d.setUTCDate(diff);
  return toIsoDate(d);
};

const addDaysIso = (dateStr, days) => {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
};

const PERMISSIONS = [
  { id: 1, name: 'schedule:read:own', description: 'Ver escala do próprio setor', category: 'Escala' },
  { id: 2, name: 'schedule:read:all', description: 'Ver escala de todos os setores', category: 'Escala' },
  { id: 3, name: 'schedule:edit:own', description: 'Editar escala do próprio setor', category: 'Escala' },
  { id: 4, name: 'schedule:edit:all', description: 'Editar escala de todos os setores', category: 'Escala' },
  { id: 5, name: 'schedule:publish', description: 'Publicar escala oficial', category: 'Escala' },
  { id: 6, name: 'users:manage', description: 'Gerenciar usuários e permissões', category: 'Usuários' },
  { id: 7, name: 'settings:read', description: 'Acessar tela de configurações', category: 'Configurações' },
  { id: 8, name: 'settings:manage:hr', description: 'Gerenciar e-mail do RH', category: 'Configurações' },
  { id: 9, name: 'settings:manage:smtp', description: 'Configurar SMTP (E-mail)', category: 'Configurações' },
  { id: 10, name: 'settings:manage:ldap', description: 'Configurar AD/LDAP', category: 'Configurações' },
  { id: 11, name: 'settings:sync:ldap', description: 'Sincronizar usuários com AD', category: 'Configurações' },
  { id: 12, name: 'settings:manage:statuses', description: 'Gerenciar status e cores', category: 'Configurações' },
  { id: 13, name: 'settings:manage:departments', description: 'Gerenciar setores', category: 'Configurações' },
  { id: 14, name: 'audit:read:system', description: 'Ver histórico de auditoria', category: 'Sistema' },
  { id: 15, name: 'system:backup', description: 'Gerenciar backups', category: 'Sistema' },
  { id: 16, name: 'system:restore', description: 'Restaurar sistema', category: 'Sistema' },
  { id: 17, name: 'schedule:generate:ai', description: 'Usar Agente de IA', category: 'Escala' },
  { id: 18, name: 'reports:read', description: 'Ver relatórios gerenciais', category: 'Relatórios' },
  { id: 19, name: 'schedule:request-approval', description: 'Solicitar aprovação por e-mail', category: 'Escala' },
  { id: 20, name: 'schedule:read:all-viewonly', description: 'Ver todos os setores (Somente Leitura)', category: 'Escala' },
  { id: 21, name: 'system_backup_email', description: 'Enviar backup de relatório por e-mail', category: 'Sistema' },
  { id: 22, name: 'reports:read:payroll_only', description: 'Acessar relatórios para envio à Folha de Pagamento', category: 'Relatórios' },
  { id: 23, name: 'totvs:manage', description: 'Acessar e Gerenciar Integração ERP TOTVS RM', category: 'TOTVS RM' },
  { id: 24, name: 'totvs:sync', description: 'Executar Sincronização e Exportação para TOTVS RM', category: 'TOTVS RM' },
];

const ALL_PERM_NAMES = PERMISSIONS.map((p) => p.name);

const createInitialState = () => {
  const baseMonday = getMondayIso(new Date());
  const nextMonday = addDaysIso(baseMonday, 7);
  const prevMonday = addDaysIso(baseMonday, -7);
  const twoWeeksAgo = addDaysIso(baseMonday, -14);
  const threeWeeksAgo = addDaysIso(baseMonday, -21);
  const currentYear = Number(baseMonday.split('-')[0]) || 2026;

  const statuses = [
    { id: 1, name: '--', abbreviation: '--', description: 'Não Definido', backgroundColor: 'bg-gray-200', textColor: 'text-gray-700', borderColor: 'border-gray-300' },
    { id: 2, name: 'PRESENCIAL', abbreviation: 'PRESENCIAL', description: 'Presencial na Sede', backgroundColor: 'bg-blue-200', textColor: 'text-blue-800', borderColor: 'border-blue-300' },
    { id: 3, name: 'HOME', abbreviation: 'HOME', description: 'Home Office', backgroundColor: 'bg-green-200', textColor: 'text-green-800', borderColor: 'border-green-300' },
    { id: 4, name: 'EXTERNO', abbreviation: 'EXTERNO', description: 'Atividade Externa', backgroundColor: 'bg-purple-200', textColor: 'text-purple-800', borderColor: 'border-purple-300' },
    { id: 5, name: 'FOLGA', abbreviation: 'FOLGA', description: 'Folga Compensatória', backgroundColor: 'bg-pink-200', textColor: 'text-pink-800', borderColor: 'border-pink-300' },
    { id: 6, name: 'FERIADO', abbreviation: 'FER', description: 'Feriado Oficial', backgroundColor: 'bg-purple-200', textColor: 'text-purple-800', borderColor: 'border-purple-300' },
    { id: 7, name: 'FÉRIAS', abbreviation: 'FERI', description: 'Férias Programadas', backgroundColor: 'bg-amber-200', textColor: 'text-amber-900', borderColor: 'border-amber-300' },
    { id: 8, name: 'ATESTADO', abbreviation: 'ATES', description: 'Atestado Médico', backgroundColor: 'bg-rose-200', textColor: 'text-rose-800', borderColor: 'border-rose-300' },
    { id: 9, name: 'VIAGEM', abbreviation: 'VIAG', description: 'Viagem a Serviço', backgroundColor: 'bg-cyan-200', textColor: 'text-cyan-800', borderColor: 'border-cyan-300' },
  ];

  const departments = [
    {
      id: 1,
      name: 'TI',
      manager_email: 'carlos.mendes@empresa.exemplo.br',
      physical_capacity: 6,
      deadline_mode: 'weekly',
      deadline_weekday: 'sex',
      deadline_day: null,
      deadline_time: '17:00',
      deadline_week_offset: -1,
      deadline_shift_on_holiday: 1,
    },
    {
      id: 2,
      name: 'RH',
      manager_email: 'fernanda.costa@empresa.exemplo.br',
      physical_capacity: 4,
      deadline_mode: 'inherit',
      deadline_weekday: null,
      deadline_day: null,
      deadline_time: null,
      deadline_week_offset: -1,
      deadline_shift_on_holiday: 1,
    },
    {
      id: 3,
      name: 'FINANCEIRO',
      manager_email: 'ricardo.oliveira@empresa.exemplo.br',
      physical_capacity: 4,
      deadline_mode: 'weekly',
      deadline_weekday: 'qui',
      deadline_day: null,
      deadline_time: '18:00',
      deadline_week_offset: -1,
      deadline_shift_on_holiday: 1,
    },
    {
      id: 4,
      name: 'ADMINISTRATIVO',
      manager_email: 'patricia.almeida@empresa.exemplo.br',
      physical_capacity: 5,
      deadline_mode: 'inherit',
      deadline_weekday: null,
      deadline_day: null,
      deadline_time: null,
      deadline_week_offset: -1,
      deadline_shift_on_holiday: 1,
    },
    {
      id: 5,
      name: 'PROJETOS',
      manager_email: 'marcelo.souza@empresa.exemplo.br',
      physical_capacity: 5,
      deadline_mode: 'weekly',
      deadline_weekday: 'sex',
      deadline_day: null,
      deadline_time: '16:00',
      deadline_week_offset: -1,
      deadline_shift_on_holiday: 1,
    },
    {
      id: 6,
      name: 'JURÍDICO',
      manager_email: 'juliana.ferreira@empresa.exemplo.br',
      physical_capacity: 3,
      deadline_mode: 'inherit',
      deadline_weekday: null,
      deadline_day: null,
      deadline_time: null,
      deadline_week_offset: -1,
      deadline_shift_on_holiday: 1,
    },
  ];

  const users = [
    {
      id: 1,
      username: 'super.admin',
      name: 'Super Admin (Simulação)',
      email: 'superadmin@empresa.exemplo.br',
      role: 'Super Admin',
      department: 'SYSTEM',
      managed_departments: [],
      permissions: [...ALL_PERM_NAMES],
      mustChangePassword: false,
      saved_cc_emails: 'rh@empresa.exemplo.br',
      isSuperAdmin: true,
      is_super_admin: true,
      is_blocked: false,
    },
    {
      id: 2,
      username: 'admin.user',
      name: 'Administrador Geral',
      email: 'admin@empresa.exemplo.br',
      role: 'Administrador',
      department: 'ADMINISTRATIVO',
      managed_departments: ['ADMINISTRATIVO', 'TI', 'RH'],
      permissions: ALL_PERM_NAMES.filter((p) => !['settings:manage:ldap', 'settings:sync:ldap'].includes(p)),
      mustChangePassword: false,
      saved_cc_emails: 'rh@empresa.exemplo.br, diretoria@empresa.exemplo.br',
      isSuperAdmin: false,
      is_super_admin: false,
      is_blocked: false,
    },
    {
      id: 3,
      username: 'gestor.ti',
      name: 'Carlos Mendes',
      email: 'carlos.mendes@empresa.exemplo.br',
      role: 'Gestor de Setor',
      department: 'TI',
      managed_departments: ['TI', 'PROJETOS'],
      permissions: [
        'schedule:read:own',
        'schedule:edit:own',
        'schedule:publish',
        'schedule:request-approval',
        'schedule:generate:ai',
        'reports:read',
        'totvs:sync',
      ],
      mustChangePassword: false,
      saved_cc_emails: 'rh@empresa.exemplo.br',
      isSuperAdmin: false,
      is_super_admin: false,
      is_blocked: false,
    },
    {
      id: 4,
      username: 'gestor.rh',
      name: 'Fernanda Costa',
      email: 'fernanda.costa@empresa.exemplo.br',
      role: 'Gestor de RH',
      department: 'RH',
      managed_departments: ['RH'],
      permissions: [
        'schedule:read:all',
        'schedule:edit:own',
        'schedule:publish',
        'schedule:request-approval',
        'settings:read',
        'settings:manage:hr',
        'reports:read',
        'reports:read:payroll_only',
      ],
      mustChangePassword: false,
      saved_cc_emails: 'folha@empresa.exemplo.br',
      isSuperAdmin: false,
      is_super_admin: false,
      is_blocked: false,
    },
    {
      id: 5,
      username: 'consulta.dir',
      name: 'Roberto Nascimento',
      email: 'diretoria@empresa.exemplo.br',
      role: 'Consulta Diretoria',
      department: 'ADMINISTRATIVO',
      managed_departments: [],
      permissions: ['schedule:read:all-viewonly', 'reports:read'],
      mustChangePassword: false,
      saved_cc_emails: '',
      isSuperAdmin: false,
      is_super_admin: false,
      is_blocked: false,
    },
  ];

  const collaborators = [
    // TI (5)
    { id: 1, name: 'Ana Paula Silva', department: 'TI' },
    { id: 2, name: 'Bruno Henrique Rocha', department: 'TI' },
    { id: 3, name: 'Carlos Mendes', department: 'TI' },
    { id: 4, name: 'Daniela Martins', department: 'TI' },
    { id: 5, name: 'Eduardo Santos', department: 'TI' },
    // RH (4)
    { id: 6, name: 'Fernanda Costa', department: 'RH' },
    { id: 7, name: 'Gabriel Lima', department: 'RH' },
    { id: 8, name: 'Helena Ribeiro', department: 'RH' },
    { id: 9, name: 'Igor Azevedo', department: 'RH' },
    // FINANCEIRO (4)
    { id: 10, name: 'Ricardo Oliveira', department: 'FINANCEIRO' },
    { id: 11, name: 'Mariana Souza', department: 'FINANCEIRO' },
    { id: 12, name: 'Lucas Carvalho', department: 'FINANCEIRO' },
    { id: 13, name: 'Beatriz Gomes', department: 'FINANCEIRO' },
    // ADMINISTRATIVO (4)
    { id: 14, name: 'Patrícia Almeida', department: 'ADMINISTRATIVO' },
    { id: 15, name: 'Rafael Barbosa', department: 'ADMINISTRATIVO' },
    { id: 16, name: 'Camila Duarte', department: 'ADMINISTRATIVO' },
    { id: 17, name: 'Thiago Moreira', department: 'ADMINISTRATIVO' },
    // PROJETOS (4)
    { id: 18, name: 'Marcelo Souza', department: 'PROJETOS' },
    { id: 19, name: 'Larissa Nogueira', department: 'PROJETOS' },
    { id: 20, name: 'Felipe Araujo', department: 'PROJETOS' },
    { id: 21, name: 'Vanessa Teixeira', department: 'PROJETOS' },
    // JURÍDICO (3)
    { id: 22, name: 'Juliana Ferreira', department: 'JURÍDICO' },
    { id: 23, name: 'André Cardoso', department: 'JURÍDICO' },
    { id: 24, name: 'Sofia Monteiro', department: 'JURÍDICO' },
  ];

  const holidays = [
    { id: 1, holiday_date: `${currentYear}-01-01`, name: 'Confraternização Universal', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 2, holiday_date: `${currentYear}-01-20`, name: 'São Sebastião', scope: 'MUNICIPAL', state_uf: 'RJ', city_name: 'Rio de Janeiro', is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 3, holiday_date: `${currentYear}-02-17`, name: 'Carnaval', scope: 'FACULTATIVO', state_uf: null, city_name: null, is_recurring: 0, default_status: 'FERIADO', active: 1 },
    { id: 4, holiday_date: `${currentYear}-04-03`, name: 'Sexta-feira Santa', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 0, default_status: 'FERIADO', active: 1 },
    { id: 5, holiday_date: `${currentYear}-04-21`, name: 'Tiradentes', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 6, holiday_date: `${currentYear}-04-23`, name: 'Dia de São Jorge', scope: 'ESTADUAL', state_uf: 'RJ', city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 7, holiday_date: `${currentYear}-05-01`, name: 'Dia do Trabalho', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 8, holiday_date: `${currentYear}-06-04`, name: 'Corpus Christi', scope: 'FACULTATIVO', state_uf: null, city_name: null, is_recurring: 0, default_status: 'FERIADO', active: 1 },
    { id: 9, holiday_date: `${currentYear}-09-07`, name: 'Independência do Brasil', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 10, holiday_date: `${currentYear}-10-12`, name: 'Nossa Senhora Aparecida', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 11, holiday_date: `${currentYear}-11-02`, name: 'Finados', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 12, holiday_date: `${currentYear}-11-15`, name: 'Proclamação da República', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 13, holiday_date: `${currentYear}-11-20`, name: 'Consciência Negra', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
    { id: 14, holiday_date: `${currentYear}-12-25`, name: 'Natal', scope: 'NACIONAL', state_uf: null, city_name: null, is_recurring: 1, default_status: 'FERIADO', active: 1 },
  ];

  const vacations = [
    {
      id: 1,
      collaborator_id: 5,
      collaborator_name: 'Eduardo Santos',
      collaborator_department: 'TI',
      start_date: baseMonday,
      end_date: addDaysIso(nextMonday, 4),
      status_name: 'FÉRIAS',
      notes: 'Férias regulamentares (1º período)',
      overwrite_existing: 1,
      include_weekends: 0,
      active: 1,
      created_by_user_id: 4,
      created_by_name: 'Fernanda Costa',
      created_at: new Date(Date.now() - 86400000 * 12).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 12).toISOString(),
    },
    {
      id: 2,
      collaborator_id: 12,
      collaborator_name: 'Lucas Carvalho',
      collaborator_department: 'FINANCEIRO',
      start_date: addDaysIso(baseMonday, 14),
      end_date: addDaysIso(baseMonday, 25),
      status_name: 'FÉRIAS',
      notes: 'Férias programadas 15 dias',
      overwrite_existing: 1,
      include_weekends: 0,
      active: 1,
      created_by_user_id: 4,
      created_by_name: 'Fernanda Costa',
      created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 7).toISOString(),
    },
    {
      id: 3,
      collaborator_id: 20,
      collaborator_name: 'Felipe Araujo',
      collaborator_department: 'PROJETOS',
      start_date: prevMonday,
      end_date: addDaysIso(prevMonday, 4),
      status_name: 'FÉRIAS',
      notes: 'Recesso programado',
      overwrite_existing: 1,
      include_weekends: 0,
      active: 1,
      created_by_user_id: 2,
      created_by_name: 'Administrador Geral',
      created_at: new Date(Date.now() - 86400000 * 20).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 20).toISOString(),
    },
  ];

  // Key: `${collaboratorId}::${weekStartDate}`
  const schedules = {};

  const hybridPatterns = [
    ['HOME', 'PRESENCIAL', 'PRESENCIAL', 'PRESENCIAL', 'HOME'],
    ['PRESENCIAL', 'HOME', 'PRESENCIAL', 'HOME', 'PRESENCIAL'],
    ['PRESENCIAL', 'PRESENCIAL', 'PRESENCIAL', 'HOME', 'HOME'],
    ['HOME', 'HOME', 'PRESENCIAL', 'PRESENCIAL', 'PRESENCIAL'],
    ['PRESENCIAL', 'PRESENCIAL', 'PRESENCIAL', 'PRESENCIAL', 'HOME'],
    ['PRESENCIAL', 'EXTERNO', 'PRESENCIAL', 'HOME', 'PRESENCIAL'],
  ];

  const makeBlankSchedule = () => ({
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

  // Popular 7 semanas (4 anteriores, atual e 2 futuras)
  const seededWeeks = [-4, -3, -2, -1, 0, 1, 2].map((offset) => addDaysIso(baseMonday, offset * 7));

  seededWeeks.forEach((weekStart, wIdx) => {
    collaborators.forEach((c, cIdx) => {
      const pattern = hybridPatterns[(cIdx + wIdx) % hybridPatterns.length];
      const sched = makeBlankSchedule();

      // Deixa intencionalmente alguns slots '--' na próxima semana em PROJETOS/JURÍDICO para testar alerta de incompletude
      const leaveIncomplete = weekStart === nextMonday && c.department === 'JURÍDICO' && cIdx >= 22;

      ['seg', 'ter', 'qua', 'qui', 'sex'].forEach((dayKey, dIdx) => {
        if (leaveIncomplete && dIdx >= 3) {
          sched[dayKey] = '--';
          return;
        }
        sched[dayKey] = pattern[dIdx];
      });

      // Quarta fixa presencial
      if (!leaveIncomplete) {
        sched.qua = 'PRESENCIAL';
      }

      // Comentários e casos especiais realistas
      if (weekStart === baseMonday && c.id === 1) {
        sched.ter_comment = 'Reunião presencial de arquitetura TI às 10h';
      }
      if (weekStart === baseMonday && c.id === 7) {
        sched.qui = 'ATESTADO';
        sched.qui_comment = 'Consulta médica agendada (atestado entregue ao RH)';
      }
      if (weekStart === baseMonday && c.id === 18) {
        sched.ter = 'VIAGEM';
        sched.qua = 'VIAGEM';
        sched.ter_comment = 'Visita técnica em Niterói / Base Naval';
        sched.qua_comment = 'Retorno da visita técnica';
      }
      if (weekStart === baseMonday && c.id === 11) {
        sched.sex = 'FOLGA';
        sched.sex_comment = 'Folga compensatória de fechamento mensal';
      }
      if (weekStart === prevMonday && c.id === 14) {
        sched.seg = 'EXTERNO';
        sched.seg_comment = 'Treinamento institucional externo';
      }

      // Aplicar férias cadastradas
      ['seg', 'ter', 'qua', 'qui', 'sex'].forEach((dayKey, dIdx) => {
        const iso = addDaysIso(weekStart, dIdx);
        const vac = vacations.find(
          (v) => v.active && v.collaborator_id === c.id && iso >= v.start_date && iso <= v.end_date
        );
        if (vac) {
          sched[dayKey] = vac.status_name || 'FÉRIAS';
          sched[`${dayKey}_comment`] = vac.notes || 'Férias programadas';
        }
      });

      // Aplicar feriados cadastrados
      WEEKDAY_KEYS.forEach((dayKey, dIdx) => {
        const iso = addDaysIso(weekStart, dIdx);
        const hol = holidays.find((h) => h.active && h.holiday_date === iso);
        if (hol) {
          sched[dayKey] = hol.default_status || 'FERIADO';
          sched[`${dayKey}_comment`] = `${hol.name} (${hol.scope})`;
        }
      });

      schedules[`${c.id}::${weekStart}`] = sched;
    });
  });

  const buildVersionData = (versionId, dept, weekStart) => {
    const list = dept === 'TODOS' ? collaborators : collaborators.filter((c) => c.department === dept);
    return list.map((c, idx) => {
      const s = schedules[`${c.id}::${weekStart}`] || makeBlankSchedule();
      return {
        id: versionId * 1000 + idx + 1,
        version_id: versionId,
        collaborator_id: c.id,
        collaborator_name: c.name,
        collaborator_department: c.department,
        ...s,
      };
    });
  };

  const scheduleVersions = [
    {
      id: 1,
      published_by_user_id: 3,
      published_at: `${addDaysIso(twoWeeksAgo, -3)}T14:22:00Z`,
      submitted_at: `${addDaysIso(twoWeeksAgo, -3)}T14:22:00Z`,
      week_start_date: twoWeeksAgo,
      week_end_date: addDaysIso(twoWeeksAgo, 6),
      department: 'TI',
      notes: 'Escala padrão publicada dentro do prazo.',
      publisherName: 'Carlos Mendes',
      revision_number: 1,
      supersedes_version_id: null,
      deadline_at: `${addDaysIso(twoWeeksAgo, -3)}T17:00:00Z`,
      is_late_submission: 0,
      delay_minutes: 0,
    },
    {
      id: 2,
      published_by_user_id: 4,
      published_at: `${addDaysIso(prevMonday, -2)}T10:15:00Z`,
      submitted_at: `${addDaysIso(prevMonday, -2)}T10:15:00Z`,
      week_start_date: prevMonday,
      week_end_date: addDaysIso(prevMonday, 6),
      department: 'RH',
      notes: 'Publicação mensal validada pelo RH.',
      publisherName: 'Fernanda Costa',
      revision_number: 1,
      supersedes_version_id: null,
      deadline_at: `${addDaysIso(prevMonday, -3)}T18:00:00Z`,
      is_late_submission: 1,
      delay_minutes: 975,
    },
    {
      id: 3,
      published_by_user_id: 3,
      published_at: `${addDaysIso(baseMonday, -3)}T16:10:00Z`,
      submitted_at: `${addDaysIso(baseMonday, -3)}T16:10:00Z`,
      week_start_date: baseMonday,
      week_end_date: addDaysIso(baseMonday, 6),
      department: 'TI',
      notes: 'Escala semanal TI — presença reforçada na quarta-feira.',
      publisherName: 'Carlos Mendes',
      revision_number: 1,
      supersedes_version_id: null,
      deadline_at: `${addDaysIso(baseMonday, -3)}T17:00:00Z`,
      is_late_submission: 0,
      delay_minutes: 0,
    },
    {
      id: 4,
      published_by_user_id: 2,
      published_at: `${addDaysIso(baseMonday, -3)}T15:40:00Z`,
      submitted_at: `${addDaysIso(baseMonday, -3)}T15:40:00Z`,
      week_start_date: baseMonday,
      week_end_date: addDaysIso(baseMonday, 6),
      department: 'ADMINISTRATIVO',
      notes: 'Publicação oficial do setor Administrativo.',
      publisherName: 'Administrador Geral',
      revision_number: 1,
      supersedes_version_id: null,
      deadline_at: `${addDaysIso(baseMonday, -3)}T18:00:00Z`,
      is_late_submission: 0,
      delay_minutes: 0,
    },
    {
      id: 5,
      published_by_user_id: 2,
      published_at: `${addDaysIso(baseMonday, -2)}T11:30:00Z`,
      submitted_at: `${addDaysIso(baseMonday, -2)}T11:30:00Z`,
      week_start_date: baseMonday,
      week_end_date: addDaysIso(baseMonday, 6),
      department: 'FINANCEIRO',
      notes: 'Revisão 2 após inclusão de folga compensatória.',
      publisherName: 'Administrador Geral',
      revision_number: 2,
      supersedes_version_id: null,
      deadline_at: `${addDaysIso(baseMonday, -4)}T18:00:00Z`,
      is_late_submission: 1,
      delay_minutes: 2490,
    },
    {
      id: 6,
      published_by_user_id: 4,
      published_at: `${addDaysIso(threeWeeksAgo, -3)}T13:00:00Z`,
      submitted_at: `${addDaysIso(threeWeeksAgo, -3)}T13:00:00Z`,
      week_start_date: threeWeeksAgo,
      week_end_date: addDaysIso(threeWeeksAgo, 6),
      department: 'PROJETOS',
      notes: 'Escala de Projetos aprovada.',
      publisherName: 'Fernanda Costa',
      revision_number: 1,
      supersedes_version_id: null,
      deadline_at: `${addDaysIso(threeWeeksAgo, -3)}T16:00:00Z`,
      is_late_submission: 0,
      delay_minutes: 0,
    },
  ];

  const scheduleVersionData = {};
  scheduleVersions.forEach((v) => {
    scheduleVersionData[v.id] = buildVersionData(v.id, v.department, v.week_start_date);
  });

  const postPublishChanges = [
    {
      id: 'sim-ppc-1',
      weekStartDate: baseMonday,
      department: 'FINANCEIRO',
      collaboratorId: 11,
      collaboratorName: 'Mariana Souza',
      dayKey: 'sex',
      fieldChanged: 'status',
      oldValue: 'HOME',
      newValue: 'FOLGA',
      changeReason: 'Folga compensatória aprovada após fechamento mensal',
      changedByUserId: 2,
      changedByName: 'Administrador Geral',
      versionIdAtChange: 5,
      changedAt: `${addDaysIso(baseMonday, -1)}T09:42:00Z`,
    },
    {
      id: 'sim-ppc-2',
      weekStartDate: baseMonday,
      department: 'TI',
      collaboratorId: 2,
      collaboratorName: 'Bruno Henrique Rocha',
      dayKey: 'ter',
      fieldChanged: 'status',
      oldValue: 'HOME',
      newValue: 'PRESENCIAL',
      changeReason: 'Apoio presencial na manutenção do servidor local',
      changedByUserId: 3,
      changedByName: 'Carlos Mendes',
      versionIdAtChange: 3,
      changedAt: `${addDaysIso(baseMonday, -1)}T15:18:00Z`,
    },
  ];

  const settings = {
    hrEmail: 'rh@empresa.exemplo.br',
    smtpHost: 'smtp.office365.com',
    smtpPort: 587,
    smtpEncryption: 'starttls',
    smtpUser: 'escalas@empresa.exemplo.br',
    smtpPass: '',
    smtpAuthType: 'app_password',
    smtpOAuthProvider: 'microsoft',
    ldapHost: 'ad.empresa.local',
    ldapPort: 389,
    ldapUseSsl: false,
    ldapBindDn: 'CN=svc_escalas,DC=empresa,DC=local',
    ldapBindPass: '',
    ldapBaseDn: 'DC=empresa,DC=local',
    ldapSearchFilter: '(objectClass=user)',
    ldapAttrUsername: 'sAMAccountName',
    ldapAttrFullName: 'displayName',
    ldapAttrEmail: 'mail',
    syncEnabled: false,
    syncFrequency: 'weekly',
    pdfExportMode: 'complete',
    backup_mode: 'automatic',
    backup_type: 'complete',
    backup_frequency: 'daily',
    backup_day_of_week: 5,
    backup_time: '23:00',
    email_report_enabled: true,
    email_report_time: '08:00',
    hr_monthly_report_enabled: true,
    hr_monthly_report_time: '08:30',
    hr_monthly_report_day: 21,
    hr_report_period_type: 'custom_days',
    hr_report_period_start_day: 21,
    hr_report_period_end_day: 20,
    hr_report_period_start_date: null,
    hr_report_period_end_date: null,
    timezone: 'America/Sao_Paulo',
    fixedFemarDay: 'qua',
    activeWeekdays: 'seg,ter,qua,qui,sex',
    warnOnMondayFridayHome: true,
    warnOnSingleMondayOrFridayHome: true,
    warnOnWorkInHoliday: true,
    auto_fill_holidays: true,
    holiday_default_uf: 'RJ',
    holiday_default_city: 'Rio de Janeiro',
    holiday_default_status: 'FERIADO',
    holiday_api_provider: 'auto',
    holiday_apibrasil_url: 'https://feriados.apibrasil.pro/feriados',
    holiday_apibrasil_token: '',
    holiday_apibrasil_device_token: '',
    holiday_apibrasil_include_local: false,
    show_public_summary_counts: true,
    system_name: 'Sistema de Escalas',
    systemName: 'Sistema de Escalas',
    institution_name: 'Empresa Modelo (Simulação)',
    institutionName: 'Empresa Modelo (Simulação)',
    login_logo_url: null,
    login_background_url: null,
    login_logo_size: 160,
    intranet_url: 'http://intranet.empresa.exemplo.br',
    totvs_enabled: true,
    totvs_server_url: 'http://rm-simulacao.empresa.local:8051',
    totvs_user: 'mestre_sim',
    totvs_pass: '',
    totvs_cod_coligada: 1,
    totvs_cod_filial: 1,
    totvs_dataserver_func: 'FOPFUNCData',
    totvs_dataserver_secao: 'PSECAOData',
    totvs_auto_sync: true,
    totvs_sync_frequency: 'daily',
    totvs_last_sync: new Date(Date.now() - 3600000 * 4).toISOString(),
    totvs_alert_emails: 'ti@empresa.exemplo.br',
    totvs_send_email_on_error: true,
    totvs_permission_alerts_enabled: true,
    totvs_sync_scope: 'ONLY_REGISTERED',
    totvs_sync_exclude_keywords: 'ESTAGIARIO,TERCEIRIZADO',
    totvs_sync_allowed_departments: '',
    totvs_sync_auto_create_collaborators: false,
    manager_schedule_deadline_enabled: true,
    manager_schedule_deadline_type: 'weekly',
    manager_schedule_deadline_weekday: 'sex',
    manager_schedule_deadline_day: 25,
    manager_schedule_deadline_time: '17:00',
    manager_schedule_reminder_send_time: '09:00',
    manager_schedule_reminder_days_before: '2,1',
    manager_schedule_reminder_custom_message: 'Lembrete automático: favor concluir e publicar a escala da próxima semana.',
    system_recovery_email_enabled: false,
    system_recovery_network_email_enabled: false,
    system_recovery_min_downtime_minutes: 2,
    system_recovery_notify_admins: false,
    system_recovery_notify_managers: false,
    system_recovery_notify_hr: false,
    system_recovery_additional_emails: '',
    system_recovery_email_subject: '[Empresa Modelo] Retorno de Disponibilidade do Sistema',
    system_recovery_custom_message: '',
    email_queue_enabled: true,
    email_queue_retry_interval_minutes: 5,
    email_queue_max_retries: 72,
    email_queue_last_smtp_status: 'ONLINE',
    email_queue_last_smtp_check: new Date().toISOString(),
    email_queue_last_error: null,
    hr_incomplete_alert_enabled: false,
    hr_incomplete_alert_mode: 'after_deadline',
    hr_incomplete_alert_time: '18:00',
    hr_incomplete_alert_delay_minutes: 30,
    hr_incomplete_alert_cc_manager: true,
    hr_incomplete_alert_skip_holidays: true,
  };

  const auditLogs = [
    {
      id: 1,
      action_type: 'SYSTEM_START',
      details: 'Ambiente de simulação inicializado com dados demonstrativos da Empresa Modelo (24 colaboradores, 6 setores).',
      timestamp: new Date(Date.now() - 3600000 * 5).toISOString(),
      userName: 'Sistema',
      userEmail: 'sistema@empresa.exemplo.br',
    },
    {
      id: 2,
      action_type: 'SCHEDULE_PUBLISH',
      details: `Publicou a escala oficial do setor TI para a semana de ${baseMonday}.`,
      timestamp: `${addDaysIso(baseMonday, -3)}T16:10:00Z`,
      userName: 'Carlos Mendes',
      userEmail: 'carlos.mendes@empresa.exemplo.br',
    },
    {
      id: 3,
      action_type: 'SCHEDULE_PUBLISH',
      details: `Publicou a escala oficial do setor ADMINISTRATIVO para a semana de ${baseMonday}.`,
      timestamp: `${addDaysIso(baseMonday, -3)}T15:40:00Z`,
      userName: 'Administrador Geral',
      userEmail: 'admin@empresa.exemplo.br',
    },
    {
      id: 4,
      action_type: 'VACATION_CREATE',
      details: `Cadastrou férias programadas para Eduardo Santos (TI) de ${baseMonday} a ${addDaysIso(nextMonday, 4)}.`,
      timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
      userName: 'Fernanda Costa',
      userEmail: 'fernanda.costa@empresa.exemplo.br',
    },
    {
      id: 5,
      action_type: 'SCHEDULE_POST_PUBLISH_EDIT',
      details: `Alteração pós-publicação em FINANCEIRO (${baseMonday}): Mariana Souza (sex) HOME → FOLGA.`,
      timestamp: `${addDaysIso(baseMonday, -1)}T09:42:00Z`,
      userName: 'Administrador Geral',
      userEmail: 'admin@empresa.exemplo.br',
    },
    {
      id: 6,
      action_type: 'TOTVS_SYNC',
      details: 'Sincronização simulada com TOTVS RM concluída: 24 colaboradores verificados, 0 divergências.',
      timestamp: new Date(Date.now() - 3600000 * 4).toISOString(),
      userName: 'Super Admin (Simulação)',
      userEmail: 'superadmin@empresa.exemplo.br',
    },
  ];

  const proofPdfs = [
    {
      id: 1,
      file_name: `Escala_TI_${baseMonday}.pdf`,
      generated_at: `${addDaysIso(baseMonday, -3)}T16:10:05Z`,
      user_name: 'Carlos Mendes',
      department: 'TI',
      week_start_date: baseMonday,
      week_end_date: addDaysIso(baseMonday, 6),
    },
    {
      id: 2,
      file_name: `Escala_ADMINISTRATIVO_${baseMonday}.pdf`,
      generated_at: `${addDaysIso(baseMonday, -3)}T15:40:10Z`,
      user_name: 'Administrador Geral',
      department: 'ADMINISTRATIVO',
      week_start_date: baseMonday,
      week_end_date: addDaysIso(baseMonday, 6),
    },
  ];

  const serverBackups = [
    { filename: `backup-auto-${addDaysIso(baseMonday, -1)}.zip`, size: '1.4 MB', createdAt: new Date(Date.now() - 86400000).toISOString() },
    { filename: `backup-auto-${addDaysIso(baseMonday, -2)}.zip`, size: '1.3 MB', createdAt: new Date(Date.now() - 86400000 * 2).toISOString() },
  ];

  const emailQueue = [
    {
      id: 1,
      email_type: 'SCHEDULE_PUBLISH',
      context_label: `Publicação TI (${baseMonday})`,
      recipient_to: 'rh@empresa.exemplo.br',
      recipient_cc: 'carlos.mendes@empresa.exemplo.br',
      subject: `[Empresa Modelo] Escala Oficial Publicada — TI (${baseMonday})`,
      status: 'SENT',
      attempts: 1,
      max_attempts: 72,
      last_error: null,
      next_retry_at: null,
      created_at: `${addDaysIso(baseMonday, -3)}T16:10:02Z`,
      sent_at: `${addDaysIso(baseMonday, -3)}T16:10:04Z`,
      has_attachments: 1,
    },
    {
      id: 2,
      email_type: 'MANAGER_REMINDER',
      context_label: 'Lembrete Semanal Gestores',
      recipient_to: 'juliana.ferreira@empresa.exemplo.br',
      recipient_cc: null,
      subject: `[Empresa Modelo] Lembrete: escala pendente para ${nextMonday}`,
      status: 'PENDING',
      attempts: 0,
      max_attempts: 72,
      last_error: null,
      next_retry_at: new Date(Date.now() + 300000).toISOString(),
      created_at: new Date(Date.now() - 600000).toISOString(),
      sent_at: null,
      has_attachments: 0,
    },
  ];

  return {
    bootTime: Date.now(),
    baseMonday,
    nextMonday,
    prevMonday,
    permissions: PERMISSIONS,
    statuses,
    departments,
    users,
    collaborators,
    holidays,
    vacations,
    schedules,
    scheduleVersions,
    scheduleVersionData,
    postPublishChanges,
    settings,
    auditLogs,
    proofPdfs,
    serverBackups,
    emailQueue,
    nextIds: {
      user: 10,
      collaborator: 30,
      department: 10,
      status: 20,
      holiday: 50,
      vacation: 10,
      version: 20,
      audit: 20,
      proofPdf: 10,
      emailQueue: 10,
    },
  };
};

module.exports = {
  WEEKDAY_KEYS,
  getMondayIso,
  addDaysIso,
  toIsoDate,
  createInitialState,
};
