import { SelectedDay, UserData, UserSettings, UserSummary } from '../types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data && typeof data.error === 'string') {
        message = data.error;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export async function listUsers(): Promise<UserSummary[]> {
  const data = await request<{ users: UserSummary[] }>('/api/users');
  return data.users;
}

export async function createUser(name: string): Promise<UserData> {
  return request<UserData>('/api/users', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function getUser(id: string): Promise<UserData> {
  return request<UserData>(`/api/users/${encodeURIComponent(id)}`);
}

export async function saveUser(
  id: string,
  payload: { settings: UserSettings; selectedDays: SelectedDay[] }
): Promise<UserData> {
  return request<UserData>(`/api/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteUser(id: string): Promise<void> {
  await request<{ ok: boolean }>(`/api/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
