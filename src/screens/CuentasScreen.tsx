import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput, ActivityIndicator, Alert } from 'react-native';
import { supabase } from '../../supabase';
import { theme } from '../theme';

interface Account {
  id: string;
  name: string;
  currency: 'USD' | 'VES' | 'COP';
  balance: number;
}

export default function CuentasScreen() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  
  const [newName, setNewName] = useState('');
  const [newCurrency, setNewCurrency] = useState<'USD' | 'VES' | 'COP'>('USD');
  const [newBalance, setNewBalance] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchAccounts();
  }, []);

  const fetchAccounts = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from('accounts')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setAccounts(data);
    }
    setLoading(false);
  };

  const handleAddAccount = async () => {
    if (!newName.trim()) {
      Alert.alert('Error', 'El nombre de la cuenta es obligatorio.');
      return;
    }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    
    if (user) {
      const { error } = await supabase.from('accounts').insert([{
        user_id: user.id,
        name: newName,
        currency: newCurrency,
        balance: parseFloat(newBalance) || 0
      }]);

      if (!error) {
        setModalVisible(false);
        setNewName('');
        setNewBalance('');
        setNewCurrency('USD');
        fetchAccounts();
      } else {
        Alert.alert('Error', 'Hubo un problema al crear la cuenta.');
        console.error(error);
      }
    }
    setSaving(false);
  };

  const formatCurrency = (amount: number, currency: string) => {
    const symbol = currency === 'USD' ? '$' : currency === 'VES' ? 'Bs' : 'COP';
    return `${symbol} ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const renderItem = ({ item }: { item: Account }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        <Text style={styles.currencyBadge}>{item.currency}</Text>
      </View>
      <Text style={styles.cardBalance}>{formatCurrency(item.balance, item.currency)}</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Mis Cuentas</Text>
          <Text style={styles.subtitle}>Gestiona tus balances en diferentes monedas</Text>
        </View>
        <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
          <Text style={styles.addButtonText}>+ Nueva Cuenta</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 50 }} />
      ) : accounts.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={{ fontSize: 40 }}>🏦</Text>
          <Text style={styles.emptyStateTitle}>Aún no tienes cuentas</Text>
          <Text style={styles.emptyStateDesc}>Agrega tu primera cuenta bancaria, wallet o efectivo para empezar.</Text>
        </View>
      ) : (
        <FlatList
          data={accounts}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 20 }}
        />
      )}

      {/* Modal para agregar cuenta */}
      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Nueva Cuenta</Text>

            <Text style={styles.label}>Nombre de la cuenta</Text>
            <TextInput
              style={[styles.input, {outlineStyle: 'none'} as any]}
              placeholder="Ej. Banesco, Binance, Efectivo..."
              placeholderTextColor={theme.colors.textSecondary}
              value={newName}
              onChangeText={setNewName}
            />

            <Text style={styles.label}>Moneda Principal</Text>
            <View style={styles.currencySelector}>
              {(['USD', 'VES', 'COP'] as const).map(curr => (
                <TouchableOpacity
                  key={curr}
                  style={[styles.currencyBtn, newCurrency === curr && styles.currencyBtnActive]}
                  onPress={() => setNewCurrency(curr)}
                >
                  <Text style={[styles.currencyBtnText, newCurrency === curr && styles.currencyBtnTextActive]}>
                    {curr}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Saldo Inicial (Opcional)</Text>
            <TextInput
              style={[styles.input, {outlineStyle: 'none'} as any]}
              placeholder="0.00"
              placeholderTextColor={theme.colors.textSecondary}
              value={newBalance}
              onChangeText={setNewBalance}
              keyboardType="numeric"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity 
                style={styles.cancelBtn} 
                onPress={() => setModalVisible(false)}
                disabled={saving}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.saveBtn} 
                onPress={handleAddAccount}
                disabled={saving}
              >
                {saving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Guardar</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30, flexWrap: 'wrap', gap: 15 },
  title: { fontSize: 28, fontWeight: 'bold', color: theme.colors.text },
  subtitle: { fontSize: 14, color: theme.colors.textSecondary, marginTop: 5 },
  addButton: { backgroundColor: theme.colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10, elevation: 2 },
  addButtonText: { color: theme.colors.text, fontWeight: 'bold', fontSize: 15 },
  
  card: { backgroundColor: theme.colors.surface, padding: 20, borderRadius: 16, marginBottom: 15, borderWidth: 1, borderColor: theme.colors.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text },
  currencyBadge: { backgroundColor: theme.colors.surfaceLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, fontSize: 12, color: theme.colors.primaryLight, fontWeight: 'bold' },
  cardBalance: { fontSize: 28, fontWeight: '900', color: theme.colors.text },
  
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', opacity: 0.7 },
  emptyStateTitle: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text, marginTop: 15 },
  emptyStateDesc: { fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center', marginTop: 10, maxWidth: 300 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: theme.colors.surface, width: '100%', maxWidth: 450, borderRadius: 20, padding: 25, borderWidth: 1, borderColor: theme.colors.border },
  modalTitle: { fontSize: 22, fontWeight: 'bold', color: theme.colors.text, marginBottom: 20 },
  label: { fontSize: 13, fontWeight: 'bold', color: theme.colors.textSecondary, marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: theme.colors.surfaceLight, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, padding: 12, fontSize: 16, color: theme.colors.text },
  
  currencySelector: { flexDirection: 'row', gap: 10 },
  currencyBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', backgroundColor: theme.colors.surfaceLight },
  currencyBtnActive: { backgroundColor: 'rgba(139, 92, 246, 0.15)', borderColor: theme.colors.primary },
  currencyBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold' },
  currencyBtnTextActive: { color: theme.colors.primary, fontWeight: 'bold' },

  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 15, marginTop: 30 },
  cancelBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10 },
  cancelBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold', fontSize: 15 },
  saveBtn: { backgroundColor: theme.colors.primary, paddingVertical: 12, paddingHorizontal: 25, borderRadius: 10, alignItems: 'center', justifyContent: 'center', minWidth: 100 },
  saveBtnText: { color: theme.colors.text, fontWeight: 'bold', fontSize: 15 }
});
