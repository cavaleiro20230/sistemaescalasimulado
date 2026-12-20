const db = require('../config/db');

/**
 * Calcula o Domingo de Páscoa para um determinado ano usando o algoritmo de Meeus/Jones/Butcher.
 */
function calculateEasterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = Março, 4 = Abril
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Date.UTC(year, month - 1, day));
}

function addDaysUtc(dateObj, days) {
    const d = new Date(dateObj.getTime());
    d.setUTCDate(d.getUTCDate() + days);
    return d;
}

function formatDateIso(dateObj) {
    return dateObj.toISOString().split('T')[0];
}

/**
 * Gera a lista padrão de feriados nacionais brasileiros (fixos e móveis) para o ano informado.
 */
function buildBrazilianNationalHolidays(year) {
    const easter = calculateEasterSunday(year);
    const carnavalTerca = addDaysUtc(easter, -47);
    const carnavalSegunda = addDaysUtc(easter, -48);
    const sextaSanta = addDaysUtc(easter, -2);
    const corpusChristi = addDaysUtc(easter, 60);

    return [
        { date: `${year}-01-01`, name: 'Confraternização Universal', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
        { date: formatDateIso(carnavalSegunda), name: 'Carnaval (Segunda-feira)', scope: 'FACULTATIVO', is_recurring: 0, default_status: 'FERIADO' },
        { date: formatDateIso(carnavalTerca), name: 'Carnaval (Terça-feira)', scope: 'FACULTATIVO', is_recurring: 0, default_status: 'FERIADO' },
        { date: formatDateIso(sextaSanta), name: 'Sexta-feira Santa (Paixão de Cristo)', scope: 'NACIONAL', is_recurring: 0, default_status: 'FERIADO' },
        { date: `${year}-04-21`, name: 'Tiradentes', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
        { date: `${year}-05-01`, name: 'Dia Mundial do Trabalho', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
        { date: formatDateIso(corpusChristi), name: 'Corpus Christi', scope: 'FACULTATIVO', is_recurring: 0, default_status: 'FERIADO' },
        { date: `${year}-09-07`, name: 'Independência do Brasil', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
        { date: `${year}-10-12`, name: 'Nossa Senhora Aparecida', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
        { date: `${year}-11-02`, name: 'Finados', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
        { date: `${year}-11-15`, name: 'Proclamação da República', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
        { date: `${year}-11-20`, name: 'Dia Nacional de Zumbi e da Consciência Negra', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
        { date: `${year}-12-25`, name: 'Natal', scope: 'NACIONAL', is_recurring: 1, default_status: 'FERIADO' },
    ];
}

const DEFAULT_APIBRASIL_URL = 'https://feriados.apibrasil.pro/feriados';

function normalizeHolidayDate(raw) {
    if (!raw) return null;
    const str = String(raw).trim();
    // YYYY-MM-DD or ISO datetime
    const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
        return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
    // dd/MM/yyyy or dd-MM-yyyy
    const brMatch = str.match(/^(\d{2})[\/-](\d{2})[\/-](\d{4})/);
    if (brMatch) {
        return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    }
    return null;
}

function mapHolidayScope(rawType) {
    const t = String(rawType || '').trim().toLowerCase();
    if (t.includes('estadual') || t === 'state') return 'ESTADUAL';
    if (t.includes('municipal') || t === 'city') return 'MUNICIPAL';
    if (t.includes('facultativo') || t.includes('optional')) return 'FACULTATIVO';
    return 'NACIONAL';
}

function extractHolidaysPayloadArray(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return [];
    const candidates = [
        payload.data,
        payload.feriados,
        payload.response,
        payload.holidays,
        payload.results,
        payload.items
    ];
    for (const c of candidates) {
        if (Array.isArray(c)) return c;
        if (c && typeof c === 'object' && Array.isArray(c.feriados)) return c.feriados;
        if (c && typeof c === 'object' && Array.isArray(c.data)) return c.data;
    }
    return [];
}

function cleanBearerToken(rawToken) {
    if (!rawToken) return '';
    return String(rawToken).trim().replace(/^Bearer\s+/i, '').trim();
}

async function loadHolidayApiConfig(overrides = {}) {
    let dbRow = {};
    try {
        const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        if (rows && rows.length > 0) {
            dbRow = rows[0];
        }
    } catch (err) {
        // Table or columns might not exist yet during initial bootstrap
    }

    const provider = String(
        overrides.provider ?? dbRow.holiday_api_provider ?? 'auto'
    ).trim().toLowerCase();

    const apiUrl = String(
        overrides.apiUrl ?? dbRow.holiday_apibrasil_url ?? process.env.APIBRASIL_URL ?? DEFAULT_APIBRASIL_URL
    ).trim() || DEFAULT_APIBRASIL_URL;

    const token = cleanBearerToken(
        overrides.token ?? dbRow.holiday_apibrasil_token ?? process.env.APIBRASIL_TOKEN ?? ''
    );

    const deviceToken = String(
        overrides.deviceToken ?? dbRow.holiday_apibrasil_device_token ?? process.env.APIBRASIL_DEVICE_TOKEN ?? ''
    ).trim();

    const includeLocalRaw = overrides.includeLocal !== undefined
        ? overrides.includeLocal
        : dbRow.holiday_apibrasil_include_local;
    const includeLocal = includeLocalRaw === true || includeLocalRaw === 1 || includeLocalRaw === '1';

    const uf = String(overrides.uf ?? dbRow.holiday_default_uf ?? '').trim().toUpperCase().slice(0, 2);
    const city = String(overrides.city ?? dbRow.holiday_default_city ?? '').trim();
    const defaultStatus = String(overrides.defaultStatus ?? dbRow.holiday_default_status ?? 'FERIADO').trim() || 'FERIADO';

    return {
        provider: ['auto', 'apibrasil', 'brasilapi', 'local'].includes(provider) ? provider : 'auto',
        apiUrl,
        token,
        deviceToken,
        includeLocal,
        uf,
        city,
        defaultStatus
    };
}

async function fetchFromApiBrasil(year, config) {
    if (typeof fetch !== 'function') {
        throw new Error('Fetch API indisponível no ambiente Node.js.');
    }
    if (!config.token) {
        throw new Error('Token Bearer da APIBrasil não configurado.');
    }

    let rawUrl = config.apiUrl || DEFAULT_APIBRASIL_URL;
    rawUrl = rawUrl.replace(/\{year\}|\{ano\}/gi, String(year));

    let urlObj;
    try {
        urlObj = new URL(rawUrl);
    } catch {
        throw new Error(`URL da APIBrasil inválida: ${rawUrl}`);
    }

    if (!urlObj.searchParams.has('ano') && !rawUrl.includes(`/${year}`)) {
        urlObj.searchParams.set('ano', String(year));
    }
    if (!urlObj.searchParams.has('tipo')) {
        urlObj.searchParams.set('tipo', config.includeLocal ? 'todos' : 'nacional');
    }
    if (config.includeLocal && config.uf && !urlObj.searchParams.has('uf')) {
        urlObj.searchParams.set('uf', config.uf);
    }
    if (config.includeLocal && config.city && !urlObj.searchParams.has('municipio')) {
        urlObj.searchParams.set('municipio', config.city);
    }

    const headers = {
        'Accept': 'application/json',
        'Authorization': `Bearer ${config.token}`
    };
    if (config.deviceToken) {
        headers['DeviceToken'] = config.deviceToken;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    let res;
    try {
        res = await fetch(urlObj.toString(), {
            method: 'GET',
            headers,
            signal: controller.signal
        });
    } finally {
        clearTimeout(timeout);
    }

    const textBody = await res.text();
    let jsonBody = null;
    try {
        jsonBody = textBody ? JSON.parse(textBody) : null;
    } catch {
        jsonBody = null;
    }

    if (!res.ok) {
        const apiMessage = jsonBody?.message || jsonBody?.error || res.statusText || 'Erro desconhecido';
        if (res.status === 401 || res.status === 403) {
            throw new Error(`Autenticação APIBrasil recusada (HTTP ${res.status}): ${apiMessage}`);
        }
        if (res.status === 429) {
            throw new Error(`Limite de requisições da APIBrasil atingido (HTTP 429): ${apiMessage}`);
        }
        throw new Error(`APIBrasil retornou HTTP ${res.status}: ${apiMessage}`);
    }

    if (jsonBody && jsonBody.error === true) {
        throw new Error(jsonBody.message || 'Erro retornado pela APIBrasil.');
    }

    const items = extractHolidaysPayloadArray(jsonBody);
    const normalized = [];

    for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const isoDate = normalizeHolidayDate(
            item.date || item.data || item.holiday_date || item.dia
        );
        const name = String(
            item.name || item.nome || item.title || item.descricao || item.description || ''
        ).trim();

        if (!isoDate || !name) continue;
        if (!isoDate.startsWith(`${year}-`)) continue;

        const scope = mapHolidayScope(item.type || item.tipo || item.scope || item.esfera);
        if (!config.includeLocal && (scope === 'ESTADUAL' || scope === 'MUNICIPAL')) {
            continue;
        }

        const itemUf = String(item.uf || item.state || item.estado || '').trim().toUpperCase().slice(0, 2);
        const itemCity = String(item.municipio || item.cidade || item.city || '').trim();

        normalized.push({
            date: isoDate,
            name,
            scope,
            state_uf: scope === 'NACIONAL' ? null : (itemUf || config.uf || null),
            city_name: scope === 'MUNICIPAL' ? (itemCity || config.city || null) : null,
            is_recurring: item.fixo === true || item.is_recurring === true ? 1 : 0,
            default_status: 'FERIADO'
        });
    }

    if (normalized.length === 0) {
        throw new Error(`APIBrasil respondeu com sucesso, porém não retornou feriados válidos para ${year}.`);
    }

    return normalized;
}

async function fetchFromBrasilApi(year) {
    if (typeof fetch !== 'function') {
        throw new Error('Fetch API indisponível no ambiente Node.js.');
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let res;
    try {
        res = await fetch(`https://brasilapi.com.br/api/feriados/v1/${year}`, {
            signal: controller.signal
        });
    } finally {
        clearTimeout(timeout);
    }

    if (!res.ok) {
        throw new Error(`BrasilAPI retornou HTTP ${res.status}`);
    }

    const apiData = await res.json();
    if (!Array.isArray(apiData) || apiData.length === 0) {
        throw new Error(`BrasilAPI não retornou feriados para ${year}.`);
    }

    return apiData
        .filter(item => item && item.date && item.name)
        .map(item => ({
            date: normalizeHolidayDate(item.date),
            name: String(item.name).trim(),
            scope: 'NACIONAL',
            state_uf: null,
            city_name: null,
            is_recurring: 0,
            default_status: 'FERIADO'
        }))
        .filter(item => Boolean(item.date));
}

function mergeHolidayLists(localList, externalList) {
    const mergedMap = new Map();
    const keyOf = (date, scope) => `${date}::${scope === 'FACULTATIVO' ? 'NACIONAL_OR_FAC' : scope}`;

    localList.forEach(item => {
        mergedMap.set(keyOf(item.date, item.scope), item);
    });

    externalList.forEach(ext => {
        const k = keyOf(ext.date, ext.scope);
        const existing = mergedMap.get(k);
        if (existing) {
            mergedMap.set(k, {
                ...existing,
                name: ext.name || existing.name,
                state_uf: ext.state_uf ?? existing.state_uf ?? null,
                city_name: ext.city_name ?? existing.city_name ?? null
            });
        } else {
            mergedMap.set(`${ext.date}::${ext.scope}::${ext.name}`, ext);
        }
    });

    return Array.from(mergedMap.values());
}

/**
 * Testa a conexão com o provedor de API configurado (APIBrasil ou BrasilAPI).
 */
async function testHolidayApiConnection(year, configOverrides = {}) {
    const targetYear = parseInt(year, 10) || new Date().getFullYear();
    const config = await loadHolidayApiConfig(configOverrides);

    if (config.provider === 'local') {
        const localItems = buildBrazilianNationalHolidays(targetYear);
        return {
            ok: true,
            provider: 'local',
            source: 'Cálculo Local Oficial',
            count: localItems.length,
            sample: localItems.slice(0, 5),
            message: `Modo Cálculo Local ativo (${localItems.length} feriados nacionais calculados para ${targetYear}).`
        };
    }

    if (config.provider === 'brasilapi') {
        try {
            const items = await fetchFromBrasilApi(targetYear);
            return {
                ok: true,
                provider: 'brasilapi',
                source: 'BrasilAPI',
                count: items.length,
                sample: items.slice(0, 5),
                message: `Conexão com BrasilAPI OK! ${items.length} feriado(s) encontrado(s) para ${targetYear}.`
            };
        } catch (err) {
            return {
                ok: false,
                provider: 'brasilapi',
                source: 'BrasilAPI',
                count: 0,
                sample: [],
                message: `Falha ao conectar na BrasilAPI: ${err.message}`
            };
        }
    }

    // 'apibrasil' or 'auto'
    if (!config.token) {
        if (config.provider === 'apibrasil') {
            return {
                ok: false,
                provider: 'apibrasil',
                source: 'APIBrasil',
                count: 0,
                sample: [],
                message: 'Informe o Token Bearer da APIBrasil para testar a conexão.'
            };
        }

        // 'auto' without token -> test BrasilAPI fallback
        try {
            const items = await fetchFromBrasilApi(targetYear);
            return {
                ok: true,
                provider: 'brasilapi',
                source: 'BrasilAPI (Automático - sem token APIBrasil)',
                count: items.length,
                sample: items.slice(0, 5),
                message: `Token da APIBrasil não informado; fallback BrasilAPI respondeu com ${items.length} feriado(s) para ${targetYear}.`
            };
        } catch (err) {
            return {
                ok: false,
                provider: 'auto',
                source: 'APIBrasil / BrasilAPI',
                count: 0,
                sample: [],
                message: `Token APIBrasil não configurado e BrasilAPI indisponível (${err.message}).`
            };
        }
    }

    try {
        const items = await fetchFromApiBrasil(targetYear, config);
        return {
            ok: true,
            provider: 'apibrasil',
            source: 'APIBrasil',
            count: items.length,
            sample: items.slice(0, 5),
            message: `Conexão com APIBrasil autenticada com sucesso! ${items.length} feriado(s) retornado(s) para ${targetYear}.`
        };
    } catch (err) {
        return {
            ok: false,
            provider: 'apibrasil',
            source: 'APIBrasil',
            count: 0,
            sample: [],
            message: `Falha na APIBrasil: ${err.message}`
        };
    }
}

/**
 * Sincroniza feriados nacionais (e opcionalmente locais via APIBrasil) do ano selecionado.
 */
async function syncNationalHolidays(year, { useExternalApi = true, configOverrides = {} } = {}) {
    const targetYear = parseInt(year, 10) || new Date().getFullYear();
    const localList = buildBrazilianNationalHolidays(targetYear);
    let sourceList = localList;
    let sourceName = 'Cálculo Local Oficial';
    let providerUsed = 'local';
    let warning = null;
    let configuredDefaultStatus = String(configOverrides.defaultStatus || 'FERIADO').trim() || 'FERIADO';

    if (useExternalApi) {
        const config = await loadHolidayApiConfig(configOverrides);
        configuredDefaultStatus = config.defaultStatus || configuredDefaultStatus;

        const tryBrasilApiFallback = async (reasonPrefix) => {
            try {
                const brasilItems = await fetchFromBrasilApi(targetYear);
                sourceList = mergeHolidayLists(localList, brasilItems);
                sourceName = 'BrasilAPI + Calendário Oficial';
                providerUsed = 'brasilapi';
                if (reasonPrefix) warning = `${reasonPrefix} Usado fallback BrasilAPI.`;
                return true;
            } catch (bErr) {
                console.warn(`[HolidayService] BrasilAPI indisponível para ${targetYear}:`, bErr.message);
                if (reasonPrefix) {
                    warning = `${reasonPrefix} BrasilAPI também indisponível; usado cálculo local.`;
                } else {
                    warning = `BrasilAPI indisponível (${bErr.message}); usado cálculo local.`;
                }
                return false;
            }
        };

        if (config.provider === 'apibrasil' || (config.provider === 'auto' && config.token)) {
            if (!config.token) {
                warning = 'Token Bearer da APIBrasil não configurado.';
                await tryBrasilApiFallback(warning);
            } else {
                try {
                    const apiBrasilItems = await fetchFromApiBrasil(targetYear, config);
                    sourceList = mergeHolidayLists(localList, apiBrasilItems);
                    sourceName = 'APIBrasil + Calendário Oficial';
                    providerUsed = 'apibrasil';
                } catch (abErr) {
                    console.warn(`[HolidayService] APIBrasil falhou para ${targetYear}:`, abErr.message);
                    await tryBrasilApiFallback(`APIBrasil indisponível (${abErr.message}).`);
                }
            }
        } else if (config.provider === 'brasilapi' || config.provider === 'auto') {
            await tryBrasilApiFallback(null);
        }
    }

    // Load existing year holidays to avoid duplicate entries for same (date, scope) with slightly different API names
    let existingRows = [];
    try {
        const [rows] = await db.query(
            `SELECT DATE_FORMAT(holiday_date, '%Y-%m-%d') as holiday_date, name, scope
             FROM holidays
             WHERE YEAR(holiday_date) = ?`,
            [targetYear]
        );
        existingRows = rows || [];
    } catch {
        existingRows = [];
    }

    const existingDateScope = new Set(existingRows.map(r => `${r.holiday_date}::${r.scope}`));
    const existingDateName = new Set(existingRows.map(r => `${r.holiday_date}::${String(r.name || '').toLowerCase()}`));

    let inserted = 0;
    let skipped = 0;

    for (const h of sourceList) {
        const dsKey = `${h.date}::${h.scope}`;
        const dnKey = `${h.date}::${String(h.name || '').toLowerCase()}`;
        if (existingDateScope.has(dsKey) || existingDateName.has(dnKey)) {
            skipped++;
            continue;
        }

        try {
            const [result] = await db.query(
                `INSERT IGNORE INTO holidays (holiday_date, name, scope, state_uf, city_name, is_recurring, default_status, active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
                [
                    h.date,
                    h.name,
                    h.scope,
                    h.state_uf || null,
                    h.city_name || null,
                    h.is_recurring ? 1 : 0,
                    configuredDefaultStatus !== 'FERIADO' ? configuredDefaultStatus : (h.default_status || configuredDefaultStatus)
                ]
            );
            if (result.affectedRows > 0) {
                inserted++;
                existingDateScope.add(dsKey);
                existingDateName.add(dnKey);
            } else {
                skipped++;
            }
        } catch (err) {
            console.warn(`[HolidayService] Erro ao inserir feriado ${h.date} (${h.name}):`, err.message);
        }
    }

    return {
        year: targetYear,
        inserted,
        skipped,
        totalProcessed: sourceList.length,
        source: sourceName,
        providerUsed,
        warning
    };
}

/**
 * Busca feriados dentro de um intervalo de datas (YYYY-MM-DD) usando uma conexão/pool específico,
 * considerando tanto datas exatas quanto feriados recorrentes (is_recurring = 1).
 */
async function getHolidaysInRangeWithConnection(conn, startDate, endDate, { activeOnly = true } = {}) {
    if (!startDate || !endDate) return [];
    const startIso = String(startDate).slice(0, 10);
    const endIso = String(endDate).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso) || !/^\d{4}-\d{2}-\d{2}$/.test(endIso) || startIso > endIso) {
        return [];
    }

    try {
        const [exactRows] = await conn.query(
            `SELECT id, DATE_FORMAT(holiday_date, '%Y-%m-%d') as holiday_date,
                    name, scope, state_uf, city_name, is_recurring, default_status, active
             FROM holidays
             WHERE holiday_date >= ? AND holiday_date <= ?
             ORDER BY holiday_date ASC, scope ASC`,
            [startIso, endIso]
        );

        const [recurringRows] = await conn.query(
            `SELECT id, DATE_FORMAT(holiday_date, '%Y-%m-%d') as holiday_date,
                    name, scope, state_uf, city_name, is_recurring, default_status, active
             FROM holidays
             WHERE is_recurring = 1 AND active = 1
             ORDER BY holiday_date ASC, scope ASC`
        );

        const exactKeys = new Set(
            (exactRows || []).map(r => `${r.holiday_date}::${String(r.name || '').trim().toLowerCase()}`)
        );

        const projectedRows = [];
        const startYear = parseInt(startIso.slice(0, 4), 10);
        const endYear = parseInt(endIso.slice(0, 4), 10);

        for (let yr = startYear; yr <= endYear; yr++) {
            for (const rec of (recurringRows || [])) {
                const monthDay = String(rec.holiday_date || '').slice(5, 10);
                if (!/^\d{2}-\d{2}$/.test(monthDay)) continue;
                if (monthDay === '02-29') {
                    const isLeap = (yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0;
                    if (!isLeap) continue;
                }
                const targetIso = `${yr}-${monthDay}`;
                if (targetIso < startIso || targetIso > endIso) continue;

                const dedupKey = `${targetIso}::${String(rec.name || '').trim().toLowerCase()}`;
                if (exactKeys.has(dedupKey)) continue;

                exactKeys.add(dedupKey);
                projectedRows.push({
                    ...rec,
                    holiday_date: targetIso
                });
            }
        }

        let combined = [...(exactRows || []), ...projectedRows];
        if (activeOnly) {
            combined = combined.filter(r => r && r.active !== 0 && r.active !== false);
        }

        combined.sort((a, b) => {
            const dCmp = String(a.holiday_date).localeCompare(String(b.holiday_date));
            if (dCmp !== 0) return dCmp;
            if (a.scope === 'NACIONAL' && b.scope !== 'NACIONAL') return -1;
            if (b.scope === 'NACIONAL' && a.scope !== 'NACIONAL') return 1;
            return String(a.scope || '').localeCompare(String(b.scope || ''));
        });

        return combined;
    } catch (err) {
        // Fallback gracioso caso a tabela ainda não exista
        return [];
    }
}

/**
 * Busca feriados ativos dentro de um intervalo de datas (YYYY-MM-DD).
 */
async function getHolidaysInRange(startDate, endDate, { activeOnly = true } = {}) {
    return getHolidaysInRangeWithConnection(db, startDate, endDate, { activeOnly });
}

/**
 * Busca feriados de um ano específico.
 */
async function getHolidaysByYear(year, { activeOnly = false } = {}) {
    const targetYear = parseInt(year, 10) || new Date().getFullYear();
    let query = `
        SELECT id, DATE_FORMAT(holiday_date, '%Y-%m-%d') as holiday_date,
               name, scope, state_uf, city_name, is_recurring, default_status, active
        FROM holidays
        WHERE YEAR(holiday_date) = ?
    `;
    if (activeOnly) {
        query += ' AND active = 1';
    }
    query += ' ORDER BY holiday_date ASC, scope ASC';
    const [rows] = await db.query(query, [targetYear]);
    return rows;
}

/**
 * Replica feriados marcados como recorrentes (is_recurring = 1) de um ano para o outro.
 */
async function replicateRecurringHolidays(fromYear, toYear) {
    const sourceYear = parseInt(fromYear, 10);
    const targetYear = parseInt(toYear, 10);

    const [rows] = await db.query(
        `SELECT DATE_FORMAT(holiday_date, '%m-%d') as month_day, name, scope, state_uf, city_name, default_status, active
         FROM holidays
         WHERE YEAR(holiday_date) = ? AND is_recurring = 1`,
        [sourceYear]
    );

    let inserted = 0;
    let skipped = 0;

    for (const r of rows) {
        // Handle leap day 02-29 gracefully
        let newDate = `${targetYear}-${r.month_day}`;
        if (r.month_day === '02-29') {
            const isLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
            if (!isLeap) continue;
        }
        const [result] = await db.query(
            `INSERT IGNORE INTO holidays (holiday_date, name, scope, state_uf, city_name, is_recurring, default_status, active)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
            [newDate, r.name, r.scope, r.state_uf, r.city_name, r.default_status || 'FERIADO', r.active ? 1 : 0]
        );
        if (result.affectedRows > 0) inserted++;
        else skipped++;
    }

    return { fromYear: sourceYear, toYear: targetYear, inserted, skipped };
}

/**
 * Salva o status padrão global para feriados em app_settings (criando a coluna se necessário).
 */
async function saveDefaultHolidayStatus(defaultStatus) {
    const cleanStatus = String(defaultStatus || '').trim();
    if (!cleanStatus) {
        throw new Error('Status padrão inválido.');
    }
    try {
        const [cols] = await db.query(`SHOW COLUMNS FROM app_settings LIKE 'holiday_default_status'`);
        if (cols.length === 0) {
            await db.query("ALTER TABLE app_settings ADD COLUMN holiday_default_status VARCHAR(50) DEFAULT 'FERIADO'");
        }
        await db.query('UPDATE app_settings SET holiday_default_status = ? WHERE id = 1', [cleanStatus]);
    } catch (err) {
        console.warn('[HolidayService] Erro ao salvar holiday_default_status em app_settings:', err.message);
        throw err;
    }
    return { defaultStatus: cleanStatus };
}

/**
 * Atualiza em lote o status padrão (default_status) de todos os feriados de um ano e persiste como padrão global.
 */
async function bulkUpdateDefaultStatus(year, defaultStatus) {
    const targetYear = parseInt(year, 10) || new Date().getFullYear();
    const cleanStatus = String(defaultStatus || '').trim();
    if (!cleanStatus) {
        throw new Error('Status padrão inválido.');
    }
    await saveDefaultHolidayStatus(cleanStatus);
    const [result] = await db.query(
        'UPDATE holidays SET default_status = ? WHERE YEAR(holiday_date) = ?',
        [cleanStatus, targetYear]
    );
    return { year: targetYear, defaultStatus: cleanStatus, updatedCount: result.affectedRows || 0 };
}

module.exports = {
    calculateEasterSunday,
    buildBrazilianNationalHolidays,
    syncNationalHolidays,
    testHolidayApiConnection,
    getHolidaysInRange,
    getHolidaysInRangeWithConnection,
    getHolidaysByYear,
    replicateRecurringHolidays,
    saveDefaultHolidayStatus,
    bulkUpdateDefaultStatus
};
