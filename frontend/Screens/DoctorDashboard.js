// Screens/DoctorDashboard.js
import React, { useContext, useEffect, useRef, useState } from 'react';
import {
    Alert,
    FlatList,
    Image, // Added Image
    Modal,
    Platform,
    SafeAreaView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View
} from 'react-native';

// Icons
import { FontAwesome5, Ionicons } from '@expo/vector-icons';

// Context
import { UserContext } from '../context/UserContext';
// Theme
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography, getGreeting } from './theme';

// QR & Sharing
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';

// Note: DoctorDashboard now uses updated blue/teal theme from theme.js


// Calendar Date Picker Modal Component
const DatePickerModal = ({ visible, onClose, onApply }) => {
    const now = new Date();
    const tzOffset = now.getTimezoneOffset() * 60000;
    const localToday = new Date(now.getTime() - tzOffset).toISOString().split('T')[0];

    const [viewYear, setViewYear] = useState(now.getFullYear());
    const [viewMonth, setViewMonth] = useState(now.getMonth());
    const [selectedDate, setSelectedDate] = useState(localToday);

    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];
    const dayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

    const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
    const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay();

    const goToPrevMonth = () => {
        if (viewMonth === 0) { setViewMonth(11); setViewYear(viewYear - 1); }
        else setViewMonth(viewMonth - 1);
    };
    const goToNextMonth = () => {
        const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
        const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
        // Block if next month is in the future
        const futureCheck = new Date(nextYear, nextMonth, 1);
        if (futureCheck > new Date(now.getFullYear(), now.getMonth(), 1)) return;
        if (viewMonth === 11) { setViewMonth(0); setViewYear(viewYear + 1); }
        else setViewMonth(viewMonth + 1);
    };

    const isNextMonthDisabled = () => {
        const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
        const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
        return new Date(nextYear, nextMonth, 1) > new Date(now.getFullYear(), now.getMonth(), 1);
    };

    const renderCalendarGrid = () => {
        const daysInMonth = getDaysInMonth(viewYear, viewMonth);
        const firstDay = getFirstDayOfMonth(viewYear, viewMonth);
        const cells = [];

        for (let i = 0; i < firstDay; i++) cells.push(<View key={`e-${i}`} style={styles.calendarCell} />);

        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const isFuture = dateStr > localToday;
            const isSelected = dateStr === selectedDate;
            const isToday = dateStr === localToday;

            cells.push(
                <TouchableOpacity
                    key={day}
                    style={[
                        styles.calendarCell,
                        isSelected && styles.calendarCellSelected,
                        isToday && !isSelected && styles.calendarCellToday,
                    ]}
                    onPress={() => !isFuture && setSelectedDate(dateStr)}
                    disabled={isFuture}
                    activeOpacity={0.7}
                >
                    <Text style={[
                        styles.calendarDayText,
                        isFuture && styles.calendarDayDisabled,
                        isSelected && styles.calendarDaySelected,
                        isToday && !isSelected && styles.calendarDayToday,
                    ]}>{day}</Text>
                </TouchableOpacity>
            );
        }
        return cells;
    };

    return (
        <Modal visible={visible} transparent animationType="fade">
            <View style={styles.modalOverlay}>
                <View style={styles.dateModalContent}>
                    <View style={styles.modalHandle} />
                    <Text style={styles.dateModalTitle}>Select Date</Text>

                    {/* Month Navigation */}
                    <View style={styles.calendarNav}>
                        <TouchableOpacity onPress={goToPrevMonth} style={styles.calendarNavBtn}>
                            <Ionicons name="chevron-back" size={22} color={Colors.primary} />
                        </TouchableOpacity>
                        <Text style={styles.calendarMonthLabel}>{monthNames[viewMonth]} {viewYear}</Text>
                        <TouchableOpacity
                            onPress={goToNextMonth}
                            style={[styles.calendarNavBtn, isNextMonthDisabled() && { opacity: 0.3 }]}
                            disabled={isNextMonthDisabled()}
                        >
                            <Ionicons name="chevron-forward" size={22} color={Colors.primary} />
                        </TouchableOpacity>
                    </View>

                    {/* Day Headers */}
                    <View style={styles.calendarRow}>
                        {dayNames.map(d => (
                            <View key={d} style={styles.calendarCell}>
                                <Text style={styles.calendarDayHeader}>{d}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Calendar Grid */}
                    <View style={styles.calendarGrid}>
                        {renderCalendarGrid()}
                    </View>

                    {/* Selected Date Display */}
                    <View style={styles.selectedDateDisplay}>
                        <Ionicons name="calendar" size={16} color={Colors.primary} />
                        <Text style={styles.selectedDateText}>{selectedDate}</Text>
                    </View>

                    <View style={styles.modalActions}>
                        <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
                            <Text style={styles.cancelText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => {
                                onApply(selectedDate, selectedDate);
                                onClose();
                            }}
                            style={styles.applyBtn}
                        >
                            <Text style={styles.applyText}>Apply Filter</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

export default function DoctorDashboard({ navigation }) {
    // User Context
    const { userEmail } = useContext(UserContext);
    const qrRef = useRef();
    const qrCardRef = useRef();

    const [showQRModal, setShowQRModal] = useState(false);
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    // Default to Today's date for filtering (Local Time)
    const [dateRange, setDateRange] = useState(() => {
        const now = new Date();
        const tzOffset = now.getTimezoneOffset() * 60000;
        const localToday = new Date(now.getTime() - tzOffset).toISOString().split('T')[0];
        return { start: localToday, end: localToday };
    });
    const [activeFilter, setActiveFilter] = useState('all');

    // Patient Data
    const [patients, setPatients] = useState([]);

    // Doctor Profile State
    const [doctorProfile, setDoctorProfile] = useState({
        FullName: 'Doctor',
        Specialization: 'General',
        ProfilePicture: null
    });

    useEffect(() => {
        fetchDoctorProfile();
        fetchPatients();

        // Auto-refresh every 15 seconds
        const intervalId = setInterval(() => {
            fetchPatients();
        }, 15000);

        const unsubscribe = navigation.addListener('focus', () => {
            fetchPatients();
        });
        return () => {
            clearInterval(intervalId);
            unsubscribe();
        };
    }, [userEmail, navigation]);

    const fetchDoctorProfile = async () => {
        try {
            const response = await fetch('https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/doctorData.json');
            const data = await response.json();
            if (data) {
                const foundKey = Object.keys(data).find(key => data[key].Email?.toLowerCase() === userEmail?.toLowerCase());
                if (foundKey) {
                    setDoctorProfile(data[foundKey]);
                }
            }
        } catch (error) {
            console.error('Failed to fetch doctor profile', error);
        }
    };

    // Fetch Patients from Firebase (Direct Fetch Pattern)
    // Fetch Patients from Firebase (Direct Fetch Pattern)
    const fetchPatients = async () => {
        try {
            const response = await fetch('https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/patientData.json');
            const pData = await response.json();

            const chatResponse = await fetch('https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats.json');
            const chatData = await chatResponse.json();

            if (chatData) {
                const mergedList = [];
                const sanitizedDoctorEmail = userEmail ? userEmail.replace(/\./g, '_') : '';

                // Helper to process sessions for a given patient email
                const processPatientSessions = (sanitizedEmail, patientProfile) => {
                    const sessions = chatData[sanitizedEmail];
                    if (!sessions || typeof sessions !== 'object') return;

                    const sessionKeys = Object.keys(sessions).filter(k => k !== '_meta' && !sessions[k].text);

                    sessionKeys.forEach(sessionId => {
                        const session = sessions[sessionId];
                        if (!session || typeof session !== 'object') return;

                        // Check if doctor has deleted/hidden this record
                        if (session._meta?.hiddenForDoctor === true) return;

                        const msgs = Object.values(session).filter(m => m && typeof m === 'object' && m.id).sort((a, b) => parseInt(a.id) - parseInt(b.id));
                        if (msgs.length === 0) return;
                        const lastMsg = msgs[msgs.length - 1];

                        const msgDoctorId = lastMsg.doctorId || session._meta?.doctorId || null;
                        const isForMe = msgDoctorId ? msgDoctorId === sanitizedDoctorEmail : true;

                        if (isForMe) {
                            const sessionTime = new Date(parseInt(sessionId));
                            const isToday = sessionTime.toDateString() === new Date().toDateString();
                            const dateStr = isToday ? 'Today' : sessionTime.toLocaleDateString();
                            const timeStr = lastMsg?.time || sessionTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                            const tzOffset = sessionTime.getTimezoneOffset() * 60000;
                            const localISODate = new Date(sessionTime.getTime() - tzOffset).toISOString().split('T')[0];

                            const metaStatus = session._meta?.status || null;

                            // Use patientProfile if available, otherwise use _meta info
                            const pName = patientProfile?.FullName || patientProfile?.Name || patientProfile?.name || session._meta?.patientName || sanitizedEmail.replace(/_/g, '.').replace(/@.*/, '') || 'Unknown';
                            const pEmail = patientProfile?.Email || session._meta?.patientEmail || sanitizedEmail.replace(/_/g, '.');

                            mergedList.push({
                                id: sanitizedEmail + '_' + sessionId,
                                name: pName,
                                email: pEmail,
                                age: (() => {
                                    if (patientProfile?.Age) return patientProfile.Age;
                                    const dob = patientProfile?.DateOfBirth || patientProfile?.dateOfBirth || patientProfile?.DOB;
                                    if (!dob) return '';
                                    const birthDate = new Date(dob);
                                    if (isNaN(birthDate.getTime())) return '';
                                    const today = new Date();
                                    let age = today.getFullYear() - birthDate.getFullYear();
                                    const m = today.getMonth() - birthDate.getMonth();
                                    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
                                    return age > 0 ? `${age} yrs` : '';
                                })(),
                                gender: patientProfile?.Gender || '',
                                bloodGroup: patientProfile?.BloodGroup || patientProfile?.bloodGroup || '',
                                phone: patientProfile?.Phone || patientProfile?.phone || patientProfile?.ContactNumber || patientProfile?.contact || '',
                                date: dateStr,
                                time: timeStr,
                                rawDate: localISODate,
                                reason: lastMsg?.text || 'No details',
                                status: metaStatus === 'Completed' ? 'Completed' : metaStatus === 'Pending' ? 'Pending' : 'Waiting',
                                priority: 'medium',
                                soap: { s: lastMsg?.text || '' },
                                vitals: session._meta?.vitals || null,
                                sessionId: sessionId,
                                patientSanitizedEmail: sanitizedEmail,
                            });
                        }
                    });
                };

                if (pData) {
                    // Primary path: iterate patientData and match with chats
                    Object.entries(pData).forEach(([pId, patientProfile]) => {
                        const email = patientProfile.Email;
                        if (email) {
                            const sanitizedEmail = email.replace(/\./g, '_');
                            processPatientSessions(sanitizedEmail, patientProfile);
                        }
                    });
                } else {
                    // Fallback: iterate chat entries directly when patientData is missing
                    Object.keys(chatData).forEach(sanitizedEmail => {
                        processPatientSessions(sanitizedEmail, null);
                    });
                }

                setPatients(mergedList);
            } else if (pData) {
                // Fallback to just patient list if no chats yet
                const list = Object.entries(pData).map(([k, v]) => ({
                    id: k,
                    name: v.Name || v.name || 'Unknown',
                    ...v,
                    status: 'New',
                    reason: 'Registered',
                    date: 'N/A'
                }));
                setPatients(list);
            }
        } catch (error) {
            console.error('Error fetching patients:', error);
        }
    };

    // Helper for Local Date
    const getLocalToday = () => {
        const now = new Date();
        const tzOffset = now.getTimezoneOffset() * 60000;
        return new Date(now.getTime() - tzOffset).toISOString().split('T')[0];
    };

    // Filter Logic - Split to calculate stats dynamically
    const filteredByDateAndSearch = patients.filter(item => {
        const name = item.name || '';
        const matchSearch = name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            item.id.includes(searchQuery);

        let matchDate = true;
        if (dateRange.start && dateRange.end) {
            matchDate = item.rawDate >= dateRange.start && item.rawDate <= dateRange.end;
        }

        return matchSearch && matchDate;
    });

    // Dynamic Stats based on CURRENT filter (Search + Date)
    const stats = {
        total: filteredByDateAndSearch.length,
        waiting: filteredByDateAndSearch.filter(p => p.status === 'Waiting').length,
        completed: filteredByDateAndSearch.filter(p => p.status === 'Completed').length,
    };

    // Final List based on Active Status Filter
    const filteredPatients = filteredByDateAndSearch.filter(item => {
        if (activeFilter === 'waiting') return item.status === 'Waiting';
        if (activeFilter === 'completed') return item.status === 'Completed';
        return true;
    });

    const handleMarkComplete = async (id) => {
        // Update local state
        const updatedList = patients.map(p =>
            p.id === id ? { ...p, status: 'Completed' } : p
        );
        setPatients(updatedList);

        // Also save status to _meta in Firebase
        const patient = patients.find(p => p.id === id);
        if (patient?.patientSanitizedEmail && patient?.sessionId) {
            try {
                await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${patient.patientSanitizedEmail}/${patient.sessionId}/_meta/status.json`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify('Completed')
                });
            } catch (e) {
                console.error('Failed to save completed status:', e);
            }
        }
    };



    // Capture QR card as image and share (for printing)
    const handlePrintQR = async () => {
        try {
            const uri = await qrCardRef.current.capture();
            if (await Sharing.isAvailableAsync()) {
                // Removing mimeType to let OS infer from extension, generic dialog title
                await Sharing.shareAsync(uri, { dialogTitle: 'Share QR Code' });
            } else {
                alert('Sharing is not available on this device.');
            }
        } catch (error) {
            alert(`Print Error: ${error.message}`);
            console.error('Print/Share Error:', error);
        }
    };

    // Cross-platform alert helper
    const showAlert = (title, message) => {
        if (Platform.OS === 'web') {
            window.alert(`${title}\n\n${message}`);
        } else {
            Alert.alert(title, message);
        }
    };

    // Capture QR card as image and save/download
    const handleDownloadQR = async () => {
        try {
            if (Platform.OS === 'web') {
                // Web: Draw QR + Doctor info on a canvas with white background
                if (!qrRef.current) {
                    showAlert('Error', 'QR code not ready. Please wait and try again.');
                    return;
                }
                qrRef.current.toDataURL((base64Data) => {
                    try {
                        const qrImage = new window.Image();
                        qrImage.onload = () => {
                            const padding = 40;
                            const qrSize = 300;
                            const canvasWidth = qrSize + padding * 2;
                            const nameText = doctorProfile.FullName || 'Doctor';
                            const specText = doctorProfile.Specialization || 'General';

                            const canvas = document.createElement('canvas');
                            canvas.width = canvasWidth;
                            canvas.height = qrSize + padding * 2 + 80; // extra space for text
                            const ctx = canvas.getContext('2d');

                            // White background
                            ctx.fillStyle = '#FFFFFF';
                            ctx.fillRect(0, 0, canvas.width, canvas.height);

                            // Draw QR code centered
                            ctx.drawImage(qrImage, padding, padding, qrSize, qrSize);

                            // Doctor Name
                            ctx.fillStyle = '#1a1a2e';
                            ctx.font = 'bold 22px Arial, sans-serif';
                            ctx.textAlign = 'center';
                            ctx.fillText(nameText, canvas.width / 2, qrSize + padding + 35);

                            // Specialization
                            ctx.fillStyle = '#6b7280';
                            ctx.font = '16px Arial, sans-serif';
                            ctx.fillText(specText, canvas.width / 2, qrSize + padding + 60);

                            // Download
                            canvas.toBlob((blob) => {
                                const blobUrl = URL.createObjectURL(blob);
                                const link = document.createElement('a');
                                link.href = blobUrl;
                                link.download = `QRCode_${nameText.replace(/\s+/g, '_')}.png`;
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                                URL.revokeObjectURL(blobUrl);
                                showAlert('✅ Success', 'QR Code downloaded successfully!');
                            }, 'image/png');
                        };
                        qrImage.src = `data:image/png;base64,${base64Data}`;
                    } catch (innerErr) {
                        showAlert('Error', 'Failed to process QR image.');
                        console.error('Inner download error:', innerErr);
                    }
                });
            } else {
                // Mobile: Save to gallery using ViewShot
                const { status } = await MediaLibrary.requestPermissionsAsync();
                if (status !== 'granted') {
                    showAlert('Permission Required', 'Please grant permission to save images to your gallery.');
                    return;
                }
                const uri = await qrCardRef.current.capture();
                const asset = await MediaLibrary.createAssetAsync(uri);
                if (asset) {
                    showAlert('✅ Success', 'QR Code saved to your gallery successfully!');
                } else {
                    showAlert('Error', 'Could not save image to gallery.');
                }
            }
        } catch (e) {
            showAlert('Error', 'Failed to save QR code. Please try again.');
            console.error('Download Error:', e);
        }
    };



    const getPriorityColor = (priority) => {
        switch (priority) {
            case 'urgent': return Colors.error;
            case 'high': return Colors.warning;
            case 'medium': return Colors.info;
            default: return Colors.success;
        }
    };

    const handleDeletePatientRecord = (item) => {
        const doDelete = async () => {
            try {
                if (item.patientSanitizedEmail && item.sessionId) {
                    await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${item.patientSanitizedEmail}/${item.sessionId}/_meta/hiddenForDoctor.json`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(true)
                    });
                    setPatients(prev => prev.filter(p => p.id !== item.id));
                    showAlert('Removed', `Record for ${item.name} has been removed from your dashboard.`);
                } else {
                    showAlert('Error', 'Missing patient session information.');
                }
            } catch (error) {
                showAlert('Error', 'Failed to remove record.');
            }
        };

        if (Platform.OS === 'web') {
            if (window.confirm(`Delete Record?\n\nAre you sure you want to delete ${item.name}'s record? This cannot be undone.`)) {
                doDelete();
            }
        } else {
            Alert.alert(
                'Delete Record',
                `Are you sure you want to delete ${item.name}'s record? This cannot be undone.`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: doDelete }
                ]
            );
        }
    };

    const renderPatient = ({ item }) => (
        <TouchableOpacity
            style={[styles.patientCard, item.status === 'Completed' && styles.completedCard]}
            onPress={() => navigation.navigate('detail', {
                patient: item,
                onComplete: () => handleMarkComplete(item.id)
            })}
            activeOpacity={0.8}
        >
            <View style={[styles.cardContent, item.status === 'Completed' && { opacity: 0.5 }]}>
                {/* Priority Indicator */}
                <View style={[styles.priorityBar, { backgroundColor: getPriorityColor(item.priority) }]} />

                <View style={styles.cardMain}>
                    <View style={styles.cardLeft}>
                        <View style={[styles.avatar, item.status === 'Completed' && styles.completedAvatar]}>
                            {item.status === 'Completed' ? (
                                <Text style={styles.checkmark}>✓</Text>
                            ) : (
                                <Text style={styles.avatarText}>{(item.name || '?').charAt(0)}</Text>
                            )}
                        </View>
                        <View style={styles.patientInfo}>
                            <Text style={[styles.pName, item.status === 'Completed' && styles.completedText]}>
                                {item.name || 'Unknown Patient'}
                            </Text>
                            <Text style={styles.pReason} numberOfLines={1}>{item.reason}</Text>
                            <View style={styles.timeRow}>
                                <Ionicons name="calendar-outline" size={12} color={Colors.textMuted} style={{ marginRight: 4 }} />
                                <Text style={styles.pTime}>{item.date}</Text>
                                <Text style={styles.pTimeDivider}>•</Text>
                                <Ionicons name="time-outline" size={12} color={Colors.textMuted} style={{ marginRight: 4 }} />
                                <Text style={styles.pTime}>{item.time}</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.cardRight}>
                        <View style={[
                            styles.statusBadge,
                            item.status === 'Completed' ? styles.statusCompleted
                                : item.status === 'Pending' ? styles.statusPending
                                    : styles.statusWaiting
                        ]}>
                            <Text style={[
                                styles.statusText,
                                {
                                    color: item.status === 'Completed' ? Colors.success
                                        : item.status === 'Pending' ? Colors.info || '#3b82f6'
                                            : Colors.warning
                                }
                            ]}>
                                {item.status}
                            </Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
                            <Text style={styles.viewDetails}>View Details →</Text>
                            <TouchableOpacity
                                onPress={(e) => { e.stopPropagation(); handleDeletePatientRecord(item); }}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                                <Ionicons name="trash-outline" size={16} color={Colors.error} />
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </View>
        </TouchableOpacity>
    );

    const FilterPill = ({ label, value, count }) => (
        <TouchableOpacity
            style={[styles.filterPill, activeFilter === value && styles.filterPillActive]}
            onPress={() => setActiveFilter(value)}
        >
            <Text style={[styles.filterPillText, activeFilter === value && styles.filterPillTextActive]}>
                {label}
            </Text>
            {count !== undefined && (
                <View style={[styles.filterCount, activeFilter === value && styles.filterCountActive]}>
                    <Text style={[styles.filterCountText, activeFilter === value && styles.filterCountTextActive]}>
                        {count}
                    </Text>
                </View>
            )}
        </TouchableOpacity>
    );

    return (
        <ScreenWrapper fullWidth noPadding>
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="dark-content" backgroundColor={Colors.surface} />

                {/* Top Bar */}
                <View style={styles.topBar}>
                    <View>
                        <Text style={styles.greeting}>{getGreeting()}, Doctor <FontAwesome5 name="user-md" size={14} color={Colors.textSecondary} /></Text>
                        <Text style={styles.appName}>MedAssist Dashboard</Text>
                    </View>
                    <TouchableOpacity style={styles.qrButton} onPress={() => setShowQRModal(true)}>
                        <Ionicons name="qr-code" size={18} color="#fff" style={{ marginRight: Spacing.xs }} />
                        <Text style={styles.qrText}>My QR</Text>
                    </TouchableOpacity>
                </View>

                {/* Stats Cards */}
                <View style={styles.statsContainer}>
                    <View style={[styles.statCard, { backgroundColor: Colors.primaryMuted }]}>
                        <Text style={styles.statValue}>{stats.total}</Text>
                        <Text style={styles.statLabel}>Total Patients</Text>
                    </View>
                    <View style={[styles.statCard, { backgroundColor: Colors.warningLight }]}>
                        <Text style={styles.statValue}>{stats.waiting}</Text>
                        <Text style={styles.statLabel}>Waiting</Text>
                    </View>
                    <View style={[styles.statCard, { backgroundColor: Colors.successLight }]}>
                        <Text style={styles.statValue}>{stats.completed}</Text>
                        <Text style={styles.statLabel}>Completed</Text>
                    </View>
                </View>

                {/* Search & Filter */}
                <View style={styles.filterSection}>
                    <View style={styles.searchBar}>
                        <Ionicons name="search" size={18} color={Colors.textMuted} style={{ marginRight: Spacing.sm }} />
                        <TextInput
                            style={styles.searchInput}
                            placeholder="Search patient name or ID..."
                            placeholderTextColor={Colors.inputPlaceholder}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />
                        {searchQuery.length > 0 && (
                            <TouchableOpacity onPress={() => setSearchQuery('')}>
                                <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
                            </TouchableOpacity>
                        )}
                    </View>

                    <View style={styles.filterRow}>
                        <View style={styles.filterPills}>
                            <FilterPill label="All" value="all" count={stats.total} />
                            <FilterPill label="Waiting" value="waiting" count={stats.waiting} />
                            <FilterPill label="Completed" value="completed" count={stats.completed} />
                        </View>

                        <TouchableOpacity style={styles.dateFilterBtn} onPress={() => setShowDatePicker(true)}>
                            <Ionicons name="calendar" size={20} color={Colors.primary} />
                            {dateRange.start && (
                                <TouchableOpacity onPress={() => {
                                    const today = getLocalToday();
                                    setDateRange({ start: today, end: today });
                                }}>
                                    <Ionicons name="close" size={16} color={Colors.error} style={{ marginLeft: Spacing.xs }} />
                                </TouchableOpacity>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Patient List */}
                <View style={styles.content}>
                    <FlatList
                        data={filteredPatients}
                        renderItem={renderPatient}
                        keyExtractor={item => item.id}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={
                            <View style={styles.emptyState}>
                                <Ionicons name="clipboard-outline" size={48} color={Colors.textMuted} style={{ marginBottom: Spacing.base }} />
                                <Text style={styles.emptyTitle}>No patients found</Text>
                                <Text style={styles.emptyText}>Try adjusting your search or filters</Text>
                            </View>
                        }
                    />
                </View>


                <TouchableOpacity
                    style={styles.bottomBar}
                    activeOpacity={0.9}
                    onPress={() => setShowProfileMenu(true)}
                >
                    <View style={styles.bottomProfileLeft}>
                        <View style={[styles.bottomAvatar, doctorProfile.ProfilePicture && { backgroundColor: 'transparent' }]}>
                            {doctorProfile.ProfilePicture ? (
                                <Image
                                    source={{ uri: doctorProfile.ProfilePicture }}
                                    style={{ width: 40, height: 40, borderRadius: 20 }}
                                />
                            ) : (
                                <Text style={styles.bottomAvatarText}>
                                    {doctorProfile.FullName ? doctorProfile.FullName.charAt(0).toUpperCase() : 'D'}
                                </Text>
                            )}
                            <View style={styles.onlineDot} />
                        </View>
                        <View>
                            <Text style={styles.bottomName}>{doctorProfile.FullName}</Text>
                            <Text style={styles.bottomStatus}>{doctorProfile.Specialization || 'General'} • Online</Text>
                        </View>
                    </View>
                    <View style={styles.menuIconContainer}>
                        <Ionicons name="ellipsis-vertical" size={20} color={Colors.textMuted} />
                    </View>
                </TouchableOpacity>

                {/* Modals */}
                <DatePickerModal
                    visible={showDatePicker}
                    onClose={() => setShowDatePicker(false)}
                    onApply={(start, end) => setDateRange({ start, end })}
                />

                {/* Profile Menu */}
                <Modal visible={showProfileMenu} transparent animationType="slide">
                    <TouchableWithoutFeedback onPress={() => setShowProfileMenu(false)}>
                        <View style={styles.menuOverlay}>
                            <TouchableWithoutFeedback>
                                <View style={styles.menuSheet}>
                                    <View style={styles.modalHandle} />

                                    {/* Doctor Profile Header */}
                                    <View style={styles.profileHeader}>
                                        <View style={[styles.profileAvatarLarge, doctorProfile.ProfilePicture && { backgroundColor: 'transparent', padding: 0 }]}>
                                            {doctorProfile.ProfilePicture ? (
                                                <Image
                                                    source={{ uri: doctorProfile.ProfilePicture }}
                                                    style={{ width: 80, height: 80, borderRadius: 40 }}
                                                />
                                            ) : (
                                                <FontAwesome5 name="user-md" size={28} color="#fff" />
                                            )}
                                        </View>
                                        <View style={styles.profileInfo}>
                                            <Text style={styles.profileName}>{doctorProfile.FullName}</Text>
                                            <Text style={styles.profileSpecialty}>{doctorProfile.Specialization}</Text>
                                            {/* <View style={styles.profileBadge}> */}
                                            {/* <Ionicons name="shield-checkmark" size={12} color={Colors.success} /> */}
                                            {/* <Text style={styles.profileBadgeText}>Verified Doctor</Text> */}
                                            {/* </View> */}
                                        </View>
                                    </View>

                                    <View style={styles.menuDivider} />

                                    {/* Menu Options - List Style */}
                                    <View style={styles.menuList}>




                                        <TouchableOpacity style={styles.menuListItem} onPress={() => { setShowProfileMenu(false); navigation.navigate('Profile'); }}>
                                            <View style={[styles.menuListIcon, { backgroundColor: Colors.primaryMuted }]}>
                                                <Ionicons name="person-circle" size={20} color={Colors.primary} />
                                            </View>
                                            <View style={styles.menuListContent}>
                                                <Text style={styles.menuListTitle}>Update Profile</Text>
                                                <Text style={styles.menuListSubtitle}>Edit your professional details</Text>
                                            </View>
                                            <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                                        </TouchableOpacity>
                                    </View>

                                    <View style={styles.menuDivider} />

                                    <TouchableOpacity style={styles.logoutBtn} onPress={() => {
                                        setShowProfileMenu(false);
                                        navigation.navigate('login');
                                    }}>
                                        <Ionicons name="log-out-outline" size={20} color={Colors.error} style={{ marginRight: Spacing.sm }} />
                                        <Text style={styles.logoutText}>Log Out</Text>
                                    </TouchableOpacity>
                                </View>
                            </TouchableWithoutFeedback>
                        </View>
                    </TouchableWithoutFeedback>
                </Modal>

                {/* QR Modal */}
                <Modal visible={showQRModal} transparent animationType="fade">
                    <View style={styles.modalOverlay}>
                        <View style={styles.qrModalContent}>
                            <View style={styles.qrModalHeader}>
                                <Text style={styles.qrModalTitle}>Your QR Code</Text>
                                <TouchableOpacity onPress={() => setShowQRModal(false)} style={styles.closeBtn}>
                                    <Text style={styles.closeX}>✕</Text>
                                </TouchableOpacity>
                            </View>

                            <Text style={styles.qrModalSub}>Patients can scan this to start a consultation</Text>

                            <ViewShot ref={qrCardRef} options={{ format: 'png', quality: 1 }} style={styles.qrCaptureArea}>
                                <View style={styles.qrBox}>
                                    <QRCode
                                        value={JSON.stringify({
                                            doctorId: userEmail ? userEmail.replace(/\./g, '_') : 'unknown',
                                            doctorEmail: userEmail || '',
                                            name: doctorProfile.FullName || 'Doctor',
                                            specialization: doctorProfile.Specialization || 'General'
                                        })}
                                        size={160}
                                        getRef={(c) => (qrRef.current = c)}
                                    />
                                </View>

                                <View style={styles.doctorInfo}>
                                    <Text style={styles.doctorName}>{doctorProfile.FullName}</Text>
                                    <Text style={styles.doctorId}>{doctorProfile.Specialization}</Text>
                                </View>
                            </ViewShot>

                            <View style={styles.qrActions}>

                                <TouchableOpacity style={styles.actionBtn} onPress={handleDownloadQR}>
                                    <Ionicons name="download" size={24} color={Colors.primary} />
                                    <Text style={styles.actionText}>Download</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            </SafeAreaView>
        </ScreenWrapper>
    );
}


const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background,
    },

    /* Top Bar */
    topBar: {
        backgroundColor: Colors.surface,
        padding: Spacing.lg,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: Platform.OS === 'android' ? Spacing.xxxl : Spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
        ...Shadows.sm,
    },
    greeting: {
        ...Typography.small,
        color: Colors.textSecondary,
        marginBottom: 2,
    },
    appName: {
        ...Typography.h3,
        color: Colors.textPrimary,
    },
    qrButton: {
        flexDirection: 'row',
        backgroundColor: Colors.primary,
        padding: Spacing.sm,
        paddingHorizontal: Spacing.base,
        borderRadius: BorderRadius.round,
        alignItems: 'center',
    },
    qrIcon: {
        marginRight: Spacing.xs,
        fontSize: 16,
    },
    qrText: {
        color: '#fff',
        ...Typography.smallMedium,
    },

    /* Stats */
    statsContainer: {
        flexDirection: 'row',
        padding: Spacing.base,
        gap: Spacing.sm,
        backgroundColor: Colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    statCard: {
        flex: 1,
        padding: Spacing.md,
        borderRadius: BorderRadius.md,
        alignItems: 'center',
    },
    statValue: {
        ...Typography.h2,
        color: Colors.textPrimary,
    },
    statLabel: {
        ...Typography.tiny,
        color: Colors.textSecondary,
        marginTop: 2,
    },

    /* Filter Section */
    filterSection: {
        padding: Spacing.base,
        backgroundColor: Colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
    },
    searchBar: {
        flexDirection: 'row',
        backgroundColor: Colors.surfaceLight,
        borderRadius: BorderRadius.lg,
        paddingHorizontal: Spacing.base,
        alignItems: 'center',
        height: 48,
        marginBottom: Spacing.md,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    searchIcon: {
        fontSize: 16,
        marginRight: Spacing.sm,
    },
    searchInput: {
        flex: 1,
        color: Colors.textPrimary,
        ...Typography.body,
    },
    clearSearch: {
        color: Colors.textMuted,
        fontSize: 16,
        padding: Spacing.xs,
    },
    filterRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    filterPills: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
    filterPill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: Spacing.sm,
        paddingHorizontal: Spacing.md,
        borderRadius: BorderRadius.round,
        backgroundColor: Colors.surfaceLight,
    },
    filterPillActive: {
        backgroundColor: Colors.primaryMuted,
    },
    filterPillText: {
        ...Typography.small,
        color: Colors.textSecondary,
    },
    filterPillTextActive: {
        color: Colors.primary,
        fontWeight: '600',
    },
    filterCount: {
        marginLeft: Spacing.xs,
        backgroundColor: Colors.border,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 10,
    },
    filterCountActive: {
        backgroundColor: Colors.primary,
    },
    filterCountText: {
        ...Typography.tiny,
        color: Colors.textSecondary,
    },
    filterCountTextActive: {
        color: '#fff',
    },
    dateFilterBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.surfaceLight,
        padding: Spacing.sm,
        borderRadius: BorderRadius.md,
    },
    dateFilterIcon: {
        fontSize: 18,
    },
    clearFilter: {
        color: Colors.error,
        fontWeight: '600',
        marginLeft: Spacing.sm,
    },

    /* Content */
    content: {
        flex: 1,
        padding: Spacing.base,
    },
    listContent: {
        paddingBottom: 100,
    },

    /* Patient Card */
    patientCard: {
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.lg,
        marginBottom: Spacing.md,
        overflow: 'hidden',
        ...Shadows.sm,
    },
    completedCard: {
        opacity: 0.7,
    },
    cardContent: {
        flexDirection: 'row',
    },
    priorityBar: {
        width: 4,
    },
    cardMain: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: Spacing.base,
    },
    cardLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: Colors.primaryMuted,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: Spacing.md,
    },
    completedAvatar: {
        backgroundColor: Colors.successLight,
    },
    avatarText: {
        ...Typography.bodySemiBold,
        color: Colors.primary,
    },
    checkmark: {
        ...Typography.bodySemiBold,
        color: Colors.success,
    },
    patientInfo: {
        flex: 1,
    },
    pName: {
        ...Typography.bodySemiBold,
        color: Colors.textPrimary,
    },
    completedText: {
        textDecorationLine: 'line-through',
        color: Colors.textMuted,
    },
    pReason: {
        ...Typography.caption,
        color: Colors.textSecondary,
        marginTop: 2,
    },
    timeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: Spacing.xs,
    },
    pTime: {
        ...Typography.small,
        color: Colors.textMuted,
    },
    pTimeDivider: {
        color: Colors.textMuted,
        marginHorizontal: Spacing.xs,
    },
    cardRight: {
        alignItems: 'flex-end',
    },
    statusBadge: {
        paddingVertical: Spacing.xs,
        paddingHorizontal: Spacing.sm,
        borderRadius: BorderRadius.round,
    },
    statusWaiting: {
        backgroundColor: Colors.warningLight,
    },
    statusPending: {
        backgroundColor: Colors.infoLight || '#dbeafe',
    },
    statusCompleted: {
        backgroundColor: Colors.successLight,
    },
    statusText: {
        ...Typography.tiny,
        fontWeight: '600',
    },
    viewDetails: {
        ...Typography.tiny,
        color: Colors.primary,
        marginTop: Spacing.xs,
    },

    /* Empty State */
    emptyState: {
        alignItems: 'center',
        marginTop: 60,
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: Spacing.base,
    },
    emptyTitle: {
        ...Typography.h4,
        color: Colors.textPrimary,
        marginBottom: Spacing.xs,
    },
    emptyText: {
        ...Typography.caption,
        color: Colors.textMuted,
    },

    /* Bottom Bar */
    bottomBar: {
        position: 'absolute',
        bottom: 0,
        width: '100%',
        backgroundColor: Colors.surface,
        padding: Spacing.base,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: Colors.border,
        ...Shadows.sm,
    },
    bottomProfileLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    bottomAvatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: Spacing.md,
    },
    bottomAvatarText: {
        color: '#fff',
        ...Typography.bodySemiBold,
    },
    onlineDot: {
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
    bottomName: {
        ...Typography.bodySemiBold,
        color: Colors.textPrimary,
    },
    bottomStatus: {
        ...Typography.small,
        color: Colors.textSecondary,
    },
    menuIconContainer: {
        padding: Spacing.sm,
    },
    menuDots: {
        fontSize: 24,
        color: Colors.textMuted,
    },

    /* Modals */
    modalOverlay: {
        flex: 1,
        backgroundColor: Colors.overlay,
        justifyContent: 'center',
        alignItems: 'center',
    },
    menuOverlay: {
        flex: 1,
        backgroundColor: Colors.overlay,
        justifyContent: 'flex-end',
    },
    modalHandle: {
        width: 40,
        height: 4,
        backgroundColor: Colors.border,
        borderRadius: 2,
        alignSelf: 'center',
        marginBottom: Spacing.lg,
    },

    /* Date Modal */
    dateModalContent: {
        backgroundColor: Colors.surface,
        padding: Spacing.xl,
        borderRadius: BorderRadius.xxl,
        width: '90%',
        maxWidth: 400,
    },
    dateModalTitle: {
        ...Typography.h4,
        color: Colors.textPrimary,
        textAlign: 'center',
        marginBottom: Spacing.lg,
    },
    dateInputRow: {
        flexDirection: 'row',
        gap: Spacing.md,
        marginBottom: Spacing.lg,
    },
    dateInputGroup: {
        flex: 1,
    },
    inputLabel: {
        ...Typography.label,
        color: Colors.textSecondary,
        marginBottom: Spacing.sm,
    },
    dateInput: {
        backgroundColor: Colors.surfaceLight,
        borderRadius: BorderRadius.md,
        padding: Spacing.md,
        color: Colors.textPrimary,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    modalActions: {
        flexDirection: 'row',
        gap: Spacing.md,
    },
    cancelBtn: {
        flex: 1,
        padding: Spacing.base,
        borderRadius: BorderRadius.xl,
        backgroundColor: Colors.surfaceLight,
        alignItems: 'center',
    },
    cancelText: {
        color: Colors.textSecondary,
        ...Typography.bodySemiBold,
    },
    applyBtn: {
        flex: 1,
        padding: Spacing.base,
        borderRadius: BorderRadius.xl,
        backgroundColor: Colors.primary,
        alignItems: 'center',
    },
    applyText: {
        color: '#fff',
        ...Typography.bodySemiBold,
    },

    /* Calendar Styles */
    calendarNav: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: Spacing.md,
        paddingHorizontal: Spacing.xs,
    },
    calendarNavBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.surfaceLight,
        alignItems: 'center',
        justifyContent: 'center',
    },
    calendarMonthLabel: {
        ...Typography.bodyMedium,
        color: Colors.textPrimary,
        fontWeight: '600',
    },
    calendarRow: {
        flexDirection: 'row',
        marginBottom: Spacing.xs,
    },
    calendarGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginBottom: Spacing.md,
    },
    calendarCell: {
        width: '14.28%',
        aspectRatio: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    calendarCellSelected: {
        backgroundColor: Colors.primary,
        borderRadius: 20,
    },
    calendarCellToday: {
        borderWidth: 1.5,
        borderColor: Colors.primary,
        borderRadius: 20,
    },
    calendarDayHeader: {
        ...Typography.small,
        color: Colors.textMuted,
        fontWeight: '600',
    },
    calendarDayText: {
        ...Typography.body,
        color: Colors.textPrimary,
    },
    calendarDaySelected: {
        color: '#fff',
        fontWeight: '700',
    },
    calendarDayToday: {
        color: Colors.primary,
        fontWeight: '700',
    },
    calendarDayDisabled: {
        color: Colors.border,
    },
    selectedDateDisplay: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.primaryMuted,
        paddingVertical: Spacing.sm,
        paddingHorizontal: Spacing.md,
        borderRadius: BorderRadius.md,
        alignSelf: 'center',
        marginBottom: Spacing.lg,
    },
    selectedDateText: {
        ...Typography.bodySemiBold,
        color: Colors.primary,
    },

    /* Menu Sheet */
    menuSheet: {
        backgroundColor: Colors.surface,
        padding: Spacing.xl,
        paddingBottom: Spacing.xxxl,
        borderTopLeftRadius: BorderRadius.xxl,
        borderTopRightRadius: BorderRadius.xxl,
    },
    /* Profile Header */
    profileHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: Spacing.lg,
    },
    profileAvatarLarge: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: Spacing.base,
        ...Shadows.colored(Colors.primary),
    },
    profileInfo: {
        flex: 1,
    },
    profileName: {
        ...Typography.h4,
        color: Colors.textPrimary,
    },
    profileSpecialty: {
        ...Typography.caption,
        color: Colors.textSecondary,
        marginTop: 2,
    },
    profileBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: Spacing.xs,
        backgroundColor: Colors.successLight,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 4,
        borderRadius: BorderRadius.round,
        alignSelf: 'flex-start',
    },
    profileBadgeText: {
        ...Typography.tiny,
        color: Colors.success,
        marginLeft: 4,
        fontWeight: '600',
    },
    menuDivider: {
        height: 1,
        backgroundColor: Colors.border,
        marginVertical: Spacing.md,
    },
    /* Menu List */
    menuList: {
        marginBottom: Spacing.sm,
    },
    menuListItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: Spacing.md,
        paddingHorizontal: Spacing.sm,
        backgroundColor: Colors.surfaceLight,
        borderRadius: BorderRadius.lg,
        marginBottom: Spacing.sm,
    },
    menuListIcon: {
        width: 44,
        height: 44,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: Spacing.base,
    },
    menuListContent: {
        flex: 1,
    },
    menuListTitle: {
        ...Typography.bodySemiBold,
        color: Colors.textPrimary,
    },
    menuListSubtitle: {
        ...Typography.small,
        color: Colors.textMuted,
        marginTop: 2,
    },
    logoutBtn: {
        backgroundColor: Colors.errorLight,
        padding: Spacing.base,
        borderRadius: BorderRadius.xl,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    logoutText: {
        color: Colors.error,
        ...Typography.bodySemiBold,
    },

    /* QR Modal */
    qrModalContent: {
        backgroundColor: Colors.surface,
        padding: Spacing.xl,
        borderRadius: BorderRadius.xxl,
        width: '90%',
        maxWidth: 400,
        alignItems: 'center',
    },
    qrModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        marginBottom: Spacing.sm,
    },
    qrModalTitle: {
        ...Typography.h4,
        color: Colors.textPrimary,
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.surfaceLight,
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeX: {
        fontSize: 16,
        color: Colors.textSecondary,
    },
    qrModalSub: {
        ...Typography.caption,
        color: Colors.textSecondary,
        textAlign: 'center',
        marginBottom: Spacing.lg,
    },
    qrCaptureArea: {
        backgroundColor: '#fff',
        padding: Spacing.xl,
        borderRadius: BorderRadius.lg,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: Spacing.lg,
    },
    qrBox: {
        width: 180,
        height: 180,
        backgroundColor: Colors.primaryMuted,
        borderRadius: BorderRadius.lg,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: Spacing.lg,
    },
    qrBoxIcon: {
        fontSize: 64,
    },
    doctorInfo: {
        alignItems: 'center',
        marginBottom: Spacing.lg,
    },
    doctorName: {
        ...Typography.h4,
        color: Colors.textPrimary,
    },
    doctorId: {
        ...Typography.caption,
        color: Colors.textSecondary,
        marginTop: Spacing.xs,
    },
    qrActions: {
        flexDirection: 'row',
        gap: Spacing.lg,
    },
    actionBtn: {
        alignItems: 'center',
        backgroundColor: Colors.surfaceLight,
        padding: Spacing.md,
        borderRadius: BorderRadius.md,
        minWidth: 80,
    },
    actionIcon: {
        fontSize: 24,
        marginBottom: Spacing.xs,
    },
    actionText: {
        ...Typography.small,
        color: Colors.textSecondary,
    },
});