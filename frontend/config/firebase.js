// config/firebase.js
// Firebase configuration for PVMA

import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

// Firebase project configuration
const firebaseConfig = {
    apiKey: 'AIzaSyAnPRvZQFrIhNxxqh5tdBhnSc1Xu9i4x40',
    authDomain: 'pre-visit-medical-assist-a92ed.firebaseapp.com',
    databaseURL: 'https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com',
    projectId: 'pre-visit-medical-assist-a92ed',
    storageBucket: 'pre-visit-medical-assist-a92ed.firebasestorage.app',
    messagingSenderId: '173160758523',
    appId: '1:173160758523:web:21d3f69073d2512761445e',
    measurementId: 'G-SE7543XKEH',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Firebase Auth
export const auth = getAuth(app);

// Base URL for Realtime Database REST API
export const FIREBASE_URL = 'https://pre-visit-medical-assist-a92ed-default-rtdb.firebaseio.com';

// --- REST API Helpers ---

export const firebaseGet = async (path) => {
    const response = await fetch(`${FIREBASE_URL}/${path}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
};

export const firebasePost = async (path, data) => {
    const response = await fetch(`${FIREBASE_URL}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
};

export const firebasePut = async (path, data) => {
    const response = await fetch(`${FIREBASE_URL}/${path}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
};

export const firebasePatch = async (path, data) => {
    const response = await fetch(`${FIREBASE_URL}/${path}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
};

export const firebaseDelete = async (path) => {
    const response = await fetch(`${FIREBASE_URL}/${path}`, { method: 'DELETE' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return true;
};

// Find user by email in a collection
export const findUserByEmail = async (collection, email) => {
    const data = await firebaseGet(`${collection}.json`);
    if (!data) return null;
    for (const key in data) {
        if (data[key].Email?.toLowerCase().trim() === email.toLowerCase().trim()) {
            return { key, user: data[key] };
        }
    }
    return null;
};
