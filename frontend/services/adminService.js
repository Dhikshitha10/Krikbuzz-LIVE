import api from './api';

export async function fetchAdminOverview() {
  const { data } = await api.get('/admin/overview');
  return data;
}
