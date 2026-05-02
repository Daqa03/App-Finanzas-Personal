import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput, ActivityIndicator, Alert, ScrollView, Platform } from 'react-native';
import { supabase } from '../../supabase';
import { theme } from '../theme';

interface Transaction {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: number;
  currency: string;
  description: string;
  date: string;
  category_id?: string;
  account_id: string;
  to_account_id?: string;
  to_amount?: number;
  exchange_rate?: number;
}

interface Account {
  id: string;
  name: string;
  currency: string;
  balance: number;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
  parent_id?: string | null;
}

export default function MovimientosScreen() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  
  // Form State
  const [txType, setTxType] = useState<'EXPENSE' | 'INCOME' | 'TRANSFER'>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  
  // Transfer Form State
  const [toAccountId, setToAccountId] = useState('');
  const [toAmount, setToAmount] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Fetch Transactions (without joins to avoid foreign key ambiguity errors)
    const { data: txData } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('date', { ascending: false });
    
    if (txData) setTransactions(txData as any[]);

    // Fetch Accounts
    const { data: accData } = await supabase.from('accounts').select('*').eq('user_id', user.id);
    if (accData) {
      setAccounts(accData);
      if (accData.length > 0) {
        setSelectedAccountId(accData[0].id);
        if (accData.length > 1) setToAccountId(accData[1].id);
      }
    }

    // Fetch Categories
    const { data: catData } = await supabase.from('categories').select('*').or(`user_id.eq.${user.id},user_id.is.null`).order('name');
    if (catData) setCategories(catData);

    setLoading(false);
  };

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const handleSaveTransaction = async () => {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) return showAlert('Error', 'Ingresa un monto válido.');
    if (!selectedAccountId) return showAlert('Error', 'Selecciona una cuenta de origen.');

    if (txType !== 'TRANSFER' && !selectedCategoryId) return showAlert('Error', 'Selecciona una categoría.');

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    
    if (user) {
      const sourceAccount = accounts.find(a => a.id === selectedAccountId);
      const parsedAmount = parseFloat(amount);
      
      let txData: any = {
        user_id: user.id,
        account_id: selectedAccountId,
        type: txType,
        amount: parsedAmount,
        currency: sourceAccount?.currency || 'USD',
        description,
        date: new Date().toISOString()
      };

      if (txType === 'TRANSFER') {
        const destAccount = accounts.find(a => a.id === toAccountId);
        const parsedToAmount = parseFloat(toAmount);
        if (selectedAccountId === toAccountId) {
          showAlert('Error', 'La cuenta origen y destino no pueden ser la misma.');
          setSaving(false);
          return;
        }
        if (!toAccountId || !destAccount) {
          showAlert('Error', 'Selecciona una cuenta de destino.');
          setSaving(false);
          return;
        }
        if (isNaN(parsedToAmount) || parsedToAmount <= 0) {
          showAlert('Error', 'Ingresa un monto de destino válido.');
          setSaving(false);
          return;
        }
        
        const exchangeRate = parsedToAmount / parsedAmount;

        // Optionally, find the "Cambio de Divisas" category if you want to categorize it
        const exchangeCat = categories.find(c => c.name.toLowerCase().includes('cambio de divisas'));
        if (exchangeCat) txData.category_id = exchangeCat.id;

        txData.to_account_id = toAccountId;
        txData.to_amount = parsedToAmount;
        txData.exchange_rate = exchangeRate;

      } else {
        txData.category_id = selectedCategoryId;
      }

      const { error: txError } = await supabase.from('transactions').insert([txData]);

      if (!txError) {
        // Update Account Balances
        if (txType === 'TRANSFER') {
          const destAccount = accounts.find(a => a.id === toAccountId);
          await supabase.from('accounts').update({ balance: (sourceAccount?.balance || 0) - parsedAmount }).eq('id', selectedAccountId);
          await supabase.from('accounts').update({ balance: (destAccount?.balance || 0) + parseFloat(toAmount) }).eq('id', toAccountId);
        } else {
          const newBalance = txType === 'INCOME' 
            ? (sourceAccount?.balance || 0) + parsedAmount 
            : (sourceAccount?.balance || 0) - parsedAmount;
          await supabase.from('accounts').update({ balance: newBalance }).eq('id', selectedAccountId);
        }

        setModalVisible(false);
        setAmount('');
        setToAmount('');
        setDescription('');
        setSelectedCategoryId('');
        fetchData();
      } else {
        showAlert('Error', 'No se pudo guardar el movimiento.');
      }
    }
    setSaving(false);
  };

  const getCategoryDisplay = (catId?: string) => {
    if (!catId) return { name: 'Sin Categoría', color: theme.colors.textSecondary };
    const cat = categories.find(c => c.id === catId);
    if (!cat) return { name: 'Transferencia', color: theme.colors.primary };
    
    if (cat.parent_id) {
      const parent = categories.find(c => c.id === cat.parent_id);
      return { 
        name: parent ? `${parent.name} - ${cat.name}` : cat.name,
        color: parent?.color || cat.color
      };
    }
    return { name: cat.name, color: cat.color };
  };

  const formatDate = (dateString: string) => {
    const d = new Date(dateString);
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
  };

  const formatCurrency = (amount: number, currency: string) => {
    const symbol = currency === 'USD' ? '$' : currency === 'VES' ? 'Bs' : 'COP';
    return `${symbol} ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const renderItem = ({ item }: { item: Transaction }) => {
    if (item.type === 'TRANSFER') {
      const srcAcc = accounts.find(a => a.id === item.account_id);
      const dstAcc = accounts.find(a => a.id === item.to_account_id);
      
      return (
        <View style={styles.txCard}>
          <View style={[styles.colorIndicator, { backgroundColor: theme.colors.primaryLight }]} />
          <View style={styles.txInfo}>
            <Text style={styles.txCategory}>🔄 Cambio de Divisas</Text>
            <Text style={styles.txDesc}>{srcAcc?.name} {'->'} {dstAcc?.name}</Text>
          </View>
          <View style={styles.txAmountContainer}>
            <Text style={[styles.txAmount, { color: theme.colors.text }]}>
              -{formatCurrency(item.amount, item.currency)} | +{formatCurrency(item.to_amount || 0, dstAcc?.currency || 'USD')}
            </Text>
            <Text style={styles.txDate}>Tasa: {item.exchange_rate?.toFixed(2)}</Text>
            <Text style={styles.txDate}>{formatDate(item.date)}</Text>
          </View>
        </View>
      );
    }

    const isIncome = item.type === 'INCOME';
    const catDisplay = getCategoryDisplay(item.category_id);
    const acc = accounts.find(a => a.id === item.account_id);
    
    return (
      <View style={styles.txCard}>
        <View style={[styles.colorIndicator, { backgroundColor: catDisplay.color }]} />
        <View style={styles.txInfo}>
          <Text style={styles.txCategory}>{catDisplay.name}</Text>
          <Text style={styles.txDesc}>{item.description || acc?.name}</Text>
        </View>
        <View style={styles.txAmountContainer}>
          <Text style={[styles.txAmount, { color: isIncome ? theme.colors.success : theme.colors.text }]}>
            {isIncome ? '+' : '-'}{formatCurrency(item.amount, item.currency)}
          </Text>
          <Text style={styles.txDate}>{formatDate(item.date)}</Text>
        </View>
      </View>
    );
  };

  const filteredCategories = categories.filter(c => c.type === txType);

  const calculateImplicitRate = () => {
    if (amount && toAmount && !isNaN(Number(amount)) && !isNaN(Number(toAmount))) {
      return (parseFloat(toAmount) / parseFloat(amount)).toFixed(2);
    }
    return '0.00';
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Movimientos</Text>
          <Text style={styles.subtitle}>Historial detallado de todas tus cuentas</Text>
        </View>
        <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
          <Text style={styles.addButtonText}>+ Registrar</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 50 }} />
      ) : transactions.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={{ fontSize: 40 }}>💸</Text>
          <Text style={styles.emptyStateTitle}>Sin movimientos</Text>
          <Text style={styles.emptyStateDesc}>Registra tu primer gasto, ingreso o cambio de divisas.</Text>
        </View>
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 20 }}
        />
      )}

      {/* Modal Agregar Movimiento */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalContent}>
            <Text style={styles.modalTitle}>Nuevo Movimiento</Text>

            <View style={styles.typeSelector}>
              <TouchableOpacity style={[styles.typeBtn, txType === 'EXPENSE' && { backgroundColor: theme.colors.danger }]} onPress={() => { setTxType('EXPENSE'); setSelectedCategoryId(''); }}>
                <Text style={[styles.typeBtnText, txType === 'EXPENSE' && { color: '#FFF' }]}>Gasto</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.typeBtn, txType === 'INCOME' && { backgroundColor: theme.colors.success }]} onPress={() => { setTxType('INCOME'); setSelectedCategoryId(''); }}>
                <Text style={[styles.typeBtnText, txType === 'INCOME' && { color: '#FFF' }]}>Ingreso</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.typeBtn, txType === 'TRANSFER' && { backgroundColor: theme.colors.primaryLight }]} onPress={() => { setTxType('TRANSFER'); }}>
                <Text style={[styles.typeBtnText, txType === 'TRANSFER' && { color: '#FFF' }]}>Cambio (Transfer)</Text>
              </TouchableOpacity>
            </View>

            {txType === 'TRANSFER' ? (
              <>
                <Text style={styles.label}>De (Cuenta Origen)</Text>
                <View style={styles.chipsContainer}>
                  {accounts.map(acc => (
                    <TouchableOpacity key={acc.id} style={[styles.chip, selectedAccountId === acc.id && styles.chipActive]} onPress={() => setSelectedAccountId(acc.id)}>
                      <Text style={[styles.chipText, selectedAccountId === acc.id && styles.chipTextActive]}>{acc.name} ({acc.currency})</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Monto a Extraer (Enviado)</Text>
                <TextInput style={[styles.input, {outlineStyle: 'none', fontSize: 24, fontWeight: 'bold'} as any]} placeholder="0.00" value={amount} onChangeText={setAmount} keyboardType="numeric" />

                <View style={{ marginVertical: 15, alignItems: 'center' }}><Text style={{ fontSize: 24 }}>⬇️</Text></View>

                <Text style={styles.label}>Para (Cuenta Destino)</Text>
                <View style={styles.chipsContainer}>
                  {accounts.map(acc => (
                    <TouchableOpacity key={acc.id} style={[styles.chip, toAccountId === acc.id && styles.chipActive]} onPress={() => setToAccountId(acc.id)}>
                      <Text style={[styles.chipText, toAccountId === acc.id && styles.chipTextActive]}>{acc.name} ({acc.currency})</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Monto Recibido</Text>
                <TextInput style={[styles.input, {outlineStyle: 'none', fontSize: 24, fontWeight: 'bold'} as any]} placeholder="0.00" value={toAmount} onChangeText={setToAmount} keyboardType="numeric" />

                {(amount && toAmount) ? (
                  <View style={{ backgroundColor: 'rgba(139, 92, 246, 0.1)', padding: 15, borderRadius: 10, marginTop: 15, alignItems: 'center' }}>
                    <Text style={{ color: theme.colors.textSecondary, fontWeight: 'bold' }}>Tasa de Cambio Implícita</Text>
                    <Text style={{ color: theme.colors.primaryLight, fontSize: 24, fontWeight: 'bold' }}>{calculateImplicitRate()}</Text>
                  </View>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.label}>Monto</Text>
                <TextInput style={[styles.input, {outlineStyle: 'none', fontSize: 24, fontWeight: 'bold'} as any]} placeholder="0.00" value={amount} onChangeText={setAmount} keyboardType="numeric" />

                <Text style={styles.label}>Cuenta Origen/Destino</Text>
                {accounts.length === 0 ? (
                  <Text style={{ color: theme.colors.danger, fontSize: 12 }}>Debes crear una cuenta primero.</Text>
                ) : (
                  <View style={styles.chipsContainer}>
                    {accounts.map(acc => (
                      <TouchableOpacity key={acc.id} style={[styles.chip, selectedAccountId === acc.id && styles.chipActive]} onPress={() => setSelectedAccountId(acc.id)}>
                        <Text style={[styles.chipText, selectedAccountId === acc.id && styles.chipTextActive]}>{acc.name} ({acc.currency})</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                <Text style={styles.label}>Categoría</Text>
                {filteredCategories.filter(c => !c.parent_id).map(mainCat => {
                  const subs = filteredCategories.filter(c => c.parent_id === mainCat.id);
                  return (
                    <View key={mainCat.id} style={{ marginBottom: 15 }}>
                      <Text style={{ fontWeight: 'bold', color: mainCat.color, marginBottom: 8 }}>{mainCat.name}</Text>
                      <View style={styles.chipsContainer}>
                        <TouchableOpacity style={[styles.chip, selectedCategoryId === mainCat.id && { backgroundColor: mainCat.color, borderColor: mainCat.color }]} onPress={() => setSelectedCategoryId(mainCat.id)}>
                          <Text style={[styles.chipText, selectedCategoryId === mainCat.id && { color: '#FFF', fontWeight: 'bold' }]}>General ({mainCat.name})</Text>
                        </TouchableOpacity>
                        {subs.map(sub => (
                          <TouchableOpacity key={sub.id} style={[styles.chip, selectedCategoryId === sub.id && { backgroundColor: sub.color, borderColor: sub.color }]} onPress={() => setSelectedCategoryId(sub.id)}>
                            <Text style={[styles.chipText, selectedCategoryId === sub.id && { color: '#FFF', fontWeight: 'bold' }]}>{sub.name}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  );
                })}

                <Text style={styles.label}>Descripción (Opcional)</Text>
                <TextInput style={[styles.input, {outlineStyle: 'none'} as any]} placeholder="Ej. Compra en el super" value={description} onChangeText={setDescription} />
              </>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}><Text style={styles.cancelBtnText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveTransaction} disabled={saving || accounts.length === 0}>
                {saving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Guardar</Text>}
              </TouchableOpacity>
            </View>

          </ScrollView>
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
  
  txCard: { flexDirection: 'row', backgroundColor: theme.colors.surface, padding: 15, borderRadius: 16, marginBottom: 10, alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border },
  colorIndicator: { width: 12, height: 12, borderRadius: 6, marginRight: 15 },
  txInfo: { flex: 1 },
  txCategory: { fontSize: 16, fontWeight: 'bold', color: theme.colors.text },
  txDesc: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 2 },
  txAmountContainer: { alignItems: 'flex-end' },
  txAmount: { fontSize: 16, fontWeight: '900' },
  txDate: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 4 },

  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', opacity: 0.7 },
  emptyStateTitle: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text, marginTop: 15 },
  emptyStateDesc: { fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center', marginTop: 10, maxWidth: 300 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: theme.colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 25, maxHeight: '90%' },
  modalTitle: { fontSize: 22, fontWeight: 'bold', color: theme.colors.text, marginBottom: 20 },
  
  typeSelector: { flexDirection: 'row', backgroundColor: theme.colors.surfaceLight, borderRadius: 12, padding: 4, marginBottom: 20 },
  typeBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  typeBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold', fontSize: 12 },
  
  label: { fontSize: 13, fontWeight: 'bold', color: theme.colors.textSecondary, marginBottom: 8, marginTop: 10 },
  input: { backgroundColor: theme.colors.surfaceLight, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, padding: 12, fontSize: 16, color: theme.colors.text },
  
  chipsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceLight },
  chipActive: { backgroundColor: 'rgba(139, 92, 246, 0.15)', borderColor: theme.colors.primary },
  chipText: { color: theme.colors.textSecondary, fontSize: 13 },
  chipTextActive: { color: theme.colors.primary, fontWeight: 'bold' },

  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 15, marginTop: 30, marginBottom: 20 },
  cancelBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10 },
  cancelBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold', fontSize: 15 },
  saveBtn: { backgroundColor: theme.colors.primary, paddingVertical: 12, paddingHorizontal: 25, borderRadius: 10, alignItems: 'center', justifyContent: 'center', minWidth: 100 },
  saveBtnText: { color: theme.colors.text, fontWeight: 'bold', fontSize: 15 }
});
