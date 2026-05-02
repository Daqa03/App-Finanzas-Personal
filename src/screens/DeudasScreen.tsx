import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput, ActivityIndicator, Alert, Platform } from 'react-native';
import { supabase } from '../../supabase';
import { theme } from '../theme';

interface Debt {
  id: string;
  type: 'RECEIVABLE' | 'PAYABLE';
  person_name: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'PARTIAL' | 'PAID';
  due_date: string;
}

interface Account {
  id: string;
  name: string;
  currency: string;
  balance: number;
}

export default function DeudasScreen() {
  const [debts, setDebts] = useState<Debt[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'RECEIVABLE' | 'PAYABLE'>('RECEIVABLE');
  
  // Modals
  const [modalVisible, setModalVisible] = useState(false);
  const [payModal, setPayModal] = useState(false);
  const [saving, setSaving] = useState(false);
  
  // Form State
  const [personName, setPersonName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'VES' | 'COP'>('USD');

  // Pay State
  const [selectedDebt, setSelectedDebt] = useState<Debt | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Fetch Debts
    const { data: dData } = await supabase.from('debts').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    if (dData) setDebts(dData as Debt[]);

    // Fetch Accounts
    const { data: aData } = await supabase.from('accounts').select('*').eq('user_id', user.id);
    if (aData) {
      setAccounts(aData);
      if (aData.length > 0) setSelectedAccountId(aData[0].id);
    }

    setLoading(false);
  };

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const handleSaveDebt = async () => {
    if (!personName) return showAlert('Error', 'Ingresa el nombre de la persona');
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) return showAlert('Error', 'Ingresa un monto válido');

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    
    if (user) {
      const { error } = await supabase.from('debts').insert([{
        user_id: user.id,
        type: activeTab,
        person_name: personName,
        amount: parseFloat(amount),
        currency: currency,
        status: 'PENDING'
      }]);

      if (!error) {
        setModalVisible(false);
        setPersonName('');
        setAmount('');
        setCurrency('USD');
        fetchData();
      } else {
        showAlert('Error', 'No se pudo guardar la deuda.');
      }
    }
    setSaving(false);
  };

  const openPayModal = (debt: Debt) => {
    setSelectedDebt(debt);
    setPayModal(true);
  };

  const confirmPayment = async () => {
    if (!selectedDebt) return;
    if (!selectedAccountId) {
      showAlert('Error', 'Por favor, selecciona una cuenta haciendo clic en uno de los botones de arriba.');
      return;
    }

    const account = accounts.find(a => a.id === selectedAccountId);
    if (!account) return;

    // Validación de Saldo (solo si es una deuda que debo pagar)
    if (selectedDebt.type === 'PAYABLE') {
      // Advertencia estricta si no tiene saldo suficiente
      if (Number(account.balance) < Number(selectedDebt.amount)) {
        showAlert(
          'Saldo Insuficiente',
          `No tienes suficiente dinero en la cuenta "${account.name}". Tienes ${account.balance} y necesitas ${selectedDebt.amount}.`
        );
        return;
      }
    }

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();

    if (user) {
      // 1. Crear Transacción para reflejarlo en el historial
      const txType = selectedDebt.type === 'RECEIVABLE' ? 'INCOME' : 'EXPENSE';
      const desc = selectedDebt.type === 'RECEIVABLE' ? `Cobro de deuda a ${selectedDebt.person_name}` : `Pago de deuda a ${selectedDebt.person_name}`;

      const { error: txError } = await supabase.from('transactions').insert([{
        user_id: user.id,
        account_id: selectedAccountId,
        type: txType,
        amount: selectedDebt.amount,
        currency: account.currency, // Lo guardamos en la moneda de la cuenta para mantener integridad
        description: desc,
        date: new Date().toISOString()
      }]);

      if (!txError) {
        // 2. Actualizar balance de la cuenta
        const newBalance = txType === 'INCOME' ? account.balance + selectedDebt.amount : account.balance - selectedDebt.amount;
        await supabase.from('accounts').update({ balance: newBalance }).eq('id', selectedAccountId);

        // 3. Marcar deuda como pagada
        await supabase.from('debts').update({ status: 'PAID' }).eq('id', selectedDebt.id);

        setPayModal(false);
        fetchData();
      }
    }
    setSaving(false);
  };

  const formatCurrency = (val: number, curr: string) => {
    const symbol = curr === 'USD' ? '$' : curr === 'VES' ? 'Bs' : 'COP';
    return `${symbol} ${val.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  };

  const filteredDebts = debts.filter(d => d.type === activeTab && d.status !== 'PAID');
  const totalAmount = filteredDebts.reduce((acc, curr) => acc + (curr.currency === 'USD' ? curr.amount : 0), 0);

  const renderItem = ({ item }: { item: Debt }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{item.person_name}</Text>
        <TouchableOpacity 
          style={styles.payBtn}
          onPress={() => openPayModal(item)}
        >
          <Text style={styles.payBtnText}>Saldar</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardAmount}>{formatCurrency(item.amount, item.currency)}</Text>
        <Text style={styles.statusBadge}>{item.status === 'PENDING' ? 'Pendiente' : item.status}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Deudas</Text>
          <Text style={styles.subtitle}>Gestión de Cuentas por Cobrar y Pagar</Text>
        </View>
        <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
          <Text style={styles.addButtonText}>+ Añadir Registro</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabsContainer}>
        <TouchableOpacity style={[styles.tab, activeTab === 'RECEIVABLE' && styles.tabActive]} onPress={() => setActiveTab('RECEIVABLE')}>
          <Text style={[styles.tabText, activeTab === 'RECEIVABLE' && styles.tabTextActive]}>Me Deben (Cobrar)</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, activeTab === 'PAYABLE' && styles.tabActive]} onPress={() => setActiveTab('PAYABLE')}>
          <Text style={[styles.tabText, activeTab === 'PAYABLE' && styles.tabTextActive]}>Yo Debo (Pagar)</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.summaryBox}>
        <Text style={styles.summaryLabel}>Total Pendiente ({activeTab === 'RECEIVABLE' ? 'Por Cobrar' : 'Por Pagar'}) en USD:</Text>
        <Text style={[styles.summaryAmount, { color: activeTab === 'RECEIVABLE' ? theme.colors.success : theme.colors.danger }]}>
          {formatCurrency(totalAmount, 'USD')}
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 50 }} />
      ) : filteredDebts.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={{ fontSize: 40 }}>🤝</Text>
          <Text style={styles.emptyStateTitle}>Todo al día</Text>
          <Text style={styles.emptyStateDesc}>No tienes deudas pendientes en esta categoría.</Text>
        </View>
      ) : (
        <FlatList
          data={filteredDebts}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 20 }}
        />
      )}

      {/* Modal: Crear Deuda */}
      <Modal visible={modalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {activeTab === 'RECEIVABLE' ? 'Nueva Cuenta por Cobrar' : 'Nueva Cuenta por Pagar'}
            </Text>

            <Text style={styles.label}>Nombre de la persona o entidad</Text>
            <TextInput style={[styles.input, {outlineStyle: 'none'} as any]} placeholder="Ej. Juan Pérez" value={personName} onChangeText={setPersonName} />

            <Text style={styles.label}>Monto</Text>
            <TextInput style={[styles.input, {outlineStyle: 'none'} as any]} placeholder="0.00" value={amount} onChangeText={setAmount} keyboardType="numeric" />

            <Text style={styles.label}>Moneda</Text>
            <View style={styles.currencySelector}>
              {(['USD', 'VES', 'COP'] as const).map(curr => (
                <TouchableOpacity key={curr} style={[styles.currencyBtn, currency === curr && styles.currencyBtnActive]} onPress={() => setCurrency(curr)}>
                  <Text style={[styles.currencyBtnText, currency === curr && styles.currencyBtnTextActive]}>{curr}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}><Text style={styles.cancelBtnText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveDebt} disabled={saving}>
                {saving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Guardar</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal: Saldar Deuda */}
      <Modal visible={payModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { marginTop: 'auto', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }]}>
            <Text style={styles.modalTitle}>Saldar Deuda</Text>
            
            <Text style={styles.label}>
              {activeTab === 'RECEIVABLE' 
                ? `¿A qué cuenta ingresará el pago de ${formatCurrency(selectedDebt?.amount || 0, selectedDebt?.currency || 'USD')} de ${selectedDebt?.person_name}?`
                : `¿Desde qué cuenta vas a pagar los ${formatCurrency(selectedDebt?.amount || 0, selectedDebt?.currency || 'USD')} a ${selectedDebt?.person_name}?`
              }
            </Text>

            <View style={styles.chipsContainer}>
              {accounts.map(acc => (
                <TouchableOpacity key={acc.id} style={[styles.chip, selectedAccountId === acc.id && styles.chipActive]} onPress={() => setSelectedAccountId(acc.id)}>
                  <Text style={[styles.chipText, selectedAccountId === acc.id && styles.chipTextActive]}>
                    {acc.name} ({formatCurrency(acc.balance, acc.currency)})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setPayModal(false)}><Text style={styles.cancelBtnText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={confirmPayment} disabled={saving}>
                {saving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Confirmar</Text>}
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
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 15 },
  title: { fontSize: 28, fontWeight: 'bold', color: theme.colors.text },
  subtitle: { fontSize: 14, color: theme.colors.textSecondary, marginTop: 5 },
  addButton: { backgroundColor: theme.colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  addButtonText: { color: '#FFF', fontWeight: 'bold' },
  tabsContainer: { flexDirection: 'row', backgroundColor: theme.colors.surfaceLight, borderRadius: 12, padding: 4, marginBottom: 20 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: theme.colors.surface },
  tabText: { color: theme.colors.textSecondary, fontWeight: 'bold' },
  tabTextActive: { color: theme.colors.primaryLight },
  summaryBox: { backgroundColor: theme.colors.surface, padding: 20, borderRadius: 16, marginBottom: 20, borderWidth: 1, borderColor: theme.colors.border },
  summaryLabel: { color: theme.colors.textSecondary, fontSize: 14, fontWeight: 'bold' },
  summaryAmount: { fontSize: 28, fontWeight: '900', marginTop: 5 },
  card: { backgroundColor: theme.colors.surface, padding: 20, borderRadius: 16, marginBottom: 15, borderWidth: 1, borderColor: theme.colors.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text },
  payBtn: { backgroundColor: 'rgba(16, 185, 129, 0.15)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  payBtnText: { color: theme.colors.success, fontWeight: 'bold', fontSize: 12 },
  cardBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  cardAmount: { fontSize: 24, fontWeight: '900', color: theme.colors.text },
  statusBadge: { color: theme.colors.warning, fontWeight: 'bold', fontSize: 13, backgroundColor: 'rgba(245, 158, 11, 0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', opacity: 0.7 },
  emptyStateTitle: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text, marginTop: 15 },
  emptyStateDesc: { fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center', marginTop: 10, maxWidth: 300 },
  
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  modalContent: { backgroundColor: theme.colors.surface, borderRadius: 24, padding: 25, width: '100%', maxWidth: 400, alignSelf: 'center' },
  modalTitle: { fontSize: 22, fontWeight: 'bold', color: theme.colors.text, marginBottom: 20 },
  label: { fontSize: 13, fontWeight: 'bold', color: theme.colors.textSecondary, marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: theme.colors.surfaceLight, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, padding: 12, fontSize: 16, color: theme.colors.text },
  currencySelector: { flexDirection: 'row', gap: 10 },
  currencyBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', backgroundColor: theme.colors.surfaceLight },
  currencyBtnActive: { backgroundColor: 'rgba(139, 92, 246, 0.15)', borderColor: theme.colors.primary },
  currencyBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold' },
  currencyBtnTextActive: { color: theme.colors.primary, fontWeight: 'bold' },
  
  chipsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceLight },
  chipActive: { backgroundColor: 'rgba(139, 92, 246, 0.15)', borderColor: theme.colors.primary },
  chipText: { color: theme.colors.textSecondary, fontSize: 13 },
  chipTextActive: { color: theme.colors.primary, fontWeight: 'bold' },

  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 15, marginTop: 30 },
  cancelBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10 },
  cancelBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold', fontSize: 15 },
  saveBtn: { backgroundColor: theme.colors.primary, paddingVertical: 12, paddingHorizontal: 25, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { color: theme.colors.text, fontWeight: 'bold', fontSize: 15 }
});
