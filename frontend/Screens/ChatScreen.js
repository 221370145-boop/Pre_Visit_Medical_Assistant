// Screens/ChatScreen.js
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ActivityIndicator
} from 'react-native';

// Icons
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// Theme
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

// API Service
import { chatWithModel, generateSummary, generateSOAP, generateReasonForVisit } from '../services/apiService';

// Context
import { UserContext } from '../context/UserContext';

// Note: ChatScreen now uses updated blue/teal theme from theme.js

const isWeb = Platform.OS === 'web';


export default function ChatScreen({ navigation, route }) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  // User Context
  const { userEmail } = useContext(UserContext);
  const sanitizedEmail = userEmail ? userEmail.replace(/\./g, '_') : 'guest';

  // Check if viewing history
  const isHistoryMode = !!route.params?.messages;
  const isNewSession = !!route.params?.isNew;

  // Session ID Management
  // If provided (history), use it. If new, generate it.
  const [sessionId] = useState(route.params?.sessionId || Date.now().toString());

  // Track whether session _meta has been saved
  const metaSaved = useRef(false);
  const doctorName = route.params?.doctorName || 'MedAssist AI';
  const doctorId = route.params?.doctorId || null;
  const doctorEmail = route.params?.doctorEmail || null;
  const doctorSpecialization = route.params?.doctorSpecialization || null;
  const hasDoctorInfo = doctorId && doctorName !== 'MedAssist AI';

  // Chat State
  const [messages, setMessages] = useState([
    {
      id: '1',
      text: 'Hello! Welcome to your pre-visit consultation. I\'m here to help you describe your symptoms so your doctor can be fully prepared for your visit. How are you feeling today?',
      sender: 'bot',
      time: '10:00 AM'
    }
  ]);

  // Load Messages from Firebase or Params
  useEffect(() => {
    if (isNewSession) {
      setMessages([{
        id: 'welcome_1',
        text: 'Hello! I\'m MedAssist AI. How can I help you today?',
        sender: 'bot',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
      return;
    }

    if (route.params?.messages) {
      setMessages(route.params.messages);
      return;
    }

    const loadMessages = async () => {
      try {
        // Fetch specific session
        const response = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}.json`);
        const data = await response.json();

        if (data) {
          const loadedMessages = Object.values(data).sort((a, b) => parseInt(a.id) - parseInt(b.id));
          if (loadedMessages.length > 0) {
            setMessages(loadedMessages);
          }
        }
      } catch (error) {
        console.log('Error loading messages', error);
      }
    };
    if (userEmail) loadMessages();
  }, [userEmail, route.params, isNewSession]);
  const [inputText, setInputText] = useState('');
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isEndingChat, setIsEndingChat] = useState(false);

  // Vital Signs State
  const [vitals, setVitals] = useState({
    bloodPressure: '',
    heartRate: '',
    temperature: '',
    bodyWeight: '',

  });
  const [vitalsSubmitted, setVitalsSubmitted] = useState(isHistoryMode);
  const [vitalsSkipped, setVitalsSkipped] = useState(isHistoryMode);

  // Animations
  const flatListRef = useRef();
  const typingDots = useRef(new Animated.Value(0)).current;
  const attachMenuAnim = useRef(new Animated.Value(0)).current;

  // Typing animation
  useEffect(() => {
    if (isTyping) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(typingDots, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.timing(typingDots, { toValue: 0, duration: 500, useNativeDriver: true }),
        ])
      ).start();
    } else {
      typingDots.setValue(0);
    }
  }, [isTyping]);

  const toggleMenu = () => {
    if (showAttachMenu) {
      Animated.timing(attachMenuAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setShowAttachMenu(false));
    } else {
      setShowAttachMenu(true);
      Animated.timing(attachMenuAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    }
  };

  const handleSend = async () => {
    if (inputText.trim() === '') return;

    const newMsg = {
      id: Date.now().toString(),
      text: inputText,
      sender: 'user',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      date: new Date().toLocaleDateString(),
      status: 'sent',
      doctorId: route.params?.doctorId || null, // Link to Doctor
      doctorName: route.params?.doctorName || null
    };

    // Optimistic update
    setMessages(prev => [...prev, newMsg]);
    setInputText('');
    setIsTyping(true);

    try {
      // Save session _meta on first message
      if (!metaSaved.current && !isHistoryMode) {
        metaSaved.current = true;
        await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}/_meta.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            doctorId: doctorId,
            doctorEmail: doctorEmail,
            doctorName: doctorName,
            patientEmail: userEmail,
            startTime: new Date().toISOString(),
            sessionId: sessionId,
            vitals: vitalsSubmitted ? vitals : null,
          })
        });
      }

      // Save to Firebase (Session Specific)
      await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMsg)
      });

      // AI response from backend model
      try {
        const history = [...messages, newMsg].map(m => ({
          role: m.sender === 'user' ? 'patient' : 'assistant',
          content: m.text
        }));
        const aiText = await chatWithModel(inputText, history, sessionId);

        setIsTyping(false);
        const fallbackResponses = [
          'I hear you. Can you tell me more about when these symptoms first started?',
          'Thank you for sharing that. Has this happened before, or is this the first time?',
          'That\'s helpful to know. Are there any other symptoms you\'ve been experiencing along with this?',
          'I see. On a scale of 1 to 10, how would you rate the severity of what you\'re feeling?',
          'I appreciate you telling me that. Is there anything that seems to make it better or worse?',
        ];
        const botMsg = {
          id: (Date.now() + 1).toString(),
          text: aiText || fallbackResponses[Math.floor(Math.random() * fallbackResponses.length)],
          sender: 'bot',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          date: new Date().toLocaleDateString()
        };

        setMessages(prev => [...prev, botMsg]);
        await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}.json`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(botMsg)
        });
      } catch (aiErr) {
        console.warn('AI response failed, using fallback:', aiErr);
        setIsTyping(false);
      }
    } catch (error) {
      console.error('Error sending message:', error);
      setIsTyping(false);
    }
  };

  // Handle End Chat – save endTime, generate summary+SOAP, push notifications, navigate back
  const handleEndChat = async () => {
    setIsEndingChat(true);
    try {
      // 1. Update _meta with endTime
      await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}/_meta/endTime.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(new Date().toISOString())
      });
      // Save status as Waiting
      await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}/_meta/status.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify('Waiting')
      });

      // 2. Generate and save AI Summary + SOAP (one-time generation)
      const msgData = messages.map(m => ({
        sender: m.sender === 'user' ? 'user' : 'bot',
        text: m.text || ''
      }));

      // Generate Summary
      try {
        const summaryResult = await generateSummary(msgData);
        if (summaryResult) {
          await fetch(
            `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}/_meta/aiSummary.json`,
            {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(summaryResult),
            }
          );
          console.log('💾 AI Summary generated and saved');
        }
      } catch (sumErr) {
        console.warn('Summary generation failed (will generate on first view):', sumErr);
      }

      // Generate SOAP
      try {
        const soapResult = await generateSOAP(msgData);
        if (soapResult) {
          await fetch(
            `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}/_meta/aiSoap.json`,
            {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(soapResult),
            }
          );
          console.log('💾 AI SOAP note generated and saved');
        }
      } catch (soapErr) {
        console.warn('SOAP generation failed (will generate on first view):', soapErr);
      }

      // Generate Reason for Visit
      try {
        const reasonResult = await generateReasonForVisit(msgData);
        if (reasonResult) {
          await fetch(
            `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}/_meta/aiReason.json`,
            {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(reasonResult),
            }
          );
          console.log('💾 AI Reason for Visit generated and saved');
        }
      } catch (reasonErr) {
        console.warn('Reason generation failed (will generate on first view):', reasonErr);
      }

      // 3. Push "Consultation Completed" notification
      await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/notifications/${sanitizedEmail}.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Consultation Completed',
          msg: `Your session with ${doctorName} has ended successfully.`,
          type: 'chat_complete',
          read: false,
          timestamp: Date.now(),
          sessionId: sessionId,
          icon: 'checkmark-circle'
        })
      });


    } catch (error) {
      console.error('End chat error:', error);
    }
    
    setIsEndingChat(false);
    
    // Explicitly navigate back to dashboard
    if (route.params?.isNew) {
      navigation.navigate('Patient');
    } else {
      navigation.goBack();
    }
  };

  // Confirmation before ending chat
  const confirmEndChat = () => {
    if (Platform.OS === 'web') {
      const confirmed = window.confirm('End Consultation?\n\nAre you sure you want to end this consultation? Your chat will be saved.');
      if (confirmed) handleEndChat();
    } else {
      Alert.alert(
        'End Consultation',
        'Are you sure you want to end this consultation? Your chat will be saved.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Yes, End', style: 'destructive', onPress: handleEndChat }
        ]
      );
    }
  };

  // Delete chat from Firebase and go back
  const discardAndGoBack = async () => {
    try {
      await fetch(
        `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}.json`,
        { method: 'DELETE' }
      );
    } catch (e) {
      console.error('Failed to delete chat:', e);
    }
    navigation.goBack();
  };

  // Confirmation before going back (chat will NOT be saved)
  const confirmGoBack = () => {
    if (isHistoryMode) {
      navigation.goBack();
      return;
    }
    if (Platform.OS === 'web') {
      const confirmed = window.confirm('Discard Chat?\n\nIf you go back, your conversation will not be saved. Use the "End" button to save your chat before leaving.');
      if (confirmed) discardAndGoBack();
    } else {
      Alert.alert(
        'Discard Chat?',
        'If you go back, your conversation will not be saved. Use the "End" button to save your chat before leaving.',
        [
          { text: 'Stay', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: discardAndGoBack }
        ]
      );
    }
  };

  const handleAttachOption = async () => {
    toggleMenu();

    // Open Document Picker
    let result = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
      multiple: false
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];

      // Determine if it's an image or a PDF
      const isPdf = asset.mimeType === 'application/pdf' || asset.name.toLowerCase().endsWith('.pdf');

      let base64Data = null;
      try {
        if (Platform.OS === 'web') {
          // On web, asset.uri is usually a blob. Let's convert to base64.
          const response = await fetch(asset.uri);
          const blob = await response.blob();
          base64Data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        } else {
          base64Data = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
        }
      } catch (err) {
        console.error("Error reading file to base64", err);
        Alert.alert('Error', 'Could not read file for upload');
        return;
      }

      const mimeType = isPdf ? 'application/pdf' : (asset.mimeType || 'image/jpeg');
      const dataUri = `data:${mimeType};base64,${base64Data}`;

      const attachmentMsg = {
        id: Date.now().toString(),
        text: isPdf ? `📎 Attached Document: ${asset.name}` : '📎 Attached Medical Image',
        imageUri: isPdf ? null : dataUri,
        documentUri: isPdf ? dataUri : null,
        fileName: asset.name,
        sender: 'user',
        isAttachment: true,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        date: new Date().toLocaleDateString(),
        status: 'sent',
        doctorId: route.params?.doctorId || null,
        doctorName: route.params?.doctorName || null
      };

      // Optimistic Update
      setMessages(prev => [...prev, attachmentMsg]);

      try {
        // Save Attachment Msg to Firebase
        await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}.json`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(attachmentMsg)
        });

        // AI Bot Response for Attachment
        setIsTyping(true);
        try {
          const history = [...messages, attachmentMsg].map(m => ({
            role: m.sender === 'user' ? 'patient' : 'assistant',
            content: m.text
          }));
          const aiText = await chatWithModel(
            `[System Note: The patient just attached a medical document named "${asset.name}". Acknowledge the document and ask the patient what the document is about or what specific symptoms it relates to. Keep your response brief.]`,
            history,
            sessionId
          );
          setIsTyping(false);
          const botMsg = {
            id: (Date.now() + 1).toString(),
            text: aiText || 'I have received your document. I will analyze it shortly.',
            sender: 'bot',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            date: new Date().toLocaleDateString()
          };
          setMessages(prev => [...prev, botMsg]);
          await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}.json`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(botMsg)
          });
        } catch (aiErr) {
          console.warn('AI attachment response failed:', aiErr);
          setIsTyping(false);
        }

      } catch (e) {
        console.error('Error saving attachment:', e);
      }
    }
  };


  // Auto-scroll
  useEffect(() => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, [messages, isTyping]);

  const renderItem = ({ item, index }) => {
    const isUser = item.sender === 'user';
    const showAvatar = !isUser && (index === 0 || messages[index - 1]?.sender === 'user');

    return (
      <Animated.View style={[styles.messageRow, isUser ? styles.rowUser : styles.rowBot]}>
        {!isUser && showAvatar && (
          <View style={styles.botAvatar}>
            <MaterialCommunityIcons name="robot" size={16} color="#fff" />
          </View>
        )}
        {!isUser && !showAvatar && <View style={styles.avatarPlaceholder} />}

        <View style={[
          styles.bubble,
          isUser ? styles.bubbleUser : styles.bubbleBot,
          item.isAttachment && styles.attachmentBubble
        ]}>
          <Text style={[styles.messageText, isUser ? styles.textUser : styles.textBot]}>
            {item.text}
          </Text>
          {item.imageUri && (
            <Image
              source={{ uri: item.imageUri }}
              style={{ width: 200, height: 150, borderRadius: 10, marginTop: 5 }}
              resizeMode="cover"
            />
          )}
          <View style={styles.messageFooter}>
            <Text style={[styles.timeText, isUser ? styles.timeUser : styles.timeBot]}>
              {item.time}
            </Text>
            {isUser && (
              <Ionicons
                name={item.status === 'sent' ? 'checkmark' : 'checkmark-done'}
                size={14}
                color="rgba(255,255,255,0.7)"
                style={{ marginLeft: Spacing.xs }}
              />
            )}
          </View>
        </View>
      </Animated.View>
    );
  };

  const TypingIndicator = () => (
    <View style={[styles.messageRow, styles.rowBot]}>
      <View style={styles.botAvatar}>
        <MaterialCommunityIcons name="robot" size={16} color="#fff" />
      </View>
      <View style={[styles.bubble, styles.bubbleBot, styles.typingBubble]}>
        <View style={styles.typingDots}>
          <Animated.View style={[styles.dot, { opacity: typingDots }]} />
          <Animated.View style={[styles.dot, styles.dotMiddle, { opacity: typingDots }]} />
          <Animated.View style={[styles.dot, { opacity: typingDots }]} />
        </View>
      </View>
    </View>
  );

  // Save vitals to Firebase
  const handleSubmitVitals = async () => {
    try {
      await fetch(
        `https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}/${sessionId}/_meta/vitals.json`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(vitals),
        }
      );
      setVitalsSubmitted(true);
    } catch (e) {
      console.error('Failed to save vitals:', e);
    }
  };

  const handleSkipVitals = () => {
    setVitalsSubmitted(true);
    setVitalsSkipped(true);
  };

  // Vitals Form Render Function
  const renderVitalsForm = () => {
    if (isHistoryMode) return null;

    // After submission: show compact summary
    if (vitalsSubmitted && !vitalsSkipped) {
      const filledVitals = [
        vitals.bloodPressure && { label: 'BP', value: vitals.bloodPressure, unit: 'mmHg', icon: 'heart' },
        vitals.heartRate && { label: 'HR', value: vitals.heartRate, unit: 'bpm', icon: 'pulse' },
        vitals.temperature && { label: 'Temp', value: vitals.temperature, unit: '°F', icon: 'thermometer' },
        vitals.bodyWeight && { label: 'Weight', value: vitals.bodyWeight, unit: 'kg', icon: 'barbell' },

      ].filter(Boolean);

      if (filledVitals.length === 0) return null;

      return (
        <View style={vstyles.summaryCard}>
          <View style={vstyles.summaryHeader}>
            <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
            <Text style={vstyles.summaryTitle}>Vitals Recorded</Text>
          </View>
          <View style={vstyles.summaryRow}>
            {filledVitals.map((v, i) => (
              <View key={i} style={vstyles.summaryChip}>
                <Text style={vstyles.chipLabel}>{v.label}</Text>
                <Text style={vstyles.chipValue}>{v.value} {v.unit}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    }

    if (vitalsSubmitted) return null; // skipped

    const renderVitalInput = (label, icon, placeholder, field, unit) => (
      <View style={vstyles.inputRow}>
        <View style={vstyles.inputIcon}>
          <Ionicons name={icon} size={16} color={Colors.primary} />
        </View>
        <View style={vstyles.inputContent}>
          <Text style={vstyles.inputLabel}>{label}</Text>
          <View style={vstyles.inputGroup}>
            <TextInput
              style={vstyles.input}
              placeholder={placeholder}
              placeholderTextColor={Colors.textMuted}
              value={vitals[field]}
              onChangeText={(val) => setVitals(prev => ({ ...prev, [field]: val }))}
              keyboardType="numeric"
            />
            {unit ? <Text style={vstyles.inputUnit}>{unit}</Text> : null}
          </View>
        </View>
      </View>
    );

    return (
      <View style={vstyles.container}>
        <View style={vstyles.header}>
          <View style={vstyles.headerIcon}>
            <Ionicons name="fitness" size={20} color={Colors.primary} />
          </View>
          <View>
            <Text style={vstyles.headerTitle}>Pre-Visit Vitals</Text>
            <Text style={vstyles.headerSub}>Optional • Fill what you have</Text>
          </View>
        </View>

        {renderVitalInput("Blood Pressure", "heart", "e.g. 120/80", "bloodPressure", "mmHg")}
        {renderVitalInput("Heart Rate", "pulse", "e.g. 72", "heartRate", "bpm")}
        {renderVitalInput("Temperature", "thermometer", "e.g. 98.6", "temperature", "°F")}
        {renderVitalInput("Body Weight", "barbell", "e.g. 70", "bodyWeight", "kg")}


        <View style={vstyles.actions}>
          <TouchableOpacity style={vstyles.skipBtn} onPress={handleSkipVitals}>
            <Text style={vstyles.skipText}>Skip</Text>
          </TouchableOpacity>
          <TouchableOpacity style={vstyles.submitBtn} onPress={handleSubmitVitals}>
            <Ionicons name="checkmark" size={16} color="#fff" style={{ marginRight: 4 }} />
            <Text style={vstyles.submitText}>Submit Vitals</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <ScreenWrapper fullWidth noPadding>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={Colors.surface} />

        {/* Header */}
        <View style={styles.headerContainer}>
          <View style={styles.headerContent}>
            <TouchableOpacity onPress={confirmGoBack} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={20} color={Colors.primary} />
            </TouchableOpacity>

            <View style={styles.profileContainer}>
              <View style={[styles.avatarCircle, hasDoctorInfo && { backgroundColor: Colors.secondary }]}>
                {hasDoctorInfo ? (
                  <Ionicons name="person" size={18} color="#fff" />
                ) : (
                  <MaterialCommunityIcons name="robot" size={20} color="#fff" />
                )}
                <View style={styles.statusDot} />
              </View>
              <View>
                <Text style={styles.docName}>{doctorName}</Text>
                <View style={styles.onlineRow}>
                  {isHistoryMode ? (
                    <Text style={styles.activeText}>{messages[0]?.date || 'Past Consultation'}</Text>
                  ) : hasDoctorInfo && doctorSpecialization ? (
                    <Text style={styles.activeText}>{doctorSpecialization}</Text>
                  ) : (
                    <>
                      <View style={styles.onlineDot} />
                      <Text style={styles.activeText}>Online • Ready to help</Text>
                    </>
                  )}
                </View>
              </View>
            </View>

            <View style={styles.headerActions}>
              {!isNewSession && (
                <TouchableOpacity
                  style={styles.reportBtn}
                  onPress={() => navigation.navigate('Report', {
                    messages: messages,
                    doctorName: doctorName,
                    doctorSpecialization: doctorSpecialization || '',
                    sessionDate: messages[0]?.time ? new Date().toLocaleDateString() : 'Unknown Date',
                    vitals: isHistoryMode
                      ? (route.params?.historyVitals || null)
                      : (vitalsSubmitted && !vitalsSkipped ? vitals : null),
                    sessionId: sessionId,
                    patientEmail: sanitizedEmail,
                  })}
                >
                  <Ionicons name="document-text" size={16} color={Colors.primary} style={{ marginRight: 4 }} />
                  <Text style={styles.reportBtnText}>{isHistoryMode ? 'View Summary' : 'View Report'}</Text>
                </TouchableOpacity>
              )}

              {!isHistoryMode && (
                <TouchableOpacity
                  style={[styles.endBtn, isEndingChat && { opacity: 0.7 }]}
                  onPress={confirmEndChat}
                  disabled={isEndingChat}
                >
                  {isEndingChat ? (
                    <ActivityIndicator size="small" color={Colors.error} />
                  ) : (
                    <Ionicons name="close" size={16} color={Colors.error} style={{ marginRight: 4 }} />
                  )}
                  <Text style={styles.endBtnText}>{isEndingChat ? 'Ending...' : 'End'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        {/* Chat List */}
        <View style={styles.centerContent}>
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.chatList}
            showsVerticalScrollIndicator={false}
            onTouchStart={() => {
              if (showAttachMenu) toggleMenu();
              if (!isWeb) Keyboard.dismiss();
            }}
            ListHeaderComponent={renderVitalsForm()}
            ListFooterComponent={isTyping ? <TypingIndicator /> : null}
          />


        </View>

        {/* Footer Input - Hide in History Mode */}
        {!isHistoryMode && (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
            style={styles.footerWrapper}
          >
            <View style={styles.centerFooter}>

              {/* Attachment Menu */}
              {showAttachMenu && (
                <Animated.View style={[styles.attachMenuSingle, {
                  opacity: attachMenuAnim,
                  transform: [{
                    translateY: attachMenuAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [20, 0]
                    })
                  }]
                }]}>
                  <TouchableOpacity style={styles.addDocumentOption} onPress={handleAttachOption}>
                    <View style={styles.addDocIconContainer}>
                      <Ionicons name="document-attach" size={28} color="#fff" />
                    </View>
                    <View style={styles.addDocTextContainer}>
                      <Text style={styles.addDocTitle}>Add Document</Text>
                      <Text style={styles.addDocSubtitle}>Select from Gallery</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={Colors.textMuted} />
                  </TouchableOpacity>
                </Animated.View>
              )}

              <View style={styles.inputContainer}>
                {/* Plus Button */}
                <TouchableOpacity style={styles.plusBtn} onPress={toggleMenu}>
                  <Ionicons
                    name={showAttachMenu ? 'close' : 'add'}
                    size={24}
                    color={showAttachMenu ? Colors.error : Colors.textSecondary}
                  />
                </TouchableOpacity>

                {/* Text Input */}
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={styles.input}
                    placeholder="Type your message..."
                    placeholderTextColor={Colors.inputPlaceholder}
                    value={inputText}
                    onChangeText={setInputText}
                    multiline
                  />
                </View>

                {/* Send Button */}
                <TouchableOpacity
                  style={[styles.sendBtn, inputText.length > 0 && styles.sendBtnActive]}
                  onPress={handleSend}
                  disabled={inputText.length === 0}
                >
                  <Ionicons
                    name="send"
                    size={18}
                    color={inputText.length > 0 ? '#fff' : Colors.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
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
  headerContainer: {
    backgroundColor: Colors.surface,
    paddingTop: Platform.OS === 'android' ? 10 : 0,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    ...Shadows.sm,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    maxWidth: 800,
    width: '100%',
    alignSelf: 'center',
  },
  backBtn: {
    padding: Spacing.sm,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.round,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 20,
    color: Colors.primary,
    fontWeight: '600',
  },
  profileContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: Spacing.md,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  avatarInitials: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  statusDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.online,
    borderWidth: 3,
    borderColor: Colors.surface,
  },
  docName: {
    ...Typography.bodySemiBold,
    color: Colors.textPrimary,
  },
  onlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
    marginRight: Spacing.xs,
  },
  activeText: {
    ...Typography.small,
    color: Colors.success,
  },
  endBtn: {
    backgroundColor: Colors.errorLight,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.round,
    flexDirection: 'row',
    alignItems: 'center',
  },
  endBtnText: {
    color: Colors.error,
    ...Typography.smallMedium,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  reportBtn: {
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.round,
    flexDirection: 'row',
    alignItems: 'center',
  },
  reportBtnText: {
    color: Colors.primary,
    ...Typography.smallMedium,
  },

  /* Chat List */
  centerContent: {
    flex: 1,
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center',
  },
  chatList: {
    padding: Spacing.base,
    paddingBottom: Spacing.lg,
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: Spacing.md,
    maxWidth: isWeb ? '65%' : '85%',
  },
  rowUser: {
    alignSelf: 'flex-end',
    justifyContent: 'flex-end',
  },
  rowBot: {
    alignSelf: 'flex-start',
  },
  botAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  avatarPlaceholder: {
    width: 32,
    marginRight: Spacing.sm,
  },
  botAvatarText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  bubble: {
    padding: Spacing.base,
    paddingHorizontal: Spacing.base + 2,
    borderRadius: BorderRadius.lg,
    maxWidth: '100%',
  },
  bubbleBot: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Spacing.xs,
    ...Shadows.sm,
  },
  bubbleUser: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: Spacing.xs,
    ...Shadows.colored(Colors.primary),
  },
  attachmentBubble: {
    backgroundColor: Colors.infoLight,
  },
  typingBubble: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  messageText: {
    ...Typography.body,
    lineHeight: 22,
  },
  textBot: {
    color: Colors.textPrimary,
  },
  textUser: {
    color: '#fff',
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: Spacing.xs,
  },
  timeText: {
    ...Typography.tiny,
  },
  timeBot: {
    color: Colors.textMuted,
  },
  timeUser: {
    color: 'rgba(255,255,255,0.7)',
  },
  statusIcon: {
    ...Typography.tiny,
    color: 'rgba(255,255,255,0.7)',
    marginLeft: Spacing.xs,
  },

  /* Typing Indicator */
  typingDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  dotMiddle: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  /* Footer */
  footerWrapper: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  centerFooter: {
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
  },
  plusBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  plusIcon: {
    fontSize: 24,
    color: Colors.textSecondary,
    fontWeight: '300',
  },
  plusIconActive: {
    color: Colors.error,
    fontWeight: '400',
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.base,
    alignItems: 'center',
    minHeight: 48,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  input: {
    flex: 1,
    ...Typography.body,
    color: Colors.textPrimary,
    maxHeight: 100,
    paddingVertical: Spacing.md,
    ...(isWeb ? { outlineStyle: 'none' } : {}),
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.sm,
    backgroundColor: Colors.surfaceLight,
  },
  sendBtnActive: {
    backgroundColor: Colors.primary,
    ...Shadows.colored(Colors.primary),
  },
  sendIcon: {
    fontSize: 18,
    color: Colors.textMuted,
  },
  sendIconActive: {
    color: '#fff',
  },

  /* Attachment Menu - Single Document Option */
  attachMenuSingle: {
    position: 'absolute',
    bottom: 75,
    left: Spacing.base,
    right: Spacing.base,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.sm,
    zIndex: 20,
    ...Shadows.lg,
  },
  addDocumentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.base,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  addDocIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.base,
    ...Shadows.colored(Colors.primary),
  },
  addDocTextContainer: {
    flex: 1,
  },
  addDocTitle: {
    ...Typography.bodySemiBold,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  addDocSubtitle: {
    ...Typography.small,
    color: Colors.textMuted,
  },
});

// Vitals form styles
const vstyles = StyleSheet.create({
  container: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    margin: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.base,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.primaryMuted || '#e6f7f5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  headerTitle: {
    ...Typography.bodySemiBold,
    color: Colors.textPrimary,
  },
  headerSub: {
    ...Typography.small,
    color: Colors.textMuted,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  inputIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: Colors.primaryMuted || '#e6f7f5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  inputContent: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 2,
  },
  inputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    height: 34,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceLight || '#f9fafb',
  },
  inputUnit: {
    fontSize: 12,
    color: Colors.textMuted,
    marginLeft: 6,
    minWidth: 32,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  skipBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  skipText: {
    ...Typography.small,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
  },
  submitText: {
    ...Typography.small,
    color: '#fff',
    fontWeight: '600',
  },
  summaryCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    margin: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    gap: 6,
  },
  summaryTitle: {
    ...Typography.small,
    fontWeight: '600',
    color: Colors.success,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryChip: {
    backgroundColor: Colors.primaryMuted || '#e6f7f5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chipLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  chipValue: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: '700',
  },
});