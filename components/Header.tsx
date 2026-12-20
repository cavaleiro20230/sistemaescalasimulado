import React, { useState, useRef, useEffect } from 'react';
import { SettingsIcon, HistoryIcon, UserCircleIcon, ChevronDownIcon, SunIcon, MoonIcon } from './Icons';
import { User, TotvsStatusInfo } from '../types';
import { downloadPresentation, PresentationFormat } from '../utils/downloadPresentation';

interface HeaderProps {
  user: User | null;
  onOpenSettings: () => void;
  onOpenAuditLog: () => void;
  onOpenChangePassword: () => void;
  onOpenManual: () => void;
  onLogout: () => void;
  isPublicMode?: boolean;
  onToggleSidebar?: () => void;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
  systemName?: string;
  institutionName?: string;
  totvsStatus?: TotvsStatusInfo | null;
}

const deriveRoleFromPermissions = (permissions: string[]): string => {
    if (!permissions) return 'Visitante';
    const permissionSet = new Set(permissions);
    if (permissionSet.has('settings:manage:smtp')) return 'Super Admin';
    if (permissionSet.has('users:manage')) return 'Administrador';
    if (permissionSet.has('schedule:edit:own')) return 'Gestor de Setor';
    if (permissionSet.has('schedule:read:own')) return 'Colaborador';
    return 'Visitante';
};

const Header: React.FC<HeaderProps> = ({ 
  user, 
  onOpenSettings, 
  onOpenAuditLog, 
  onOpenChangePassword, 
  onOpenManual, 
  onLogout, 
  isPublicMode, 
  onToggleSidebar,
  isDarkMode,
  onToggleDarkMode,
  systemName = 'Sistema de Escala',
  institutionName = 'Empresa Modelo — Simulação',
  totvsStatus
}) => {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState<PresentationFormat | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleDownloadPresentation = async (format: PresentationFormat) => {
    if (downloadingFormat) return;
    setDownloadError(null);
    setDownloadingFormat(format);
    try {
      await downloadPresentation(format);
      setIsUserMenuOpen(false);
    } catch (err: any) {
      setDownloadError(err?.message || 'Erro ao baixar a apresentação.');
    } finally {
      setDownloadingFormat(null);
    }
  };

  const canReadSettings = user?.isSuperAdmin || 
                          user?.permissions?.includes('settings:read') ||
                          user?.permissions?.includes('totvs:manage') ||
                          user?.permissions?.includes('totvs:sync') ||
                          user?.permissions?.includes('users:manage');
  const displayRole = user ? deriveRoleFromPermissions(user.permissions) : 'Consulta Pública';
  const canReadAuditLog = user?.permissions.includes('audit:read:system');

  const initials = user?.name 
    ? user.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
    : 'CP';

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 shadow-sm z-50 flex-shrink-0">
      <div className="max-w-[1700px] mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between h-14 sm:h-16">
          {/* Left Brand Area */}
          <div className="flex items-center space-x-3 sm:space-x-4">
            {/* Sidebar Toggle for Mobile */}
            <button 
                onClick={onToggleSidebar}
                className="lg:hidden p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label="Abrir Menu"
            >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>

            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-cyan-500 flex items-center justify-center shadow-md shadow-blue-500/20 ring-1 ring-white/20">
                <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="16" y1="2" x2="16" y2="6"></line>
                  <line x1="8" y1="2" x2="8" y2="6"></line>
                  <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2 uppercase">
                    {systemName}
                    <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20 lowercase">
                      {new Date().getFullYear()}
                    </span>
                  </h1>
                </div>
                <p className="text-[11px] text-slate-400 font-medium hidden md:block">{institutionName || 'Gestão Integrada de Trabalho Presencial e Remoto'}</p>
              </div>
            </div>
          </div>
          
          {/* Right Action Icons & User Dropdown */}
          <div className="flex items-center space-x-1.5 sm:space-x-2">
            {/* TOTVS RM Integration Status Badge */}
            {totvsStatus?.totvs_enabled && (
              <button
                type="button"
                onClick={onOpenSettings}
                title={`TOTVS RM: ${totvsStatus.statusText || (totvsStatus.isOnline ? 'Online' : 'Off-line')} ${totvsStatus.statusMessage ? ' - ' + totvsStatus.statusMessage : ''}`}
                className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border transition-all ${
                  totvsStatus.isOnline
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/80 hover:bg-emerald-900/60'
                    : 'bg-rose-950/80 text-rose-300 border-rose-800 animate-pulse hover:bg-rose-900/80'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${totvsStatus.isOnline ? 'bg-emerald-400' : 'bg-rose-500'}`}></span>
                <span>TOTVS RM: {totvsStatus.isOnline ? 'Online' : 'Off-line'}</span>
              </button>
            )}

            {/* Dark Mode Toggle Button */}
            {onToggleDarkMode && (
              <button 
                onClick={onToggleDarkMode} 
                title={isDarkMode ? "Alternar para Modo Claro" : "Alternar para Modo Escuro"} 
                className="p-2 rounded-xl text-slate-300 hover:text-amber-300 dark:hover:text-amber-400 hover:bg-slate-800/80 border border-transparent hover:border-slate-700 transition-all focus:outline-none flex items-center justify-center"
                aria-label="Alternar Tema"
              >
                {isDarkMode ? (
                  <SunIcon className="w-5 h-5 text-amber-400 animate-fade-in" />
                ) : (
                  <MoonIcon className="w-5 h-5 text-slate-300 hover:text-amber-300 transition-colors animate-fade-in" />
                )}
              </button>
            )}

            {canReadAuditLog && (
              <button 
                onClick={onOpenAuditLog} 
                title="Histórico de Auditoria" 
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent hover:border-slate-700 transition-all focus:outline-none"
              >
                <HistoryIcon className="w-5 h-5"/>
              </button>
            )}

            <button 
              onClick={onOpenManual} 
              title="Manual do Sistema" 
              className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent hover:border-slate-700 transition-all focus:outline-none"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
            </button>

            {canReadSettings && (
              <button 
                onClick={onOpenSettings} 
                title="Configurações do Sistema" 
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent hover:border-slate-700 transition-all focus:outline-none"
              >
                <SettingsIcon className="w-5 h-5"/>
              </button>
            )}

            <div className="h-5 w-px bg-slate-800 mx-1 hidden sm:block"></div>

            {/* User Profile Trigger */}
            <div className="relative" ref={menuRef}>
                <button 
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)} 
                  className="flex items-center space-x-2 pl-2 pr-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 hover:border-slate-600 transition-all focus:outline-none"
                >
                    <div className="w-7 h-7 rounded-lg bg-blue-600/30 border border-blue-500/40 text-blue-300 font-bold text-xs flex items-center justify-center">
                      {initials}
                    </div>
                    <div className="text-left hidden md:block max-w-[130px]">
                      <p className="text-xs font-semibold text-slate-100 truncate leading-tight">{user ? user.name : 'Acesso Público'}</p>
                      <p className="text-[10px] text-slate-400 truncate leading-tight">{displayRole}</p>
                    </div>
                    <ChevronDownIcon className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isUserMenuOpen ? 'rotate-180 text-blue-400' : ''}`} />
                </button>

                {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 rounded-2xl shadow-elevated border border-slate-100 dark:border-slate-800 py-1.5 z-50 text-slate-800 dark:text-slate-200 animate-scale-in">
                        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-850/60 rounded-t-2xl">
                            <div className="flex items-center space-x-3">
                              <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-bold text-sm flex items-center justify-center">
                                {initials}
                              </div>
                              <div className="truncate">
                                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user ? user.name : 'Visitante'}</p>
                                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800">
                                  {displayRole}
                                </span>
                              </div>
                            </div>
                        </div>

                        <div className="p-1.5 space-y-1">
                          {onToggleDarkMode && (
                            <button
                              onClick={() => { onToggleDarkMode(); }}
                              className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center justify-between transition-colors"
                            >
                              <div className="flex items-center gap-2.5">
                                {isDarkMode ? (
                                  <SunIcon className="w-4 h-4 text-amber-400" />
                                ) : (
                                  <MoonIcon className="w-4 h-4 text-slate-400" />
                                )}
                                <span>Modo Visual</span>
                              </div>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                {isDarkMode ? 'Escuro' : 'Claro'}
                              </span>
                            </button>
                          )}

                          {!isPublicMode && (
                            <button 
                              onClick={() => { onOpenChangePassword(); setIsUserMenuOpen(false); }} 
                              className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg flex items-center gap-2.5 transition-colors"
                            >
                                <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>
                                Alterar Minha Senha
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={downloadingFormat !== null}
                            onClick={() => handleDownloadPresentation('pptx')}
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-60 rounded-lg flex items-center gap-2.5 transition-colors"
                          >
                              <svg className="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                              {downloadingFormat === 'pptx' ? 'Baixando (.pptx)...' : 'Baixar Apresentação (.pptx)'}
                          </button>
                          <button
                            type="button"
                            disabled={downloadingFormat !== null}
                            onClick={() => handleDownloadPresentation('pdf')}
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-60 rounded-lg flex items-center gap-2.5 transition-colors"
                          >
                              <svg className="w-4 h-4 text-rose-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                              {downloadingFormat === 'pdf' ? 'Baixando (.pdf)...' : 'Baixar Apresentação (.pdf)'}
                          </button>
                          {downloadError && (
                            <p className="px-3 py-1.5 text-[11px] font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-lg">
                              {downloadError}
                            </p>
                          )}
                          <button 
                            onClick={() => { onLogout(); setIsUserMenuOpen(false); }} 
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg flex items-center gap-2.5 transition-colors"
                          >
                              <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                              {isPublicMode ? 'Retornar ao Login' : 'Encerrar Sessão'}
                          </button>
                        </div>
                    </div>
                )}
            </div>
           </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
