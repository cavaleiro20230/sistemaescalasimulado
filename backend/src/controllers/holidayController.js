const { GoogleGenAI, Type } = require('@google/genai');
const db = require('../config/db');
const holidayService = require('../services/holidayService');
const auditService = require('../services/auditService');

const listHolidays = async (req, res) => {
    try {
        const { year, startDate, endDate, scope, activeOnly } = req.query;
        if (startDate && endDate) {
            const items = await holidayService.getHolidaysInRange(startDate, endDate, {
                activeOnly: activeOnly === 'true' || activeOnly === '1'
            });
            return res.json(items);
        }

        const targetYear = parseInt(year, 10) || new Date().getFullYear();
        let items = await holidayService.getHolidaysByYear(targetYear, {
            activeOnly: activeOnly === 'true' || activeOnly === '1'
        });

        if (scope && scope !== 'TODOS') {
            items = items.filter(h => h.scope === scope);
        }

        res.json(items);
    } catch (error) {
        res.status(500).json({ message: 'Erro ao listar feriados.', error: error.message });
    }
};

const getPublicHolidays = async (req, res) => {
    try {
        const { year, startDate, endDate } = req.query;
        if (startDate && endDate) {
            const items = await holidayService.getHolidaysInRange(startDate, endDate, { activeOnly: true });
            return res.json(items);
        }
        const targetYear = parseInt(year, 10) || new Date().getFullYear();
        const items = await holidayService.getHolidaysByYear(targetYear, { activeOnly: true });
        res.json(items);
    } catch (error) {
        res.status(500).json({ message: 'Erro ao consultar feriados públicos.', error: error.message });
    }
};

const createHoliday = async (req, res) => {
    const { holiday_date, name, scope, state_uf, city_name, is_recurring, default_status, active } = req.body;
    if (!holiday_date || !name) {
        return res.status(400).json({ message: 'Data e nome do feriado são obrigatórios.' });
    }

    try {
        const cleanName = String(name).trim();
        const cleanScope = ['NACIONAL', 'ESTADUAL', 'MUNICIPAL', 'FACULTATIVO'].includes(scope) ? scope : 'MUNICIPAL';
        const cleanUf = state_uf ? String(state_uf).trim().toUpperCase().slice(0, 2) : null;
        const cleanCity = city_name ? String(city_name).trim() : null;
        const cleanStatus = default_status ? String(default_status).trim() : 'FERIADO';

        const [result] = await db.query(
            `INSERT INTO holidays (holiday_date, name, scope, state_uf, city_name, is_recurring, default_status, active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [holiday_date, cleanName, cleanScope, cleanUf, cleanCity, is_recurring ? 1 : 0, cleanStatus, active === false || active === 0 ? 0 : 1]
        );

        const [rows] = await db.query(
            `SELECT id, DATE_FORMAT(holiday_date, '%Y-%m-%d') as holiday_date, name, scope, state_uf, city_name, is_recurring, default_status, active FROM holidays WHERE id = ?`,
            [result.insertId]
        );

        await auditService.logAction(req.user.id, 'HOLIDAY_CREATE', `Feriado cadastrado: ${holiday_date} - ${cleanName} (${cleanScope}).`);
        res.status(201).json(rows[0]);
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Já existe um feriado com este nome nesta data.' });
        }
        res.status(500).json({ message: 'Erro ao cadastrar feriado.', error: error.message });
    }
};

const updateHoliday = async (req, res) => {
    const { id } = req.params;
    const { holiday_date, name, scope, state_uf, city_name, is_recurring, default_status, active } = req.body;
    if (!holiday_date || !name) {
        return res.status(400).json({ message: 'Data e nome do feriado são obrigatórios.' });
    }

    try {
        const cleanName = String(name).trim();
        const cleanScope = ['NACIONAL', 'ESTADUAL', 'MUNICIPAL', 'FACULTATIVO'].includes(scope) ? scope : 'MUNICIPAL';
        const cleanUf = state_uf ? String(state_uf).trim().toUpperCase().slice(0, 2) : null;
        const cleanCity = city_name ? String(city_name).trim() : null;
        const cleanStatus = default_status ? String(default_status).trim() : 'FERIADO';

        const [result] = await db.query(
            `UPDATE holidays
             SET holiday_date = ?, name = ?, scope = ?, state_uf = ?, city_name = ?, is_recurring = ?, default_status = ?, active = ?
             WHERE id = ?`,
            [holiday_date, cleanName, cleanScope, cleanUf, cleanCity, is_recurring ? 1 : 0, cleanStatus, active === false || active === 0 ? 0 : 1, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Feriado não encontrado.' });
        }

        const [rows] = await db.query(
            `SELECT id, DATE_FORMAT(holiday_date, '%Y-%m-%d') as holiday_date, name, scope, state_uf, city_name, is_recurring, default_status, active FROM holidays WHERE id = ?`,
            [id]
        );

        await auditService.logAction(req.user.id, 'HOLIDAY_UPDATE', `Feriado atualizado (ID: ${id}): ${holiday_date} - ${cleanName} (${cleanScope}).`);
        res.json(rows[0]);
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Já existe um feriado com este nome nesta data.' });
        }
        res.status(500).json({ message: 'Erro ao atualizar feriado.', error: error.message });
    }
};

const deleteHoliday = async (req, res) => {
    const { id } = req.params;
    try {
        const [existing] = await db.query('SELECT name, DATE_FORMAT(holiday_date, "%Y-%m-%d") as holiday_date FROM holidays WHERE id = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ message: 'Feriado não encontrado.' });
        }
        await db.query('DELETE FROM holidays WHERE id = ?', [id]);
        await auditService.logAction(req.user.id, 'HOLIDAY_DELETE', `Feriado removido: ${existing[0].holiday_date} - ${existing[0].name}.`);
        res.json({ message: 'Feriado removido com sucesso.' });
    } catch (error) {
        res.status(500).json({ message: 'Erro ao remover feriado.', error: error.message });
    }
};

const syncNationalHolidaysHandler = async (req, res) => {
    const targetYear = parseInt(req.body.year, 10) || new Date().getFullYear();
    const { provider, apiUrl, token, deviceToken, includeLocal, uf, city, defaultStatus } = req.body || {};
    const configOverrides = {};
    if (provider !== undefined) configOverrides.provider = provider;
    if (apiUrl !== undefined) configOverrides.apiUrl = apiUrl;
    if (token !== undefined) configOverrides.token = token;
    if (deviceToken !== undefined) configOverrides.deviceToken = deviceToken;
    if (includeLocal !== undefined) configOverrides.includeLocal = includeLocal;
    if (uf !== undefined) configOverrides.uf = uf;
    if (city !== undefined) configOverrides.city = city;
    if (defaultStatus !== undefined) configOverrides.defaultStatus = defaultStatus;

    try {
        const result = await holidayService.syncNationalHolidays(targetYear, {
            useExternalApi: true,
            configOverrides
        });
        await auditService.logAction(
            req.user.id,
            'HOLIDAY_SYNC_NATIONAL',
            `Sincronização de feriados de ${targetYear}: ${result.inserted} inseridos, ${result.skipped} já existentes (${result.source}).`
        );
        const warningSuffix = result.warning ? ` Aviso: ${result.warning}` : '';
        res.json({
            message: `Feriados de ${targetYear} sincronizados via ${result.source} (${result.inserted} novo(s), ${result.skipped} já cadastrado(s)).${warningSuffix}`,
            ...result
        });
    } catch (error) {
        res.status(500).json({ message: 'Erro ao sincronizar feriados nacionais.', error: error.message });
    }
};

const testHolidayApiHandler = async (req, res) => {
    const targetYear = parseInt(req.body.year, 10) || new Date().getFullYear();
    const { provider, apiUrl, token, deviceToken, includeLocal, uf, city } = req.body || {};
    try {
        const result = await holidayService.testHolidayApiConnection(targetYear, {
            provider,
            apiUrl,
            token,
            deviceToken,
            includeLocal,
            uf,
            city
        });
        res.json(result);
    } catch (error) {
        res.status(500).json({
            ok: false,
            message: error.message || 'Erro ao testar integração de API de feriados.'
        });
    }
};

const replicateRecurringHandler = async (req, res) => {
    const fromYear = parseInt(req.body.fromYear, 10) || new Date().getFullYear();
    const toYear = parseInt(req.body.toYear, 10) || (fromYear + 1);

    try {
        const result = await holidayService.replicateRecurringHolidays(fromYear, toYear);
        await auditService.logAction(req.user.id, 'HOLIDAY_REPLICATE', `Replicados ${result.inserted} feriados recorrentes de ${fromYear} para ${toYear}.`);
        res.json({
            message: `${result.inserted} feriado(s) recorrente(s) copiado(s) para ${toYear} (${result.skipped} já existente(s)).`,
            ...result
        });
    } catch (error) {
        res.status(500).json({ message: 'Erro ao replicar feriados recorrentes.', error: error.message });
    }
};

const bulkUpdateDefaultStatusHandler = async (req, res) => {
    const targetYear = parseInt(req.body.year, 10) || new Date().getFullYear();
    const defaultStatus = String(req.body.defaultStatus || '').trim();
    if (!defaultStatus) {
        return res.status(400).json({ message: 'Informe o status padrão desejado.' });
    }
    try {
        const result = await holidayService.bulkUpdateDefaultStatus(targetYear, defaultStatus);
        await auditService.logAction(
            req.user.id,
            'HOLIDAY_BULK_STATUS',
            `Status padrão dos feriados de ${targetYear} atualizado em lote para "${defaultStatus}" (${result.updatedCount} registro(s)).`
        );
        res.json({
            message: `Status padrão "${defaultStatus}" salvo e aplicado em ${result.updatedCount} feriado(s) de ${targetYear}.`,
            ...result
        });
    } catch (error) {
        res.status(500).json({ message: 'Erro ao atualizar status padrão em lote.', error: error.message });
    }
};

const saveDefaultHolidayStatusHandler = async (req, res) => {
    const defaultStatus = String(req.body.defaultStatus || '').trim();
    if (!defaultStatus) {
        return res.status(400).json({ message: 'Informe o status padrão desejado.' });
    }
    try {
        const result = await holidayService.saveDefaultHolidayStatus(defaultStatus);
        await auditService.logAction(
            req.user.id,
            'HOLIDAY_DEFAULT_STATUS',
            `Status padrão global de feriados definido para "${defaultStatus}".`
        );
        res.json({
            message: `Status padrão de feriados salvo como "${defaultStatus}".`,
            ...result
        });
    } catch (error) {
        res.status(500).json({ message: 'Erro ao salvar status padrão de feriados.', error: error.message });
    }
};

const extractHolidaysFromTextAI = async (req, res) => {
    const { text, defaultYear, defaultUf, defaultCity } = req.body;
    if (!text || String(text).trim().length < 5) {
        return res.status(400).json({ message: 'Cole o texto do decreto ou lista de feriados para extração.' });
    }
    const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ message: 'Chave da API Gemini não configurada no servidor.' });
    }

    try {
        const ai = new GoogleGenAI({ apiKey });
        const yearCtx = defaultYear || new Date().getFullYear();
        const prompt = `Extraia todas as datas de feriados e pontos facultativos do texto abaixo.
Ano de referência caso não especificado: ${yearCtx}.
UF padrão: ${defaultUf || ''}. Cidade padrão: ${defaultCity || ''}.
Classifique cada item em scope: 'NACIONAL', 'ESTADUAL', 'MUNICIPAL' ou 'FACULTATIVO'.
Retorne datas no formato YYYY-MM-DD e indique is_recurring = true apenas para feriados de data fixa anual (que não dependem da Páscoa).
Texto:
---
${text}
---`;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            holiday_date: { type: Type.STRING },
                            name: { type: Type.STRING },
                            scope: { type: Type.STRING },
                            is_recurring: { type: Type.BOOLEAN }
                        },
                        required: ['holiday_date', 'name', 'scope', 'is_recurring']
                    }
                }
            }
        });

        const parsed = JSON.parse(response.text || '[]');
        res.json(Array.isArray(parsed) ? parsed : []);
    } catch (error) {
        console.error('[HolidayController] AI extract error:', error);
        res.status(500).json({ message: 'Erro ao extrair feriados com IA.', error: error.message });
    }
};

module.exports = {
    listHolidays,
    getPublicHolidays,
    createHoliday,
    updateHoliday,
    deleteHoliday,
    syncNationalHolidaysHandler,
    testHolidayApiHandler,
    replicateRecurringHandler,
    bulkUpdateDefaultStatusHandler,
    saveDefaultHolidayStatusHandler,
    extractHolidaysFromTextAI
};
