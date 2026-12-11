import { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [firms, setFirms] = useState([]);
  const [selectedFirmId, setSelectedFirmId] = useState(() => {
    const saved = localStorage.getItem('firmflow_selected_firm_id');
    return saved ? Number(saved) : null;
  });
  const [loading, setLoading] = useState(true);

  const loadSession = async () => {
    const token = localStorage.getItem('firmflow_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest('/auth/me');
      const currentUser = res.data.user;
      setUser(currentUser);

      if (currentUser.role === 'super_app_admin') {
        const firmsRes = await apiRequest('/firms?limit=100');
        setFirms(firmsRes.data || []);
      } else {
        localStorage.removeItem('firmflow_selected_firm_id');
        setSelectedFirmId(currentUser.firmId);
      }
    } catch {
      localStorage.removeItem('firmflow_token');
      localStorage.removeItem('firmflow_selected_firm_id');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  const login = async (email, password) => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    localStorage.setItem('firmflow_token', res.data.token);
    const loggedUser = res.data.user;
    setUser(loggedUser);

    if (loggedUser.role === 'super_app_admin') {
      const firmsRes = await apiRequest('/firms?limit=100');
      const list = firmsRes.data || [];
      setFirms(list);
      localStorage.removeItem('firmflow_selected_firm_id');
      setSelectedFirmId(null);
    } else {
      localStorage.removeItem('firmflow_selected_firm_id');
      setSelectedFirmId(loggedUser.firmId);
    }
    return loggedUser;
  };

  const logout = () => {
    localStorage.removeItem('firmflow_token');
    localStorage.removeItem('firmflow_selected_firm_id');
    setUser(null);
    setFirms([]);
    setSelectedFirmId(null);
  };

  const switchFirmContext = (firmId) => {
    if (user?.role !== 'super_app_admin') return;
    if (!firmId) {
      localStorage.removeItem('firmflow_selected_firm_id');
      setSelectedFirmId(null);
    } else {
      localStorage.setItem('firmflow_selected_firm_id', String(firmId));
      setSelectedFirmId(Number(firmId));
    }
  };

  const activeFirm =
    user?.role === 'super_app_admin'
      ? firms.find((f) => f.id === selectedFirmId) || null
      : user
        ? {
            id: user.firmId,
            name: user.firmName,
            base_currency_code: user.baseCurrencyCode,
            country_code: user.countryCode,
          }
        : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        firms,
        setFirms,
        selectedFirmId,
        activeFirm,
        switchFirmContext,
        login,
        logout,
        loading,
        refreshSession: loadSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
