import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Platform,
    SafeAreaView,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
    Image,
    Modal,
    Linking
} from 'react-native';
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

// API Service
import { generateSummary, generateSOAP, generateReasonForVisit } from '../services/apiService';

// Cross-platform alert
const showAlert = (title, message) => {
    if (Platform.OS === 'web') {
        window.alert(`${title}\n\n${message}`);
    } else {
        Alert.alert(title, message);
    }
};

export default function ConsultationReportScreen({ route, navigation }) {
    const { sessionDate, doctorName, doctorSpecialization, messages, vitals, sessionId, patientEmail, patientInfo } = route.params;
    const [downloading, setDownloading] = useState(false);
    const [showConversation, setShowConversation] = useState(false);
    const [showDocuments, setShowDocuments] = useState(true);
    const [selectedImage, setSelectedImage] = useState(null);
    const { width } = useWindowDimensions();
    const isWeb = Platform.OS === 'web';
    const isWide = width > 768;

    // AI Data States
    const [summary, setSummary] = useState(null);
    const [summaryLoading, setSummaryLoading] = useState(true);
    const [reasonForVisit, setReasonForVisit] = useState(null);
    const [reasonLoading, setReasonLoading] = useState(true);
    const [soapData, setSoapData] = useState(null);
    const [soapLoading, setSoapLoading] = useState(true);

    // Helper to build Firebase cache URL
    const cacheBase = patientEmail && sessionId
        ? `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patientEmail}/${sessionId}/_meta`
        : null;

    // Helper: build message data for API calls
    const getMsgData = () => (messages || []).map(m => ({
        sender: m.sender === 'user' ? 'user' : 'bot',
        text: m.text || ''
    }));

    // Load all AI data: Summary, Reason for Visit, SOAP — from Firebase cache first, then generate
    useEffect(() => {
        if (!messages || messages.length === 0) {
            setSummaryLoading(false);
            setReasonLoading(false);
            setSoapLoading(false);
            return;
        }

        // --- SUMMARY ---
        const fetchSummary = async (resolvedPatientInfo) => {
            try {
                if (cacheBase) {
                    const res = await fetch(`${cacheBase}/aiSummary.json`);
                    const cached = await res.json();
                    if (cached) { setSummary(cached); setSummaryLoading(false); return; }
                }
                const result = await generateSummary(getMsgData(), resolvedPatientInfo);
                setSummary(result);
                if (result && cacheBase) {
                    await fetch(`${cacheBase}/aiSummary.json`, {
                        method: 'PUT', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(result)
                    });
                }
            } catch (e) { console.warn('Summary fetch failed:', e); }
            finally { setSummaryLoading(false); }
        };

        // --- REASON FOR VISIT ---
        const fetchReason = async (resolvedPatientInfo) => {
            try {
                if (cacheBase) {
                    const res = await fetch(`${cacheBase}/aiReason.json`);
                    const cached = await res.json();
                    if (cached) { setReasonForVisit(cached); setReasonLoading(false); return; }
                }
                const result = await generateReasonForVisit(getMsgData(), resolvedPatientInfo);
                setReasonForVisit(result);
                if (result && cacheBase) {
                    await fetch(`${cacheBase}/aiReason.json`, {
                        method: 'PUT', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(result)
                    });
                }
            } catch (e) { console.warn('Reason fetch failed:', e); }
            finally { setReasonLoading(false); }
        };

        // --- SOAP ---
        const fetchSoap = async (resolvedPatientInfo) => {
            try {
                if (cacheBase) {
                    const res = await fetch(`${cacheBase}/aiSoap.json`);
                    const cached = await res.json();
                    if (cached) { setSoapData(cached); setSoapLoading(false); return; }
                }
                const result = await generateSOAP(getMsgData(), resolvedPatientInfo);
                setSoapData(result);
                if (result && cacheBase) {
                    await fetch(`${cacheBase}/aiSoap.json`, {
                        method: 'PUT', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(result)
                    });
                }
            } catch (e) { console.warn('SOAP fetch failed:', e); }
            finally { setSoapLoading(false); }
        };

        // Run all in parallel, but first resolve patientInfo if missing
        const initializeAndFetch = async () => {
            let localPatientInfo = patientInfo ? { ...patientInfo } : null;
            
            // If missing and we have patientEmail, fetch from Firebase
            if (!localPatientInfo && patientEmail) {
                try {
                    const patientRes = await fetch('https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/patientData.json');
                    const patientData = await patientRes.json();
                    if (patientData) {
                        const emailToMatch = patientEmail.replace(/_/g, '.');
                        const found = Object.values(patientData).find(u => u.Email?.toLowerCase() === emailToMatch?.toLowerCase());
                        if (found) {
                            localPatientInfo = {
                                age: found.Age || null,
                                gender: found.Gender || null,
                                bloodGroup: found.BloodGroup || null,
                                name: found.FullName || null,
                            };
                        }
                    }
                } catch(e) {
                    console.warn('Failed to fetch patient profile for AI context:', e);
                }
            }

            // Ensure vitals are included — from route params or Firebase _meta
            if (localPatientInfo && !localPatientInfo.vitals) {
                if (vitals) {
                    localPatientInfo.vitals = vitals;
                } else if (patientEmail && sessionId) {
                    try {
                        const vitalsRes = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patientEmail}/${sessionId}/_meta/vitals.json`);
                        const cachedVitals = await vitalsRes.json();
                        if (cachedVitals) localPatientInfo.vitals = cachedVitals;
                    } catch(e) {
                        console.warn('Failed to fetch vitals for AI context:', e);
                    }
                }
            }

            fetchSummary(localPatientInfo);
            fetchReason(localPatientInfo);
            fetchSoap(localPatientInfo);
        };
        
        initializeAndFetch();
    }, []);

    // Helper: parse SOAP sections
    const parseSoapSection = (data, key) => {
        if (!data) return null;
        const val = data[key] || data[key.toLowerCase()] || data[key.charAt(0)];
        if (!val) return null;
        if (Array.isArray(val)) return val;
        return val.split('\n').filter(l => l.trim());
    };

    // Vital signs data
    const vitalSigns = [
        { label: 'Blood Pressure', value: vitals?.bloodPressure || 'N/A', unit: vitals?.bloodPressure ? 'mmHg' : '', icon: 'heart' },
        { label: 'Heart Rate', value: vitals?.heartRate || 'N/A', unit: vitals?.heartRate ? 'bpm' : '', icon: 'pulse' },
        { label: 'Temperature', value: vitals?.temperature || 'N/A', unit: vitals?.temperature ? '°F' : '', icon: 'thermometer' },
        { label: 'Body Weight', value: vitals?.bodyWeight || 'N/A', unit: vitals?.bodyWeight ? 'kg' : '', icon: 'barbell' },

    ];

    // Build styled HTML report
    const buildReportHtml = () => {
        const vitalsHtml = vitalSigns.map(v =>
            `<tr><td style="padding:6px 12px;color:#6b7280;">${v.label}</td><td style="padding:6px 12px;font-weight:bold;color:${v.value === 'N/A' ? '#9ca3af' : '#1f2937'};">${v.value} ${v.unit}</td></tr>`
        ).join('');

        const conversationHtml = messages
            ? messages.map(m => {
                const isUser = m.sender === 'user';
                return `<div style="margin-bottom:12px;">
                    <span style="font-weight:bold;color:${isUser ? '#2563eb' : '#059669'};">
                        ${isUser ? 'Patient' : 'Assistant'}
                    </span>
                    <div style="background:${isUser ? '#eff6ff' : '#f0fdf4'};padding:10px 14px;border-radius:8px;margin-top:4px;color:#374151;">
                        ${m.text}
                    </div>
                    ${m.time ? `<span style="font-size:11px;color:#9ca3af;">${m.time}</span>` : ''}
                </div>`;
            }).join('')
            : '<p style="color:#9ca3af;">No conversation data available.</p>';

        return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Consultation Report - ${doctorName}</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', 'Helvetica', Arial, sans-serif; padding: 40px; background: #fff; color: #1f2937; max-width: 800px; margin: 0 auto; }
        h1 { color: #2A9D8F; margin-bottom: 4px; font-size: 26px; }
        .header { border-bottom: 2px solid #e5e7eb; padding-bottom: 20px; margin-bottom: 24px; }
        .meta { color: #6b7280; font-size: 14px; margin: 4px 0; }
        .section-title { color: #2A9D8F; font-size: 16px; font-weight: bold; margin-top: 28px; margin-bottom: 12px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; }
        .summary-box { background: #f0fdf9; padding: 16px; border-radius: 8px; border-left: 4px solid #2A9D8F; margin-bottom: 16px; color: #6b7280; font-style: italic; }
        table { border-collapse: collapse; width: 100%; margin-bottom: 16px; }
        table tr:nth-child(even) { background: #f9fafb; }
        .footer { margin-top: 50px; font-size: 11px; color: #9ca3af; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 16px; }
        @media print { body { padding: 20px; } }
    </style>
</head>
<body>
    <div class="header">
        <h1>Consultation Report</h1>
        <p class="meta"><strong>Date:</strong> ${sessionDate}</p>
        <p class="meta"><strong>Doctor:</strong> ${doctorName}${doctorSpecialization ? ' — ' + doctorSpecialization : ''}</p>
    </div>

    <div class="section-title">Vital Signs</div>
    <table>${vitalsHtml}</table>
     <div class="section-title">Clinical Summary</div>
    <div class="summary-box">${summary || 'Summary not available.'}</div>

    <div class="section-title">Conversation</div>
    ${conversationHtml}

    <div class="footer">
        Generated by MedAssist AI Platform &bull; ${new Date().toLocaleDateString()}
    </div>
</body>
</html>`;
    };

    const handleDownload = async () => {
        setDownloading(true);
        try {
            const html = buildReportHtml();

            if (Platform.OS === 'web') {
                const blob = new Blob([html], { type: 'text/html' });
                const blobUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = `Consultation_Report_${(sessionDate || 'report').replace(/[\/\\]/g, '-')}.html`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(blobUrl);
                showAlert('✅ Downloaded', 'Report downloaded successfully!\n\nTo save as PDF: Open the file in your browser → Press Ctrl+P → Select "Save as PDF".');
            } else {
                const { uri } = await Print.printToFileAsync({ html });
                if (await Sharing.isAvailableAsync()) {
                    await Sharing.shareAsync(uri, {
                        mimeType: 'application/pdf',
                        dialogTitle: 'Save Consultation Report',
                        UTI: 'com.adobe.pdf'
                    });
                    showAlert('✅ Success', 'Report saved successfully!');
                } else {
                    showAlert('Report Generated', 'PDF created but sharing is not available on this device.');
                }
            }
        } catch (error) {
            console.error('Download Error:', error);
            showAlert('Error', 'Failed to generate report.');
        } finally {
            setDownloading(false);
        }
    };

    const VitalCard = ({ v }) => {
        const isNA = v.value === 'N/A';
        return (
            <View style={styles.vitalCard}>
                <View style={styles.vitalIconRow}>
                    <View style={styles.vitalIconBox}>
                        <Ionicons name={v.icon} size={14} color={Colors.primary} />
                    </View>
                    <Text style={styles.vitalLabel}>{v.label}</Text>
                </View>
                <Text style={[styles.vitalValue, isNA && { color: Colors.textMuted }]}>
                    {v.value}{!isNA ? ` ${v.unit}` : ''}
                </Text>
            </View>
        );
    };

    // Extract attachments from messages
    const attachments = messages ? messages.filter(m => m.isAttachment && (m.imageUri || m.documentUri)) : [];

    // Rich text formatter for clinical content
    const renderFormattedText = (text) => {
        if (!text) return null;
        const lines = text.split('\n');
        return lines.map((line, idx) => {
            const trimmed = line.trim();
            if (!trimmed) return <View key={idx} style={{ height: 8 }} />;

            // Section headers (e.g. "Reason for Visit:", "Chief Complaint:")
            if (/^[A-Z][A-Za-z\s()]+:/.test(trimmed) && !trimmed.startsWith('•') && trimmed.indexOf(':') < 40) {
                const colonIdx = trimmed.indexOf(':');
                const label = trimmed.substring(0, colonIdx + 1);
                const rest = trimmed.substring(colonIdx + 1).trim();
                return (
                    <View key={idx} style={{ marginTop: idx > 0 ? 10 : 0 }}>
                        <Text style={styles.clinicalLabel}>{label}</Text>
                        {rest ? <Text style={styles.clinicalValue}>{rest}</Text> : null}
                    </View>
                );
            }

            // Bullet points
            if (trimmed.startsWith('•') || trimmed.startsWith('-')) {
                const bulletContent = trimmed.replace(/^[•\-]\s*/, '');
                // Check for label: value inside bullet
                const bulletColonIdx = bulletContent.indexOf(':');
                if (bulletColonIdx > 0 && bulletColonIdx < 30) {
                    const bLabel = bulletContent.substring(0, bulletColonIdx + 1);
                    const bVal = bulletContent.substring(bulletColonIdx + 1).trim();
                    return (
                        <View key={idx} style={styles.bulletRow}>
                            <Text style={styles.bulletDot}>•</Text>
                            <Text style={styles.clinicalValue}>
                                <Text style={{ fontWeight: '600', color: Colors.textPrimary }}>{bLabel}</Text>
                                {' '}{bVal}
                            </Text>
                        </View>
                    );
                }
                return (
                    <View key={idx} style={styles.bulletRow}>
                        <Text style={styles.bulletDot}>•</Text>
                        <Text style={styles.clinicalValue}>{bulletContent}</Text>
                    </View>
                );
            }

            // Regular paragraph
            return <Text key={idx} style={styles.clinicalValue}>{trimmed}</Text>;
        });
    };

    const handleDelete = () => {
        const doDelete = async () => {
            if (!patientEmail || !sessionId) {
                console.warn('Delete: Missing params — patientEmail:', patientEmail, 'sessionId:', sessionId);
                showAlert('Error', 'Missing session data to delete. Please try again from your dashboard.');
                return;
            }

            const url = `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patientEmail}/${sessionId}.json`;
            console.log('Deleting consultation at:', url);

            try {
                const response = await fetch(url, { method: 'DELETE' });

                if (response.ok) {
                    console.log('Delete successful, status:', response.status);
                    if (Platform.OS === 'web') {
                        window.alert('Consultation record deleted successfully.');
                    } else {
                        Alert.alert('Deleted', 'Consultation record deleted successfully.');
                    }
                    // Reset nav stack so user can't go back to this deleted report
                    navigation.reset({
                        index: 0,
                        routes: [{ name: 'Patient' }],
                    });
                } else {
                    console.error('Delete failed with status:', response.status);
                    showAlert('Error', `Failed to delete record. Server responded with status ${response.status}.`);
                }
            } catch (error) {
                console.error('Delete Error:', error);
                showAlert('Error', 'Network error. Could not delete the record.');
            }
        };

        if (Platform.OS === 'web') {
            if (window.confirm('Delete Report?\n\nAre you sure you want to permanently delete this consultation report?')) {
                doDelete();
            }
        } else {
            Alert.alert(
                'Delete Report',
                'Are you sure you want to permanently delete this consultation report?',
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: doDelete }
                ]
            );
        }
    };

    return (
        <ScreenWrapper fullWidth={isWeb}>
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="dark-content" backgroundColor={Colors.surface} />

                {/* Header — full width */}
                <View style={[styles.header, isWeb && styles.headerWeb]}>
                    <View style={isWide ? styles.headerInnerWide : styles.headerInner}>
                        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                            <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
                        </TouchableOpacity>
                        <Text style={styles.headerTitle}>Consultation Report</Text>

                        <TouchableOpacity onPress={handleDelete} style={styles.deleteHeaderBtn}>
                            <Ionicons name="trash-outline" size={20} color={Colors.error} />
                        </TouchableOpacity>
                    </View>
                </View>

                <ScrollView contentContainerStyle={[styles.content, isWide && styles.contentWide]}>
                    {/* Report Card */}
                    <View style={[styles.reportCard, isWide && styles.reportCardWide]}>
                        {/* Report Header */}
                        <View style={styles.reportHeader}>
                            <View style={styles.reportIconBox}>
                                <Ionicons name="document-text" size={28} color={Colors.primary} />
                            </View>
                            <View style={{ marginLeft: 14, flex: 1 }}>
                                <Text style={styles.docTitle}>Consultation Summary</Text>
                                <Text style={styles.docDate}>{sessionDate}</Text>
                            </View>
                        </View>

                        <View style={styles.divider} />

                        {/* Doctor Info */}
                        <Text style={styles.sectionTitle}>Doctor</Text>
                        <View style={styles.infoRow}>
                            <Ionicons name="person" size={16} color={Colors.primary} />
                            <Text style={styles.infoText}>{doctorName}</Text>
                        </View>
                        {doctorSpecialization ? (
                            <View style={[styles.infoRow, { marginTop: 4 }]}>
                                <Ionicons name="medical" size={16} color={Colors.textMuted} />
                                <Text style={[styles.infoText, { color: Colors.textMuted }]}>{doctorSpecialization}</Text>
                            </View>
                        ) : null}

                        <View style={styles.divider} />

                        {/* Vital Signs Section */}
                        <View style={styles.vitalsHeader}>
                            <Text style={styles.sectionTitle}>Vital Signs</Text>
                            {!vitals && (
                                <View style={styles.naBadge}>
                                    <Text style={styles.naBadgeText}>Not provided</Text>
                                </View>
                            )}
                        </View>
                        <View style={styles.vitalsGrid}>
                            {vitalSigns.map((v, idx) => (
                                <VitalCard key={idx} v={v} />
                            ))}
                        </View>

                        <View style={styles.divider} />

                        {/* Clinical Summary Section */}
                        <Text style={styles.sectionTitle}>Clinical Summary (AI Generated)</Text>
                        {summaryLoading ? (
                            <View style={styles.summaryPlaceholder}>
                                <ActivityIndicator size="small" color={Colors.primary} />
                                <Text style={[styles.placeholderTitle, { marginTop: 12 }]}>Generating Summary...</Text>
                                <Text style={styles.placeholderText}>
                                    The AI model is analyzing the conversation to generate a clinical summary.
                                </Text>
                            </View>
                        ) : summary ? (
                            <View style={styles.summaryCard}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                                    <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
                                    <Text style={[styles.placeholderTitle, { color: Colors.success, marginLeft: 6, marginBottom: 0 }]}>Summary Generated</Text>
                                </View>
                                <View>{renderFormattedText(summary)}</View>
                            </View>
                        ) : (
                            <View style={styles.summaryPlaceholder}>
                                <Ionicons name="flask" size={28} color={Colors.primary} style={{ marginBottom: 8 }} />
                                <Text style={styles.placeholderTitle}>Summary Unavailable</Text>
                                <Text style={styles.placeholderText}>
                                    Could not connect to the AI model. Please ensure the backend server is running.
                                </Text>
                            </View>
                        )}

                        <View style={styles.divider} />

                        {/* Uploaded Documents Section */}
                        <>
                            <TouchableOpacity
                                style={styles.conversationToggle}
                                onPress={() => setShowDocuments(!showDocuments)}
                            >
                                <View style={styles.toggleLeft}>
                                    <Ionicons name="document-attach-outline" size={18} color={Colors.primary} />
                                    <Text style={styles.sectionTitleInline}>Uploaded Documents</Text>
                                    <View style={styles.badge}>
                                        <Text style={styles.badgeText}>{attachments.length}</Text>
                                    </View>
                                </View>
                                <Ionicons
                                    name={showDocuments ? 'chevron-up' : 'chevron-down'}
                                    size={20}
                                    color={Colors.textMuted}
                                />
                            </TouchableOpacity>

                            {showDocuments && (
                                <View style={styles.documentsContainer}>
                                    {attachments.length > 0 ? (
                                        attachments.map((doc, idx) => (
                                            <TouchableOpacity
                                                key={idx}
                                                style={styles.documentItem}
                                                onPress={() => {
                                                    if (doc.imageUri) {
                                                        setSelectedImage(doc.imageUri);
                                                    } else if (doc.documentUri) {
                                                        Linking.openURL(doc.documentUri).catch(err => {
                                                            console.error("Couldn't open document", err);
                                                            showAlert('Error', 'Could not open document.');
                                                        });
                                                    }
                                                }}
                                            >
                                                {doc.imageUri ? (
                                                    <Image source={{ uri: doc.imageUri }} style={styles.documentThumb} />
                                                ) : (
                                                    <View style={[styles.documentThumb, { backgroundColor: Colors.surfaceLight, alignItems: 'center', justifyContent: 'center' }]}>
                                                        <Ionicons name="document-text" size={24} color={Colors.primary} />
                                                    </View>
                                                )}
                                                <View style={styles.documentInfo}>
                                                    <Text style={styles.documentName}>Attachment {idx + 1}</Text>
                                                    <Text style={styles.documentTime}>{doc.time || doc.date || 'Patient Upload'}</Text>
                                                </View>
                                                <Ionicons name="eye-outline" size={20} color={Colors.primary} />
                                            </TouchableOpacity>
                                        ))
                                    ) : (
                                        <Text style={{ color: Colors.textMuted, padding: 10 }}>No documents uploaded for this session.</Text>
                                    )}
                                </View>
                            )}

                            <View style={styles.divider} />
                        </>

                        {/* Conversation Section — Inline Toggle */}
                        <TouchableOpacity
                            style={styles.conversationToggle}
                            onPress={() => setShowConversation(!showConversation)}
                        >
                            <View style={styles.toggleLeft}>
                                <Ionicons name="chatbubbles-outline" size={18} color={Colors.primary} />
                                <Text style={styles.sectionTitleInline}>Conversation</Text>
                            </View>
                            <Ionicons
                                name={showConversation ? 'chevron-up' : 'chevron-down'}
                                size={20}
                                color={Colors.textMuted}
                            />
                        </TouchableOpacity>

                        {showConversation && (
                            <View style={styles.conversationContainer}>
                                {messages && messages.length > 0 ? (
                                    messages.map((msg, idx) => (
                                        <View
                                            key={msg.id || idx}
                                            style={[
                                                styles.messageBubble,
                                                msg.sender === 'user' ? styles.userBubble : styles.botBubble
                                            ]}
                                        >
                                            <Text style={[
                                                styles.senderLabel,
                                                msg.sender === 'user' && { color: 'rgba(255,255,255,0.7)' }
                                            ]}>
                                                {msg.sender === 'user' ? '🧑 Patient' : '🤖 Assistant'}
                                            </Text>
                                            <Text style={[
                                                styles.messageText,
                                                msg.sender === 'user' ? styles.userMessageText : styles.botMessageText
                                            ]}>
                                                {msg.text}
                                            </Text>
                                            {msg.time ? (
                                                <Text style={[
                                                    styles.messageTime,
                                                    msg.sender === 'user' && { color: 'rgba(255,255,255,0.5)' }
                                                ]}>{msg.time}</Text>
                                            ) : null}
                                        </View>
                                    ))
                                ) : (
                                    <View style={styles.emptyConversation}>
                                        <Ionicons name="chatbubble-ellipses-outline" size={40} color={Colors.border} />
                                        <Text style={styles.emptyText}>No conversation data available</Text>
                                    </View>
                                )}
                            </View>
                        )}
                    </View>

                    {/* Download Button */}
                    <TouchableOpacity
                        style={[styles.downloadBtn, isWide && styles.downloadBtnWide]}
                        onPress={handleDownload}
                        disabled={downloading}
                    >
                        <Ionicons name="download-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
                        <Text style={styles.downloadBtnText}>{downloading ? 'Downloading...' : 'Download Report'}</Text>
                    </TouchableOpacity>
                </ScrollView>

                {/* Document Viewer Modal */}
                {selectedImage && (
                    <Modal visible={true} transparent={true} animationType="fade">
                        <View style={styles.modalOverlay}>
                            <SafeAreaView style={{ flex: 1 }}>
                                <View style={styles.modalHeader}>
                                    <View style={{ width: 40 }} />
                                    <Text style={styles.modalTitle}>Document View</Text>
                                    <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedImage(null)}>
                                        <Ionicons name="close" size={28} color="#fff" />
                                    </TouchableOpacity>
                                </View>
                                <View style={styles.modalContent}>
                                    <Image
                                        source={{ uri: selectedImage }}
                                        style={styles.fullScreenImage}
                                        resizeMode="contain"
                                    />
                                </View>
                            </SafeAreaView>
                        </View>
                    </Modal>
                )}
            </SafeAreaView>
        </ScreenWrapper>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background,
    },

    /* Header */
    header: {
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
        backgroundColor: Colors.surface,
    },
    headerWeb: {
        ...Shadows.sm,
    },
    headerInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: Spacing.lg,
    },
    headerInnerWide: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.xl,
        paddingVertical: Spacing.md,
        maxWidth: 1200,
        alignSelf: 'center',
        width: '100%',
    },
    backBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.surfaceLight || '#f3f4f6',
        alignItems: 'center',
        justifyContent: 'center',
    },
    deleteHeaderBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.error + '15',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerWeb: {
        ...Shadows.sm,
    },
    headerInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: Spacing.lg,
    },
    headerInnerWide: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.xl,
        paddingVertical: Spacing.md,
        maxWidth: 1200,
        alignSelf: 'center',
        width: '100%',
    },
    backBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.surfaceLight || '#f3f4f6',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        ...Typography.h4,
        color: Colors.textPrimary,
    },

    /* Content */
    content: {
        padding: Spacing.md,
        paddingBottom: 40,
    },
    contentWide: {
        maxWidth: 900,
        alignSelf: 'center',
        width: '100%',
        padding: Spacing.xl,
    },

    /* Report Card */
    reportCard: {
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        ...Shadows.md,
        marginBottom: Spacing.lg,
    },
    reportCardWide: {
        padding: Spacing.xl,
    },
    reportHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    reportIconBox: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: Colors.primaryMuted || '#e6f7f5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    docTitle: {
        ...Typography.h4,
        color: Colors.textPrimary,
    },
    docDate: {
        ...Typography.small,
        color: Colors.textMuted,
        marginTop: 2,
    },
    divider: {
        height: 1,
        backgroundColor: Colors.border,
        marginVertical: Spacing.lg,
    },
    sectionTitle: {
        ...Typography.bodySemiBold,
        color: Colors.primary,
        marginBottom: Spacing.sm,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    infoText: {
        ...Typography.body,
        color: Colors.textPrimary,
    },

    /* Vitals */
    vitalsHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: Spacing.sm,
    },
    naBadge: {
        backgroundColor: Colors.warningLight || '#fef3c7',
        paddingVertical: 2,
        paddingHorizontal: 8,
        borderRadius: BorderRadius.round,
    },
    naBadgeText: {
        ...Typography.tiny,
        color: Colors.warning,
        fontWeight: '600',
    },
    vitalsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.sm,
    },
    vitalCard: {
        width: '48%',
        backgroundColor: Colors.surfaceLight || '#f9fafb',
        padding: Spacing.md,
        borderRadius: BorderRadius.md,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    vitalIconRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 4,
    },
    vitalIconBox: {
        width: 22,
        height: 22,
        borderRadius: 6,
        backgroundColor: Colors.primaryMuted || '#e6f7f5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    vitalLabel: {
        fontSize: 11,
        color: Colors.textMuted,
        fontWeight: '500',
    },
    vitalValue: {
        ...Typography.bodySemiBold,
        color: Colors.textPrimary,
    },

    /* Summary Placeholder */
    summaryPlaceholder: {
        backgroundColor: Colors.surfaceLight || '#f9fafb',
        padding: Spacing.xl,
        borderRadius: BorderRadius.md,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: Colors.border,
        borderStyle: 'dashed',
    },
    placeholderTitle: {
        ...Typography.bodySemiBold,
        color: Colors.textSecondary,
        marginBottom: 4,
    },
    placeholderText: {
        ...Typography.small,
        color: Colors.textMuted,
        textAlign: 'center',
        lineHeight: 18,
    },
    summaryCard: {
        backgroundColor: Colors.surfaceLight || '#f0fdf4',
        padding: Spacing.lg,
        borderRadius: BorderRadius.md,
        borderWidth: 1,
        borderColor: Colors.success + '30',
        borderLeftWidth: 4,
        borderLeftColor: Colors.success,
    },
    summaryText: {
        ...Typography.body,
        color: Colors.textPrimary,
        lineHeight: 22,
    },
    clinicalLabel: {
        ...Typography.bodySemiBold,
        color: Colors.primary,
        fontSize: 14,
        marginBottom: 4,
        letterSpacing: 0.3,
    },
    clinicalValue: {
        ...Typography.body,
        color: Colors.textPrimary,
        lineHeight: 22,
        marginBottom: 2,
    },
    bulletRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginLeft: 8,
        marginBottom: 4,
    },
    bulletDot: {
        color: Colors.primary,
        fontWeight: '700',
        fontSize: 16,
        marginRight: 8,
        lineHeight: 22,
    },

    /* Conversation */
    conversationToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: Spacing.sm,
    },
    toggleLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    sectionTitleInline: {
        ...Typography.bodySemiBold,
        color: Colors.primary,
    },
    conversationContainer: {
        marginTop: Spacing.md,
    },
    messageBubble: {
        maxWidth: '85%',
        padding: Spacing.md,
        borderRadius: BorderRadius.lg,
        marginBottom: Spacing.sm,
    },
    userBubble: {
        alignSelf: 'flex-end',
        backgroundColor: Colors.primary,
        borderBottomRightRadius: 4,
    },
    botBubble: {
        alignSelf: 'flex-start',
        backgroundColor: Colors.surfaceLight || '#f3f4f6',
        borderBottomLeftRadius: 4,
    },
    senderLabel: {
        fontSize: 11,
        fontWeight: '600',
        marginBottom: 4,
        color: Colors.textMuted,
    },
    messageText: {
        ...Typography.body,
        lineHeight: 20,
    },
    userMessageText: {
        color: '#fff',
    },
    botMessageText: {
        color: Colors.textPrimary,
    },
    messageTime: {
        fontSize: 10,
        color: Colors.textMuted,
        marginTop: 4,
        textAlign: 'right',
    },
    emptyConversation: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
    },
    emptyText: {
        ...Typography.body,
        color: Colors.textMuted,
        marginTop: Spacing.sm,
    },

    /* Download Button */
    downloadBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: Spacing.base,
        borderRadius: BorderRadius.xl,
        backgroundColor: Colors.primary,
        ...Shadows.md,
    },
    downloadBtnWide: {
        maxWidth: 400,
        alignSelf: 'center',
        width: '100%',
    },
    downloadBtnText: {
        ...Typography.bodySemiBold,
        color: '#fff',
    },

    /* Documents */
    documentsContainer: {
        marginTop: Spacing.md,
        gap: Spacing.sm,
    },
    documentItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.surfaceLight || '#f9fafb',
        padding: Spacing.sm,
        borderRadius: BorderRadius.md,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    documentThumb: {
        width: 50,
        height: 50,
        borderRadius: 8,
        marginRight: Spacing.md,
    },
    documentInfo: {
        flex: 1,
    },
    documentName: {
        ...Typography.bodySemiBold,
        color: Colors.textPrimary,
    },
    documentTime: {
        ...Typography.small,
        color: Colors.textMuted,
        marginTop: 2,
    },
    badge: {
        backgroundColor: Colors.primaryMuted || '#e6f7f5',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 12,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: 'bold',
        color: Colors.primary,
    },

    /* Modal */
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.9)',
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        zIndex: 10,
    },
    modalTitle: {
        ...Typography.h4,
        color: '#fff',
    },
    closeBtn: {
        padding: 4,
    },
    modalContent: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    fullScreenImage: {
        width: '100%',
        height: '90%',
    }
});
