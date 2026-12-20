const db = require('../config/db');
const auditService = require('../services/auditService');

const listPdfs = async (req, res) => {
    try {
        // Retention period: 45 days
        const retentionDate = new Date();
        retentionDate.setDate(retentionDate.getDate() - 45);

        let query = 'SELECT p.id, p.file_name as name, p.generated_at as timestamp FROM proof_pdfs p WHERE p.generated_at >= ?';
        const queryParams = [retentionDate];

        if (req.user.permissions.includes('schedule:read:own') && !req.user.permissions.includes('schedule:read:all')) {
            const allowedDepts = [req.user.department, ...(req.user.managed_departments || [])];
            if (allowedDepts.length > 0) {
                const placeholders = allowedDepts.map(() => '?').join(',');
                query += ` AND p.department IN (${placeholders})`;
                queryParams.push(...allowedDepts);
            } else {
                query += ' AND p.department = ?';
                queryParams.push(req.user.department);
            }
        }
        query += ' ORDER BY p.generated_at DESC';

        const [pdfs] = await db.query(query, queryParams);
        res.json(pdfs);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching proof PDFs', error: error.message });
    }
};

const downloadPdf = async (req, res) => {
    try {
        const { id } = req.params;
        const [pdfRows] = await db.query('SELECT * FROM proof_pdfs WHERE id = ?', [id]);

        if (pdfRows.length === 0) {
            return res.status(404).json({ message: 'PDF not found' });
        }
        const pdf = pdfRows[0];

        // Check permission
        if (req.user.permissions.includes('schedule:read:own') && !req.user.permissions.includes('schedule:read:all')) {
            const allowedDepts = [req.user.department, ...(req.user.managed_departments || [])];
            if (!allowedDepts.includes(pdf.department)) {
                return res.status(403).json({ message: 'Forbidden: You can only download PDFs from your allowed departments.' });
            }
        }

        // The data_url is in the format "data:application/pdf;base64,JVBERi0xLjMKJ..."
        // We need to extract the base64 part.
        const parts = pdf.data_url.split(',');
        if (parts.length !== 2 || !parts[0].includes('base64')) {
            throw new Error('Invalid data URL format in database.');
        }

        const base64Data = parts[1];
        const pdfBuffer = Buffer.from(base64Data, 'base64');

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${pdf.file_name}"`);
        res.send(pdfBuffer);

    } catch (error) {
        console.error("Download PDF error:", error);
        res.status(500).json({ message: 'Error downloading PDF', error: error.message });
    }
};

const deletePdf = async (req, res) => {
    try {
        const { id } = req.params;
        const [pdfRows] = await db.query('SELECT file_name FROM proof_pdfs WHERE id = ?', [id]);
        if (pdfRows.length === 0) {
            return res.status(404).json({ message: 'PDF record not found' });
        }
        const pdf = pdfRows[0];

        await db.query('DELETE FROM proof_pdfs WHERE id = ?', [id]);
        await auditService.logAction(req.user.id, 'PROOF_PDF_DELETE', `Deleted proof PDF '${pdf.file_name}'.`);

        res.status(204).send();
    } catch (error) {
        res.status(500).json({ message: 'Error deleting PDF', error: error.message });
    }
};

const saveManualProof = async (req, res) => {
    const { name, dataUrl, weekStartDate, weekEndDate, department: reqDepartment } = req.body;
    const user = req.user;

    if (!name || !dataUrl || !weekStartDate || !weekEndDate) {
        return res.status(400).json({ message: 'Missing required PDF data.' });
    }

    const targetDepartment = reqDepartment || user.department;

    try {
        await db.query(
            'INSERT INTO proof_pdfs (file_name, data_url, user_id, department, week_start_date, week_end_date) VALUES (?, ?, ?, ?, ?, ?)',
            [name, dataUrl, user.id, targetDepartment, weekStartDate, weekEndDate]
        );
        
        await auditService.logAction(req.user.id, 'PROOF_PDF_MANUAL_SAVE', `Manually generated PDF proof '${name}' was saved.`);

        res.status(201).json({ message: 'Proof PDF saved successfully.' });
    } catch (error) {
        console.error("Manual Proof PDF Save Error:", error);
        res.status(500).json({ message: 'Error saving manual proof PDF', error: error.message });
    }
};


module.exports = { listPdfs, downloadPdf, deletePdf, saveManualProof };