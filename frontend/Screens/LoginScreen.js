// Screens/LoginScreen.js
import React, { useContext, useEffect, useState } from 'react';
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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// Context
import { UserContext } from '../context/UserContext';

// Theme
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

// Firebase Auth
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import { auth } from '../config/firebase';

// Allowed email domains (real email providers only)
const ALLOWED_EMAIL_DOMAINS = [
  'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
  'icloud.com', 'aol.com', 'protonmail.com', 'proton.me',
  'zoho.com', 'live.com', 'msn.com', 'yandex.com',
  'mail.com', 'gmx.com', 'gmx.net', 'yahoo.co.uk',
  'yahoo.co.in', 'outlook.co.uk', 'fastmail.com',
];


export default function LoginScreen({ navigation }) {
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
  // User Context
  const { setUserEmail, setUserRole } = useContext(UserContext);

  // Role State
  const [selectedRole, setSelectedRole] = useState('patient'); // 'patient' or 'doctor'

  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Focus States
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  // Validation Errors
  const [errors, setErrors] = useState({
    email: '',
    password: '',
    general: '',
  });

  // Validate Form
  const validateForm = () => {
    const newErrors = { email: '', password: '', general: '' };
    let isValid = true;

    // Email validation
    if (!email.trim()) {
      newErrors.email = 'Email address is required';
      isValid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'Please enter a valid email address';
      isValid = false;
    } else {
      const emailDomain = email.trim().toLowerCase().split('@')[1];
      if (!ALLOWED_EMAIL_DOMAINS.includes(emailDomain)) {
        newErrors.email = 'Please use a real email provider (Gmail, Yahoo, Outlook, etc.)';
        isValid = false;
      }
    }

    // Password validation
    if (!password) {
      newErrors.password = 'Password is required';
      isValid = false;
    } else if (password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  // Handle Login
  const handleLogin = async () => {
    if (!validateForm()) return;

    setLoading(true);
    setErrors({ email: '', password: '', general: '' });

    try {
      // Determine collection based on role
      const dbPath = selectedRole === 'doctor' ? 'doctorData.json' : 'patientData.json';

      // 1. Direct Fetch from RTDB for profile data and role validation
      const response = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/${dbPath}`);
      const data = await response.json();

      let matchedUser = null;

      // 2. Manual Iteration to find user
      if (data) {
        for (const key in data) {
          const user = data[key];
          if (
            user.Email?.toLowerCase().trim() === email.toLowerCase().trim() &&
            user.Password === password
          ) {
            matchedUser = user;
            break;
          }
        }
      }

      if (!matchedUser) {
        setLoading(false);
        alert('Login Failed "No user found with these credentials."');
        return;
      }

      // 3. Also sign in with Firebase Auth (non-blocking)
      try {
        await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      } catch (authErr) {
        console.log('Firebase Auth sign-in note:', authErr.code);
      }

      // 4. Success - store user info
      setUserEmail(email);
      setUserRole(selectedRole);
      setLoading(false);

      // Navigate based on selected role
      if (selectedRole === 'doctor') {
        navigation.navigate('Doctor');
      } else {
        navigation.navigate('Patient');
      }
    } catch (error) {
      setLoading(false);
      console.error('Login error:', error);
      alert('Error "Something went wrong. Please try again."');
    }
  };

  // Google Sign-In handler
  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      setErrors({ email: '', password: '', general: '' });

      // Use Firebase's built-in Google popup sign-in
      const provider = new GoogleAuthProvider();
      provider.addScope('email');
      provider.addScope('profile');

      const result = await signInWithPopup(auth, provider);
      const googleEmail = result.user.email;

      // Check if user exists in RTDB for the selected role
      const dbPath = selectedRole === 'doctor' ? 'doctorData.json' : 'patientData.json';
      const response = await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/${dbPath}`);
      const data = await response.json();

      let found = false;
      if (data) {
        for (const key in data) {
          if (data[key].Email?.toLowerCase().trim() === googleEmail.toLowerCase()) {
            found = true;
            break;
          }
        }
      }

      if (!found) {
        setLoading(false);
        alert(`No ${selectedRole} account found for "${googleEmail}". Please sign up with this email first, or log in with the email you used during signup.`);
        return;
      }

      setUserEmail(googleEmail);
      setUserRole(selectedRole);
      setLoading(false);
      navigation.navigate(selectedRole === 'doctor' ? 'Doctor' : 'Patient');
    } catch (error) {
      setLoading(false);
      if (error.code === 'auth/popup-closed-by-user') {
        // User closed the popup, no alert needed
        return;
      }
      console.error('Google Sign-In error:', error);
      alert('Google Sign-In failed. Please try again.');
    }
  };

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
          {/* Logo & Header */}
          <View style={styles.header}>
            <View style={styles.logoContainer}>
              <View style={styles.logoCircle}>
                <MaterialCommunityIcons name="medical-bag" size={36} color="#fff" />
              </View>
            </View>
            <Text style={styles.appName}>MedAssist</Text>
            <Text style={styles.tagline}>Pre-Visit Medical Assistant</Text>
          </View>

          {/* Login Card */}
          <View style={styles.card}>
            <Text style={styles.title}>Welcome Back</Text>
            <Text style={styles.subtitle}>Sign in to continue to your account</Text>

            {/* Role Selector */}
            <View style={styles.roleContainer}>
              <Text style={styles.roleLabel}>I am a</Text>
              <View style={styles.roleToggle}>
                <TouchableOpacity
                  style={[
                    styles.roleButton,
                    selectedRole === 'patient' && styles.roleButtonActive
                  ]}
                  onPress={() => setSelectedRole('patient')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="person" size={18} color={selectedRole === 'patient' ? '#fff' : Colors.textSecondary} />
                  <Text style={[
                    styles.roleText,
                    selectedRole === 'patient' && styles.roleTextActive
                  ]}>Patient</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.roleButton,
                    selectedRole === 'doctor' && styles.roleButtonActive
                  ]}
                  onPress={() => setSelectedRole('doctor')}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons name="stethoscope" size={18} color={selectedRole === 'doctor' ? '#fff' : Colors.textSecondary} />
                  <Text style={[
                    styles.roleText,
                    selectedRole === 'doctor' && styles.roleTextActive
                  ]}>Doctor</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* General Error */}
            {errors.general ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errors.general}</Text>
              </View>
            ) : null}

            {/* Email Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email Address</Text>
              <View style={[
                styles.inputWrapper,
                emailFocused && styles.inputWrapperFocused,
                errors.email && styles.inputWrapperError
              ]}>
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
                <Text style={styles.errorText}>{errors.email}</Text>
              ) : null}
            </View>

            {/* Password Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password</Text>
              <View style={[
                styles.inputWrapper,
                passwordFocused && styles.inputWrapperFocused,
                errors.password && styles.inputWrapperError
              ]}>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your password"
                  placeholderTextColor={Colors.inputPlaceholder}
                  secureTextEntry={!showPassword}
                  autoComplete="password"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errors.password) setErrors(prev => ({ ...prev, password: '' }));
                  }}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name={showPassword ? 'eye' : 'eye-off'} size={20} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>
              {errors.password ? (
                <Text style={styles.errorText}>{errors.password}</Text>
              ) : null}
            </View>

            {/* Forgot Password */}
            <TouchableOpacity style={styles.forgotButton} onPress={() => navigation.navigate('forgotPassword')}>
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>

            {/* Login Button */}
            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.primaryButtonLoading]}
              onPress={handleLogin}
              activeOpacity={0.8}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Log In as {selectedRole === 'doctor' ? 'Doctor' : 'Patient'}
                </Text>
              )}
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google Sign-In */}
            <TouchableOpacity
              style={styles.googleButton}
              onPress={handleGoogleSignIn}
              activeOpacity={0.8}
              disabled={loading}
            >
              <Ionicons name="logo-google" size={20} color="#DB4437" style={{ marginRight: Spacing.sm }} />
              <Text style={styles.googleButtonText}>Continue with Google</Text>
            </TouchableOpacity>

            {/* Sign Up Link */}
            <View style={styles.footer}>
              <Text style={styles.footerText}>Don't have an account? </Text>
              <TouchableOpacity onPress={() => navigation.navigate('signup')}>
                <Text style={styles.linkText}>Sign Up</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Security Badge */}
          <View style={styles.securityBadge}>
            {/* <Ionicons name="shield-checkmark" size={16} color={Colors.textMuted} /> */}
            {/* <Text style={styles.securityText}>HIPAA Compliant • Secure Connection</Text> */}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: Spacing.xl,
    paddingTop: Platform.OS === 'android' ? 60 : 80,
    justifyContent: 'center',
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
  // logoIcon style removed - using vector icon directly
  appName: {
    ...Typography.h1,
    color: Colors.primary,
    letterSpacing: 2,
  },
  tagline: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },

  /* Card */
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xxl,
    padding: Spacing.xl,
    ...Shadows.lg,
  },
  title: {
    ...Typography.h2,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },

  /* Role Selector */
  roleContainer: {
    marginBottom: Spacing.xl,
  },
  roleLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  roleToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.inputBg,
    borderRadius: BorderRadius.md,
    padding: Spacing.xs,
    gap: Spacing.xs,
  },
  roleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md - 2,
    gap: Spacing.xs,
  },
  roleButtonActive: {
    backgroundColor: Colors.primary,
    ...Shadows.sm,
  },
  // roleIcon style removed - using vector icons directly
  roleText: {
    ...Typography.button,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  roleTextActive: {
    color: '#fff',
  },

  /* Error Banner */
  errorBanner: {
    backgroundColor: Colors.errorLight,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.lg,
    borderLeftWidth: 4,
    borderLeftColor: Colors.error,
  },
  errorBannerText: {
    ...Typography.caption,
    color: Colors.errorDark,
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
  input: {
    flex: 1,
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.base,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  eyeButton: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.base,
  },
  // eyeIcon style removed - using vector icon directly
  errorText: {
    ...Typography.small,
    color: Colors.error,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
  },

  /* Forgot Password */
  forgotButton: {
    alignSelf: 'flex-end',
    marginBottom: Spacing.lg,
  },
  forgotText: {
    ...Typography.caption,
    color: Colors.primary,
    fontWeight: '500',
  },

  /* Primary Button */
  primaryButton: {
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
  // securityIcon style removed - using vector icon directly
  securityText: {
    ...Typography.small,
    color: Colors.textMuted,
  },

  /* Divider */
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: Spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerText: {
    ...Typography.small,
    color: Colors.textMuted,
    marginHorizontal: Spacing.base,
  },

  /* Google Button */
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.base + 2,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  googleButtonText: {
    ...Typography.button,
    color: Colors.textPrimary,
  },
});