import React, { useMemo, useState } from 'react';
import { Collaborator, DayOfWeek, ScheduleStatusOption, Holiday } from '../types';
import { BuildingOfficeIcon, HomeIcon, UsersIcon } from './Icons';
import SchedulePeopleModal, { PeopleCategory } from './SchedulePeopleModal';

interface PublicScheduleSummaryProps {
  collaborators: Collaborator[];
  displayedWeekdays: { key: DayOfWeek; label: string; abbr: string; }[];
  scheduleStatusOptions?: ScheduleStatusOption[];
  weekStartDate?: string;
  selectedDepartment?: string;
  weekHolidays?: Holiday[];
}

// Utility to categorize schedule status
export const classifyScheduleStatus = (rawStatus: string | undefined): 'presencial' | 'home' | 'other' | 'empty' => {
  if (!rawStatus || rawStatus.trim() === '' || rawStatus.trim() === '--') {
    return 'empty';
  }
  const s = rawStatus.trim().toUpperCase();
  if (s === 'FEMAR' || s === 'PRESENCIAL' || s.includes('PRESENCIAL') || s.includes('FEMAR') || s === 'P') {
    return 'presencial';
  }
  if (s === 'HOME' || s === 'HOME OFFICE' || s.includes('HOME') || s === 'HO') {
    return 'home';
  }
  return 'other';
};

export const PublicScheduleSummary: React.FC<PublicScheduleSummaryProps> = ({
  collaborators,
  displayedWeekdays,
  scheduleStatusOptions = [],
  weekStartDate,
  selectedDepartment = 'TODOS',
  weekHolidays = [],
}) => {
  // Current active day of week in local time (0 = Sunday, 1 = Monday, ...)
  const todayKey: DayOfWeek = useMemo(() => {
    const today = new Date();
    const currentDay = today.getDay();
    const map: Record<number, DayOfWeek> = { 0: 'dom', 1: 'seg', 2: 'ter', 3: 'qua', 4: 'qui', 5: 'sex', 6: 'sab' };
    return map[currentDay] || 'seg';
  }, []);

  const [selectedDay, setSelectedDay] = useState<DayOfWeek | 'all'>(() => {
    // If today is in the displayed weekdays, default to today; otherwise 'all'
    return displayedWeekdays.some(d => d.key === todayKey) ? todayKey : 'all';
  });

  // People modal state
  const [isPeopleModalOpen, setIsPeopleModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<PeopleCategory>('presencial');

  const handleOpenPeopleModal = (category: PeopleCategory) => {
    setModalCategory(category);
    setIsPeopleModalOpen(true);
  };

  // Calculate detailed stats for each day and weekly total
  const dailyCounts = useMemo(() => {
    const counts: Record<DayOfWeek, { presencial: number; home: number; other: number; empty: number; total: number }> = {
      seg: { presencial: 0, home: 0, other: 0, empty: 0, total: 0 },
      ter: { presencial: 0, home: 0, other: 0, empty: 0, total: 0 },
      qua: { presencial: 0, home: 0, other: 0, empty: 0, total: 0 },
      qui: { presencial: 0, home: 0, other: 0, empty: 0, total: 0 },
      sex: { presencial: 0, home: 0, other: 0, empty: 0, total: 0 },
      sab: { presencial: 0, home: 0, other: 0, empty: 0, total: 0 },
      dom: { presencial: 0, home: 0, other: 0, empty: 0, total: 0 },
    };

    collaborators.forEach(collab => {
      displayedWeekdays.forEach(day => {
        const cat = classifyScheduleStatus(collab.schedule[day.key]);
        if (cat === 'presencial') counts[day.key].presencial++;
        else if (cat === 'home') counts[day.key].home++;
        else if (cat === 'other') counts[day.key].other++;
        else counts[day.key].empty++;
        counts[day.key].total++;
      });
    });

    return counts;
  }, [collaborators, displayedWeekdays]);

  // Map displayed weekdays that are active holidays
  const holidayDayKeys = useMemo(() => {
    const set = new Set<DayOfWeek>();
    if (!weekStartDate || !weekHolidays || weekHolidays.length === 0) return set;
    const order: DayOfWeek[] = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
    const base = new Date(weekStartDate + 'T00:00:00Z');
    if (isNaN(base.getTime())) return set;
    order.forEach((key, idx) => {
      const d = new Date(base.getTime());
      d.setUTCDate(d.getUTCDate() + idx);
      const iso = d.toISOString().split('T')[0];
      if (weekHolidays.some(h => h.active !== false && h.active !== 0 && (h.holiday_date || '').split('T')[0] === iso)) {
        set.add(key);
      }
    });
    return set;
  }, [weekStartDate, weekHolidays]);

  // Calculate unique collaborators per category across the week
  const weeklyUniqueCounts = useMemo(() => {
    let presencial = 0;
    let home = 0;
    let other = 0;
    let empty = 0;

    collaborators.forEach(collab => {
      let hasPresencial = false;
      let hasHome = false;
      let hasOther = false;
      let hasEmpty = false;

      displayedWeekdays.forEach(day => {
        const cat = classifyScheduleStatus(collab.schedule[day.key]);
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

    return { presencial, home, other, empty };
  }, [collaborators, displayedWeekdays]);

  // Overall weekly totals (daily slots)
  const weeklyTotals = useMemo(() => {
    let presencial = 0;
    let home = 0;
    let other = 0;
    let empty = 0;
    let totalSlots = 0;

    displayedWeekdays.forEach(day => {
      presencial += dailyCounts[day.key].presencial;
      home += dailyCounts[day.key].home;
      other += dailyCounts[day.key].other;
      empty += dailyCounts[day.key].empty;
      totalSlots += dailyCounts[day.key].total;
    });

    return { presencial, home, other, empty, totalSlots };
  }, [dailyCounts, displayedWeekdays]);

  // Active view counts based on selected day or 'all'
  const activeStats = useMemo(() => {
    const totalStaff = collaborators.length;
    const rawNumDays = displayedWeekdays.length || 5;
    const nonHolidayDaysCount = displayedWeekdays.filter(d => !holidayDayKeys.has(d.key)).length;
    const effectiveWorkDays = nonHolidayDaysCount > 0 ? nonHolidayDaysCount : rawNumDays;
    const hasHolidayInWeek = nonHolidayDaysCount > 0 && nonHolidayDaysCount < rawNumDays;

    if (selectedDay === 'all') {
      const presencialPct = totalStaff > 0 ? Math.round((weeklyUniqueCounts.presencial / totalStaff) * 100).toString() : '0';
      const homePct = totalStaff > 0 ? Math.round((weeklyUniqueCounts.home / totalStaff) * 100).toString() : '0';
      const avgLabelSuffix = hasHolidayInWeek ? `colab./dia útil (${effectiveWorkDays}d)` : 'colab./dia';

      return {
        presencial: weeklyUniqueCounts.presencial,
        home: weeklyUniqueCounts.home,
        other: weeklyUniqueCounts.other,
        empty: weeklyUniqueCounts.empty,
        total: totalStaff,
        presencialPct,
        homePct,
        presencialSubtitle: `${weeklyTotals.presencial} diárias na semana • Média ~${Math.round(weeklyTotals.presencial / effectiveWorkDays)} ${avgLabelSuffix}`,
        homeSubtitle: `${weeklyTotals.home} diárias na semana • Média ~${Math.round(weeklyTotals.home / effectiveWorkDays)} ${avgLabelSuffix}`,
        label: 'Visão Geral (Semana Inteira)',
        isWeeklyAverage: true
      };
    }

    const dayData = dailyCounts[selectedDay] || { presencial: 0, home: 0, other: 0, empty: 0, total: 0 };
    const dayWork = dayData.presencial + dayData.home;
    const dayObj = displayedWeekdays.find(d => d.key === selectedDay);

    // Percentage of active working people (presencial vs home)
    const presencialPct = dayWork > 0 ? ((dayData.presencial / dayWork) * 100).toFixed(0) : '0';
    const homePct = dayWork > 0 ? ((dayData.home / dayWork) * 100).toFixed(0) : '0';

    // Percentage of total staff for secondary subtitle
    const presencialTotalPct = totalStaff > 0 ? ((dayData.presencial / totalStaff) * 100).toFixed(0) : '0';
    const homeTotalPct = totalStaff > 0 ? ((dayData.home / totalStaff) * 100).toFixed(0) : '0';

    return {
      presencial: dayData.presencial,
      home: dayData.home,
      other: dayData.other,
      empty: dayData.empty,
      total: totalStaff,
      presencialPct,
      homePct,
      presencialSubtitle: dayWork > 0 
        ? `${dayData.presencial} de ${dayWork} em atividade (${presencialPct}%) • ${presencialTotalPct}% do quadro` 
        : `0 em atividade no dia`,
      homeSubtitle: dayWork > 0 
        ? `${dayData.home} de ${dayWork} em atividade (${homePct}%) • ${homeTotalPct}% do quadro` 
        : `0 em atividade no dia`,
      label: dayObj ? dayObj.label : 'Dia Selecionado',
      isWeeklyAverage: false
    };
  }, [selectedDay, dailyCounts, weeklyTotals, weeklyUniqueCounts, holidayDayKeys, collaborators.length, displayedWeekdays]);

  if (collaborators.length === 0) {
    return null;
  }

  return (
    <section 
      aria-label="Resumo de Modalidades Presencial e Home Office"
      className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-6 shadow-card border border-slate-200/80 dark:border-slate-800 space-y-5 animate-fade-in"
    >
      {/* Header with Title and Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
            <UsersIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              Contagem da Escala: Presencial & Home Office
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedDepartment !== 'TODOS' ? `Setor: ${selectedDepartment}` : 'Visualização consolidada de todos os colaboradores'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setSelectedDay('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
              selectedDay === 'all'
                ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Visão Geral (Semana)
          </button>
          {displayedWeekdays.some(d => d.key === todayKey) && (
            <button
              type="button"
              onClick={() => setSelectedDay(todayKey)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                selectedDay === todayKey
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Hoje ({todayKey.toUpperCase()})
            </button>
          )}
        </div>
      </div>

      {/* Top 3 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* Card 1: Presencial */}
        <button
          type="button"
          onClick={() => handleOpenPeopleModal('presencial')}
          className="p-4 rounded-2xl bg-gradient-to-br from-blue-50 to-slate-50 dark:from-blue-950/40 dark:to-slate-850 border border-blue-200/70 dark:border-blue-900/60 shadow-xs flex items-center justify-between text-left group cursor-pointer hover:shadow-card-hover hover:border-blue-400 dark:hover:border-blue-700 hover:scale-[1.015] active:scale-[0.99] transition-all duration-150 relative overflow-hidden"
          title="Clique para ver os colaboradores em trabalho presencial"
        >
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-blue-600 text-white shadow-md shadow-blue-500/20 shrink-0 group-hover:scale-105 transition-transform">
              <BuildingOfficeIcon className="w-6 h-6" />
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-blue-900 dark:text-blue-200 tracking-tight flex items-baseline gap-1.5">
                {activeStats.presencial}
                <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                  ({activeStats.presencialPct}%)
                </span>
              </div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                <span>Presencial (Sede)</span>
                <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/60 px-1.5 py-0.2 rounded-md opacity-80 group-hover:opacity-100 group-hover:bg-blue-600 group-hover:text-white transition-all">
                  Ver lista ↗
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                {activeStats.presencialSubtitle}
              </div>
            </div>
          </div>
        </button>

        {/* Card 2: Home Office */}
        <button
          type="button"
          onClick={() => handleOpenPeopleModal('home')}
          className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-slate-50 dark:from-emerald-950/40 dark:to-slate-850 border border-emerald-200/70 dark:border-emerald-900/60 shadow-xs flex items-center justify-between text-left group cursor-pointer hover:shadow-card-hover hover:border-emerald-400 dark:hover:border-emerald-700 hover:scale-[1.015] active:scale-[0.99] transition-all duration-150 relative overflow-hidden"
          title="Clique para ver os colaboradores em Home Office"
        >
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-500/20 shrink-0 group-hover:scale-105 transition-transform">
              <HomeIcon className="w-6 h-6" />
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-emerald-900 dark:text-emerald-200 tracking-tight flex items-baseline gap-1.5">
                {activeStats.home}
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  ({activeStats.homePct}%)
                </span>
              </div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <span>Home Office</span>
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/60 px-1.5 py-0.2 rounded-md opacity-80 group-hover:opacity-100 group-hover:bg-emerald-600 group-hover:text-white transition-all">
                  Ver lista ↗
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                {activeStats.homeSubtitle}
              </div>
            </div>
          </div>
        </button>

        {/* Card 3: Total Colaboradores / Breakdown */}
        <button
          type="button"
          onClick={() => handleOpenPeopleModal('all')}
          className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50 to-slate-50 dark:from-indigo-950/40 dark:to-slate-850 border border-indigo-200/70 dark:border-indigo-900/60 shadow-xs flex items-center justify-between text-left group cursor-pointer hover:shadow-card-hover hover:border-indigo-400 dark:hover:border-indigo-700 hover:scale-[1.015] active:scale-[0.99] transition-all duration-150 relative overflow-hidden"
          title="Clique para ver todos os colaboradores na escala"
        >
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-500/20 shrink-0 group-hover:scale-105 transition-transform">
              <UsersIcon className="w-6 h-6" />
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-indigo-900 dark:text-indigo-200 tracking-tight flex items-baseline gap-1.5">
                {collaborators.length}
                {activeStats.other > 0 && (
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400" title="Colaboradores com folgas, feriados ou licenças">
                    ({activeStats.other} {activeStats.isWeeklyAverage ? 'com folga/ausência' : `ausente${activeStats.other > 1 ? 's' : ''}`})
                  </span>
                )}
              </div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                <span>Total na Escala</span>
                <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-900/60 px-1.5 py-0.2 rounded-md opacity-80 group-hover:opacity-100 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                  Ver todos ↗
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                {activeStats.isWeeklyAverage ? (
                  `${collaborators.length} colaboradores cadastrados (${weeklyUniqueCounts.presencial}P • ${weeklyUniqueCounts.home}HO na semana)`
                ) : (
                  <span>
                    {activeStats.presencial}P • {activeStats.home}HO
                    {activeStats.other > 0 ? ` • ${activeStats.other} ausente${activeStats.other > 1 ? 's' : ''}` : ''}
                    {activeStats.empty > 0 ? ` • ${activeStats.empty} sem escala` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* Daily Breakdown Grid: Monday to Friday/Sunday */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
          <span>Distribuição por Dia da Semana</span>
          <span className="text-[11px] text-slate-400 font-normal lowercase">clique em um dia para filtrar os totais acima</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-2.5">
          {displayedWeekdays.map((day) => {
            const data = dailyCounts[day.key] || { presencial: 0, home: 0, other: 0, empty: 0, total: 0 };
            const isToday = day.key === todayKey;
            const isHoliday = holidayDayKeys.has(day.key);
            const isSelected = selectedDay === day.key;
            const totalWork = data.presencial + data.home;
            const presencialPct = totalWork > 0 ? Math.round((data.presencial / totalWork) * 100) : 0;
            const homePct = totalWork > 0 ? Math.round((data.home / totalWork) * 100) : 0;

            return (
              <button
                key={day.key}
                type="button"
                onClick={() => setSelectedDay(day.key)}
                className={`p-3 rounded-2xl border text-left transition-all relative overflow-hidden flex flex-col justify-between group cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50/90 dark:bg-blue-950/60 border-blue-400 dark:border-blue-700 shadow-md ring-2 ring-blue-500/30'
                    : isHoliday
                    ? 'bg-purple-50/60 dark:bg-purple-950/25 border-purple-200 dark:border-purple-800/80 shadow-xs hover:border-purple-300'
                    : isToday
                    ? 'bg-white dark:bg-slate-800 border-indigo-300 dark:border-indigo-700 shadow-xs hover:border-blue-300'
                    : 'bg-slate-50/70 dark:bg-slate-850/60 border-slate-200/80 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2 gap-1">
                    <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                      {day.abbr}
                    </span>
                    <div className="flex items-center gap-1">
                      {isHoliday && (
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-700">
                          Feriado
                        </span>
                      )}
                      {isToday && (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-indigo-600 text-white">
                          Hoje
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between text-blue-700 dark:text-blue-300 font-bold">
                      <span className="flex items-center gap-1 text-[11px]">
                        <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0"></span>
                        Presencial:
                      </span>
                      <span className="text-sm font-black">{data.presencial}</span>
                    </div>

                    <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300 font-bold">
                      <span className="flex items-center gap-1 text-[11px]">
                        <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"></span>
                        Home Office:
                      </span>
                      <span className="text-sm font-black">{data.home}</span>
                    </div>

                    {data.other > 0 && (
                      <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 font-semibold text-[10px]">
                        <span>Ausentes/Folga:</span>
                        <span>{data.other}</span>
                      </div>
                    )}

                    {data.empty > 0 && (
                      <div className="flex items-center justify-between text-slate-400 dark:text-slate-500 font-normal text-[10px]">
                        <span>Sem escala:</span>
                        <span>{data.empty}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Mini Proportional Bar */}
                <div className="mt-2.5 pt-2 border-t border-slate-200/50 dark:border-slate-700">
                  <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 flex overflow-hidden">
                    <div 
                      className="bg-blue-600 h-1.5 transition-all duration-300" 
                      style={{ width: `${presencialPct}%` }}
                      title={`Presencial: ${presencialPct}%`}
                    />
                    <div 
                      className="bg-emerald-500 h-1.5 transition-all duration-300" 
                      style={{ width: `${homePct}%` }}
                      title={`Home Office: ${homePct}%`}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Collaborators List Modal */}
      <SchedulePeopleModal
        isOpen={isPeopleModalOpen}
        onClose={() => setIsPeopleModalOpen(false)}
        collaborators={collaborators}
        displayedWeekdays={displayedWeekdays}
        scheduleStatusOptions={scheduleStatusOptions}
        initialCategory={modalCategory}
        initialDay={selectedDay}
        weekStartDate={weekStartDate}
        selectedDepartment={selectedDepartment}
      />
    </section>
  );
};

export default PublicScheduleSummary;
