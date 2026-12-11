const API_BASE = import.meta.env.VITE_API_URL || '/api';

export async function apiRequest(path, { method = 'GET', body = null, firmId = null } = {}) {
  const token = localStorage.getItem('firmflow_token');
  const activeFirmId = firmId ?? localStorage.getItem('firmflow_selected_firm_id');

  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (activeFirmId) headers['X-Firm-Id'] = String(activeFirmId);

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({ success: false, message: 'Invalid server response' }));

  if (res.status === 401) {
    localStorage.removeItem('firmflow_token');
    localStorage.removeItem('firmflow_selected_firm_id');
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }

  if (!res.ok) {
    const err = new Error(data.message || 'Request failed');
    err.status = res.status;
    err.errors = data.errors;
    throw err;
  }

  return data;
}
