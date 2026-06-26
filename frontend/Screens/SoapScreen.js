// Screens/SoapScreen.js
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

// Theme
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

// Print & Share
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

// API Service
import { generateSOAP } from '../services/apiService';


export default function SoapScreen({ route, navigation }) {
  const [soapLoading, setSoapLoading] = useState(true);

  // Params from navigation
  const sessionId = route.params?.sessionId;
  const patientEmail = route.params?.patientEmail;
  const patientInfo = route.params?.patientInfo || null;

  // Default SOAP structure
  const defaultSoapData = {
    patientName: route.params?.patientName || 'Patient',
    date: route.params?.sessionDate || new Date().toLocaleDateString(),
    time: route.params?.sessionTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    doctor: route.params?.doctorName || 'MedAssist AI',
    sections: {
      S: {
        title: 'Subjective',
        icon: '💬',
        color: Colors.soapS.text,
        bg: Colors.soapS.bg,
        border: Colors.soapS.border,
        content: ['Loading...']
      },
      O: {
        title: 'Objective',
        icon: '🔬',
        color: Colors.soapO.text,
        bg: Colors.soapO.bg,
        border: Colors.soapO.border,
        content: ['Loading...']
      },
      A: {
        title: 'Assessment',
        icon: '📋',
        color: Colors.soapA.text,
        bg: Colors.soapA.bg,
        border: Colors.soapA.border,
        content: ['Loading...']
      },
      P: {
        title: 'Plan',
        icon: '📝',
        color: Colors.soapP.text,
        bg: Colors.soapP.bg,
        border: Colors.soapP.border,
        content: ['Loading...']
      }
    }
  };

  const [soapData, setSoapData] = useState(defaultSoapData);

  // Helper: parse SOAP result into sections
  const parseSoapResult = (result) => {
    const toArray = (val) => {
      if (!val) return ['Not available'];
      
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
      S: toArray(result.Subjective || result.subjective || result.S),
      O: toArray(result.Objective || result.objective || result.O),
      A: toArray(result.Assessment || result.assessment || result.A),
      P: toArray(result.Plan || result.plan || result.P),
    };
  };

  useEffect(() => {
    const loadSoap = async () => {
      setSoapLoading(true);
      try {
        // 1. If soapData was passed directly via navigation
        if (route.params?.soapData) {
          const parsed = parseSoapResult(route.params.soapData);
          setSoapData(prev => ({
            ...prev,
            sections: {
              S: { ...prev.sections.S, content: parsed.S },
              O: { ...prev.sections.O, content: parsed.O },
              A: { ...prev.sections.A, content: parsed.A },
              P: { ...prev.sections.P, content: parsed.P },
            }
          }));
          setSoapLoading(false);
          return;
        }

        // 2. Check Firebase cache first
        if (patientEmail && sessionId) {
          const cacheUrl = `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patientEmail}/${sessionId}/_meta/aiSoap.json`;
          const cacheRes = await fetch(cacheUrl);
          const cached = await cacheRes.json();
          if (cached) {
            console.log('✅ Loaded SOAP from Firebase cache');
            const parsed = parseSoapResult(cached);
            setSoapData(prev => ({
              ...prev,
              sections: {
                S: { ...prev.sections.S, content: parsed.S },
                O: { ...prev.sections.O, content: parsed.O },
                A: { ...prev.sections.A, content: parsed.A },
                P: { ...prev.sections.P, content: parsed.P },
              }
            }));
            setSoapLoading(false);
            return;
          }
        }

        // 3. Not cached — generate from backend API
        if (route.params?.messages) {
          const msgData = route.params.messages.map(m => ({
            sender: m.sender === 'user' ? 'user' : 'bot',
            text: m.text || ''
          }));
          const result = await generateSOAP(msgData, patientInfo);
          if (result) {
            const parsed = parseSoapResult(result);
            setSoapData(prev => ({
              ...prev,
              sections: {
                S: { ...prev.sections.S, content: parsed.S },
                O: { ...prev.sections.O, content: parsed.O },
                A: { ...prev.sections.A, content: parsed.A },
                P: { ...prev.sections.P, content: parsed.P },
              }
            }));

            // 4. Save to Firebase for future views
            if (patientEmail && sessionId) {
              await fetch(
                `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patientEmail}/${sessionId}/_meta/aiSoap.json`,
                {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(result),
                }
              );
              console.log('💾 SOAP saved to Firebase cache');
            }
          }
        } else {
          // No messages, no cache — show defaults
          console.log('No messages provided for SOAP generation');
        }
      } catch (e) {
        console.warn('Failed to load SOAP:', e);
      } finally {
        setSoapLoading(false);
      }
    };

    loadSoap();
  }, [route.params]);

  const handleShare = async () => {
    try {
      const noteText = Object.entries(soapData.sections)
        .map(([key, section]) => `${key} - ${section.title}:\n${section.content.join('\n')}`)
        .join('\n\n');

      await Share.share({
        message: `SOAP Note for ${soapData.patientName}\nDate: ${soapData.date}\n\n${noteText}`,
      });
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  // Generate HTML for SOAP Note
  const generateSOAPHTML = () => {
    return `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { color: #0891b2; border-bottom: 2px solid #0891b2; padding-bottom: 10px; }
            h2 { color: #333; margin-top: 20px; }
            .patient-info { background: #f0f9ff; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
            .section { margin-bottom: 20px; padding: 15px; border-left: 4px solid #0891b2; background: #fafafa; }
            .section-title { font-weight: bold; color: #0891b2; margin-bottom: 10px; }
            .content-item { margin: 5px 0; }
            .footer { margin-top: 30px; text-align: center; color: #666; font-size: 12px; }
          </style>
        </head>
        <body>
          <h1>SOAP Note</h1>
          <div class="patient-info">
            <strong>Patient:</strong> ${soapData.patientName}<br/>
            <strong>Date:</strong> ${soapData.date} at ${soapData.time}<br/>
            <strong>Attending:</strong> ${soapData.doctor}
          </div>
          ${Object.entries(soapData.sections).map(([key, section]) => `
            <div class="section">
              <div class="section-title">${key} - ${section.title}</div>
              ${section.content.map(item => `<div class="content-item">${item}</div>`).join('')}
            </div>
          `).join('')}
          <div class="footer">
            Generated by PVMA • Secure & Encrypted
          </div>
        </body>
      </html>
    `;
  };

  const handleDownload = async () => {
    try {
      const html = generateSOAPHTML();
      const { uri } = await Print.printToFileAsync({ html });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Download SOAP Note',
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('Success', `PDF saved to: ${uri}`);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to generate PDF. Please try again.');
    }
  };

  const handlePrint = async () => {
    try {
      const html = generateSOAPHTML();
      await Print.printAsync({ html });
    } catch (error) {
      Alert.alert('Error', 'Failed to print. Please try again.');
    }
  };

  const SectionCard = ({ letter, section }) => {
    return (
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <View style={[styles.letterBadge, { backgroundColor: section.bg }]}>
            <Text style={[styles.letterText, { color: section.color }]}>{letter}</Text>
          </View>
          <View style={styles.sectionTitleArea}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.sectionIcon}>{section.icon}</Text>
          </View>
        </View>

        <View style={[styles.sectionContent, { borderLeftColor: section.border }]}>
          {section.content.map((rawItem, idx) => {
            const item = typeof rawItem === 'string' ? rawItem : String(rawItem);
            return (
              <Text key={idx} style={styles.contentItem} selectable={true}>{item}</Text>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <ScreenWrapper>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={Colors.surface} />

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Text style={styles.backIcon}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>SOAP Note</Text>
          <TouchableOpacity onPress={handleShare} style={styles.shareBtn}>
            <Text style={styles.shareIcon}>📤</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Patient Info Card */}
          <View style={styles.patientCard}>
            <View style={styles.patientRow}>
              <View style={styles.patientAvatar}>
                <Text style={styles.avatarText}>{soapData.patientName.charAt(0)}</Text>
              </View>
              <View style={styles.patientInfo}>
                <Text style={styles.patientName}>{soapData.patientName}</Text>
                <Text style={styles.doctorName}>Attending: {soapData.doctor}</Text>
              </View>
            </View>
            <View style={styles.dateRow}>
              <View style={styles.dateItem}>
                <Text style={styles.dateIcon}>📅</Text>
                <Text style={styles.dateText}>{soapData.date}</Text>
              </View>
              <View style={styles.dateItem}>
                <Text style={styles.dateIcon}>🕐</Text>
                <Text style={styles.dateText}>{soapData.time}</Text>
              </View>
            </View>
          </View>

          {/* Quick Navigation Removed */}

          {/* SOAP Sections */}
          <View style={styles.sectionsContainer}>
            {Object.entries(soapData.sections).map(([letter, section]) => (
              <SectionCard key={letter} letter={letter} section={section} />
            ))}
          </View>

          {/* Actions */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity style={styles.downloadBtn} onPress={handleDownload}>
              <Text style={styles.downloadIcon}>📥</Text>
              <Text style={styles.downloadText}>Download PDF</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.editBtn} onPress={handlePrint}>
              <Text style={styles.editIcon}>🖨️</Text>
              <Text style={styles.editText}>Print Note</Text>
            </TouchableOpacity>
          </View>

          {/* Footer Info */}
          <View style={styles.footer}>
            <View style={styles.footerBadge}>
              <Text style={styles.footerIcon}>🛡️</Text>
              <Text style={styles.footerText}>
                Secure • Encrypted
              </Text>
            </View>
            <Text style={styles.footerTimestamp}>
              Last updated: {soapData.date} at {soapData.time}
            </Text>
          </View>
        </ScrollView>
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
  backIcon: {
    fontSize: 20,
    color: Colors.primary,
    fontWeight: '600',
  },
  headerTitle: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },
  shareBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareIcon: {
    fontSize: 18,
  },

  content: {
    padding: Spacing.base,
    paddingBottom: Spacing.xxxl,
  },

  /* Patient Card */
  patientCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    ...Shadows.md,
  },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  patientAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  avatarText: {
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
  doctorName: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  dateRow: {
    flexDirection: 'row',
    gap: Spacing.lg,
  },
  dateItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateIcon: {
    fontSize: 16,
    marginRight: Spacing.xs,
  },
  dateText: {
    ...Typography.captionMedium,
    color: Colors.textSecondary,
  },

  /* Quick Nav */
  quickNav: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  quickNavItem: {
    width: 52,
    height: 52,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.sm,
  },
  quickNavLetter: {
    ...Typography.h4,
    fontWeight: 'bold',
  },

  /* Sections */
  sectionsContainer: {
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  sectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    ...Shadows.sm,
  },
  sectionCardExpanded: {
    ...Shadows.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.base,
  },
  letterBadge: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  letterText: {
    ...Typography.h4,
    fontWeight: 'bold',
  },
  sectionTitleArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
    marginRight: Spacing.sm,
  },
  sectionIcon: {
    fontSize: 16,
  },
  expandIcon: {
    ...Typography.h3,
  },
  sectionContent: {
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.base,
    paddingLeft: Spacing.base + 44 + Spacing.md,
    borderLeftWidth: 3,
    marginLeft: Spacing.base,
    backgroundColor: Colors.surfaceLight,
  },
  contentItem: {
    ...Typography.caption,
    color: Colors.textSecondary,
    lineHeight: 24,
    marginBottom: Spacing.xs,
    userSelect: 'text',
  },

  /* Actions */
  actionsContainer: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  downloadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    padding: Spacing.base,
    borderRadius: BorderRadius.xl,
    ...Shadows.colored(Colors.primary),
  },
  downloadIcon: {
    fontSize: 18,
    marginRight: Spacing.sm,
  },
  downloadText: {
    color: '#fff',
    ...Typography.bodySemiBold,
  },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  editIcon: {
    fontSize: 18,
    marginRight: Spacing.sm,
  },
  editText: {
    color: Colors.textSecondary,
    ...Typography.bodySemiBold,
  },

  /* Footer */
  footer: {
    alignItems: 'center',
    padding: Spacing.base,
  },
  footerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.base,
    borderRadius: BorderRadius.round,
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
    ...Shadows.sm,
  },
  footerIcon: {
    fontSize: 14,
  },
  footerText: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  footerTimestamp: {
    ...Typography.tiny,
    color: Colors.textMuted,
  },
});
