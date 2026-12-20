import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Modal from './Modal';
import { AppSettings, Collaborator, CollaboratorVacation, Holiday, ScheduleStatusOption } from '../types';
import { CalendarIcon, SpinnerIcon, SearchIcon, SyncIcon } from './Icons';

interface VacationScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  collaborators: Collaborator[];
  scheduleStatusOptions: ScheduleStatusOption[];
  appSettings: AppSettings | null;
  preselectedCollaboratorId?: number | null;
  selectedDepartment?: string;
  apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
  showNotification: (message: string, type?: 'success' | 'error') => void;
  onVacationChanged: () => void;
}

const WEEKDAY_KEYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

const formatPtBrDate = (isoDate: string): string => {
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : isoDate;
};

const getTodayIso = (): string => new Date().toISOString().split('T')[0];

const addDaysToIso = (isoDate: string, days: number): string => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
};

const VacationScheduleModal: React.FC<VacationScheduleModalProps> = ({
  isOpen,
  onClose,
  collaborators,
  scheduleStatusOptions,
  appSettings,
  preselectedCollaboratorId = null,
  selectedDepartment = 'TODOS',
  apiFetch,
  showNotification,
  onVacationChanged,
}) => {
  const [vacations, setVacations] = useState<CollaboratorVacation[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reapplyingId, setReapplyingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [rangeHolidays, setRangeHolidays] = useState<Holiday[]>([]);

  // Filter state for list
  const [listFilter, setListFilter] = useState<'upcoming' | 'all' | 'past'>('upcoming');
  const [listSearch, setListSearch] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [collabSearch, setCollabSearch] = useState('');
  const [selectedCollabId, setSelectedCollabId] = useState<number | ''>('');
  const [selectedCollabIds, setSelectedCollabIds] = useState<Set<number>>(new Set());
  const [startDate, setStartDate] = useState<string>(() => getTodayIso());
  const [endDate, setEndDate] = useState<string>(() => addDaysToIso(getTodayIso(), 14));
  const [statusName, setStatusName] = useState<string>('FÉRIAS');
  const [notes, setNotes] = useState<string>('');
  const [overwriteExisting, setOverwriteExisting] = useState<boolean>(true);
  const [includeWeekends, setIncludeWeekends] = useState<boolean>(false);
  const [isActive, setIsActive] = useState<boolean>(true);

  const defaultVacationStatus = useMemo(() => {
    const exact = scheduleStatusOptions.find((s) => s.name.trim().toUpperCase() === 'FÉRIAS');
    if (exact) return exact.name;
    const partial = scheduleStatusOptions.find((s) => s.name.trim().toUpperCase().includes('FERIAS') || s.name.trim().toUpperCase().includes('FÉRIAS'));
    if (partial) return partial.name;
    const firstNonEmpty = scheduleStatusOptions.find((s) => s.name !== '--');
    return firstNonEmpty?.name || 'FÉRIAS';
  }, [scheduleStatusOptions]);

  const selectableStatuses = useMemo(() => {
    const filtered = scheduleStatusOptions.filter((s) => s.name !== '--');
    if (!filtered.some((s) => s.name.trim().toUpperCase() === 'FÉRIAS')) {
      return [
        {
          id: -1,
          name: 'FÉRIAS',
          backgroundColor: 'bg-amber-200',
          textColor: 'text-amber-900',
          borderColor: 'border-amber-300',
          description: 'Férias Programadas',
        },
        ...filtered,
      ];
    }
    return filtered;
  }, [scheduleStatusOptions]);

  const sortedCollaborators = useMemo(() => {
    return [...collaborators].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [collaborators]);

  const filteredPickerCollaborators = useMemo(() => {
    const term = collabSearch.trim().toLowerCase();
    return sortedCollaborators.filter((c) => {
      if (selectedDepartment !== 'TODOS' && c.department !== selectedDepartment && !collabSearch.trim()) {
        return true; // Still allow viewing all authorized collaborators, or prioritize matching
      }
      if (!term) return true;
      return c.name.toLowerCase().includes(term) || (c.department || '').toLowerCase().includes(term);
    });
  }, [sortedCollaborators, collabSearch, selectedDepartment]);

  const resetForm = useCallback((targetCollabId?: number | null) => {
    const today = getTodayIso();
    setEditingId(null);
    setMultiSelectMode(false);
    setCollabSearch('');
    setSelectedCollabId(targetCollabId || (sortedCollaborators[0]?.id ?? ''));
    setSelectedCollabIds(targetCollabId ? new Set([targetCollabId]) : new Set());
    setStartDate(today);
    setEndDate(addDaysToIso(today, 14));
    setStatusName(defaultVacationStatus);
    setNotes('');
    setOverwriteExisting(true);
    setIncludeWeekends(false);
    setIsActive(true);
  }, [sortedCollaborators, defaultVacationStatus]);

  const fetchVacations = useCallback(async () => {
    setIsLoadingList(true);
    try {
      const data = await apiFetch('/vacations');
      setVacations(Array.isArray(data) ? data : []);
    } catch (error: any) {
      showNotification(error.message || 'Erro ao carregar agendamentos de férias.', 'error');
    } finally {
      setIsLoadingList(false);
    }
  }, [apiFetch, showNotification]);

  useEffect(() => {
    if (isOpen) {
      fetchVacations();
      resetForm(preselectedCollaboratorId);
      setConfirmDeleteId(null);
    }
  }, [isOpen, preselectedCollaboratorId, fetchVacations, resetForm]);

  useEffect(() => {
    if (!isOpen || !startDate || !endDate || startDate > endDate) {
      setRangeHolidays([]);
      return;
    }
    let cancelled = false;
    apiFetch(`/holidays/public?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`)
      .then((data) => {
        if (!cancelled) {
          setRangeHolidays(Array.isArray(data) ? data : []);
        }
      })
      .catch(() => {
        if (!cancelled) setRangeHolidays([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, startDate, endDate, apiFetch]);

  // Compute duration preview in real time (respecting FERIADO > FÉRIAS precedence)
  const rangeSummary = useMemo(() => {
    if (!startDate || !endDate || startDate > endDate) {
      return { valid: false, totalDays: 0, activeDays: 0, holidayDays: 0, vacationDays: 0 };
    }
    const activeWeekdays = new Set(
      (appSettings?.activeWeekdays || 'seg,ter,qua,qui,sex')
        .split(',')
        .map((s) => s.trim().toLowerCase())
    );
    const holidayIsoSet = new Set(
      rangeHolidays
        .filter((h) => h && h.active !== false && h.active !== 0)
        .map((h) => String(h.holiday_date || '').split('T')[0])
        .filter(Boolean)
    );
    const cursor = new Date(`${startDate}T00:00:00Z`);
    const endUtc = new Date(`${endDate}T00:00:00Z`);
    if (isNaN(cursor.getTime()) || isNaN(endUtc.getTime())) {
      return { valid: false, totalDays: 0, activeDays: 0, holidayDays: 0, vacationDays: 0 };
    }
    let totalDays = 0;
    let activeDays = 0;
    let holidayDays = 0;
    while (cursor <= endUtc && totalDays < 366) {
      totalDays++;
      const iso = cursor.toISOString().split('T')[0];
      const dayKey = WEEKDAY_KEYS[cursor.getUTCDay()];
      if (includeWeekends || activeWeekdays.has(dayKey)) {
        activeDays++;
        if (holidayIsoSet.has(iso)) {
          holidayDays++;
        }
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return {
      valid: true,
      totalDays,
      activeDays,
      holidayDays,
      vacationDays: Math.max(0, activeDays - holidayDays),
    };
  }, [startDate, endDate, includeWeekends, appSettings?.activeWeekdays, rangeHolidays]);

  const handleToggleMultiCollab = (id: number) => {
    setSelectedCollabIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rangeSummary.valid) {
      showNotification('Verifique as datas: a data de início deve ser anterior ou igual à data de término.', 'error');
      return;
    }

    if (editingId) {
      if (!selectedCollabId) {
        showNotification('Selecione o colaborador.', 'error');
        return;
      }
      setIsSubmitting(true);
      try {
        const res = await apiFetch(`/vacations/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify({
            collaborator_id: Number(selectedCollabId),
            start_date: startDate,
            end_date: endDate,
            status_name: statusName,
            notes,
            overwrite_existing: overwriteExisting,
            include_weekends: includeWeekends,
            active: isActive,
          }),
        });
        showNotification(res?.message || 'Agendamento atualizado com sucesso!');
        await fetchVacations();
        onVacationChanged();
        resetForm(preselectedCollaboratorId);
      } catch (error: any) {
        showNotification(error.message || 'Erro ao atualizar agendamento.', 'error');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const targetIds = multiSelectMode
      ? Array.from(selectedCollabIds)
      : selectedCollabId
        ? [Number(selectedCollabId)]
        : [];

    if (targetIds.length === 0) {
      showNotification('Selecione pelo menos um colaborador para agendar.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiFetch('/vacations', {
        method: 'POST',
        body: JSON.stringify({
          collaborator_ids: targetIds,
          start_date: startDate,
          end_date: endDate,
          status_name: statusName,
          notes,
          overwrite_existing: overwriteExisting,
          include_weekends: includeWeekends,
          active: isActive,
        }),
      });
      showNotification(res?.message || 'Férias agendadas e aplicadas na escala!');
      await fetchVacations();
      onVacationChanged();
      resetForm(preselectedCollaboratorId);
    } catch (error: any) {
      showNotification(error.message || 'Erro ao criar agendamento.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (v: CollaboratorVacation) => {
    setEditingId(v.id);
    setMultiSelectMode(false);
    setSelectedCollabId(v.collaborator_id);
    setStartDate(v.start_date);
    setEndDate(v.end_date);
    setStatusName(v.status_name || defaultVacationStatus);
    setNotes(v.notes || '');
    setOverwriteExisting(Boolean(v.overwrite_existing));
    setIncludeWeekends(Boolean(v.include_weekends));
    setIsActive(Boolean(v.active));
    setConfirmDeleteId(null);
  };

  const handleReapply = async (id: number) => {
    setReapplyingId(id);
    try {
      const res = await apiFetch(`/vacations/${id}/apply`, { method: 'POST' });
      showNotification(res?.message || 'Agendamento reaplicado com sucesso!');
      onVacationChanged();
    } catch (error: any) {
      showNotification(error.message || 'Erro ao reaplicar agendamento.', 'error');
    } finally {
      setReapplyingId(null);
    }
  };

  const handleDelete = async (id: number, clearSchedules: boolean) => {
    setDeletingId(id);
    try {
      const res = await apiFetch(`/vacations/${id}?clearSchedules=${clearSchedules ? 'true' : 'false'}`, {
        method: 'DELETE',
      });
      showNotification(res?.message || 'Agendamento excluído.');
      setConfirmDeleteId(null);
      if (editingId === id) {
        resetForm(preselectedCollaboratorId);
      }
      await fetchVacations();
      onVacationChanged();
    } catch (error: any) {
      showNotification(error.message || 'Erro ao excluir agendamento.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const todayIso = getTodayIso();

  const filteredVacations = useMemo(() => {
    const query = listSearch.trim().toLowerCase();
    return vacations.filter((v) => {
      if (listFilter === 'upcoming' && v.end_date < todayIso) return false;
      if (listFilter === 'past' && v.end_date >= todayIso) return false;
      if (query) {
        const nameMatch = (v.collaborator_name || '').toLowerCase().includes(query);
        const deptMatch = (v.collaborator_department || '').toLowerCase().includes(query);
        const statusMatch = (v.status_name || '').toLowerCase().includes(query);
        const notesMatch = (v.notes || '').toLowerCase().includes(query);
        if (!nameMatch && !deptMatch && !statusMatch && !notesMatch) return false;
      }
      return true;
    });
  }, [vacations, listFilter, listSearch, todayIso]);

  const getTimelineLabel = (v: CollaboratorVacation) => {
    if (!v.active) return { text: 'Inativo', cls: 'text-slate-500 dark:text-slate-400' };
    if (v.end_date < todayIso) return { text: 'Encerrado', cls: 'text-slate-500 dark:text-slate-400' };
    if (v.start_date <= todayIso && v.end_date >= todayIso) {
      return { text: 'Em andamento', cls: 'text-emerald-700 dark:text-emerald-400 font-semibold' };
    }
    return { text: 'Programado', cls: 'text-blue-700 dark:text-blue-400 font-semibold' };
  };

  const getDurationDays = (s: string, e: string) => {
    const ms = new Date(`${e}T00:00:00Z`).getTime() - new Date(`${s}T00:00:00Z`).getTime();
    if (isNaN(ms) || ms < 0) return 0;
    return Math.round(ms / 86400000) + 1;
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Agendamento Automático de Férias e Afastamentos" size="xl">
      <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 bg-white dark:bg-slate-900">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-5 space-y-4 pb-2 lg:border-r lg:border-slate-200 dark:lg:border-slate-800 lg:pr-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>{editingId ? 'Editar Agendamento' : 'Novo Agendamento'}</span>
              </h3>
              {!editingId && (
                <button
                  type="button"
                  onClick={() => setMultiSelectMode((prev) => !prev)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {multiSelectMode ? 'Selecionar 1 colaborador' : 'Selecionar vários'}
                </button>
              )}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              As semanas abrangidas pelo período serão preenchidas automaticamente na escala com o status escolhido, mesmo em semanas futuras ainda não abertas.
            </p>

            {/* Collaborator Picker */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {multiSelectMode ? `Colaboradores (${selectedCollabIds.size} selecionado(s))` : 'Colaborador'}
              </label>

              {!multiSelectMode ? (
                <select
                  value={selectedCollabId}
                  onChange={(e) => setSelectedCollabId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none cursor-pointer"
                  required
                >
                  <option value="">Selecione um colaborador...</option>
                  {sortedCollaborators.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.department})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-800/60">
                  <div className="relative border-b border-slate-200 dark:border-slate-700">
                    <SearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={collabSearch}
                      onChange={(e) => setCollabSearch(e.target.value)}
                      placeholder="Filtrar colaboradores..."
                      className="w-full pl-8 pr-3 py-2 text-xs bg-transparent text-slate-900 dark:text-slate-100 placeholder-slate-400 outline-none"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-700/60 custom-scrollbar">
                    {filteredPickerCollaborators.length === 0 ? (
                      <div className="p-3 text-xs text-slate-400 text-center">Nenhum colaborador encontrado.</div>
                    ) : (
                      filteredPickerCollaborators.map((c) => (
                        <label
                          key={c.id}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer hover:bg-white dark:hover:bg-slate-800 transition-colors"
                        >
                          <input
                            type="checkbox"
                            checked={selectedCollabIds.has(c.id)}
                            onChange={() => handleToggleMultiCollab(c.id)}
                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600"
                          />
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{c.name}</span>
                          <span className="text-slate-400 dark:text-slate-500 ml-auto shrink-0">{c.department}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="vacation-start" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Início das Férias
                </label>
                <input
                  id="vacation-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (endDate && nextStart > endDate) {
                      setEndDate(nextStart);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="vacation-end" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Término das Férias
                </label>
                <input
                  id="vacation-end"
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                  required
                />
              </div>
            </div>

            {/* Live Period Calculation */}
            <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums py-1.5 border-y border-slate-100 dark:border-slate-800">
              {rangeSummary.valid ? (
                <>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{rangeSummary.totalDays} dia(s) corrido(s)</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span>{rangeSummary.vacationDays} dia(s) com {statusName || 'FÉRIAS'}</span>
                  {rangeSummary.holidayDays > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-semibold text-purple-700 dark:text-purple-300">
                        {rangeSummary.holidayDays} feriado(s) mantido(s) como FERIADO
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-rose-600 dark:text-rose-400 font-medium">Selecione um período válido.</span>
              )}
            </div>

            {/* Status */}
            <div className="space-y-1">
              <label htmlFor="vacation-status" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Status a Aplicar na Escala
              </label>
              <select
                id="vacation-status"
                value={statusName}
                onChange={(e) => setStatusName(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none cursor-pointer"
              >
                {selectableStatuses.map((st) => (
                  <option key={st.id} value={st.name}>
                    {st.name}{st.description ? ` — ${st.description}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Notes */}
            <div className="space-y-1">
              <label htmlFor="vacation-notes" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Observação na Célula (Opcional)
              </label>
              <input
                id="vacation-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={250}
                placeholder="Ex: Férias regulamentares (se vazio, preenche o período)"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
              />
            </div>

            {/* Behavior Options */}
            <div className="space-y-2 pt-1">
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600"
                />
                <span>
                  <strong className="font-semibold text-slate-800 dark:text-slate-100 block">Sobrescrever marcações já preenchidas</strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Substitui escalas já salvas no período (ex.: PRESENCIAL/HOME) pelo status programado.</span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWeekends}
                  onChange={(e) => setIncludeWeekends(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600"
                />
                <span>
                  <strong className="font-semibold text-slate-800 dark:text-slate-100 block">Incluir finais de semana</strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Quando desmarcado, aplica apenas nos dias ativos da escala ({appSettings?.activeWeekdays || 'seg,ter,qua,qui,sex'}).</span>
                </span>
              </label>

              {editingId && (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600"
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-100">Agendamento ativo</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !rangeSummary.valid}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isSubmitting && <SpinnerIcon className="w-4 h-4" />}
                <span>{editingId ? 'Salvar Alterações' : 'Agendar e Preencher Escalas'}</span>
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => resetForm(preselectedCollaboratorId)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          {/* Right Column: Scheduled List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Agendamentos Registrados ({filteredVacations.length})
              </h3>

              {/* Interactive segmented filter */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {[
                  { key: 'upcoming', label: 'Atuais e Futuros' },
                  { key: 'all', label: 'Todos' },
                  { key: 'past', label: 'Encerrados' },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setListFilter(tab.key as any)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      listFilter === tab.key
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Buscar por colaborador, setor, status ou observação..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
              />
            </div>

            {isLoadingList ? (
              <div className="py-12 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-2">
                <SpinnerIcon className="w-6 h-6" />
                <span className="text-xs font-medium">Carregando agendamentos...</span>
              </div>
            ) : filteredVacations.length === 0 ? (
              <div className="py-12 px-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <CalendarIcon className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nenhum agendamento encontrado neste filtro
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Use o formulário ao lado para programar férias ou afastamentos e preencher automaticamente as semanas.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden max-h-[56vh] overflow-y-auto custom-scrollbar">
                {filteredVacations.map((v) => {
                  const timeline = getTimelineLabel(v);
                  const daysCount = getDurationDays(v.start_date, v.end_date);
                  const isConfirmingDelete = confirmDeleteId === v.id;

                  return (
                    <div
                      key={v.id}
                      className={`p-3.5 transition-colors ${
                        editingId === v.id
                          ? 'bg-blue-50/70 dark:bg-blue-950/30'
                          : 'bg-white dark:bg-slate-900 hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {v.collaborator_name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>{v.collaborator_department}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-200">{v.status_name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">
                              {formatPtBrDate(v.start_date)} até {formatPtBrDate(v.end_date)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{daysCount}d</span>
                            <span aria-hidden="true">·</span>
                            <span className={timeline.cls}>{timeline.text}</span>
                          </div>
                          {v.notes && (
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              Obs.: {v.notes}
                            </p>
                          )}
                        </div>

                        {!isConfirmingDelete && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleReapply(v.id)}
                              disabled={reapplyingId === v.id || !v.active}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                              title="Reaplicar status em todas as semanas do período"
                            >
                              {reapplyingId === v.id ? <SpinnerIcon className="w-3.5 h-3.5" /> : <SyncIcon className="w-3.5 h-3.5" />}
                              <span>Reaplicar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(v)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(v.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-600 dark:text-rose-400 transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Excluir
                            </button>
                          </div>
                        )}
                      </div>

                      {isConfirmingDelete && (
                        <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Como deseja excluir este agendamento?
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === v.id}
                              onClick={() => handleDelete(v.id, true)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {deletingId === v.id ? 'Excluindo...' : 'Excluir e limpar dias'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === v.id}
                              onClick={() => handleDelete(v.id, false)}
                              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold transition disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Só remover agendamento
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === v.id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default VacationScheduleModal;
