// Screens/DoctorPatientDetail.js
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View
} from 'react-native';

// Icons
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// Theme
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

// Print & Share
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

// API Service
import { generateSummary, generateReasonForVisit, generateSOAP } from '../services/apiService';

// Cross-platform alert
const showAlert = (title, message) => {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

export default function DoctorPatientDetail({ route, navigation }) {
  const { patient, onComplete } = route.params;
  const [expandedSection, setExpandedSection] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [loadingAttachments, setLoadingAttachments] = useState(true);
  const [selectedImage, setSelectedImage] = useState(null);

  // AI-generated content states
  const [aiReason, setAiReason] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [aiSoap, setAiSoap] = useState(null);
  const [aiLoading, setAiLoading] = useState(true);
  const [conversationMessages, setConversationMessages] = useState([]);

  useEffect(() => {
    fetchAttachments();
    fetchConversationAndGenerate();
  }, []);

  // Fetch conversation messages from Firebase and generate AI content
  const fetchConversationAndGenerate = async () => {
    if (!patient.patientSanitizedEmail || !patient.sessionId) {
      setAiLoading(false);
      return;
    }
    try {
      const cacheBase = `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patient.patientSanitizedEmail}/${patient.sessionId}/_meta`;

      // 1. Check Firebase cache first for all AI data
      const [cachedReason, cachedSummary, cachedSoap] = await Promise.all([
        fetch(`${cacheBase}/aiReason.json`).then(r => r.json()).catch(() => null),
        fetch(`${cacheBase}/aiSummary.json`).then(r => r.json()).catch(() => null),
        fetch(`${cacheBase}/aiSoap.json`).then(r => r.json()).catch(() => null),
      ]);

      if (cachedReason) setAiReason(cachedReason);
      if (cachedSummary) setAiSummary(cachedSummary);
      if (cachedSoap) {
        // Normalize SOAP keys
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
        setAiSoap({
          S: toArray(cachedSoap.Subjective || cachedSoap.S),
          O: toArray(cachedSoap.Objective || cachedSoap.O),
          A: toArray(cachedSoap.Assessment || cachedSoap.A),
          P: toArray(cachedSoap.Plan || cachedSoap.P),
        });
      }

      // If all cached, skip API calls
      if (cachedReason && cachedSummary && cachedSoap) {
        setAiLoading(false);
        return;
      }

      // 2. Fetch conversation and generate missing items
      const response = await fetch(
        `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patient.patientSanitizedEmail}/${patient.sessionId}.json`
      );
      const data = await response.json();
      if (data) {
        const msgs = Object.entries(data)
          .filter(([key]) => key !== '_meta')
          .map(([, val]) => val)
          .filter(m => m && m.text && m.sender)
          .sort((a, b) => parseInt(a.id) - parseInt(b.id));

        setConversationMessages(msgs);

        const apiMsgs = msgs.map(m => ({
          sender: m.sender === 'user' ? 'user' : 'bot',
          text: m.text
        }));

        // Build patient demographics + vitals for the AI model
        const patientInfo = {
          age: patient.age || null,
          gender: patient.gender || null,
          bloodGroup: patient.bloodGroup || null,
          name: patient.name || null,
          vitals: patient.vitals || null,
        };

        // If vitals not on patient object, fetch from Firebase _meta
        if (!patientInfo.vitals) {
          try {
            const vitalsRes = await fetch(`${cacheBase}/vitals.json`);
            const cachedVitals = await vitalsRes.json();
            if (cachedVitals) patientInfo.vitals = cachedVitals;
          } catch(e) { /* vitals fetch optional */ }
        }

        // Only generate what's missing
        const promises = [];
        if (!cachedReason) promises.push(generateReasonForVisit(apiMsgs, patientInfo).then(r => { if (r) { setAiReason(r); fetch(`${cacheBase}/aiReason.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) }); } }));
        if (!cachedSummary) promises.push(generateSummary(apiMsgs, patientInfo).then(r => { if (r) { setAiSummary(r); fetch(`${cacheBase}/aiSummary.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) }); } }));
        if (!cachedSoap) promises.push(generateSOAP(apiMsgs, patientInfo).then(r => { if (r) { setAiSoap(r); fetch(`${cacheBase}/aiSoap.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) }); } }));

        await Promise.allSettled(promises);
      }
    } catch (error) {
      console.error('Error generating AI content:', error);
    } finally {
      setAiLoading(false);
    }
  };

  const fetchAttachments = async () => {
    if (!patient.patientSanitizedEmail || !patient.sessionId) {
      setLoadingAttachments(false);
      return;
    }
    try {
      const response = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patient.patientSanitizedEmail}/${patient.sessionId}.json`);
      const data = await response.json();
      if (data) {
        const msgs = Object.values(data);
        const filtered = msgs.filter(m => m.imageUri || m.isAttachment);
        setAttachments(filtered);
      }
    } catch (error) {
      console.error('Error fetching attachments:', error);
    } finally {
      setLoadingAttachments(false);
    }
  };

  // Vitals from database (passed via patient object from dashboard)
  const patientVitals = patient.vitals || null;

  const vitalSigns = [
    { label: 'Blood Pressure', value: patientVitals?.bloodPressure || 'N/A', unit: patientVitals?.bloodPressure ? 'mmHg' : '', icon: 'heart' },
    { label: 'Heart Rate', value: patientVitals?.heartRate || 'N/A', unit: patientVitals?.heartRate ? 'bpm' : '', icon: 'pulse' },
    { label: 'Temperature', value: patientVitals?.temperature || 'N/A', unit: patientVitals?.temperature ? '°F' : '', icon: 'thermometer' },
    { label: 'Body Weight', value: patientVitals?.bodyWeight || 'N/A', unit: patientVitals?.bodyWeight ? 'kg' : '', icon: 'barbell' },
  ];

  const handleCompleteConsultation = () => {
    const doComplete = async () => {
      try {
        await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/patientData/${patient.id}/status.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify('Completed')
        });

        if (patient.email) {
          const sanitizedPatientEmail = patient.email.replace(/\./g, '_');
          await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/notifications/${sanitizedPatientEmail}.json`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: 'Report Ready',
              msg: `Your consultation report has been completed. You can now view it.`,
              type: 'report_ready',
              read: false,
              timestamp: Date.now(),
              icon: 'document-text'
            })
          });
        }

        if (onComplete) onComplete();
        navigation.goBack();
      } catch (error) {
        showAlert('Error', 'Failed to update status');
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Complete Consultation?\n\nMark consultation for ${patient.name} as complete?`)) {
        doComplete();
      }
    } else {
      Alert.alert(
        'Complete Consultation',
        `Mark consultation for ${patient.name} as complete?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Complete', onPress: doComplete }
        ]
      );
    }
  };

  const handleDeleteRecord = () => {
    const doDelete = async () => {
      try {
        if (patient.patientSanitizedEmail && patient.sessionId) {
          // Instead of physically deleting the chat, we mark it as hidden for the doctor.
          await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patient.patientSanitizedEmail}/${patient.sessionId}/_meta/hiddenForDoctor.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(true)
          });
          showAlert('Removed', 'Record has been removed from your dashboard.');
          navigation.goBack();
        } else {
          showAlert('Error', 'Missing patient session information');
        }
      } catch (error) {
        showAlert('Error', 'Failed to remove record');
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Delete Record?\n\nAre you sure you want to delete the record for ${patient.name}? This action cannot be undone.`)) {
        doDelete();
      }
    } else {
      Alert.alert(
        'Delete Record',
        `Are you sure you want to delete the record for ${patient.name}? This action cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: doDelete }
        ]
      );
    }
  };

  const handleDownloadPDF = async () => {
    const vitalsHtml = vitalSigns.map(v =>
      `<li><strong>${v.label}:</strong> ${v.value} ${v.unit}</li>`
    ).join('');

    const html = `
      <html>
        <head>
          <style>
            body { font-family: 'Segoe UI', sans-serif; padding: 30px; color: #333; }
            h1 { color: #2A9D8F; }
            .section { margin-top: 20px; }
            .section h3 { color: #2A9D8F; border-bottom: 1px solid #eee; padding-bottom: 6px; }
            .placeholder { color: #999; font-style: italic; }
            .content { color: #333; white-space: pre-wrap; }
          </style>
        </head>
        <body>
          <h1>Consultation Report</h1>
          <h2>Patient: ${patient.name}</h2>
          <p><strong>Date:</strong> ${patient.date} | <strong>Time:</strong> ${patient.time}</p>
          <div class="section">
            <h3>Vital Signs</h3>
            <ul>${vitalsHtml}</ul>
          </div>
          <div class="section">
            <h3>Reason for Visit</h3>
            <p class="${aiReason ? 'content' : 'placeholder'}">${aiReason || 'Not available'}</p>
          </div>
          <div class="section">
            <h3>Clinical Summary</h3>
            <p class="${aiSummary ? 'content' : 'placeholder'}">${aiSummary || 'Not available'}</p>
          </div>
          <div class="section">
            <h3>SOAP Note</h3>
            ${aiSoap ? `
              <p><strong>S — Subjective:</strong></p><p class="content">${(aiSoap.S || []).join('\n')}</p>
              <p><strong>O — Objective:</strong></p><p class="content">${(aiSoap.O || []).join('\n')}</p>
              <p><strong>A — Assessment:</strong></p><p class="content">${(aiSoap.A || []).join('\n')}</p>
              <p><strong>P — Plan:</strong></p><p class="content">${(aiSoap.P || []).join('\n')}</p>
            ` : '<p class="placeholder">Not available</p>'}
          </div>
        </body>
      </html>
    `;

    try {
      if (Platform.OS === 'web') {
        const blob = new Blob([html], { type: 'text/html' });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = `Report_${patient.name.replace(/\s+/g, '_')}.html`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
        showAlert('✅ Downloaded', 'Report downloaded.');
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri);
        }
      }
    } catch (error) {
      showAlert('Error', 'Failed to generate report');
    }
  };

  const toggleSection = (section) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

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
            <Text style={styles.clinicalLabel} selectable={true}>{label}</Text>
            {rest ? <Text style={styles.clinicalValue} selectable={true}>{rest}</Text> : null}
          </View>
        );
      }

      // Bullet points
      if (trimmed.startsWith('•') || trimmed.startsWith('-')) {
        const bulletContent = trimmed.replace(/^[•\-]\s*/, '');
        const bulletColonIdx = bulletContent.indexOf(':');
        if (bulletColonIdx > 0 && bulletColonIdx < 30) {
          const bLabel = bulletContent.substring(0, bulletColonIdx + 1);
          const bVal = bulletContent.substring(bulletColonIdx + 1).trim();
          return (
            <View key={idx} style={styles.bulletRow}>
              <Text style={styles.bulletDot}>•</Text>
              <Text style={styles.clinicalValue} selectable={true}>
                <Text style={{ fontWeight: '600', color: Colors.textPrimary }}>{bLabel}</Text>
                {' '}{bVal}
              </Text>
            </View>
          );
        }
        return (
          <View key={idx} style={styles.bulletRow}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.clinicalValue} selectable={true}>{bulletContent}</Text>
          </View>
        );
      }

      // Regular paragraph
      return <Text key={idx} style={styles.clinicalValue} selectable={true}>{trimmed}</Text>;
    });
  };

  const SoapSection = ({ letter, color, bg, border, title, content }) => (
    <View style={[styles.soapSection, expandedSection === letter && styles.soapSectionExpanded]}>
      <TouchableOpacity
        style={styles.soapHeader}
        onPress={() => toggleSection(letter)}
        activeOpacity={0.8}
      >
        <View style={[styles.soapBadge, { backgroundColor: bg }]}>
          <Text style={[styles.soapLetter, { color: color }]}>{letter}</Text>
        </View>
        <View style={styles.soapTitleRow}>
          <Text style={styles.soapTitle}>{title}</Text>
          <Ionicons
            name={expandedSection === letter ? 'remove' : 'add'}
            size={20}
            color={color}
          />
        </View>
      </TouchableOpacity>
      {expandedSection === letter && (
        <View style={[styles.soapContent, { borderLeftColor: border }]}>
          {content && content.length > 0 ? (
            content.map((rawItem, idx) => {
              const item = typeof rawItem === 'string' ? rawItem : String(rawItem);
              return (
                <Text key={idx} style={styles.soapContentText} selectable={true}>
                  {(() => {
                    const colonIdx = item.indexOf(':');
                    if (colonIdx > 0 && colonIdx < 30) {
                      return (
                        <>
                          <Text style={{ fontWeight: '600' }}>{item.substring(0, colonIdx + 1)}</Text>
                          {item.substring(colonIdx + 1)}
                        </>
                      );
                    }
                    return item;
                  })()}
                </Text>
              );
            })
          ) : (
            <View style={styles.placeholderBox}>
              <Ionicons name="flask-outline" size={20} color={Colors.textMuted} />
              <Text style={styles.placeholderText}>AI model data not available</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );

  const VitalCard = ({ vital }) => {
    const isNA = vital.value === 'N/A';
    return (
      <View style={styles.vitalCard}>
        <View style={styles.vitalIconRow}>
          <View style={styles.vitalIconBox}>
            <Ionicons name={vital.icon} size={16} color={Colors.primary} />
          </View>
          <Text style={styles.vitalLabel}>{vital.label}</Text>
        </View>
        <View style={styles.vitalValueRow}>
          <Text style={[styles.vitalValue, isNA && { color: Colors.textMuted }]}>{vital.value}</Text>
          {!isNA && <Text style={styles.vitalUnit}>{vital.unit}</Text>}
        </View>
        <View style={[styles.vitalStatus, isNA ? styles.vitalNA : styles.vitalFilled]}>
          <Text style={[styles.vitalStatusText, { color: isNA ? Colors.textMuted : Colors.success }]}>
            {isNA ? '— Not provided' : '● Recorded'}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <ScreenWrapper fullWidth>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={Colors.surface} />

        {/* Header — No three-dots menu */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={Colors.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Consultation Report</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Patient Info Card */}
          <View style={styles.patientCard}>
            <View style={styles.patientHeader}>
              <View style={styles.patientAvatar}>
                <Text style={styles.patientInitial}>{patient.name.charAt(0)}</Text>
              </View>
              <View style={styles.patientInfo}>
                <Text style={styles.patientName}>{patient.name}</Text>
                <Text style={styles.patientId}>Patient ID: #{patient.id}</Text>
              </View>
              <View style={[
                styles.statusBadge,
                patient.status === 'Completed' ? styles.statusCompleted : styles.statusWaiting
              ]}>
                <Text style={[
                  styles.statusText,
                  { color: patient.status === 'Completed' ? Colors.success : Colors.warning }
                ]}>
                  {patient.status}
                </Text>
              </View>
            </View>

            {/* Patient Demographics */}
            <View style={styles.demographicsRow}>
              {patient.age ? (
                <View style={styles.demoChip}>
                  <Ionicons name="calendar-outline" size={14} color={Colors.primary} />
                  <Text style={styles.demoChipLabel}>Age:</Text>
                  <Text style={styles.demoChipValue}>{patient.age}</Text>
                </View>
              ) : null}
              {patient.gender ? (
                <View style={styles.demoChip}>
                  <Ionicons name={patient.gender?.toLowerCase() === 'male' ? 'male' : patient.gender?.toLowerCase() === 'female' ? 'female' : 'person'} size={14} color={Colors.primary} />
                  <Text style={styles.demoChipLabel}>Gender:</Text>
                  <Text style={styles.demoChipValue}>{patient.gender}</Text>
                </View>
              ) : null}
              {patient.bloodGroup ? (
                <View style={styles.demoChip}>
                  <Ionicons name="water" size={14} color={Colors.error || '#ef4444'} />
                  <Text style={styles.demoChipLabel}>Blood:</Text>
                  <Text style={styles.demoChipValue}>{patient.bloodGroup}</Text>
                </View>
              ) : null}
              {patient.phone ? (
                <View style={styles.demoChip}>
                  <Ionicons name="call-outline" size={14} color={Colors.primary} />
                  <Text style={styles.demoChipValue}>{patient.phone}</Text>
                </View>
              ) : null}
              {patient.email ? (
                <View style={styles.demoChip}>
                  <Ionicons name="mail-outline" size={14} color={Colors.primary} />
                  <Text style={styles.demoChipValue} numberOfLines={1}>{patient.email}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.divider} />

            <View style={styles.visitInfo}>
              <View style={styles.visitItem}>
                <View style={styles.visitIconContainer}>
                  <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
                </View>
                <View>
                  <Text style={styles.visitLabel}>Visit Date</Text>
                  <Text style={styles.visitValue}>{patient.date}</Text>
                </View>
              </View>
              <View style={styles.visitItem}>
                <View style={styles.visitIconContainer}>
                  <Ionicons name="time-outline" size={18} color={Colors.primary} />
                </View>
                <View>
                  <Text style={styles.visitLabel}>Time</Text>
                  <Text style={styles.visitValue}>{patient.time}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Vital Signs — from database */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Vital Signs</Text>
              {!patientVitals && (
                <View style={styles.naBadge}>
                  <Text style={styles.naBadgeText}>Patient did not fill</Text>
                </View>
              )}
            </View>
            <View style={styles.vitalsGrid}>
              {vitalSigns.map((vital, idx) => (
                <VitalCard key={idx} vital={vital} />
              ))}
            </View>
          </View>

          {/* Medical Documents & Images section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="attach" size={20} color={Colors.primary} />
                <Text style={styles.sectionTitle}>Medical Documents</Text>
              </View>
              {attachments.length > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{attachments.length} file{attachments.length > 1 ? 's' : ''}</Text>
                </View>
              )}
            </View>

            {loadingAttachments ? (
              <View style={styles.attachmentPlaceholder}>
                <ActivityIndicator color={Colors.primary} size="small" />
                <Text style={styles.attachmentLabelText}>Loading uploads...</Text>
              </View>
            ) : attachments.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.attachmentScroll}>
                {attachments.map((item, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.attachmentCard}
                    onPress={() => {
                      if (item.imageUri) {
                        setSelectedImage(item.imageUri);
                      } else if (item.documentUri) {
                        Linking.openURL(item.documentUri).catch(err => {
                          console.error("Couldn't open document", err);
                          showAlert('Error', 'Could not open document.');
                        });
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    {/* Thumbnail Preview */}
                    <View style={styles.attachmentThumb}>
                      {item.imageUri ? (
                        <View style={styles.thumbImgWrap}>
                          {Platform.OS === 'web' ? (
                            <img src={item.imageUri} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }} alt="" />
                          ) : (
                            <View style={styles.thumbFallback}>
                              <Ionicons name="image" size={32} color={Colors.primary} />
                            </View>
                          )}
                          <View style={styles.thumbOverlay}>
                            <Ionicons name="expand-outline" size={16} color="#fff" />
                          </View>
                        </View>
                      ) : (
                        <View style={styles.thumbFallback}>
                          <Ionicons name="document-text" size={32} color={Colors.primary} />
                        </View>
                      )}
                    </View>
                    <Text style={styles.attachmentName} numberOfLines={1}>
                      {item.text || 'Document'}
                    </Text>
                    <Text style={styles.attachmentTime}>{item.time || ''}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <View style={styles.attachmentPlaceholder}>
                <View style={styles.emptyIcon}>
                  <Ionicons name="cloud-upload-outline" size={28} color={Colors.textMuted} />
                </View>
                <View>
                  <Text style={styles.emptyTitle}>No Uploads</Text>
                  <Text style={styles.attachmentLabelText}>Patient didn't upload any files</Text>
                </View>
              </View>
            )}
          </View>

          {/* Reason for Visit */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Reason for Visit</Text>
            {aiLoading ? (
              <View style={styles.aiPlaceholderCard}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={[styles.aiPlaceholderTitle, { marginTop: 8 }]}>Analyzing Conversation...</Text>
              </View>
            ) : aiReason ? (
              <View style={styles.aiContentCard}>
                <View style={styles.aiContentHeader}>
                  <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                  <Text style={styles.aiContentHeaderText}>AI Generated</Text>
                </View>
                <View>{renderFormattedText(aiReason)}</View>
              </View>
            ) : (
              <View style={styles.aiPlaceholderCard}>
                <Ionicons name="flask-outline" size={28} color={Colors.primary} style={{ marginBottom: 8 }} />
                <Text style={styles.aiPlaceholderTitle}>Not Available</Text>
                <Text style={styles.aiPlaceholderText}>Could not connect to AI model.</Text>
              </View>
            )}
          </View>

          {/* AI Summary */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Clinical Summary</Text>
              <View style={styles.aiBadge}>
                <MaterialCommunityIcons name="robot" size={14} color={Colors.primary} />
                <Text style={styles.aiBadgeText}>AI</Text>
              </View>
            </View>
            {aiLoading ? (
              <View style={styles.aiPlaceholderCard}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={[styles.aiPlaceholderTitle, { marginTop: 8 }]}>Generating Summary...</Text>
              </View>
            ) : aiSummary ? (
              <View style={styles.aiContentCard}>
                <View style={styles.aiContentHeader}>
                  <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                  <Text style={styles.aiContentHeaderText}>Summary Generated</Text>
                </View>
                <View>{renderFormattedText(aiSummary)}</View>
              </View>
            ) : (
              <View style={styles.aiPlaceholderCard}>
                <Ionicons name="document-text-outline" size={28} color={Colors.primary} style={{ marginBottom: 8 }} />
                <Text style={styles.aiPlaceholderTitle}>Summary Unavailable</Text>
                <Text style={styles.aiPlaceholderText}>Could not connect to AI model.</Text>
              </View>
            )}
          </View>

          {/* SOAP Note */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>SOAP Note</Text>
            {aiLoading ? (
              <View style={styles.aiPlaceholderCard}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={[styles.aiPlaceholderTitle, { marginTop: 8 }]}>Generating SOAP Note...</Text>
              </View>
            ) : (
              <View style={styles.soapContainer}>
                <SoapSection
                  letter="S" color={Colors.soapS.text} bg={Colors.soapS.bg}
                  border={Colors.soapS.border} title="Subjective"
                  content={aiSoap?.S || null}
                />
                <SoapSection
                  letter="O" color={Colors.soapO.text} bg={Colors.soapO.bg}
                  border={Colors.soapO.border} title="Objective"
                  content={aiSoap?.O || null}
                />
                <SoapSection
                  letter="A" color={Colors.soapA.text} bg={Colors.soapA.bg}
                  border={Colors.soapA.border} title="Assessment"
                  content={aiSoap?.A || null}
                />
                <SoapSection
                  letter="P" color={Colors.soapP.text} bg={Colors.soapP.bg}
                  border={Colors.soapP.border} title="Plan"
                  content={aiSoap?.P || null}
                />
              </View>
            )}
          </View>

          {/* Actions */}
          <View style={styles.actionContainer}>
            <TouchableOpacity style={styles.downloadBtn} onPress={handleDownloadPDF}>
              <Ionicons name="download" size={20} color="#fff" style={{ marginRight: Spacing.sm }} />
              <Text style={styles.downloadText}>Download Report</Text>
            </TouchableOpacity>

            {patient.status !== 'Completed' && (
              <TouchableOpacity style={styles.completeBtn} onPress={handleCompleteConsultation}>
                <Ionicons name="checkmark-circle" size={20} color="#fff" style={{ marginRight: Spacing.sm }} />
                <Text style={styles.completeText}>Mark as Complete</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteRecord}>
              <Ionicons name="trash-outline" size={20} color={Colors.error} style={{ marginRight: Spacing.sm }} />
              <Text style={styles.deleteText}>Delete Record</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* Image Viewer Overlay */}
      {selectedImage && (
        <TouchableWithoutFeedback onPress={() => setSelectedImage(null)}>
          <View style={styles.imageViewerOverlay}>
            <TouchableOpacity
              style={styles.imageViewerClose}
              onPress={() => setSelectedImage(null)}
            >
              <View style={styles.closeBtn}>
                <Ionicons name="close" size={24} color="#fff" />
              </View>
            </TouchableOpacity>
            <View style={styles.imageContainer}>
              {Platform.OS === 'web' ? (
                <img
                  src={selectedImage}
                  style={{ maxWidth: '90%', maxHeight: '80%', borderRadius: 12, objectFit: 'contain' }}
                  alt="Medical Document"
                />
              ) : (
                <Text style={{ color: '#fff' }}>Image preview not available</Text>
              )}
            </View>
          </View>
        </TouchableWithoutFeedback>
      )}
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.base,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    ...Shadows.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },

  content: {
    padding: Spacing.base,
    paddingBottom: Spacing.xxxl,
  },

  /* Patient Card */
  patientCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    marginBottom: Spacing.lg,
    ...Shadows.md,
  },
  patientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  patientAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  patientInitial: {
    ...Typography.h3,
    color: Colors.primary,
  },
  patientInfo: {
    flex: 1,
  },
  patientName: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },
  patientId: {
    ...Typography.small,
    color: Colors.textMuted,
    marginTop: 2,
  },
  demographicsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    marginBottom: 4,
  },
  demoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight || '#f0f4f8',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: BorderRadius.round,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  demoChipLabel: {
    ...Typography.tiny,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  demoChipValue: {
    ...Typography.small,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  statusBadge: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.round,
  },
  statusWaiting: {
    backgroundColor: Colors.warningLight,
  },
  statusCompleted: {
    backgroundColor: Colors.successLight,
  },
  statusText: {
    ...Typography.smallMedium,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.base,
  },
  visitInfo: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: Spacing.base,
  },
  visitItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  visitIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  visitLabel: {
    ...Typography.tiny,
    color: Colors.textMuted,
  },
  visitValue: {
    ...Typography.captionMedium,
    color: Colors.textPrimary,
  },

  /* Section */
  section: {
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryMuted,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.round,
    gap: 4,
  },
  aiBadgeText: {
    ...Typography.tiny,
    color: Colors.primary,
    fontWeight: '600',
  },
  naBadge: {
    backgroundColor: Colors.warningLight,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.round,
  },
  naBadgeText: {
    ...Typography.tiny,
    color: Colors.warning,
    fontWeight: '600',
  },
  countBadge: {
    backgroundColor: Colors.primaryMuted,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  countBadgeText: {
    ...Typography.tiny,
    color: Colors.primary,
    fontWeight: '700',
  },

  /* Attachments */
  attachmentScroll: {
    paddingRight: Spacing.base,
    gap: Spacing.md,
  },
  attachmentCard: {
    width: 150,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    ...Shadows.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  attachmentThumb: {
    width: '100%',
    height: 100,
    backgroundColor: Colors.primaryMuted,
    overflow: 'hidden',
  },
  thumbImgWrap: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  thumbOverlay: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryMuted,
  },
  attachmentName: {
    ...Typography.small,
    color: Colors.textPrimary,
    fontWeight: '600',
    paddingHorizontal: Spacing.sm,
    paddingTop: Spacing.sm,
  },
  attachmentTime: {
    ...Typography.tiny,
    color: Colors.textMuted,
    paddingHorizontal: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  attachmentPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.surfaceLight,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderStyle: 'dashed',
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  attachmentLabelText: {
    ...Typography.small,
    color: Colors.textMuted,
  },

  /* Image Viewer Overlay */
  imageViewerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.92)',
    zIndex: 10000,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageViewerClose: {
    position: 'absolute',
    top: 40,
    right: 20,
    zIndex: 10001,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageContainer: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Vitals */
  vitalsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  vitalCard: {
    width: '48%',
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    ...Shadows.sm,
  },
  vitalIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xs,
    gap: 6,
  },
  vitalIconBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vitalLabel: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  vitalValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  vitalValue: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  vitalUnit: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginLeft: Spacing.xs,
  },
  vitalStatus: {
    marginTop: Spacing.sm,
  },
  vitalFilled: {},
  vitalNA: {},
  vitalStatusText: {
    ...Typography.tiny,
    fontWeight: '500',
  },

  /* AI Placeholder */
  aiPlaceholderCard: {
    backgroundColor: Colors.surfaceLight,
    padding: Spacing.xl,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
  },
  aiPlaceholderTitle: {
    ...Typography.bodySemiBold,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  aiPlaceholderText: {
    ...Typography.small,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  aiContentCard: {
    backgroundColor: '#f0fdf4',
    padding: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: (Colors.success || '#22c55e') + '30',
    borderLeftWidth: 4,
    borderLeftColor: Colors.success || '#22c55e',
  },
  aiContentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  aiContentHeaderText: {
    ...Typography.small,
    color: Colors.success || '#22c55e',
    fontWeight: '600',
    marginLeft: 6,
  },
  aiContentText: {
    ...Typography.body,
    color: Colors.textPrimary,
    lineHeight: 22,
    userSelect: 'text',
  },
  soapContentText: {
    ...Typography.body,
    color: Colors.textPrimary,
    lineHeight: 20,
    marginBottom: 6,
    userSelect: 'text',
  },
  clinicalLabel: {
    ...Typography.bodySemiBold,
    color: Colors.primary,
    fontSize: 14,
    marginBottom: 4,
    letterSpacing: 0.3,
    userSelect: 'text',
  },
  clinicalValue: {
    ...Typography.body,
    color: Colors.textPrimary,
    lineHeight: 22,
    marginBottom: 2,
    userSelect: 'text',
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

  /* SOAP */
  soapContainer: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    ...Shadows.sm,
  },
  soapSection: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  soapSectionExpanded: {
    backgroundColor: Colors.surfaceLight,
  },
  soapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
  },
  soapBadge: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  soapLetter: {
    fontWeight: 'bold',
    ...Typography.body,
  },
  soapTitleRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  soapTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  soapContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    paddingLeft: Spacing.md + 36 + Spacing.md,
    borderLeftWidth: 3,
    marginLeft: Spacing.md,
  },
  placeholderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.background,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  placeholderText: {
    ...Typography.small,
    color: Colors.textMuted,
    fontStyle: 'italic',
    flex: 1,
  },

  /* Actions */
  actionContainer: {
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    padding: Spacing.base,
    borderRadius: BorderRadius.xl,
    ...Shadows.colored(Colors.primary),
  },
  downloadText: {
    color: '#fff',
    ...Typography.bodySemiBold,
  },
  completeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.success,
    padding: Spacing.base,
    borderRadius: BorderRadius.xl,
    ...Shadows.colored(Colors.success),
  },
  completeText: {
    color: '#fff',
    ...Typography.bodySemiBold,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.error,
  },
  deleteText: {
    color: Colors.error,
    ...Typography.bodySemiBold,
  },
});