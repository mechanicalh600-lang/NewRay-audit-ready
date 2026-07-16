/**
 * پل API ماژول بازرسی — از RayApi مشترک NewRay استفاده می‌کند (بدون Supabase Cloud)
 */
import { api, apiUrl, apiKey } from '../../../../apiClient';

export const supabase = api;
export const supabaseUrl = apiUrl;
export const supabaseAnonKey = apiKey;
