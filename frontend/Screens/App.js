// Screens/App.js
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

// Screens
import ChatScreen from './ChatScreen';
import ConsultationHistoryScreen from './ConsultationHistoryScreen';
import ConsultationReportScreen from './ConsultationReportScreen';
import DoctorDashboard from './DoctorDashboard';
import DoctorPatientDetail from './DoctorPatientDetail';
import ForgotPasswordScreen from './ForgotPasswordScreen';
import LoginScreen from './LoginScreen';
import PatientDashboard from './PatientDashboard';
import ProfileScreen from './ProfileScreen';
import SignupScreen from './Signup';
import SoapScreen from './SoapScreen';

// Context
import { UserProvider } from '../context/UserContext';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <UserProvider>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="login" component={LoginScreen} />
        <Stack.Screen name="signup" component={SignupScreen} />
        <Stack.Screen name="forgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="Patient" component={PatientDashboard} />
        <Stack.Screen name="Doctor" component={DoctorDashboard} />
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen name="SOAP" component={SoapScreen} />
        <Stack.Screen name="detail" component={DoctorPatientDetail} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="History" component={ConsultationHistoryScreen} />
        <Stack.Screen name="Report" component={ConsultationReportScreen} />
      </Stack.Navigator>
    </UserProvider>
  );
}
