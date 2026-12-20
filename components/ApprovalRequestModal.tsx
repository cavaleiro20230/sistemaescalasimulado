import React, { useState } from 'react';
import Modal from './Modal';
import { UserCheckIcon, SpinnerIcon } from './Icons';

interface ApprovalRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (data: { managerEmail: string; notes: string; ccEmails: string }) => void;
  isLoading: boolean;
  initialCcEmails?: string;
  defaultManagerEmail?: string;
  pendingCount?: number;
  totalCollaboratorsCount?: number;
}

const ApprovalRequestModal: React.FC<ApprovalRequestModalProps> = ({ 
    isOpen, 
    onClose, 
    onSend, 
    isLoading, 
    initialCcEmails = '', 
    defaultManagerEmail = '',
    pendingCount,
    totalCollaboratorsCount
}) => {
  const [managerEmail, setManagerEmail] = useState(defaultManagerEmail);
  const [notes, setNotes] = useState('');
  const [ccEmails, setCcEmails] = useState(initialCcEmails);

  // Sync with prop if it changes
  React.useEffect(() => {
    if (isOpen) {
        setManagerEmail(defaultManagerEmail);
    }
  }, [isOpen, defaultManagerEmail]);

  const handleSend = () => {
      onSend({ managerEmail, notes, ccEmails });
  };

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Solicitar Aprovação da Escala" size="md">
      <div className="p-6 overflow-y-auto space-y-4 max-h-[70vh]">
        <div>
            <p className="text-sm text-gray-600">
                Um e-mail será enviado ao gerente com a escala atual para revisão. Ele poderá aprovar clicando no link do e-mail.
            </p>
        </div>

        {pendingCount !== undefined && pendingCount > 0 && (
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl flex items-start gap-2.5">
                <span className="text-amber-600 text-sm mt-0.5">⚠️</span>
                <div className="text-xs text-amber-900">
                    <span className="font-bold">Escala Incompleta:</span> {pendingCount} de {totalCollaboratorsCount || 0} colaborador(es) possuem dias ainda não preenchidos.
                    <p className="text-[11px] text-amber-700 mt-0.5">
                        O gerente receberá a escala no estado atual, e o setor continuará assinalado como pendente até a conclusão total.
                    </p>
                </div>
            </div>
        )}
        <div>
            <label htmlFor="managerEmail" className="block text-sm font-medium text-gray-700">E-mail do Gerente</label>
            <input 
                type="email"
                id="managerEmail" 
                value={managerEmail} 
                onChange={e => setManagerEmail(e.target.value)} 
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 bg-blue-100 text-gray-800"
                placeholder="gerente@exemplo.com"
                required
            />
        </div>
        <div>
            <label htmlFor="ccEmails" className="block text-sm font-medium text-gray-700">CC (E-mails separados por vírgula)</label>
            <input 
                type="text"
                id="ccEmails" 
                value={ccEmails} 
                onChange={e => setCcEmails(e.target.value)} 
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 bg-blue-100 text-gray-800"
                placeholder="copia1@exemplo.com, copia2@exemplo.com"
            />
            <p className="text-[10px] text-gray-500 mt-1">Estes e-mails serão notificados quando a escala for publicada.</p>
        </div>
        <div>
            <label htmlFor="notes" className="block text-sm font-medium text-gray-700">Observações para o Gerente (Opcional)</label>
            <textarea 
                id="notes" 
                rows={3} 
                value={notes} 
                onChange={e => setNotes(e.target.value)} 
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 bg-blue-100 text-gray-800"
                placeholder="Ex: Por favor, verificar a alocação do projeto X."
            ></textarea>
        </div>
      </div>
      <footer className="flex items-center justify-end p-4 border-t space-x-2">
          <button onClick={onClose} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition">Cancelar</button>
          <button
            onClick={handleSend}
            disabled={isLoading || !managerEmail}
            className="px-4 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-md transition flex items-center gap-2 disabled:opacity-50"
          >
            {isLoading ? <SpinnerIcon /> : <UserCheckIcon />}
            {isLoading ? 'Enviando...' : 'Enviar Solicitação'}
          </button>
      </footer>
    </Modal>
  );
};

export default ApprovalRequestModal;
