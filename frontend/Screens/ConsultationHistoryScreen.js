import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useContext, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Platform,
    SafeAreaView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View
} from 'react-native';
import { UserContext } from '../context/UserContext';
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

export default function ConsultationHistoryScreen({ navigation }) {
    const { userEmail } = useContext(UserContext);
    const [loading, setLoading] = useState(true);
    const [sessions, setSessions] = useState([]);
    const { width } = useWindowDimensions();
    const isWeb = Platform.OS === 'web';
    const isWide = width > 768;

    useEffect(() => {
        fetchHistory();
        const unsubscribe = navigation.addListener('focus', () => {
            fetchHistory();
        });
        return unsubscribe;
    }, [userEmail, navigation]);

    const fetchHistory = async () => {
        try {
            const sanitizedEmail = userEmail ? userEmail.replace(/\./g, '_') : 'guest';
            const response = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/chats/${sanitizedEmail}.json`);
            const data = await response.json();

            if (data) {
                const list = [];
                Object.entries(data).forEach(([key, val]) => {
                    if (val.text && val.sender) return; // Legacy
                    const meta = val._meta || {};
                    const sessionEntries = Object.entries(val).filter(([k]) => k !== '_meta');
                    const sessionMsgs = sessionEntries.map(([, v]) => v).sort((a, b) => parseInt(a.id) - parseInt(b.id));
                    if (sessionMsgs.length > 0) {
                        const lastMsg = sessionMsgs[sessionMsgs.length - 1];
                        const dateObj = new Date(parseInt(key) || Date.now());
                        const dateStr = dateObj.toLocaleDateString();
                        const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        list.push({
                            id: key,
                            date: dateStr,
                            time: timeStr,
                            doctor: meta.doctorName || 'MedAssist AI',
                            preview: lastMsg.text,
                            messages: sessionMsgs,
                            sessionId: key,
                            vitals: meta.vitals || null,
                            status: meta.status || 'Completed',
                        });
                    }
                });

                setSessions(list.reverse());
            }
            setLoading(false);
        } catch (error) {
            console.error('History Fetch Error:', error);
            setLoading(false);
        }
    };

    const VitalsChips = ({ vitals }) => {
        if (!vitals) return null;
        const chips = [
            vitals.bloodPressure && { label: 'BP', value: vitals.bloodPressure, unit: 'mmHg' },
            vitals.heartRate && { label: 'HR', value: vitals.heartRate, unit: 'bpm' },
            vitals.temperature && { label: 'Temp', value: vitals.temperature, unit: '°F' },
            vitals.bodyWeight && { label: 'Weight', value: vitals.bodyWeight, unit: 'kg' },

        ].filter(Boolean);
        if (chips.length === 0) return null;
        return (
            <View style={styles.vitalsRow}>
                {chips.map((c, i) => (
                    <View key={i} style={styles.vitalChip}>
                        <Text style={styles.chipLabel}>{c.label}</Text>
                        <Text style={styles.chipValue}>{c.value}</Text>
                    </View>
                ))}
            </View>
        );
    };

    const getStatusColor = (status) => {
        if (status === 'Completed') return Colors.success;
        if (status === 'Waiting') return Colors.warning;
        return Colors.info || '#3b82f6';
    };

    const renderItem = ({ item }) => (
        <TouchableOpacity
            style={[styles.card, isWide && styles.cardWide]}
            onPress={() => navigation.navigate('Report', {
                sessionDate: item.date,
                doctorName: item.doctor,
                messages: item.messages,
                sessionId: item.sessionId,
                historyVitals: item.vitals,
                patientEmail: userEmail ? userEmail.replace(/\./g, '_') : null
            })}
        >
            <View style={styles.iconContainer}>
                <MaterialCommunityIcons name="stethoscope" size={24} color={Colors.primary} />
            </View>
            <View style={styles.info}>
                <View style={styles.headerRow}>
                    <Text style={styles.docName}>{item.doctor}</Text>
                    <Text style={styles.date}>{item.date} • {item.time}</Text>
                </View>
                <Text style={styles.preview} numberOfLines={1}>
                    {item.preview}
                </Text>
                <VitalsChips vitals={item.vitals} />
                <View style={styles.statusRow}>
                    <View style={[styles.statusDot, { backgroundColor: getStatusColor(item.status) }]} />
                    <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>{item.status}</Text>
                </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.textTertiary} />
        </TouchableOpacity>
    );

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
                        <Text style={styles.headerTitle}>Consultation History</Text>
                        <View style={{ width: 40 }} />
                    </View>
                </View>

                {loading ? (
                    <View style={styles.center}>
                        <ActivityIndicator size="large" color={Colors.primary} />
                    </View>
                ) : (
                    <FlatList
                        data={sessions}
                        renderItem={renderItem}
                        keyExtractor={item => item.id}
                        contentContainerStyle={[styles.list, isWide && styles.listWide]}
                        ListEmptyComponent={
                            <View style={styles.emptyContainer}>
                                <Ionicons name="document-text-outline" size={48} color={Colors.textMuted} />
                                <Text style={styles.emptyText}>No consultations yet</Text>
                            </View>
                        }
                    />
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
    headerTitle: {
        ...Typography.h4,
        color: Colors.textPrimary,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },

    /* List */
    list: {
        padding: Spacing.lg,
    },
    listWide: {
        maxWidth: 900,
        alignSelf: 'center',
        width: '100%',
        paddingHorizontal: Spacing.xl,
    },

    /* Card */
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: Spacing.md,
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.lg,
        marginBottom: Spacing.md,
        ...Shadows.sm,
    },
    cardWide: {
        padding: Spacing.lg,
    },
    iconContainer: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: Colors.primaryLight,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: Spacing.md,
    },
    info: {
        flex: 1,
        marginRight: Spacing.sm,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    docName: {
        ...Typography.bodySemiBold,
        color: Colors.textPrimary,
    },
    date: {
        ...Typography.small,
        color: Colors.textMuted,
    },
    preview: {
        ...Typography.small,
        color: Colors.textSecondary,
        marginBottom: 6,
    },

    /* Vitals Chips */
    vitalsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 6,
    },
    vitalChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.primaryMuted || '#e6f7f5',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
        gap: 3,
    },
    chipLabel: {
        fontSize: 10,
        color: Colors.textMuted,
        fontWeight: '600',
    },
    chipValue: {
        fontSize: 11,
        color: Colors.primary,
        fontWeight: '700',
    },

    /* Status */
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginRight: 6,
    },
    statusText: {
        ...Typography.tiny,
        fontWeight: '600',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 100,
    },
    emptyText: {
        marginTop: Spacing.md,
        color: Colors.textMuted,
        ...Typography.body,
    }
});
