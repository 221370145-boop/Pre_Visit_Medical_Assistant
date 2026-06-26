// services/apiService.js
// Centralized API service for PVMA backend (MoEI-Proactive Model)

// ─── Configuration ────────────────────────────────────
// Change this to your backend server URL.
// For local development: 'http://localhost:8000'
// For production: your deployed server URL
const API_BASE_URL = 'http://localhost:8000';
const REQUEST_TIMEOUT = 60000; // 60 seconds
const SOAP_TIMEOUT = 120000; // 120 seconds for SOAP (model needs more time)

// ─── Helpers ──────────────────────────────────────────

const fetchWithTimeout = async (url, options = {}, timeout = REQUEST_TIMEOUT) => {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal,
        });
        clearTimeout(id);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } catch (error) {
        clearTimeout(id);
        if (error.name === 'AbortError') {
            throw new Error('Request timed out');
        }
        throw error;
    }
};

// ─── API Functions ────────────────────────────────────

/**
 * Check if the backend is running and healthy.
 * @returns {Promise<{status, components_loaded, mode, uptime_seconds, device}>}
 */
export const checkHealth = async () => {
    try {
        return await fetchWithTimeout(`${API_BASE_URL}/health`);
    } catch {
        return null;
    }
};

/**
 * Send a chat message to the model and get a response.
 * @param {string} message - The user's message
 * @param {Array} conversationHistory - Array of {role, content} objects
 * @param {string} sessionId - Session identifier
 * @returns {Promise<string>} The model's response text
 */
export const chatWithModel = async (message, conversationHistory = [], sessionId = 'default') => {
    try {
        const data = await fetchWithTimeout(`${API_BASE_URL}/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message,
                session_id: sessionId,
                conversation_history: conversationHistory,
            }),
        });
        return data.response || null;
    } catch (error) {
        console.warn('chatWithModel failed, using fallback:', error.message);
        return null; // Caller handles fallback
    }
};

/**
 * Generate a clinical summary from conversation messages.
 * @param {Array} messages - Array of {sender, text} objects
 * @returns {Promise<string>} Clinical summary text
 */
export const generateSummary = async (messages, patientInfo = null) => {
    try {
        const data = await fetchWithTimeout(`${API_BASE_URL}/summary`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messages, patient_info: patientInfo }),
        });
        return data.summary || null;
    } catch (error) {
        console.warn('generateSummary failed:', error.message);
        return null;
    }
};

/**
 * Extract the reason for visit from conversation messages.
 * @param {Array} messages - Array of {sender, text} objects
 * @returns {Promise<string>} Reason for visit text
 */
export const generateReasonForVisit = async (messages, patientInfo = null) => {
    try {
        const data = await fetchWithTimeout(`${API_BASE_URL}/reason-for-visit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messages, patient_info: patientInfo }),
        });
        return data.reason || null;
    } catch (error) {
        console.warn('generateReasonForVisit failed:', error.message);
        return null;
    }
};

/**
 * Generate structured SOAP note sections from conversation messages.
 * @param {Array} messages - Array of {sender, text} objects
 * @returns {Promise<{S: string[], O: string[], A: string[], P: string[]}>}
 */
export const generateSOAP = async (messages, patientInfo = null) => {
    try {
        const data = await fetchWithTimeout(`${API_BASE_URL}/generate-soap`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messages, patient_info: patientInfo }),
        }, SOAP_TIMEOUT);
        if (!data) return null;

        const toArray = (val) => {
            if (!val) return [];
            
            const formatItem = (item) => {
                if (typeof item === 'string') return item;
                if (item === null || item === undefined) return '';
                if (typeof item === 'object') {
                    const parts = [];
                    for (const [k, v] of Object.entries(item)) {
                        if (v !== null && v !== undefined && v !== '') {
                            parts.push(`${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
                        }
                    }
                    return parts.join(' | ');
                }
                return String(item);
            };

            if (Array.isArray(val)) return val.map(formatItem).filter(l => l.trim());
            if (typeof val === 'string') return val.split('\n').filter(l => l.trim());
            if (typeof val === 'object') {
                return Object.entries(val)
                    .filter(([_, v]) => v !== null && v !== undefined && v !== '')
                    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
                    .filter(l => l.trim());
            }
            return [String(val)];
        };

        return {
            S: toArray(data.Subjective || data.subjective || data.S),
            O: toArray(data.Objective || data.objective || data.O),
            A: toArray(data.Assessment || data.assessment || data.A),
            P: toArray(data.Plan || data.plan || data.P),
            // Keep originals for screens that use full keys
            Subjective: toArray(data.Subjective || data.subjective || data.S),
            Objective: toArray(data.Objective || data.objective || data.O),
            Assessment: toArray(data.Assessment || data.assessment || data.A),
            Plan: toArray(data.Plan || data.plan || data.P),
            soap: data.soap,
        };
    } catch (error) {
        console.warn('generateSOAP failed:', error.message);
        return null;
    }
};

export default {
    API_BASE_URL,
    checkHealth,
    chatWithModel,
    generateSummary,
    generateReasonForVisit,
    generateSOAP,
};
