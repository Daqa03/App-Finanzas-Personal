import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput, ActivityIndicator, Alert, ScrollView, Platform } from 'react-native';
import { supabase } from '../../supabase';
import { theme } from '../theme';

interface MonthlyBudget {
  id: string;
  month_year: string;
  total_income: number;
}

interface BudgetItem {
  id: string;
  category_id: string;
  percentage: number;
  assigned_amount: number;
  spent_amount: number;
  categories?: Category;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
  parent_id?: string | null;
}

interface Account {
  id: string;
  name: string;
  currency: string;
  balance: number;
}

export default function PlanificacionScreen() {
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  
  const [budget, setBudget] = useState<MonthlyBudget | null>(null);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);

  // Modals
  const [incomeModal, setIncomeModal] = useState(false);
  const [itemModal, setItemModal] = useState(false);
  const [expenseModal, setExpenseModal] = useState(false);
  const [templateModal, setTemplateModal] = useState(false);
  const [categoryModal, setCategoryModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Forms
  const [incomeInput, setIncomeInput] = useState('');
  
  // Add/Edit Card
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [isAmountMode, setIsAmountMode] = useState(false);
  const [itemInput, setItemInput] = useState('');

  const [selectedBudgetItem, setSelectedBudgetItem] = useState<BudgetItem | null>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string | null>(null);

  // Category creation
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#8B5CF6');
  const [isSubcategoryMode, setIsSubcategoryMode] = useState(false);
  const [newCatParentId, setNewCatParentId] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, [currentDate]);

  const getMonthStr = (date: Date) => `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
  const getMonthName = (date: Date) => ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][date.getMonth()] + ` ${date.getFullYear()}`;

  const fetchData = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const monthStr = getMonthStr(currentDate);

    const { data: bData } = await supabase.from('monthly_budgets').select('*').eq('user_id', user.id).eq('month_year', monthStr).single();
    if (bData) {
      setBudget(bData);
      setIncomeInput(bData.total_income.toString());
      
      const { data: iData } = await supabase.from('budget_items').select('*, categories(*)').eq('budget_id', bData.id);
      if (iData) setBudgetItems(iData as any[]);
    } else {
      setBudget(null);
      setBudgetItems([]);
      setIncomeInput('');
    }

    const { data: cData } = await supabase.from('categories').select('*').or(`user_id.eq.${user.id},user_id.is.null`).eq('type', 'EXPENSE');
    if (cData) setCategories(cData);

    const { data: aData } = await supabase.from('accounts').select('*').eq('user_id', user.id);
    if (aData) {
      setAccounts(aData);
      if (aData.length > 0) setSelectedAccountId(aData[0].id);
    }
    setLoading(false);
  };

  const handleSaveIncome = async () => {
    const val = parseFloat(incomeInput);
    if (isNaN(val) || val < 0) return Alert.alert('Error', 'Monto inválido');

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const monthStr = getMonthStr(currentDate);
      let currentBudget = budget;

      if (!currentBudget) {
        const { data } = await supabase.from('monthly_budgets').insert([{ user_id: user.id, month_year: monthStr, total_income: val }]).select().single();
        if (data) currentBudget = data;
      } else {
        await supabase.from('monthly_budgets').update({ total_income: val }).eq('id', currentBudget.id);
      }

      if (currentBudget && budgetItems.length > 0) {
        const updates = budgetItems.map(item => {
          const newAssigned = (val * item.percentage) / 100;
          return supabase.from('budget_items').update({ assigned_amount: newAssigned }).eq('id', item.id);
        });
        await Promise.all(updates);
      }
      setIncomeModal(false);
      fetchData();
    }
    setSaving(false);
  };

  const handleClonePreviousMonth = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const prevDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
    const prevMonthStr = getMonthStr(prevDate);
    const currentMonthStr = getMonthStr(currentDate);

    const { data: prevBudget } = await supabase.from('monthly_budgets')
      .select('*').eq('user_id', user.id).eq('month_year', prevMonthStr).single();

    if (!prevBudget) {
      setLoading(false);
      if (Platform.OS === 'web') window.alert("No se encontró una planificación en el mes anterior.");
      else Alert.alert("Aviso", "No se encontró una planificación en el mes anterior.");
      return;
    }

    const { data: prevItems } = await supabase.from('budget_items').select('*').eq('budget_id', prevBudget.id);
    if (!prevItems || prevItems.length === 0) {
      setLoading(false);
      if (Platform.OS === 'web') window.alert("El mes anterior no tiene tarjetas configuradas para copiar.");
      else Alert.alert("Aviso", "El mes anterior no tiene tarjetas configuradas para copiar.");
      return;
    }

    const { data: newBudget, error: newBudgetError } = await supabase.from('monthly_budgets')
      .insert([{ user_id: user.id, month_year: currentMonthStr, total_income: prevBudget.total_income }])
      .select().single();

    if (newBudgetError || !newBudget) {
      setLoading(false);
      if (Platform.OS === 'web') window.alert("Error al crear la nueva planificación.");
      else Alert.alert("Error", "Error al crear la nueva planificación.");
      return;
    }

    const newItems = prevItems.map(item => ({
      budget_id: newBudget.id,
      category_id: item.category_id,
      percentage: item.percentage,
      assigned_amount: (prevBudget.total_income * item.percentage) / 100,
      spent_amount: 0
    }));

    const { error: itemsError } = await supabase.from('budget_items').insert(newItems);

    setLoading(false);
    if (itemsError) {
      if (Platform.OS === 'web') window.alert("Error al copiar las tarjetas.");
      else Alert.alert("Error", "Error al copiar las tarjetas.");
    }
    fetchData();
  };

  const executeDeleteBudget = async () => {
    setSaving(true);
    // Eliminar hijos primero para evitar error de Foreign Key Constraint
    const { error: err1 } = await supabase.from('budget_items').delete().eq('budget_id', budget?.id);
    const { error: err2 } = await supabase.from('monthly_budgets').delete().eq('id', budget?.id);
    setSaving(false);
    if (err1 || err2) {
      if (Platform.OS === 'web') window.alert("Error: No se pudo borrar: " + (err1?.message || err2?.message));
      else Alert.alert("Error", "No se pudo borrar: " + (err1?.message || err2?.message));
    } else {
      fetchData();
    }
  };

  const handleDeleteBudget = async () => {
    if (!budget) return;
    
    if (Platform.OS === 'web') {
      const confirm = window.confirm("¿Estás seguro que deseas borrar toda la planificación de este mes? Se eliminarán todas las tarjetas (no los movimientos).");
      if (confirm) executeDeleteBudget();
    } else {
      Alert.alert(
        "Borrar Planificación",
        "¿Estás seguro que deseas borrar toda la planificación de este mes? Se eliminarán todas las tarjetas (no los movimientos).",
        [
          { text: "Cancelar", style: "cancel" },
          { text: "Borrar", style: "destructive", onPress: executeDeleteBudget }
        ]
      );
    }
  };

  const openAddCardModal = () => {
    setEditingItemId(null);
    setSelectedCategoryId('');
    setItemInput('');
    setIsAmountMode(false);
    setItemModal(true);
  };

  const openEditCardModal = (item: BudgetItem) => {
    setEditingItemId(item.id);
    setSelectedCategoryId(item.category_id);
    setItemInput(item.percentage.toString());
    setIsAmountMode(false);
    setItemModal(true);
  };

  const handleDeleteCard = async (id: string) => {
    if (Platform.OS === 'web') {
      if (window.confirm("¿Estás seguro de eliminar esta tarjeta de tu presupuesto?")) {
        await supabase.from('budget_items').delete().eq('id', id);
        fetchData();
      }
    } else {
      Alert.alert(
        "Eliminar Tarjeta",
        "¿Estás seguro de eliminar esta tarjeta de tu presupuesto?",
        [
          { text: "Cancelar", style: "cancel" },
          { 
            text: "Eliminar", 
            style: "destructive",
            onPress: async () => {
              await supabase.from('budget_items').delete().eq('id', id);
              fetchData();
            }
          }
        ]
      );
    }
  };

  const handleSaveBudgetItem = async () => {
    if (!budget) return Alert.alert('Error', 'Debes registrar tu sueldo primero.');
    if (!selectedCategoryId) return Alert.alert('Error', 'Selecciona una categoría');
    
    const val = parseFloat(itemInput);
    if (isNaN(val) || val <= 0) return Alert.alert('Error', 'Valor inválido');

    let pct = 0;
    let assigned = 0;

    if (isAmountMode) {
      assigned = val;
      pct = (val / budget.total_income) * 100;
    } else {
      pct = val;
      assigned = (budget.total_income * pct) / 100;
    }

    const currentTotal = budgetItems.filter(i => i.id !== editingItemId).reduce((acc, curr) => acc + curr.percentage, 0);
    if (currentTotal + pct > 100.01) return Alert.alert('Error', `Excede el 100%. Te queda ${(100 - currentTotal).toFixed(2)}%`);

    setSaving(true);
    
    if (editingItemId) {
      const { error } = await supabase.from('budget_items').update({
        category_id: selectedCategoryId,
        percentage: pct,
        assigned_amount: assigned
      }).eq('id', editingItemId);
      if (!error) {
        setItemModal(false);
        fetchData();
      }
    } else {
      const { error } = await supabase.from('budget_items').insert([{
        budget_id: budget.id,
        category_id: selectedCategoryId,
        percentage: pct,
        assigned_amount: assigned,
        spent_amount: 0
      }]);
      if (!error) {
        setItemModal(false);
        fetchData();
      }
    }
    setSaving(false);
  };

  const handleRegisterExpense = async () => {
    const val = parseFloat(expenseAmount);
    if (isNaN(val) || val <= 0) return Alert.alert('Error', 'Monto inválido');
    if (!selectedAccountId || !selectedBudgetItem) return Alert.alert('Error', 'Faltan datos');
    
    const finalCategoryId = selectedSubcategoryId || selectedBudgetItem.category_id;

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const account = accounts.find(a => a.id === selectedAccountId);

      const { error: txError } = await supabase.from('transactions').insert([{
        user_id: user.id,
        account_id: selectedAccountId,
        category_id: finalCategoryId,
        type: 'EXPENSE',
        amount: val,
        currency: account?.currency || 'USD',
        description: expenseDesc,
        date: new Date().toISOString()
      }]);

      if (!txError) {
        await supabase.from('accounts').update({ balance: (account?.balance || 0) - val }).eq('id', selectedAccountId);
        await supabase.from('budget_items').update({ spent_amount: selectedBudgetItem.spent_amount + val }).eq('id', selectedBudgetItem.id);

        setExpenseModal(false);
        setExpenseAmount('');
        setExpenseDesc('');
        setSelectedSubcategoryId(null);
        fetchData();
      }
    }
    setSaving(false);
  };

  const applyTemplate = async (type: 'SOLTERO' | 'PAREJA' | 'FAMILIA') => {
    if (!budget) return Alert.alert('Error', 'Define tu sueldo primero.');
    setSaving(true);
    
    const tpl = {
      SOLTERO: { 'Casa': 35, 'Alimentación': 20, 'Transporte': 10, 'Entretenimiento': 15, 'Ahorros e Inversión': 20 },
      PAREJA: { 'Casa': 30, 'Alimentación': 25, 'Transporte': 10, 'Entretenimiento': 10, 'Ahorros e Inversión': 15, 'Deudas y Créditos': 10 },
      FAMILIA: { 'Casa': 30, 'Alimentación': 35, 'Salud y Farmacia': 10, 'Transporte': 10, 'Entretenimiento': 10, 'Ahorros e Inversión': 5 }
    };

    const targetTemplate = tpl[type];
    const inserts = [];

    for (const [catName, pct] of Object.entries(targetTemplate)) {
      const cat = categories.find(c => c.name === catName && !c.parent_id);
      if (cat) {
        inserts.push({
          budget_id: budget.id,
          category_id: cat.id,
          percentage: pct,
          assigned_amount: (budget.total_income * pct) / 100,
          spent_amount: 0
        });
      }
    }

    if (inserts.length > 0) {
      await supabase.from('budget_items').insert(inserts);
      setTemplateModal(false);
      fetchData();
    }
    setSaving(false);
  };

  const handleCreateCategory = async () => {
    if (!newCatName) return Alert.alert('Error', 'Ingresa un nombre');
    if (isSubcategoryMode && !newCatParentId) return Alert.alert('Error', 'Selecciona a qué categoría principal pertenece');

    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { error } = await supabase.from('categories').insert([{
        user_id: user.id,
        name: newCatName,
        type: 'EXPENSE',
        color: (isSubcategoryMode && newCatParentId) ? categories.find(c=>c.id === newCatParentId)?.color || newCatColor : newCatColor,
        parent_id: isSubcategoryMode ? newCatParentId : null
      }]);
      if (!error) {
        setNewCatName('');
        setNewCatParentId(null);
        setCategoryModal(false);
        fetchData();
      }
    }
    setSaving(false);
  };

  const mainCategories = categories.filter(c => !c.parent_id);
  const getSubcategories = (parentId: string) => categories.filter(c => c.parent_id === parentId);

  const totalPercentage = budgetItems.reduce((acc, curr) => acc + curr.percentage, 0);

  return (
    <View style={styles.container}>
      <View style={styles.dateSelector}>
        <TouchableOpacity style={styles.dateBtn} onPress={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() - 1)))}><Text style={styles.dateBtnText}>{'<'}</Text></TouchableOpacity>
        <Text style={styles.dateTitle}>{getMonthName(currentDate)}</Text>
        <TouchableOpacity style={styles.dateBtn} onPress={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() + 1)))}><Text style={styles.dateBtnText}>{'>'}</Text></TouchableOpacity>
      </View>

      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Presupuesto</Text>
          <Text style={styles.subtitle}>Sueldo Base: ${budget?.total_income.toLocaleString() || '0'}</Text>
        </View>
        <View style={{ gap: 10 }}>
          <TouchableOpacity style={styles.addButton} onPress={() => setIncomeModal(true)}>
            <Text style={styles.addButtonText}>{budget ? 'Editar Sueldo' : 'Definir Sueldo'}</Text>
          </TouchableOpacity>
          {budget && (
            <TouchableOpacity style={styles.deleteButton} onPress={handleDeleteBudget}>
              <Text style={styles.deleteButtonText}>Borrar Planificación</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 50 }} />
      ) : !budget ? (
        <View style={styles.emptyState}>
          <Text style={{ fontSize: 40 }}>🗓️</Text>
          <Text style={styles.emptyStateTitle}>Aún no has planificado</Text>
          <Text style={styles.emptyStateDesc}>Define tu sueldo para este mes.</Text>
          <TouchableOpacity style={[styles.addButton, { marginTop: 20 }]} onPress={() => setIncomeModal(true)}>
            <Text style={styles.addButtonText}>Comenzar Planificación</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={[styles.addButton, { marginTop: 15, backgroundColor: theme.colors.surfaceLight, borderWidth: 1, borderColor: theme.colors.border }]} onPress={handleClonePreviousMonth}>
            <Text style={[styles.addButtonText, { color: theme.colors.primary }]}>Replicar del mes anterior</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.summaryCard}>
            <View>
              <Text style={styles.summaryLabel}>Total Asignado</Text>
              <Text style={[styles.summaryTotal, { color: totalPercentage >= 100 ? theme.colors.success : theme.colors.warning }]}>
                {totalPercentage.toFixed(1)}% / 100%
              </Text>
            </View>
            <View style={{ gap: 10 }}>
              {budgetItems.length === 0 && (
                <TouchableOpacity style={[styles.addCardBtn, { backgroundColor: theme.colors.primaryLight }]} onPress={() => setTemplateModal(true)}>
                  <Text style={styles.addCardBtnText}>✨ Usar Plantilla</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.addCardBtn} onPress={openAddCardModal}>
                <Text style={styles.addCardBtnText}>+ Agregar Card</Text>
              </TouchableOpacity>
            </View>
          </View>

          <FlatList
            data={budgetItems}
            keyExtractor={item => item.id}
            contentContainerStyle={{ paddingBottom: 20 }}
            renderItem={({ item }) => {
              const color = item.categories?.color || theme.colors.primary;
              const progress = item.assigned_amount > 0 ? Math.min((item.spent_amount / item.assigned_amount) * 100, 100) : 0;
              return (
                <View style={[styles.card, { borderTopColor: color, borderTopWidth: 4 }]}>
                  <View style={styles.cardHeader}>
                    <View>
                      <Text style={styles.cardTitle}>{item.categories?.name}</Text>
                      <Text style={styles.cardPercent}>{item.percentage.toFixed(1)}%</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TouchableOpacity onPress={() => openEditCardModal(item)}><Text style={{ fontSize: 18 }}>✏️</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => handleDeleteCard(item.id)}><Text style={{ fontSize: 18 }}>🗑️</Text></TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.amountsRow}>
                    <View><Text style={styles.amountLabel}>Asignado</Text><Text style={styles.amountValue}>${item.assigned_amount.toLocaleString()}</Text></View>
                    <View style={{ alignItems: 'flex-end' }}><Text style={styles.amountLabel}>Gastado</Text><Text style={[styles.amountValue, { color: theme.colors.danger }]}>${item.spent_amount.toLocaleString()}</Text></View>
                  </View>
                  <View style={styles.progressBg}><View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: progress >= 100 ? theme.colors.danger : color }]} /></View>
                  <TouchableOpacity style={styles.payBtn} onPress={() => { setSelectedBudgetItem(item); setSelectedSubcategoryId(null); setExpenseModal(true); }}>
                    <Text style={styles.payBtnText}>Registrar Gasto</Text>
                  </TouchableOpacity>
                </View>
              );
            }}
          />
        </>
      )}

      {/* Modal: Agregar / Editar Card */}
      <Modal visible={itemModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalContent}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
              <Text style={styles.modalTitle}>{editingItemId ? 'Editar Tarjeta' : 'Agregar a Planificación'}</Text>
              <TouchableOpacity onPress={() => { setItemModal(false); setCategoryModal(true); }}>
                <Text style={{ color: theme.colors.primary, fontWeight: 'bold' }}>+ Crear Categoría</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Selecciona la Categoría</Text>
            {mainCategories.map(mainCat => {
              const subs = getSubcategories(mainCat.id);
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

            <Text style={styles.label}>Asignación</Text>
            <View style={styles.toggleContainer}>
              <TouchableOpacity style={[styles.toggleBtn, !isAmountMode && styles.toggleBtnActive]} onPress={() => setIsAmountMode(false)}>
                <Text style={[styles.toggleBtnText, !isAmountMode && styles.toggleBtnTextActive]}>Por Porcentaje (%)</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.toggleBtn, isAmountMode && styles.toggleBtnActive]} onPress={() => setIsAmountMode(true)}>
                <Text style={[styles.toggleBtnText, isAmountMode && styles.toggleBtnTextActive]}>Por Monto Exacto ($)</Text>
              </TouchableOpacity>
            </View>

            <TextInput style={[styles.input, {outlineStyle: 'none'} as any]} placeholder={isAmountMode ? "Ej. 150" : "Ej. 20"} value={itemInput} onChangeText={setItemInput} keyboardType="numeric" />
            
            {budget && itemInput && !isNaN(parseFloat(itemInput)) && (
              <Text style={{ marginTop: 10, color: theme.colors.success, fontWeight: 'bold' }}>
                {isAmountMode 
                  ? `Esto representa el ${((parseFloat(itemInput) / budget.total_income) * 100).toFixed(1)}% de tu sueldo.` 
                  : `Se asignarán: $${(budget.total_income * parseFloat(itemInput) / 100).toLocaleString()}`
                }
              </Text>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setItemModal(false)}><Text style={styles.cancelBtnText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveBudgetItem} disabled={saving}>{saving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Guardar</Text>}</TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal: Crear Categoria */}
      <Modal visible={categoryModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalContent}>
            <Text style={styles.modalTitle}>Nueva Categoría</Text>
            
            <Text style={styles.label}>¿Qué tipo de categoría es?</Text>
            <View style={styles.toggleContainer}>
              <TouchableOpacity style={[styles.toggleBtn, !isSubcategoryMode && styles.toggleBtnActive]} onPress={() => setIsSubcategoryMode(false)}>
                <Text style={[styles.toggleBtnText, !isSubcategoryMode && styles.toggleBtnTextActive]}>Categoría Principal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.toggleBtn, isSubcategoryMode && styles.toggleBtnActive]} onPress={() => setIsSubcategoryMode(true)}>
                <Text style={[styles.toggleBtnText, isSubcategoryMode && styles.toggleBtnTextActive]}>Subcategoría</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Nombre</Text>
            <TextInput style={[styles.input, {outlineStyle: 'none'} as any]} placeholder={isSubcategoryMode ? "Ej. Mascotas" : "Ej. Viajes"} value={newCatName} onChangeText={setNewCatName} />

            {isSubcategoryMode && (
              <>
                <Text style={styles.label}>Pertenece a la Categoría Principal:</Text>
                <View style={styles.chipsContainer}>
                  {mainCategories.map(cat => (
                    <TouchableOpacity key={cat.id} style={[styles.chip, newCatParentId === cat.id && { backgroundColor: cat.color, borderColor: cat.color }]} onPress={() => setNewCatParentId(cat.id)}>
                      <Text style={[styles.chipText, newCatParentId === cat.id && { color: '#FFF' }]}>{cat.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setCategoryModal(false)}><Text style={styles.cancelBtnText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleCreateCategory} disabled={saving}>{saving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Crear</Text>}</TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal: Registrar Gasto con Subcategorías */}
      <Modal visible={expenseModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalContent}>
            <Text style={styles.modalTitle}>Descontar de: {selectedBudgetItem?.categories?.name}</Text>
            
            <Text style={styles.label}>¿En qué subcategoría específicamente?</Text>
            {selectedBudgetItem && getSubcategories(selectedBudgetItem.category_id).length > 0 ? (
              <View style={styles.chipsContainer}>
                {getSubcategories(selectedBudgetItem.category_id).map(sub => (
                  <TouchableOpacity key={sub.id} style={[styles.chip, selectedSubcategoryId === sub.id && { backgroundColor: sub.color, borderColor: sub.color }]} onPress={() => setSelectedSubcategoryId(sub.id)}>
                    <Text style={[styles.chipText, selectedSubcategoryId === sub.id && { color: '#FFF', fontWeight: 'bold' }]}>{sub.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <Text style={{ color: theme.colors.textSecondary, fontStyle: 'italic', marginBottom: 10 }}>No hay subcategorías. Se guardará en la general.</Text>
            )}

            <Text style={styles.label}>Monto</Text>
            <TextInput style={[styles.input, {outlineStyle: 'none', fontSize: 24, fontWeight: 'bold'} as any]} placeholder="0.00" value={expenseAmount} onChangeText={setExpenseAmount} keyboardType="numeric" />

            <Text style={styles.label}>Cuenta</Text>
            <View style={styles.chipsContainer}>
              {accounts.map(acc => (
                <TouchableOpacity key={acc.id} style={[styles.chip, selectedAccountId === acc.id && styles.chipActive]} onPress={() => setSelectedAccountId(acc.id)}>
                  <Text style={[styles.chipText, selectedAccountId === acc.id && styles.chipTextActive]}>{acc.name}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Descripción</Text>
            <TextInput style={[styles.input, {outlineStyle: 'none'} as any]} placeholder="Ej. Internet" value={expenseDesc} onChangeText={setExpenseDesc} />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setExpenseModal(false)}><Text style={styles.cancelBtnText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleRegisterExpense} disabled={saving}>{saving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Registrar Gasto</Text>}</TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal: Templates */}
      <Modal visible={templateModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Plantillas de Presupuesto</Text>
            <Text style={styles.label}>Selecciona una distribución recomendada para autocompletar tus sobres:</Text>
            
            <TouchableOpacity style={styles.tplCard} onPress={() => applyTemplate('SOLTERO')}>
              <Text style={styles.tplTitle}>👤 Soltero Independiente</Text>
              <Text style={styles.tplDesc}>Casa 35%, Alimentación 20%, Ahorros 20%...</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.tplCard} onPress={() => applyTemplate('PAREJA')}>
              <Text style={styles.tplTitle}>👩‍❤️‍👨 Pareja (Sin Hijos)</Text>
              <Text style={styles.tplDesc}>Casa 30%, Alimentación 25%, Ahorros 15%...</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.tplCard} onPress={() => applyTemplate('FAMILIA')}>
              <Text style={styles.tplTitle}>👨‍👩‍👧‍👦 Familia</Text>
              <Text style={styles.tplDesc}>Alimentación 35%, Casa 30%, Salud 10%...</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setTemplateModal(false)}><Text style={[styles.cancelBtnText, {textAlign: 'center'}]}>Cancelar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal: Sueldo */}
      <Modal visible={incomeModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Sueldo del Mes</Text>
            <Text style={styles.label}>Ingresa cuánto dinero estimas recibir este mes. (Las cards se recalcularán en base a este monto).</Text>
            <TextInput style={[styles.input, {outlineStyle: 'none', fontSize: 24, fontWeight: 'bold'} as any]} placeholder="0.00" value={incomeInput} onChangeText={setIncomeInput} keyboardType="numeric" />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setIncomeModal(false)}><Text style={styles.cancelBtnText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveIncome} disabled={saving}>{saving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Guardar</Text>}</TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: theme.colors.background },
  dateSelector: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 20, gap: 20 },
  dateBtn: { backgroundColor: theme.colors.surfaceLight, width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  dateBtnText: { color: theme.colors.text, fontSize: 18, fontWeight: 'bold' },
  dateTitle: { fontSize: 20, fontWeight: 'bold', color: theme.colors.primary, minWidth: 150, textAlign: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 15 },
  title: { fontSize: 28, fontWeight: 'bold', color: theme.colors.text },
  subtitle: { fontSize: 16, color: theme.colors.textSecondary, marginTop: 5 },
  addButton: { backgroundColor: theme.colors.primary, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  addButtonText: { color: '#FFF', fontWeight: 'bold' },
  deleteButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.colors.danger, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  deleteButtonText: { color: theme.colors.danger, fontWeight: 'bold' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', opacity: 0.8 },
  emptyStateTitle: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text, marginTop: 15 },
  emptyStateDesc: { fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center', marginTop: 10, maxWidth: 300, lineHeight: 22 },
  summaryCard: { backgroundColor: theme.colors.surface, padding: 20, borderRadius: 16, marginBottom: 20, borderWidth: 1, borderColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  summaryLabel: { color: theme.colors.textSecondary, fontSize: 14, fontWeight: 'bold' },
  summaryTotal: { fontSize: 24, fontWeight: '900', color: theme.colors.text },
  addCardBtn: { backgroundColor: theme.colors.success, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 8 },
  addCardBtnText: { color: '#FFF', fontWeight: 'bold' },
  card: { backgroundColor: theme.colors.surface, padding: 20, borderRadius: 16, marginBottom: 15, borderWidth: 1, borderColor: theme.colors.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  cardTitle: { fontSize: 20, fontWeight: 'bold', color: theme.colors.text },
  cardPercent: { fontSize: 18, fontWeight: '900', color: theme.colors.primaryLight },
  amountsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  amountLabel: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: 'bold' },
  amountValue: { fontSize: 18, fontWeight: '900', color: theme.colors.text },
  progressBg: { height: 8, backgroundColor: theme.colors.surfaceLight, borderRadius: 4, overflow: 'hidden', marginBottom: 20 },
  progressFill: { height: '100%', borderRadius: 4 },
  payBtn: { backgroundColor: 'rgba(139, 92, 246, 0.1)', borderWidth: 1, borderColor: theme.colors.primary, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  payBtnText: { color: theme.colors.primaryLight, fontWeight: 'bold', fontSize: 15 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: theme.colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 25, maxHeight: '90%' },
  modalTitle: { fontSize: 22, fontWeight: 'bold', color: theme.colors.text, marginBottom: 10 },
  label: { fontSize: 13, fontWeight: 'bold', color: theme.colors.textSecondary, marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: theme.colors.surfaceLight, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, padding: 12, fontSize: 16, color: theme.colors.text },
  
  toggleContainer: { flexDirection: 'row', backgroundColor: theme.colors.surfaceLight, borderRadius: 10, padding: 4, marginBottom: 10 },
  toggleBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  toggleBtnActive: { backgroundColor: theme.colors.primary },
  toggleBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold' },
  toggleBtnTextActive: { color: '#FFF', fontWeight: 'bold' },

  chipsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceLight },
  chipActive: { backgroundColor: 'rgba(139, 92, 246, 0.15)', borderColor: theme.colors.primary },
  chipText: { color: theme.colors.textSecondary, fontSize: 13 },
  chipTextActive: { color: theme.colors.primary, fontWeight: 'bold' },

  tplCard: { backgroundColor: theme.colors.surfaceLight, padding: 15, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: theme.colors.border },
  tplTitle: { fontSize: 16, fontWeight: 'bold', color: theme.colors.text },
  tplDesc: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 4 },

  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 15, marginTop: 30, marginBottom: 20 },
  cancelBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10 },
  cancelBtnText: { color: theme.colors.textSecondary, fontWeight: 'bold', fontSize: 15 },
  saveBtn: { backgroundColor: theme.colors.primary, paddingVertical: 12, paddingHorizontal: 25, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { color: theme.colors.text, fontWeight: 'bold', fontSize: 15 }
});
