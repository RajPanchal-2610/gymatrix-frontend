import { supabase } from '@/lib/supabase';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
const API_BASE_URL = `${BACKEND_URL}/api`;

const getAuthHeaders = async () => {
    const { data } = await supabase.auth.getSession();
    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.session?.access_token}`
    };
};

export const attendanceService = {
    async getMemberAttendance(date?: string, startDate?: string, endDate?: string) {
        const headers = await getAuthHeaders();
        const queryParams = new URLSearchParams();
        if (date) queryParams.append('date', date);
        if (startDate) queryParams.append('startDate', startDate);
        if (endDate) queryParams.append('endDate', endDate);

        const response = await fetch(`${API_BASE_URL}/attendance/members?${queryParams.toString()}`, { headers });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to fetch member attendance');
        }
        return await response.json();
    },

    async getStaffAttendance(date?: string, startDate?: string, endDate?: string, staffId?: number) {
        const headers = await getAuthHeaders();
        const queryParams = new URLSearchParams();
        if (date) queryParams.append('date', date);
        if (startDate) queryParams.append('startDate', startDate);
        if (endDate) queryParams.append('endDate', endDate);
        if (staffId) queryParams.append('staffId', staffId.toString());

        const response = await fetch(`${API_BASE_URL}/attendance/staff?${queryParams.toString()}`, { headers });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to fetch staff attendance');
        }
        return await response.json();
    },

    async manualPunch(data: { user_type: 'member' | 'staff', user_id: number, punch_type: 'IN' | 'OUT', time?: string }) {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/manual-punch`, {
            method: 'POST',
            headers,
            body: JSON.stringify(data),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to perform manual punch');
        }
        return await response.json();
    },

    async getMapping(userType: 'member' | 'staff', userId: number) {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/mapping/${userType}/${userId}`, { headers });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to fetch device mapping');
        }
        return await response.json();
    },

    async saveMapping(data: { user_type: 'member' | 'staff', user_id: number, device_user_id: string }) {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/mapping`, {
            method: 'POST',
            headers,
            body: JSON.stringify(data),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to save device mapping');
        }
        return await response.json();
    },

    // Gym Attendance Config (QR + GPS Geofencing)
    async getAttendanceConfig(gymId?: number) {
        const headers = await getAuthHeaders();
        const url = gymId ? `${API_BASE_URL}/attendance/config?gymId=${gymId}` : `${API_BASE_URL}/attendance/config`;
        const response = await fetch(url, { headers });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to fetch attendance configuration');
        }
        return await response.json();
    },

    async updateAttendanceConfig(data: {
        latitude?: number | null;
        longitude?: number | null;
        radius_meters: number;
        geofence_enabled: boolean;
        gymId?: number;
    }) {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/config`, {
            method: 'PUT',
            headers,
            body: JSON.stringify(data),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to update attendance configuration');
        }
        return await response.json();
    },

    async regenerateQrToken(gymId?: number) {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/config/regenerate-token`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ gymId }),
        });
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to regenerate attendance QR');
        }
        return await response.json();
    },

    // Member Portal Attendance API
    async memberQrCheckIn(data: { qr_token: string; latitude?: number; longitude?: number }) {
        const memberToken = localStorage.getItem('gymatrix_member_token');
        if (!memberToken) {
            throw new Error('Member session expired. Please log in again.');
        }

        const response = await fetch(`${API_BASE_URL}/attendance/member-checkin`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${memberToken}`,
            },
            body: JSON.stringify(data),
        });

        const resData = await response.json();
        if (!response.ok) {
            throw new Error(resData.error || 'Failed to process QR check-in');
        }
        return resData;
    },

    async getMemberTodayAttendance() {
        const memberToken = localStorage.getItem('gymatrix_member_token');
        if (!memberToken) return null;

        const response = await fetch(`${API_BASE_URL}/attendance/member-today`, {
            headers: {
                Authorization: `Bearer ${memberToken}`,
            },
        });

        if (!response.ok) return null;
        return await response.json();
    },

    // Staff / Trainer QR Attendance API
    async staffQrCheckIn(data: { qr_token: string; latitude?: number; longitude?: number }) {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/staff-checkin`, {
            method: 'POST',
            headers,
            body: JSON.stringify(data),
        });

        const resData = await response.json();
        if (!response.ok) {
            throw new Error(resData.error || 'Failed to process staff check-in');
        }
        return resData;
    },

    async getStaffTodayAttendance() {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/staff-today`, { headers });
        if (!response.ok) return null;
        return await response.json();
    },

    // Staff Attendance Regularization & Punch Requests
    async createStaffAttendanceRequest(data: {
        request_type: 'ADD' | 'EDIT' | 'DELETE';
        attendance_id?: number | null;
        attendance_date: string;
        check_in_time?: string;
        check_out_time?: string;
        reason: string;
    }) {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/staff-requests`, {
            method: 'POST',
            headers,
            body: JSON.stringify(data),
        });

        const resData = await response.json();
        if (!response.ok) {
            throw new Error(resData.error || 'Failed to submit attendance request');
        }
        return resData;
    },

    async getMyStaffAttendanceRequests() {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/staff-requests/my`, { headers });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to fetch personal attendance requests');
        }
        return await response.json();
    },

    async getAllStaffAttendanceRequests(status?: string) {
        const headers = await getAuthHeaders();
        const url = status && status !== 'ALL'
            ? `${API_BASE_URL}/attendance/staff-requests?status=${encodeURIComponent(status)}`
            : `${API_BASE_URL}/attendance/staff-requests`;
        const response = await fetch(url, { headers });
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to fetch staff attendance requests');
        }
        return await response.json();
    },

    async reviewStaffAttendanceRequest(requestId: number, action: 'APPROVE' | 'REJECT', reviewer_note?: string) {
        const headers = await getAuthHeaders();
        const response = await fetch(`${API_BASE_URL}/attendance/staff-requests/${requestId}/review`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ action, reviewer_note }),
        });

        const resData = await response.json();
        if (!response.ok) {
            throw new Error(resData.error || 'Failed to review attendance request');
        }
        return resData;
    }
};
