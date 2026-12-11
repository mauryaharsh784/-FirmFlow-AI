import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function useDropdowns(categories = []) {
  const { selectedFirmId } = useAuth();
  const [options, setOptions] = useState({});
  const [loading, setLoading] = useState(true);

  const key = categories.join(',');

  useEffect(() => {
    if (!key) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    apiRequest(`/dropdowns?categories=${encodeURIComponent(key)}`)
      .then((res) => {
        if (active) setOptions(res.data || {});
      })
      .catch(() => {
        if (active) setOptions({});
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [key, selectedFirmId]);

  return { options, loading };
}
