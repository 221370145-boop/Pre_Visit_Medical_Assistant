// Screens/Signup.js
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View
} from 'react-native';

// Context
import { UserContext } from '../context/UserContext';

// Theme
import ScreenWrapper from './ScreenWrapper';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from './theme';

// Firebase Auth
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../config/firebase';

// Allowed email domains (real email providers only)
const ALLOWED_EMAIL_DOMAINS = [
  'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
  'icloud.com', 'aol.com', 'protonmail.com', 'proton.me',
  'zoho.com', 'live.com', 'msn.com', 'yandex.com',
  'mail.com', 'gmx.com', 'gmx.net', 'yahoo.co.uk',
  'yahoo.co.in', 'outlook.co.uk', 'fastmail.com',
];

export default function SignupScreen({ navigation }) {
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

  // Common Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // New: Profile Picture
  const [profilePicture, setProfilePicture] = useState('');

  // Patient-specific fields
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');

  // Picker visibility states
  const [showDOBPicker, setShowDOBPicker] = useState(false);
  const [showGenderPicker, setShowGenderPicker] = useState(false);
  const [showBloodGroupPicker, setShowBloodGroupPicker] = useState(false);

  // Calendar state
  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear() - 25);
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [address, setAddress] = useState(''); // Added Address for Patient/Doctor

  // Doctor-specific fields
  const [specialization, setSpecialization] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState('');
  const [hospitalAffiliation, setHospitalAffiliation] = useState('');
  const [bio, setBio] = useState(''); // Added Bio

  // Focus States - Common
  const [fullNameFocused, setFullNameFocused] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [addressFocused, setAddressFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [confirmPasswordFocused, setConfirmPasswordFocused] = useState(false);

  // Focus States - Patient
  const [dateOfBirthFocused, setDateOfBirthFocused] = useState(false);
  const [emergencyContactFocused, setEmergencyContactFocused] = useState(false);

  // Focus States - Doctor
  const [specializationFocused, setSpecializationFocused] = useState(false);
  const [licenseNumberFocused, setLicenseNumberFocused] = useState(false);
  const [yearsOfExperienceFocused, setYearsOfExperienceFocused] = useState(false);
  const [hospitalAffiliationFocused, setHospitalAffiliationFocused] = useState(false);
  const [bioFocused, setBioFocused] = useState(false);

  // Validation Errors
  const [errors, setErrors] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    dateOfBirth: '',
    gender: '',
    bloodGroup: '',
    emergencyContact: '',
    address: '',
    specialization: '',
    licenseNumber: '',
    yearsOfExperience: '',
    hospitalAffiliation: '',
    bio: '',
  });

  // Image Picker Logic
  const handleImagePick = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (permissionResult.granted === false) {
      alert('Permission Required "You need to allow access to your photos to upload a profile picture."');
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
        alert('Invalid File Type! Please upload a valid image file (JPG, PNG, etc.). PDFs and other documents are not supported for profile pictures.');
        return;
      }

      const mimeType = asset.mimeType || 'image/jpeg';
      const base64Img = `data:${mimeType};base64,${asset.base64}`;
      setProfilePicture(base64Img);
    }
  };

  // Validate Form
  const validateForm = () => {
    const newErrors = {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      dateOfBirth: '',
      gender: '',
      bloodGroup: '',
      emergencyContact: '',
      address: '',
      specialization: '',
      licenseNumber: '',
      yearsOfExperience: '',
      hospitalAffiliation: '',
      bio: '',
    };
    let isValid = true;

    // Common validations
    if (!fullName.trim()) {
      newErrors.fullName = 'Full name is required';
      isValid = false;
    } else if (fullName.trim().length < 2) {
      newErrors.fullName = 'Please enter your full name';
      isValid = false;
    }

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

    if (!phone.trim()) {
      newErrors.phone = 'Phone number is required';
      isValid = false;
    } else if (!/^[\d\s\-\+\(\)]{10,}$/.test(phone)) {
      newErrors.phone = 'Please enter a valid phone number';
      isValid = false;
    }

    if (!address.trim()) {
      newErrors.address = 'Address is required';
      isValid = false;
    }

    if (!password) {
      newErrors.password = 'Password is required';
      isValid = false;
    } else if (password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters';
      isValid = false;
    } else if (!/[A-Z]/.test(password)) {
      newErrors.password = 'Password must contain an uppercase letter';
      isValid = false;
    } else if (!/[0-9]/.test(password)) {
      newErrors.password = 'Password must contain a number';
      isValid = false;
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password';
      isValid = false;
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
      isValid = false;
    }

    // Patient-specific validations
    if (selectedRole === 'patient') {
      if (!dateOfBirth.trim()) {
        newErrors.dateOfBirth = 'Date of birth is required';
        isValid = false;
      }
      if (!gender) {
        newErrors.gender = 'Please select your gender';
        isValid = false;
      }
      if (!bloodGroup) {
        newErrors.bloodGroup = 'Please select your blood group';
        isValid = false;
      }
      if (!emergencyContact.trim()) {
        newErrors.emergencyContact = 'Emergency contact is required';
        isValid = false;
      } else if (!/^[\d\s\-\+\(\)]{10,}$/.test(emergencyContact)) {
        newErrors.emergencyContact = 'Please enter a valid phone number';
        isValid = false;
      }
    }

    // Doctor-specific validations
    if (selectedRole === 'doctor') {
      if (!specialization.trim()) {
        newErrors.specialization = 'Specialization is required';
        isValid = false;
      }
      if (!licenseNumber.trim()) {
        newErrors.licenseNumber = 'Medical license number is required';
        isValid = false;
      }
      if (!yearsOfExperience.trim()) {
        newErrors.yearsOfExperience = 'Years of experience is required';
        isValid = false;
      } else if (isNaN(yearsOfExperience) || Number(yearsOfExperience) < 0) {
        newErrors.yearsOfExperience = 'Please enter a valid number';
        isValid = false;
      }
      if (!hospitalAffiliation.trim()) {
        newErrors.hospitalAffiliation = 'Hospital/Clinic affiliation is required';
        isValid = false;
      }
    }

    setErrors(newErrors);
    return isValid;
  };

  // Handle Signup
  const handleSignup = async () => {
    if (!validateForm()) return;

    setLoading(true);

    try {
      // Check for duplicate email in both collections
      const trimmedEmail = email.trim().toLowerCase();

      // Check patients
      const patientRes = await fetch('https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/patientData.json');
      const patientData = await patientRes.json();
      if (patientData) {
        const duplicate = Object.values(patientData).find(
          u => u.Email?.toLowerCase().trim() === trimmedEmail
        );
        if (duplicate) {
          setLoading(false);
          setErrors(prev => ({ ...prev, email: 'This email is already registered. Please login or use a different email.' }));
          return;
        }
      }

      // Check doctors
      const doctorRes = await fetch('https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/doctorData.json');
      const doctorData = await doctorRes.json();
      if (doctorData) {
        const duplicate = Object.values(doctorData).find(
          u => u.Email?.toLowerCase().trim() === trimmedEmail
        );
        if (duplicate) {
          setLoading(false);
          setErrors(prev => ({ ...prev, email: 'This email is already registered. Please login or use a different email.' }));
          return;
        }
      }

      // Prepare user data based on role
      const userData = {
        FullName: fullName.trim(),
        Email: email.trim(),
        Phone: phone.trim(),
        Address: address.trim(),
        Password: password,
        Role: selectedRole,
        CreatedAt: new Date().toISOString(),
        ProfilePicture: profilePicture || ''
      };

      // Add role-specific fields
      if (selectedRole === 'patient') {
        userData.DateOfBirth = dateOfBirth;
        userData.Gender = gender;
        userData.BloodGroup = bloodGroup;
        userData.EmergencyContact = emergencyContact;
      } else {
        userData.Specialization = specialization;
        userData.LicenseNumber = licenseNumber;
        userData.YearsOfExperience = yearsOfExperience;
        userData.HospitalAffiliation = hospitalAffiliation;
        userData.Bio = bio.trim();
      }

      // Determine collection
      const collection = selectedRole === 'doctor' ? 'doctorData.json' : 'patientData.json';

      // Save to Firebase RTDB
      await fetch(`https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com/${collection}`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });

      // Register in Firebase Auth for real authentication
      try {
        await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      } catch (authError) {
        // Non-blocking: user is saved in RTDB even if Auth registration fails
        console.log('Firebase Auth registration note:', authError.code);
      }

      // Success Alert & Navigation
      const roleTitle = selectedRole === 'doctor' ? 'Doctor' : 'Patient';
      alert(`Account Created! Welcome ${fullName}! Your ${roleTitle} account has been created successfully.`);
      navigation.navigate('login');
    } catch (error) {
      console.error('Signup error:', error);
      alert('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };


  // Clear error on input change
  const clearError = (field) => {
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  // Gender options
  const genderOptions = ['Male', 'Female', 'Other'];

  // Blood group options
  const bloodGroupOptions = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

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
            <View style={styles.logoCircle}>
              <MaterialCommunityIcons name="medical-bag" size={32} color="#fff" />
            </View>
            <Text style={styles.appName}>PVMA</Text>
          </View>

          {/* Signup Card */}
          <View style={styles.card}>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>Join PVMA for better healthcare management</Text>

            {/* Avatar Section */}
            <View style={styles.avatarContainer}>
              <TouchableOpacity onPress={handleImagePick} activeOpacity={0.8}>
                <View style={styles.avatar}>
                  {profilePicture ? (
                    <Image source={{ uri: profilePicture }} style={styles.avatarImage} />
                  ) : (
                    <Text style={styles.avatarText}>
                      {fullName ? fullName.charAt(0).toUpperCase() : 'U'}
                    </Text>
                  )}
                  <View style={styles.editBadge}>
                    <Ionicons name="camera" size={14} color="#fff" />
                  </View>
                </View>
              </TouchableOpacity>
              <Text style={styles.roleLabel}>Upload Profile Picture</Text>
            </View>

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

            {/* Section Header */}
            <View style={styles.sectionHeader}>
              <View style={styles.sectionLine} />
              <Text style={styles.sectionTitle}>Personal Information</Text>
              <View style={styles.sectionLine} />
            </View>

            {/* Full Name Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Full Name <Text style={styles.required}>*</Text></Text>
              <View style={[
                styles.inputWrapper,
                fullNameFocused && styles.inputWrapperFocused,
                errors.fullName && styles.inputWrapperError
              ]}>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your full name"
                  placeholderTextColor={Colors.inputPlaceholder}
                  autoCapitalize="words"
                  autoComplete="name"
                  value={fullName}
                  onChangeText={(text) => {
                    setFullName(text);
                    clearError('fullName');
                  }}
                  onFocus={() => setFullNameFocused(true)}
                  onBlur={() => setFullNameFocused(false)}
                />
              </View>
              {errors.fullName ? (
                <Text style={styles.errorText}>{errors.fullName}</Text>
              ) : null}
            </View>

            {/* Email Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email Address <Text style={styles.required}>*</Text></Text>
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
                    clearError('email');
                  }}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                />
              </View>
              {errors.email ? (
                <Text style={styles.errorText}>{errors.email}</Text>
              ) : null}
            </View>

            {/* Phone Number Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Phone Number <Text style={styles.required}>*</Text></Text>
              <View style={[
                styles.inputWrapper,
                phoneFocused && styles.inputWrapperFocused,
                errors.phone && styles.inputWrapperError
              ]}>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your phone number"
                  placeholderTextColor={Colors.inputPlaceholder}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  value={phone}
                  onChangeText={(text) => {
                    setPhone(text);
                    clearError('phone');
                  }}
                  onFocus={() => setPhoneFocused(true)}
                  onBlur={() => setPhoneFocused(false)}
                />
              </View>
              {errors.phone ? (
                <Text style={styles.errorText}>{errors.phone}</Text>
              ) : null}
            </View>

            {/* Address Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Address <Text style={styles.required}>*</Text></Text>
              <View style={[
                styles.inputWrapper,
                addressFocused && styles.inputWrapperFocused,
                errors.address && styles.inputWrapperError
              ]}>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your full address"
                  placeholderTextColor={Colors.inputPlaceholder}
                  autoCapitalize="words"
                  value={address}
                  onChangeText={(text) => {
                    setAddress(text);
                    clearError('address');
                  }}
                  onFocus={() => setAddressFocused(true)}
                  onBlur={() => setAddressFocused(false)}
                />
                <Ionicons name="location-outline" size={18} color={Colors.textSecondary} style={styles.inputIconStyle} />
              </View>
              {errors.address ? (
                <Text style={styles.errorText}>{errors.address}</Text>
              ) : null}
            </View>

            {/* Patient-Specific Fields */}
            {selectedRole === 'patient' && (
              <>
                {/* Section Header */}
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionLine} />
                  <Text style={styles.sectionTitle}>Medical Information</Text>
                  <View style={styles.sectionLine} />
                </View>

                {/* Date of Birth — Calendar Picker */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Date of Birth <Text style={styles.required}>*</Text></Text>
                  <TouchableOpacity
                    style={[
                      styles.inputWrapper,
                      errors.dateOfBirth && styles.inputWrapperError
                    ]}
                    onPress={() => setShowDOBPicker(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.input, { paddingVertical: 14, color: dateOfBirth ? Colors.textPrimary : Colors.inputPlaceholder }]}>
                      {dateOfBirth || 'Select your date of birth'}
                    </Text>
                    <Ionicons name="calendar-outline" size={18} color={Colors.primary} style={styles.inputIconStyle} />
                  </TouchableOpacity>
                  {errors.dateOfBirth ? (
                    <Text style={styles.errorText}>{errors.dateOfBirth}</Text>
                  ) : null}
                </View>

                {/* Gender — Scrollable Picker */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Gender <Text style={styles.required}>*</Text></Text>
                  <TouchableOpacity
                    style={[
                      styles.inputWrapper,
                      errors.gender && styles.inputWrapperError
                    ]}
                    onPress={() => setShowGenderPicker(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.input, { paddingVertical: 14, color: gender ? Colors.textPrimary : Colors.inputPlaceholder }]}>
                      {gender || 'Select gender'}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color={Colors.primary} style={styles.inputIconStyle} />
                  </TouchableOpacity>
                  {errors.gender ? (
                    <Text style={styles.errorText}>{errors.gender}</Text>
                  ) : null}
                </View>

                {/* Blood Group — Scrollable Picker */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Blood Group <Text style={styles.required}>*</Text></Text>
                  <TouchableOpacity
                    style={[
                      styles.inputWrapper,
                      errors.bloodGroup && styles.inputWrapperError
                    ]}
                    onPress={() => setShowBloodGroupPicker(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.input, { paddingVertical: 14, color: bloodGroup ? Colors.textPrimary : Colors.inputPlaceholder }]}>
                      {bloodGroup || 'Select blood group'}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color={Colors.primary} style={styles.inputIconStyle} />
                  </TouchableOpacity>
                  {errors.bloodGroup ? (
                    <Text style={styles.errorText}>{errors.bloodGroup}</Text>
                  ) : null}
                </View>

                {/* Emergency Contact */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Emergency Contact <Text style={styles.required}>*</Text></Text>
                  <View style={[
                    styles.inputWrapper,
                    emergencyContactFocused && styles.inputWrapperFocused,
                    errors.emergencyContact && styles.inputWrapperError
                  ]}>
                    <TextInput
                      style={styles.input}
                      placeholder="Emergency contact number"
                      placeholderTextColor={Colors.inputPlaceholder}
                      keyboardType="phone-pad"
                      value={emergencyContact}
                      onChangeText={(text) => {
                        setEmergencyContact(text);
                        clearError('emergencyContact');
                      }}
                      onFocus={() => setEmergencyContactFocused(true)}
                      onBlur={() => setEmergencyContactFocused(false)}
                    />
                    <Ionicons name="call-outline" size={18} color={Colors.textSecondary} style={styles.inputIconStyle} />
                  </View>
                  {errors.emergencyContact ? (
                    <Text style={styles.errorText}>{errors.emergencyContact}</Text>
                  ) : null}
                </View>
              </>
            )}

            {/* Doctor-Specific Fields */}
            {selectedRole === 'doctor' && (
              <>
                {/* Section Header */}
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionLine} />
                  <Text style={styles.sectionTitle}>Professional Information</Text>
                  <View style={styles.sectionLine} />
                </View>

                {/* Specialization */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Specialization <Text style={styles.required}>*</Text></Text>
                  <View style={[
                    styles.inputWrapper,
                    specializationFocused && styles.inputWrapperFocused,
                    errors.specialization && styles.inputWrapperError
                  ]}>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g., Cardiology, Neurology"
                      placeholderTextColor={Colors.inputPlaceholder}
                      autoCapitalize="words"
                      value={specialization}
                      onChangeText={(text) => {
                        setSpecialization(text);
                        clearError('specialization');
                      }}
                      onFocus={() => setSpecializationFocused(true)}
                      onBlur={() => setSpecializationFocused(false)}
                    />
                    <MaterialCommunityIcons name="stethoscope" size={18} color={Colors.textSecondary} style={styles.inputIconStyle} />
                  </View>
                  {errors.specialization ? (
                    <Text style={styles.errorText}>{errors.specialization}</Text>
                  ) : null}
                </View>

                {/* Medical License Number */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Medical License Number <Text style={styles.required}>*</Text></Text>
                  <View style={[
                    styles.inputWrapper,
                    licenseNumberFocused && styles.inputWrapperFocused,
                    errors.licenseNumber && styles.inputWrapperError
                  ]}>
                    <TextInput
                      style={styles.input}
                      placeholder="Enter your license number"
                      placeholderTextColor={Colors.inputPlaceholder}
                      autoCapitalize="characters"
                      value={licenseNumber}
                      onChangeText={(text) => {
                        setLicenseNumber(text);
                        clearError('licenseNumber');
                      }}
                      onFocus={() => setLicenseNumberFocused(true)}
                      onBlur={() => setLicenseNumberFocused(false)}
                    />
                    <Ionicons name="document-text-outline" size={18} color={Colors.textSecondary} style={styles.inputIconStyle} />
                  </View>
                  {errors.licenseNumber ? (
                    <Text style={styles.errorText}>{errors.licenseNumber}</Text>
                  ) : null}
                </View>

                {/* Years of Experience */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Years of Experience <Text style={styles.required}>*</Text></Text>
                  <View style={[
                    styles.inputWrapper,
                    yearsOfExperienceFocused && styles.inputWrapperFocused,
                    errors.yearsOfExperience && styles.inputWrapperError
                  ]}>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g., 5"
                      placeholderTextColor={Colors.inputPlaceholder}
                      keyboardType="numeric"
                      value={yearsOfExperience}
                      onChangeText={(text) => {
                        setYearsOfExperience(text);
                        clearError('yearsOfExperience');
                      }}
                      onFocus={() => setYearsOfExperienceFocused(true)}
                      onBlur={() => setYearsOfExperienceFocused(false)}
                    />
                    <Ionicons name="time-outline" size={18} color={Colors.textSecondary} style={styles.inputIconStyle} />
                  </View>
                  {errors.yearsOfExperience ? (
                    <Text style={styles.errorText}>{errors.yearsOfExperience}</Text>
                  ) : null}
                </View>

                {/* Hospital/Clinic Affiliation */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Hospital/Clinic Affiliation <Text style={styles.required}>*</Text></Text>
                  <View style={[
                    styles.inputWrapper,
                    hospitalAffiliationFocused && styles.inputWrapperFocused,
                    errors.hospitalAffiliation && styles.inputWrapperError
                  ]}>
                    <TextInput
                      style={styles.input}
                      placeholder="Enter hospital or clinic name"
                      placeholderTextColor={Colors.inputPlaceholder}
                      autoCapitalize="words"
                      value={hospitalAffiliation}
                      onChangeText={(text) => {
                        setHospitalAffiliation(text);
                        clearError('hospitalAffiliation');
                      }}
                      onFocus={() => setHospitalAffiliationFocused(true)}
                      onBlur={() => setHospitalAffiliationFocused(false)}
                    />
                    <Ionicons name="business-outline" size={18} color={Colors.textSecondary} style={styles.inputIconStyle} />
                  </View>
                  {errors.hospitalAffiliation ? (
                    <Text style={styles.errorText}>{errors.hospitalAffiliation}</Text>
                  ) : null}
                </View>

                {/* Bio Field (New) */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Bio / About</Text>
                  <View style={[
                    styles.inputWrapper,
                    bioFocused && styles.inputWrapperFocused,
                    { height: 100, alignItems: 'flex-start' }
                  ]}>
                    <TextInput
                      style={[styles.input, { textAlignVertical: 'top', paddingTop: Spacing.md }]}
                      placeholder="Brief professional bio..."
                      placeholderTextColor={Colors.inputPlaceholder}
                      multiline
                      numberOfLines={4}
                      value={bio}
                      onChangeText={setBio}
                      onFocus={() => setBioFocused(true)}
                      onBlur={() => setBioFocused(false)}
                    />
                  </View>
                </View>
              </>
            )}

            {/* Section Header */}
            <View style={styles.sectionHeader}>
              <View style={styles.sectionLine} />
              <Text style={styles.sectionTitle}>Security</Text>
              <View style={styles.sectionLine} />
            </View>

            {/* Password Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password <Text style={styles.required}>*</Text></Text>
              <View style={[
                styles.inputWrapper,
                passwordFocused && styles.inputWrapperFocused,
                errors.password && styles.inputWrapperError
              ]}>
                <TextInput
                  style={styles.input}
                  placeholder="Create a password"
                  placeholderTextColor={Colors.inputPlaceholder}
                  secureTextEntry={!showPassword}
                  autoComplete="password-new"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    clearError('password');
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
              ) : (
                <Text style={styles.helperText}>
                  Min. 8 characters with uppercase letter and number
                </Text>
              )}
            </View>

            {/* Confirm Password Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Confirm Password <Text style={styles.required}>*</Text></Text>
              <View style={[
                styles.inputWrapper,
                confirmPasswordFocused && styles.inputWrapperFocused,
                errors.confirmPassword && styles.inputWrapperError,
                (confirmPassword && password === confirmPassword) && styles.inputWrapperSuccess
              ]}>
                <TextInput
                  style={styles.input}
                  placeholder="Confirm your password"
                  placeholderTextColor={Colors.inputPlaceholder}
                  secureTextEntry={!showConfirmPassword}
                  value={confirmPassword}
                  onChangeText={(text) => {
                    setConfirmPassword(text);
                    clearError('confirmPassword');
                  }}
                  onFocus={() => setConfirmPasswordFocused(true)}
                  onBlur={() => setConfirmPasswordFocused(false)}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                  style={styles.eyeButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name={showConfirmPassword ? 'eye' : 'eye-off'} size={20} color={Colors.textSecondary} />
                </TouchableOpacity>
                {confirmPassword && password === confirmPassword && (
                  <View style={styles.matchIndicator}>
                    <Ionicons name="checkmark" size={14} color="#fff" />
                  </View>
                )}
              </View>
              {errors.confirmPassword ? (
                <Text style={styles.errorText}>{errors.confirmPassword}</Text>
              ) : null}
            </View>

            {/* Create Account Button */}
            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.primaryButtonLoading]}
              onPress={handleSignup}
              activeOpacity={0.8}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Create {selectedRole === 'doctor' ? 'Doctor' : 'Patient'} Account
                </Text>
              )}
            </TouchableOpacity>

            {/* Login Link */}
            <View style={styles.footer}>
              <Text style={styles.footerText}>Already have an account? </Text>
              <TouchableOpacity onPress={() => navigation.navigate('login')}>
                <Text style={styles.linkText}>Log In</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Security Badge */}
          {/* <View style={styles.securityBadge}>
            <Ionicons name="shield-checkmark" size={16} color={Colors.textMuted} />
            <Text style={styles.securityText}>Your data is protected and secure</Text>
          </View> */}
        </ScrollView>
      </KeyboardAvoidingView>


      {/* ───── Calendar Date Picker ───── */}
      {showDOBPicker && (
        <TouchableWithoutFeedback onPress={() => setShowDOBPicker(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback onPress={() => { }}>
              <View style={styles.calendarModal}>
                <Text style={styles.calModalTitle}>Select Date of Birth</Text>

                {/* ── Year Scroller ── */}
                <Text style={styles.calSectionLabel}>Year</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.calScrollRow} contentContainerStyle={{ paddingHorizontal: 4 }}>
                  {Array.from({ length: today.getFullYear() - 1939 }, (_, i) => 1900 + i).reverse().map(y => (
                    <TouchableOpacity
                      key={y}
                      style={[styles.calScrollChip, calYear === y && styles.calScrollChipActive]}
                      onPress={() => setCalYear(y)}
                    >
                      <Text style={[styles.calScrollChipText, calYear === y && styles.calScrollChipTextActive]}>{y}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* ── Month Scroller ── */}
                <Text style={styles.calSectionLabel}>Month</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.calScrollRow} contentContainerStyle={{ paddingHorizontal: 4 }}>
                  {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, idx) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.calScrollChip, calMonth === idx && styles.calScrollChipActive]}
                      onPress={() => setCalMonth(idx)}
                    >
                      <Text style={[styles.calScrollChipText, calMonth === idx && styles.calScrollChipTextActive]}>{m}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* ── Day Heading ── */}
                <Text style={styles.calSectionLabel}>
                  {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][calMonth]} {calYear}
                </Text>

                {/* Weekday Headers */}
                <View style={styles.calWeekRow}>
                  {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
                    <Text key={d} style={styles.calWeekDay}>{d}</Text>
                  ))}
                </View>

                {/* Day Grid */}
                {(() => {
                  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
                  const firstDay = new Date(calYear, calMonth, 1).getDay();
                  const cells = [];
                  for (let i = 0; i < firstDay; i++) cells.push(null);
                  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

                  const rows = [];
                  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));

                  const lastRow = rows[rows.length - 1];
                  while (lastRow.length < 7) lastRow.push(null);

                  const selectedStr = dateOfBirth;

                  return rows.map((row, ri) => (
                    <View key={ri} style={styles.calWeekRow}>
                      {row.map((day, ci) => {
                        if (!day) return <View key={ci} style={styles.calDayCell} />;
                        const dateStr = `${day.toString().padStart(2, '0')}/${(calMonth + 1).toString().padStart(2, '0')}/${calYear}`;
                        const isSelected = dateStr === selectedStr;
                        const isToday = day === today.getDate() && calMonth === today.getMonth() && calYear === today.getFullYear();
                        const isFuture = new Date(calYear, calMonth, day) > today;
                        return (
                          <TouchableOpacity
                            key={ci}
                            disabled={isFuture}
                            style={[styles.calDayCell, isSelected && styles.calDaySelected, isToday && !isSelected && styles.calDayToday, isFuture && { opacity: 0.3 }]}
                            onPress={() => {
                              setDateOfBirth(dateStr);
                              clearError('dateOfBirth');
                              setShowDOBPicker(false);
                            }}
                          >
                            <Text style={[styles.calDayText, isSelected && styles.calDayTextSelected, isToday && !isSelected && { color: Colors.primary }]}>{day}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ));
                })()}

                <View style={styles.calFooter}>
                  <TouchableOpacity onPress={() => setShowDOBPicker(false)}>
                    <Text style={styles.calCancelText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      )}

      {/* ───── Gender Picker ───── */}
      {showGenderPicker && (
        <TouchableWithoutFeedback onPress={() => setShowGenderPicker(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback onPress={() => { }}>
              <View style={styles.pickerModal}>
                <Text style={styles.pickerTitle}>Select Gender</Text>
                <View style={styles.pickerDivider} />
                {genderOptions.map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[styles.pickerItem, gender === item && styles.pickerItemActive]}
                    onPress={() => { setGender(item); clearError('gender'); setShowGenderPicker(false); }}
                  >
                    <Ionicons
                      name={item === 'Male' ? 'male' : item === 'Female' ? 'female' : 'transgender'}
                      size={20}
                      color={gender === item ? '#fff' : Colors.primary}
                      style={{ marginRight: 12 }}
                    />
                    <Text style={[styles.pickerItemText, gender === item && styles.pickerItemTextActive]}>{item}</Text>
                    {gender === item && <Ionicons name="checkmark-circle" size={20} color="#fff" style={{ marginLeft: 'auto' }} />}
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={styles.pickerCancelBtn} onPress={() => setShowGenderPicker(false)}>
                  <Text style={styles.pickerCancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      )}

      {/* ───── Blood Group Picker ───── */}
      {showBloodGroupPicker && (
        <TouchableWithoutFeedback onPress={() => setShowBloodGroupPicker(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback onPress={() => { }}>
              <View style={styles.pickerModal}>
                <Text style={styles.pickerTitle}>Select Blood Group</Text>
                <View style={styles.pickerDivider} />
                <ScrollView style={{ maxHeight: 300 }}>
                  {bloodGroupOptions.map(item => (
                    <TouchableOpacity
                      key={item}
                      style={[styles.pickerItem, bloodGroup === item && styles.pickerItemActive]}
                      onPress={() => { setBloodGroup(item); clearError('bloodGroup'); setShowBloodGroupPicker(false); }}
                    >
                      <MaterialCommunityIcons
                        name="water"
                        size={20}
                        color={bloodGroup === item ? '#fff' : '#ef4444'}
                        style={{ marginRight: 12 }}
                      />
                      <Text style={[styles.pickerItemText, bloodGroup === item && styles.pickerItemTextActive]}>{item}</Text>
                      {bloodGroup === item && <Ionicons name="checkmark-circle" size={20} color="#fff" style={{ marginLeft: 'auto' }} />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity style={styles.pickerCancelBtn} onPress={() => setShowBloodGroupPicker(false)}>
                  <Text style={styles.pickerCancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      )}

    </ScreenWrapper >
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
    paddingTop: Platform.OS === 'android' ? 50 : 60,
    paddingBottom: Spacing.xxxl,
  },

  /* Header */
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  logoCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
    ...Shadows.lg,
  },
  appName: {
    ...Typography.h2,
    color: Colors.primary,
    letterSpacing: 2,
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

  /* Avatar */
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
  roleText: {
    ...Typography.button,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  roleTextActive: {
    color: '#fff',
  },

  /* Section Header */
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.lg,
    marginTop: Spacing.sm,
  },
  sectionLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.inputBorder,
  },
  sectionTitle: {
    ...Typography.small,
    color: Colors.textMuted,
    paddingHorizontal: Spacing.md,
    textTransform: 'uppercase',
    letterSpacing: 1,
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
  required: {
    color: Colors.error,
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
  inputWrapperSuccess: {
    borderColor: Colors.success,
    backgroundColor: Colors.successLight,
  },
  input: {
    flex: 1,
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.base,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  inputIconStyle: {
    paddingHorizontal: Spacing.md,
  },
  eyeButton: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.base,
  },
  matchIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  errorText: {
    ...Typography.small,
    color: Colors.error,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
  },
  helperText: {
    ...Typography.small,
    color: Colors.textMuted,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
  },

  /* Option Buttons (Gender) */
  optionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  optionButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.inputBg,
    alignItems: 'center',
  },
  optionButtonActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '15',
  },
  optionText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  optionTextActive: {
    color: Colors.primary,
    fontWeight: '600',
  },

  /* Blood Group Grid */
  bloodGroupGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  bloodGroupButton: {
    width: '23%',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    backgroundColor: Colors.inputBg,
    alignItems: 'center',
  },
  bloodGroupButtonActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  bloodGroupText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  bloodGroupTextActive: {
    color: '#fff',
  },

  /* Primary Button */
  primaryButton: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.base + 2,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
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
    marginTop: Spacing.xl,
    gap: Spacing.sm,
  },
  securityText: {
    ...Typography.small,
    color: Colors.textMuted,
  },

  // ─── Modal / Calendar / Picker Styles ───
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  calendarModal: {
    width: 340,
    maxWidth: '92%',
    backgroundColor: '#fff',
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    ...Shadows.medium,
  },
  calModalTitle: {
    ...Typography.subtitle,
    color: Colors.textPrimary,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: Spacing.md,
    fontSize: 17,
  },
  calSectionLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginBottom: 4,
    marginTop: Spacing.sm,
  },
  calScrollRow: {
    maxHeight: 40,
    marginBottom: Spacing.sm,
  },
  calScrollChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.inputBg || '#f1f5f9',
    marginRight: 6,
  },
  calScrollChipActive: {
    backgroundColor: Colors.primary,
  },
  calScrollChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  calScrollChipTextActive: {
    color: '#fff',
  },
  calWeekRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  calWeekDay: {
    width: 38,
    textAlign: 'center',
    ...Typography.small,
    color: Colors.textMuted,
    fontWeight: '600',
    paddingVertical: 4,
  },
  calDayCell: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 19,
    marginVertical: 1,
  },
  calDayText: {
    fontSize: 14,
    color: Colors.textPrimary,
  },
  calDaySelected: {
    backgroundColor: Colors.primary,
  },
  calDayTextSelected: {
    color: '#fff',
    fontWeight: '700',
  },
  calDayToday: {
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  calFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: Spacing.md,
  },
  calCancelText: {
    ...Typography.body,
    color: Colors.textMuted,
    fontWeight: '600',
  },

  // Picker modals
  pickerModal: {
    width: 320,
    maxWidth: '88%',
    backgroundColor: '#fff',
    borderRadius: BorderRadius.xl,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    maxHeight: 420,
    ...Shadows.medium,
  },
  pickerTitle: {
    ...Typography.subtitle,
    color: Colors.textPrimary,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  pickerDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    marginVertical: 2,
  },
  pickerItemActive: {
    backgroundColor: Colors.primary,
  },
  pickerItemText: {
    ...Typography.body,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  pickerItemTextActive: {
    color: '#fff',
    fontWeight: '700',
  },
  pickerCancelBtn: {
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  pickerCancelText: {
    ...Typography.body,
    color: Colors.textMuted,
    fontWeight: '600',
  },
});
