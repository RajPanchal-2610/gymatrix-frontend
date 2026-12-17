import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { memberAuthService } from '@/services/memberAuthService';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

const PUBLIC_PATHS = ['/api/members/login', '/api/members/register', '/health'];

let isInstalled = false;
let lastExpiredToastAt = 0;
let handlingSupabase401 = false;

function showSessionExpiredToast() {
  const path = window.location.pathname;
  if (path === '/auth' || path === '/admin/login' || path === '/member/login') {
    return;
  }
  const now = Date.now();
  if (now - lastExpiredToastAt > 4000) {
    lastExpiredToastAt = now;
    toast.error('Session expired. Please log in again.');
  }
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function getAuthToken(input: RequestInfo | URL, init?: RequestInit): string | null {
  let headerValue: string | null = null;

  if (init?.headers) {
    if (init.headers instanceof Headers) {
      headerValue = init.headers.get('Authorization');
    } else if (Array.isArray(init.headers)) {
      const match = init.headers.find(([k]) => k.toLowerCase() === 'authorization');
      headerValue = match ? match[1] : null;
    } else {
      const record = init.headers as Record<string, string>;
      headerValue = record.Authorization || record.authorization || null;
    }
  } else if (input instanceof Request) {
    headerValue = input.headers.get('Authorization');
  }

  if (headerValue && headerValue.startsWith('Bearer ')) {
    return headerValue.slice(7).trim();
  }
  return null;
}

export function installAuthFetchInterceptor() {
  if (isInstalled || typeof window === 'undefined') return;
  isInstalled = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const response = await originalFetch(input, init);

    if (response.status !== 401) {
      return response;
    }

    const url = getRequestUrl(input);
    if (!url.startsWith(BACKEND_URL)) {
      return response;
    }

    if (PUBLIC_PATHS.some((p) => url.includes(p))) {
      return response;
    }

    const bearerToken = getAuthToken(input, init);
    const storedMemberToken = localStorage.getItem('gymatrix_member_token');
    const isMemberRequest =
      (bearerToken && storedMemberToken && bearerToken === storedMemberToken) ||
      url.includes('/api/members/') ||
      window.location.pathname.startsWith('/member');

    if (isMemberRequest) {
      if (storedMemberToken) {
        memberAuthService.logout();
        showSessionExpiredToast();
      }
      return response;
    }

    if (!handlingSupabase401) {
      handlingSupabase401 = true;
      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (data.session) {
            showSessionExpiredToast();
            return supabase.auth.signOut({ scope: 'local' });
          }
        })
        .catch(() => {})
        .finally(() => {
          setTimeout(() => {
            handlingSupabase401 = false;
          }, 1500);
        });
    }

    return response;
  };
}
