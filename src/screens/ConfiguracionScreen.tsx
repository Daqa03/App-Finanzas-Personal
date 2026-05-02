import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { supabase } from '../../supabase';
import { theme } from '../theme';

interface Rate {
  id?: string;
  target_currency: 'VES' | 'COP';
  rate: number;
  updated_at?: string;
}

export default function ConfiguracionScreen() {
  const [loading, setLoading] = useState(true);
  const [savingRates, setSavingRates] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  
  const [mainCurrency, setMainCurrency] = useState<'USD'|'VES'|'COP'>('USD');

  const [rateVES, setRateVES] = useState<Rate>({ target_currency: 'VES', rate: 0 });
  const [rateCOP, setRateCOP] = useState<Rate>({ target_currency: 'COP', rate: 0 });

  const [inputVES, setInputVES] = useState('');
  const [inputCOP, setInputCOP] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Fetch Rates
    const { data: rates } = await supabase.from('exchange_rates').select('*').eq('user_id', user.id);
    if (rates && rates.length > 0) {
      const ves = rates.find(r => r.target_currency === 'VES');
      const cop = rates.find(r => r.target_currency === 'COP');
      if (ves) { setRateVES(ves as Rate); setInputVES(ves.rate.toString()); }
      if (cop) { setRateCOP(cop as Rate); setInputCOP(cop.rate.toString()); }
    }

    // Fetch Settings
    const { data: settings } = await supabase.from('user_settings').select('main_currency').eq('user_id', user.id).single();
    if (settings && settings.main_currency) {
      setMainCurrency(settings.main_currency as 'USD'|'VES'|'COP');
    }

    setLoading(false);
  };

  const handleSaveRate = async (currency: 'VES' | 'COP', inputValue: string, currentRate: Rate) => {
    const newRate = parseFloat(inputValue);
    if (isNaN(newRate) || newRate <= 0) return Alert.alert('Error', 'Ingresa una tasa válida mayor a 0');

    setSavingRates(true);
    const { data: { user } } = await supabase.auth.getUser();
    
    if (user) {
      let error;
      if (currentRate.id) {
        const res = await supabase.from('exchange_rates').update({ rate: newRate, updated_at: new Date().toISOString() }).eq('id', currentRate.id);
        error = res.error;
      } else {
        const res = await supabase.from('exchange_rates').insert([{ user_id: user.id, base_currency: 'USD', target_currency: currency, rate: newRate }]);
        error = res.error;
      }

      if (!error) {
        Alert.alert('Éxito', `Tasa de ${currency} actualizada correctamente.`);
        fetchData();
      } else {
        Alert.alert('Error', 'No se pudo guardar la tasa.');
      }
    }
    setSavingRates(false);
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      // Intentamos actualizar, si no existe insertamos
      const { error } = await supabase.from('user_settings').upsert({ user_id: user.id, main_currency: mainCurrency });
      if (!error) {
        Alert.alert('Éxito', 'Configuración guardada correctamente.');
      } else {
        Alert.alert('Error', 'Ejecuta el SQL proporcionado para crear user_settings si aún no lo has hecho.');
      }
    }
    setSavingSettings(false);
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Nunca';
    const d = new Date(dateString);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Configuración</Text>
          <Text style={styles.subtitle}>Preferencias y Tasas de Cambio</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 50 }} />
      ) : (
        <View style={styles.cardsContainer}>
          
          {/* Preferencias de Moneda */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>⚙️ Preferencias</Text>
            </View>
            <Text style={styles.label}>Moneda Principal (Dashboard)</Text>
            
            <View style={styles.currencySelector}>
              {(['USD', 'VES', 'COP'] as const).map(curr => (
                <TouchableOpacity
                  key={curr}
                  style={[styles.currencyBtn, mainCurrency === curr && styles.currencyBtnActive]}
                  onPress={() => setMainCurrency(curr)}
                >
                  <Text style={[styles.currencyBtnText, mainCurrency === curr && styles.currencyBtnTextActive]}>
                    {curr}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveSettings} disabled={savingSettings}>
              {savingSettings ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Guardar Preferencias</Text>}
            </TouchableOpacity>
          </View>

          {/* Tasas Manuales */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>🇻🇪 Tasa Bolívar (VES)</Text>
              <Text style={styles.lastUpdated}>Actualizado: {formatDate(rateVES.updated_at)}</Text>
            </View>
            <View style={styles.inputRow}>
              <Text style={styles.currencyPrefix}>1 USD =</Text>
              <TextInput style={[styles.input, {outlineStyle: 'none'} as any]} value={inputVES} onChangeText={setInputVES} keyboardType="numeric" />
              <Text style={styles.currencySuffix}>Bs</Text>
            </View>
            <TouchableOpacity style={styles.saveBtn} onPress={() => handleSaveRate('VES', inputVES, rateVES)} disabled={savingRates}>
              <Text style={styles.saveBtnText}>Actualizar VES</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>🇨🇴 Tasa Peso (COP)</Text>
              <Text style={styles.lastUpdated}>Actualizado: {formatDate(rateCOP.updated_at)}</Text>
            </View>
            <View style={styles.inputRow}>
              <Text style={styles.currencyPrefix}>1 USD =</Text>
              <TextInput style={[styles.input, {outlineStyle: 'none'} as any]} value={inputCOP} onChangeText={setInputCOP} keyboardType="numeric" />
              <Text style={styles.currencySuffix}>COP</Text>
            </View>
            <TouchableOpacity style={styles.saveBtn} onPress={() => handleSaveRate('COP', inputCOP, rateCOP)} disabled={savingRates}>
              <Text style={styles.saveBtnText}>Actualizar COP</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 40 }} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  title: { fontSize: 28, fontWeight: 'bold', color: theme.colors.text },
  subtitle: { fontSize: 14, color: theme.colors.textSecondary, marginTop: 5 },
  
  cardsContainer: { gap: 20 },
  
  card: { backgroundColor: theme.colors.surface, padding: 25, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text },
  lastUpdated: { fontSize: 12, color: theme.colors.textSecondary },
  
  label: { fontSize: 14, fontWeight: 'bold', color: theme.colors.textSecondary, marginBottom: 15 },
  
  currencySelector: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  currencyBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', backgroundColor: theme.colors.surfaceLight },
  currencyBtnActive: { backgroundColor: 'rgba(139, 92, 246, 0.15)', borderColor: theme.colors.primary },
  currencyBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold' },
  currencyBtnTextActive: { color: theme.colors.primary, fontWeight: 'bold' },

  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surfaceLight, borderRadius: 12, paddingHorizontal: 15, borderWidth: 1, borderColor: theme.colors.border },
  currencyPrefix: { fontSize: 18, fontWeight: 'bold', color: theme.colors.textSecondary, marginRight: 10 },
  currencySuffix: { fontSize: 18, fontWeight: 'bold', color: theme.colors.textSecondary, marginLeft: 10 },
  input: { flex: 1, paddingVertical: 15, fontSize: 22, fontWeight: 'bold', color: theme.colors.primary, textAlign: 'right' },
  
  saveBtn: { backgroundColor: theme.colors.primary, paddingVertical: 15, borderRadius: 12, alignItems: 'center', marginTop: 20 },
  saveBtnText: { color: theme.colors.text, fontWeight: 'bold', fontSize: 16 },
});