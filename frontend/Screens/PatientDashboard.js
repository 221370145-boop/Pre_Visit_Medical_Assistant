// Screens/PatientDashboard.js
import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image, // Added Image
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View
} from 'react-native';

// Icons
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// Context
import { UserContext } from '../context/UserContext';

// QR Decoder (Web & Fallback)
import jsQR from 'jsqr';

// Camera for QR Scanning
import { BarCodeScanner } from 'expo-barcode-scanner';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';

// Theme
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, getGreeting, Shadows, Spacing, Typography } from './theme';

// Note: PatientDashboard now uses updated blue/teal theme from theme.js

const SIDEBAR_EXPANDED_WIDTH = 280;
const SIDEBAR_COLLAPSED_WIDTH = 72;

// Helper: human-readable time ago
const getTimeAgo = (timestamp) => {
  const now = Date.now();
  const diff = now - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
};

export default function PatientDashboard({ navigation }) {
  // User Context
  const { userEmail } = useContext(UserContext);

  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const [isSidebarOpen, setIsSidebarOpen] = useState(!isMobile);
  const slideAnim = useRef(
    new Animated.Value(isMobile ? 0 : SIDEBAR_EXPANDED_WIDTH)
  ).current;

  const scanLineAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [showSettings, setShowSettings] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  // QR Scanner State
  const [showScanner, setShowScanner] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [hasCamera, setHasCamera] = useState(null); // null = checking, true/false = result

  useEffect(() => {
    // Scanner line animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineAnim, {
          toValue: 1,
          duration: 2500,
          easing: Easing.linear,
          useNativeDriver: false,
        }),
        Animated.timing(scanLineAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: false,
        }),
      ])
    ).start();

    // Pulse animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.02,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Detect camera availability
    detectCamera();
  }, []);

  // Camera detection
  const detectCamera = async () => {
    try {
      if (Platform.OS === 'web') {
        // Web: check via mediaDevices API
        if (navigator?.mediaDevices?.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter(d => d.kind === 'videoinput');
          setHasCamera(videoInputs.length > 0);
        } else {
          setHasCamera(false);
        }
      } else {
        // Native: camera is almost always present
        setHasCamera(true);
      }
    } catch (e) {
      console.log('Camera detection error:', e);
      setHasCamera(false);
    }
  };

  const toggleSidebar = () => {
    Animated.spring(slideAnim, {
      toValue: isSidebarOpen
        ? isMobile
          ? 0
          : SIDEBAR_COLLAPSED_WIDTH
        : SIDEBAR_EXPANDED_WIDTH,
      tension: 65,
      friction: 11,
      useNativeDriver: false,
    }).start();
    setIsSidebarOpen(!isSidebarOpen);
  };

  const scanLineTop = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['5%', '95%'],
  });

  // Handle QR Code Scan – open camera scanner or gallery
  const handleOpenScanner = async () => {
    // If no camera detected, go straight to gallery
    if (hasCamera === false) {
      setShowScanner(true);
      return;
    }
    // Camera available — request permission
    if (!permission?.granted) {
      const { granted } = await requestPermission();
      if (!granted) {
        // Permission denied — show gallery-only mode
        setHasCamera(false);
        setShowScanner(true);
        return;
      }
    }
    setScanned(false);
    setShowScanner(true);
  };

  const handleBarCodeScanned = ({ type, data }) => {
    if (scanned) return;
    setScanned(true);
    setShowScanner(false);

    // Parse QR data and navigate to chat
    try {
      const doctorInfo = JSON.parse(data);
      navigation.navigate('Chat', {
        isNew: true,
        doctorId: doctorInfo.doctorId,
        doctorName: doctorInfo.name,
        doctorEmail: doctorInfo.doctorEmail || '',
        doctorSpecialization: doctorInfo.specialization || ''
      });
    } catch (e) {
      // If not JSON, just navigate to chat
      navigation.navigate('Chat', { isNew: true });
    }
  };

  // Pick QR code image from gallery
  const handlePickFromGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
      });

      if (result.canceled || !result.assets?.length) return;

      const uri = result.assets[0].uri;
      let barcodes = [];

      if (Platform.OS === 'web') {
        // Web Implementation using jsQR
        barcodes = await new Promise((resolve, reject) => {
          const img = new window.Image();
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0);
              const imageData = ctx.getImageData(0, 0, img.width, img.height);
              const code = jsQR(imageData.data, imageData.width, imageData.height);
              resolve(code ? [{ data: code.data }] : []);
            } catch (e) {
              reject(e);
            }
          };
          img.onerror = () => reject(new Error('Failed to load image for scanning'));
          img.src = uri;
        });
      } else {
        // Native Implementation
        barcodes = await BarCodeScanner.scanFromURLAsync(uri, [BarCodeScanner.Constants.BarCodeType.qr]);
      }

      if (barcodes && barcodes.length > 0) {
        setShowScanner(false);
        try {
          const doctorInfo = JSON.parse(barcodes[0].data);
          navigation.navigate('Chat', {
            isNew: true,
            doctorId: doctorInfo.doctorId,
            doctorName: doctorInfo.name,
            doctorEmail: doctorInfo.doctorEmail || '',
            doctorSpecialization: doctorInfo.specialization || ''
          });
        } catch (e) {
          navigation.navigate('Chat', { isNew: true });
        }
      } else {
        alert('No QR code found in the selected image. Please try another image.');
      }
    } catch (e) {
      console.log('Gallery QR scan error:', e);
      alert(`Gallery Scan Error: ${e.message}`);
    }
  };


  // Dashboard Data State
  const [consultations, setConsultations] = useState([]);
  const [userProfile, setUserProfile] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAllNotifications, setShowAllNotifications] = useState(false);

  // Unread count
  const unreadCount = notifications.filter(n => !n.read).length;

  // Mark notifications as read
  const markNotificationsRead = async () => {
    const sanitized = userEmail ? userEmail.replace(/\./g, '_') : 'guest';
    const unread = notifications.filter(n => !n.read);
    for (const n of unread) {
      if (n.firebaseKey) {
        try {
          await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/notifications/${sanitized}/${n.firebaseKey}/read.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(true)
          });
        } catch (e) { console.log('Mark read error:', e); }
      }
    }
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  // Fetch Dashboard Data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const sanitized = userEmail ? userEmail.replace(/\./g, '_') : 'guest';

        // 1. Fetch Profile (Manual Iteration Pattern)
        const patientRes = await fetch('https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/patientData.json');
        const patientData = await patientRes.json();
        if (patientData) {
          const found = Object.values(patientData).find(u => u.Email?.toLowerCase() === userEmail?.toLowerCase());
          setUserProfile(found);
        }

        // 2. Fetch Notifications from Firebase
        const notifRes = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/notifications/${sanitized}.json`);
        const notifData = await notifRes.json();
        if (notifData) {
          const notifList = Object.entries(notifData).map(([key, val]) => ({
            ...val,
            firebaseKey: key,
          })).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
          setNotifications(notifList);
        } else {
          setNotifications([]);
        }

        // 3. Fetch Consultation History (From Chats)
        const chatRes = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitized}.json`);
        const chatData = await chatRes.json();


        if (chatData) {
          const sessions = [];

          Object.entries(chatData).forEach(([key, val]) => {
            // Check if 'val' is a session (object of messages) or a legacy message (has .text)
            if (val.text && val.sender) {
              // LEGACY: Individual message at root. We can group them or ignore. 
              // For simplicity, let's treat root-level messages as one "Legacy" session if needed, 
              // or just ignore if we want clean cut.
              // Let's ignore for now to favor new structure, or push to a "Legacy" pile if requested.
            } else {
              // NEW STRUCTURE: 'key' is sessionId, 'val' is map of messages
              // Extract _meta for doctor info
              const meta = val._meta || {};
              const sessionEntries = Object.entries(val).filter(([k]) => k !== '_meta');
              const sessionMsgs = sessionEntries.map(([, v]) => v).sort((a, b) => parseInt(a.id) - parseInt(b.id));
              if (sessionMsgs.length > 0) {
                // Find first patient message for preview
                const firstPatientMsg = sessionMsgs.find(m => m.sender === 'user') || sessionMsgs[0];

                const dateObj = new Date(parseInt(key) || Date.now());
                const dateStr = dateObj.toLocaleDateString();

                sessions.push({
                  id: key,
                  doc: meta.doctorName || 'MedAssist AI',
                  msg: firstPatientMsg ? firstPatientMsg.text : 'New Consultation',
                  date: dateStr,
                  status: meta.status || 'Completed',
                  messages: sessionMsgs,
                  sessionId: key,
                  vitals: meta.vitals || null,
                });
              }
            }
          });

          // Sort sessions by date desc
          sessions.sort((a, b) => b.id - a.id);
          setConsultations(sessions);
        } else {
          setConsultations([]);
        }

      } catch (e) {
        console.log('Dashboard Fetch Error', e);
      }
    };
    if (userEmail) fetchData();

    // Re-fetch when screen comes back into focus (e.g., returning from Chat)
    const unsubscribe = navigation.addListener('focus', () => {
      if (userEmail) fetchData();
    });
    return unsubscribe;
  }, [userEmail, navigation]);

  // Calculate stats
  const thisMonthVisits = React.useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    return consultations.filter(c => {
      // Assuming c.id is timestamp or c.date is parseable
      // c.id is usually the timestamp key from Firebase for the session
      const date = new Date(parseInt(c.sessionId) || Date.now());
      return date.getMonth() === currentMonth && date.getFullYear() === currentYear;
    }).length;
  }, [consultations]);

  const stats = [
    { label: 'Total Visits', value: consultations.length.toString(), icon: 'medical', color: Colors.primaryMuted },
    { label: 'This Month', value: thisMonthVisits.toString(), icon: 'calendar', color: Colors.successLight },
  ];

  return (
    <ScreenWrapper fullWidth noPadding>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />

        {/* Mobile Backdrop */}
        {isMobile && isSidebarOpen && (
          <TouchableWithoutFeedback onPress={toggleSidebar}>
            <View style={styles.mobileSidebarBackdrop} />
          </TouchableWithoutFeedback>
        )}

        {/* Sidebar */}
        <Animated.View style={[
          styles.sidebar,
          { width: slideAnim },
          isMobile && styles.sidebarMobile,
        ]}>
          {/* Sidebar Header */}
          <View style={[styles.sidebarHeader, !isSidebarOpen && !isMobile && { justifyContent: 'center', paddingHorizontal: 0 }]}>
            {isSidebarOpen ? (
              <View style={styles.logoRow}>
                <View style={styles.logoBox}>
                  <MaterialCommunityIcons name="medical-bag" size={18} color="#fff" />
                </View>
                <Text style={styles.appName}>MedAssist</Text>
              </View>
            ) : (
              // Collapsed: Logo only (Clickable to expand)
              !isMobile && (
                <TouchableOpacity onPress={toggleSidebar} style={styles.logoBox}>
                  <MaterialCommunityIcons name="medical-bag" size={18} color="#fff" />
                </TouchableOpacity>
              )
            )}

            {(isSidebarOpen || isMobile) && (
              <TouchableOpacity onPress={toggleSidebar} style={styles.menuBtn}>
                <Ionicons
                  name={isSidebarOpen ? 'close' : 'menu'}
                  size={20}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            )}
          </View>

          {/* Sidebar Content */}
          {isSidebarOpen ? (
            <ScrollView style={styles.sidebarContent} showsVerticalScrollIndicator={false}>
              {/* Stats Cards */}
              <View style={styles.statsRow}>
                {stats.map((stat, idx) => (
                  <View key={idx} style={[styles.statCard, { backgroundColor: stat.color }]}>
                    <Ionicons
                      name={stat.icon}
                      size={20}
                      color={Colors.primary}
                      style={styles.statIconStyle}
                    />
                    <Text style={styles.statValue}>{stat.value}</Text>
                    <Text style={styles.statLabel}>{stat.label}</Text>
                  </View>
                ))}
              </View>

              {/* Recent Consultations */}
              <Text style={styles.sectionLabel}>Recent Consultations</Text>

              {consultations.map(item => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.historyItem}
                  activeOpacity={0.7}
                  onPress={() => {
                    if (isMobile) toggleSidebar();
                    navigation.navigate('Report', {
                      doctorName: item.doc,
                      messages: item.messages,
                      sessionDate: item.date,
                      vitals: item.vitals,
                      sessionId: item.sessionId,
                      patientEmail: userEmail ? userEmail.replace(/\./g, '_') : null,
                      patientInfo: userProfile ? {
                        age: userProfile.Age || null,
                        gender: userProfile.Gender || null,
                        bloodGroup: userProfile.BloodGroup || null,
                        name: userProfile.FullName || null,
                        vitals: item.vitals || null,
                      } : null,
                    });
                  }}
                >
                  <View style={styles.historyInfo}>
                    <Text style={[styles.subText, { fontWeight: 'bold', color: Colors.textPrimary, fontSize: 13, marginBottom: 2 }]} numberOfLines={1}>
                      {item.msg.length > 25 ? item.msg.substring(0, 25) + '...' : item.msg}
                    </Text>
                    <Text style={styles.dateText}>{item.doc} • {item.date}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={14} color={Colors.textTertiary} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            // Spacer to push footer to bottom in collapsed mode
            <View style={{ flex: 1 }} />
          )}

          {/* User Footer */}
          <TouchableOpacity
            style={[styles.userFooter, !isSidebarOpen && !isMobile && { justifyContent: 'center', paddingHorizontal: 0 }]}
            onPress={() => {
              if (isMobile) {
                // On mobile, just open settings or normal behavior
                setShowSettings(true);
              } else {
                // On desktop, toggle profile menu
                setShowProfileMenu(!showProfileMenu);
              }
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.userAvatar, userProfile?.ProfilePicture && { backgroundColor: 'transparent' }]}>
              {userProfile?.ProfilePicture ? (
                <Image
                  source={{ uri: userProfile.ProfilePicture }}
                  style={{ width: 44, height: 44, borderRadius: 22 }}
                />
              ) : (
                <Text style={styles.userAvatarText}>
                  {userProfile?.FullName ? userProfile.FullName.charAt(0).toUpperCase() : 'P'}
                </Text>
              )}
            </View>
            {isSidebarOpen && (
              <View style={styles.userInfo}>
                <Text style={styles.userName}>{userProfile?.FullName || 'Guest Patient'}</Text>
                <View style={styles.userStatusRow}>
                  <Ionicons name="settings-outline" size={14} color="#00D9B5" />
                  <Text style={styles.userStatus}>Settings</Text>
                </View>
              </View>
            )}
            {isSidebarOpen && (
              <Ionicons name="chevron-forward" size={18} color={Colors.textTertiary} />
            )}
          </TouchableOpacity>

          {/* Profile Popup Menu (Desktop) */}
          {showProfileMenu && !isMobile && (
            <View style={styles.profileMenu}>
              <TouchableOpacity
                style={styles.profileMenuItem}
                onPress={() => {
                  setShowProfileMenu(false);
                  navigation.navigate('History');
                }}
              >
                <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
                <Text style={styles.profileMenuText}>Consultation History</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.profileMenuItem}
                onPress={() => {
                  setShowProfileMenu(false);
                  navigation.navigate('Profile');
                }}
              >
                <Ionicons name="person-outline" size={18} color="#3b82f6" />
                <Text style={styles.profileMenuText}>Manage Profile</Text>
              </TouchableOpacity>

              <View style={styles.profileMenuDivider} />

              <TouchableOpacity
                style={styles.profileMenuItem}
                onPress={() => {
                  setShowProfileMenu(false);
                  navigation.navigate('login');
                }}
              >
                <Ionicons name="log-out-outline" size={18} color="#ef4444" />
                <Text style={styles.profileMenuText}>Log out</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Click outside handler for menu */}
          {showProfileMenu && (
            <TouchableWithoutFeedback onPress={() => setShowProfileMenu(false)}>
              <View style={styles.menuBackdrop} />
            </TouchableWithoutFeedback>
          )}

        </Animated.View>

        {/* Main Content */}
        <View style={styles.mainContent}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            {/* Mobile Menu Button */}
            {isMobile && (
              <TouchableOpacity
                style={styles.mobileMenuBtn}
                onPress={toggleSidebar}
              >
                <Ionicons name="menu" size={24} color={Colors.textPrimary} />
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.greeting}>{getGreeting()}</Text>
              <Text style={[styles.title, isMobile && styles.titleMobile]}>Start Consultation</Text>
            </View>
            <View style={{ position: 'relative', zIndex: 999, elevation: 999 }}>
              <TouchableOpacity
                style={styles.bellBtn}
                onPress={() => {
                  setShowNotifications(!showNotifications);
                  setShowAllNotifications(false);
                  if (!showNotifications && unreadCount > 0) {
                    markNotificationsRead();
                  }
                }}
              >
                <Ionicons name="notifications-outline" size={22} color={Colors.textPrimary} />
                {unreadCount > 0 && (
                  <View style={styles.notifBadge}>
                    <Text style={styles.notifCount}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Notification Modal */}
          <Modal
            visible={showNotifications}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setShowNotifications(false)}
          >
            <TouchableWithoutFeedback onPress={() => setShowNotifications(false)}>
              <View style={styles.notifModalOverlay}>
                <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
                  <View style={[styles.notifPopover, isMobile && styles.notifPopoverMobile]}>
                    <View style={styles.notifPopoverHeader}>
                      <Text style={styles.notifPopoverTitle}>Notifications</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        {notifications.length > 0 && (
                          <Text style={styles.notifPopoverCount}>{notifications.length}</Text>
                        )}
                        <TouchableOpacity onPress={() => setShowNotifications(false)}>
                          <Ionicons name="close" size={22} color={Colors.textMuted} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <View style={styles.notifPopoverDivider} />
                    <ScrollView style={{ maxHeight: showAllNotifications ? 500 : 320 }} nestedScrollEnabled={true} showsVerticalScrollIndicator={true}>
                      {notifications.length > 0 ? (
                        (showAllNotifications ? notifications : notifications.slice(0, 4)).map((item, idx) => {
                          const iconName = item.icon || 'notifications';
                          const isUnread = !item.read;
                          const iconBg = item.type === 'chat_complete' ? Colors.successLight
                            : item.type === 'report_ready' ? Colors.primaryMuted
                              : Colors.surfaceLight;
                          const iconColor = item.type === 'chat_complete' ? Colors.success
                            : item.type === 'report_ready' ? Colors.primary
                              : Colors.textSecondary;
                          const timeAgo = item.timestamp ? getTimeAgo(item.timestamp) : '';

                          return (
                            <View key={item.firebaseKey || idx} style={[styles.notifItem, isUnread && styles.notifItemUnread]}>
                              <View style={[styles.notifItemIcon, { backgroundColor: iconBg }]}>
                                <Ionicons name={iconName} size={18} color={iconColor} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.notifItemTitle, isUnread && { fontWeight: '700' }]}>{item.title}</Text>
                                <Text style={styles.notifItemMsg} numberOfLines={2}>{item.msg}</Text>
                                {timeAgo ? <Text style={styles.notifItemTime}>{timeAgo}</Text> : null}
                              </View>
                              {isUnread && <View style={styles.notifUnreadDot} />}
                            </View>
                          );
                        })
                      ) : (
                        <View style={{ alignItems: 'center', paddingVertical: 30 }}>
                          <Ionicons name="notifications-off-outline" size={32} color={Colors.textMuted} />
                          <Text style={{ ...Typography.small, color: Colors.textMuted, marginTop: 8 }}>No notifications yet</Text>
                        </View>
                      )}
                    </ScrollView>
                    {notifications.length > 4 && (
                      <TouchableOpacity
                        style={styles.notifViewAllBtn}
                        onPress={() => setShowAllNotifications(!showAllNotifications)}
                      >
                        <Text style={styles.notifViewAllText}>
                          {showAllNotifications ? 'Show Less' : `View All (${notifications.length})`}
                        </Text>
                        <Ionicons name={showAllNotifications ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.primary} />
                      </TouchableOpacity>
                    )}
                  </View>
                </TouchableWithoutFeedback>
              </View>
            </TouchableWithoutFeedback>
          </Modal>

          {/* Center - QR Card */}
          <View style={styles.center}>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <TouchableOpacity
                style={styles.qrCard}
                onPress={handleOpenScanner}
                activeOpacity={0.9}
              >
                <View style={styles.qrFrame}>
                  <Animated.View
                    style={[styles.scanLine, { top: scanLineTop }]}
                  />
                  <View style={styles.qrIconContainer}>
                    <Ionicons name="qr-code-outline" size={40} color={Colors.primary} />
                  </View>
                  {/* Corner decorations */}
                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />
                </View>

                <Text style={styles.qrTitle}>
                  {hasCamera === false ? 'Upload Doctor\'s QR Code' : 'Scan Doctor\'s QR Code'}
                </Text>
                <Text style={styles.qrDesc}>
                  Instantly connect & start your pre-visit assessment
                </Text>

                <View style={styles.tapHint}>
                  <Text style={styles.tapHintText}>
                    {hasCamera === false ? 'Tap to upload QR image →' : 'Tap to open camera →'}
                  </Text>
                </View>
              </TouchableOpacity>
            </Animated.View>

            {/* <View style={styles.securityRow}>
              <View style={styles.securityBadgeMini}>
                <Ionicons name="shield-checkmark" size={14} color={Colors.success} />
                <Text style={styles.secure}>Secure</Text>
              </View>
              <View style={styles.securityDivider} />
              <View style={styles.securityBadgeMini}>
                <Ionicons name="lock-closed" size={14} color={Colors.success} />
                <Text style={styles.secure}>Encrypted</Text>
              </View>
            </View> */}
          </View>
        </View>

        {/* Settings Modal */}
        <Modal visible={showSettings} transparent animationType="slide">
          <TouchableWithoutFeedback onPress={() => setShowSettings(false)}>
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.modal}>
                  <View style={styles.modalHandle} />
                  <Text style={styles.modalTitle}>Settings</Text>

                  <TouchableOpacity
                    style={styles.option}
                    onPress={() => {
                      setShowSettings(false);
                      navigation.navigate('History');
                    }}
                  >
                    <View style={[styles.optionIcon, { backgroundColor: Colors.primaryMuted }]}>
                      <Ionicons name="document-text-outline" size={22} color={Colors.primary} />
                    </View>
                    <View style={styles.optionInfo}>
                      <Text style={styles.optionLabel}>Consultation History</Text>
                      <Text style={styles.optionDesc}>View past consultations</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.option}
                    onPress={() => {
                      setShowSettings(false);
                      navigation.navigate('Profile');
                    }}
                  >
                    <View style={[styles.optionIcon, { backgroundColor: Colors.warningLight }]}>
                      <Ionicons name="person-outline" size={22} color={Colors.warning} />
                    </View>
                    <View style={styles.optionInfo}>
                      <Text style={styles.optionLabel}>Manage Profile</Text>
                      <Text style={styles.optionDesc}>View personal details</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.logout}
                    onPress={() => {
                      setShowSettings(false);
                      navigation.navigate('login');
                    }}
                  >
                    <Ionicons name="log-out-outline" size={20} color={Colors.error} style={{ marginRight: Spacing.sm }} />
                    <Text style={styles.logoutText}>Log Out</Text>
                  </TouchableOpacity>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>

        {/* Notification popover backdrop */}
        {showNotifications && (
          <TouchableWithoutFeedback onPress={() => setShowNotifications(false)}>
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 40 }} />
          </TouchableWithoutFeedback>
        )}

        {/* QR Scanner Modal */}
        <Modal visible={showScanner} animationType="slide">
          <SafeAreaView style={[styles.scannerContainer, hasCamera === false && { backgroundColor: '#ffffff' }]}>
            <View style={[styles.scannerHeader, hasCamera === false && { backgroundColor: Colors.primary }]}>
              <TouchableOpacity
                style={styles.scannerCloseBtn}
                onPress={() => setShowScanner(false)}
              >
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.scannerTitle}>
                {hasCamera === false ? 'Upload QR Code' : 'Scan Doctor\'s QR Code'}
              </Text>
              <View style={{ width: 40 }} />
            </View>

            {hasCamera === false ? (
              /* ── No Camera: Gallery-Only UI ── */
              <View style={styles.noCameraContainer}>
                <View style={styles.noCameraIconCircle}>
                  <Ionicons name="images" size={48} color={Colors.primary} />
                </View>
                <Text style={styles.noCameraTitle}>No Camera Detected</Text>
                <Text style={styles.noCameraDesc}>
                  Upload a photo of the doctor's QR code from your gallery to start the consultation.
                </Text>

                <TouchableOpacity
                  style={styles.noCameraBtn}
                  onPress={handlePickFromGallery}
                  activeOpacity={0.8}
                >
                  <Ionicons name="cloud-upload-outline" size={22} color="#fff" style={{ marginRight: 10 }} />
                  <Text style={styles.noCameraBtnText}>Upload from Gallery</Text>
                </TouchableOpacity>

                <View style={styles.noCameraHint}>
                  <Ionicons name="information-circle-outline" size={16} color={Colors.textMuted} />
                  <Text style={styles.noCameraHintText}>
                    Select an image containing the doctor's QR code
                  </Text>
                </View>
              </View>
            ) : (
              /* ── Camera Available: Scanner UI ── */
              <>
                <View style={styles.cameraContainer}>
                  <CameraView
                    style={styles.camera}
                    facing="back"
                    barcodeScannerSettings={{
                      barcodeTypes: ['qr'],
                    }}
                    onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
                  />
                  <View style={styles.scannerOverlay}>
                    <View style={styles.scannerFrame}>
                      <View style={[styles.scannerCorner, styles.scannerCornerTL]} />
                      <View style={[styles.scannerCorner, styles.scannerCornerTR]} />
                      <View style={[styles.scannerCorner, styles.scannerCornerBL]} />
                      <View style={[styles.scannerCorner, styles.scannerCornerBR]} />
                    </View>
                  </View>
                </View>

                <View style={styles.scannerFooter}>
                  <Text style={styles.scannerHint}>
                    Position the QR code within the frame
                  </Text>
                  <TouchableOpacity
                    style={styles.galleryBtn}
                    onPress={handlePickFromGallery}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="images-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
                    <Text style={styles.galleryBtnText}>Choose from Gallery</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.background,
  },

  /* Mobile Backdrop */
  mobileSidebarBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    zIndex: 5,
  },

  /* Sidebar */
  sidebar: {
    backgroundColor: Colors.surface,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    ...Shadows.sm,
  },
  sidebarMobile: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    zIndex: 10,
    overflow: 'hidden',
    ...Shadows.lg,
  },
  sidebarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.base,
    paddingTop: Platform.OS === 'android' ? Spacing.xxl : Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoBox: {
    width: 36,
    height: 36,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  logoIcon: {
    // Using vector icon instead
  },
  appName: {
    ...Typography.h4,
    color: Colors.primary,
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIcon: {
    // Using vector icon instead
  },

  sidebarContent: {
    flex: 1,
    padding: Spacing.base,
  },

  /* Stats */
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  statCard: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  statIconStyle: {
    marginBottom: Spacing.xs,
  },
  statValue: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  statLabel: {
    ...Typography.tiny,
    color: Colors.textSecondary,
  },

  sectionLabel: {
    ...Typography.label,
    color: Colors.textTertiary,
    marginBottom: Spacing.md,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xs,
    padding: Spacing.sm,
    backgroundColor: 'transparent',
    borderRadius: BorderRadius.md,
  },
  // historyAvatar removed
  historyInfo: {
    flex: 1,
  },
  docName: {
    // unused
    ...Typography.bodySemiBold,
    color: Colors.textPrimary,
  },
  subText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontSize: 13,
  },
  dateText: {
    ...Typography.tiny,
    color: Colors.textSecondary,
    fontWeight: '400',
  },
  sidebarVitalsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  sidebarVitalChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryMuted || '#e6f7f5',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
    gap: 2,
  },
  sidebarChipLabel: {
    fontSize: 9,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  sidebarChipValue: {
    fontSize: 10,
    color: Colors.primary,
    fontWeight: '700',
  },
  viewSummaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryMuted || '#e6f7f5',
  },
  viewSummaryText: {
    ...Typography.small,
    color: Colors.primary,
    fontWeight: '600',
  },
  statusBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusCompleted: {
    backgroundColor: Colors.successLight,
  },
  statusPending: {
    backgroundColor: Colors.warningLight,
  },
  // statusText removed - using vector icon instead

  userFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.base,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
  },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: {
    color: '#fff',
    ...Typography.bodySemiBold,
  },
  userInfo: {
    marginLeft: Spacing.md,
    flex: 1,
  },
  userName: {
    ...Typography.bodySemiBold,
    color: Colors.textPrimary,
  },
  userStatus: {
    ...Typography.small,
    color: Colors.primary,
    marginLeft: Spacing.xs,
  },
  userStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },

  // Profile Menu Styles (ChatGPT Style)
  profileMenu: {
    position: 'absolute',
    bottom: 80,
    left: 10,
    width: 240,
    backgroundColor: '#202123', // Dark background
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.xs,
    zIndex: 200,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
      },
    }),
    borderWidth: 1,
    borderColor: '#3e3e3e',
  },
  profileMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  profileMenuText: {
    color: '#ECECF1', // Light text
    marginLeft: 12,
    fontSize: 14,
    fontWeight: '500',
  },
  profileMenuDivider: {
    height: 1,
    backgroundColor: '#3E3E3E',
    marginVertical: 4,
  },
  menuBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 150,
  },
  collapsedIconBtn: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
    // Hover effect can be added here if needed
  },

  /* Main Content */
  mainContent: {
    flex: 1,
    padding: Spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xl,
    paddingTop: Platform.OS === 'android' ? Spacing.lg : 0,
  },
  mobileMenuBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
    ...Shadows.sm,
  },
  greeting: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  title: {
    ...Typography.h2,
    color: Colors.textPrimary,
  },
  titleMobile: {
    fontSize: 22,
  },
  bellBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.sm,
  },
  bellIcon: {
    fontSize: 22,
  },
  notifBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifCount: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qrCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.xxl,
    borderRadius: BorderRadius.xxxl,
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    ...Shadows.lg,
  },
  qrFrame: {
    width: 180,
    height: 180,
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.primaryMuted,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  qrIconContainer: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.sm,
  },
  qrIcon: {
    fontSize: 40,
  },
  scanLine: {
    position: 'absolute',
    width: '90%',
    height: 3,
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: Colors.primary,
  },
  cornerTL: { top: 8, left: 8, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 10 },
  cornerTR: { top: 8, right: 8, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 10 },
  cornerBL: { bottom: 8, left: 8, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 10 },
  cornerBR: { bottom: 8, right: 8, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 10 },

  qrTitle: {
    color: Colors.textPrimary,
    ...Typography.h4,
    marginTop: Spacing.xl,
  },
  qrDesc: {
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.sm,
    ...Typography.caption,
    lineHeight: 20,
  },
  tapHint: {
    marginTop: Spacing.lg,
    backgroundColor: Colors.primaryMuted,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.base,
    borderRadius: BorderRadius.round,
  },
  tapHintText: {
    color: Colors.primary,
    ...Typography.small,
    fontWeight: '500',
  },

  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.xl,
    backgroundColor: Colors.surface,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.base,
    borderRadius: BorderRadius.round,
    ...Shadows.sm,
  },
  securityBadgeMini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  secure: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  securityDivider: {
    width: 1,
    height: 16,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.md,
  },

  /* Modal */
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  modal: {
    backgroundColor: Colors.surface,
    padding: Spacing.xl,
    paddingBottom: Spacing.xxxl,
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
  },
  modalHandle: {
    width: 40,
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.lg,
  },
  modalTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    marginBottom: Spacing.lg,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.base,
    padding: Spacing.md,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
  },
  optionIcon: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  optionEmoji: {
    fontSize: 22,
  },
  optionInfo: {
    flex: 1,
  },
  optionLabel: {
    ...Typography.bodySemiBold,
    color: Colors.textPrimary,
  },
  optionDesc: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  optionArrow: {
    ...Typography.body,
    color: Colors.textTertiary,
  },

  logout: {
    marginTop: Spacing.lg,
    backgroundColor: Colors.errorLight,
    padding: Spacing.base,
    borderRadius: BorderRadius.xl,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  logoutText: {
    color: Colors.error,
    ...Typography.bodySemiBold,
  },

  /* QR Scanner Styles */
  scannerContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  scannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.base,
    paddingTop: Platform.OS === 'android' ? Spacing.xl : Spacing.base,
  },
  scannerCloseBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerTitle: {
    ...Typography.h4,
    color: '#fff',
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  scannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scannerFrame: {
    width: 250,
    height: 250,
    position: 'relative',
  },
  scannerCorner: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderColor: Colors.primary,
  },
  scannerCornerTL: {
    top: 0,
    left: 0,
    borderLeftWidth: 4,
    borderTopWidth: 4,
    borderTopLeftRadius: 12,
  },
  scannerCornerTR: {
    top: 0,
    right: 0,
    borderRightWidth: 4,
    borderTopWidth: 4,
    borderTopRightRadius: 12,
  },
  scannerCornerBL: {
    bottom: 0,
    left: 0,
    borderLeftWidth: 4,
    borderBottomWidth: 4,
    borderBottomLeftRadius: 12,
  },
  scannerCornerBR: {
    bottom: 0,
    right: 0,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderBottomRightRadius: 12,
  },
  scannerFooter: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  scannerHint: {
    ...Typography.body,
    color: '#fff',
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  galleryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.xl,
    marginBottom: Spacing.md,
  },
  galleryBtnText: {
    ...Typography.bodySemiBold,
    color: '#fff',
  },

  /* No Camera — Gallery Only UI */
  noCameraContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  noCameraIconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: Colors.primaryMuted || '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  noCameraTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    marginBottom: 12,
    textAlign: 'center',
  },
  noCameraDesc: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
    maxWidth: 340,
  },
  noCameraBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: BorderRadius.xl,
    marginBottom: 20,
    ...Shadows.md,
  },
  noCameraBtnText: {
    ...Typography.bodySemiBold,
    color: '#fff',
    fontSize: 16,
  },
  noCameraHint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  noCameraHintText: {
    ...Typography.small,
    color: Colors.textMuted,
    marginLeft: 6,
  },

  /* Notification Modal */
  notifModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 80,
    paddingRight: 16,
  },
  notifPopover: {
    width: 360,
    maxHeight: '80%',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    ...Shadows.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  notifPopoverMobile: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    marginRight: 0,
  },
  notifPopoverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  notifPopoverTitle: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },
  notifPopoverCount: {
    ...Typography.small,
    color: Colors.textInverse,
    backgroundColor: Colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
    fontWeight: '600',
  },
  notifPopoverDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  notifPopoverScroll: {
    maxHeight: 320,
  },
  notifItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  notifItemUnread: {
    backgroundColor: Colors.primaryMuted,
  },
  notifItemIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
    marginTop: 2,
  },
  notifItemTitle: {
    ...Typography.captionMedium,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  notifItemMsg: {
    ...Typography.small,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  notifItemTime: {
    ...Typography.tiny,
    color: Colors.textMuted,
    marginTop: 4,
  },
  notifUnreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
    marginTop: 6,
    marginLeft: Spacing.sm,
  },
  notifViewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  notifViewAllText: {
    ...Typography.captionMedium,
    color: Colors.primary,
    marginRight: 4,
  },
});

