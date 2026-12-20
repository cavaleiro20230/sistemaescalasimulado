
const { GoogleGenAI } = require('@google/genai');
const db = require('../config/db');

const getAuditLogs = async (req, res) => {
    try {
        const query = `
            SELECT a.id, a.action_type, a.details, a.timestamp, u.name as userName, u.email as userEmail
            FROM audit_logs a
            LEFT JOIN users u ON a.user_id = u.id
            ORDER BY a.timestamp DESC
            LIMIT 100;
        `;
        const [logs] = await db.query(query);
        res.json(logs);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching audit logs', error: error.message });
    }
};

// Updated model to gemini-3-flash-preview for summarization task
const summarizeLogs = async (req, res) => {
    const { logs } = req.body;

    if (!logs || !Array.isArray(logs) || logs.length === 0) {
        return res.status(400).json({ message: "No logs provided for summarization." });
    }

    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        // Format logs into a readable string for the AI
        const formattedLogs = logs.map(log => 
            `[${new Date(log.timestamp).toLocaleString('pt-BR')}] User: ${log.userName || 'System'} | Action: ${log.action_type} | Details: ${log.details}`
        ).join('\n');

        const prompt = `Please provide a concise summary of the following audit log activities in Portuguese. Highlight the most frequent actions, key changes made by specific users, and any important security-related events like user creation or login.

Logs:
${formattedLogs}`;

        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
        });

        const summary = response.text;
        res.json({ summary });

    } catch (error) {
        console.error("AI Summarization Error:", error);
        res.status(500).json({ message: 'Error summarizing audit logs with AI.', error: error.message });
    }
};

module.exports = { getAuditLogs, summarizeLogs };
