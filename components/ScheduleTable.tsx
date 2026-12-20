import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Collaborator, DayOfWeek, ScheduleStatusOption, Department, AppSettings, Holiday, CollaboratorVacation } from '../types';
import { UserPdfIcon, SpinnerIcon, CommentIcon, InformationCircleIcon, CalendarIcon } from './Icons';

interface ScheduleTableProps {
  collaborators: Collaborator[];
  onCollaboratorChange: (id: number, field: 'name' | 'department', value: string) => void;
  onStatusChange: (id: number, day: DayOfWeek, status: string) => void;
  onEditComment: (id: number, day: DayOfWeek) => void;
  onDeleteCollaborator: (id: number) => void;
  onCloneCollaborator?: (id: number) => void;
  onGenerateIndividualPdf: (id: number) => void;
  onApproveSchedule: (id: number) => void;
  readOnly: boolean;
  isLoading: string | null;
  scheduleStatusOptions: ScheduleStatusOption[];
  departments: Department[];
  selectedCollaboratorIds: Set<number>;
  onSelectCollaborator: (id: number, isSelected: boolean) => void;
  onSelectAll: (isSelected: boolean) => void;
  displayedWeekdays: { key: DayOfWeek; label: string; abbr: string; }[];
  appSettings: AppSettings | null;
  canRequestApproval: boolean;
  weekStartDate?: string;
  weekHolidays?: Holiday[];
  onApplyHolidayStatus?: (dayKey: DayOfWeek, holiday: Holiday) => void;
  weekVacations?: CollaboratorVacation[];
  onOpenVacationForCollaborator?: (collaboratorId: number) => void;
}

const ScheduleTable: React.FC<ScheduleTableProps> = ({
  collaborators,
  onCollaboratorChange,
  onStatusChange,
  onEditComment,
  onDeleteCollaborator,
  onCloneCollaborator,
  onGenerateIndividualPdf,
  onApproveSchedule,
  readOnly,
  isLoading,
  scheduleStatusOptions,
  departments,
  selectedCollaboratorIds,
  onSelectCollaborator,
  onSelectAll,
  displayedWeekdays,
  appSettings,
  canRequestApproval,
  weekStartDate,
  weekHolidays = [],
  onApplyHolidayStatus,
  weekVacations = [],
  onOpenVacationForCollaborator,
}) => {
  const [commentTooltip, setCommentTooltip] = useState<{
    key: string;
    comment: string;
    rect: { top: number; bottom: number; left: number; width: number };
    pinned?: boolean;
  } | null>(null);

  const showCommentTooltip = useCallback((el: HTMLElement, key: string, comment: string, pinned = false) => {
    const r = el.getBoundingClientRect();
    setCommentTooltip({
      key,
      comment,
      rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width },
      pinned,
    });
  }, []);

  const hideCommentTooltip = useCallback((force = false) => {
    setCommentTooltip(prev => {
      if (!prev) return null;
      if (!force && prev.pinned) return prev;
      return null;
    });
  }, []);

  useEffect(() => {
    if (!commentTooltip) return;
    const handleClose = () => setCommentTooltip(null);
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-comment-tooltip-trigger="true"]')) return;
      setCommentTooltip(null);
    };
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('resize', handleClose);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('resize', handleClose);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [commentTooltip]);

  const statusColorsMap = useMemo(() => {
    return scheduleStatusOptions.reduce((acc, option) => {
      acc[option.name] = { 
        bg: option.backgroundColor, 
        text: option.textColor, 
        border: option.borderColor 
      };
      return acc;
    }, {} as Record<string, { bg: string, text: string, border: string }>);
  }, [scheduleStatusOptions]);
  
  const defaultColor = { bg: 'bg-slate-100', text: 'text-slate-500', border: 'border-slate-200' };
  const isAllSelected = collaborators.length > 0 && selectedCollaboratorIds.size === collaborators.length;

  const isPublicCountEnabled = appSettings?.show_public_summary_counts !== false && 
                               appSettings?.show_public_summary_counts !== 0 && 
                               appSettings?.show_public_summary_counts !== '0';
  const showDailyFooter = !readOnly || isPublicCountEnabled;

  // Map each DayOfWeek key ('seg'..'dom') to its ISO date and matching holiday
  const dayDateAndHolidayMap = useMemo(() => {
    const map: Record<DayOfWeek, { dateIso: string; dateShort: string; holiday?: Holiday }> = {
      seg: { dateIso: '', dateShort: '' },
      ter: { dateIso: '', dateShort: '' },
      qua: { dateIso: '', dateShort: '' },
      qui: { dateIso: '', dateShort: '' },
      sex: { dateIso: '', dateShort: '' },
      sab: { dateIso: '', dateShort: '' },
      dom: { dateIso: '', dateShort: '' },
    };
    if (!weekStartDate) return map;

    const order: DayOfWeek[] = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
    const base = new Date(weekStartDate + 'T00:00:00Z');
    order.forEach((key, idx) => {
      const d = new Date(base.getTime());
      d.setUTCDate(d.getUTCDate() + idx);
      const iso = d.toISOString().split('T')[0];
      const [, m, day] = iso.split('-');
      const matches = weekHolidays.filter(
        h => h && h.active !== false && h.active !== 0 && String(h.holiday_date || '').split('T')[0] === iso
      );
      const holiday = matches.find(h => h.scope === 'NACIONAL') || matches[0];
      map[key] = { dateIso: iso, dateShort: `${day}/${m}`, holiday };
    });
    return map;
  }, [weekStartDate, weekHolidays]);

  const weekVacationsByCollabMap = useMemo(() => {
    const map = new Map<number, CollaboratorVacation[]>();
    weekVacations.forEach((v) => {
      if (!v || v.active === 0 || v.active === false) return;
      if (!map.has(v.collaborator_id)) map.set(v.collaborator_id, []);
      map.get(v.collaborator_id)!.push(v);
    });
    return map;
  }, [weekVacations]);

  const activeWeekHolidayEntries = useMemo(() => {
    return displayedWeekdays
      .map(d => ({ day: d, info: dayDateAndHolidayMap[d.key] }))
      .filter(entry => Boolean(entry.info.holiday)) as Array<{
        day: { key: DayOfWeek; label: string; abbr: string };
        info: { dateIso: string; dateShort: string; holiday: Holiday };
      }>;
  }, [displayedWeekdays, dayDateAndHolidayMap]);

  const shouldWarnWorkInHoliday = appSettings?.warnOnWorkInHoliday !== false;
  const isRegularWorkOrEmptyStatus = (status: string) => {
    const s = (status || '').trim().toUpperCase();
    return s === '' || s === '--' || s === 'FEMAR' || s === 'HOME' || s === 'HOME OFFICE' || s === 'PRESENCIAL' || s === 'SENAC';
  };

  // Compute totals of Presencial and Home Office per day for the table footer & mobile overview
  const dailyTotals = useMemo(() => {
    const totals: Record<DayOfWeek, { presencial: number; home: number; other: number; total: number }> = {
      seg: { presencial: 0, home: 0, other: 0, total: 0 },
      ter: { presencial: 0, home: 0, other: 0, total: 0 },
      qua: { presencial: 0, home: 0, other: 0, total: 0 },
      qui: { presencial: 0, home: 0, other: 0, total: 0 },
      sex: { presencial: 0, home: 0, other: 0, total: 0 },
      sab: { presencial: 0, home: 0, other: 0, total: 0 },
      dom: { presencial: 0, home: 0, other: 0, total: 0 },
    };

    collaborators.forEach(collab => {
      displayedWeekdays.forEach(day => {
        const raw = collab.schedule[day.key];
        if (!raw || raw.trim() === '' || raw.trim() === '--') return;
        const upper = raw.trim().toUpperCase();
        if (upper === 'FEMAR' || upper === 'PRESENCIAL' || upper.includes('PRESENCIAL') || upper.includes('FEMAR') || upper === 'P') {
          totals[day.key].presencial++;
        } else if (upper === 'HOME' || upper === 'HOME OFFICE' || upper.includes('HOME') || upper === 'HO') {
          totals[day.key].home++;
        } else {
          totals[day.key].other++;
        }
        totals[day.key].total++;
      });
    });

    return totals;
  }, [collaborators, displayedWeekdays]);

  // Compute weekly completion statistics
  const weeklyStats = useMemo(() => {
    let completed = 0;
    let partial = 0;
    let empty = 0;
    collaborators.forEach(c => {
      const filled = displayedWeekdays.filter(d => {
        const val = c.schedule[d.key];
        return val && val.trim() !== '' && val.trim() !== '--';
      }).length;
      if (displayedWeekdays.length > 0 && filled === displayedWeekdays.length) {
        completed++;
      } else if (filled > 0) {
        partial++;
      } else {
        empty++;
      }
    });
    return {
      total: collaborators.length,
      completed,
      pending: partial + empty,
      partial,
      empty
    };
  }, [collaborators, displayedWeekdays]);

  const getCollaboratorStatus = (collab: Collaborator) => {
    const total = displayedWeekdays.length;
    const filled = displayedWeekdays.filter(d => {
      const val = collab.schedule[d.key];
      return val && val.trim() !== '' && val.trim() !== '--';
    }).length;

    if (total === 0) return { isComplete: true, filled: 0, total: 0, pending: 0, label: 'Completa', type: 'complete' };
    if (filled === total) {
      return { isComplete: true, filled, total, pending: 0, label: 'Completa', type: 'complete' };
    }
    if (filled === 0) {
      return { isComplete: false, filled, total, pending: total, label: 'Pendente', type: 'empty' };
    }
    return { 
      isComplete: false, 
      filled, 
      total, 
      pending: total - filled, 
      label: `Pendente (${filled}/${total})`, 
      type: 'partial' 
    };
  };

  return (
    <div className="w-full bg-white dark:bg-slate-900 overflow-hidden">
      {/* Barra Informativa de Status de Preenchimento da Semana */}
      {collaborators.length > 0 && (
        <div className="bg-slate-50/90 dark:bg-slate-850/90 px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              Preenchimento da Semana:
            </span>
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
              weeklyStats.pending === 0
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
            }`}>
              {weeklyStats.pending === 0 ? '✓' : '⚠️'} {weeklyStats.completed} de {weeklyStats.total} colaboradores com escala completa
            </span>
            {weeklyStats.pending > 0 && (
              <span className="text-amber-700 dark:text-amber-400 text-[11px] font-medium">
                ({weeklyStats.pending} pendente{weeklyStats.pending > 1 ? 's' : ''}: {weeklyStats.partial} preenchido parcialmente, {weeklyStats.empty} sem preenchimento)
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
            {weeklyStats.pending === 0 
              ? '✓ Todos os dias úteis preenchidos para todos os colaboradores' 
              : 'A escala só é considerada concluída quando todos os dias úteis forem definidos.'}
          </div>
        </div>
      )}

      {/* Banner de Feriados na Semana */}
      {activeWeekHolidayEntries.length > 0 && (
        <div className="bg-purple-50/90 dark:bg-purple-950/40 px-4 py-2.5 border-b border-purple-200 dark:border-purple-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-start sm:items-center gap-2.5 flex-wrap">
            <CalendarIcon className="w-4 h-4 text-purple-700 dark:text-purple-300 flex-shrink-0 mt-0.5 sm:mt-0" />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-purple-950 dark:text-purple-100">
              <span className="font-bold">Feriado(s) nesta semana:</span>
              {activeWeekHolidayEntries.map(({ day, info }, idx) => (
                <span key={day.key} className="inline-flex items-center gap-1.5">
                  {idx > 0 && <span className="text-purple-400">·</span>}
                  <strong className="font-mono tabular-nums">{info.dateShort}</strong>
                  <span>({day.label})</span>
                  <span>— {info.holiday.name}</span>
                  <span className="text-[10px] font-bold uppercase text-purple-700 dark:text-purple-300">
                    [{info.holiday.scope}{info.holiday.city_name ? ` · ${info.holiday.city_name}` : info.holiday.state_uf ? ` · ${info.holiday.state_uf}` : ''}]
                  </span>
                </span>
              ))}
            </div>
          </div>
          {!readOnly && onApplyHolidayStatus && collaborators.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeWeekHolidayEntries.map(({ day, info }) => {
                const targetStatus = info.holiday.default_status || appSettings?.holiday_default_status || 'FERIADO';
                return (
                  <button
                    key={`apply-${day.key}`}
                    type="button"
                    onClick={() => onApplyHolidayStatus(day.key, info.holiday)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold shadow-2xs transition cursor-pointer"
                    title={`Aplicar "${targetStatus}" para todos os colaboradores visíveis em ${info.holiday.name} (${info.dateShort})`}
                  >
                    <span>Aplicar {targetStatus} ({info.dateShort})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Desktop View */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200/80 dark:divide-slate-800 border-collapse">
            <thead className="bg-slate-50/90 dark:bg-slate-850/90 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10">
            <tr>
                <th scope="col" className="w-11 px-3 py-3.5 text-center">
                    {!readOnly && (
                        <input
                            type="checkbox"
                            className="h-4 w-4 rounded-md border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-blue-600 focus:ring-blue-500/30 cursor-pointer"
                            checked={isAllSelected}
                            onChange={(e) => onSelectAll(e.target.checked)}
                        />
                    )}
                </th>
                <th scope="col" className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-[220px]">
                  Colaborador
                </th>
                <th scope="col" className="px-3 py-3.5 text-left text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-[140px]">
                  Setor
                </th>
                {displayedWeekdays.map(day => {
                  const dayInfo = dayDateAndHolidayMap[day.key];
                  const holiday = dayInfo?.holiday;
                  return (
                    <th
                      key={day.key}
                      scope="col"
                      className={`px-2 py-3 text-center text-[11px] font-bold uppercase tracking-wider min-w-[115px] ${
                        holiday
                          ? 'bg-purple-50/90 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 border-b-2 border-purple-400 dark:border-purple-600'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                      title={holiday ? `${holiday.name} (${holiday.scope})` : undefined}
                    >
                      <div className="flex flex-col items-center leading-tight gap-0.5">
                        <span>{day.label}</span>
                        {dayInfo?.dateShort && (
                          <span className="text-[10px] font-mono tabular-nums font-normal opacity-80">
                            {dayInfo.dateShort}
                          </span>
                        )}
                        {holiday && (
                          <span className="text-[9px] font-extrabold text-purple-700 dark:text-purple-300 truncate max-w-[115px]">
                            FERIADO · {holiday.scope === 'FACULTATIVO' ? 'FAC' : holiday.scope.slice(0, 3)}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
                <th scope="col" className="px-3 py-3.5 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider w-28">
                  Ações
                </th>
            </tr>
            </thead>
            <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {collaborators.length === 0 && (
              <tr>
                <td colSpan={3 + displayedWeekdays.length + 1} className="py-16 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                    </div>
                    <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Nenhum colaborador encontrado</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">Adicione novos colaboradores através do menu lateral ou ajuste os filtros.</p>
                  </div>
                </td>
              </tr>
            )}
            {collaborators.map((collaborator, index) => {
                const isThisPdfLoading = isLoading === `pdf-${collaborator.id}`;
                const isMondayHome = collaborator.schedule.seg?.toUpperCase() === 'HOME';
                const isFridayHome = collaborator.schedule.sex?.toUpperCase() === 'HOME';
                
                const hasMondayFridayHomeWarning = Boolean(appSettings?.warnOnMondayFridayHome) && isMondayHome && isFridayHome;
                const hasSingleMondayOrFridayHomeWarning = Boolean(appSettings?.warnOnSingleMondayOrFridayHome) && (isMondayHome !== isFridayHome);
                const statusInfo = getCollaboratorStatus(collaborator);
                
                let rowClassName = `transition-colors duration-150 ${index % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/40 dark:bg-slate-850/40'} hover:bg-blue-50/30 dark:hover:bg-blue-950/20 ${selectedCollaboratorIds.has(collaborator.id) ? '!bg-blue-50/70 dark:!bg-blue-950/40' : ''}`;
                if (hasMondayFridayHomeWarning) rowClassName += ' !bg-amber-50/50 dark:!bg-amber-950/30 border-l-4 !border-amber-400';
                else if (hasSingleMondayOrFridayHomeWarning) rowClassName += ' !bg-orange-50/50 dark:!bg-orange-950/30 border-l-4 !border-orange-400';
                
                return (
                <tr key={collaborator.id} className={rowClassName}>
                    <td className="px-3 py-2 text-center">
                        {!readOnly && (
                            <input
                                type="checkbox"
                                className="h-4 w-4 rounded-md border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-blue-600 focus:ring-blue-500/30 cursor-pointer"
                                checked={selectedCollaboratorIds.has(collaborator.id)}
                                onChange={(e) => onSelectCollaborator(collaborator.id, e.target.checked)}
                            />
                        )}
                    </td>
                    <td className="px-4 py-2">
                    <div className="flex flex-col space-y-1">
                        <div className="flex items-center space-x-2 w-full">
                          <input
                            type="text"
                            value={collaborator.name}
                            onChange={(e) => onCollaboratorChange(collaborator.id, 'name', e.target.value.toUpperCase())}
                            className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 rounded-lg px-2 py-1.5 w-full bg-transparent focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none disabled:cursor-not-allowed truncate transition"
                            disabled={readOnly}
                            placeholder="NOME DO COLABORADOR"
                            autoComplete="off"
                          />
                          {hasMondayFridayHomeWarning && <InformationCircleIcon className="w-4 h-4 text-amber-500 flex-shrink-0" title="Alerta: Seg e Sex em Home Office" />}
                          {hasSingleMondayOrFridayHomeWarning && <InformationCircleIcon className="w-4 h-4 text-orange-500 flex-shrink-0" title="Alerta: Seg ou Sex isolado" />}
                        </div>
                        <div className="flex items-center flex-wrap gap-2 pl-2">
                          <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-md flex-shrink-0 whitespace-nowrap inline-flex items-center gap-1 ${
                            statusInfo.type === 'complete' 
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800' 
                              : statusInfo.type === 'partial'
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`} title={`Status: ${statusInfo.label} (${statusInfo.filled}/${statusInfo.total} dias preenchidos)`}>
                            {statusInfo.type === 'complete' && '✓ '}
                            {statusInfo.type === 'partial' && '⚠️ '}
                            {statusInfo.label}
                          </span>
                          {(weekVacationsByCollabMap.get(collaborator.id) || []).map((vac) => (
                            <button
                              key={vac.id}
                              type="button"
                              onClick={() => !readOnly && onOpenVacationForCollaborator?.(collaborator.id)}
                              disabled={readOnly || !onOpenVacationForCollaborator}
                              className="text-[10px] font-semibold text-amber-800 dark:text-amber-300 hover:underline whitespace-nowrap tabular-nums disabled:no-underline disabled:cursor-default"
                              title={`Programado: ${vac.status_name} (${vac.start_date.slice(8, 10)}/${vac.start_date.slice(5, 7)} a ${vac.end_date.slice(8, 10)}/${vac.end_date.slice(5, 7)})`}
                            >
                              · {vac.status_name} {vac.start_date.slice(8, 10)}/{vac.start_date.slice(5, 7)}–{vac.end_date.slice(8, 10)}/{vac.end_date.slice(5, 7)}
                            </button>
                          ))}
                        </div>
                    </div>
                    </td>
                    <td className="px-3 py-2">
                    <select
                        value={collaborator.department}
                        onChange={(e) => onCollaboratorChange(collaborator.id, 'department', e.target.value)}
                        className="text-xs font-medium text-slate-600 dark:text-slate-300 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 rounded-lg px-2 py-1.5 w-full bg-transparent hover:bg-slate-100/80 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500/20 transition disabled:cursor-not-allowed outline-none cursor-pointer truncate"
                        disabled={readOnly}
                    >
                        {departments.map(dept => (
                        <option key={dept.id} value={dept.name} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">{dept.name}</option>
                        ))}
                    </select>
                    </td>
                    {displayedWeekdays.map(day => {
                    const status = collaborator.schedule[day.key];
                    const commentKey = `${day.key}_comment` as keyof typeof collaborator.schedule;
                    const comment = collaborator.schedule[commentKey];
                    const colorInfo = statusColorsMap[status] || defaultColor;
                    const dayHoliday = dayDateAndHolidayMap[day.key]?.holiday;
                    const hasHolidayWorkAlert = Boolean(dayHoliday && shouldWarnWorkInHoliday && isRegularWorkOrEmptyStatus(status));
                    
                    return (
                        <td
                          key={day.key}
                          className={`px-1.5 py-2 ${dayHoliday ? 'bg-purple-50/35 dark:bg-purple-950/15' : ''}`}
                        >
                        <div className="flex items-center space-x-1">
                            <select
                                value={status}
                                onChange={(e) => onStatusChange(collaborator.id, day.key, e.target.value as string)}
                                title={hasHolidayWorkAlert ? `Atenção: ${dayHoliday?.name} (${dayHoliday?.scope}) — confirme se haverá expediente neste feriado` : (dayHoliday ? `${dayHoliday.name} (${dayHoliday.scope})` : undefined)}
                                className={`flex-grow min-w-0 text-[11px] rounded-lg px-2 py-1.5 border font-bold transition-all duration-150 disabled:opacity-75 ${colorInfo.bg} ${status === '--' ? 'text-slate-400 dark:text-slate-500' : colorInfo.text} ${hasHolidayWorkAlert ? 'border-amber-500 ring-1 ring-amber-400/70' : colorInfo.border} focus:ring-2 focus:ring-blue-500/30 outline-none cursor-pointer shadow-2xs`}
                                disabled={readOnly}
                            >
                                {scheduleStatusOptions.map(option => (
                                    <option key={option.id} value={option.name} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium">
                                        {option.name}
                                    </option>
                                ))}
                            </select>
                            {!readOnly ? (
                            <div
                              className="relative flex-shrink-0"
                              data-comment-tooltip-trigger="true"
                              onMouseEnter={(e) => {
                                if (comment) showCommentTooltip(e.currentTarget, `${collaborator.id}-${day.key}`, comment);
                              }}
                              onMouseLeave={() => hideCommentTooltip()}
                            >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCommentTooltip(null);
                                    onEditComment(collaborator.id, day.key);
                                  }}
                                  onFocus={(e) => {
                                    if (comment) showCommentTooltip(e.currentTarget, `${collaborator.id}-${day.key}`, comment);
                                  }}
                                  onBlur={() => hideCommentTooltip()}
                                  className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${comment ? 'bg-blue-50 dark:bg-blue-950/60' : ''}`}
                                  title={!comment ? "Adicionar nota" : undefined}
                                >
                                    <CommentIcon className={`w-3.5 h-3.5 ${comment ? 'text-blue-600 dark:text-blue-400' : 'text-slate-300 dark:text-slate-600'}`} />
                                </button>
                            </div>
                            ) : (
                                comment && (
                                    <button
                                      type="button"
                                      data-comment-tooltip-trigger="true"
                                      onMouseEnter={(e) => showCommentTooltip(e.currentTarget, `${collaborator.id}-${day.key}`, comment)}
                                      onMouseLeave={() => hideCommentTooltip()}
                                      onFocus={(e) => showCommentTooltip(e.currentTarget, `${collaborator.id}-${day.key}`, comment)}
                                      onBlur={() => hideCommentTooltip(true)}
                                      onClick={(e) => {
                                        const tipKey = `${collaborator.id}-${day.key}`;
                                        if (commentTooltip?.key === tipKey && commentTooltip.pinned) {
                                          setCommentTooltip(null);
                                        } else {
                                          showCommentTooltip(e.currentTarget, tipKey, comment, true);
                                        }
                                      }}
                                      className="relative flex-shrink-0 p-1 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer transition-colors"
                                      aria-label={`Nota do dia: ${comment}`}
                                    >
                                        <CommentIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                    </button>
                                )
                            )}
                        </div>
                        </td>
                    );
                    })}
                    <td className="px-3 py-2">
                    <div className="flex items-center justify-center space-x-1">
                        <button
                        onClick={() => onGenerateIndividualPdf(collaborator.id)}
                        className="text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-slate-200/80 dark:border-slate-700 hover:border-blue-200 rounded-lg p-1.5 transition-all shadow-xs disabled:opacity-50"
                        disabled={readOnly || !!isLoading}
                        title="Exportar PDF Individual"
                        >
                        {isThisPdfLoading ? <SpinnerIcon className="w-3.5 h-3.5" /> : <UserPdfIcon className="w-3.5 h-3.5" />}
                        </button>
                        {!readOnly && canRequestApproval && (
                            <button
                                onClick={() => onApproveSchedule(collaborator.id)}
                                className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/80 rounded-lg p-1.5 transition-all shadow-xs disabled:opacity-50"
                                disabled={!!isLoading}
                                title="Solicitar Aprovação deste Colaborador"
                            >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            </button>
                        )}
                        {!readOnly && onOpenVacationForCollaborator && (
                        <button
                        onClick={() => onOpenVacationForCollaborator(collaborator.id)}
                        className="text-amber-600 dark:text-amber-400 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/80 rounded-lg p-1.5 transition-all shadow-xs disabled:opacity-50"
                        disabled={!!isLoading}
                        title="Programar Férias / Afastamento"
                        >
                        <CalendarIcon className="w-3.5 h-3.5" />
                        </button>
                        )}
                        {!readOnly && onCloneCollaborator && (
                        <button
                        onClick={() => onCloneCollaborator(collaborator.id)}
                        className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/80 rounded-lg p-1.5 transition-all shadow-xs disabled:opacity-50"
                        disabled={!!isLoading}
                        title="Duplicar Colaborador"
                        >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                        )}
                        {!readOnly && (
                        <button
                        onClick={() => onDeleteCollaborator(collaborator.id)}
                        className="text-red-500 dark:text-red-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200/80 dark:border-red-800/80 rounded-lg p-1.5 transition-all shadow-xs disabled:opacity-50"
                        disabled={!!isLoading}
                        title="Remover Colaborador"
                        >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                        </button>
                        )}
                    </div>
                    </td>
                </tr>
                );
            })}
            </tbody>
            {collaborators.length > 0 && showDailyFooter && (
              <tfoot className="bg-slate-50/95 dark:bg-slate-850/95 border-t-2 border-slate-300 dark:border-slate-700 font-semibold sticky bottom-0 z-10 shadow-xs">
                {/* Row 1: Presencial */}
                <tr className="border-b border-slate-200/60 dark:border-slate-800">
                  <td className="px-3 py-2 text-center">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" title="Presencial"></span>
                  </td>
                  <td className="px-4 py-2 text-xs font-black text-blue-900 dark:text-blue-300 uppercase tracking-wider" colSpan={2}>
                    🏢 Presencial (Sede)
                  </td>
                  {displayedWeekdays.map(day => {
                    const count = dailyTotals[day.key].presencial;
                    return (
                      <td key={day.key} className="px-1.5 py-2 text-center">
                        <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-md text-xs font-black bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shadow-2xs">
                          {count}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-center text-[10px] font-bold text-slate-400 dark:text-slate-500">
                    Presencial
                  </td>
                </tr>

                {/* Row 2: Home Office */}
                <tr className="border-b border-slate-200/60 dark:border-slate-800">
                  <td className="px-3 py-2 text-center">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" title="Home Office"></span>
                  </td>
                  <td className="px-4 py-2 text-xs font-black text-emerald-900 dark:text-emerald-300 uppercase tracking-wider" colSpan={2}>
                    🏠 Home Office
                  </td>
                  {displayedWeekdays.map(day => {
                    const count = dailyTotals[day.key].home;
                    return (
                      <td key={day.key} className="px-1.5 py-2 text-center">
                        <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-md text-xs font-black bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shadow-2xs">
                          {count}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-center text-[10px] font-bold text-slate-400 dark:text-slate-500">
                    Home
                  </td>
                </tr>
              </tfoot>
            )}
        </table>
      </div>

      {/* Mobile Card View */}
      <div className="lg:hidden space-y-3.5 p-3">
        {/* Mobile Quick Daily Totals Summary */}
        {collaborators.length > 0 && showDailyFooter && (
          <div className="bg-slate-50 dark:bg-slate-850 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="text-[11px] font-extrabold uppercase text-slate-700 dark:text-slate-300 tracking-wider flex items-center justify-between">
              <span>Totais Diários</span>
              <span className="text-[10px] text-slate-400 font-normal">Presencial vs Home</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {displayedWeekdays.slice(0, 5).map(day => (
                <div key={day.key} className="bg-white dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                  <div className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase">{day.abbr}</div>
                  <div className="text-[11px] font-black text-blue-700 dark:text-blue-400">🏢 {dailyTotals[day.key].presencial}</div>
                  <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-400">🏠 {dailyTotals[day.key].home}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {collaborators.length === 0 && (
            <div className="text-center py-12 text-sm text-slate-500 bg-slate-50/50 dark:bg-slate-850/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                <p className="font-semibold text-slate-600 dark:text-slate-300">Nenhum colaborador na lista.</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Adicione colaboradores para esta semana.</p>
            </div>
        )}
        {collaborators.map((collaborator) => {
            const isMondayHome = collaborator.schedule.seg?.toUpperCase() === 'HOME';
            const isFridayHome = collaborator.schedule.sex?.toUpperCase() === 'HOME';
            const hasMondayFridayHomeWarning = Boolean(appSettings?.warnOnMondayFridayHome) && isMondayHome && isFridayHome;
            const hasSingleMondayOrFridayHomeWarning = Boolean(appSettings?.warnOnSingleMondayOrFridayHome) && (isMondayHome !== isFridayHome);
            const statusInfo = getCollaboratorStatus(collaborator);

            return (
                <div 
                    key={collaborator.id} 
                    className={`bg-white dark:bg-slate-850 rounded-2xl shadow-card border border-slate-200 dark:border-slate-800 overflow-hidden transition ${selectedCollaboratorIds.has(collaborator.id) ? 'ring-2 ring-blue-500' : ''}`}
                >
                    <div className={`px-4 py-3 border-b flex items-center justify-between ${hasMondayFridayHomeWarning ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/50' : hasSingleMondayOrFridayHomeWarning ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-900/50' : 'bg-slate-50/80 dark:bg-slate-800 border-slate-100 dark:border-slate-700'}`}>
                        <div className="flex items-center space-x-3 truncate">
                            {!readOnly && (
                                <input
                                    type="checkbox"
                                    className="h-4 w-4 rounded-md border-slate-300 dark:border-slate-600 dark:bg-slate-700 text-blue-600"
                                    checked={selectedCollaboratorIds.has(collaborator.id)}
                                    onChange={(e) => onSelectCollaborator(collaborator.id, e.target.checked)}
                                />
                            )}
                            <div className="truncate">
                                <div className="flex items-center space-x-2">
                                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{collaborator.name}</span>
                                    {hasMondayFridayHomeWarning && <InformationCircleIcon className="w-4 h-4 text-amber-500" />}
                                    {hasSingleMondayOrFridayHomeWarning && <InformationCircleIcon className="w-4 h-4 text-orange-500" />}
                                </div>
                                <div className="flex items-center flex-wrap gap-2 mt-0.5">
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{collaborator.department}</p>
                                    <span className={`px-1.5 py-0.2 text-[9px] font-bold rounded-md flex-shrink-0 ${
                                      statusInfo.type === 'complete'
                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200'
                                        : statusInfo.type === 'partial'
                                        ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200'
                                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200'
                                    }`}>
                                      {statusInfo.type === 'complete' && '✓ '}
                                      {statusInfo.type === 'partial' && '⚠️ '}
                                      {statusInfo.label}
                                    </span>
                                    {(weekVacationsByCollabMap.get(collaborator.id) || []).map((vac) => (
                                      <span key={vac.id} className="text-[10px] font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                                        · {vac.status_name} {vac.start_date.slice(8, 10)}/{vac.start_date.slice(5, 7)}–{vac.end_date.slice(8, 10)}/{vac.end_date.slice(5, 7)}
                                      </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="flex space-x-1">
                             <button onClick={() => onGenerateIndividualPdf(collaborator.id)} className="p-1.5 text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 rounded-lg"><UserPdfIcon className="w-4 h-4" /></button>
                             {!readOnly && onOpenVacationForCollaborator && (
                                <button onClick={() => onOpenVacationForCollaborator(collaborator.id)} className="p-1.5 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 rounded-lg" title="Programar Férias"><CalendarIcon className="w-4 h-4" /></button>
                             )}
                             {!readOnly && canRequestApproval && (
                                <button
                                    onClick={() => onApproveSchedule(collaborator.id)}
                                    className="p-1.5 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg"
                                    title="Solicitar Aprovação"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                </button>
                            )}
                             {!readOnly && onCloneCollaborator && <button onClick={() => onCloneCollaborator(collaborator.id)} className="p-1.5 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 rounded-lg" title="Clonar Perfil"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg></button>}
                             {!readOnly && <button onClick={() => onDeleteCollaborator(collaborator.id)} className="p-1.5 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/60 rounded-lg"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg></button>}
                        </div>
                    </div>
                    <div className="p-3.5 grid grid-cols-2 gap-2.5">
                        {displayedWeekdays.map(day => {
                            const status = collaborator.schedule[day.key];
                            const commentKey = `${day.key}_comment` as keyof typeof collaborator.schedule;
                            const comment = collaborator.schedule[commentKey];
                            const colorInfo = statusColorsMap[status] || defaultColor;
                            const dayInfo = dayDateAndHolidayMap[day.key];
                            const dayHoliday = dayInfo?.holiday;
                            const hasHolidayWorkAlert = Boolean(dayHoliday && shouldWarnWorkInHoliday && isRegularWorkOrEmptyStatus(status));
                            return (
                                <div key={day.key} className="flex flex-col space-y-1">
                                    <span className={`text-[10px] font-bold uppercase ${dayHoliday ? 'text-purple-700 dark:text-purple-300' : 'text-slate-400 dark:text-slate-500'}`}>
                                      {day.label} {dayInfo?.dateShort ? `(${dayInfo.dateShort})` : ''} {dayHoliday ? '• Feriado' : ''}
                                    </span>
                                    <div className="flex items-center space-x-1.5">
                                        <select
                                            value={status}
                                            onChange={(e) => onStatusChange(collaborator.id, day.key, e.target.value as string)}
                                            className={`flex-grow text-xs rounded-lg px-2 py-2 border font-bold ${colorInfo.bg} ${status === '--' ? 'text-slate-400 dark:text-slate-500' : colorInfo.text} ${hasHolidayWorkAlert ? 'border-amber-500 ring-1 ring-amber-400/70' : colorInfo.border} disabled:opacity-75 transition-colors`}
                                            disabled={readOnly}
                                        >
                                            {scheduleStatusOptions.map(option => (
                                                <option key={option.id} value={option.name} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">{option.name}</option>
                                            ))}
                                        </select>
                                        {!readOnly ? (
                                            <div
                                              className="relative"
                                              data-comment-tooltip-trigger="true"
                                              onMouseEnter={(e) => {
                                                if (comment) showCommentTooltip(e.currentTarget, `mob-${collaborator.id}-${day.key}`, comment);
                                              }}
                                              onMouseLeave={() => hideCommentTooltip()}
                                            >
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setCommentTooltip(null);
                                                    onEditComment(collaborator.id, day.key);
                                                  }}
                                                  className={`p-1.5 rounded-lg ${comment ? 'bg-blue-50 dark:bg-blue-950/60' : 'bg-slate-100 dark:bg-slate-800'}`}
                                                  title={!comment ? "Adicionar nota" : undefined}
                                                >
                                                    <CommentIcon className={`w-3.5 h-3.5 ${comment ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}`} />
                                                </button>
                                            </div>
                                        ) : (
                                            comment && (
                                                <button
                                                  type="button"
                                                  data-comment-tooltip-trigger="true"
                                                  onMouseEnter={(e) => showCommentTooltip(e.currentTarget, `mob-${collaborator.id}-${day.key}`, comment)}
                                                  onMouseLeave={() => hideCommentTooltip()}
                                                  onClick={(e) => {
                                                    const tipKey = `mob-${collaborator.id}-${day.key}`;
                                                    if (commentTooltip?.key === tipKey && commentTooltip.pinned) {
                                                      setCommentTooltip(null);
                                                    } else {
                                                      showCommentTooltip(e.currentTarget, tipKey, comment, true);
                                                    }
                                                  }}
                                                  className="relative p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 cursor-pointer"
                                                  aria-label={`Nota do dia: ${comment}`}
                                                >
                                                    <CommentIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                                </button>
                                            )
                                        )}
                                    </div>
                                    {comment && <p className="text-[10px] text-blue-700 dark:text-blue-300 italic break-words leading-snug px-0.5">{comment}</p>}
                                </div>
                            );
                        })}
                    </div>
                </div>
            );
        })}
      </div>

      {commentTooltip && typeof document !== 'undefined' && createPortal((() => {
        const margin = 12;
        const gap = 8;
        const maxW = Math.min(248, window.innerWidth - margin * 2);
        const anchorCenter = commentTooltip.rect.left + commentTooltip.rect.width / 2;
        const left = Math.min(
          Math.max(margin, anchorCenter - maxW / 2),
          window.innerWidth - maxW - margin
        );
        const arrowLeft = Math.min(Math.max(14, anchorCenter - left), maxW - 14);
        const placeBelow = commentTooltip.rect.top < 120;

        return (
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              left,
              top: placeBelow ? commentTooltip.rect.bottom + gap : commentTooltip.rect.top - gap,
              width: maxW,
              transform: placeBelow ? 'none' : 'translateY(-100%)',
              zIndex: 9999,
            }}
            className="p-2.5 bg-slate-900 dark:bg-slate-800 text-white text-xs rounded-xl shadow-2xl border border-slate-700 whitespace-normal break-words pointer-events-none animate-fade-in"
          >
            <p className="font-semibold text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">Nota do Dia</p>
            <p className="leading-relaxed">{commentTooltip.comment}</p>
            <div
              style={{ left: arrowLeft, transform: 'translateX(-50%)' }}
              className={
                placeBelow
                  ? 'absolute bottom-full border-[5px] border-transparent border-b-slate-900 dark:border-b-slate-800'
                  : 'absolute top-full border-[5px] border-transparent border-t-slate-900 dark:border-t-slate-800'
              }
            />
          </div>
        );
      })(), document.body)}
    </div>
  );
};

export default ScheduleTable;
