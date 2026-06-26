// context/UserContext.js
import { createContext, useState } from 'react';

// Create Context
export const UserContext = createContext();

// Provider Component
export const UserProvider = ({ children }) => {
    const [userEmail, setUserEmail] = useState(null);
    const [userRole, setUserRole] = useState('patient'); // 'patient' or 'doctor'

    return (
        <UserContext.Provider value={{ userEmail, setUserEmail, userRole, setUserRole }}>
            {children}
        </UserContext.Provider>
    );
};
