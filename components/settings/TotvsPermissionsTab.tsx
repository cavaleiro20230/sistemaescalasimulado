import React, { useState, useEffect, useMemo } from 'react';
import { User, AppSettings } from '../../types';

interface TotvsUserPermission {
    id: number;
    name: string;
    username: string;
    email: string;
    department: string;
    is_blocked: boolean;
    totvs_manage: boolean;
    totvs_sync: boolean;
    all_permissions: string[];
}

interface PendingItem {
    id: number;
    name: string;
    username: string;
    email: string;
    department: string;
    issue: string;
}

interface PermissionsSummary {
    totvs_enabled: boolean;
    totvs_permission_alerts_enabled: boolean;
    pendingCount: number;
    pendingList: PendingItem[];
    lastAlertSent: string | null;
    lastAlertDetails: string | null;
}

interface TotvsPermissionsTabProps {
    apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
    showNotification: (message: string, type?: 'success' | 'error') => void;
    currentUser: User;
    settings?: AppSettings;
    handleInputChange?: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

const TotvsPermissionsTab: React.FC<TotvsPermissionsTabProps> = ({ 
    apiFetch, 
    showNotification, 
    currentUser, 
    settings, 
    handleInputChange 
}) => {
    const [users, setUsers] = useState<TotvsUserPermission[]>([]);
    const [loading, setLoading] = useState(true);
    const [savingUserId, setSavingUserId] = useState<number | null>(null);
    const [isBulkSaving, setIsBulkSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedDepartment, setSelectedDepartment] = useState('ALL');
    const [accessFilter, setAccessFilter] = useState<'ALL' | 'ALLOWED' | 'DENIED' | 'SYNC_ONLY' | 'MANAGE_ONLY' | 'PENDING_ONLY'>('ALL');
    const [selectedUserIds, setSelectedUserIds] = useState<Set<number>>(new Set());

    // Notification summary state
    const [permissionsSummary, setPermissionsSummary] = useState<PermissionsSummary | null>(null);
    const [isTogglingAlerts, setIsTogglingAlerts] = useState(false);
    const [isCheckingNow, setIsCheckingNow] = useState(false);
    const [showPendingModal, setShowPendingModal] = useState(false);

    const alertsEnabled = permissionsSummary !== null 
        ? permissionsSummary.totvs_permission_alerts_enabled 
        : (settings?.totvs_permission_alerts_enabled ?? false);

    const fetchUsers = async () => {
        setLoading(true);
        try {
            const [usersData, summaryData] = await Promise.all([
                apiFetch('/permissions/totvs-users'),
                apiFetch('/totvs/permissions-summary').catch(() => null)
            ]);
            setUsers(usersData || []);
            if (summaryData) {
                setPermissionsSummary(summaryData);
            }
        } catch (error: any) {
            showNotification(error.message || 'Erro ao carregar permissões do TOTVS RM.', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    const handleToggleNotificationAlerts = async () => {
        const targetNewState = !alertsEnabled;
        setIsTogglingAlerts(true);
        try {
            const res = await apiFetch('/totvs/toggle-permission-alerts', {
                method: 'POST',
                body: JSON.stringify({ enabled: targetNewState })
            });

            setPermissionsSummary(prev => prev ? {
                ...prev,
                totvs_permission_alerts_enabled: targetNewState
            } : {
                totvs_enabled: true,
                totvs_permission_alerts_enabled: targetNewState,
                pendingCount: 0,
                pendingList: [],
                lastAlertSent: null,
                lastAlertDetails: null
            });

            // Also synchronize with main settings state if available
            if (handleInputChange) {
                handleInputChange({
                    target: {
                        name: 'totvs_permission_alerts_enabled',
                        type: 'checkbox',
                        checked: targetNewState
                    }
                } as any);
            }

            showNotification(
                targetNewState 
                    ? 'Notificações diárias de pendências de acesso ao TOTVS RM ATIVADAS com sucesso!' 
                    : 'Notificações diárias de pendências de acesso ao TOTVS RM DESATIVADAS com sucesso.',
                'success'
            );
        } catch (error: any) {
            showNotification(error.message || 'Erro ao alterar configuração de notificações.', 'error');
        } finally {
            setIsTogglingAlerts(false);
        }
    };

    const handleRunManualCheck = async () => {
        setIsCheckingNow(true);
        try {
            const res = await apiFetch('/totvs/check-permissions', {
                method: 'POST',
                body: JSON.stringify({ forceSend: true })
            });
            showNotification(res.message || 'Verificação de pendências executada com sucesso!', 'success');
            // Refresh summary
            const updatedSummary = await apiFetch('/totvs/permissions-summary').catch(() => null);
            if (updatedSummary) {
                setPermissionsSummary(updatedSummary);
            }
        } catch (error: any) {
            showNotification(error.message || 'Erro ao executar verificação de permissões.', 'error');
        } finally {
            setIsCheckingNow(false);
        }
    };

    const departments = useMemo(() => {
        const set = new Set<string>();
        users.forEach(u => {
            if (u.department) set.add(u.department);
        });
        return Array.from(set).sort();
    }, [users]);

    const pendingUserNamesSet = useMemo(() => {
        if (!permissionsSummary || !permissionsSummary.pendingList) return new Set<string>();
        return new Set(permissionsSummary.pendingList.map(p => p.name.trim().toLowerCase()));
    }, [permissionsSummary]);

    const filteredUsers = useMemo(() => {
        return users.filter(user => {
            const matchesSearch = 
                user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                user.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
                user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (user.department && user.department.toLowerCase().includes(searchTerm.toLowerCase()));

            const matchesDept = selectedDepartment === 'ALL' || user.department === selectedDepartment;

            let matchesAccess = true;
            if (accessFilter === 'ALLOWED') {
                matchesAccess = user.totvs_manage || user.totvs_sync;
            } else if (accessFilter === 'DENIED') {
                matchesAccess = !user.totvs_manage && !user.totvs_sync;
            } else if (accessFilter === 'SYNC_ONLY') {
                matchesAccess = user.totvs_sync;
            } else if (accessFilter === 'MANAGE_ONLY') {
                matchesAccess = user.totvs_manage;
            } else if (accessFilter === 'PENDING_ONLY') {
                matchesAccess = pendingUserNamesSet.has(user.name.trim().toLowerCase());
            }

            return matchesSearch && matchesDept && matchesAccess;
        });
    }, [users, searchTerm, selectedDepartment, accessFilter, pendingUserNamesSet]);

    const stats = useMemo(() => {
        const total = users.length;
        const manageCount = users.filter(u => u.totvs_manage).length;
        const syncCount = users.filter(u => u.totvs_sync).length;
        const pendingCount = permissionsSummary?.pendingCount ?? 0;
        return { total, manageCount, syncCount, pendingCount };
    }, [users, permissionsSummary]);

    const handleTogglePermission = async (user: TotvsUserPermission, field: 'totvs_manage' | 'totvs_sync') => {
        const updatedManage = field === 'totvs_manage' ? !user.totvs_manage : user.totvs_manage;
        const updatedSync = field === 'totvs_sync' ? !user.totvs_sync : user.totvs_sync;

        // Optimistic update in state
        setUsers(prev => prev.map(u => u.id === user.id ? { ...u, totvs_manage: updatedManage, totvs_sync: updatedSync } : u));
        setSavingUserId(user.id);

        try {
            await apiFetch(`/permissions/totvs-users/${user.id}`, {
                method: 'PUT',
                body: JSON.stringify({
                    totvs_manage: updatedManage,
                    totvs_sync: updatedSync
                })
            });
            showNotification(`Permissões do TOTVS salvas para ${user.name}!`, 'success');
        } catch (error: any) {
            // Revert state on error
            setUsers(prev => prev.map(u => u.id === user.id ? user : u));
            showNotification(error.message || 'Erro ao salvar permissão.', 'error');
        } finally {
            setSavingUserId(null);
        }
    };

    const handleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedUserIds(new Set(filteredUsers.map(u => u.id)));
        } else {
            setSelectedUserIds(new Set());
        }
    };

    const handleToggleUserSelection = (userId: number) => {
        setSelectedUserIds(prev => {
            const next = new Set(prev);
            if (next.has(userId)) next.delete(userId);
            else next.add(userId);
            return next;
        });
    };

    const handleBulkApply = async (enableManage: boolean, enableSync: boolean) => {
        if (selectedUserIds.size === 0) {
            showNotification('Selecione pelo menos um colaborador na tabela.', 'error');
            return;
        }

        setIsBulkSaving(true);
        const userIdsArray = Array.from(selectedUserIds);

        try {
            await apiFetch('/permissions/totvs-users/bulk', {
                method: 'PUT',
                body: JSON.stringify({
                    userIds: userIdsArray,
                    totvs_manage: enableManage,
                    totvs_sync: enableSync
                })
            });

            setUsers(prev => prev.map(u => {
                if (selectedUserIds.has(u.id)) {
                    return { ...u, totvs_manage: enableManage, totvs_sync: enableSync };
                }
                return u;
            }));

            showNotification(`Permissões atualizadas com sucesso para ${userIdsArray.length} colaboradores!`, 'success');
            setSelectedUserIds(new Set());
        } catch (error: any) {
            showNotification(error.message || 'Erro ao aplicar permissões em lote.', 'error');
        } finally {
            setIsBulkSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header section */}
            <div className="bg-gradient-to-r from-blue-900 to-[#003366] text-white p-6 rounded-xl shadow-md">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="bg-blue-500/30 text-blue-200 text-xs font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-blue-400/30">
                                Controle de Acesso RM
                            </span>
                        </div>
                        <h3 className="text-xl font-bold">Permissões de Integração TOTVS RM</h3>
                        <p className="text-blue-100 text-sm mt-1 max-w-2xl">
                            Selecione e gerencie quais colaboradores têm permissão de visualizar o painel do ERP TOTVS RM e executar a sincronização de colaboradores e exportação de ponto.
                        </p>
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            onClick={fetchUsers}
                            disabled={loading}
                            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-sm font-medium transition flex items-center gap-2 border border-white/20"
                        >
                            <svg className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                            Atualizar
                        </button>
                    </div>
                </div>

                {/* KPI Metrics - Interactive Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-6">
                    <button
                        type="button"
                        onClick={() => setAccessFilter('ALL')}
                        className={`relative overflow-hidden text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between min-h-[88px] ${
                            accessFilter === 'ALL'
                                ? 'bg-white/20 border-white ring-2 ring-white/50 shadow-inner'
                                : 'bg-white/10 border-white/10 hover:bg-white/15'
                        }`}
                    >
                        <span className="text-[11px] font-bold text-blue-200 uppercase tracking-wider block">
                            Total Usuários
                        </span>
                        <span className="text-2xl font-black text-white mt-1 block">
                            {stats.total}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setAccessFilter('MANAGE_ONLY')}
                        className={`relative overflow-hidden text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between min-h-[88px] ${
                            accessFilter === 'MANAGE_ONLY'
                                ? 'bg-blue-500/30 border-blue-300 ring-2 ring-blue-400 shadow-inner'
                                : 'bg-white/10 border-white/10 hover:bg-white/15'
                        }`}
                    >
                        <div className="flex items-center justify-between gap-1 w-full">
                            <span className="text-[11px] font-bold text-blue-200 uppercase tracking-wider truncate">
                                Acesso Painel
                            </span>
                            <span className="text-[9px] bg-blue-400/30 text-blue-100 px-1.5 py-0.5 rounded font-mono shrink-0">
                                totvs:manage
                            </span>
                        </div>
                        <span className="text-2xl font-black text-white mt-1 block">
                            {stats.manageCount}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setAccessFilter('SYNC_ONLY')}
                        className={`relative overflow-hidden text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between min-h-[88px] ${
                            accessFilter === 'SYNC_ONLY'
                                ? 'bg-emerald-500/40 border-emerald-300 ring-2 ring-emerald-400 shadow-inner'
                                : 'bg-white/10 border-white/10 hover:bg-white/15'
                        }`}
                    >
                        <div className="flex items-center justify-between gap-1 w-full">
                            <span className="text-[11px] font-bold text-emerald-200 uppercase tracking-wider truncate">
                                Sincronização
                            </span>
                            <span className="text-[9px] bg-emerald-400/30 text-emerald-100 px-1.5 py-0.5 rounded font-mono font-bold shrink-0">
                                ⚡ totvs:sync
                            </span>
                        </div>
                        <span className="text-2xl font-black text-emerald-300 mt-1 block">
                            {stats.syncCount}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setAccessFilter('PENDING_ONLY');
                            if (stats.pendingCount > 0) setShowPendingModal(true);
                        }}
                        className={`relative overflow-hidden text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between min-h-[88px] ${
                            accessFilter === 'PENDING_ONLY'
                                ? 'bg-amber-500/40 border-amber-300 ring-2 ring-amber-400 shadow-inner'
                                : stats.pendingCount > 0
                                    ? 'bg-amber-950/60 border-amber-500/50 hover:bg-amber-900/60'
                                    : 'bg-white/10 border-white/10 hover:bg-white/15'
                        }`}
                    >
                        <div className="flex items-center justify-between gap-1 w-full">
                            <span className="text-[11px] font-bold text-amber-200 uppercase tracking-wider truncate">
                                Pendências
                            </span>
                            <span className="text-[9px] bg-amber-400/30 text-amber-100 px-1.5 py-0.5 rounded font-bold shrink-0">
                                ⚠️ Alertas
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1 w-full">
                            <span className={`text-2xl font-black ${stats.pendingCount > 0 ? 'text-amber-300' : 'text-slate-300'}`}>
                                {stats.pendingCount}
                            </span>
                            {stats.pendingCount > 0 && (
                                <span className="text-[10px] font-semibold text-amber-100 bg-amber-800/90 px-2 py-0.5 rounded-md border border-amber-400/50 shrink-0 hover:bg-amber-700 transition">
                                    Ver Detalhes 🔍
                                </span>
                            )}
                        </div>
                    </button>
                </div>
            </div>

            {/* Notification Control Card for Pending Access Issues */}
            <div className="bg-gradient-to-r from-blue-50 via-indigo-50 to-amber-50/50 border border-blue-200 rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-sm flex-shrink-0 mt-0.5">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                            </svg>
                        </div>
                        <div>
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <h4 className="font-bold text-gray-900 text-base">
                                    Notificações de Pendências de Acesso ao TOTVS RM
                                </h4>
                                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide border ${
                                    alertsEnabled
                                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                        : 'bg-gray-200 text-gray-700 border-gray-300'
                                }`}>
                                    {alertsEnabled ? '● ATIVADO (Diariamente às 09:00)' : '○ DESATIVADO'}
                                </span>
                            </div>
                            <p className="text-xs text-gray-600 mt-1 max-w-3xl leading-relaxed">
                                Quando ativado, o sistema monitora automaticamente divergências e envia um relatório diário por e-mail aos administradores sobre usuários bloqueados com acesso ao TOTVS pendente de revogação, gestores sem acesso e colaboradores sem conta vinculada.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap self-start lg:self-center">
                        {/* Toggle Switch */}
                        <button
                            type="button"
                            onClick={handleToggleNotificationAlerts}
                            disabled={isTogglingAlerts}
                            className={`flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm border ${
                                alertsEnabled
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-white hover:bg-gray-50 text-gray-700 border-gray-300'
                            }`}
                            title={alertsEnabled ? "Clique para desativar as notificações automáticas de pendências" : "Clique para ativar as notificações automáticas de pendências"}
                        >
                            <span className={`w-2.5 h-2.5 rounded-full ${alertsEnabled ? 'bg-white animate-pulse' : 'bg-gray-400'}`}></span>
                            <span>{isTogglingAlerts ? 'Salvando...' : alertsEnabled ? 'Notificações Ativas' : 'Ativar Notificações'}</span>
                        </button>

                        {/* Manual Check Button */}
                        <button
                            type="button"
                            onClick={handleRunManualCheck}
                            disabled={isCheckingNow}
                            className="px-3.5 py-2 bg-white text-blue-900 border border-blue-300 hover:bg-blue-50 rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-2 disabled:opacity-50"
                            title="Dispara a auditoria imediata de permissões e envia relatório aos administradores caso haja pendências"
                        >
                            <svg className={`w-3.5 h-3.5 text-blue-700 ${isCheckingNow ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span>{isCheckingNow ? 'Verificando...' : 'Verificar Agora'}</span>
                        </button>

                        {stats.pendingCount > 0 && (
                            <button
                                type="button"
                                onClick={() => setShowPendingModal(true)}
                                className="px-3 py-2 bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
                            >
                                <span>⚠️</span>
                                <span>{stats.pendingCount} pendência(s)</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Sub-info summary bar */}
                {permissionsSummary?.lastAlertSent && (
                    <div className="pt-2 border-t border-blue-100 flex items-center justify-between text-[11px] text-gray-500">
                        <span>Última notificação enviada: <strong>{new Date(permissionsSummary.lastAlertSent).toLocaleString('pt-BR')}</strong></span>
                        {permissionsSummary.lastAlertDetails && (
                            <span className="truncate max-w-md hidden sm:inline">{permissionsSummary.lastAlertDetails}</span>
                        )}
                    </div>
                )}
            </div>

            {/* Pending Details Modal/Dialog */}
            {showPendingModal && permissionsSummary && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden animate-scale-in">
                        <div className="p-4 bg-gradient-to-r from-amber-500 to-amber-600 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="text-xl">⚠️</span>
                                <div>
                                    <h3 className="font-bold text-base">Pendências de Acesso ao TOTVS RM</h3>
                                    <p className="text-xs text-amber-100">Foram identificadas {permissionsSummary.pendingCount} pendências que necessitam de revisão.</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setShowPendingModal(false)}
                                className="p-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white transition"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="p-4 overflow-y-auto space-y-3 flex-grow">
                            {permissionsSummary.pendingList.length === 0 ? (
                                <p className="text-sm text-gray-500 text-center py-6">Nenhuma pendência identificada no momento.</p>
                            ) : (
                                permissionsSummary.pendingList.map((item, idx) => (
                                    <div key={idx} className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1">
                                        <div className="flex items-center justify-between">
                                            <span className="font-bold text-xs text-gray-900">{item.name}</span>
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">{item.department}</span>
                                        </div>
                                        <p className="text-xs text-amber-900 font-medium">{item.issue}</p>
                                        <div className="text-[11px] text-gray-500 font-mono">
                                            Usuário: {item.username} | E-mail: {item.email}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <div className="p-3 bg-gray-50 border-t flex justify-end gap-2">
                            <button
                                onClick={() => {
                                    setShowPendingModal(false);
                                    setAccessFilter('PENDING_ONLY');
                                }}
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition"
                            >
                                Filtrar na Tabela
                            </button>
                            <button
                                onClick={() => setShowPendingModal(false)}
                                className="px-3 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-semibold rounded-lg transition"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Controls Bar */}
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm space-y-4">
                {/* Quick Filter Pill Buttons */}
                <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-gray-100">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wider mr-1">Atalho Rápido:</span>
                    <button
                        onClick={() => setAccessFilter('ALL')}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                            accessFilter === 'ALL'
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                    >
                        Todos ({stats.total})
                    </button>
                    <button
                        onClick={() => setAccessFilter('SYNC_ONLY')}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1.5 ${
                            accessFilter === 'SYNC_ONLY'
                                ? 'bg-emerald-600 text-white ring-2 ring-emerald-300 shadow-sm'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                        }`}
                    >
                        <span>⚡</span> Com Permissão 'totvs:sync' ({stats.syncCount})
                    </button>
                    <button
                        onClick={() => setAccessFilter('MANAGE_ONLY')}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                            accessFilter === 'MANAGE_ONLY'
                                ? 'bg-blue-600 text-white ring-2 ring-blue-300 shadow-sm'
                                : 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
                        }`}
                    >
                        🛡️ Com Permissão 'totvs:manage' ({stats.manageCount})
                    </button>
                    <button
                        onClick={() => setAccessFilter('DENIED')}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                            accessFilter === 'DENIED'
                                ? 'bg-gray-700 text-white shadow-sm'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                    >
                        🚫 Sem Acesso TOTVS
                    </button>
                    {stats.pendingCount > 0 && (
                        <button
                            onClick={() => setAccessFilter('PENDING_ONLY')}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold transition flex items-center gap-1 ${
                                accessFilter === 'PENDING_ONLY'
                                    ? 'bg-amber-600 text-white ring-2 ring-amber-300 shadow-sm'
                                    : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                            }`}
                        >
                            <span>⚠️</span> Com Pendências ({stats.pendingCount})
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Search Input */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Buscar Colaborador</label>
                        <div className="relative">
                            <input
                                type="text"
                                placeholder="Nome, e-mail ou usuário..."
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            />
                            <svg className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                        </div>
                    </div>

                    {/* Department Filter */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Filtrar por Setor</label>
                        <select
                            value={selectedDepartment}
                            onChange={e => setSelectedDepartment(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        >
                            <option value="ALL">Todos os Setores ({departments.length})</option>
                            {departments.map(dept => (
                                <option key={dept} value={dept}>{dept}</option>
                            ))}
                        </select>
                    </div>

                    {/* Access Filter */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Status de Permissão RM</label>
                        <select
                            value={accessFilter}
                            onChange={e => setAccessFilter(e.target.value as any)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-medium"
                        >
                            <option value="ALL">Todos os Usuários</option>
                            <option value="SYNC_ONLY">⚡ Apenas 'totvs:sync' (Sincronização)</option>
                            <option value="MANAGE_ONLY">🛡️ Apenas 'totvs:manage' (Painel)</option>
                            <option value="ALLOWED">Qualquer Permissão TOTVS</option>
                            <option value="DENIED">Sem Acesso TOTVS</option>
                        </select>
                    </div>
                </div>

                {/* Bulk Actions */}
                {selectedUserIds.size > 0 && (
                    <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
                        <span className="text-xs font-bold text-blue-900">
                            {selectedUserIds.size} colaborador(es) selecionado(s)
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => handleBulkApply(true, true)}
                                disabled={isBulkSaving}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-bold transition shadow-sm disabled:opacity-50"
                            >
                                Conceder Acesso Total ao RM
                            </button>
                            <button
                                onClick={() => handleBulkApply(false, false)}
                                disabled={isBulkSaving}
                                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-bold transition shadow-sm disabled:opacity-50"
                            >
                                Bloquear Acesso ao RM
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Users Table */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="p-12 text-center text-gray-500 space-y-3">
                        <svg className="w-8 h-8 animate-spin mx-auto text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <p className="text-sm font-medium">Carregando usuários e permissões do banco de dados...</p>
                    </div>
                ) : filteredUsers.length === 0 ? (
                    <div className="p-12 text-center text-gray-500 space-y-2">
                        <p className="font-bold text-gray-700">Nenhum colaborador encontrado.</p>
                        <p className="text-xs">Tente ajustar seus termos de busca ou filtros.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                    <th className="p-3.5 w-10 text-center">
                                        <input
                                            type="checkbox"
                                            checked={selectedUserIds.size > 0 && selectedUserIds.size === filteredUsers.length}
                                            onChange={e => handleSelectAll(e.target.checked)}
                                            className="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                                        />
                                    </th>
                                    <th className="p-3.5">Colaborador / Usuário</th>
                                    <th className="p-3.5">Setor</th>
                                    <th className="p-3.5 text-center">Acesso Painel TOTVS (`totvs:manage`)</th>
                                    <th className="p-3.5 text-center">Executar Sincronização (`totvs:sync`)</th>
                                    <th className="p-3.5 text-right">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 text-sm">
                                {filteredUsers.map(user => {
                                    const isSelected = selectedUserIds.has(user.id);
                                    const isSaving = savingUserId === user.id;

                                    return (
                                        <tr key={user.id} className={`hover:bg-blue-50/40 transition-colors ${isSelected ? 'bg-blue-50/60' : ''}`}>
                                            <td className="p-3.5 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => handleToggleUserSelection(user.id)}
                                                    className="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                                                />
                                            </td>

                                            <td className="p-3.5">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-full bg-[#003366] text-white font-bold text-xs flex items-center justify-center shadow-sm">
                                                        {user.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-gray-900 flex items-center gap-2 flex-wrap">
                                                            {user.name}
                                                            {user.totvs_sync && (
                                                                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-xs">
                                                                    <span>⚡</span> totvs:sync
                                                                </span>
                                                            )}
                                                            {user.is_blocked && (
                                                                <span className="bg-red-100 text-red-700 text-[10px] font-bold px-1.5 py-0.5 rounded border border-red-200 uppercase">Bloqueado</span>
                                                            )}
                                                        </div>
                                                        <div className="text-xs text-gray-500 font-mono">@{user.username} &bull; {user.email}</div>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="p-3.5 text-gray-700">
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-800">
                                                    {user.department}
                                                </span>
                                            </td>

                                            {/* Toggle Manage */}
                                            <td className="p-3.5 text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => handleTogglePermission(user, 'totvs_manage')}
                                                    disabled={isSaving}
                                                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                                                        user.totvs_manage ? 'bg-blue-600' : 'bg-gray-200'
                                                    }`}
                                                >
                                                    <span
                                                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                                            user.totvs_manage ? 'translate-x-5' : 'translate-x-0'
                                                        }`}
                                                    />
                                                </button>
                                            </td>

                                            {/* Toggle Sync */}
                                            <td className="p-3.5 text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => handleTogglePermission(user, 'totvs_sync')}
                                                    disabled={isSaving}
                                                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                                                        user.totvs_sync ? 'bg-emerald-600' : 'bg-gray-200'
                                                    }`}
                                                >
                                                    <span
                                                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                                            user.totvs_sync ? 'translate-x-5' : 'translate-x-0'
                                                        }`}
                                                    />
                                                </button>
                                            </td>

                                            <td className="p-3.5 text-right">
                                                {user.totvs_manage || user.totvs_sync ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                        Liberado
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
                                                        Sem Acesso
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default TotvsPermissionsTab;
