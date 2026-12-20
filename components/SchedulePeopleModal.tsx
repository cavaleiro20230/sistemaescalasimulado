import React, { useState, useMemo, useEffect } from 'react';
import { Collaborator, DayOfWeek, ScheduleStatusOption } from '../types';
import { BuildingOfficeIcon, HomeIcon, UsersIcon, CloseIcon, ClipboardCopyIcon, PrintIcon, CommentIcon } from './Icons';
import { classifyScheduleStatus } from './PublicScheduleSummary';

export type PeopleCategory = 'presencial' | 'home' | 'all' | 'other' | 'empty';

interface SchedulePeopleModalProps {
  isOpen: boolean;
  onClose: () => void;
  collaborators: Collaborator[];
  displayedWeekdays: { key: DayOfWeek; label: string; abbr: string }[];
  scheduleStatusOptions?: ScheduleStatusOption[];
  initialCategory?: PeopleCategory;
  initialDay?: DayOfWeek | 'all';
  weekStartDate?: string;
  selectedDepartment?: string;
}

export const SchedulePeopleModal: React.FC<SchedulePeopleModalProps> = ({
  isOpen,
  onClose,
  collaborators,
  displayedWeekdays,
  scheduleStatusOptions = [],
  initialCategory = 'presencial',
  initialDay = 'all',
  weekStartDate,
  selectedDepartment = 'TODOS',
}) => {
  const [activeCategory, setActiveCategory] = useState<PeopleCategory>(initialCategory);
  const [activeDay, setActiveDay] = useState<DayOfWeek | 'all'>(initialDay);
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('TODOS');
  const [groupByDept, setGroupByDept] = useState(false);
  const [copiedNotification, setCopiedNotification] = useState(false);

  // Sync state when modal opens with new initial props
  useEffect(() => {
    if (isOpen) {
      setActiveCategory(initialCategory);
      setActiveDay(initialDay);
      setSearchTerm('');
      setDeptFilter('TODOS');
    }
  }, [isOpen, initialCategory, initialDay]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Extract all distinct departments from collaborators
  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    collaborators.forEach(c => {
      if (c.department && c.department.trim()) {
        set.add(c.department.trim());
      }
    });
    return Array.from(set).sort();
  }, [collaborators]);

  // Counts for each category given the currently activeDay
  const categoryCounts = useMemo(() => {
    let presencial = 0;
    let home = 0;
    let other = 0;
    let empty = 0;
    const total = collaborators.length;

    if (activeDay === 'all') {
      // In weekly view, count unique collaborators who have at least one day in that category
      collaborators.forEach(c => {
        let hasPresencial = false;
        let hasHome = false;
        let hasOther = false;
        let hasEmpty = false;

        displayedWeekdays.forEach(day => {
          const cat = classifyScheduleStatus(c.schedule[day.key]);
          if (cat === 'presencial') hasPresencial = true;
          else if (cat === 'home') hasHome = true;
          else if (cat === 'other') hasOther = true;
          else if (cat === 'empty') hasEmpty = true;
        });

        if (hasPresencial) presencial++;
        if (hasHome) home++;
        if (hasOther) other++;
        if (hasEmpty) empty++;
      });
    } else {
      collaborators.forEach(c => {
        const cat = classifyScheduleStatus(c.schedule[activeDay]);
        if (cat === 'presencial') presencial++;
        else if (cat === 'home') home++;
        else if (cat === 'other') other++;
        else if (cat === 'empty') empty++;
      });
    }

    return { presencial, home, other, empty, total };
  }, [collaborators, displayedWeekdays, activeDay]);

  // Filter and process collaborator list
  const filteredList = useMemo(() => {
    return collaborators.filter(collab => {
      // Filter by department dropdown
      if (deptFilter !== 'TODOS' && collab.department !== deptFilter) {
        return false;
      }

      // Filter by search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesName = collab.name.toLowerCase().includes(query);
        const matchesDept = (collab.department || '').toLowerCase().includes(query);
        let matchesComment = false;
        if (activeDay !== 'all') {
          const comment = (collab.schedule[`${activeDay}_comment` as keyof typeof collab.schedule] || '').toString().toLowerCase();
          matchesComment = comment.includes(query);
        }
        if (!matchesName && !matchesDept && !matchesComment) {
          return false;
        }
      }

      // Filter by category and day
      if (activeDay === 'all') {
        if (activeCategory === 'all') return true;

        // Check if has at least one day matching category
        return displayedWeekdays.some(day => {
          const cat = classifyScheduleStatus(collab.schedule[day.key]);
          return cat === activeCategory;
        });
      } else {
        const cat = classifyScheduleStatus(collab.schedule[activeDay]);
        if (activeCategory === 'all') return true;
        return cat === activeCategory;
      }
    }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [collaborators, deptFilter, searchTerm, activeDay, activeCategory, displayedWeekdays]);

  // Grouping by department if enabled
  const groupedList = useMemo(() => {
    if (!groupByDept) return null;
    const groups: Record<string, typeof filteredList> = {};
    filteredList.forEach(collab => {
      const dept = collab.department?.trim() || 'Sem Setor';
      if (!groups[dept]) groups[dept] = [];
      groups[dept].push(collab);
    });
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));
  }, [filteredList, groupByDept]);

  // Copy names to clipboard
  const handleCopyNames = () => {
    if (filteredList.length === 0) return;
    const names = filteredList.map(c => `- ${c.name} (${c.department || 'Geral'})`).join('\n');
    const headerTitle = activeCategory === 'presencial' ? 'PRESENCIAL (SEDE)' : activeCategory === 'home' ? 'HOME OFFICE' : 'ESCALA';
    const dayLabel = activeDay === 'all' ? 'Semana Inteira' : displayedWeekdays.find(d => d.key === activeDay)?.label || activeDay;
    const textToCopy = `📋 Lista de Colaboradores - ${headerTitle}\nPeríodo: ${dayLabel}\nTotal: ${filteredList.length} colaboradores\n\n${names}`;

    navigator.clipboard.writeText(textToCopy);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2500);
  };

  // Helper for status badge details
  const getStatusBadge = (rawStatus: string | undefined) => {
    const cat = classifyScheduleStatus(rawStatus);
    const displayLabel = rawStatus && rawStatus.trim() !== '' ? rawStatus.trim() : '--';

    if (cat === 'presencial') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200 border border-blue-200 dark:border-blue-800/80 shadow-2xs">
          <BuildingOfficeIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="truncate max-w-[140px]">{displayLabel}</span>
        </span>
      );
    }
    if (cat === 'home') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/80 shadow-2xs">
          <HomeIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="truncate max-w-[140px]">{displayLabel}</span>
        </span>
      );
    }
    if (cat === 'other') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 border border-amber-200 dark:border-amber-800/80 shadow-2xs">
          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
          <span className="truncate max-w-[140px]">{displayLabel}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
        Sem escala
      </span>
    );
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="bg-white dark:bg-slate-900 w-full max-w-4xl max-h-[92vh] my-auto rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-800 flex flex-col overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/90 dark:bg-slate-850/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2 sm:p-2.5 rounded-xl sm:rounded-2xl text-white shadow-md shrink-0 ${
              activeCategory === 'presencial' ? 'bg-blue-600 shadow-blue-500/25' :
              activeCategory === 'home' ? 'bg-emerald-600 shadow-emerald-500/25' :
              activeCategory === 'other' ? 'bg-amber-600 shadow-amber-500/25' :
              'bg-indigo-600 shadow-indigo-500/25'
            }`}>
              {activeCategory === 'presencial' && <BuildingOfficeIcon className="w-5 h-5 sm:w-6 sm:h-6" />}
              {activeCategory === 'home' && <HomeIcon className="w-5 h-5 sm:w-6 sm:h-6" />}
              {activeCategory === 'other' && <UsersIcon className="w-5 h-5 sm:w-6 sm:h-6" />}
              {(activeCategory === 'all' || activeCategory === 'empty') && <UsersIcon className="w-5 h-5 sm:w-6 sm:h-6" />}
            </div>

            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 truncate">
                <span className="truncate">
                  {activeCategory === 'presencial' && 'Colaboradores em Presencial (Sede)'}
                  {activeCategory === 'home' && 'Colaboradores em Home Office'}
                  {activeCategory === 'all' && 'Todos os Colaboradores na Escala'}
                  {activeCategory === 'other' && 'Colaboradores Ausentes / Licenças'}
                  {activeCategory === 'empty' && 'Colaboradores Sem Escala Definida'}
                </span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-extrabold shrink-0 ${
                  activeCategory === 'presencial' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300' :
                  activeCategory === 'home' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300' :
                  activeCategory === 'other' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300' :
                  'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300'
                }`}>
                  {filteredList.length}
                </span>
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <span>
                  Período:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {activeDay === 'all' ? 'Semana Inteira' : displayedWeekdays.find(d => d.key === activeDay)?.label || activeDay}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Setor:{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {selectedDepartment !== 'TODOS' ? selectedDepartment : 'Consolidado'}
                  </strong>
                </span>
                {weekStartDate && (
                  <>
                    <span className="hidden sm:inline">•</span>
                    <span className="hidden sm:inline text-[11px] text-slate-400">
                      Início da semana: {new Date(weekStartDate + 'T00:00:00').toLocaleDateString('pt-BR')}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyNames}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
              title="Copiar lista de colaboradores"
            >
              <ClipboardCopyIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{copiedNotification ? 'Copiado!' : 'Copiar'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="p-1.5 sm:p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Imprimir visualização"
            >
              <PrintIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 sm:p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Fechar (Esc)"
            >
              <CloseIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="p-3 sm:p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2.5 shrink-0 bg-slate-50/60 dark:bg-slate-850/40">
          {/* Modal Category Tabs */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 custom-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCategory('presencial')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                activeCategory === 'presencial'
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-blue-300'
              }`}
            >
              <BuildingOfficeIcon className="w-3.5 h-3.5" />
              <span>Presencial</span>
              <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                activeCategory === 'presencial' ? 'bg-white/20 text-white' : 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
              }`}>
                {categoryCounts.presencial}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategory('home')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                activeCategory === 'home'
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/30'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-300'
              }`}
            >
              <HomeIcon className="w-3.5 h-3.5" />
              <span>Home Office</span>
              <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                activeCategory === 'home' ? 'bg-white/20 text-white' : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
              }`}>
                {categoryCounts.home}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/30'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-300'
              }`}
            >
              <UsersIcon className="w-3.5 h-3.5" />
              <span>Todos</span>
              <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                activeCategory === 'all' ? 'bg-white/20 text-white' : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
              }`}>
                {categoryCounts.total}
              </span>
            </button>

            {categoryCounts.other > 0 && (
              <button
                type="button"
                onClick={() => setActiveCategory('other')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeCategory === 'other'
                    ? 'bg-amber-600 text-white shadow-sm shadow-amber-500/30'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-amber-300'
                }`}
              >
                <span>Ausentes / Folga</span>
                <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${
                  activeCategory === 'other' ? 'bg-white/20 text-white' : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                }`}>
                  {categoryCounts.other}
                </span>
              </button>
            )}
          </div>

          {/* Day of Week Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mr-0.5">
                Dia:
              </span>
              <button
                type="button"
                onClick={() => setActiveDay('all')}
                className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeDay === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Semana Inteira
              </button>

              {displayedWeekdays.map(d => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setActiveDay(d.key)}
                  className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeDay === d.key
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {d.abbr}
                </button>
              ))}
            </div>

            {/* Group by Dept toggle */}
            <div className="flex items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-400 font-semibold select-none text-[11px] sm:text-xs">
                <input
                  type="checkbox"
                  checked={groupByDept}
                  onChange={(e) => setGroupByDept(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                Agrupar por Setor
              </label>
            </div>
          </div>

          {/* Search Input & Department Dropdown */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-0.5">
            <div className="sm:col-span-8 relative">
              <input
                type="text"
                placeholder="Filtrar por nome do colaborador ou observação..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-8 py-1.5 sm:py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
              />
              <svg className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="sm:col-span-4">
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="w-full py-1.5 sm:py-2 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition cursor-pointer"
              >
                <option value="TODOS">Todos os Setores ({availableDepartments.length})</option>
                {availableDepartments.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Collaborators List Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 custom-scrollbar space-y-2.5">
          {filteredList.length === 0 ? (
            <div className="h-48 sm:h-56 flex flex-col items-center justify-center text-center p-4 text-slate-400 dark:text-slate-500">
              <UsersIcon className="w-10 h-10 mb-2 opacity-30" />
              <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-400">Nenhum colaborador encontrado</p>
              <p className="text-[11px] sm:text-xs mt-1">Tente ajustar a categoria, o dia selecionado ou o filtro de pesquisa.</p>
            </div>
          ) : groupByDept && groupedList ? (
            // Grouped by Department
            groupedList.map(([deptName, collabs]) => (
              <div key={deptName} className="space-y-2 mb-3">
                <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      {deptName}
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {collabs.length} {collabs.length === 1 ? 'colaborador' : 'colaboradores'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {collabs.map(collab => renderCollaboratorCard(collab))}
                </div>
              </div>
            ))
          ) : (
            // Flat List
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredList.map(collab => renderCollaboratorCard(collab))}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 sm:p-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-850/70 flex items-center justify-between gap-3 text-xs shrink-0">
          <div className="text-slate-500 dark:text-slate-400 font-medium text-[11px] sm:text-xs">
            Exibindo <strong className="text-slate-800 dark:text-white">{filteredList.length}</strong> de {collaborators.length} colaboradores
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 sm:px-5 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold hover:bg-slate-800 dark:hover:bg-slate-100 transition shadow-xs cursor-pointer text-xs"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );

  // Helper to render an individual collaborator card
  function renderCollaboratorCard(collab: Collaborator) {
    const isSingleDay = activeDay !== 'all';
    const rawStatus = isSingleDay ? collab.schedule[activeDay] : undefined;
    const cat = isSingleDay ? classifyScheduleStatus(rawStatus) : null;
    const comment = isSingleDay ? collab.schedule[`${activeDay}_comment` as keyof typeof collab.schedule] : null;

    // Get initials
    const initials = collab.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0])
      .join('')
      .toUpperCase();

    return (
      <div
        key={collab.id}
        className={`p-3 rounded-2xl border transition-all duration-150 flex flex-col justify-between gap-2.5 bg-white dark:bg-slate-800/80 shadow-2xs hover:shadow-card hover:border-slate-300 dark:hover:border-slate-700 ${
          cat === 'presencial' ? 'border-blue-200/80 dark:border-blue-900/50' :
          cat === 'home' ? 'border-emerald-200/80 dark:border-emerald-900/50' :
          cat === 'other' ? 'border-amber-200/80 dark:border-amber-900/50' :
          'border-slate-200/80 dark:border-slate-700/80'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Avatar with Initials */}
            <div className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
              cat === 'presencial' ? 'bg-blue-600 text-white shadow-2xs' :
              cat === 'home' ? 'bg-emerald-600 text-white shadow-2xs' :
              cat === 'other' ? 'bg-amber-600 text-white shadow-2xs' :
              'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
            }`}>
              {initials || 'C'}
            </div>

            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate" title={collab.name}>
                {collab.name}
              </div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {collab.department || 'Setor não informado'}
              </div>
            </div>
          </div>

          {/* Right status badge for single day */}
          {isSingleDay && (
            <div className="shrink-0">
              {getStatusBadge(rawStatus)}
            </div>
          )}
        </div>

        {/* Comment Note if any */}
        {isSingleDay && comment && (
          <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-900/40 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
            <CommentIcon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="break-words">{comment}</span>
          </div>
        )}

        {/* Weekly Day Badges if in 'all' view */}
        {!isSingleDay && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60">
            <div className="grid grid-cols-5 gap-1 text-center">
              {displayedWeekdays.slice(0, 7).map(day => {
                const dayStatus = collab.schedule[day.key];
                const dayCat = classifyScheduleStatus(dayStatus);
                const dayAbbr = day.abbr;
                const isMatchingFilter = activeCategory === 'all' || dayCat === activeCategory;

                return (
                  <div
                    key={day.key}
                    className={`py-1 px-1 rounded-lg text-[10px] font-bold transition-all ${
                      dayCat === 'presencial'
                        ? isMatchingFilter
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/70 dark:text-blue-200 font-extrabold ring-1 ring-blue-400/40'
                          : 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300 opacity-60'
                        : dayCat === 'home'
                        ? isMatchingFilter
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200 font-extrabold ring-1 ring-emerald-400/40'
                          : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300 opacity-60'
                        : dayCat === 'other'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/70 dark:text-amber-200'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800/80 dark:text-slate-500'
                    }`}
                    title={`${day.label}: ${dayStatus || 'Sem escala'}`}
                  >
                    <div className="text-[8px] uppercase tracking-tighter opacity-75">{dayAbbr}</div>
                    <div className="truncate text-[10px]">{dayCat === 'presencial' ? 'P' : dayCat === 'home' ? 'HO' : dayStatus || '--'}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }
};

export default SchedulePeopleModal;
