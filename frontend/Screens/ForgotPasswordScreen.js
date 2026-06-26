// Screens/ForgotPasswordScreen.js
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

// Icons
import { Ionicons } from '@expo/vector-icons';

// Theme
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

// Allowed email domains (real email providers only)
const ALLOWED_EMAIL_DOMAINS = [
    'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
    'icloud.com', 'aol.com', 'protonmail.com', 'proton.me',
    'zoho.com', 'live.com', 'msn.com', 'yandex.com',
    'mail.com', 'gmx.com', 'gmx.net', 'yahoo.co.uk',
    'yahoo.co.in', 'outlook.co.uk', 'fastmail.com',
];

const FIREBASE_URL = 'https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com';

export default function ForgotPasswordScreen({ navigation }) {
    // Hide browser native password reveal icon on web
    useEffect(() => {
        if (Platform.OS === 'web') {
            const style = document.createElement('style');
            style.textContent = `
                input::-ms-reveal, input::-ms-clear,
                input::-webkit-credentials-auto-fill-button,
                input::-webkit-textfield-decoration-container { display: none !important; }
                input[type="password"]::-ms-reveal { display: none !important; }
            `;
            document.head.appendChild(style);
            return () => document.head.removeChild(style);
        }
    }, []);

    // Step: 'email' | 'reset' | 'success'
    const [step, setStep] = useState('email');

    // Form State
    const [email, setEmail] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    // Focus States
    const [emailFocused, setEmailFocused] = useState(false);
    const [newPwFocused, setNewPwFocused] = useState(false);
    const [confirmPwFocused, setConfirmPwFocused] = useState(false);

    // Internal: which collection & key is the user in
    const [userRef, setUserRef] = useState(null); // { collection, key }

    // Validation Errors
    const [errors, setErrors] = useState({ email: '', newPassword: '', confirmPassword: '' });

    // Validate Email
    const validateEmail = () => {
        if (!email.trim()) {
            setErrors(prev => ({ ...prev, email: 'Email address is required' }));
            return false;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setErrors(prev => ({ ...prev, email: 'Please enter a valid email address' }));
            return false;
        }
        const emailDomain = email.trim().toLowerCase().split('@')[1];
        if (!ALLOWED_EMAIL_DOMAINS.includes(emailDomain)) {
            setErrors(prev => ({ ...prev, email: 'Please use a real email provider (Gmail, Yahoo, Outlook, etc.)' }));
            return false;
        }
        setErrors(prev => ({ ...prev, email: '' }));
        return true;
    };

    // Validate Password Fields
    const validatePasswords = () => {
        let valid = true;
        const newErrors = { newPassword: '', confirmPassword: '' };

        if (!newPassword) {
            newErrors.newPassword = 'New password is required';
            valid = false;
        } else if (newPassword.length < 6) {
            newErrors.newPassword = 'Password must be at least 6 characters';
            valid = false;
        } else if (!/[A-Z]/.test(newPassword)) {
            newErrors.newPassword = 'Password must contain at least one uppercase letter';
            valid = false;
        } else if (!/[0-9]/.test(newPassword)) {
            newErrors.newPassword = 'Password must contain at least one number';
            valid = false;
        }

        if (!confirmPassword) {
            newErrors.confirmPassword = 'Please confirm your password';
            valid = false;
        } else if (newPassword !== confirmPassword) {
            newErrors.confirmPassword = 'Passwords do not match';
            valid = false;
        }

        setErrors(prev => ({ ...prev, ...newErrors }));
        return valid;
    };

    // Step 1: Verify email exists in Firebase RTDB
    const handleVerifyEmail = async () => {
        if (!validateEmail()) return;

        setLoading(true);
        setErrors({ email: '', newPassword: '', confirmPassword: '' });

        try {
            const trimmedEmail = email.trim().toLowerCase();

            // Check patientData
            const patientRes = await fetch(`${FIREBASE_URL}/patientData.json`);
            const patientData = await patientRes.json();
            if (patientData) {
                for (const key in patientData) {
                    if (patientData[key].Email?.toLowerCase().trim() === trimmedEmail) {
                        setUserRef({ collection: 'patientData', key });
                        setStep('reset');
                        setLoading(false);
                        return;
                    }
                }
            }

            // Check doctorData
            const doctorRes = await fetch(`${FIREBASE_URL}/doctorData.json`);
            const doctorData = await doctorRes.json();
            if (doctorData) {
                for (const key in doctorData) {
                    if (doctorData[key].Email?.toLowerCase().trim() === trimmedEmail) {
                        setUserRef({ collection: 'doctorData', key });
                        setStep('reset');
                        setLoading(false);
                        return;
                    }
                }
            }

            // Not found
            setErrors(prev => ({ ...prev, email: 'No account found with this email address.' }));
        } catch (error) {
            console.error('Verify email error:', error);
            setErrors(prev => ({ ...prev, email: 'Something went wrong. Please try again.' }));
        } finally {
            setLoading(false);
        }
    };

    // Step 2: Update password in Firebase RTDB
    const handleResetPassword = async () => {
        if (!validatePasswords()) return;

        setLoading(true);
        setErrors({ email: '', newPassword: '', confirmPassword: '' });

        try {
            // Update password in the identified collection/key
            const response = await fetch(
                `${FIREBASE_URL}/${userRef.collection}/${userRef.key}.json`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ Password: newPassword }),
                }
            );

            if (response.ok) {
                setStep('success');
            } else {
                setErrors(prev => ({ ...prev, confirmPassword: 'Failed to update password. Please try again.' }));
            }
        } catch (error) {
            console.error('Reset password error:', error);
            setErrors(prev => ({ ...prev, confirmPassword: 'Something went wrong. Please try again.' }));
        } finally {
            setLoading(false);
        }
    };

    // Get header content based on current step
    const getHeaderContent = () => {
        switch (step) {
            case 'email':
                return {
                    icon: 'lock-closed',
                    title: 'Forgot Password?',
                    subtitle: "Don't worry, we'll help you reset it",
                };
            case 'reset':
                return {
                    icon: 'key',
                    title: 'Create New Password',
                    subtitle: `Reset password for ${email}`,
                };
            case 'success':
                return {
                    icon: 'checkmark-circle',
                    title: 'Password Reset!',
                    subtitle: 'Your password has been updated successfully',
                };
            default:
                return { icon: 'lock-closed', title: '', subtitle: '' };
        }
    };

    const header = getHeaderContent();

    return (
        <ScreenWrapper style={{ backgroundColor: Colors.background }}>
            <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.keyboardView}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Back Button */}
                    <TouchableOpacity
                        style={styles.backButton}
                        onPress={() => {
                            if (step === 'reset') {
                                setStep('email');
                                setNewPassword('');
                                setConfirmPassword('');
                                setErrors({ email: '', newPassword: '', confirmPassword: '' });
                            } else {
                                navigation.goBack();
                            }
                        }}
                    >
                        <Ionicons name="arrow-back" size={24} color={Colors.primary} />
                    </TouchableOpacity>

                    {/* Logo & Header */}
                    <View style={styles.header}>
                        <View style={styles.logoContainer}>
                            <View style={[
                                styles.logoCircle,
                                step === 'success' && { backgroundColor: Colors.success }
                            ]}>
                                <Ionicons name={header.icon} size={36} color="#fff" />
                            </View>
                        </View>
                        <Text style={styles.appName}>{header.title}</Text>
                        <Text style={styles.tagline}>{header.subtitle}</Text>
                    </View>

                    {/* Main Card */}
                    <View style={styles.card}>
                        {step === 'email' && (
                            <>
                                <Text style={styles.description}>
                                    Enter the email address associated with your account to reset your password.
                                </Text>

                                {/* Email Input */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>Email Address</Text>
                                    <View style={[
                                        styles.inputWrapper,
                                        emailFocused && styles.inputWrapperFocused,
                                        errors.email && styles.inputWrapperError
                                    ]}>
                                        <Ionicons
                                            name="mail-outline"
                                            size={20}
                                            color={emailFocused ? Colors.primary : Colors.textMuted}
                                            style={styles.inputIcon}
                                        />
                                        <TextInput
                                            style={styles.input}
                                            placeholder="Enter your email"
                                            placeholderTextColor={Colors.inputPlaceholder}
                                            keyboardType="email-address"
                                            autoCapitalize="none"
                                            autoComplete="email"
                                            value={email}
                                            onChangeText={(text) => {
                                                setEmail(text);
                                                if (errors.email) setErrors(prev => ({ ...prev, email: '' }));
                                            }}
                                            onFocus={() => setEmailFocused(true)}
                                            onBlur={() => setEmailFocused(false)}
                                        />
                                    </View>
                                    {errors.email ? (
                                        <View style={styles.errorRow}>
                                            <Ionicons name="alert-circle" size={14} color={Colors.error} />
                                            <Text style={styles.errorText}>{errors.email}</Text>
                                        </View>
                                    ) : null}
                                </View>

                                {/* Continue Button */}
                                <TouchableOpacity
                                    style={[styles.primaryButton, loading && styles.primaryButtonLoading]}
                                    onPress={handleVerifyEmail}
                                    activeOpacity={0.8}
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#fff" size="small" />
                                    ) : (
                                        <>
                                            <Ionicons name="arrow-forward" size={18} color="#fff" style={{ marginRight: Spacing.sm }} />
                                            <Text style={styles.primaryButtonText}>Continue</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            </>
                        )}

                        {step === 'reset' && (
                            <>
                                {/* Verified Email Badge */}
                                <View style={styles.emailBadge}>
                                    <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                                    <Text style={styles.emailBadgeText}>{email}</Text>
                                </View>

                                {/* New Password Input */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>New Password</Text>
                                    <View style={[
                                        styles.inputWrapper,
                                        newPwFocused && styles.inputWrapperFocused,
                                        errors.newPassword && styles.inputWrapperError
                                    ]}>
                                        <Ionicons
                                            name="lock-closed-outline"
                                            size={20}
                                            color={newPwFocused ? Colors.primary : Colors.textMuted}
                                            style={styles.inputIcon}
                                        />
                                        <TextInput
                                            style={styles.input}
                                            placeholder="Enter new password"
                                            placeholderTextColor={Colors.inputPlaceholder}
                                            secureTextEntry={!showNewPassword}
                                            autoComplete="new-password"
                                            value={newPassword}
                                            onChangeText={(text) => {
                                                setNewPassword(text);
                                                if (errors.newPassword) setErrors(prev => ({ ...prev, newPassword: '' }));
                                            }}
                                            onFocus={() => setNewPwFocused(true)}
                                            onBlur={() => setNewPwFocused(false)}
                                        />
                                        <TouchableOpacity
                                            onPress={() => setShowNewPassword(!showNewPassword)}
                                            style={styles.eyeButton}
                                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                        >
                                            <Ionicons name={showNewPassword ? 'eye' : 'eye-off'} size={20} color={Colors.textSecondary} />
                                        </TouchableOpacity>
                                    </View>
                                    {errors.newPassword ? (
                                        <View style={styles.errorRow}>
                                            <Ionicons name="alert-circle" size={14} color={Colors.error} />
                                            <Text style={styles.errorText}>{errors.newPassword}</Text>
                                        </View>
                                    ) : null}

                                    {/* Password Requirements */}
                                    <View style={styles.requirementsBox}>
                                        <PasswordRequirement met={newPassword.length >= 6} text="At least 6 characters" />
                                        <PasswordRequirement met={/[A-Z]/.test(newPassword)} text="One uppercase letter" />
                                        <PasswordRequirement met={/[0-9]/.test(newPassword)} text="One number" />
                                    </View>
                                </View>

                                {/* Confirm Password Input */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>Confirm Password</Text>
                                    <View style={[
                                        styles.inputWrapper,
                                        confirmPwFocused && styles.inputWrapperFocused,
                                        errors.confirmPassword && styles.inputWrapperError
                                    ]}>
                                        <Ionicons
                                            name="shield-checkmark-outline"
                                            size={20}
                                            color={confirmPwFocused ? Colors.primary : Colors.textMuted}
                                            style={styles.inputIcon}
                                        />
                                        <TextInput
                                            style={styles.input}
                                            placeholder="Confirm new password"
                                            placeholderTextColor={Colors.inputPlaceholder}
                                            secureTextEntry={!showConfirmPassword}
                                            autoComplete="new-password"
                                            value={confirmPassword}
                                            onChangeText={(text) => {
                                                setConfirmPassword(text);
                                                if (errors.confirmPassword) setErrors(prev => ({ ...prev, confirmPassword: '' }));
                                            }}
                                            onFocus={() => setConfirmPwFocused(true)}
                                            onBlur={() => setConfirmPwFocused(false)}
                                        />
                                        <TouchableOpacity
                                            onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                                            style={styles.eyeButton}
                                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                        >
                                            <Ionicons name={showConfirmPassword ? 'eye' : 'eye-off'} size={20} color={Colors.textSecondary} />
                                        </TouchableOpacity>
                                    </View>
                                    {errors.confirmPassword ? (
                                        <View style={styles.errorRow}>
                                            <Ionicons name="alert-circle" size={14} color={Colors.error} />
                                            <Text style={styles.errorText}>{errors.confirmPassword}</Text>
                                        </View>
                                    ) : null}

                                    {/* Match indicator */}
                                    {confirmPassword.length > 0 && !errors.confirmPassword && newPassword === confirmPassword && (
                                        <View style={styles.matchRow}>
                                            <Ionicons name="checkmark-circle" size={14} color={Colors.success} />
                                            <Text style={styles.matchText}>Passwords match</Text>
                                        </View>
                                    )}
                                </View>

                                {/* Reset Button */}
                                <TouchableOpacity
                                    style={[styles.primaryButton, loading && styles.primaryButtonLoading]}
                                    onPress={handleResetPassword}
                                    activeOpacity={0.8}
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#fff" size="small" />
                                    ) : (
                                        <>
                                            <Ionicons name="key" size={18} color="#fff" style={{ marginRight: Spacing.sm }} />
                                            <Text style={styles.primaryButtonText}>Reset Password</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            </>
                        )}

                        {step === 'success' && (
                            <>
                                {/* Success */}
                                <View style={styles.successContainer}>
                                    <View style={styles.successIcon}>
                                        <Ionicons name="checkmark-circle" size={64} color={Colors.success} />
                                    </View>
                                    <Text style={styles.successEmail}>{email}</Text>
                                    <Text style={styles.successText}>
                                        Your password has been reset successfully. You can now log in with your new password.
                                    </Text>
                                </View>

                                {/* Back to Login */}
                                <TouchableOpacity
                                    style={styles.primaryButton}
                                    onPress={() => navigation.navigate('login')}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons name="log-in" size={18} color="#fff" style={{ marginRight: Spacing.sm }} />
                                    <Text style={styles.primaryButtonText}>Back to Login</Text>
                                </TouchableOpacity>
                            </>
                        )}

                        {/* Footer: Back to Login */}
                        {step !== 'success' && (
                            <View style={styles.footer}>
                                <Text style={styles.footerText}>Remember your password? </Text>
                                <TouchableOpacity onPress={() => navigation.goBack()}>
                                    <Text style={styles.linkText}>Log In</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                    {/* Security Badge */}
                    {/* <View style={styles.securityBadge}>
                        <Ionicons name="shield-checkmark" size={16} color={Colors.textMuted} />
                        <Text style={styles.securityText}>Secure Password Reset</Text>
                    </View> */}
                </ScrollView>
            </KeyboardAvoidingView>
        </ScreenWrapper>
    );
}

// Password Requirement Indicator Component
function PasswordRequirement({ met, text }) {
    return (
        <View style={styles.requirementRow}>
            <Ionicons
                name={met ? 'checkmark-circle' : 'ellipse-outline'}
                size={14}
                color={met ? Colors.success : Colors.textMuted}
            />
            <Text style={[
                styles.requirementText,
                met && { color: Colors.success }
            ]}>{text}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    keyboardView: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        padding: Spacing.xl,
        paddingTop: Platform.OS === 'android' ? 50 : 60,
    },

    /* Back Button */
    backButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: Colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: Spacing.lg,
        ...Shadows.sm,
    },

    /* Header */
    header: {
        alignItems: 'center',
        marginBottom: Spacing.xxl,
    },
    logoContainer: {
        marginBottom: Spacing.md,
    },
    logoCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        ...Shadows.lg,
    },
    appName: {
        ...Typography.h2,
        color: Colors.textPrimary,
        textAlign: 'center',
    },
    tagline: {
        ...Typography.caption,
        color: Colors.textSecondary,
        marginTop: Spacing.sm,
        textAlign: 'center',
        paddingHorizontal: Spacing.lg,
    },

    /* Card */
    card: {
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.xxl,
        padding: Spacing.xl,
        ...Shadows.lg,
    },
    description: {
        ...Typography.body,
        color: Colors.textSecondary,
        textAlign: 'center',
        marginBottom: Spacing.xl,
        lineHeight: 22,
    },

    /* Email Badge */
    emailBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#E8F5E9',
        borderRadius: BorderRadius.md,
        paddingVertical: Spacing.sm + 2,
        paddingHorizontal: Spacing.md,
        marginBottom: Spacing.lg,
        gap: Spacing.sm,
    },
    emailBadgeText: {
        ...Typography.caption,
        color: Colors.success,
        fontWeight: '600',
    },

    /* Input Group */
    inputGroup: {
        marginBottom: Spacing.lg,
    },
    label: {
        ...Typography.label,
        color: Colors.textSecondary,
        marginBottom: Spacing.sm,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.inputBg,
        borderRadius: BorderRadius.md,
        borderWidth: 1.5,
        borderColor: Colors.inputBorder,
    },
    inputWrapperFocused: {
        borderColor: Colors.primary,
        backgroundColor: Colors.surface,
    },
    inputWrapperError: {
        borderColor: Colors.error,
        backgroundColor: Colors.errorLight,
    },
    inputIcon: {
        marginLeft: Spacing.base,
    },
    input: {
        flex: 1,
        paddingVertical: Spacing.base,
        paddingHorizontal: Spacing.md,
        fontSize: 16,
        color: Colors.textPrimary,
    },
    eyeButton: {
        paddingHorizontal: Spacing.base,
        paddingVertical: Spacing.base,
    },
    errorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: Spacing.xs,
        marginLeft: Spacing.xs,
        gap: Spacing.xs,
    },
    errorText: {
        ...Typography.small,
        color: Colors.error,
    },

    /* Password Requirements */
    requirementsBox: {
        marginTop: Spacing.sm + 2,
        paddingLeft: Spacing.xs,
    },
    requirementRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
        marginBottom: 3,
    },
    requirementText: {
        ...Typography.small,
        color: Colors.textMuted,
    },

    /* Match */
    matchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: Spacing.xs,
        marginLeft: Spacing.xs,
        gap: Spacing.xs,
    },
    matchText: {
        ...Typography.small,
        color: Colors.success,
    },

    /* Buttons */
    primaryButton: {
        flexDirection: 'row',
        backgroundColor: Colors.primary,
        paddingVertical: Spacing.base + 2,
        borderRadius: BorderRadius.md,
        alignItems: 'center',
        justifyContent: 'center',
        ...Shadows.colored(Colors.primary),
    },
    primaryButtonLoading: {
        opacity: 0.85,
    },
    primaryButtonText: {
        color: '#fff',
        ...Typography.button,
    },

    /* Success State */
    successContainer: {
        alignItems: 'center',
        marginBottom: Spacing.xl,
    },
    successIcon: {
        marginBottom: Spacing.md,
    },
    successEmail: {
        ...Typography.bodySemiBold,
        color: Colors.primary,
        marginBottom: Spacing.md,
    },
    successText: {
        ...Typography.body,
        color: Colors.textSecondary,
        textAlign: 'center',
        lineHeight: 22,
    },

    /* Footer */
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: Spacing.xl,
    },
    footerText: {
        ...Typography.caption,
        color: Colors.textSecondary,
    },
    linkText: {
        ...Typography.captionMedium,
        color: Colors.primary,
        fontWeight: '600',
    },

    /* Security Badge */
    securityBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: Spacing.xxl,
        gap: Spacing.sm,
    },
    securityText: {
        ...Typography.small,
        color: Colors.textMuted,
    },
});
