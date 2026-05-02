import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, useWindowDimensions, ScrollView, StatusBar, Modal, TextInput, ActivityIndicator } from 'react-native';
import { supabase } from './supabase';
import { Session } from '@supabase/supabase-js';
import { theme } from './src/theme';

import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import CuentasScreen from './src/screens/CuentasScreen';
import MovimientosScreen from './src/screens/MovimientosScreen';
import PlanificacionScreen from './src/screens/PlanificacionScreen';
import DeudasScreen from './src/screens/DeudasScreen';
import ConfiguracionScreen from './src/screens/ConfiguracionScreen';

export default function App() {
  const { width } = useWindowDimensions();
  const isDesktop = width > 1024;
  
  const [session, setSession] = useState<Session | null>(null);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [pantallaActiva, setPantallaActiva] = useState('dashboard');

  // Rates Verification State
  const [checkingRates, setCheckingRates] = useState(true);
  const [showRatesModal, setShowRatesModal] = useState(false);
  const [missingRates, setMissingRates] = useState<{VES: any, COP: any}>({ VES: null, COP: null });
  const [inputVES, setInputVES] = useState('');
  const [inputCOP, setInputCOP] = useState('');
  const [savingRates, setSavingRates] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });
    supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
  }, []);

  if (!session) {
    return <LoginScreen />;
  }

  const renderScreen = () => {
    switch(pantallaActiva) {
      case 'dashboard': return <DashboardScreen onNavigate={setPantallaActiva} />;
      case 'cuentas': return <CuentasScreen />;
      case 'planificacion': return <PlanificacionScreen />;
      case 'movimientos': return <MovimientosScreen />;
      case 'deudas': return <DeudasScreen />;
      case 'config': return <ConfiguracionScreen />;
      default: return <DashboardScreen />;
    }
  };

  const menuItems = [
    { id: 'dashboard', icon: '📊', label: 'Dashboard' },
    { id: 'cuentas', icon: '🏦', label: 'Cuentas' },
    { id: 'planificacion', icon: '🎯', label: 'Planificación' },
    { id: 'movimientos', icon: '💸', label: 'Movimientos' },
    { id: 'deudas', icon: '🤝', label: 'Deudas' },
  ];

  const NavegacionLateral = () => (
    <View style={isDesktop ? styles.sidebar : styles.drawer}>
      <View style={styles.sidebarHeader}>
        <Text style={styles.brandName}>Cuadre</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
        {menuItems.map(item => (
          <TouchableOpacity
            key={item.id}
            style={[styles.menuItem, pantallaActiva === item.id && styles.menuItemActive]}
            onPress={() => { setPantallaActiva(item.id); setMenuAbierto(false); }}
          >
            <Text style={[styles.menuText, pantallaActiva === item.id && styles.menuTextActive]}>
              {item.icon}  {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.footerMenu}>
        <TouchableOpacity
          style={[styles.menuItem, pantallaActiva === "config" && styles.menuItemActive, { marginBottom: 10 }]}
          onPress={() => { setPantallaActiva("config"); setMenuAbierto(false); }}
        >
          <Text style={[styles.menuText, pantallaActiva === "config" && styles.menuTextActive]}>⚙️ Configuración</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={() => supabase.auth.signOut()}
        >
          <Text style={{ color: theme.colors.danger, fontWeight: "bold" }}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={[styles.mainContainer, { flexDirection: isDesktop ? 'row' : 'column' }]}>
      <StatusBar barStyle="light-content" backgroundColor={theme.colors.background} />
      
      {/* Sidebar en escritorio */}
      {isDesktop && <NavegacionLateral />}

      {/* Mobile Header */}
      {!isDesktop && (
        <View style={styles.mobileHeader}>
          <TouchableOpacity onPress={() => setMenuAbierto(true)} style={{ padding: 10 }}>
            <Text style={{ fontSize: 24, color: theme.colors.text }}>☰</Text>
          </TouchableOpacity>
          <Text style={styles.mobileTitle}>Cuadre</Text>
          <View style={{ width: 44 }} />
        </View>
      )}

      {/* Drawer en móvil */}
      {!isDesktop && menuAbierto && (
        <View style={styles.overlay}>
          <NavegacionLateral />
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setMenuAbierto(false)} />
        </View>
      )}

      {/* Área de Contenido */}
      <View style={[styles.contentArea, { paddingTop: isDesktop ? 0 : 60 }]}>
        {renderScreen()}
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: { 
    flex: 1, 
    backgroundColor: theme.colors.background 
  },
  sidebar: { 
    width: 260, 
    backgroundColor: theme.colors.surface, 
    padding: 20, 
    borderRightWidth: 1, 
    borderRightColor: theme.colors.border, 
    height: '100%' 
  },
  drawer: { 
    width: 280, 
    backgroundColor: theme.colors.surface, 
    padding: 20, 
    height: '100%', 
    elevation: 10 
  },
  sidebarHeader: { 
    marginBottom: 30, 
    paddingHorizontal: 10,
    alignItems: 'center'
  },
  brandName: { 
    fontSize: 28, 
    fontWeight: '900', 
    color: theme.colors.primary,
    letterSpacing: 1
  },
  menuItem: { 
    padding: 15, 
    borderRadius: 12, 
    marginBottom: 8 
  },
  menuItemActive: { 
    backgroundColor: theme.colors.primary 
  },
  menuText: { 
    fontSize: 16, 
    fontWeight: '600', 
    color: theme.colors.textSecondary 
  },
  menuTextActive: { 
    color: theme.colors.text 
  },
  footerMenu: { 
    borderTopWidth: 1, 
    borderTopColor: theme.colors.border, 
    paddingTop: 20, 
    marginTop: 10 
  },
  logoutBtn: { 
    padding: 15, 
    marginBottom: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 12
  },
  mobileHeader: { 
    height: 60, 
    backgroundColor: theme.colors.surface, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    paddingHorizontal: 10, 
    borderBottomWidth: 1, 
    borderBottomColor: theme.colors.border, 
    width: '100%', 
    position: 'absolute', 
    top: 0, 
    zIndex: 10 
  },
  mobileTitle: { 
    fontSize: 20,
    fontWeight: 'bold', 
    color: theme.colors.primary 
  },
  overlay: { 
    position: 'absolute', 
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0, 
    backgroundColor: 'rgba(0,0,0,0.7)', 
    zIndex: 20, 
    flexDirection: 'row' 
  },
  contentArea: { 
    flex: 1, 
    width: '100%',
    height: '100%',
  },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: theme.colors.surface, width: '100%', maxWidth: 400, borderRadius: 24, padding: 30, alignItems: 'center', borderWidth: 1, borderColor: theme.colors.border },
  modalEmoji: { fontSize: 48, marginBottom: 15 },
  modalTitle: { fontSize: 24, fontWeight: 'bold', color: theme.colors.text, marginBottom: 10 },
  modalDesc: { fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center', marginBottom: 25, lineHeight: 20 },
  
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surfaceLight, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: theme.colors.border, marginBottom: 15, width: '100%' },
  currencyPrefix: { fontSize: 14, fontWeight: 'bold', color: theme.colors.textSecondary, marginRight: 5 },
  currencySuffix: { fontSize: 14, fontWeight: 'bold', color: theme.colors.textSecondary, marginLeft: 5 },
  input: { flex: 1, paddingVertical: 12, fontSize: 18, fontWeight: 'bold', color: theme.colors.primary, textAlign: 'right' },
  
  saveBtn: { backgroundColor: theme.colors.primary, paddingVertical: 15, borderRadius: 12, alignItems: 'center', marginTop: 10, width: '100%' },
  saveBtnText: { color: theme.colors.text, fontWeight: 'bold', fontSize: 16 }
});