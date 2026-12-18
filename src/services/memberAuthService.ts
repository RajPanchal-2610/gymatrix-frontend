const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

const TOKEN_KEY = 'gymatrix_member_token';
const DATA_KEY = 'gymatrix_member_data';

function isTokenExpired(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

export interface MemberGymOption {
  member_id: number;
  gym_id: number;
  gym_name: string;
  gym_logo?: string | null;
  member_status?: string;
}

export interface MemberSessionData {
  id: number;
  full_name: string;
  phone: string;
  email?: string;
  image_url?: string;
  gym_id: number;
  gym_name: string;
  gym_logo?: string;
  gym_phone?: string;
  gym_address?: string;
  status: string;
  expiry_date?: string;
  plan_name?: string;
  upi_settings?: {
    upi_id?: string;
    upi_name?: string;
    qr_url?: string;
  };
}

export const memberAuthService = {
  getStoredToken(): string | null {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    if (isTokenExpired(token)) {
      this.logout();
      return null;
    }
    return token;
  },

  getStoredMember(): MemberSessionData | null {
    const raw = localStorage.getItem(DATA_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  isLoggedIn(): boolean {
    return !!this.getStoredToken();
  },

  saveSession(token: string, member: MemberSessionData) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(DATA_KEY, JSON.stringify(member));
    window.dispatchEvent(new Event('member-auth-changed'));
  },

  logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(DATA_KEY);
    window.dispatchEvent(new Event('member-auth-changed'));
  },

  async login(phone: string, password: string): Promise<{ token: string; member: MemberSessionData }> {
    const res = await fetch(`${BACKEND_URL}/api/members/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, password }),
    });

    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data.error || 'Login failed');
      err.needsRegistration = data.needsRegistration;
      throw err;
    }

    this.saveSession(data.token, data.member);
    return data;
  },

  async register(params: {
    phone: string;
    password: string;
    fullName?: string;
    email?: string;
    gymId?: number;
    autoLogin?: boolean;
  }): Promise<{ token: string; member: MemberSessionData }> {
    const res = await fetch(`${BACKEND_URL}/api/members/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Registration failed');
    }

    if (params.autoLogin) {
      this.saveSession(data.token, data.member);
    }
    return data;
  },

  async getDashboardData() {
    const token = this.getStoredToken();
    if (!token) throw new Error('Not authenticated');

    const res = await fetch(`${BACKEND_URL}/api/members/dashboard`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await res.json();
    if (!res.ok) {
      const isGymBlocked =
        res.status === 403 &&
        (data.code === 'GYM_SUBSCRIPTION_INACTIVE' ||
          data.code === 'GYM_INACTIVE' ||
          data.code === 'GYM_NOT_FOUND');

      if (res.status === 401 || isGymBlocked) {
        this.logout();
      }
      const err: any = new Error(data.error || 'Failed to fetch dashboard data');
      err.code = data.code;
      throw err;
    }

    return data;
  },

  async switchGym(gymId: number): Promise<{ token: string; member: MemberSessionData; available_gyms?: MemberGymOption[] }> {
    const token = this.getStoredToken();
    if (!token) throw new Error('Not authenticated');

    const res = await fetch(`${BACKEND_URL}/api/members/switch-gym`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ gymId }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to switch gym');
    }

    this.saveSession(data.token, data.member);
    return data;
  },

  async changePassword(currentPassword: string, newPassword: string) {
    const token = this.getStoredToken();
    if (!token) throw new Error('Not authenticated');

    const res = await fetch(`${BACKEND_URL}/api/members/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to change password');
    }

    return data;
  },

  async submitPaymentReference(params: {
    invoiceId?: number;
    amount: number;
    utrNumber: string;
    planName?: string;
  }) {
    const token = this.getStoredToken();
    if (!token) throw new Error('Not authenticated');

    const res = await fetch(`${BACKEND_URL}/api/members/submit-payment-reference`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to submit payment reference');
    }

    return data;
  },
};
