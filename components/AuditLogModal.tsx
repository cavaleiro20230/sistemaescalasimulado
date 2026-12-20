import React, { useState, useMemo } from 'react';
import Modal from './Modal';
import { AuditLog } from '../types';
import { SpinnerIcon, SparkleIcon, BuildingOfficeIcon } from './Icons';

interface AuditLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  logs: AuditLog[];
  isLoading: boolean;
  apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
  onRefresh?: () => void;
}

type CategoryFilter = 'ALL' | 'TOTVS' | 'SCHEDULE' | 'PERMISSIONS' | 'SYSTEM';

const formatDate = (isoString: string) => {
  if (!isoString) return 'N/A';
  return new Date(isoString).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  });
};

const AuditLogModal: React.FC<AuditLogModalProps> = ({ isOpen, onClose, logs, isLoading, apiFetch, onRefresh }) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [summary, setSummary] = useState<string | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);

  // Compute category counts
  const counts = useMemo(() => {
    let totvs = 0;
    let schedule = 0;
    let permissions = 0;
    let system = 0;

    logs.forEach(log => {
      const type = (log.action_type || '').toUpperCase();
      const details = (log.details || '').toUpperCase();

      if (type.includes('TOTVS') || details.includes('TOTVS')) {
        totvs++;
      } else if (type.includes('SCHEDULE') || type.includes('PUBLISH') || type.includes('ESCALA')) {
        schedule++;
      } else if (type.includes('USER') || type.includes('PERMISSION') || type.includes('LOGIN') || type.includes('PASSWORD')) {
        permissions++;
      } else {
        system++;
      }
    });

    return { all: logs.length, totvs, schedule, permissions, system };
  }, [logs]);

  // Filter logs based on category and search term
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const type = (log.action_type || '').toUpperCase();
      const details = (log.details || '').toUpperCase();
      const userName = (log.userName || '').toLowerCase();
      const userEmail = (log.userEmail || '').toLowerCase();
      const search = searchTerm.toLowerCase();

      // Category check
      if (selectedCategory === 'TOTVS') {
        if (!type.includes('TOTVS') && !details.includes('TOTVS')) return false;
      } else if (selectedCategory === 'SCHEDULE') {
        if (!type.includes('SCHEDULE') && !type.includes('PUBLISH') && !type.includes('ESCALA')) return false;
      } else if (selectedCategory === 'PERMISSIONS') {
        if (!type.includes('USER') && !type.includes('PERMISSION') && !type.includes('LOGIN') && !type.includes('PASSWORD')) return false;
      } else if (selectedCategory === 'SYSTEM') {
        if (type.includes('TOTVS') || type.includes('SCHEDULE') || type.includes('USER') || type.includes('PERMISSION')) return false;
      }

      // Search query check
      if (search) {
        const matchesSearch =
          type.toLowerCase().includes(search) ||
          details.toLowerCase().includes(search) ||
          userName.includes(search) ||
          userEmail.includes(search);
        if (!matchesSearch) return false;
      }

      return true;
    });
  }, [logs, selectedCategory, searchTerm]);

  const handleSummarize = async () => {
    if (filteredLogs.length === 0) return;
    setIsSummarizing(true);
    setSummary(null);
    try {
      const response = await apiFetch('/audit-logs/summarize', {
        method: 'POST',
        body: JSON.stringify({ logs: filteredLogs }),
      });
      setSummary(response.summary);
    } catch (error) {
      console.error(error);
      setSummary('Ocorreu um erro ao tentar resumir os logs.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const isTotvsAction = (actionType: string, details: string) => {
    return (actionType || '').toUpperCase().includes('TOTVS') || (details || '').toUpperCase().includes('TOTVS');
  };

  const getActionBadge = (actionType: string, details: string) => {
    const typeUpper = (actionType || '').toUpperCase();

    if (isTotvsAction(actionType, details)) {
      const isError = typeUpper.includes('ERROR') || typeUpper.includes('FAIL');
      return (
        <span className={`px-2.5 py-1 inline-flex items-center gap-1.5 text-xs font-bold rounded-lg border ${
          isError 
            ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-800' 
            : 'bg-indigo-50 text-indigo-900 border-indigo-200 dark:bg-indigo-950/80 dark:text-indigo-200 dark:border-indigo-800'
        }`}>
          <BuildingOfficeIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          {actionType}
        </span>
      );
    }

    if (typeUpper.includes('ERROR') || typeUpper.includes('FAIL')) {
      return (
        <span className="px-2.5 py-1 inline-flex text-xs font-semibold rounded-lg bg-rose-100 text-rose-800 border border-rose-200">
          {actionType}
        </span>
      );
    }

    if (typeUpper.includes('SCHEDULE') || typeUpper.includes('PUBLISH')) {
      return (
        <span className="px-2.5 py-1 inline-flex text-xs font-semibold rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200">
          {actionType}
        </span>
      );
    }

    if (typeUpper.includes('PERMISSION') || typeUpper.includes('USER')) {
      return (
        <span className="px-2.5 py-1 inline-flex text-xs font-semibold rounded-lg bg-amber-100 text-amber-800 border border-amber-200">
          {actionType}
        </span>
      );
    }

    return (
      <span className="px-2.5 py-1 inline-flex text-xs font-semibold rounded-lg bg-blue-100 text-blue-800 border border-blue-200">
        {actionType}
      </span>
    );
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Histórico de Auditoria do Sistema" size="xl">
      <div className="p-6 flex flex-col max-h-[82vh] space-y-4">
        {/* Top Filter Category Bar & Actions */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 border-b pb-3">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <button
              onClick={() => setSelectedCategory('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                selectedCategory === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Todos ({counts.all})
            </button>

            <button
              onClick={() => setSelectedCategory('TOTVS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 whitespace-nowrap border ${
                selectedCategory === 'TOTVS'
                  ? 'bg-indigo-700 text-white border-indigo-800 shadow-xs'
                  : 'bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              <BuildingOfficeIcon className="w-4 h-4" />
              ERP TOTVS RM ({counts.totvs})
            </button>

            <button
              onClick={() => setSelectedCategory('SCHEDULE')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                selectedCategory === 'SCHEDULE'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Escalas ({counts.schedule})
            </button>

            <button
              onClick={() => setSelectedCategory('PERMISSIONS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                selectedCategory === 'PERMISSIONS'
                  ? 'bg-amber-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Permissões ({counts.permissions})
            </button>

            <button
              onClick={() => setSelectedCategory('SYSTEM')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                selectedCategory === 'SYSTEM'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Sistema ({counts.system})
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 self-end md:self-auto">
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={isLoading}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
                title="Atualizar registros de auditoria"
              >
                <svg className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Atualizar
              </button>
            )}

            <button
              onClick={handleSummarize}
              disabled={isSummarizing || isLoading || filteredLogs.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#003366] hover:bg-[#004488] text-white rounded-xl transition disabled:opacity-50 shadow-xs"
            >
              {isSummarizing ? <SpinnerIcon className="w-3.5 h-3.5" /> : <SparkleIcon className="w-3.5 h-3.5" />}
              {isSummarizing ? 'Resumindo...' : 'Resumir com IA'}
            </button>
          </div>
        </div>

        {/* Quick Search Bar & Record Counter */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
          <div className="relative w-full sm:w-80">
            <svg className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Pesquisar por ação, usuário ou detalhes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ×
              </button>
            )}
          </div>

          <div className="text-xs font-medium text-slate-600 flex items-center gap-1.5 self-end sm:self-auto">
            <span>Exibindo <strong>{filteredLogs.length}</strong> de <strong>{logs.length}</strong> eventos</span>
            {selectedCategory === 'TOTVS' && (
              <span className="px-2 py-0.5 bg-indigo-100 text-indigo-900 font-extrabold rounded-md text-[10px] uppercase border border-indigo-200">
                Filtro ERP TOTVS RM
              </span>
            )}
          </div>
        </div>

        {/* AI Summary Card */}
        {isSummarizing && (
          <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl flex items-center justify-center gap-2 text-indigo-900 text-xs font-medium">
            <SpinnerIcon className="w-4 h-4 text-indigo-600" />
            Analisando registros com inteligência artificial...
          </div>
        )}

        {summary && (
          <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-slate-800 relative">
            <div className="flex items-center justify-between mb-1.5">
              <h4 className="font-bold text-indigo-950 flex items-center gap-1.5">
                <SparkleIcon className="w-4 h-4 text-indigo-600" />
                Resumo dos Eventos de Auditoria
              </h4>
              <button onClick={() => setSummary(null)} className="text-indigo-400 hover:text-indigo-700 text-xs font-bold">
                × Fechar
              </button>
            </div>
            <div className="whitespace-pre-wrap leading-relaxed">{summary}</div>
          </div>
        )}

        {/* Audit Log Table */}
        {isLoading ? (
          <div className="h-64 flex items-center justify-center">
            <SpinnerIcon className="w-8 h-8 text-indigo-600" />
          </div>
        ) : (
          <div className="overflow-y-auto max-h-[50vh] border border-slate-200 rounded-xl shadow-2xs">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-100 sticky top-0 z-10 text-slate-700">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider w-1/6">
                    Data/Hora
                  </th>
                  <th scope="col" className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider w-1/5">
                    Usuário
                  </th>
                  <th scope="col" className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider w-1/4">
                    Ação / Evento
                  </th>
                  <th scope="col" className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider">
                    Detalhes
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        {selectedCategory === 'TOTVS' ? (
                          <>
                            <BuildingOfficeIcon className="w-8 h-8 text-indigo-300" />
                            <p className="font-semibold text-slate-700">Nenhum evento da integração TOTVS RM encontrado.</p>
                            <p className="text-xs text-slate-400">Tente alterar os termos da busca ou executar ações na aba de integração.</p>
                          </>
                        ) : (
                          <p className="font-semibold text-slate-600">Nenhum registro de auditoria encontrado com os filtros aplicados.</p>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => {
                    const isTotvs = isTotvsAction(log.action_type, log.details);
                    return (
                      <tr 
                        key={log.id} 
                        className={`hover:bg-slate-50 transition ${isTotvs ? 'bg-indigo-50/20' : ''}`}
                      >
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-600 font-mono">
                          {formatDate(log.timestamp)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-800">
                          <div className="font-bold text-slate-900">{log.userName || 'Sistema (Cron)'}</div>
                          {log.userEmail && <div className="text-[11px] text-slate-500">{log.userEmail}</div>}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                          {getActionBadge(log.action_type, log.details)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700 leading-relaxed break-words max-w-md">
                          {log.details}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between p-4 border-t bg-slate-50/80">
        <div className="text-xs text-slate-500">
          Histórico registrado automaticamente para auditoria e conformidade.
        </div>
        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-xs transition"
        >
          Fechar
        </button>
      </footer>
    </Modal>
  );
};

export default AuditLogModal;
