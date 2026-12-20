
// File: App.tsx

import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import Header from './components/Header';
import ControlBar from './components/ControlBar';
import ScheduleTable from './components/ScheduleTable';
import Footer from './components/Footer';
import PublishModal from './components/PublishModal';
import SettingsModal from './components/SettingsModal';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import UserEditModal from './components/UserEditModal';
import AuditLogModal from './components/AuditLogModal';
import CommentModal from './components/CommentModal';
import HistoryModal from './components/HistoryModal';
import ManualModal from './components/ManualModal';
import GeminiModal from './components/GeminiModal';
import ProofPdfList from './components/ProofPdfList';
import PdfImportModal from './components/PdfImportModal';
import ApprovalRequestModal from './components/ApprovalRequestModal';
import ReportsModal from './components/ReportsModal';
import ChangePasswordModal from './components/ChangePasswordModal';
import BulkActionsBar from './components/BulkActionsBar';
import TotvsAlertBanner from './components/TotvsAlertBanner';
import PublicScheduleSummary from './components/PublicScheduleSummary';
import VacationScheduleModal from './components/VacationScheduleModal';
import { Collaborator, User, AppSettings, DayOfWeek, Permission, AuditLog, ScheduleStatusOption, ScheduleVersion, ScheduleVersionData, Department, ServerBackupFile, DailySchedule, TotvsStatusInfo, Holiday, CollaboratorVacation } from './types';
import { CloseIcon } from './components/Icons';
import { WEEKDAYS } from './constants';

declare global {
  interface Window {
    jspdf: any;
    html2canvas: any;
  }
}

const API_BASE_URL = '/api';

const getMondayOfDate = (d: Date) => {
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  return monday.toISOString().split('T')[0];
};

const addDays = (dateStr: string, days: number) => {
  const result = new Date(dateStr);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().split('T')[0];
};

const getInitialWeekStartDate = () => {
  const today = new Date();
  const dayOfWeek = today.getDay(); // 0 = Domingo, 1 = Segunda, ..., 5 = Sexta, 6 = Sábado
  const thisMondayStr = getMondayOfDate(today);
  
  // Se for Sexta (5), Sábado (6) ou Domingo (0), pula para a próxima semana automaticamente
  if (dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0) {
    return addDays(thisMondayStr, 7);
  }
  return thisMondayStr;
};

const useApp = () => {
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [isLoading, setIsLoading] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isDashboardVisible, setIsDashboardVisible] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isPublicMode, setIsPublicMode] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);
  const [isAppLoading, setIsAppLoading] = useState(true);
  const [users, setUsers] = useState<User[]>([]);
  const [editingUser, setEditingUser] = useState<User | 'new' | { copyFrom: User } | null>(null);
  const [isUserEditModalOpen, setIsUserEditModalOpen] = useState(false);
  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);
  
  const [weekStartDate, setWeekStartDate] = useState(getInitialWeekStartDate());
  const weekEndDate = useMemo(() => addDays(weekStartDate, 6), [weekStartDate]);

  const [isAuditLogModalOpen, setIsAuditLogModalOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [scheduleStatusOptions, setScheduleStatusOptions] = useState<ScheduleStatusOption[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDepartment, setSelectedDepartment] = useState('TODOS');
  const [selectedCollaboratorIds, setSelectedCollaboratorIds] = useState<Set<number>>(new Set());
  const [commentModalState, setCommentModalState] = useState<{ isOpen: boolean; collaboratorId: number | null; day: DayOfWeek | null; }>({ isOpen: false, collaboratorId: null, day: null });
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [scheduleVersions, setScheduleVersions] = useState<ScheduleVersion[]>([]);
  const [isGeminiModalOpen, setIsGeminiModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isReportsModalOpen, setIsReportsModalOpen] = useState(false);
  const [isApprovalRequestModalOpen, setIsApprovalRequestModalOpen] = useState(false);
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [serverBackups, setServerBackups] = useState<ServerBackupFile[]>([]);
  const [totvsStatus, setTotvsStatus] = useState<TotvsStatusInfo | null>(null);
  const [weekHolidays, setWeekHolidays] = useState<Holiday[]>([]);
  const [yearHolidays, setYearHolidays] = useState<Holiday[]>([]);
  const [weekVacations, setWeekVacations] = useState<CollaboratorVacation[]>([]);
  const [isVacationModalOpen, setIsVacationModalOpen] = useState(false);
  const [vacationPreselectCollabId, setVacationPreselectCollabId] = useState<number | null>(null);
  const [publishedDepartmentsForWeek, setPublishedDepartmentsForWeek] = useState<string[]>([]);
  const [postPublishChangeReason, setPostPublishChangeReason] = useState('');

  const showNotification = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  const [isBrowserOnline, setIsBrowserOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const isNetworkAlertUiEnabled =
    appSettings?.system_recovery_network_email_enabled === 1 ||
    appSettings?.system_recovery_network_email_enabled === true ||
    (appSettings?.system_recovery_network_email_enabled as any) === '1';

  useEffect(() => {
    const handleOnline = () => {
      setIsBrowserOnline(true);
      if (isNetworkAlertUiEnabled) {
        showNotification('Conexão de rede restabelecida! O sistema está online.', 'success');
      }
    };
    const handleOffline = () => {
      setIsBrowserOnline(false);
      if (isNetworkAlertUiEnabled) {
        showNotification('Atenção: Queda de conexão de rede ou internet detectada. Você está offline.', 'error');
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showNotification, isNetworkAlertUiEnabled]);

  const apiFetch = useCallback(async (endpoint: string, options: RequestInit = {}) => {
    const token = localStorage.getItem('authToken');
    const headers = new Headers(options.headers || {});
    if (!(options.body instanceof FormData)) headers.append('Content-Type', 'application/json');
    if (token) headers.append('Authorization', `Bearer ${token}`);
    
    const response = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers });
    
    if (response.status === 401 && endpoint !== '/auth/login') { 
        localStorage.removeItem('authToken'); 
        setCurrentUser(null); 
        throw new Error('Sessão expirada. Faça login novamente.'); 
    }
    if (!response.ok) { 
        let errorMessage = 'Erro no servidor.';
        try {
            const errorData = await response.json();
            errorMessage = errorData.message || errorMessage;
        } catch (e) {}
        throw new Error(errorMessage); 
    }
    
    if (response.status === 204) return null;
    
    try {
        return await response.json();
    } catch (e) {
        return null;
    }
  }, []);

  const handleSaveStatus = async (status: Omit<ScheduleStatusOption, 'id'> & { id?: number }) => {
    setIsLoading('save-status');
    try {
        if (status.id) {
            await apiFetch(`/statuses/${status.id}`, { method: 'PUT', body: JSON.stringify(status) });
            setScheduleStatusOptions(prev => prev.map(s => s.id === status.id ? { ...s, ...status } : s));
            showNotification('Status atualizado com sucesso.');
        } else {
            const newStatus = await apiFetch('/statuses', { method: 'POST', body: JSON.stringify(status) });
            setScheduleStatusOptions(prev => [...prev, newStatus]);
            showNotification('Novo status adicionado.');
        }
    } catch (e: any) {
        showNotification(e.message, 'error');
    } finally {
        setIsLoading(null);
    }
  };

  const handleDeleteStatus = async (statusId: number) => {
    if (!window.confirm('Tem certeza que deseja excluir este status? Colaboradores que o utilizam serão resetados para "--".')) return;
    setIsLoading('delete-status');
    try {
        await apiFetch(`/statuses/${statusId}`, { method: 'DELETE' });
        setScheduleStatusOptions(prev => prev.filter(s => s.id !== statusId));
        showNotification('Status removido.');
    } catch (e: any) {
        showNotification(e.message, 'error');
    } finally {
        setIsLoading(null);
    }
  };

  const filteredCollaborators = useMemo(() => {
    let filtered = collaborators;
    if (selectedDepartment !== 'TODOS') filtered = filtered.filter(c => c.department === selectedDepartment);
    if (searchTerm) { const term = searchTerm.toLowerCase(); filtered = filtered.filter(c => c.name.toLowerCase().includes(term)); }
    return filtered;
  }, [collaborators, selectedDepartment, searchTerm]);

  const isViewEditable = useMemo(() => {
    if (isPublicMode || !currentUser) return false;
    if (currentUser.isSuperAdmin || currentUser.is_super_admin) return true;
    
    const perms = new Set(currentUser.permissions);
    if (perms.has('schedule:edit:all')) return true;
    
    const userDept = currentUser.department?.trim().toUpperCase();
    const selDept = selectedDepartment?.trim().toUpperCase();
    const managedDepts = (currentUser.managed_departments || []).map((d: string) => d.trim().toUpperCase());
    
    if (perms.has('schedule:edit:own')) {
        // Se selecionou um setor específico, verifica se é o dele ou um dos gerenciados
        if (selDept !== 'TODOS') {
            return selDept === userDept || managedDepts.includes(selDept);
        }
        // Se selecionou TODOS, permitimos editar se ele tiver permissão 'own' 
        // (o filtro de colaboradores já garante que ele só veja o que pode no backend)
        return true;
    }
    return false;
  }, [currentUser, selectedDepartment, isPublicMode]);

  const displayedWeekdays = useMemo(() => {
    const activeDays = new Set((appSettings?.activeWeekdays || 'seg,ter,qua,qui,sex').split(','));
    return WEEKDAYS.filter(day => activeDays.has(day.key));
  }, [appSettings?.activeWeekdays]);

  const generatePdfInternal = useCallback((collabsToInclude: Collaborator[], filename: string) => {
    if (!window.jspdf) {
        showNotification('Biblioteca PDF não carregada. Tente recarregar a página.', 'error');
        return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('l', 'mm', 'a4');
    const activeDays = (appSettings?.activeWeekdays || 'seg,ter,qua,qui,sex').split(',');
    const headers = ['Colaborador', 'Setor', ...WEEKDAYS.filter(d => activeDays.includes(d.key)).map(d => d.label)];
    const comments: string[] = [];
    let commentCounter = 1;

    const tableData = collabsToInclude.map(c => {
        const row = [c.name, c.department];
        WEEKDAYS.filter(d => activeDays.includes(d.key)).forEach(d => {
            const status = c.schedule[d.key as keyof DailySchedule] || '--';
            const comment = c.schedule[`${d.key}_comment` as keyof DailySchedule];
            if (comment) {
                row.push(`${status} (${commentCounter})`);
                comments.push(`${commentCounter}. ${c.name} (${d.label}): ${comment}`);
                commentCounter++;
            } else {
                row.push(status);
            }
        });
        return row;
    });

    doc.setFontSize(18);
    doc.text(`Escala de Trabalho - ${selectedDepartment}`, 14, 15);
    doc.setFontSize(12);
    doc.text(`Período: ${new Date(weekStartDate).toLocaleDateString('pt-BR', {timeZone: 'UTC'})} a ${new Date(weekEndDate).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}`, 14, 22);
    
    (doc as any).autoTable({ 
        head: [headers], 
        body: tableData, 
        startY: 28, 
        theme: 'grid', 
        headStyles: { fillColor: [0, 51, 102], fontSize: 10 }, 
        styles: { fontSize: 10, cellPadding: 2 } 
    });

    // Adiciona Legenda de Status
    const finalY = (doc as any).lastAutoTable.finalY || 28;
    const legendStartY = finalY + 12;
    
    // Verifica se precisa de nova página para a legenda
    const pageHeight = doc.internal.pageSize.height;
    if (legendStartY > pageHeight - 50) {
        doc.addPage();
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('Legenda de Status:', 14, 20);
        
        const legendBody = [];
        const filteredOptions = scheduleStatusOptions.filter(opt => opt.name !== '--');
        for (let i = 0; i < filteredOptions.length; i += 2) {
            const row = [];
            for (let j = 0; j < 2; j++) {
                const opt = filteredOptions[i + j];
                if (opt) {
                    row.push(opt.name);
                    row.push(opt.description || '');
                } else {
                    row.push('');
                    row.push('');
                }
            }
            legendBody.push(row);
        }

        (doc as any).autoTable({
            startY: 25,
            head: [['Status', 'Descrição', 'Status', 'Descrição']],
            body: legendBody,
            theme: 'grid',
            styles: { fontSize: 9, cellPadding: 2 },
            headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold', fontSize: 9 },
            margin: { left: 14 }
        });
    } else {
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text('Legenda de Status:', 14, legendStartY);
        
        const legendBody = [];
        const filteredOptions = scheduleStatusOptions.filter(opt => opt.name !== '--');
        for (let i = 0; i < filteredOptions.length; i += 2) {
            const row = [];
            for (let j = 0; j < 2; j++) {
                const opt = filteredOptions[i + j];
                if (opt) {
                    row.push(opt.name);
                    row.push(opt.description || '');
                } else {
                    row.push('');
                    row.push('');
                }
            }
            legendBody.push(row);
        }

        (doc as any).autoTable({
            startY: legendStartY + 5,
            head: [['Status', 'Descrição', 'Status', 'Descrição']],
            body: legendBody,
            theme: 'grid',
            styles: { fontSize: 9, cellPadding: 2 },
            headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold', fontSize: 9 },
            margin: { left: 14 }
        });
    }

    if (comments.length > 0) {
        const finalY = (doc as any).lastAutoTable.finalY || doc.internal.pageSize.height - 20;
        doc.addPage();
        doc.setFontSize(14);
        doc.text('Observações:', 14, 20);
        doc.setFontSize(11);
        doc.text(comments.join('\n'), 14, 28);
    }

    doc.save(`${filename}.pdf`);
  }, [appSettings, weekStartDate, weekEndDate, selectedDepartment, showNotification]);

  const handleGeneratePdf = useCallback(() => {
    setIsLoading('pdf');
    try {
        if (appSettings?.pdfExportMode === 'individual') {
            filteredCollaborators.forEach(c => generatePdfInternal([c], `Escala_${c.name.replace(/\s+/g, '_')}`));
        } else {
            generatePdfInternal(filteredCollaborators, `Escala_Completa_${weekStartDate}`);
        }
        showNotification('PDF gerado com sucesso!');
    } catch (e: any) { showNotification('Erro ao gerar PDF', 'error'); } finally { setIsLoading(null); }
  }, [filteredCollaborators, appSettings, weekStartDate, generatePdfInternal, showNotification]);

  const handleGenerateIndividualPdf = useCallback((id: number) => {
    const target = collaborators.find(c => c.id === id);
    if (target) {
        generatePdfInternal([target], `Escala_${target.name.replace(/\s+/g, '_')}`);
        showNotification(`PDF de ${target.name} gerado!`);
    }
  }, [collaborators, generatePdfInternal, showNotification]);

  const checkTotvsStatus = useCallback(async () => {
    try {
      const status = await apiFetch('/totvs/status');
      setTotvsStatus(status);
    } catch (e) {
      setTotvsStatus(null);
    }
  }, [apiFetch]);

  const normalizeToIsoDate = (val?: unknown): string | null => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const ptBrMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (ptBrMatch) return `${ptBrMatch[3]}-${ptBrMatch[2]}-${ptBrMatch[1]}`;
    return null;
  };

  const formatPtBrDate = (isoDate: string): string => {
    if (!isoDate) return '';
    const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : isoDate;
  };

  const applyHolidaysToSchedule = useCallback((
    schedule: DailySchedule,
    targetWeekStart: string,
    holidays: Holiday[],
    settingsObj?: AppSettings | null,
    vacations?: CollaboratorVacation[],
    collaboratorId?: number
  ): DailySchedule => {
    const autoFillEnabled =
      settingsObj?.auto_fill_holidays !== false &&
      settingsObj?.auto_fill_holidays !== 0 &&
      (settingsObj as any)?.auto_fill_holidays !== '0';

    if (!targetWeekStart || !Array.isArray(holidays) || holidays.length === 0) {
      return schedule;
    }

    const isoStart = normalizeToIsoDate(targetWeekStart);
    if (!isoStart) return schedule;

    const startUtc = new Date(`${isoStart}T00:00:00Z`);
    if (isNaN(startUtc.getTime())) return schedule;

    const fallbackStatus = settingsObj?.holiday_default_status?.trim() || 'FERIADO';
    const nextSchedule: DailySchedule = { ...schedule };
    const collabVacations = (vacations || []).filter(
      v => v && (!collaboratorId || v.collaborator_id === collaboratorId) && v.active !== 0 && v.active !== false
    );

    WEEKDAYS.forEach((d, idx) => {
      const dayDate = new Date(startUtc);
      dayDate.setUTCDate(startUtc.getUTCDate() + idx);
      const iso = dayDate.toISOString().split('T')[0];
      const matches = holidays.filter(
        h => (h.holiday_date || '').split('T')[0] === iso && h.active !== false && h.active !== 0
      );
      if (matches.length === 0) return;

      const holiday = matches.find(h => h.scope === 'NACIONAL') || matches[0];
      const targetHolidayStatus = holiday.default_status?.trim() || fallbackStatus;
      const currentVal = (nextSchedule[d.key] || '').trim();
      const currentUpper = currentVal.toUpperCase();
      const hasActiveVacOnDay = collabVacations.some(v => iso >= v.start_date && iso <= v.end_date);
      const isVacationCell =
        currentUpper === 'FÉRIAS' ||
        currentUpper === 'FERIAS' ||
        (hasActiveVacOnDay && collabVacations.some(v => (v.status_name || 'FÉRIAS').trim().toUpperCase() === currentUpper));

      if ((!currentVal || currentVal === '--') && autoFillEnabled) {
        nextSchedule[d.key] = targetHolidayStatus;
        const commentKey = `${d.key}_comment` as keyof DailySchedule;
        if (!((nextSchedule[commentKey] as string) || '').trim()) {
          nextSchedule[commentKey] = `${holiday.name} (${holiday.scope})`;
        }
      } else if (isVacationCell && hasActiveVacOnDay) {
        nextSchedule[d.key] = targetHolidayStatus;
        const commentKey = `${d.key}_comment` as keyof DailySchedule;
        const currentComment = ((nextSchedule[commentKey] as string) || '').trim();
        if (!currentComment || currentComment.includes('programad')) {
          nextSchedule[commentKey] = `${holiday.name} (${holiday.scope})`;
        }
      }
    });

    return nextSchedule;
  }, []);

  const loadInitialData = useCallback(async (dateToLoad?: string) => {
    const targetDate = normalizeToIsoDate(dateToLoad) || weekStartDate;
    setIsAppLoading(true);
    try {
      const data = await apiFetch(`/data/initial?weekStartDate=${targetDate}`);
      if (!data || !data.user) throw new Error('Dados inválidos recebidos do servidor.');
      const user = { 
          ...data.user, 
          isSuperAdmin: data.user.isSuperAdmin || data.user.is_super_admin || (data.user.permissions || []).includes('system:backup') 
      };
      setCurrentUser(user);
      setIsPublicMode(false);
      const loadedSettings = data.settings || {};
      const loadedWeekHolidays = Array.isArray(data.weekHolidays) ? data.weekHolidays : [];
      const loadedWeekVacations = Array.isArray(data.weekVacations) ? data.weekVacations : [];
      const loadedCollaborators = (Array.isArray(data.collaborators) ? data.collaborators : []).map((c: Collaborator) => ({
        ...c,
        schedule: applyHolidaysToSchedule(c.schedule, targetDate, loadedWeekHolidays, loadedSettings, loadedWeekVacations, c.id)
      }));
      setCollaborators(loadedCollaborators);
      setAppSettings(loadedSettings);
      setScheduleStatusOptions(Array.isArray(data.statuses) ? data.statuses : []);
      setDepartments(Array.isArray(data.departments) ? data.departments : []);
      setWeekHolidays(loadedWeekHolidays);
      setWeekVacations(loadedWeekVacations);
      setPublishedDepartmentsForWeek(Array.isArray(data.publishedDepartmentsForWeek) ? data.publishedDepartmentsForWeek : []);
      setPostPublishChangeReason('');
      
      // Auto-select department if restricted
      if (user.department && !user.isSuperAdmin && !(user.permissions || []).includes('schedule:edit:all')) {
          setSelectedDepartment(user.department);
      } else if (data.departments && data.departments.length === 1) {
          setSelectedDepartment(data.departments[0].name);
      }

      if ((user.permissions || []).includes('users:manage')) {
          const userData = await apiFetch('/users');
          setUsers(Array.isArray(userData) ? userData : []);
          const permsData = await apiFetch('/permissions');
          setAllPermissions(Array.isArray(permsData) ? permsData : []);
      }

      checkTotvsStatus();
    } catch (error: any) { 
      setCurrentUser(null); 
      showNotification(error.message || 'Erro ao carregar dados', 'error');
    } finally { 
      setIsAppLoading(false); 
    }
  }, [apiFetch, weekStartDate, checkTotvsStatus, showNotification]);

  const loadPublicData = useCallback(async (dateToLoad?: string) => {
    const targetDate = normalizeToIsoDate(dateToLoad) || weekStartDate;
    setIsAppLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/schedule/public?weekStartDate=${targetDate}`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || 'Erro ao carregar dados públicos');
      }
      const loadedSettings = data?.settings || {};
      const loadedWeekHolidays = Array.isArray(data?.weekHolidays) ? data.weekHolidays : [];
      const loadedWeekVacations = Array.isArray(data?.weekVacations) ? data.weekVacations : [];
      const loadedCollaborators = (Array.isArray(data?.collaborators) ? data.collaborators : []).map((c: Collaborator) => ({
        ...c,
        schedule: applyHolidaysToSchedule(c.schedule, targetDate, loadedWeekHolidays, loadedSettings, loadedWeekVacations, c.id)
      }));
      setCollaborators(loadedCollaborators);
      setAppSettings(loadedSettings);
      setScheduleStatusOptions(Array.isArray(data?.statuses) ? data.statuses : []);
      setDepartments(Array.isArray(data?.departments) ? data.departments : []);
      setWeekHolidays(loadedWeekHolidays);
      setWeekVacations(loadedWeekVacations);
      setIsPublicMode(true);
    } catch (error: any) { 
      showNotification(error.message || 'Erro ao carregar visualização pública', 'error'); 
    } finally { 
      setIsAppLoading(false); 
    }
  }, [showNotification, weekStartDate]);

  const currentCalendarYear = useMemo(() => {
    const parsed = Number((weekStartDate || '').split('-')[0]);
    return Number.isFinite(parsed) && parsed > 2000 ? parsed : new Date().getFullYear();
  }, [weekStartDate]);

  const fetchYearHolidays = useCallback(async (yearToLoad?: number) => {
    const targetYear = yearToLoad || currentCalendarYear;
    try {
      const response = await fetch(`${API_BASE_URL}/holidays/public?year=${targetYear}`);
      if (response.ok) {
        const data = await response.json();
        setYearHolidays(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      // Falha silenciosa para não bloquear navegação
    }
  }, [currentCalendarYear]);

  const refreshHolidays = useCallback(async () => {
    await fetchYearHolidays(currentCalendarYear);
    try {
      const response = await fetch(`${API_BASE_URL}/holidays/public?startDate=${weekStartDate}&endDate=${weekEndDate}`);
      if (response.ok) {
        const data = await response.json();
        const freshHolidays = Array.isArray(data) ? data : [];
        setWeekHolidays(freshHolidays);
        setCollaborators(prev =>
          prev.map(c => ({
            ...c,
            schedule: applyHolidaysToSchedule(c.schedule, weekStartDate, freshHolidays, appSettings, weekVacations, c.id)
          }))
        );
      }
    } catch (e) {
      // Falha silenciosa
    }
  }, [fetchYearHolidays, currentCalendarYear, weekStartDate, weekEndDate, applyHolidaysToSchedule, appSettings, weekVacations]);

  useEffect(() => {
    fetchYearHolidays(currentCalendarYear);
  }, [currentCalendarYear, fetchYearHolidays]);

  useEffect(() => {
    const token = localStorage.getItem('authToken');
    if (token && !isPublicMode) loadInitialData(weekStartDate);
    else if (isPublicMode) loadPublicData(weekStartDate);
  }, [weekStartDate, isPublicMode]);

  const handleWeekChange = (direction: 'prev' | 'next') => {
    const current = new Date(weekStartDate);
    current.setUTCDate(current.getUTCDate() + (direction === 'next' ? 7 : -7));
    setWeekStartDate(current.toISOString().split('T')[0]);
  };

  const isCurrentWeekPublished = useMemo(() => {
    if (publishedDepartmentsForWeek.length === 0) return false;
    if (publishedDepartmentsForWeek.includes('TODOS')) return true;
    if (selectedDepartment === 'TODOS') return publishedDepartmentsForWeek.length > 0;
    return publishedDepartmentsForWeek.includes(selectedDepartment);
  }, [publishedDepartmentsForWeek, selectedDepartment]);

  const handleSave = async () => {
    setIsLoading('save');
    try {
        const saveCollaborators = selectedDepartment !== 'TODOS' ? filteredCollaborators : collaborators;
        const saveDepartment = selectedDepartment !== 'TODOS' ? selectedDepartment : currentUser?.department;
        const trimmedReason = postPublishChangeReason.trim();
        await apiFetch('/schedule/save', {
          method: 'POST',
          body: JSON.stringify({
            collaborators: saveCollaborators,
            weekStartDate,
            department: saveDepartment,
            ...(trimmedReason ? { changeReason: trimmedReason } : {})
          })
        });
        if (trimmedReason) setPostPublishChangeReason('');
        showNotification(`Escala de ${formatPtBrDate(weekStartDate)} salva com sucesso!`);
    } catch (e: any) { showNotification(e.message, 'error'); } finally { setIsLoading(null); }
  };

  const handleUpdatePassword = async (passwords: any) => {
    setIsLoading('password-change');
    try {
        await apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify(passwords) });
        showNotification('Senha alterada com sucesso!');
        return true;
    } catch (e: any) { showNotification(e.message, 'error'); return false; } finally { setIsLoading(null); }
  };

  const handleSaveSettings = async (settings: AppSettings) => {
    setIsLoading('save-settings');
    try {
        await apiFetch('/settings/save', { method: 'POST', body: JSON.stringify(settings) });
        setAppSettings(settings);
        showNotification('Configurações salvas!');
        checkTotvsStatus();
    } catch (e: any) { showNotification(e.message, 'error'); } finally { setIsLoading(null); }
  };

  const handlePublish = async (notes: string, ccEmails: string, saveCcEmails: boolean, autoSave: boolean) => {
    setIsLoading('publish');
    try {
        const publishCollaborators = selectedDepartment !== 'TODOS' ? filteredCollaborators : collaborators;
        const publishDepartment = selectedDepartment !== 'TODOS' ? selectedDepartment : currentUser?.department;

        if (autoSave) {
            await apiFetch('/schedule/save', { method: 'POST', body: JSON.stringify({ collaborators: publishCollaborators, weekStartDate }) });
        }
        await apiFetch('/schedule/publish', { method: 'POST', body: JSON.stringify({ collaborators: publishCollaborators, weekStartDate, weekEndDate, notes, ccEmails, saveCcEmails, department: publishDepartment }) });
        if (publishDepartment) {
          setPublishedDepartmentsForWeek(prev => prev.includes(publishDepartment) ? prev : [...prev, publishDepartment]);
        }
        setPostPublishChangeReason('');
        showNotification('Publicado com sucesso!');
        setIsPublishModalOpen(false);
    } catch (e: any) {
        showNotification(e.message, 'error');
    } finally {
        setIsLoading(null);
        // Garante que o modal feche mesmo em caso de erro, se ainda estiver aberto.
        setIsPublishModalOpen(false);
    }
  };

  const handleSendApprovalRequest = async (data: { managerEmail: string; notes: string; ccEmails: string }) => {
    setIsLoading('approval');
    try {
        const publishCollaborators = selectedDepartment !== 'TODOS' ? filteredCollaborators : collaborators;
        const publishDepartment = selectedDepartment !== 'TODOS' ? selectedDepartment : currentUser?.department;

        await apiFetch('/schedule/request-approval', { 
            method: 'POST', 
            body: JSON.stringify({ ...data, collaborators: publishCollaborators, weekStartDate, weekEndDate, department: publishDepartment }) 
        });
        showNotification('Solicitação de aprovação enviada com sucesso!');
        setIsApprovalRequestModalOpen(false);
    } catch (e: any) {
        showNotification(e.message, 'error');
    } finally {
        setIsLoading(null);
    }
  };

  const handleAddCollaborator = async () => {
    if (isLoading) return;
    setIsLoading('add-collaborator');
    try {
        const dept = selectedDepartment !== 'TODOS' ? selectedDepartment : (currentUser?.department || 'SEM SETOR');
        const newCollab = await apiFetch('/collaborators', { method: 'POST', body: JSON.stringify({ name: 'NOVO COLABORADOR', department: dept }) });
        const enrichedCollab = {
          ...newCollab,
          schedule: applyHolidaysToSchedule(newCollab.schedule, weekStartDate, weekHolidays, appSettings)
        };
        setCollaborators(prev => [...prev, enrichedCollab]);
    } catch (e: any) { 
        showNotification(e.message, 'error'); 
    } finally {
        setIsLoading(null);
    }
  };

  const handleCloneCollaborator = async (id: number) => {
      if (isLoading) return;
      setIsLoading(`clone-${id}`);
      const collaboratorToClone = collaborators.find(c => c.id === id);
      if (!collaboratorToClone) {
          setIsLoading(null);
          return;
      }
      try {
          const newName = `${collaboratorToClone.name} (Cópia)`;
          const newCollab = await apiFetch('/collaborators', { 
              method: 'POST', 
              body: JSON.stringify({ name: newName, department: collaboratorToClone.department }) 
          });
          
          const clonedCollaborator = {
              ...newCollab,
              schedule: { ...collaboratorToClone.schedule }
          };

          setCollaborators(prev => {
              const index = prev.findIndex(c => c.id === id);
              const next = [...prev];
              next.splice(index + 1, 0, clonedCollaborator);
              return next;
          });
          showNotification('Colaborador clonado. Salve as alterações (Salvar Rascunho) para gravar a escala.');
      } catch (e: any) { 
          showNotification(e.message, 'error'); 
      } finally {
          setIsLoading(null);
      }
  };

  const handleDeleteCollaborator = async (id: number) => {
      if (isLoading) return;
      if (!window.confirm('Excluir colaborador?')) return;
      setIsLoading(`delete-${id}`);
      try {
          await apiFetch(`/collaborators/${id}`, { method: 'DELETE' });
          setCollaborators(prev => prev.filter(c => c.id !== id));
      } catch (e: any) { 
          showNotification(e.message, 'error'); 
      } finally {
          setIsLoading(null);
      }
  };

  const handleResetPassword = async (userId: number) => {
      if (!window.confirm('Gerar nova senha e enviá-la ao usuário?')) return;
      try {
          const res = await apiFetch(`/users/${userId}/reset-password`, { method: 'POST' });
          showNotification(`Senha redefinida com sucesso. Nova senha: ${res.newPassword}. Um e-mail foi enviado ao usuário se configurado.`, 'success');
      } catch (e: any) {
          showNotification(e.message, 'error');
      }
  };

  const handleSaveUser = async (userData: any) => {
    setIsLoading('save-user');
    try {
        if (userData.id) await apiFetch(`/users/${userData.id}`, { method: 'PUT', body: JSON.stringify(userData) });
        else await apiFetch('/users', { method: 'POST', body: JSON.stringify(userData) });
        const freshUsers = await apiFetch('/users');
        setUsers(freshUsers);
        setIsUserEditModalOpen(false);
        showNotification('Usuário atualizado.');
    } catch (e: any) { showNotification(e.message, 'error'); } finally { setIsLoading(null); }
  };

  const handleDeleteUser = async (id: number) => {
    if (!window.confirm('Excluir usuário?')) return;
    try {
        await apiFetch(`/users/${id}`, { method: 'DELETE' });
        setUsers(prev => prev.filter(u => u.id !== id));
        showNotification('Usuário removido.');
    } catch (e: any) { showNotification(e.message, 'error'); }
  };

  const handleSaveDepartment = async (department: Omit<Department, 'id'> & { id?: number }) => {
    setIsLoading('save-department');
    try {
        if (department.id) {
            await apiFetch(`/departments/${department.id}`, { method: 'PUT', body: JSON.stringify(department) });
            setDepartments(prev => prev.map(d => d.id === department.id ? { ...d, ...department } : d));
            showNotification('Setor atualizado com sucesso.');
        } else {
            const newDept = await apiFetch('/departments', { method: 'POST', body: JSON.stringify(department) });
            setDepartments(prev => [...prev, newDept]);
            showNotification('Novo setor adicionado.');
        }
    } catch (e: any) {
        showNotification(e.message, 'error');
    } finally {
        setIsLoading(null);
    }
  };

  const handleDeleteDepartment = async (departmentId: number) => {
    if (!window.confirm('Tem certeza que deseja excluir este setor?')) return;
    setIsLoading('delete-department');
    try {
        await apiFetch(`/departments/${departmentId}`, { method: 'DELETE' });
        setDepartments(prev => prev.filter(d => d.id !== departmentId));
        showNotification('Setor removido.');
    } catch (e: any) {
        showNotification(e.message, 'error');
    } finally {
        setIsLoading(null);
    }
  };

  const handleCopyLastWeek = async () => {
    let targetDept = selectedDepartment;
    
    // Logic for users who are locked to a department or haven't selected one
    if (selectedDepartment === 'TODOS') {
        const canEditAll = currentUser?.isSuperAdmin || currentUser?.is_super_admin || currentUser?.permissions.includes('schedule:edit:all');
        
        if (!canEditAll) {
            if (currentUser?.department) {
                targetDept = currentUser.department;
            } else if (departments.length === 1) {
                targetDept = departments[0].name;
            } else {
                showNotification('Selecione um setor específico para copiar a última escala.', 'error');
                return;
            }
        } else {
            showNotification('Selecione um setor específico para copiar a última escala.', 'error');
            return;
        }
    }

    setIsLoading('copy');
    try {
        const data = await apiFetch(`/schedule/latest-published?department=${encodeURIComponent(targetDept)}`);
        if (!data || data.length === 0) {
            showNotification(`Nenhuma escala oficial encontrada para o setor "${targetDept}".`, 'error');
            return;
        }

        const weekHolidayByDay = new Map<DayOfWeek, Holiday>();
        if (weekHolidays.length > 0 && weekStartDate) {
            const startUtc = new Date(`${weekStartDate}T00:00:00Z`);
            WEEKDAYS.forEach((d, idx) => {
                const dayDate = new Date(startUtc);
                dayDate.setUTCDate(startUtc.getUTCDate() + idx);
                const iso = dayDate.toISOString().split('T')[0];
                const matches = weekHolidays.filter(
                    h => (h.holiday_date || '').split('T')[0] === iso && h.active !== false && h.active !== 0
                );
                const match = matches.find(h => h.scope === 'NACIONAL') || matches[0];
                if (match) weekHolidayByDay.set(d.key, match);
            });
        }

        const activeWeekdaysSet = new Set(
            (appSettings?.activeWeekdays || 'seg,ter,qua,qui,sex')
                .split(',')
                .map(s => s.trim().toLowerCase())
        );
        const weekDayDatesIso = new Map<DayOfWeek, string>();
        if (weekStartDate) {
            const startUtc = new Date(`${weekStartDate}T00:00:00Z`);
            WEEKDAYS.forEach((d, idx) => {
                const dayDate = new Date(startUtc);
                dayDate.setUTCDate(startUtc.getUTCDate() + idx);
                weekDayDatesIso.set(d.key, dayDate.toISOString().split('T')[0]);
            });
        }

        const newCollaborators = collaborators.map(c => {
            const lastWeekMatch = data.find((d: any) => d.name.trim().toUpperCase() === c.name.trim().toUpperCase());
            if (lastWeekMatch) {
                const mergedSchedule: DailySchedule = { ...c.schedule, ...lastWeekMatch.schedule };
                const collabVacations = weekVacations.filter(
                    v => v.collaborator_id === c.id && v.active !== 0 && v.active !== false
                );

                // Scheduled vacations apply on active vacation dates that are NOT official holidays
                if (collabVacations.length > 0) {
                    WEEKDAYS.forEach(d => {
                        if (weekHolidayByDay.has(d.key)) return;
                        const iso = weekDayDatesIso.get(d.key);
                        if (!iso) return;
                        const matchVac = collabVacations.find(v => {
                            if (iso < v.start_date || iso > v.end_date) return false;
                            return Boolean(v.include_weekends) || activeWeekdaysSet.has(d.key);
                        });
                        if (matchVac) {
                            mergedSchedule[d.key] = matchVac.status_name || 'FÉRIAS';
                            const commentKey = `${d.key}_comment` as keyof DailySchedule;
                            const vacComment = matchVac.notes?.trim() || `${matchVac.status_name || 'FÉRIAS'} programadas (${formatPtBrDate(matchVac.start_date)} a ${formatPtBrDate(matchVac.end_date)})`;
                            mergedSchedule[commentKey] = vacComment;
                        }
                    });
                }

                // Official holidays always take precedence (FERIADO > FÉRIAS)
                weekHolidayByDay.forEach((holiday, dayKey) => {
                    const targetStatus = holiday.default_status || appSettings?.holiday_default_status || 'FERIADO';
                    mergedSchedule[dayKey] = targetStatus;
                    const commentKey = `${dayKey}_comment` as keyof DailySchedule;
                    const currentComment = (mergedSchedule[commentKey] || '').trim();
                    if (!currentComment || currentComment.includes('programad')) {
                        mergedSchedule[commentKey] = `${holiday.name} (${holiday.scope})`;
                    }
                });
                return { ...c, schedule: mergedSchedule };
            }
            return c;
        });

        setCollaborators(newCollaborators);

        // Auto-save logic
        const saveCollaborators = targetDept !== 'TODOS' ? newCollaborators.filter(c => c.department === targetDept) : newCollaborators;
        
        await apiFetch('/schedule/save', { 
            method: 'POST', 
            body: JSON.stringify({ 
                collaborators: saveCollaborators, 
                weekStartDate, 
                department: targetDept 
            }) 
        });

        if (weekHolidayByDay.size > 0) {
            showNotification(`Escala de "${targetDept}" copiada e salva! ${weekHolidayByDay.size} feriado(s) da semana aplicado(s) automaticamente.`);
        } else {
            showNotification(`Escala de "${targetDept}" copiada e salva com sucesso!`);
        }
    } catch (e: any) {
        showNotification('Erro ao copiar escala: ' + e.message, 'error');
    } finally {
        setIsLoading(null);
    }
  };

  const handleApplyHolidayStatus = useCallback((dayKey: DayOfWeek, holiday: Holiday) => {
    const targetStatus = holiday.default_status || appSettings?.holiday_default_status || 'FERIADO';
    const targetList = selectedDepartment !== 'TODOS' ? filteredCollaborators : collaborators;
    const targetIds = new Set(targetList.map(c => c.id));
    let updatedCount = 0;

    setCollaborators(prev => prev.map(c => {
      if (!targetIds.has(c.id)) return c;
      updatedCount++;
      const commentKey = `${dayKey}_comment` as keyof DailySchedule;
      const existingComment = (c.schedule[commentKey] as string) || '';
      return {
        ...c,
        schedule: {
          ...c.schedule,
          [dayKey]: targetStatus,
          [commentKey]: existingComment.trim() ? existingComment : `${holiday.name} (${holiday.scope})`
        }
      };
    }));

    showNotification(
      `Status "${targetStatus}" aplicado para ${updatedCount} colaborador(es) em ${holiday.name}. Clique em "Salvar Rascunho" para gravar.`
    );
  }, [selectedDepartment, filteredCollaborators, collaborators, showNotification]);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('authToken');
    setCurrentUser(null);
    setIsPublicMode(false);
  }, []);

  const handleStatusChange = (id: number, day: DayOfWeek, status: string) => {
    setCollaborators(prev => prev.map(c => c.id === id ? { ...c, schedule: { ...c.schedule, [day]: status } } : c));
  };

  const handleCollaboratorChange = (id: number, field: 'name' | 'department', value: string) => {
    setCollaborators(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const handleEditComment = (id: number, day: DayOfWeek) => setCommentModalState({ isOpen: true, collaboratorId: id, day });

  const handleSaveComment = async (comment: string) => {
    const { collaboratorId, day } = commentModalState;
    if (collaboratorId !== null && day !== null) {
        setIsLoading('comment');
        try {
            // Persiste no banco imediatamente
            await apiFetch('/schedule/comment', { 
                method: 'POST', 
                body: JSON.stringify({ collaboratorId, weekStartDate, day, comment }) 
            });
            
            // Atualiza o estado local para refletir na interface
            setCollaborators(prev => prev.map(c => c.id === collaboratorId ? { ...c, schedule: { ...c.schedule, [`${day}_comment`]: comment } } : c));
            showNotification('Comentário salvo.');
        } catch (e: any) {
            showNotification('Erro ao salvar comentário: ' + e.message, 'error');
        } finally {
            setIsLoading(null);
        }
    }
    setCommentModalState({ isOpen: false, collaboratorId: null, day: null });
  };

  const handleSelectCollaborator = (id: number, isSelected: boolean) => {
    setSelectedCollaboratorIds(prev => { const next = new Set(prev); if (isSelected) next.add(id); else next.delete(id); return next; });
  };

  const handleSelectAll = (isSelected: boolean) => setSelectedCollaboratorIds(isSelected ? new Set(collaborators.map(c => c.id)) : new Set());

  const handleApplyBulkAction = (startDay: DayOfWeek, endDay: DayOfWeek, status: string) => {
    const startIndex = WEEKDAYS.findIndex(d => d.key === startDay);
    const endIndex = WEEKDAYS.findIndex(d => d.key === endDay);
    
    if (startIndex === -1 || endIndex === -1) return;
    
    const minIndex = Math.min(startIndex, endIndex);
    const maxIndex = Math.max(startIndex, endIndex);
    
    const daysToUpdate = WEEKDAYS.slice(minIndex, maxIndex + 1).map(d => d.key);

    setCollaborators(prev => prev.map(c => {
      if (!selectedCollaboratorIds.has(c.id)) return c;
      
      const newSchedule = { ...c.schedule };
      daysToUpdate.forEach(day => {
        newSchedule[day] = status;
      });
      
      return { ...c, schedule: newSchedule };
    }));
    setSelectedCollaboratorIds(new Set());
  };

  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const handleFetchServerBackups = useCallback(async () => {
      try {
          const data = await apiFetch('/backup/list-server-backups');
          setServerBackups(data);
      } catch (e: any) {
          showNotification('Erro ao carregar backups: ' + e.message, 'error');
      }
  }, [apiFetch, showNotification]);

  const handleDownloadBackup = async () => {
      setIsBackingUp(true);
      try {
          const token = localStorage.getItem('authToken');
          const response = await fetch(`${API_BASE_URL}/backup/create`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${token}` }
          });
          if (!response.ok) throw new Error('Falha ao gerar backup');
          const blob = await response.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          const today = new Date().toISOString().split('T')[0];
          a.href = url;
          a.download = `backup-manual-${today}.zip`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
          showNotification('Backup baixado com sucesso!');
      } catch (e: any) {
          showNotification('Erro ao baixar backup: ' + e.message, 'error');
      } finally {
          setIsBackingUp(false);
      }
  };

  const handleCreateServerBackup = async () => {
      setIsLoading('backup-server-run');
      try {
          await apiFetch('/backup/run-server-side', { method: 'POST' });
          showNotification('Backup criado com sucesso no servidor!');
          handleFetchServerBackups();
      } catch (e: any) {
          showNotification('Erro ao criar backup: ' + e.message, 'error');
      } finally {
          setIsLoading(null);
      }
  };

  const handleRestoreFromUpload = async (file: File) => {
      setIsRestoring(true);
      try {
          const formData = new FormData();
          formData.append('backupFile', file);
          await apiFetch('/backup/restore', { method: 'POST', body: formData });
          showNotification('Backup restaurado com sucesso! Recarregando dados...');
          setTimeout(() => window.location.reload(), 1500);
      } catch (e: any) {
          showNotification('Erro ao restaurar backup: ' + e.message, 'error');
      } finally {
          setIsRestoring(false);
      }
  };

  const handleRestoreFromServer = async (filename: string) => {
      if (!window.confirm(`Tem certeza que deseja restaurar o backup ${filename}? Isso substituirá todos os dados atuais.`)) return;
      setIsRestoring(true);
      try {
          await apiFetch('/backup/restore-server-file', { method: 'POST', body: JSON.stringify({ filename }) });
          showNotification('Backup restaurado com sucesso! Recarregando dados...');
          setTimeout(() => window.location.reload(), 1500);
      } catch (e: any) {
          showNotification('Erro ao restaurar backup: ' + e.message, 'error');
      } finally {
          setIsRestoring(false);
      }
  };

  const handleDownloadServerBackup = async (filename: string) => {
      try {
          const token = localStorage.getItem('authToken');
          const response = await fetch(`${API_BASE_URL}/backup/download-server-backup/${filename}`, {
              headers: { 'Authorization': `Bearer ${token}` }
          });
          if (!response.ok) throw new Error('Falha no download');
          const blob = await response.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
      } catch (e: any) {
          showNotification('Erro ao baixar backup: ' + e.message, 'error');
      }
  };

  const handleDeleteServerBackup = async (filename: string) => {
      if (!window.confirm(`Excluir o backup ${filename}?`)) return;
      try {
          await apiFetch(`/backup/delete-server-backup/${filename}`, { method: 'DELETE' });
          showNotification('Backup excluído.');
          handleFetchServerBackups();
      } catch (e: any) {
          showNotification('Erro ao excluir backup: ' + e.message, 'error');
      }
  };

  const handleFetchAuditLogs = useCallback(async () => {
      try {
          const data = await apiFetch('/audit-logs');
          setAuditLogs(data);
      } catch (e: any) {
          showNotification('Erro ao carregar logs de auditoria: ' + e.message, 'error');
      }
  }, [apiFetch, showNotification]);

  useEffect(() => {
      if (isAuditLogModalOpen) {
          handleFetchAuditLogs();
      }
  }, [isAuditLogModalOpen, handleFetchAuditLogs]);

  useEffect(() => { 
    const token = localStorage.getItem('authToken'); 
    if (token) loadInitialData(); 
    else setIsAppLoading(false); 
  }, []);

  return {
    collaborators, filteredCollaborators, isLoading, notification, isPublishModalOpen, isSettingsModalOpen, isDashboardVisible, currentUser, isPublicMode, appSettings, isAppLoading, users, editingUser, isUserEditModalOpen, allPermissions, weekStartDate, weekEndDate, isAuditLogModalOpen, auditLogs, scheduleStatusOptions, departments, selectedDepartment, selectedCollaboratorIds, commentModalState, isHistoryModalOpen, scheduleVersions, isGeminiModalOpen, searchTerm, isReportsModalOpen, displayedWeekdays, isChangePasswordModalOpen, serverBackups, isBackingUp, isRestoring, totvsStatus, checkTotvsStatus,
    isSidebarOpen, isApprovalRequestModalOpen, isManualModalOpen, setIsSidebarOpen, setSearchTerm, setSelectedDepartment, setIsDashboardVisible, setAppSettings, setWeekStartDate: (val: string) => setWeekStartDate(getMondayOfDate(new Date(val + 'T00:00:00'))), setIsSettingsModalOpen, setIsPublishModalOpen, setIsGeminiModalOpen, setIsHistoryModalOpen, setIsManualModalOpen, setIsAuditLogModalOpen, setIsReportsModalOpen, setIsChangePasswordModalOpen, setIsApprovalRequestModalOpen, setEditingUser, setIsUserEditModalOpen, setCommentModalState,
    handleLogout, loadInitialData, loadPublicData, handleStatusChange, handleCollaboratorChange, handleEditComment, handleSaveComment, handleSelectCollaborator, handleSelectAll, handleApplyBulkAction, handleSave, handlePublish, handleSendApprovalRequest, handleAddCollaborator, handleDeleteCollaborator, handleCloneCollaborator, handleSaveUser, handleResetPassword, handleDeleteUser, handleSaveDepartment, handleDeleteDepartment,
    handleSaveStatus, handleDeleteStatus, handleSaveSettings, handleUpdatePassword, handleWeekChange, handleDownloadBackup, handleCreateServerBackup, handleRestoreFromUpload, handleRestoreFromServer, handleFetchServerBackups, handleDownloadServerBackup, handleDeleteServerBackup, handleFetchAuditLogs,
    handleCopyLastWeek,
    weekHolidays, yearHolidays, handleApplyHolidayStatus, refreshHolidays,
    weekVacations, isVacationModalOpen, setIsVacationModalOpen, vacationPreselectCollabId, setVacationPreselectCollabId,
    isCurrentWeekPublished, postPublishChangeReason, setPostPublishChangeReason,
    handleApproveSchedule: (id: number) => console.log('Approve', id),
    apiFetch, showNotification, handleGeneratePdf, handleGenerateIndividualPdf,
    isViewEditable, canManageUsers: currentUser?.permissions.includes('users:manage'), canPublish: currentUser?.permissions.includes('schedule:publish'),
    canRequestApproval: currentUser?.permissions.includes('schedule:request-approval'),
    isBrowserOnline,
    isNetworkAlertUiEnabled
  };
};

const App: React.FC = () => {
  const app = useApp();

  // Dark Mode state management
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      return savedTheme === 'dark';
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const toggleDarkMode = useCallback(() => {
    setIsDarkMode(prev => !prev);
  }, []);

  const [frontendApproval, setFrontendApproval] = React.useState<{
    token: string | null;
    status: 'idle' | 'loading' | 'success' | 'error';
    message: string;
  }>({ token: null, status: 'idle', message: '' });

  React.useEffect(() => {
    const pathMatch = window.location.pathname.match(/\/schedule\/approve\/([a-zA-Z0-9]+)/);
    if (pathMatch) {
      const token = pathMatch[1];
      setFrontendApproval({ token, status: 'loading', message: 'Processando aprovação da escala, por favor aguarde...' });
      
      fetch(`/api/schedule/approve/${token}`)
        .then(async (res) => {
          const text = await res.text();
          if (res.ok) {
            setFrontendApproval({ 
              token, 
              status: 'success', 
              message: 'Sua aprovação foi registrada de forma segura! A escala foi publicada e oficializada com sucesso. O RH e os demais interessados receberam os avisos por e-mail.' 
            });
          } else {
            const cleanText = text.replace(/<[^>]*>/g, '').trim() || 'Link de aprovação inválido ou já processado.';
            setFrontendApproval({ token, status: 'error', message: cleanText });
          }
        })
        .catch(() => {
          setFrontendApproval({ token, status: 'error', message: 'Erro de comunicação com o servidor ao processar aprovação.' });
        });
    }
  }, []);

  if (app.isAppLoading) return <div className="h-screen flex items-center justify-center font-bold text-[#003366]">SISTEMA: Carregando...</div>;

  if (frontendApproval.token !== null) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-sm w-full border border-gray-100 text-center space-y-6">
          <div className="flex justify-center">
            {frontendApproval.status === 'loading' && (
              <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            )}
            {frontendApproval.status === 'success' && (
              <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
                <svg className="w-10 h-10 animate-bounce" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            )}
            {frontendApproval.status === 'error' && (
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center">
                <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-gray-800">
              {frontendApproval.status === 'loading' && 'Processando Proposta'}
              {frontendApproval.status === 'success' && 'Escala Aprovada!'}
              {frontendApproval.status === 'error' && 'Problema na Aprovação'}
            </h1>
            <p className="text-gray-500 text-sm leading-relaxed">
              {frontendApproval.message}
            </p>
          </div>

          <div className="pt-4 space-y-2">
            {frontendApproval.status !== 'loading' && (
              <>
                <button
                  onClick={() => {
                    window.history.pushState({}, '', '/');
                    app.loadPublicData();
                    setFrontendApproval({ token: null, status: 'idle', message: '' });
                  }}
                  className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white font-medium rounded-lg transition shadow-sm text-sm"
                >
                  Visualizar Painel de Escalas
                </button>
                <button
                  onClick={() => {
                    window.history.pushState({}, '', '/');
                    localStorage.removeItem('authToken');
                    window.location.reload();
                  }}
                  className="w-full py-2 px-4 bg-gray-100 hover:bg-gray-200 text-gray-600 font-medium rounded-lg transition text-xs"
                >
                  Ir para Tela de Login
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!app.currentUser && !app.isPublicMode) {
    return (
      <>
        <Login onLoginSuccess={() => app.loadInitialData()} onPublicAccess={() => app.loadPublicData()} />
        {app.notification && (
          <div className="fixed bottom-5 right-5 z-[100] animate-slide-up">
            <div className={`px-4 py-3 rounded-2xl shadow-elevated backdrop-blur-md flex items-center gap-3 border ${
              app.notification.type === 'success' 
                ? 'bg-slate-900/95 text-white border-emerald-500/40' 
                : 'bg-rose-950/95 text-white border-rose-500/40'
            }`}>
              <span className={`w-2 h-2 rounded-full ${app.notification.type === 'success' ? 'bg-emerald-400' : 'bg-rose-400'}`}></span>
              <span className="text-xs font-bold">{app.notification.message}</span>
            </div>
          </div>
        )}
      </>
    );
  }

  const getInitialCommentValue = () => {
    const { collaboratorId, day } = app.commentModalState;
    if (collaboratorId === null || day === null) return '';
    const collab = app.collaborators.find(c => c.id === collaboratorId);
    if (!collab) return '';
    const commentKey = `${day}_comment` as keyof DailySchedule;
    return (collab.schedule[commentKey] as string) || '';
  };

  return (
    <div className="bg-slate-100/80 dark:bg-slate-950 h-screen font-sans flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 antialiased selection:bg-blue-600 selection:text-white transition-colors duration-200">
      {!app.isBrowserOnline && app.isNetworkAlertUiEnabled && (
        <div className="bg-amber-600 text-white text-xs font-semibold px-4 py-2 text-center flex items-center justify-center gap-2 shadow-sm z-50">
          <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping"></span>
          <span>⚠️ Conexão de rede perdida. O sistema está offline no momento. O sinal será restabelecido automaticamente assim que a rede voltar.</span>
        </div>
      )}
      <Header 
        user={app.currentUser} 
        onOpenSettings={() => app.setIsSettingsModalOpen(true)} 
        onOpenAuditLog={() => app.setIsAuditLogModalOpen(true)}
        onOpenChangePassword={() => app.setIsChangePasswordModalOpen(true)}
        onOpenManual={() => app.setIsManualModalOpen(true)}
        onLogout={app.handleLogout}
        onToggleSidebar={() => app.setIsSidebarOpen(!app.isSidebarOpen)}
        isPublicMode={app.isPublicMode}
        isDarkMode={isDarkMode}
        onToggleDarkMode={toggleDarkMode}
        systemName={app.appSettings?.system_name || app.appSettings?.systemName || 'Sistema de Escala'}
        institutionName={app.appSettings?.institution_name || app.appSettings?.institutionName || 'Empresa Modelo — Simulação'}
        totvsStatus={app.totvsStatus}
      />

      <TotvsAlertBanner
        totvsStatus={app.totvsStatus}
        currentUser={app.currentUser}
        onOpenSettings={() => app.setIsSettingsModalOpen(true)}
        onRetryCheck={app.checkTotvsStatus}
      />
      
      <div className="flex flex-grow overflow-hidden relative">
        {/* Mobile backdrop */}
        {app.isSidebarOpen && (
          <div 
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-30 lg:hidden animate-fade-in"
            onClick={() => app.setIsSidebarOpen(false)}
          />
        )}

        <div className={`fixed inset-y-0 left-0 z-40 w-64 lg:w-68 transform bg-slate-900 transition-all duration-300 ease-in-out lg:relative lg:translate-x-0 ${app.isSidebarOpen ? 'translate-x-0 shadow-elevated' : '-translate-x-full lg:shadow-none'}`}>
            <ControlBar 
                onAddCollaborator={app.handleAddCollaborator} onSave={app.handleSave} onPublish={() => app.setIsPublishModalOpen(true)} onGeneratePdf={app.handleGeneratePdf} 
                onToggleDashboard={() => app.setIsDashboardVisible(!app.isDashboardVisible)} onOpenHistory={() => app.setIsHistoryModalOpen(true)}
                onGenerateWithAI={() => app.setIsGeminiModalOpen(true)} onGenerateRandom={() => {}} onOpenPdfImport={() => {}} onCopyLastWeek={app.handleCopyLastWeek}
                onPrevWeek={() => app.handleWeekChange('prev')} onNextWeek={() => app.handleWeekChange('next')}
                isDashboardVisible={app.isDashboardVisible} isLoading={app.isLoading} canEditSchedule={app.isViewEditable} canGenerateWithAI={true}
                weekStartDate={app.weekStartDate} onWeekStartDateChange={app.setWeekStartDate} weekEndDate={app.weekEndDate} 
                departments={app.departments} selectedDepartment={app.selectedDepartment} onDepartmentChange={(val) => { app.setSelectedDepartment(val); app.setIsSidebarOpen(false); }}
                canPublish={app.canPublish && !app.isPublicMode} canRequestApproval={app.canRequestApproval && !app.isPublicMode} onRequestApproval={() => app.setIsApprovalRequestModalOpen(true)} canReadReports={app.currentUser?.permissions.includes('reports:read') || app.currentUser?.permissions.includes('reports:read:payroll_only') || app.currentUser?.permissions.includes('schedule:edit:own') || app.currentUser?.permissions.includes('schedule:read:own') || false} onOpenReports={() => app.setIsReportsModalOpen(true)} isPublicMode={app.isPublicMode}
                isDarkMode={isDarkMode}
                onToggleDarkMode={toggleDarkMode}
                yearHolidays={app.yearHolidays}
                weekHolidays={app.weekHolidays}
                onOpenVacationSchedule={() => {
                  app.setVacationPreselectCollabId(null);
                  app.setIsVacationModalOpen(true);
                  app.setIsSidebarOpen(false);
                }}
                activeWeekVacationsCount={app.weekVacations.length}
                isCurrentWeekPublished={app.isCurrentWeekPublished}
                postPublishChangeReason={app.postPublishChangeReason}
                onPostPublishChangeReasonChange={app.setPostPublishChangeReason}
            />
        </div>

        <main className="flex-grow p-4 lg:p-6 overflow-y-auto custom-scrollbar">
          <div className="max-w-[1600px] mx-auto space-y-4">
            {app.isPublicMode && (app.appSettings?.show_public_summary_counts !== false && app.appSettings?.show_public_summary_counts !== 0 && app.appSettings?.show_public_summary_counts !== '0') && (
              <PublicScheduleSummary
                collaborators={app.filteredCollaborators}
                displayedWeekdays={app.displayedWeekdays}
                scheduleStatusOptions={app.scheduleStatusOptions}
                weekStartDate={app.weekStartDate}
                selectedDepartment={app.selectedDepartment}
                weekHolidays={app.weekHolidays}
              />
            )}

            {app.isDashboardVisible && !app.isPublicMode && (
              <Dashboard 
                collaborators={app.filteredCollaborators} 
                scheduleStatusOptions={app.scheduleStatusOptions} 
                displayedWeekdays={app.displayedWeekdays} 
                appSettings={app.appSettings} 
              />
            )}
            
            {/* Quick Filter Bar */}
            <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="relative flex-grow">
                <svg className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input 
                  type="text" 
                  placeholder="Pesquisar por nome do colaborador na escala..." 
                  value={app.searchTerm} 
                  onChange={(e) => app.setSearchTerm(e.target.value)} 
                  className="w-full pl-9 pr-4 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition" 
                />
                {app.searchTerm && (
                  <button 
                    onClick={() => app.setSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 text-xs font-bold"
                  >
                    ×
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className="hidden sm:inline">Exibindo:</span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold border border-slate-200/60 dark:border-slate-700">
                  {app.filteredCollaborators.length} de {app.collaborators.length}
                </span>
              </div>
            </div>

            {/* Main Schedule Grid Table */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-card border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              <ScheduleTable
                collaborators={app.filteredCollaborators} onCollaboratorChange={app.handleCollaboratorChange} onStatusChange={app.handleStatusChange}
                onEditComment={app.handleEditComment} onDeleteCollaborator={app.handleDeleteCollaborator} onCloneCollaborator={app.handleCloneCollaborator} onGenerateIndividualPdf={app.handleGenerateIndividualPdf} readOnly={!app.isViewEditable}
                isLoading={app.isLoading} scheduleStatusOptions={app.scheduleStatusOptions} departments={app.departments} selectedCollaboratorIds={app.selectedCollaboratorIds}
                onSelectCollaborator={app.handleSelectCollaborator} onSelectAll={app.handleSelectAll} displayedWeekdays={app.displayedWeekdays} appSettings={app.appSettings}
                onApproveSchedule={app.handleApproveSchedule} canRequestApproval={app.canRequestApproval || false}
                weekStartDate={app.weekStartDate} weekHolidays={app.weekHolidays} onApplyHolidayStatus={app.handleApplyHolidayStatus}
                weekVacations={app.weekVacations}
                onOpenVacationForCollaborator={(collabId) => {
                  app.setVacationPreselectCollabId(collabId);
                  app.setIsVacationModalOpen(true);
                }}
              />
            </div>
            <Footer 
              systemName={app.appSettings?.system_name || app.appSettings?.systemName || 'Sistema Integrado de Escalas Semanais'}
              institutionName={app.appSettings?.institution_name || app.appSettings?.institutionName || 'Empresa Modelo — Simulação'}
            />
          </div>
        </main>
      </div>

      {app.isPublishModalOpen && (() => {
        const activeList = app.selectedDepartment !== 'TODOS' ? app.filteredCollaborators : app.collaborators;
        const pendingCount = activeList.filter(c => {
          const filled = app.displayedWeekdays.filter(d => {
            const val = c.schedule[d.key];
            return val && val.trim() !== '' && val.trim() !== '--';
          }).length;
          return app.displayedWeekdays.length > 0 && filled < app.displayedWeekdays.length;
        }).length;

        return (
          <PublishModal 
            isOpen={true} 
            onClose={() => app.setIsPublishModalOpen(false)} 
            onPublish={app.handlePublish} 
            isLoading={app.isLoading === 'publish'} 
            savedCcEmails={app.currentUser?.saved_cc_emails} 
            showExternalApproval={!app.canPublish} 
            pendingCount={pendingCount}
            totalCollaboratorsCount={activeList.length}
          />
        );
      })()}

      {app.isSettingsModalOpen && app.appSettings && (
          <SettingsModal 
            isOpen={true} onClose={() => app.setIsSettingsModalOpen(false)} initialSettings={app.appSettings} onSave={app.handleSaveSettings}
            currentUser={app.currentUser!} users={app.users} onEditUser={(u) => { app.setEditingUser(u); app.setIsUserEditModalOpen(true); }}
            onDeleteUser={app.handleDeleteUser} onChangePassword={app.handleUpdatePassword} 
            canManageStatuses={true} scheduleStatusOptions={app.scheduleStatusOptions} onSaveStatus={app.handleSaveStatus} onDeleteStatus={app.handleDeleteStatus} 
            canManageDepartments={true} departments={app.departments} onSaveDepartment={app.handleSaveDepartment} onDeleteDepartment={app.handleDeleteDepartment} 
            canManageBackups={app.currentUser?.isSuperAdmin || app.currentUser?.permissions.includes('system:backup') || false} isBackingUp={app.isBackingUp} onCreateBackup={app.handleDownloadBackup} onRunServerBackup={app.handleCreateServerBackup} canRestoreBackups={app.currentUser?.isSuperAdmin || app.currentUser?.permissions.includes('system:restore') || false} isRestoring={app.isRestoring} 
            onRestoreBackup={app.handleRestoreFromUpload} serverBackups={app.serverBackups} onFetchServerBackups={app.handleFetchServerBackups} onDownloadServerBackup={app.handleDownloadServerBackup} 
            onDeleteServerBackup={app.handleDeleteServerBackup} onRestoreServerBackup={app.handleRestoreFromServer} isLoading={app.isLoading} canSyncLdap={false} onSyncLdap={() => {}} 
            apiFetch={app.apiFetch} showNotification={app.showNotification}
            onHolidaysChanged={app.refreshHolidays}
            onDefaultHolidayStatusChange={(status) => app.setAppSettings(prev => prev ? { ...prev, holiday_default_status: status } : prev)}
          />
      )}

      {app.isReportsModalOpen && app.appSettings && (
          <ReportsModal
              isOpen={true}
              onClose={() => app.setIsReportsModalOpen(false)}
              collaborators={app.collaborators}
              scheduleStatusOptions={app.scheduleStatusOptions}
              weekStartDate={app.weekStartDate}
              weekEndDate={app.weekEndDate}
              displayedWeekdays={app.displayedWeekdays}
              appSettings={app.appSettings}
              auditLogs={app.auditLogs}
              onFetchAuditLogs={app.handleFetchAuditLogs}
              isLoadingAudit={app.isLoading === 'audit'}
              canReadAuditLog={app.currentUser?.isSuperAdmin || app.currentUser?.permissions.includes('audit:read:system') || false}
              canReadPayrollOnly={!app.currentUser?.isSuperAdmin && !app.currentUser?.permissions.includes('reports:read') && (app.currentUser?.permissions.includes('reports:read:payroll_only') || false)}
              apiFetch={app.apiFetch}
              currentUser={app.currentUser}
              canSendHrReportEmail={app.currentUser?.permissions.includes('settings:manage:hr') || false}
          />
      )}

      {app.isApprovalRequestModalOpen && (() => {
        const activeList = app.selectedDepartment !== 'TODOS' ? app.filteredCollaborators : app.collaborators;
        const pendingCount = activeList.filter(c => {
          const filled = app.displayedWeekdays.filter(d => {
            const val = c.schedule[d.key];
            return val && val.trim() !== '' && val.trim() !== '--';
          }).length;
          return app.displayedWeekdays.length > 0 && filled < app.displayedWeekdays.length;
        }).length;

        return (
          <ApprovalRequestModal 
            isOpen={true} 
            onClose={() => app.setIsApprovalRequestModalOpen(false)} 
            onSend={app.handleSendApprovalRequest} 
            isLoading={app.isLoading === 'approval'} 
            initialCcEmails={app.currentUser?.saved_cc_emails || ''}
            defaultManagerEmail={app.departments.find(d => d.name === app.selectedDepartment)?.manager_email || ''}
            pendingCount={pendingCount}
            totalCollaboratorsCount={activeList.length}
          />
        );
      })()}

      {app.isManualModalOpen && <ManualModal isOpen={true} onClose={() => app.setIsManualModalOpen(false)} />}

      {app.isAuditLogModalOpen && (
          <AuditLogModal
              isOpen={true}
              onClose={() => app.setIsAuditLogModalOpen(false)}
              logs={app.auditLogs}
              isLoading={app.isLoading === 'audit'}
              apiFetch={app.apiFetch}
              onRefresh={app.handleFetchAuditLogs}
          />
      )}

      {app.isUserEditModalOpen && <UserEditModal isOpen={true} onClose={() => app.setIsUserEditModalOpen(false)} onSave={app.handleSaveUser} user={app.editingUser} onResetPassword={app.handleResetPassword} allPermissions={app.allPermissions} departments={app.departments} collaborators={app.collaborators} allUsers={app.users} />}
      {app.isChangePasswordModalOpen && <ChangePasswordModal isOpen={true} onClose={() => app.setIsChangePasswordModalOpen(false)} onChangePassword={app.handleUpdatePassword} isLoading={app.isLoading === 'password-change'} />}
      {app.selectedCollaboratorIds.size > 0 && <BulkActionsBar selectedCount={app.selectedCollaboratorIds.size} onApply={app.handleApplyBulkAction} onClearSelection={() => app.handleSelectAll(false)} scheduleStatusOptions={app.scheduleStatusOptions} displayedWeekdays={app.displayedWeekdays} />}
      {app.commentModalState.isOpen && <CommentModal isOpen={true} onClose={() => app.setCommentModalState({ isOpen: false, collaboratorId: null, day: null })} onSave={app.handleSaveComment} initialComment={getInitialCommentValue()} isLoading={app.isLoading === 'comment'} />}
      {app.isVacationModalOpen && (
        <VacationScheduleModal
          isOpen={true}
          onClose={() => {
            app.setIsVacationModalOpen(false);
            app.setVacationPreselectCollabId(null);
          }}
          collaborators={app.collaborators}
          scheduleStatusOptions={app.scheduleStatusOptions}
          appSettings={app.appSettings}
          preselectedCollaboratorId={app.vacationPreselectCollabId}
          selectedDepartment={app.selectedDepartment}
          apiFetch={app.apiFetch}
          showNotification={app.showNotification}
          onVacationChanged={() => app.loadInitialData(app.weekStartDate)}
        />
      )}
      
      {/* Sleek Floating Toast Notification */}
      {app.notification && (
        <div className="fixed bottom-5 right-5 z-[100] animate-slide-up">
          <div className={`px-4 py-3 rounded-2xl shadow-elevated backdrop-blur-md flex items-center gap-3 border ${
            app.notification.type === 'success' 
              ? 'bg-slate-900/95 text-white border-emerald-500/40' 
              : 'bg-rose-950/95 text-white border-rose-500/40'
          }`}>
            <span className={`w-2 h-2 rounded-full ${app.notification.type === 'success' ? 'bg-emerald-400' : 'bg-rose-400'} animate-pulse`}></span>
            <span className="text-xs font-bold">{app.notification.message}</span>
            <button 
              onClick={() => app.showNotification('')} 
              className="text-slate-400 hover:text-white ml-2 text-sm"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
