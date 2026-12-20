import React, { useMemo, useState } from 'react';
import { Collaborator, ScheduleStatusOption, DayOfWeek, AppSettings } from '../types';
import { BuildingOfficeIcon, HomeIcon, UsersIcon } from './Icons';
import SchedulePeopleModal, { PeopleCategory } from './SchedulePeopleModal';

interface DashboardProps {
  collaborators: Collaborator[];
  scheduleStatusOptions: ScheduleStatusOption[];
  displayedWeekdays: { key: DayOfWeek; label: string; abbr: string; }[];
  appSettings: AppSettings | null;
}

const tailwindColorMap: Record<string, string> = {
    'bg-gray-200': '#e2e8f0', 'bg-slate-300': '#cbd5e1', 'bg-zinc-400': '#a1a1aa',
    'bg-red-200': '#fecaca', 'bg-rose-300': '#fda4af', 'bg-orange-200': '#fed7aa',
    'bg-amber-200': '#fde68a', 'bg-yellow-200': '#fef08a', 'bg-lime-200': '#d9f99d',
    'bg-green-200': '#bbf7d0', 'bg-emerald-300': '#6ee7b7', 'bg-teal-200': '#99f6e4',
    'bg-cyan-200': '#a5f3fc', 'bg-sky-200': '#bae6fd', 'bg-blue-200': '#bfdbfe',
    'bg-indigo-200': '#c7d2fe', 'bg-violet-300': '#c4b5fd', 'bg-purple-200': '#e9d5ff',
    'bg-fuchsia-200': '#f5d0fe', 'bg-pink-200': '#fbcfe8', 'bg-stone-300': '#d6d3d1',
    'bg-[#003366]': '#003366', 'bg-green-700': '#15803d', 'bg-red-900': '#7f1d1d'
};

const getStatusHex = (statusName: string, options: ScheduleStatusOption[]) => {
    const opt = options.find(o => o.name === statusName);
    if (!opt) return '#cbd5e1';
    return tailwindColorMap[opt.backgroundColor] || '#3b82f6';
};

const KeyMetric = ({ label, value, icon, subtitle, color = 'blue', onClick }: { label: string; value: string | number; icon: React.ReactNode; subtitle?: string; color?: 'blue' | 'emerald' | 'indigo'; onClick?: () => void }) => {
    const colorStyles = {
      blue: 'from-blue-50 to-slate-50 dark:from-blue-950/40 dark:to-slate-850 border-blue-100 dark:border-blue-900/60 text-blue-700 dark:text-blue-300 bg-blue-100/80 dark:bg-blue-900/40',
      emerald: 'from-emerald-50 to-slate-50 dark:from-emerald-950/40 dark:to-slate-850 border-emerald-100 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-900/40',
      indigo: 'from-indigo-50 to-slate-50 dark:from-indigo-950/40 dark:to-slate-850 border-indigo-100 dark:border-indigo-900/60 text-indigo-700 dark:text-indigo-300 bg-indigo-100/80 dark:bg-indigo-900/40',
    };

    return (
      <button 
        type="button" 
        onClick={onClick}
        className={`w-full text-left p-4 rounded-2xl bg-gradient-to-br ${colorStyles[color]} border shadow-xs flex items-center justify-between gap-4 transition-all duration-150 ${onClick ? 'cursor-pointer hover:shadow-card hover:scale-[1.01] active:scale-[0.99]' : ''}`}
      >
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-xl shadow-2xs ${colorStyles[color].split(' ').slice(3).join(' ')}`}>
                {icon}
            </div>
            <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{value}</div>
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">{label}</div>
                {subtitle && <div className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-0.5">{subtitle}</div>}
            </div>
          </div>
          {onClick && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/70 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700 shadow-2xs">
              Ver lista ↗
            </span>
          )}
      </button>
    );
};

const StackedBarChart = ({ data, statuses, totalCollaborators, displayedWeekdays, statusOptions }: { data: Record<string, Record<string, number>>, statuses: string[], totalCollaborators: number, displayedWeekdays: { key: DayOfWeek; label: string; abbr: string; }[], statusOptions: ScheduleStatusOption[] }) => {
    const chartHeight = 180;
    const barGap = 12;
    const barWidth = 28;

    return (
        <div className="w-full overflow-x-auto pb-2 custom-scrollbar">
            <svg width={Math.max(320, displayedWeekdays.length * 64)} height={chartHeight + 35} className="mx-auto">
                {[...Array(5)].map((_, i) => {
                    const y = chartHeight - (i * (chartHeight / 4));
                    const value = (totalCollaborators / 4) * i;
                    return (
                        <g key={i}>
                            <text x="0" y={y + 4} fontSize="9" fill="#94a3b8" fontWeight="600">{Math.round(value)}</text>
                            <line x1="25" y1={y} x2="100%" y2={y} stroke="#334155" strokeOpacity="0.2" strokeWidth="1" strokeDasharray="3 3" />
                        </g>
                    )
                })}

                {displayedWeekdays.map((day, dayIndex) => {
                    const dayData = data[day.key];
                    let currentHeight = 0;
                    const x = dayIndex * (barWidth + barGap * 2) + 35;

                    return (
                        <g key={day.key} transform={`translate(${x}, 0)`}>
                             {statuses.map(status => {
                                const count = dayData[status] || 0;
                                if (count === 0) return null;
                                const barHeight = (count / totalCollaborators) * chartHeight;
                                const y = chartHeight - currentHeight - barHeight;
                                currentHeight += barHeight;
                                const hexColor = getStatusHex(status, statusOptions);

                                return (
                                    <rect key={status} y={y} width={barWidth} height={barHeight} fill={hexColor} rx="3" ry="3">
                                        <title>{`${status}: ${count}`}</title>
                                    </rect>
                                );
                            })}
                            <text x={barWidth / 2} y={chartHeight + 18} textAnchor="middle" fontSize="10" fill="#94a3b8" fontWeight="700">{day.abbr}</text>
                        </g>
                    );
                })}
            </svg>
        </div>
    );
};

const DonutChart = ({ data, statuses, statusOptions }: { data: Record<string, number>, statuses: string[], statusOptions: ScheduleStatusOption[] }) => {
    const total = Object.values(data).reduce((sum, val) => sum + val, 0);
    if (total === 0) return null;

    const radius = 46;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    return (
        <div className="flex flex-col items-center justify-center gap-4">
            <div className="relative flex items-center justify-center">
              <svg width="120" height="120" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r={radius} fill="transparent" stroke="#334155" strokeOpacity="0.2" strokeWidth="14" />
                  {statuses.map(status => {
                      const count = data[status] || 0;
                      if (count === 0) return null;

                      const percentage = (count / total);
                      const strokeDasharray = `${circumference * percentage} ${circumference * (1 - percentage)}`;
                      const strokeDashoffset = -offset * circumference;
                      offset += percentage;
                      const hexColor = getStatusHex(status, statusOptions);

                      return (
                          <circle key={status} cx="60" cy="60" r={radius} fill="transparent" stroke={hexColor} strokeWidth="14" strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} transform="rotate(-90 60 60)">
                               <title>{`${status}: ${count} (${(percentage * 100).toFixed(1)}%)`}</title>
                          </circle>
                      );
                  })}
              </svg>
              <div className="absolute text-center">
                <span className="text-lg font-black text-slate-800 dark:text-white">{total}</span>
                <span className="block text-[9px] font-bold uppercase text-slate-400">Total</span>
              </div>
            </div>
            <div className="text-xs space-y-1.5 w-full max-h-36 overflow-y-auto px-1 custom-scrollbar">
                {statuses.map(status => {
                    const count = data[status] || 0;
                    if (count === 0) return null;
                    const hexColor = getStatusHex(status, statusOptions);
                    return (
                        <div key={status} className="flex items-center justify-between text-xs py-0.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-md flex-shrink-0" style={{ backgroundColor: hexColor }}></span>
                                <span className="font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[100px]">{status}</span>
                            </div>
                            <span className="text-slate-500 dark:text-slate-400 font-bold">{count}</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

const Dashboard: React.FC<DashboardProps> = ({ collaborators, scheduleStatusOptions, displayedWeekdays }) => {
  const [selectedCollaborator, setSelectedCollaborator] = useState<Collaborator | null>(null);
  const [isPeopleModalOpen, setIsPeopleModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<PeopleCategory>('presencial');
  const [modalDay, setModalDay] = useState<DayOfWeek | 'all'>('seg');

  const todayKey: DayOfWeek = useMemo(() => {
    const today = new Date();
    const currentDay = today.getDay();
    const map: Record<number, DayOfWeek> = { 0: 'dom', 1: 'seg', 2: 'ter', 3: 'qua', 4: 'qui', 5: 'sex', 6: 'sab' };
    return map[currentDay] || 'seg';
  }, []);

  const handleOpenModal = (category: PeopleCategory, day: DayOfWeek | 'all' = todayKey) => {
    setModalCategory(category);
    setModalDay(day);
    setIsPeopleModalOpen(true);
  };

  const { dailyStats, weeklyTotals, orderedStatuses } = useMemo(() => {
    const daily: Record<string, Record<string, number>> = {};
    const weekly: Record<string, number> = {};
    const statusNames = scheduleStatusOptions.map(s => s.name);
    
    statusNames.forEach(s => weekly[s] = 0);
    displayedWeekdays.forEach(day => {
      daily[day.key] = {};
      statusNames.forEach(s => daily[day.key][s] = 0);
    });

    collaborators.forEach(collaborator => {
      displayedWeekdays.forEach(day => {
        const status = collaborator.schedule[day.key];
        if (status && daily[day.key].hasOwnProperty(status)) {
          daily[day.key][status]++;
          weekly[status]++;
        }
      });
    });

    const sorted = Object.entries(weekly)
        .filter(([name]) => name !== '--')
        .sort(([, a], [, b]) => b - a)
        .map(([key]) => key);

    return { dailyStats: daily, weeklyTotals: weekly, orderedStatuses: sorted };
  }, [collaborators, scheduleStatusOptions, displayedWeekdays]);

  const { todayOnsite, todayRemote } = useMemo(() => {
      const today = new Date().getDay();
      const weekKeyMap: DayOfWeek[] = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
      const weekKey = weekKeyMap[today];
      if (!weekKey) return { todayOnsite: 0, todayRemote: 0 };
      
      let onsite = 0;
      let remote = 0;
      collaborators.forEach(c => {
        const raw = c.schedule[weekKey];
        if (!raw || raw.trim() === '' || raw.trim() === '--') return;
        const upper = raw.trim().toUpperCase();
        if (upper === 'FEMAR' || upper === 'PRESENCIAL' || upper.includes('PRESENCIAL') || upper.includes('FEMAR') || upper === 'P') {
          onsite++;
        } else if (upper === 'HOME' || upper === 'HOME OFFICE' || upper.includes('HOME') || upper === 'HO') {
          remote++;
        }
      });

      return {
          todayOnsite: onsite,
          todayRemote: remote,
      };
  }, [collaborators]);

  const collaboratorsByDept = useMemo(() => {
    return collaborators.reduce((acc, collaborator) => {
      const dept = collaborator.department || 'Sem Setor';
      if (!acc[dept]) acc[dept] = [];
      acc[dept].push(collaborator);
      return acc;
    }, {} as Record<string, Collaborator[]>);
  }, [collaborators]);

  const selectedCollaboratorStats = useMemo(() => {
    if (!selectedCollaborator) return null;
    let onsiteDays = 0;
    let remoteDays = 0;
    displayedWeekdays.forEach(day => {
      const raw = selectedCollaborator.schedule[day.key];
      if (!raw || raw.trim() === '' || raw.trim() === '--') return;
      const upper = raw.trim().toUpperCase();
      if (upper === 'FEMAR' || upper === 'PRESENCIAL' || upper.includes('PRESENCIAL') || upper.includes('FEMAR') || upper === 'P') {
        onsiteDays++;
      } else if (upper === 'HOME' || upper === 'HOME OFFICE' || upper.includes('HOME') || upper === 'HO') {
        remoteDays++;
      }
    });
    const totalWorkDays = onsiteDays + remoteDays;
    return { onsiteDays, remoteDays, totalWorkDays, onsitePercentage: totalWorkDays > 0 ? (onsiteDays / totalWorkDays) * 100 : 0, remotePercentage: totalWorkDays > 0 ? (remoteDays / totalWorkDays) * 100 : 0 };
  }, [selectedCollaborator, displayedWeekdays]);

  if (collaborators.length === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-900 p-5 sm:p-7 rounded-3xl shadow-card border border-slate-200/80 dark:border-slate-800 space-y-7 animate-fade-in">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">Indicadores da Equipe</h2>
            <p className="text-xs text-slate-400 dark:text-slate-400">Métricas consolidadas do período da escala em exibição</p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800/60">
            Painel Executivo
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <KeyMetric 
              label="Equipe Total" 
              value={collaborators.length} 
              subtitle="Colaboradores escalados" 
              icon={<UsersIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />} 
              color="indigo" 
              onClick={() => handleOpenModal('all')}
            />
            <KeyMetric 
              label="Presencial Hoje" 
              value={todayOnsite} 
              subtitle="Presencial na sede" 
              icon={<BuildingOfficeIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />} 
              color="blue" 
              onClick={() => handleOpenModal('presencial', todayKey)}
            />
            <KeyMetric 
              label="Home Office Hoje" 
              value={todayRemote} 
              subtitle="Trabalho remoto" 
              icon={<HomeIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />} 
              color="emerald" 
              onClick={() => handleOpenModal('home', todayKey)}
            />
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-slate-50/70 dark:bg-slate-850/70 p-4 sm:p-5 rounded-2xl border border-slate-200/70 dark:border-slate-800">
            <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 mb-3 uppercase tracking-wider">Distribuição Diária por Modalidade</h3>
            <StackedBarChart data={dailyStats} statuses={orderedStatuses} totalCollaborators={collaborators.length} displayedWeekdays={displayedWeekdays} statusOptions={scheduleStatusOptions} />
        </div>
        <div className="bg-slate-50/70 dark:bg-slate-850/70 p-4 sm:p-5 rounded-2xl border border-slate-200/70 dark:border-slate-800">
            <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 mb-3 text-center uppercase tracking-wider">Carga Semanal</h3>
            <DonutChart data={weeklyTotals} statuses={orderedStatuses} statusOptions={scheduleStatusOptions} />
        </div>
      </div>

      <div className="border-t border-slate-100 dark:border-slate-800 pt-6">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">Auditoria Individual de Carga</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="md:col-span-1 bg-slate-50/70 dark:bg-slate-850/70 p-3 rounded-2xl border border-slate-200/70 dark:border-slate-800 max-h-64 sm:max-h-80 overflow-y-auto custom-scrollbar">
            <h3 className="font-bold text-slate-700 dark:text-slate-300 mb-2 sticky top-0 bg-slate-50 dark:bg-slate-850 py-1 text-xs uppercase tracking-wider">Selecionar Colaborador</h3>
            {Object.keys(collaboratorsByDept).sort().map(dept => (
              <div key={dept} className="mb-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400 dark:text-slate-400 mb-1">{dept}</p>
                <div className="space-y-1">
                  {collaboratorsByDept[dept].map(collab => (
                      <button 
                        key={collab.id} 
                        onClick={() => setSelectedCollaborator(collab)} 
                        className={`w-full text-left text-xs px-2.5 py-1.5 rounded-xl transition-all ${selectedCollaborator?.id === collab.id ? 'bg-blue-600 text-white font-bold shadow-xs' : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium'}`}
                      >
                        {collab.name}
                      </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="md:col-span-2">
            {selectedCollaborator && selectedCollaboratorStats ? (
              <div className="bg-slate-50/70 dark:bg-slate-850/70 p-4 sm:p-5 rounded-2xl border border-slate-200/70 dark:border-slate-800 h-full flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">{selectedCollaborator.name}</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">{selectedCollaborator.department}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 mt-4">
                    <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center gap-3">
                      <div className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 p-2 rounded-lg"><BuildingOfficeIcon className="w-4 h-4" /></div>
                      <div>
                        <p className="text-lg font-black text-slate-900 dark:text-white">{selectedCollaboratorStats.onsiteDays}d</p>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Presencial</p>
                      </div>
                    </div>
                    <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center gap-3">
                      <div className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 p-2 rounded-lg"><HomeIcon className="w-4 h-4" /></div>
                      <div>
                        <p className="text-lg font-black text-slate-900 dark:text-white">{selectedCollaboratorStats.remoteDays}d</p>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Home Office</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800">
                  <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    <span>Equilíbrio de Trabalho</span>
                    <span className="text-blue-600 dark:text-blue-400 font-extrabold">{selectedCollaboratorStats.onsitePercentage.toFixed(0)}% Presencial • {selectedCollaboratorStats.remotePercentage.toFixed(0)}% Remoto</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-3 flex overflow-hidden">
                    <div className="bg-blue-600 h-3 transition-all duration-300" style={{ width: `${selectedCollaboratorStats.onsitePercentage}%` }} />
                    <div className="bg-emerald-500 h-3 transition-all duration-300" style={{ width: `${selectedCollaboratorStats.remotePercentage}%` }} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full min-h-[160px] bg-slate-50/50 dark:bg-slate-850/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center p-4">
                <svg className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Selecione um colaborador ao lado</p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">Visualize a proporção entre dias presenciais e remotos</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <SchedulePeopleModal
        isOpen={isPeopleModalOpen}
        onClose={() => setIsPeopleModalOpen(false)}
        collaborators={collaborators}
        displayedWeekdays={displayedWeekdays}
        scheduleStatusOptions={scheduleStatusOptions}
        initialCategory={modalCategory}
        initialDay={modalDay}
      />
    </div>
  );
};

export default Dashboard;
