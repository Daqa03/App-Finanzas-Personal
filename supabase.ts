import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://kkqndhmcwqzgatahvhxo.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtrcW5kaG1jd3F6Z2F0YWh2aHhvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc2NjkwODMsImV4cCI6MjA5MzI0NTA4M30.Dm9KZOtOYBjqCqFovtuR1UeXVxxURxiOuiEtzTHR6jo';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);