import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { SaveIcon, SendIcon, PdfIcon, UserPlusIcon, SpinnerIcon, ChartBarIcon, HistoryIcon, SparkleIcon, UploadIcon, UserCheckIcon, WandIcon, ClipboardCopyIcon, DocumentReportIcon, CalendarIcon, CloseIcon } from './Icons';
import { Department, Holiday } from '../types';

interface ControlBarProps {
  onAddCollaborator: () => void;
  onSave: () => void;
  onPublish: () => void;
  onGeneratePdf: () => void;
  onToggleDashboard: () => void;
  onOpenHistory: () => void;
  onGenerateWithAI: () => void;
  onGenerateRandom: () => void;
  onOpenPdfImport: () => void;
  onCopyLastWeek: () => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  isDashboardVisible: boolean;
  isLoading: string | null;
  canEditSchedule: boolean;
  canGenerateWithAI: boolean;
  weekStartDate: string;
  onWeekStartDateChange: (date: string) => void;
  weekEndDate: string;
  departments: Department[];
  selectedDepartment: string;
  onDepartmentChange: (department: string) => void;
  isDepartmentSelectorDisabled?: boolean;
  canPublish: boolean;
  canRequestApproval: boolean;
  onRequestApproval: () => void;
  canReadReports: boolean;
  onOpenReports: () => void;
  isPublicMode?: boolean;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
  yearHolidays?: Holiday[];
  weekHolidays?: Holiday[];
  onOpenVacationSchedule?: () => void;
  activeWeekVacationsCount?: number;
  isCurrentWeekPublished?: boolean;
  postPublishChangeReason?: string;
  onPostPublishChangeReasonChange?: (val: string) => void;
}

const ControlBar: React.FC<ControlBarProps> = ({ 
  onAddCollaborator, 
  onSave, 
  onPublish, 
  onGeneratePdf, 
  onToggleDashboard,
  onOpenHistory,
  onGenerateWithAI,
  onGenerateRandom,
  onOpenPdfImport,
  onCopyLastWeek,
  onPrevWeek,
  onNextWeek,
  isDashboardVisible,
  isLoading,
  canEditSchedule,
  canGenerateWithAI,
  weekStartDate,
  onWeekStartDateChange,
  weekEndDate,
  departments,
  selectedDepartment,
  onDepartmentChange,
  isDepartmentSelectorDisabled = false,
  canPublish,
  canRequestApproval,
  onRequestApproval,
  canReadReports,
  onOpenReports,
  isPublicMode = false,
  isDarkMode,
  onToggleDarkMode,
  yearHolidays = [],
  weekHolidays = [],
  onOpenVacationSchedule,
  activeWeekVacationsCount = 0,
  isCurrentWeekPublished = false,
  postPublishChangeReason = '',
  onPostPublishChangeReasonChange,
}) => {
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date(weekStartDate + 'T00:00:00'));
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number; width: number }>({ top: 140, left: 16, width: 320 });
  const calendarButtonRef = useRef<HTMLButtonElement | null>(null);
  const calendarPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCalendarMonth(new Date(weekStartDate + 'T00:00:00'));
  }, [weekStartDate]);

  useEffect(() => {
    if (!isCalendarOpen) return;

    const updatePosition = () => {
      const btn = calendarButtonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const margin = 12;
      const popoverWidth = Math.min(324, window.innerWidth - margin * 2);
      const estimatedHeight = 420;
      const left = Math.min(Math.max(margin, rect.left), window.innerWidth - popoverWidth - margin);
      const fitsBelow = rect.bottom + 8 + estimatedHeight <= window.innerHeight - margin;
      const top = fitsBelow
        ? rect.bottom + 8
        : Math.max(margin, window.innerHeight - estimatedHeight - margin);
      setPopoverCoords({ top, left, width: popoverWidth });
    };

    updatePosition();

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (calendarPopoverRef.current?.contains(target)) return;
      if (calendarButtonRef.current?.contains(target)) return;
      setIsCalendarOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCalendarOpen(false);
    };

    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCalendarOpen]);

  const holidayDates = useMemo(() => {
    return yearHolidays
      .filter(h => Boolean(h.active))
      .map(h => new Date(h.holiday_date + 'T00:00:00'));
  }, [yearHolidays]);

  const monthHolidays = useMemo(() => {
    const m = calendarMonth.getMonth() + 1;
    const y = calendarMonth.getFullYear();
    const prefix = `${y}-${String(m).padStart(2, '0')}`;
    return yearHolidays.filter(h => Boolean(h.active) && h.holiday_date.startsWith(prefix));
  }, [yearHolidays, calendarMonth]);

  const SidebarButton = ({ onClick, disabled, loading, icon, text, loadingText, title, variant = 'default', badge }: any) => {
    let styleClass = 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white border-transparent';
    
    if (variant === 'primary') {
      styleClass = 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-500/20 font-semibold';
    } else if (variant === 'ai') {
      styleClass = 'bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/60 dark:to-purple-950/60 text-indigo-700 dark:text-indigo-300 hover:from-indigo-100 hover:to-purple-100 dark:hover:from-indigo-900/80 dark:hover:to-purple-900/80 border border-indigo-100/80 dark:border-indigo-800/60 font-medium';
    } else if (variant === 'success') {
      styleClass = 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/60 dark:border-emerald-800/60 font-medium';
    }

    return (
      <button 
        onClick={onClick} 
        disabled={disabled}
        className={`flex items-center gap-2.5 w-full text-left text-xs font-semibold py-2 px-3 rounded-xl transition-all duration-150 border ${
          disabled 
            ? 'text-slate-400 dark:text-slate-600 bg-transparent border-transparent opacity-60 cursor-not-allowed' 
            : styleClass
        }`}
        title={title}
      >
        {loading ? <SpinnerIcon className="w-4 h-4 flex-shrink-0" /> : <div className="w-4 h-4 flex-shrink-0 flex items-center justify-center">{icon}</div>}
        <span className="flex-grow truncate">{loading ? loadingText : text}</span>
        {badge && (
          <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-white/60 dark:bg-slate-800 text-current border border-current/20">
            {badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="h-full flex-shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200/90 dark:border-slate-800 flex flex-col w-full relative overflow-visible shadow-[1px_0_4px_rgba(0,0,0,0.02)]">
      <div className="flex-grow overflow-y-auto p-4 space-y-5 custom-scrollbar overflow-x-visible">
        
        {/* Section 1: Filters & Time Navigation */}
        <div className="bg-slate-50/80 dark:bg-slate-850/80 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-800 space-y-3.5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="setor" className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Setor Operacional</label>
              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-400">{departments.length} disponível(is)</span>
            </div>
            <div className="relative">
              <select 
                id="setor" 
                value={selectedDepartment} 
                onChange={e => onDepartmentChange(e.target.value)}
                disabled={isDepartmentSelectorDisabled}
                className="w-full pl-3 pr-8 py-2 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold disabled:bg-slate-100 dark:disabled:bg-slate-850 disabled:text-slate-400 transition outline-none appearance-none cursor-pointer"
              >
                {departments.length > 1 && <option value="TODOS">TODOS OS MEUS SETORES</option>}
                {departments.map(dept => (
                    <option key={dept.id} value={dept.name}>{dept.name}</option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
              </div>
            </div>
          </div>
          
          <div className="space-y-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-750">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Semana da Escala</label>
                <button 
                  onClick={() => onWeekStartDateChange(new Date().toISOString().split('T')[0])} 
                  className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 transition" 
                  title="Ir para a data de hoje"
                >
                  Hoje
                </button>
              </div>

              <div className="relative flex items-center space-x-1">
                  <button 
                    onClick={onPrevWeek} 
                    className="p-1.5 hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs transition" 
                    title="Semana Anterior"
                  >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" /></svg>
                  </button>

                  <div className="relative flex-grow">
                      <button 
                          ref={calendarButtonRef}
                          type="button"
                          onClick={() => {
                            if (!isCalendarOpen) {
                              setCalendarMonth(new Date(weekStartDate + 'T00:00:00'));
                            }
                            setIsCalendarOpen(prev => !prev);
                          }} 
                          className="w-full text-left px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xs bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between hover:border-slate-300 dark:hover:border-slate-600 transition"
                          aria-expanded={isCalendarOpen}
                          aria-haspopup="dialog"
                      >
                          <span className="truncate">{format(new Date(weekStartDate + 'T00:00:00'), "dd 'de' MMM 'de' yyyy", { locale: ptBR })}</span>
                          <CalendarIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 flex-shrink-0 ml-1" />
                      </button>
                  </div>

                  <button 
                    onClick={onNextWeek} 
                    className="p-1.5 hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs transition" 
                    title="Próxima Semana"
                  >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" /></svg>
                  </button>
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-400 text-center font-medium">Período até {new Date(weekEndDate).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}</p>
              {weekHolidays.length > 0 && (
                <div className="mt-1 px-2.5 py-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 text-[11px] text-purple-900 dark:text-purple-200 font-medium">
                  {weekHolidays.length === 1
                    ? `Feriado na semana: ${weekHolidays[0].holiday_date.slice(8, 10)}/${weekHolidays[0].holiday_date.slice(5, 7)} (${weekHolidays[0].name})`
                    : `${weekHolidays.length} feriados nesta semana`}
                </div>
              )}
          </div>
        </div>

        {/* Section 2: Main Actions */}
        {!isPublicMode && (
          <div className="space-y-1">
            <h3 className="px-2 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest mb-1.5">Ações Rápidas</h3>
            <SidebarButton
              onClick={onAddCollaborator}
              disabled={!!isLoading || !canEditSchedule}
              icon={<UserPlusIcon />}
              text="Adicionar Colaborador"
            />
            <SidebarButton
              onClick={onGenerateRandom}
              disabled={!!isLoading || !canEditSchedule}
              icon={<WandIcon />}
              text="Preencher Aleatório"
            />
            <SidebarButton
              onClick={onGenerateWithAI}
              disabled={!!isLoading || !canGenerateWithAI}
              loading={isLoading === 'gemini'}
              icon={<SparkleIcon />}
              text="Gerar com IA"
              variant="ai"
              badge="Gemini"
              loadingText="Processando..."
            />
            <SidebarButton
              onClick={onOpenPdfImport}
              disabled={!!isLoading || !canEditSchedule}
              icon={<UploadIcon />}
              text="Importar de PDF"
            />
            <SidebarButton
              onClick={onCopyLastWeek}
              disabled={!!isLoading || !canEditSchedule}
              loading={isLoading === 'copy'}
              icon={<ClipboardCopyIcon />}
              text="Copiar da Semana Anterior"
              loadingText="Copiando..."
            />
            {onOpenVacationSchedule && (
              <SidebarButton
                onClick={onOpenVacationSchedule}
                disabled={!!isLoading || !canEditSchedule}
                icon={<CalendarIcon className="w-4 h-4" />}
                text="Programar Férias"
                badge={activeWeekVacationsCount > 0 ? String(activeWeekVacationsCount) : undefined}
                title="Agendar férias ou afastamentos para preenchimento automático nas semanas"
              />
            )}
          </div>
        )}

        {/* Section 3: Save & Publish */}
        <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800">
           <h3 className="px-2 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest mb-1.5">{isPublicMode ? 'Documentos' : 'Publicação & Fluxo'}</h3>
           {!isPublicMode && (
             <>
               <SidebarButton
                  onClick={onSave}
                  disabled={!!isLoading || !canEditSchedule}
                  loading={isLoading === 'save'}
                  icon={<SaveIcon />}
                  text="Salvar Rascunho"
                  loadingText="Salvando..."
                  title="Salva as alterações desta semana específica."
                />
                {isCurrentWeekPublished && canEditSchedule && onPostPublishChangeReasonChange && (
                  <div className="px-1 pt-0.5 pb-1">
                    <input
                      type="text"
                      value={postPublishChangeReason}
                      onChange={e => onPostPublishChangeReasonChange(e.target.value)}
                      maxLength={250}
                      placeholder="Motivo da alteração pós-publicação (opcional)"
                      title="Semana já publicada: informe opcionalmente o motivo caso esteja ajustando a escala."
                      className="w-full px-2.5 py-1.5 text-[11px] bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg text-slate-800 dark:text-slate-100 placeholder-amber-700/70 dark:placeholder-amber-300/60 focus:outline-none focus:ring-1 focus:ring-amber-400"
                    />
                  </div>
                )}
                {canRequestApproval && !canPublish && (
                  <SidebarButton
                    onClick={onRequestApproval}
                    disabled={!!isLoading || !canEditSchedule}
                    loading={isLoading === 'approval'}
                    icon={<UserCheckIcon />}
                    text="Solicitar Aprovação"
                    variant="success"
                    loadingText="Enviando..."
                  />
                )}
                {canPublish && (
                  <SidebarButton
                    onClick={onPublish}
                    disabled={!!isLoading}
                    loading={isLoading === 'publish'}
                    icon={<SendIcon />}
                    text="Publicar Oficial"
                    variant="primary"
                    loadingText="Publicando..."
                  />
                )}
             </>
           )}
             <SidebarButton
              onClick={onGeneratePdf}
              disabled={!!isLoading}
              loading={isLoading === 'pdf'}
              icon={<PdfIcon />}
              text="Exportar Relatório PDF"
              loadingText="Gerando..."
            />
        </div>
        
        {/* Section 4: Views */}
        {!isPublicMode && (
          <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800">
            <h3 className="px-2 text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest mb-1.5">Painéis & Histórico</h3>
             <SidebarButton
                onClick={onToggleDashboard}
                disabled={!!isLoading}
                icon={<ChartBarIcon />}
                text={isDashboardVisible ? "Ocultar Dashboard" : "Exibir Dashboard"}
                badge={isDashboardVisible ? "Ativo" : undefined}
              />
               <SidebarButton
                  onClick={onOpenHistory}
                  disabled={!!isLoading}
                  icon={<HistoryIcon />}
                  text="Histórico de Versões"
                />
              {canReadReports && (
                <SidebarButton
                  onClick={onOpenReports}
                  disabled={!!isLoading}
                  icon={<DocumentReportIcon />}
                  text="Relatórios Analíticos"
                />
              )}
          </div>
        )}

        {isPublicMode && (
          <div className="mt-auto p-3.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 rounded-2xl">
             <div className="flex items-center space-x-2">
               <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
               <p className="text-xs text-blue-900 dark:text-blue-200 font-bold">Modo Consulta Pública</p>
             </div>
             <p className="text-[11px] text-blue-700 dark:text-blue-300 mt-1 leading-relaxed">Você está visualizando a escala oficial homologada pelo setor.</p>
          </div>
        )}
      </div>

      {/* Calendar Popover - Rendered in Portal so it is never clipped and always dismissible */}
      {isCalendarOpen && typeof document !== 'undefined' && createPortal(
          <div
            ref={calendarPopoverRef}
            role="dialog"
            aria-label="Selecionar data da escala"
            style={{
              position: 'fixed',
              top: popoverCoords.top,
              left: popoverCoords.left,
              width: popoverCoords.width,
              zIndex: 9999,
            }}
            className="rdp-calendar-popover bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3.5 max-h-[calc(100vh-24px)] overflow-y-auto animate-scale-in"
          >
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <CalendarIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Selecionar Semana
                </span>
                <button
                  type="button"
                  onClick={() => setIsCalendarOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="Fechar calendário"
                  aria-label="Fechar calendário"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
              <DayPicker
                  mode="single"
                  selected={new Date(weekStartDate + 'T00:00:00')}
                  month={calendarMonth}
                  onMonthChange={setCalendarMonth}
                  modifiers={{ holiday: holidayDates }}
                  modifiersClassNames={{ holiday: 'rdp-holiday-day' }}
                  onSelect={(date) => {
                      if (date) {
                          const adjustedDate = new Date(date.getTime() + date.getTimezoneOffset() * 60000);
                          onWeekStartDateChange(adjustedDate.toISOString().split('T')[0]);
                      }
                      setIsCalendarOpen(false);
                  }}
                  locale={ptBR}
                  showOutsideDays
                  fixedWeeks
                  className="m-0"
              />
              {monthHolidays.length > 0 && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1 max-h-24 overflow-y-auto">
                  <p className="text-[10px] font-bold text-purple-700 dark:text-purple-300 uppercase">Feriados neste mês:</p>
                  {monthHolidays.map(h => (
                    <div key={h.id} className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                      <span className="truncate"><strong className="font-mono">{h.holiday_date.slice(8, 10)}/{h.holiday_date.slice(5, 7)}</strong> · {h.name}</span>
                      <span className="text-[10px] text-purple-600 dark:text-purple-400 shrink-0">{h.scope}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      onWeekStartDateChange(new Date().toISOString().split('T')[0]);
                      setIsCalendarOpen(false);
                    }}
                    className="px-2.5 py-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition"
                  >
                    Ir para Hoje
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCalendarOpen(false)}
                    className="px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition"
                  >
                    Fechar
                  </button>
              </div>
          </div>,
          document.body
      )}
    </aside>
  );
};

export default ControlBar;

