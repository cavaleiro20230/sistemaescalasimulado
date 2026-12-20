import React from 'react';
import { TotvsStatusInfo, User } from '../types';
import { BuildingOfficeIcon } from './Icons';

interface TotvsAlertBannerProps {
  totvsStatus: TotvsStatusInfo | null;
  currentUser: User | null;
  onOpenSettings: () => void;
  onRetryCheck?: () => void;
}

const TotvsAlertBanner: React.FC<TotvsAlertBannerProps> = ({
  totvsStatus,
  currentUser,
  onOpenSettings,
  onRetryCheck
}) => {
  // Exibir apenas para Administradores / SuperAdmins se a integração estiver ativa, porém OFF-LINE
  const isUserAdmin = currentUser?.isSuperAdmin || currentUser?.permissions?.includes('settings:manage:smtp') || currentUser?.permissions?.includes('users:manage');

  if (!totvsStatus?.totvs_enabled || totvsStatus.isOnline || !isUserAdmin) {
    return null;
  }

  return (
    <div className="bg-rose-600 text-white border-b border-rose-700 shadow-md px-4 py-3 z-40 transition-all animate-fadeIn">
      <div className="max-w-[1700px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-rose-700/80 rounded-xl flex-shrink-0 animate-bounce">
            <BuildingOfficeIcon className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm uppercase tracking-wide bg-rose-800 px-2 py-0.5 rounded text-rose-100 text-[11px]">
                ALERTA DE SISTEMA
              </span>
              <h4 className="font-bold text-sm">Integração TOTVS (RM) Indisponível ou Off-line</h4>
            </div>
            <p className="text-xs text-rose-100 mt-0.5">
              {totvsStatus.alertMessage || totvsStatus.statusMessage || 'O servidor do ERP TOTVS RM não respondeu às tentativas de conexão.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {onRetryCheck && (
            <button
              onClick={onRetryCheck}
              className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-semibold border border-rose-500/50 transition"
            >
              Testar Novamente
            </button>
          )}
          <button
            onClick={onOpenSettings}
            className="px-3.5 py-1.5 bg-white text-rose-900 hover:bg-rose-50 rounded-lg text-xs font-bold transition shadow-sm"
          >
            Acessar Configurações RM
          </button>
        </div>
      </div>
    </div>
  );
};

export default TotvsAlertBanner;
