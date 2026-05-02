import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { supabase } from '../../supabase';
import { theme } from '../theme';

interface DashboardProps {
  onNavigate?: (screen: string) => void;
}

export default function DashboardScreen({ onNavigate }: DashboardProps) {
  const [loading, setLoading] = useState(true);
  const [mainCurrency, setMainCurrency] = useState('USD');
  const [netWorthUSD, setNetWorthUSD] = useState(0);
  
  const [rateVES, setRateVES] = useState(0);
  const [rateCOP, setRateCOP] = useState(0);

  const [recentTransactions, setRecentTransactions] = useState<any[]>([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // 1. Get Settings (Main Currency)
    const { data: settings } = await supabase.from('user_settings').select('main_currency').eq('user_id', user.id).single();
    if (settings && settings.main_currency) setMainCurrency(settings.main_currency);

    // 2. Get Exchange Rates
    const { data: rates } = await supabase.from('exchange_rates').select('*').eq('user_id', user.id);
    let vRate = 0;
    let cRate = 0;
    if (rates) {
      vRate = rates.find(r => r.target_currency === 'VES')?.rate || 0;
      cRate = rates.find(r => r.target_currency === 'COP')?.rate || 0;
      setRateVES(vRate);
      setRateCOP(cRate);
    }

    // 3. Get Accounts
    const { data: accounts } = await supabase.from('accounts').select('*').eq('user_id', user.id);
    
    // Calculate Total in USD First
    let totalUSD = 0;
    if (accounts) {
      accounts.forEach(acc => {
        if (acc.currency === 'USD') totalUSD += acc.balance;
        else if (acc.currency === 'VES' && vRate > 0) totalUSD += (acc.balance / vRate);
        else if (acc.currency === 'COP' && cRate > 0) totalUSD += (acc.balance / cRate);
      });
    }
    setNetWorthUSD(totalUSD);

    // 4. Get Recent Transactions (Últimos 5)
    const { data: txs } = await supabase
      .from('transactions')
      .select('*, categories(name, color)')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .limit(5);
    
    if (txs) setRecentTransactions(txs);

    setLoading(false);
  };

  const formatCurrency = (amount: number, currency: string) => {
    const symbol = currency === 'USD' ? '$' : currency === 'VES' ? 'Bs' : 'COP';
    return `${symbol} ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const valUSD = netWorthUSD;
  const valVES = netWorthUSD * rateVES;
  const valCOP = netWorthUSD * rateCOP;

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hola,</Text>
          <Text style={styles.title}>Resumen Financiero</Text>
        </View>
        <TouchableOpacity style={styles.profileBtn}>
          <Text style={styles.profileBtnText}>👤</Text>
        </TouchableOpacity>
      </View>

      {/* Net Worth Card */}
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Patrimonio Neto Total ({mainCurrency})</Text>
        {loading ? (
          <ActivityIndicator color="#FFF" style={{ marginTop: 10, marginBottom: 10 }} />
        ) : (
          <>
            <Text style={styles.balanceAmount}>
              {mainCurrency === 'USD' ? formatCurrency(valUSD, 'USD') : mainCurrency === 'VES' ? formatCurrency(valVES, 'VES') : formatCurrency(valCOP, 'COP')}
            </Text>
            
            <View style={styles.conversionsContainer}>
              {mainCurrency !== 'USD' && <Text style={styles.conversionText}>{formatCurrency(valUSD, 'USD')}</Text>}
              {mainCurrency !== 'VES' && <Text style={styles.conversionText}>{formatCurrency(valVES, 'VES')}</Text>}
              {mainCurrency !== 'COP' && <Text style={styles.conversionText}>{formatCurrency(valCOP, 'COP')}</Text>}
            </View>
          </>
        )}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Acceso Rápido</Text>
      </View>

      <View style={styles.grid}>
        <TouchableOpacity style={styles.gridItem} onPress={() => onNavigate && onNavigate('planificacion')}>
          <Text style={styles.gridIcon}>🎯</Text>
          <Text style={styles.gridTitle}>Presupuesto</Text>
          <Text style={styles.gridDesc}>Tus sobres</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.gridItem} onPress={() => onNavigate && onNavigate('deudas')}>
          <Text style={styles.gridIcon}>🤝</Text>
          <Text style={styles.gridTitle}>Deudas</Text>
          <Text style={styles.gridDesc}>Por cobrar/pagar</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Últimos Movimientos</Text>
        <TouchableOpacity onPress={() => onNavigate && onNavigate('movimientos')}>
          <Text style={styles.seeAllText}>Ver todos</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} />
      ) : recentTransactions.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateIcon}>💸</Text>
          <Text style={styles.emptyStateTitle}>Sin movimientos</Text>
          <Text style={styles.emptyStateDesc}>Ve a la sección de Movimientos para registrar transacciones.</Text>
        </View>
      ) : (
        <View style={styles.txList}>
          {recentTransactions.map(tx => {
            const isTransfer = tx.type === 'TRANSFER';
            const isIncome = tx.type === 'INCOME';
            const catName = isTransfer ? 'Cambio de Divisas' : (tx.categories?.name || 'Movimiento');
            const catColor = isTransfer ? theme.colors.primaryLight : (tx.categories?.color || theme.colors.primary);
            const amountStr = isIncome ? `+${formatCurrency(tx.amount, tx.currency)}` : `-${formatCurrency(tx.amount, tx.currency)}`;
            const amountColor = isIncome ? theme.colors.success : theme.colors.text;

            return (
              <View key={tx.id} style={styles.txCard}>
                <View style={[styles.colorIndicator, { backgroundColor: catColor }]} />
                <View style={styles.txInfo}>
                  <Text style={styles.txCategory}>{catName}</Text>
                  <Text style={styles.txDesc} numberOfLines={1}>{isTransfer ? 'Transferencia entre cuentas' : (tx.description || 'Sin descripción')}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.txAmount, { color: isTransfer ? theme.colors.text : amountColor }]}>
                    {isTransfer ? `-${formatCurrency(tx.amount, tx.currency)}` : amountStr}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  greeting: { fontSize: 16, color: theme.colors.textSecondary },
  title: { fontSize: 26, fontWeight: 'bold', color: theme.colors.text, marginTop: 2 },
  profileBtn: { width: 45, height: 45, borderRadius: 25, backgroundColor: theme.colors.surfaceLight, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border },
  profileBtnText: { fontSize: 20 },

  balanceCard: { backgroundColor: theme.colors.primary, borderRadius: 24, padding: 25, marginBottom: 30, elevation: 10, shadowColor: theme.colors.primary, shadowOpacity: 0.3, shadowRadius: 15 },
  balanceLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600' },
  balanceAmount: { color: '#FFF', fontSize: 38, fontWeight: '900', marginTop: 10, marginBottom: 5, letterSpacing: -1 },
  
  conversionsContainer: { flexDirection: 'row', gap: 15, marginTop: 10, paddingTop: 15, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.2)' },
  conversionText: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: 'bold' },

  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15, marginTop: 10 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text },
  seeAllText: { color: theme.colors.primaryLight, fontSize: 14, fontWeight: '600' },

  grid: { flexDirection: 'row', gap: 15, marginBottom: 30 },
  gridItem: { flex: 1, backgroundColor: theme.colors.surface, padding: 20, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border },
  gridIcon: { fontSize: 28, marginBottom: 10 },
  gridTitle: { fontSize: 16, fontWeight: 'bold', color: theme.colors.text },
  gridDesc: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 5 },

  emptyState: { backgroundColor: theme.colors.surface, padding: 30, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border, borderStyle: 'dashed' },
  emptyStateIcon: { fontSize: 32, marginBottom: 10, opacity: 0.5 },
  emptyStateTitle: { fontSize: 16, fontWeight: 'bold', color: theme.colors.textSecondary },
  emptyStateDesc: { fontSize: 13, color: theme.colors.textSecondary, textAlign: 'center', marginTop: 5 },

  txList: { gap: 10 },
  txCard: { flexDirection: 'row', backgroundColor: theme.colors.surface, padding: 15, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border },
  colorIndicator: { width: 10, height: 10, borderRadius: 5, marginRight: 15 },
  txInfo: { flex: 1, marginRight: 10 },
  txCategory: { fontSize: 15, fontWeight: 'bold', color: theme.colors.text },
  txDesc: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  txAmount: { fontSize: 15, fontWeight: '900' }
});
