import React, { useState, useEffect } from 'react';
import Modal from './Modal';
import { SendIcon, SpinnerIcon, UserCheckIcon } from './Icons';

interface PublishModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublish: (notes: string, ccEmails: string, saveCcEmails: boolean, autoSave: boolean) => void;
  isLoading: boolean;
  savedCcEmails?: string;
  showExternalApproval?: boolean;
  pendingCount?: number;
  totalCollaboratorsCount?: number;
}

const PublishModal: React.FC<PublishModalProps> = ({ 
    isOpen, 
    onClose, 
    onPublish, 
    isLoading,
    savedCcEmails,
    showExternalApproval = true,
    pendingCount,
    totalCollaboratorsCount
}) => {
  const [notes, setNotes] = useState('');
  const [ccEmails, setCcEmails] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [saveCcEmails, setSaveCcEmails] = useState(false);
  const [autoSave, setAutoSave] = useState(true);

  useEffect(() => {
    if (isOpen) {
        setNotes('');
        setApprovedBy('');
        setCcEmails(savedCcEmails || '');
        setSaveCcEmails(false);
        setAutoSave(true);
    }
  }, [isOpen, savedCcEmails]);


  const handlePublish = () => {
      let finalNotes = notes;
      if (showExternalApproval && approvedBy.trim()) {
          finalNotes = `Aprovado externamente por: ${approvedBy}.\n\n${notes}`;
      }
      onPublish(finalNotes, ccEmails, saveCcEmails, autoSave);
  };

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Publicar e Oficializar Escala" size="md">
      <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar">
        <div className="bg-blue-50/70 border border-blue-100 p-4 rounded-2xl">
            <h3 className="text-sm font-bold text-blue-900">Confirmação de Publicação Oficial</h3>
            <p className="text-xs text-blue-700 mt-1">
                Ao publicar, esta versão torna-se o registro oficial no sistema para controle e auditoria da organização.
            </p>
        </div>

        {pendingCount !== undefined && pendingCount > 0 && (
            <div className="bg-amber-50/90 border border-amber-200 p-3.5 rounded-2xl flex items-start gap-2.5">
                <span className="text-amber-600 text-base flex-shrink-0 mt-0.5">⚠️</span>
                <div className="text-xs text-amber-900">
                    <span className="font-bold">Atenção ao Preenchimento:</span> {pendingCount} de {totalCollaboratorsCount || 0} colaborador(es) desta escala ainda possuem dias incompletos ou em branco (&ldquo;--&rdquo;).
                    <p className="text-[11px] text-amber-700 mt-0.5">
                        A escala continuará registrada como pendente nos relatórios e lembretes aos gestores até que todos os dias úteis sejam preenchidos.
                    </p>
                </div>
            </div>
        )}

        {showExternalApproval && (
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                <label htmlFor="approvedBy" className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                    <UserCheckIcon className="w-4 h-4 text-blue-600" />
                    Aprovação Externa (Autorizador)
                </label>
                <input 
                    type="text" 
                    id="approvedBy" 
                    value={approvedBy} 
                    onChange={e => setApprovedBy(e.target.value)} 
                    className="block w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white text-slate-900 text-xs font-medium"
                    placeholder="Ex: Diretor Administrativo via Teams/E-mail"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                    Registre o nome do gestor responsável pela autorização prévia.
                </p>
            </div>
        )}

        <div>
            <label htmlFor="notes" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Notas da Publicação (Opcional)</label>
            <textarea 
                id="notes" 
                rows={3} 
                value={notes} 
                onChange={e => setNotes(e.target.value)} 
                className="block w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-slate-50 text-slate-900 text-xs font-medium"
                placeholder="Ex: Ajustes em virtude de feriado municipal, escala especial de plantão..."
            ></textarea>
        </div>

        <div>
            <label htmlFor="ccEmails" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Cópia de Notificação (CC)</label>
            <input
              type="text"
              id="ccEmails"
              value={ccEmails}
              onChange={e => setCcEmails(e.target.value)}
              className="block w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-slate-50 text-slate-900 text-xs font-medium"
              placeholder="gestor1@empresa.exemplo.br, rh@empresa.exemplo.br"
            />
            <p className="text-[11px] text-slate-400 mt-1">Separe múltiplos e-mails por vírgula.</p>
             <div className="mt-2.5">
                <label className="flex items-center space-x-2 text-xs font-medium text-slate-600 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={saveCcEmails}
                        onChange={(e) => setSaveCcEmails(e.target.checked)}
                        className="h-4 w-4 rounded-md border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Salvar esta lista de e-mails para futuras publicações</span>
                </label>
            </div>
        </div>

        <div className="pt-1">
            <label className="flex items-center space-x-2 text-xs font-medium text-slate-600 cursor-pointer">
                <input
                    type="checkbox"
                    checked={autoSave}
                    onChange={(e) => setAutoSave(e.target.checked)}
                    className="h-4 w-4 rounded-md border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <span>Salvar alterações da escala antes de finalizar a publicação</span>
            </label>
        </div>
      </div>

      <footer className="flex items-center justify-end px-6 py-4 border-t border-slate-100 bg-slate-50/50 gap-2.5">
          <button 
            onClick={onClose} 
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition"
          >
            Cancelar
          </button>
          <button
            onClick={handlePublish}
            disabled={isLoading}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-2 disabled:opacity-50"
          >
            {isLoading ? <SpinnerIcon className="w-4 h-4 animate-spin" /> : <SendIcon className="w-4 h-4" />}
            {isLoading ? 'Publicando...' : 'Publicar Escala'}
          </button>
      </footer>
    </Modal>
  );
};

export default PublishModal;
