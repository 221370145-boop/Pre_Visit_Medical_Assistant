import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useContext, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Platform,
    SafeAreaView,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View
} from 'react-native';
import { UserContext } from '../context/UserContext';
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

export default function ProfileScreen({ navigation }) {
    const { userEmail, userRole } = useContext(UserContext);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const { width } = useWindowDimensions();
    const isWeb = Platform.OS === 'web';
    const isWide = width > 768;

    // Unified State
    const [userData, setUserData] = useState({
        FullName: '',
        Phone: '',
        Email: '',
        DateOfBirth: '',
        Gender: '',
        EmergencyContact: '',
        Address: '',
        Specialty: '',
        LicenseNumber: '',
        Bio: '',
        ProfilePicture: ''
    });
    const [userId, setUserId] = useState(null);

    const dbEndpoint = userRole === 'doctor' ? 'doctorData' : 'patientData';

    useEffect(() => {
        fetchProfile();
        const unsubscribe = navigation.addListener('focus', () => {
            fetchProfile();
        });
        return unsubscribe;
    }, [userEmail, userRole, navigation]);

    const fetchProfile = async () => {
        try {
            const response = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/${dbEndpoint}.json`);
            const data = await response.json();

            if (data) {
                const foundKey = Object.keys(data).find(key =>
                    data[key].Email?.toLowerCase() === userEmail?.toLowerCase()
                );

                if (foundKey) {
                    setUserId(foundKey);
                    setUserData({
                        ...userData,
                        ...data[foundKey]
                    });
                }
            }
            setLoading(false);
        } catch (error) {
            console.error('Profile Fetch Error:', error);
            Alert.alert('Error', 'Failed to load profile data');
            setLoading(false);
        }
    };

    const handleImagePick = async () => {
        const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (permissionResult.granted === false) {
            Alert.alert("Permission Required", "You need to allow access to your photos to change your profile picture.");
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5,
            base64: true,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
            const asset = result.assets[0];

            // Check if the selected file is not an image (e.g., PDF)
            const isPdfOrDoc = asset.uri.toLowerCase().endsWith('.pdf') ||
                (asset.mimeType && !asset.mimeType.startsWith('image/')) ||
                (asset.fileName && asset.fileName.toLowerCase().endsWith('.pdf'));

            if (isPdfOrDoc) {
                showAlert('Invalid File Type', 'Please upload a valid image file (JPG, PNG, etc.). PDFs and other documents are not allowed.');
                return;
            }

            const mimeType = asset.mimeType || 'image/jpeg';
            const base64Img = `data:${mimeType};base64,${asset.base64}`;
            setUserData({ ...userData, ProfilePicture: base64Img });
        }
    };

    const showAlert = (title, message) => {
        if (Platform.OS === 'web') {
            window.alert(`${title}\n\n${message}`);
        } else {
            Alert.alert(title, message);
        }
    };

    const handleSave = async () => {
        if (!userId) {
            showAlert('Error', 'User profile not found. Cannot update.');
            return;
        }

        setSaving(true);
        try {
            await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/${dbEndpoint}/${userId}.json`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(userData),
            });

            showAlert('Success', 'Profile updated successfully!');
            navigation.goBack();
        } catch (error) {
            console.error('Update Error:', error);
            showAlert('Error', 'Failed to update profile');
        } finally {
            setSaving(false);
        }
    };

    const renderInput = (label, field, placeholder, editable = true, multiline = false) => (
        <View style={styles.inputGroup}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
                style={[styles.input, !editable && styles.disabledInput, multiline && styles.multilineInput]}
                value={userData[field]}
                onChangeText={(text) => setUserData({ ...userData, [field]: text })}
                placeholder={placeholder}
                editable={editable}
                multiline={multiline}
                placeholderTextColor={Colors.textMuted}
            />
        </View>
    );

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={Colors.primary} />
                <Text style={styles.loadingText}>Loading Profile...</Text>
            </View>
        );
    }

    return (
        <ScreenWrapper fullWidth={isWeb}>
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />

                {/* Header — full width on web */}
                <View style={[styles.header, isWeb && styles.headerWeb]}>
                    <View style={isWide ? styles.headerInnerWide : styles.headerInner}>
                        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                            <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
                        </TouchableOpacity>
                        <Text style={styles.headerTitle}>{userRole === 'doctor' ? 'Doctor Profile' : 'Patient Profile'}</Text>
                        <View style={{ width: 40 }} />
                    </View>
                </View>

                <ScrollView
                    contentContainerStyle={[
                        styles.content,
                        isWide && styles.contentWide
                    ]}
                    showsVerticalScrollIndicator={false}
                >
                    {/* Web wide: two-column layout */}
                    {isWide ? (
                        <View style={styles.wideLayout}>
                            {/* Left column — Avatar + Save */}
                            <View style={styles.sidePanel}>
                                <View style={styles.avatarCard}>
                                    <TouchableOpacity onPress={handleImagePick} activeOpacity={0.8}>
                                        <View style={styles.avatarLarge}>
                                            {userData.ProfilePicture ? (
                                                <Image source={{ uri: userData.ProfilePicture }} style={styles.avatarImage} />
                                            ) : (
                                                <Text style={styles.avatarTextLarge}>
                                                    {userData.FullName ? userData.FullName.charAt(0).toUpperCase() : 'U'}
                                                </Text>
                                            )}
                                            <View style={styles.editBadgeLarge}>
                                                <Ionicons name="camera" size={16} color="#fff" />
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                    <Text style={styles.probName}>{userData.FullName || 'User Name'}</Text>
                                    <Text style={styles.roleLabel}>{userRole === 'doctor' ? 'Medical Professional' : 'Patient Account'}</Text>
                                    <Text style={styles.emailLabel}>{userData.Email}</Text>
                                </View>

                                <TouchableOpacity
                                    style={styles.saveBtn}
                                    onPress={handleSave}
                                    disabled={saving}
                                >
                                    {saving ? (
                                        <ActivityIndicator color="#fff" />
                                    ) : (
                                        <>
                                            <Ionicons name="save-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
                                            <Text style={styles.saveBtnText}>Save Changes</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            </View>

                            {/* Right column — Forms */}
                            <View style={styles.mainPanel}>
                                <View style={styles.formCard}>
                                    <Text style={styles.sectionTitle}>Personal Information</Text>
                                    <View style={styles.formGrid}>
                                        <View style={styles.formGridHalf}>{renderInput('Full Name', 'FullName', 'Enter your full name')}</View>
                                        <View style={styles.formGridHalf}>{renderInput('Phone Number', 'Phone', 'Enter phone number')}</View>
                                    </View>
                                    {renderInput('Email Address', 'Email', 'email@example.com', false)}
                                    {renderInput('Address', 'Address', 'Enter your address')}
                                </View>

                                <View style={styles.formCard}>
                                    {userRole === 'doctor' ? (
                                        <>
                                            <Text style={styles.sectionTitle}>Professional Details</Text>
                                            {renderInput('License Number', 'LicenseNumber', 'Medical License #')}
                                            {renderInput('Bio / About', 'Bio', 'Brief professional bio...', true, true)}
                                        </>
                                    ) : (
                                        <>
                                            <Text style={styles.sectionTitle}>Medical Details</Text>
                                            <View style={styles.formGrid}>
                                                <View style={styles.formGridHalf}>{renderInput('Date of Birth', 'DateOfBirth', 'YYYY-MM-DD')}</View>
                                                <View style={styles.formGridHalf}>{renderInput('Gender', 'Gender', 'Male / Female / Other')}</View>
                                            </View>
                                            <View style={styles.formGrid}>
                                                <View style={styles.formGridHalf}>{renderInput('Blood Group', 'BloodGroup', 'e.g. O+')}</View>
                                                <View style={styles.formGridHalf}>{renderInput('Emergency Contact', 'EmergencyContact', 'Emergency contact number')}</View>
                                            </View>
                                        </>
                                    )}
                                </View>
                            </View>
                        </View>
                    ) : (
                        /* Mobile layout — original stacked */
                        <>
                            <View style={styles.avatarContainer}>
                                <TouchableOpacity onPress={handleImagePick} activeOpacity={0.8}>
                                    <View style={styles.avatar}>
                                        {userData.ProfilePicture ? (
                                            <Image source={{ uri: userData.ProfilePicture }} style={styles.avatarImage} />
                                        ) : (
                                            <Text style={styles.avatarText}>
                                                {userData.FullName ? userData.FullName.charAt(0).toUpperCase() : 'U'}
                                            </Text>
                                        )}
                                        <View style={styles.editBadge}>
                                            <Ionicons name="camera" size={14} color="#fff" />
                                        </View>
                                    </View>
                                </TouchableOpacity>
                                <Text style={styles.probName}>{userData.FullName || 'User Name'}</Text>
                                <Text style={styles.roleLabel}>{userRole === 'doctor' ? 'Medical Professional' : 'Patient Account'}</Text>
                            </View>

                            <View style={styles.formCard}>
                                <Text style={styles.sectionTitle}>Personal Information</Text>

                                {renderInput('Full Name', 'FullName', 'Enter your full name')}
                                {renderInput('Email Address', 'Email', 'email@example.com', false)}
                                {renderInput('Phone Number', 'Phone', 'Enter phone number')}
                                {renderInput('Address', 'Address', 'Enter your address')}

                                <View style={styles.divider} />

                                {userRole === 'doctor' ? (
                                    <>
                                        <Text style={styles.sectionTitle}>Professional Details</Text>
                                        {renderInput('License Number', 'LicenseNumber', 'Medical License #')}
                                        {renderInput('Bio / About', 'Bio', 'Brief professional bio...', true, true)}
                                    </>
                                ) : (
                                    <>
                                        <Text style={styles.sectionTitle}>Medical Details</Text>
                                        {renderInput('Date of Birth', 'DateOfBirth', 'YYYY-MM-DD')}
                                        {renderInput('Blood Group', 'BloodGroup', 'e.g. O+')}
                                        {renderInput('Gender', 'Gender', 'Male / Female / Other')}
                                        {renderInput('Emergency Contact', 'EmergencyContact', 'Emergency contact number')}
                                    </>
                                )}
                            </View>

                            <TouchableOpacity
                                style={styles.saveBtn}
                                onPress={handleSave}
                                disabled={saving}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#fff" />
                                ) : (
                                    <>
                                        <Ionicons name="save-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
                                        <Text style={styles.saveBtnText}>Save Changes</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </>
                    )}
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
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 10,
        color: Colors.textSecondary,
        ...Typography.body,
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
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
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
        padding: Spacing.xs,
    },
    headerTitle: {
        ...Typography.h3,
        color: Colors.textPrimary,
    },

    /* Content */
    content: {
        padding: Spacing.lg,
    },
    contentWide: {
        paddingHorizontal: Spacing.xl,
        paddingVertical: Spacing.xl,
        maxWidth: 1200,
        alignSelf: 'center',
        width: '100%',
    },

    /* Wide Layout (Web) */
    wideLayout: {
        flexDirection: 'row',
        gap: Spacing.xl,
    },
    sidePanel: {
        width: 280,
    },
    mainPanel: {
        flex: 1,
    },
    avatarCard: {
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.xl,
        padding: Spacing.xl,
        alignItems: 'center',
        marginBottom: Spacing.lg,
        ...Shadows.md,
    },
    avatarLarge: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: Spacing.md,
        ...Shadows.md,
        overflow: 'hidden',
    },
    avatarTextLarge: {
        fontSize: 48,
        color: '#fff',
        fontWeight: 'bold',
    },
    editBadgeLarge: {
        position: 'absolute',
        bottom: 4,
        right: 4,
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: Colors.secondary,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 3,
        borderColor: Colors.surface,
        zIndex: 10,
    },
    emailLabel: {
        ...Typography.small,
        color: Colors.textMuted,
        marginTop: 4,
    },
    formGrid: {
        flexDirection: 'row',
        gap: Spacing.md,
    },
    formGridHalf: {
        flex: 1,
    },

    /* Mobile layout */
    avatarContainer: {
        alignItems: 'center',
        marginBottom: Spacing.xl,
    },
    avatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: Spacing.md,
        ...Shadows.md,
        overflow: 'hidden',
    },
    avatarImage: {
        width: '100%',
        height: '100%',
    },
    avatarText: {
        fontSize: 40,
        color: '#fff',
        fontWeight: 'bold',
    },
    editBadge: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: Colors.secondary,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: Colors.background,
        zIndex: 10,
    },
    probName: {
        ...Typography.h3,
        color: Colors.textPrimary,
    },
    roleLabel: {
        ...Typography.small,
        color: Colors.textSecondary,
        marginTop: 4,
    },

    /* Form */
    formCard: {
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        ...Shadows.sm,
        marginBottom: Spacing.lg,
    },
    sectionTitle: {
        ...Typography.h4,
        color: Colors.primary,
        marginBottom: Spacing.md,
    },
    inputGroup: {
        marginBottom: Spacing.md,
    },
    label: {
        ...Typography.label,
        color: Colors.textSecondary,
        marginBottom: Spacing.xs,
    },
    input: {
        backgroundColor: Colors.surfaceLight,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: BorderRadius.md,
        padding: Spacing.md,
        color: Colors.textPrimary,
        ...Typography.body,
    },
    multilineInput: {
        minHeight: 100,
        textAlignVertical: 'top',
    },
    disabledInput: {
        backgroundColor: '#f5f5f5',
        color: Colors.textMuted,
    },
    divider: {
        height: 1,
        backgroundColor: Colors.border,
        marginVertical: Spacing.lg,
    },
    saveBtn: {
        backgroundColor: Colors.primary,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: Spacing.md,
        borderRadius: BorderRadius.xl,
        ...Shadows.md,
        marginBottom: Spacing.xl,
    },
    saveBtnText: {
        color: '#fff',
        ...Typography.bodySemiBold,
    },
});
