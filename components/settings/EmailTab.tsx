import React, { useState, useEffect, useCallback } from 'react';
import { AppSettings, User, SystemRecoveryStatus, EmailQueueResponse } from '../../types';
import { SpinnerIcon, MailIcon, InformationCircleIcon, BoltIcon, CheckCircleIcon, UsersIcon, ClockIcon, SyncIcon, SendIcon } from '../Icons';

interface EmailTabProps {
    settings: AppSettings;
    handleInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
    canManageHrEmail: boolean;
    canManageSmtp: boolean;
    currentUser: User;
    apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
    showNotification: (message: string, type?: 'success' | 'error') => void;
}

const EmailTab: React.FC<EmailTabProps> = ({ settings, handleInputChange, canManageHrEmail, canManageSmtp, currentUser, apiFetch, showNotification }) => {
    const [isTestingSmtp, setIsTestingSmtp] = useState(false);
    const [isTestingRecovery, setIsTestingRecovery] = useState(false);
    const [recoveryStatus, setRecoveryStatus] = useState<SystemRecoveryStatus | null>(null);
    const [isLoadingRecoveryStatus, setIsLoadingRecoveryStatus] = useState(false);
    const [showRecipientsModal, setShowRecipientsModal] = useState(false);

    // Email Contingency Queue state
    const [emailQueue, setEmailQueue] = useState<EmailQueueResponse | null>(null);
    const [isLoadingQueue, setIsLoadingQueue] = useState(false);
    const [isCheckingSmtp, setIsCheckingSmtp] = useState(false);
    const [isProcessingQueue, setIsProcessingQueue] = useState(false);
    const [retryingItemId, setRetryingItemId] = useState<number | null>(null);
    const [isClearingQueue, setIsClearingQueue] = useState(false);

    const baseInputClasses = "mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-blue-100 text-gray-900 disabled:bg-gray-200 disabled:cursor-not-allowed";

    const authType = settings.smtpAuthType || 'password';
    const oauthProvider = settings.smtpOAuthProvider || 'google';

    const isStrictSuperAdmin = Boolean(currentUser?.is_super_admin || currentUser?.username === 'super.admin');
    const isPowerAlertEnabled = settings.system_recovery_email_enabled === 1 || settings.system_recovery_email_enabled === true || (settings.system_recovery_email_enabled as any) === '1';
    const isNetworkAlertEnabled = settings.system_recovery_network_email_enabled === 1 || settings.system_recovery_network_email_enabled === true || (settings.system_recovery_network_email_enabled as any) === '1';

    const fetchRecoveryStatus = useCallback(async () => {
        if (!isStrictSuperAdmin) return;
        setIsLoadingRecoveryStatus(true);
        try {
            const data = await apiFetch('/settings/system-recovery/status');
            if (data) {
                setRecoveryStatus(data);
            }
        } catch (error) {
            console.error('Erro ao buscar status do monitor de recuperação:', error);
        } finally {
            setIsLoadingRecoveryStatus(false);
        }
    }, [apiFetch, isStrictSuperAdmin]);

    const fetchEmailQueue = useCallback(async () => {
        setIsLoadingQueue(true);
        try {
            const data = await apiFetch('/settings/email-queue');
            if (data) {
                setEmailQueue(data);
            }
        } catch (error) {
            console.error('Erro ao buscar fila de contingência de e-mails:', error);
        } finally {
            setIsLoadingQueue(false);
        }
    }, [apiFetch]);

    useEffect(() => {
        if (isStrictSuperAdmin) {
            fetchRecoveryStatus();
        }
        fetchEmailQueue();
    }, [fetchRecoveryStatus, fetchEmailQueue, isStrictSuperAdmin]);

    const handleToggleBooleanSetting = (name: 'system_recovery_email_enabled' | 'system_recovery_network_email_enabled', nextValue: boolean) => {
        if (!isStrictSuperAdmin) return;
        const syntheticEvent = {
            target: {
                name,
                type: 'checkbox',
                checked: nextValue,
                value: nextValue ? '1' : '0'
            }
        } as unknown as React.ChangeEvent<HTMLInputElement>;
        handleInputChange(syntheticEvent);
    };

    const handleTestSmtp = async () => {
        setIsTestingSmtp(true);
        try {
            const result = await apiFetch('/settings/test-smtp', {
                method: 'POST',
                body: JSON.stringify({
                    settings: settings,
                    recipientEmail: currentUser.email
                })
            });
            showNotification(result.message, 'success');
        } catch (error: any) {
            showNotification(error.message, 'error');
        } finally {
            setIsTestingSmtp(false);
        }
    };

    const [isProbingNetwork, setIsProbingNetwork] = useState(false);

    const handleTestSystemRecovery = async (outageType: 'POWER' | 'NETWORK' = 'POWER') => {
        setIsTestingRecovery(true);
        try {
            const result = await apiFetch('/settings/system-recovery/test-notification', {
                method: 'POST',
                body: JSON.stringify({
                    isTest: true,
                    customRecipient: currentUser.email || null,
                    customMessage: settings.system_recovery_custom_message || null,
                    outageType
                })
            });
            showNotification(result.message || 'Notificação de teste enviada com sucesso!', 'success');
            fetchRecoveryStatus();
        } catch (error: any) {
            showNotification(error.message || 'Falha ao enviar e-mail de teste.', 'error');
        } finally {
            setIsTestingRecovery(false);
        }
    };

    const handleTestNetworkProbe = async () => {
        setIsProbingNetwork(true);
        try {
            const result = await apiFetch('/settings/system-recovery/network-test');
            if (result && result.connected) {
                showNotification(`✓ Conexão de rede ativa! Latência: ${result.latencyMs}ms (Alvo: ${result.target})`, 'success');
            } else {
                showNotification('⚠️ A rede externa não respondeu ao teste.', 'error');
            }
            fetchRecoveryStatus();
        } catch (error: any) {
            showNotification(error.message || 'Falha ao testar conectividade de rede.', 'error');
        } finally {
            setIsProbingNetwork(false);
        }
    };

    const handleCheckSmtpHealth = async () => {
        setIsCheckingSmtp(true);
        try {
            const result = await apiFetch('/settings/email-queue/check-smtp', { method: 'POST' });
            if (result?.online) {
                showNotification(`✓ Provedor SMTP (${result.host}) está estável e respondendo em ${result.latencyMs}ms!`, 'success');
            } else {
                showNotification(`⚠️ Provedor SMTP (${result?.host || 'configurado'}) ainda instável: ${result?.error || 'Sem resposta'}`, 'error');
            }
            fetchEmailQueue();
        } catch (error: any) {
            showNotification(error.message || 'Erro ao verificar saúde do servidor SMTP.', 'error');
        } finally {
            setIsCheckingSmtp(false);
        }
    };

    const handleProcessQueue = async () => {
        setIsProcessingQueue(true);
        try {
            const result = await apiFetch('/settings/email-queue/process', { method: 'POST' });
            showNotification(result?.message || 'Processamento da fila concluído.', result?.smtpOnline === false ? 'error' : 'success');
            fetchEmailQueue();
        } catch (error: any) {
            showNotification(error.message || 'Erro ao processar fila de e-mails.', 'error');
        } finally {
            setIsProcessingQueue(false);
        }
    };

    const handleRetryQueueItem = async (id: number) => {
        setRetryingItemId(id);
        try {
            const result = await apiFetch(`/settings/email-queue/${id}/retry`, { method: 'POST' });
            showNotification(result?.message || 'Tentativa de reenvio executada.', result?.smtpOnline === false || result?.sent === 0 ? 'error' : 'success');
            fetchEmailQueue();
        } catch (error: any) {
            showNotification(error.message || 'Erro ao tentar reenviar e-mail da fila.', 'error');
        } finally {
            setRetryingItemId(null);
        }
    };

    const handleDeleteQueueItem = async (id: number) => {
        try {
            await apiFetch(`/settings/email-queue/${id}`, { method: 'DELETE' });
            showNotification('Registro removido da fila de e-mails.', 'success');
            fetchEmailQueue();
        } catch (error: any) {
            showNotification(error.message || 'Erro ao remover item da fila.', 'error');
        }
    };

    const handleClearCompletedQueue = async () => {
        setIsClearingQueue(true);
        try {
            const result = await apiFetch('/settings/email-queue/clear-completed', { method: 'POST' });
            showNotification(result?.message || 'Histórico concluído limpo.', 'success');
            fetchEmailQueue();
        } catch (error: any) {
            showNotification(error.message || 'Erro ao limpar histórico concluído.', 'error');
        } finally {
            setIsClearingQueue(false);
        }
    };

    const formatDateTime = (dateStr: string | null | undefined) => {
        if (!dateStr) return '--';
        try {
            return new Date(dateStr).toLocaleString('pt-BR');
        } catch {
            return dateStr;
        }
    };

    const isQueueEnabled = settings.email_queue_enabled !== false && settings.email_queue_enabled !== 0;

    return (
        <div className="space-y-6">
            <div>
                <h3 className="text-lg font-semibold text-gray-800">Configurações de E-mail e Autenticação</h3>
                <p className="text-sm text-gray-500">Configure o destinatário das notificações, o servidor SMTP e os métodos de autenticação (Senha de App ou OAuth 2.0).</p>
                
                <div className="mt-4">
                    <label htmlFor="hrEmail" className="block text-sm font-medium text-gray-700">E-mail do RH (Destinatário Padrão dos Alertas e Notificações)</label>
                    <input 
                        type="email" 
                        id="hrEmail" 
                        name="hrEmail" 
                        value={settings.hrEmail || ''} 
                        onChange={handleInputChange} 
                        className={`${baseInputClasses} max-w-md`} 
                        disabled={!canManageHrEmail} 
                    />
                </div>

                <div className="p-5 border border-gray-200 rounded-xl space-y-5 mt-5 bg-white shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                        <div>
                            <h4 className="font-bold text-gray-800 text-base">Servidor de E-mail (SMTP & Autenticação)</h4>
                            <p className="text-xs text-gray-500">Defina o tipo de autenticação exigido pelo seu provedor (Google, Office 365, etc.)</p>
                        </div>
                        <button 
                            onClick={handleTestSmtp} 
                            disabled={!canManageSmtp || isTestingSmtp} 
                            className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition disabled:opacity-50 shadow-sm"
                        >
                            {isTestingSmtp ? <SpinnerIcon className="w-4 h-4 animate-spin" /> : <MailIcon className="w-4 h-4" />}
                            {isTestingSmtp ? 'Enviando E-mail de Teste...' : 'Testar Envio de E-mail'}
                        </button>
                    </div>

                    {/* Seleção do Tipo de Autenticação */}
                    <div>
                        <label htmlFor="smtpAuthType" className="block text-sm font-bold text-gray-700 mb-1">
                            Método de Autenticação de E-mail
                        </label>
                        <select
                            id="smtpAuthType"
                            name="smtpAuthType"
                            value={authType}
                            onChange={handleInputChange}
                            className={baseInputClasses}
                            disabled={!canManageSmtp}
                        >
                            <option value="password">🔑 Senha Padrão SMTP (Autenticação Básica)</option>
                            <option value="app_password">📲 Senha de Aplicativo / App Password (Gmail / Office 365 / Yahoo)</option>
                            <option value="oauth2">🔐 OAuth 2.0 (Google Workspace / Microsoft Azure / Office 365)</option>
                        </select>
                    </div>

                    {/* Servidor / Porta / Criptografia comuns */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 p-3.5 rounded-lg border border-gray-200">
                        <div>
                            <label htmlFor="smtpHost" className="block text-xs font-semibold text-gray-600 uppercase">Servidor SMTP</label>
                            <input 
                                type="text" 
                                id="smtpHost" 
                                name="smtpHost" 
                                placeholder={authType === 'oauth2' && oauthProvider === 'google' ? 'smtp.gmail.com' : 'smtp.exemplo.com'} 
                                value={settings.smtpHost || ''} 
                                onChange={handleInputChange} 
                                className={baseInputClasses} 
                                disabled={!canManageSmtp}
                            />
                        </div>
                        <div>
                            <label htmlFor="smtpPort" className="block text-xs font-semibold text-gray-600 uppercase">Porta SMTP</label>
                            <input 
                                type="number" 
                                id="smtpPort" 
                                name="smtpPort" 
                                value={settings.smtpPort || 587} 
                                onChange={handleInputChange} 
                                className={baseInputClasses} 
                                disabled={!canManageSmtp}
                            />
                        </div>
                        <div>
                            <label htmlFor="smtpEncryption" className="block text-xs font-semibold text-gray-600 uppercase">Criptografia</label>
                            <select 
                                id="smtpEncryption" 
                                name="smtpEncryption" 
                                value={settings.smtpEncryption || 'starttls'} 
                                onChange={handleInputChange} 
                                className={baseInputClasses} 
                                disabled={!canManageSmtp}
                            >
                                <option value="none">Nenhuma</option>
                                <option value="ssl">SSL/TLS (Porta 465)</option>
                                <option value="starttls">STARTTLS (Porta 587)</option>
                            </select>
                        </div>
                    </div>

                    {/* CONTEÚDO 1: SENHA PADRÃO OU SENHA DE APP */}
                    {(authType === 'password' || authType === 'app_password') && (
                        <div className="space-y-4 border-t border-gray-100 pt-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="smtpUser" className="block text-sm font-medium text-gray-700">
                                        E-mail do Remetente / Usuário SMTP
                                    </label>
                                    <input 
                                        type="text" 
                                        id="smtpUser" 
                                        name="smtpUser" 
                                        placeholder="notificacoes@empresa.exemplo.br" 
                                        value={settings.smtpUser || ''} 
                                        onChange={handleInputChange} 
                                        className={baseInputClasses} 
                                        disabled={!canManageSmtp}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="smtpPass" className="block text-sm font-medium text-gray-700">
                                        {authType === 'app_password' ? 'Senha de Aplicativo (16 caracteres sem espaços)' : 'Senha do E-mail'}
                                    </label>
                                    <input 
                                        type="password" 
                                        id="smtpPass" 
                                        name="smtpPass" 
                                        placeholder={authType === 'app_password' ? 'xxxx xxxx xxxx xxxx' : '••••••••'} 
                                        value={settings.smtpPass || ''} 
                                        onChange={handleInputChange} 
                                        className={baseInputClasses} 
                                        disabled={!canManageSmtp}
                                    />
                                </div>
                            </div>

                            {authType === 'app_password' && (
                                <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 space-y-1.5">
                                    <div className="flex items-center gap-1.5 font-bold text-blue-800">
                                        <InformationCircleIcon className="w-4 h-4 text-blue-600" /> Como gerar uma Senha de Aplicativo (App Password):
                                    </div>
                                    <ul className="list-disc list-inside space-y-1 pl-1 text-blue-800">
                                        <li><strong>Gmail / Google Workspace:</strong> Acesse sua Conta Google -&gt; <em>Segurança</em> -&gt; Ative a <em>Verificação em duas etapas</em> -&gt; Pesquise por <em>Senhas de app</em> -&gt; Gere uma senha de 16 letras para o app e cole acima.</li>
                                        <li><strong>Microsoft 365 / Outlook:</strong> Acesse Seguranca da Conta -&gt; <em>Opções de segurança avançadas</em> -&gt; <em>Senhas de aplicativo</em> -&gt; Criar nova senha de app.</li>
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}

                    {/* CONTEÚDO 2: OAUTH 2.0 (GOOGLE WORKSPACE / MICROSOFT AZURE) */}
                    {authType === 'oauth2' && (
                        <div className="space-y-4 border-t border-gray-200 pt-4 bg-slate-50 p-4 rounded-xl">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-gray-800">🔐 Configurações do Provedor OAuth 2.0</span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="smtpOAuthProvider" className="block text-xs font-bold text-gray-700 uppercase">
                                        Provedor OAuth 2.0
                                    </label>
                                    <select
                                        id="smtpOAuthProvider"
                                        name="smtpOAuthProvider"
                                        value={oauthProvider}
                                        onChange={handleInputChange}
                                        className={baseInputClasses}
                                        disabled={!canManageSmtp}
                                    >
                                        <option value="google">Google Workspace / Gmail OAuth2 API</option>
                                        <option value="microsoft">Microsoft 365 / Azure AD / Outlook OAuth2</option>
                                        <option value="custom">Servidor OAuth 2.0 Personalizado</option>
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="smtpUser" className="block text-xs font-bold text-gray-700 uppercase">
                                        E-mail da Conta OAuth2 (Remetente)
                                    </label>
                                    <input 
                                        type="email" 
                                        id="smtpUser" 
                                        name="smtpUser" 
                                        placeholder="notificacoes@empresa.exemplo.br" 
                                        value={settings.smtpUser || ''} 
                                        onChange={handleInputChange} 
                                        className={baseInputClasses} 
                                        disabled={!canManageSmtp}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="smtpOAuthClientId" className="block text-xs font-bold text-gray-700 uppercase">
                                        ID do Cliente (Client ID)
                                    </label>
                                    <input 
                                        type="text" 
                                        id="smtpOAuthClientId" 
                                        name="smtpOAuthClientId" 
                                        placeholder="xxxx-xxxx.apps.googleusercontent.com" 
                                        value={settings.smtpOAuthClientId || ''} 
                                        onChange={handleInputChange} 
                                        className={baseInputClasses} 
                                        disabled={!canManageSmtp}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="smtpOAuthClientSecret" className="block text-xs font-bold text-gray-700 uppercase">
                                        Chave Secreta do Cliente (Client Secret)
                                    </label>
                                    <input 
                                        type="password" 
                                        id="smtpOAuthClientSecret" 
                                        name="smtpOAuthClientSecret" 
                                        placeholder="GOCSPX-xxxxxxxx" 
                                        value={settings.smtpOAuthClientSecret || ''} 
                                        onChange={handleInputChange} 
                                        className={baseInputClasses} 
                                        disabled={!canManageSmtp}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="smtpOAuthRefreshToken" className="block text-xs font-bold text-gray-700 uppercase">
                                        Token de Atualização (Refresh Token)
                                    </label>
                                    <input 
                                        type="password" 
                                        id="smtpOAuthRefreshToken" 
                                        name="smtpOAuthRefreshToken" 
                                        placeholder="1//04xxxxxxxx-xxxxxxxx" 
                                        value={settings.smtpOAuthRefreshToken || ''} 
                                        onChange={handleInputChange} 
                                        className={baseInputClasses} 
                                        disabled={!canManageSmtp}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="smtpOAuthAccessToken" className="block text-xs font-bold text-gray-700 uppercase">
                                        Token de Acesso Temporário (Access Token - Opcional)
                                    </label>
                                    <input 
                                        type="password" 
                                        id="smtpOAuthAccessToken" 
                                        name="smtpOAuthAccessToken" 
                                        placeholder="ya29.a0xxxxxxxx" 
                                        value={settings.smtpOAuthAccessToken || ''} 
                                        onChange={handleInputChange} 
                                        className={baseInputClasses} 
                                        disabled={!canManageSmtp}
                                    />
                                </div>
                            </div>

                            {oauthProvider === 'microsoft' && (
                                <div>
                                    <label htmlFor="smtpOAuthTenantId" className="block text-xs font-bold text-gray-700 uppercase">
                                        ID do Inquilino Azure (Tenant ID - Microsoft 365)
                                    </label>
                                    <input 
                                        type="text" 
                                        id="smtpOAuthTenantId" 
                                        name="smtpOAuthTenantId" 
                                        placeholder="00000000-0000-0000-0000-000000000000 ou 'common'" 
                                        value={settings.smtpOAuthTenantId || ''} 
                                        onChange={handleInputChange} 
                                        className={baseInputClasses} 
                                        disabled={!canManageSmtp}
                                    />
                                </div>
                            )}

                            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                                <span className="font-bold">💡 Instruções para OAuth 2.0:</span>
                                <p>
                                    O OAuth 2.0 permite o envio de e-mails seguros sem armazenar a senha da conta principal. 
                                    {oauthProvider === 'google' ? ' Obtenha o Client ID e Client Secret no Google Cloud Console (APIs & Serviços -> Credenciais OAuth 2.0).' : ' Obtenha as credenciais no Portal do Azure (Registro de Aplicativos -> Permissões de API SMTP.Send).' }
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* SEÇÃO: FILA DE CONTINGÊNCIA E REENVIO AUTOMÁTICO (INSTABILIDADE SMTP / OUTLOOK 365) */}
            <div className="p-5 border border-indigo-200 bg-indigo-50/30 rounded-xl space-y-5 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-indigo-200 pb-3">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-100 rounded-lg text-indigo-700">
                            <ClockIcon className="w-6 h-6" />
                        </div>
                        <div>
                            <h4 className="font-bold text-gray-800 text-base flex flex-wrap items-center gap-2">
                                Fila de Contingência e Reenvio Automático (Instabilidade SMTP / Outlook 365)
                                {emailQueue?.smtpStatus === 'ONLINE' && (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                                        Provedor Estável
                                    </span>
                                )}
                                {emailQueue?.smtpStatus === 'UNSTABLE' && (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-300">
                                        <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                                        Provedor Instável / Offline
                                    </span>
                                )}
                                {(!emailQueue || emailQueue.smtpStatus === 'UNKNOWN') && (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 border border-gray-300">
                                        Aguardando Verificação
                                    </span>
                                )}
                            </h4>
                            <p className="text-xs text-gray-600">
                                Se o serviço de e-mail (ex: Microsoft 365 / Outlook, Gmail) apresentar instabilidade no momento do envio, os e-mails são guardados em fila segura e disparados automaticamente assim que o provedor estabilizar.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleCheckSmtpHealth}
                            disabled={isCheckingSmtp || !canManageSmtp}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200 rounded-lg shadow-sm transition disabled:opacity-50"
                        >
                            {isCheckingSmtp ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <SyncIcon className="w-3.5 h-3.5" />}
                            {isCheckingSmtp ? 'Verificando...' : 'Verificar Provedor SMTP'}
                        </button>
                        <button
                            type="button"
                            onClick={handleProcessQueue}
                            disabled={isProcessingQueue || !canManageSmtp}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition disabled:opacity-50"
                        >
                            {isProcessingQueue ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <SendIcon className="w-3.5 h-3.5" />}
                            {isProcessingQueue ? 'Processando...' : `Processar Fila (${emailQueue?.pendingCount ?? 0})`}
                        </button>
                    </div>
                </div>

                {/* Ativação e Parâmetros da Fila */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex items-start gap-3 bg-white p-4 rounded-lg border border-gray-200">
                        <input
                            type="checkbox"
                            id="email_queue_enabled"
                            name="email_queue_enabled"
                            checked={isQueueEnabled}
                            onChange={handleInputChange}
                            disabled={!canManageSmtp}
                            className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div className="text-sm">
                            <label htmlFor="email_queue_enabled" className="font-bold text-gray-900 cursor-pointer">
                                Ativar Fila de Contingência Automática
                            </label>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Evita perda de notificações, relatórios ao RH e aprovações caso o Microsoft 365 / SMTP caia temporariamente.
                            </p>
                        </div>
                    </div>

                    <div className="bg-white p-4 rounded-lg border border-gray-200">
                        <label htmlFor="email_queue_retry_interval_minutes" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                            Intervalo de Verificação e Reenvio
                        </label>
                        <select
                            id="email_queue_retry_interval_minutes"
                            name="email_queue_retry_interval_minutes"
                            value={settings.email_queue_retry_interval_minutes ?? 5}
                            onChange={handleInputChange}
                            disabled={!canManageSmtp || !isQueueEnabled}
                            className={baseInputClasses}
                        >
                            <option value={1}>A cada 1 minuto (Monitoramento rápido)</option>
                            <option value={2}>A cada 2 minutos</option>
                            <option value={5}>A cada 5 minutos (Recomendado)</option>
                            <option value={10}>A cada 10 minutos</option>
                            <option value={15}>A cada 15 minutos</option>
                            <option value={30}>A cada 30 minutos</option>
                        </select>
                        <p className="text-[11px] text-gray-500 mt-1">Frequência em que o servidor testa o SMTP para liberar a fila.</p>
                    </div>

                    <div className="bg-white p-4 rounded-lg border border-gray-200">
                        <label htmlFor="email_queue_max_retries" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                            Limite Máximo de Tentativas por E-mail
                        </label>
                        <select
                            id="email_queue_max_retries"
                            name="email_queue_max_retries"
                            value={settings.email_queue_max_retries ?? 72}
                            onChange={handleInputChange}
                            disabled={!canManageSmtp || !isQueueEnabled}
                            className={baseInputClasses}
                        >
                            <option value={12}>12 tentativas (~1 hora com intervalo de 5 min)</option>
                            <option value={24}>24 tentativas (~2 horas)</option>
                            <option value={72}>72 tentativas (~6 horas - Recomendado para Outlook 365)</option>
                            <option value={144}>144 tentativas (~12 horas)</option>
                            <option value={288}>288 tentativas (~24 horas)</option>
                            <option value={0}>Ilimitado (Tentar até o provedor voltar)</option>
                        </select>
                        <p className="text-[11px] text-gray-500 mt-1">Após atingir o limite, o item permanece salvo para reenvio manual.</p>
                    </div>
                </div>

                {/* Painel de Resumo + Último Erro SMTP */}
                {emailQueue && (
                    <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-3.5 rounded-lg border border-gray-200 text-xs">
                            <div>
                                <span className="text-gray-500 block font-medium">Na Fila (Pendentes):</span>
                                <span className={`font-bold text-base ${emailQueue.pendingCount > 0 ? 'text-amber-600' : 'text-gray-800'}`}>
                                    {emailQueue.pendingCount}
                                </span>
                            </div>
                            <div>
                                <span className="text-gray-500 block font-medium">Enviados após Retorno:</span>
                                <span className="font-bold text-base text-emerald-700">{emailQueue.sentCount}</span>
                            </div>
                            <div>
                                <span className="text-gray-500 block font-medium">Expirados / Falha Limite:</span>
                                <span className={`font-bold text-base ${emailQueue.failedCount > 0 ? 'text-red-600' : 'text-gray-800'}`}>
                                    {emailQueue.failedCount}
                                </span>
                            </div>
                            <div>
                                <span className="text-gray-500 block font-medium">Última Checagem SMTP:</span>
                                <span className="font-semibold text-gray-800 mt-0.5 block">
                                    {formatDateTime(emailQueue.lastSmtpCheck)}
                                </span>
                            </div>
                        </div>

                        {emailQueue.lastError && emailQueue.smtpStatus === 'UNSTABLE' && (
                            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                                <span className="font-bold">Última instabilidade detectada ({emailQueue.smtpHost}): </span>
                                <span className="font-mono break-all">{emailQueue.lastError}</span>
                            </div>
                        )}

                        {/* Tabela da Caixa de Saída (Outbox) */}
                        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 border-b border-gray-200">
                                <span className="text-xs font-bold text-gray-700 uppercase">
                                    Caixa de Saída e Contingência ({emailQueue.items.length} registros recentes)
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={fetchEmailQueue}
                                        disabled={isLoadingQueue}
                                        className="text-xs text-blue-600 hover:underline font-medium"
                                    >
                                        {isLoadingQueue ? 'Atualizando...' : 'Atualizar Lista'}
                                    </button>
                                    {(emailQueue.sentCount > 0) && (
                                        <button
                                            type="button"
                                            onClick={handleClearCompletedQueue}
                                            disabled={isClearingQueue || !canManageSmtp}
                                            className="text-xs text-gray-600 hover:text-red-600 font-medium border-l border-gray-300 pl-2"
                                        >
                                            {isClearingQueue ? 'Limpando...' : 'Limpar Enviados'}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {emailQueue.items.length === 0 ? (
                                <div className="p-6 text-center text-xs text-gray-500">
                                    Nenhum e-mail retido na fila de contingência no momento. Todos os envios recentes ocorreram normalmente.
                                </div>
                            ) : (
                                <div className="overflow-x-auto max-h-64 overflow-y-auto">
                                    <table className="min-w-full divide-y divide-gray-200 text-xs">
                                        <thead className="bg-gray-50 sticky top-0">
                                            <tr>
                                                <th className="px-3 py-2 text-left font-semibold text-gray-600">Assunto / Contexto</th>
                                                <th className="px-3 py-2 text-left font-semibold text-gray-600">Destinatário</th>
                                                <th className="px-3 py-2 text-left font-semibold text-gray-600">Status</th>
                                                <th className="px-3 py-2 text-left font-semibold text-gray-600">Tentativas</th>
                                                <th className="px-3 py-2 text-left font-semibold text-gray-600">Próx. Tentativa / Envio</th>
                                                <th className="px-3 py-2 text-right font-semibold text-gray-600">Ações</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {emailQueue.items.map((item) => (
                                                <tr key={item.id} className="hover:bg-gray-50">
                                                    <td className="px-3 py-2 max-w-[220px]">
                                                        <div className="font-semibold text-gray-800 truncate" title={item.subject}>
                                                            {item.subject}
                                                        </div>
                                                        <div className="text-[11px] text-gray-500 truncate" title={item.context_label || item.email_type}>
                                                            {item.context_label || item.email_type} {item.has_attachments ? '📎 Anexo' : ''}
                                                        </div>
                                                        {item.last_error && item.status !== 'SENT' && (
                                                            <div className="text-[10px] text-red-600 truncate mt-0.5" title={item.last_error}>
                                                                Erro: {item.last_error}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 max-w-[160px] truncate text-gray-700" title={item.recipient_to}>
                                                        {item.recipient_to}
                                                    </td>
                                                    <td className="px-3 py-2 whitespace-nowrap">
                                                        {item.status === 'SENT' && (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                                                                Enviado
                                                            </span>
                                                        )}
                                                        {(item.status === 'PENDING' || item.status === 'RETRYING') && (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                                                                Na Fila
                                                            </span>
                                                        )}
                                                        {item.status === 'FAILED' && (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-800">
                                                                Falha Limite
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 whitespace-nowrap text-gray-600">
                                                        {item.attempts}/{item.max_attempts === 0 ? '∞' : item.max_attempts}
                                                    </td>
                                                    <td className="px-3 py-2 whitespace-nowrap text-gray-600">
                                                        {item.status === 'SENT' ? formatDateTime(item.sent_at) : formatDateTime(item.next_retry_at)}
                                                    </td>
                                                    <td className="px-3 py-2 whitespace-nowrap text-right space-x-2">
                                                        {item.status !== 'SENT' && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRetryQueueItem(item.id)}
                                                                disabled={retryingItemId === item.id || !canManageSmtp}
                                                                className="text-indigo-600 hover:text-indigo-800 font-semibold disabled:opacity-50"
                                                            >
                                                                {retryingItemId === item.id ? 'Enviando...' : 'Reenviar'}
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteQueueItem(item.id)}
                                                            disabled={!canManageSmtp}
                                                            className="text-red-600 hover:text-red-800 font-semibold disabled:opacity-50"
                                                        >
                                                            Remover
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* SEÇÃO: NOTIFICAÇÃO DE QUEDA E RESTABELECIMENTO DO SISTEMA (EXCLUSIVO SUPER_ADMIN) */}
            {isStrictSuperAdmin ? (
            <div className="p-5 border border-amber-200 bg-amber-50/30 rounded-xl space-y-5 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200 pb-3">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-amber-100 rounded-lg text-amber-600">
                            <BoltIcon className="w-6 h-6" />
                        </div>
                        <div>
                            <h4 className="font-bold text-gray-800 text-base flex flex-wrap items-center gap-2">
                                Notificações de Energia e Rede (Acesso Exclusivo SUPER_ADMIN)
                                {(isPowerAlertEnabled || isNetworkAlertEnabled) ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                        Monitor Ativo
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
                                        Desativado (Padrão)
                                    </span>
                                )}
                            </h4>
                            <p className="text-xs text-gray-600">
                                Desabilitadas por padrão. Quando ativadas pelo SUPER_ADMIN, enviam alertas automáticos por e-mail após restabelecimento de energia ou rede sem impactar os demais agendadores.
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowRecipientsModal(true)}
                            disabled={!isStrictSuperAdmin}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-300 rounded-lg shadow-sm transition disabled:opacity-50"
                        >
                            <UsersIcon className="w-4 h-4 text-gray-500" />
                            Destinatários ({recoveryStatus?.recipientsCount?.total ?? 0})
                        </button>
                        <button
                            type="button"
                            onClick={handleTestNetworkProbe}
                            disabled={isProbingNetwork || !isStrictSuperAdmin}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg shadow-sm transition disabled:opacity-50"
                            title="Testa a conectividade de DNS e socket TCP externo agora"
                        >
                            {isProbingNetwork ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <span>🌐</span>}
                            {isProbingNetwork ? 'Testando Rede...' : 'Testar Rede'}
                        </button>
                        <button
                            type="button"
                            onClick={() => handleTestSystemRecovery('POWER')}
                            disabled={isTestingRecovery || !isStrictSuperAdmin}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm transition disabled:opacity-50"
                        >
                            {isTestingRecovery ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <MailIcon className="w-3.5 h-3.5" />}
                            Testar Aviso (Energia)
                        </button>
                        <button
                            type="button"
                            onClick={() => handleTestSystemRecovery('NETWORK')}
                            disabled={isTestingRecovery || !isStrictSuperAdmin}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition disabled:opacity-50"
                        >
                            {isTestingRecovery ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <span>🌐</span>}
                            Testar Aviso (Rede)
                        </button>
                    </div>
                </div>

                {/* Card de Diagnóstico do Monitor */}
                {recoveryStatus && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white p-3.5 rounded-lg border border-gray-200 text-xs">
                        <div>
                            <span className="text-gray-500 block font-medium">Servidor e Sistema:</span>
                            <span className={`font-bold flex items-center gap-1 mt-0.5 ${isPowerAlertEnabled ? 'text-emerald-700' : 'text-slate-500'}`}>
                                <CheckCircleIcon className={`w-4 h-4 ${isPowerAlertEnabled ? 'text-emerald-600' : 'text-slate-400'}`} />
                                {isPowerAlertEnabled ? 'Monitoramento de Energia Ativo' : 'Monitor de Energia Desativado'}
                            </span>
                        </div>
                        <div>
                            <span className="text-gray-500 block font-medium">Conectividade Externa (Rede/Internet):</span>
                            <span className={`font-bold flex items-center gap-1 mt-0.5 ${
                                !isNetworkAlertEnabled || recoveryStatus.networkStatus === 'DISABLED'
                                    ? 'text-slate-500'
                                    : recoveryStatus.networkStatus === 'ONLINE'
                                        ? 'text-blue-700'
                                        : 'text-red-600'
                            }`}>
                                <span className={`w-2 h-2 rounded-full ${
                                    !isNetworkAlertEnabled || recoveryStatus.networkStatus === 'DISABLED'
                                        ? 'bg-slate-400'
                                        : recoveryStatus.networkStatus === 'ONLINE'
                                            ? 'bg-blue-600'
                                            : 'bg-red-500'
                                }`}></span>
                                {!isNetworkAlertEnabled || recoveryStatus.networkStatus === 'DISABLED'
                                    ? 'Monitor de Rede Desativado'
                                    : recoveryStatus.networkStatus === 'ONLINE'
                                        ? `Online (~${recoveryStatus.networkLatencyMs ?? 25}ms)`
                                        : 'Offline / Sem Conexão'}
                            </span>
                        </div>
                        <div>
                            <span className="text-gray-500 block font-medium">Uptime Contínuo:</span>
                            <span className="text-gray-800 font-semibold mt-0.5 block">
                                {Math.floor(recoveryStatus.uptimeSeconds / 3600)}h {Math.floor((recoveryStatus.uptimeSeconds % 3600) / 60)}min
                            </span>
                        </div>
                        <div>
                            <span className="text-gray-500 block font-medium">Últimas Interrupções:</span>
                            <span className="text-gray-800 font-medium mt-0.5 block leading-tight">
                                {recoveryStatus.lastDowntimeMinutes > 0 ? `Queda Servidor: ~${recoveryStatus.lastDowntimeMinutes}m` : 'Servidor: 0 quedas'}<br />
                                {recoveryStatus.lastNetworkDowntimeMinutes > 0 ? `Queda Rede: ~${recoveryStatus.lastNetworkDowntimeMinutes}m` : 'Rede: estável'}
                            </span>
                        </div>
                    </div>
                )}

                {/* Interruptores Individuais de Energia e Rede (Desabilitados por padrão) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Toggle Queda de Energia / Servidor */}
                    <div className="flex items-start justify-between gap-3 bg-white p-4 rounded-lg border border-gray-200">
                        <div className="text-sm">
                            <span className="font-bold text-gray-900 block">
                                ⚡ Notificação de Queda de Energia / Servidor
                            </span>
                            <p className="text-xs text-gray-500 mt-1">
                                Desabilitada por padrão. Quando ativada, dispara e-mail automático quando o servidor reiniciar após interrupção inesperada de energia.
                            </p>
                            <span className={`inline-block mt-2 text-[11px] font-semibold ${isPowerAlertEnabled ? 'text-emerald-700' : 'text-slate-500'}`}>
                                Status: {isPowerAlertEnabled ? 'Habilitada' : 'Desabilitada (Padrão)'}
                            </span>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={isPowerAlertEnabled}
                            aria-label="Habilitar notificação de queda de energia"
                            disabled={!isStrictSuperAdmin}
                            onClick={() => handleToggleBooleanSetting('system_recovery_email_enabled', !isPowerAlertEnabled)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:opacity-50 ${
                                isPowerAlertEnabled ? 'bg-amber-600' : 'bg-gray-300'
                            }`}
                        >
                            <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
                                    isPowerAlertEnabled ? 'translate-x-5' : 'translate-x-0'
                                }`}
                            />
                        </button>
                    </div>

                    {/* Toggle Queda de Rede / Internet */}
                    <div className="flex items-start justify-between gap-3 bg-white p-4 rounded-lg border border-gray-200">
                        <div className="text-sm">
                            <span className="font-bold text-gray-900 block">
                                🌐 Notificação de Queda de Rede / Internet
                            </span>
                            <p className="text-xs text-gray-500 mt-1">
                                Desabilitada por padrão. Quando ativada, monitora a conectividade externa e dispara avisos (incluindo alertas visuais no navegador) ao detectar queda/retorno de rede.
                            </p>
                            <span className={`inline-block mt-2 text-[11px] font-semibold ${isNetworkAlertEnabled ? 'text-emerald-700' : 'text-slate-500'}`}>
                                Status: {isNetworkAlertEnabled ? 'Habilitada' : 'Desabilitada (Padrão)'}
                            </span>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={isNetworkAlertEnabled}
                            aria-label="Habilitar notificação de queda de rede"
                            disabled={!isStrictSuperAdmin}
                            onClick={() => handleToggleBooleanSetting('system_recovery_network_email_enabled', !isNetworkAlertEnabled)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 ${
                                isNetworkAlertEnabled ? 'bg-blue-600' : 'bg-gray-300'
                            }`}
                        >
                            <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
                                    isNetworkAlertEnabled ? 'translate-x-5' : 'translate-x-0'
                                }`}
                            />
                        </button>
                    </div>
                </div>

                {/* Detalhes da Configuração de Retorno */}
                {(isPowerAlertEnabled || isNetworkAlertEnabled) && (
                    <div className="space-y-4 pt-2">
                        {/* Tempo mínimo fora do ar */}
                        <div className="bg-white p-4 rounded-lg border border-gray-200">
                            <label htmlFor="system_recovery_min_downtime_minutes" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                Tempo Mínimo Fora do Ar para Disparar Notificação
                            </label>
                            <select
                                id="system_recovery_min_downtime_minutes"
                                name="system_recovery_min_downtime_minutes"
                                value={settings.system_recovery_min_downtime_minutes ?? 2}
                                onChange={handleInputChange}
                                disabled={!isStrictSuperAdmin}
                                className={baseInputClasses}
                            >
                                <option value={0}>Sempre que o servidor reiniciar (0 minutos - Sem tolerância)</option>
                                <option value={2}>A partir de 2 minutos fora do ar (Recomendado - evita disparos em reloads rápidos de desenvolvimento)</option>
                                <option value={5}>A partir de 5 minutos fora do ar (Apenas paradas moderadas ou quedas reais)</option>
                                <option value={10}>A partir de 10 minutos fora do ar</option>
                                <option value={30}>A partir de 30 minutos fora do ar (Apenas interrupções prolongadas de energia)</option>
                            </select>
                            <p className="text-xs text-gray-500 mt-1">
                                Define quanto tempo o servidor precisa ter ficado inacessível para considerar como queda de energia ou interrupção digna de e-mail aos usuários.
                            </p>
                        </div>

                        {/* Destinatários */}
                        <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-3">
                            <label className="block text-xs font-bold text-gray-700 uppercase">
                                Quem Deve Receber o E-mail de Retorno Operacional:
                            </label>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-gray-100 bg-gray-50 hover:bg-gray-100 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        name="system_recovery_notify_admins"
                                        checked={Boolean(settings.system_recovery_notify_admins)}
                                        onChange={handleInputChange}
                                        disabled={!isStrictSuperAdmin}
                                        className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                                    />
                                    <span className="text-xs font-semibold text-gray-800">
                                        Administradores do Sistema ({recoveryStatus?.recipientsCount?.admins ?? 0})
                                    </span>
                                </label>

                                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-gray-100 bg-gray-50 hover:bg-gray-100 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        name="system_recovery_notify_managers"
                                        checked={Boolean(settings.system_recovery_notify_managers)}
                                        onChange={handleInputChange}
                                        disabled={!isStrictSuperAdmin}
                                        className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                                    />
                                    <span className="text-xs font-semibold text-gray-800">
                                        Gestores e Coordenadores ({recoveryStatus?.recipientsCount?.managers ?? 0})
                                    </span>
                                </label>

                                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-gray-100 bg-gray-50 hover:bg-gray-100 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        name="system_recovery_notify_hr"
                                        checked={Boolean(settings.system_recovery_notify_hr)}
                                        onChange={handleInputChange}
                                        disabled={!isStrictSuperAdmin}
                                        className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                                    />
                                    <span className="text-xs font-semibold text-gray-800">
                                        E-mail do RH ({settings.hrEmail ? 'Configurado' : 'Não definido'})
                                    </span>
                                </label>
                            </div>

                            {/* E-mails adicionais */}
                            <div className="pt-2">
                                <label htmlFor="system_recovery_additional_emails" className="block text-xs font-medium text-gray-700">
                                    E-mails adicionais (separados por vírgula ou ponto e vírgula):
                                </label>
                                <input
                                    type="text"
                                    id="system_recovery_additional_emails"
                                    name="system_recovery_additional_emails"
                                    placeholder="ti@empresa.exemplo.br, diretoria@empresa.exemplo.br, suporte@..."
                                    value={settings.system_recovery_additional_emails || ''}
                                    onChange={handleInputChange}
                                    disabled={!isStrictSuperAdmin}
                                    className={baseInputClasses}
                                />
                                <p className="text-[11px] text-gray-500 mt-1">
                                    Permite adicionar caixas departamentais, supervisão de TI ou telefonia/infraestrutura predial.
                                </p>
                            </div>
                        </div>

                        {/* Assunto e Mensagem Personalizada */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white p-4 rounded-lg border border-gray-200">
                            <div>
                                <label htmlFor="system_recovery_email_subject" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                    Assunto Personalizado do E-mail (Opcional)
                                </label>
                                <input
                                    type="text"
                                    id="system_recovery_email_subject"
                                    name="system_recovery_email_subject"
                                    placeholder="🟢 [SISTEMA RESTABELECIDO] Sistema de Escalas Online e Operacional"
                                    value={settings.system_recovery_email_subject || ''}
                                    onChange={handleInputChange}
                                    disabled={!isStrictSuperAdmin}
                                    className={baseInputClasses}
                                />
                                <p className="text-[11px] text-gray-500 mt-1">Deixe em branco para usar o assunto padrão oficial.</p>
                            </div>

                            <div>
                                <label htmlFor="system_recovery_custom_message" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                    Mensagem Adicional / Comunicado Especial
                                </label>
                                <textarea
                                    id="system_recovery_custom_message"
                                    name="system_recovery_custom_message"
                                    rows={2}
                                    placeholder="Ex: Tivemos uma oscilação na rede elétrica da sede. O servidor foi reiniciado com sucesso. Favor verificar se as alterações recentes foram salvas."
                                    value={settings.system_recovery_custom_message || ''}
                                    onChange={handleInputChange}
                                    disabled={!isStrictSuperAdmin}
                                    className={`${baseInputClasses} resize-none`}
                                />
                                <p className="text-[11px] text-gray-500 mt-1">Esta mensagem será exibida em destaque no corpo do e-mail de retorno.</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>
            ) : (
                <div className="p-4 border border-slate-200 bg-slate-50 rounded-xl flex items-start gap-3">
                    <div className="p-2 bg-slate-200/70 rounded-lg text-slate-600">
                        <BoltIcon className="w-5 h-5" />
                    </div>
                    <div>
                        <h4 className="font-bold text-gray-800 text-sm">Notificações de Energia e Rede</h4>
                        <p className="text-xs text-gray-600 mt-0.5">
                            Estas notificações vêm desabilitadas por padrão e sua ativação ou configuração é restrita exclusivamente ao perfil <strong>SUPER_ADMIN</strong>.
                        </p>
                    </div>
                </div>
            )}

            {/* Modal de Lista de Destinatários do Retorno */}
            {showRecipientsModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-5 space-y-4">
                        <div className="flex items-center justify-between border-b pb-3">
                            <h4 className="font-bold text-gray-800 text-base flex items-center gap-2">
                                <UsersIcon className="w-5 h-5 text-blue-600" />
                                Destinatários da Notificação de Retorno ({recoveryStatus?.allRecipients?.length ?? 0})
                            </h4>
                            <button
                                type="button"
                                onClick={() => setShowRecipientsModal(false)}
                                className="text-gray-400 hover:text-gray-600 text-lg font-bold"
                            >
                                ✕
                            </button>
                        </div>
                        <p className="text-xs text-gray-500">
                            Estes são os e-mails que receberão automaticamente o comunicado de que o sistema voltou a funcionar:
                        </p>
                        <div className="max-h-60 overflow-y-auto space-y-1 bg-gray-50 p-3 rounded-lg border border-gray-200">
                            {recoveryStatus?.allRecipients && recoveryStatus.allRecipients.length > 0 ? (
                                recoveryStatus.allRecipients.map((email, idx) => (
                                    <div key={idx} className="flex items-center justify-between py-1 px-2 rounded hover:bg-white text-xs text-gray-700">
                                        <span className="font-medium">{email}</span>
                                        <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-semibold">Ativo</span>
                                    </div>
                                ))
                            ) : (
                                <p className="text-xs text-gray-500 italic p-2 text-center">Nenhum destinatário com e-mail válido encontrado.</p>
                            )}
                        </div>
                        <div className="flex justify-end pt-2">
                            <button
                                type="button"
                                onClick={() => setShowRecipientsModal(false)}
                                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-semibold rounded-lg transition"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div>
                <h3 className="text-lg font-semibold text-gray-800">Exportação de PDF</h3>
                <p className="text-sm text-gray-500 mb-4">Configure o modo padrão para a geração de PDFs da escala.</p>
                <div className="p-4 border rounded-md space-y-2 bg-white">
                    <h4 className="font-medium text-gray-700">Modo de Exportação Padrão</h4>
                    <div className="flex flex-col sm:flex-row sm:space-x-6">
                        <label className="flex items-center space-x-2">
                            <input 
                                type="radio" 
                                name="pdfExportMode" 
                                value="complete" 
                                checked={settings.pdfExportMode === 'complete'} 
                                onChange={handleInputChange} 
                                className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500" 
                            />
                            <span className="text-sm font-medium text-gray-700">PDF Completo</span>
                        </label>
                        <label className="flex items-center space-x-2">
                            <input 
                                type="radio" 
                                name="pdfExportMode" 
                                value="individual" 
                                checked={settings.pdfExportMode === 'individual'} 
                                onChange={handleInputChange} 
                                className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500" 
                            />
                            <span className="text-sm font-medium text-gray-700">PDFs Individuais</span>
                        </label>
                    </div>
                    <p className="text-xs text-gray-500 pt-2">Define a ação do botão principal "Gerar PDF". "PDF Completo" gera um único arquivo. "PDFs Individuais" gera um arquivo separado para cada colaborador.</p>
                </div>
            </div>
        </div>
    );
};

export default EmailTab;
