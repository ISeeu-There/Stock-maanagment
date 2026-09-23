<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, orderBy, limit, onSnapshot, getDocs } from 'firebase/firestore';
import { ArrowUpRight, ArrowDownRight, AlertTriangle, Clock, TrendingUp, Package, Bell, Download, X, Search, ChevronRight, CheckCircle2 } from 'lucide-vue-next';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { downloadOrSharePDF } from '../utils/pdfHelper';

const { t, locale } = useI18n();
const transactions = ref<any[]>([]);
const products = ref<any[]>([]);
const contacts = ref<any[]>([]);
const orders = ref<any[]>([]);
const loading = ref(true);
const exportingPdf = ref(false);

// Active detail modal: 'products' | 'value' | 'alerts' | null
const activeModal = ref<'products' | 'value' | 'alerts' | null>(null);
const modalSearchQuery = ref('');
const notification = ref<{ type: 'success' | 'error', message: string } | null>(null);

const showNotification = (type: 'success' | 'error', message: string) => {
  notification.value = { type, message };
  setTimeout(() => {
    notification.value = null;
  }, 3000);
};

onMounted(() => {
  // Listen to recent transactions
  const qTransactions = query(collection(db, 'transactions'), orderBy('date', 'desc'), limit(15));
  onSnapshot(qTransactions, (snapshot) => {
    transactions.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }, (error) => {
    handleFirestoreError(error, OperationType.GET, 'transactions');
  });

  // Listen to products
  const qProducts = query(collection(db, 'products'));
  onSnapshot(qProducts, (snapshot) => {
    products.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    loading.value = false;
  }, (error) => {
    handleFirestoreError(error, OperationType.GET, 'products');
    loading.value = false;
  });

  // Listen to contacts
  onSnapshot(query(collection(db, 'contacts')), (snapshot) => {
    contacts.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });

  // Listen to orders
  onSnapshot(query(collection(db, 'orders')), (snapshot) => {
    orders.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });
});

const getContactInfo = (tx: any) => {
  const cId = tx.contactId || tx.clientId;
  if (cId) {
    const contact = contacts.value.find(c => c.id === cId);
    if (contact) {
      return { name: contact.name, type: contact.type || 'client' };
    }
  }

  if (tx.orderId) {
    const order = orders.value.find(o => o.id === tx.orderId);
    if (order) {
      if (order.clientId) {
        const contact = contacts.value.find(c => c.id === order.clientId);
        if (contact) return { name: contact.name, type: contact.type || 'client' };
      }
      const orderType = order.type === 'purchase' ? 'supplier' : 'client';
      if (tx.contactName || tx.clientName) {
        return { name: tx.contactName || tx.clientName, type: orderType };
      }
    }
  }

  if (tx.contactName || tx.clientName) {
    const fallbackType = tx.contactType || (tx.type === 'in' ? 'supplier' : 'client');
    return { name: tx.contactName || tx.clientName, type: fallbackType };
  }

  return null;
};

const lowStockProducts = computed(() => {
  return products.value.filter(p => p.stock <= (p.minStock || 5));
});

const nearExpiryProducts = computed(() => {
  const now = new Date();
  const thirtyDaysFromNow = new Date();
  thirtyDaysFromNow.setDate(now.getDate() + 30);
  
  return products.value.filter(p => {
    if (!p.endDate) return false;
    const expiryDate = new Date(p.endDate);
    return expiryDate > now && expiryDate <= thirtyDaysFromNow;
  });
});

const stats = computed(() => {
  const totalStock = products.value.reduce((acc, p) => acc + (Number(p.stock) || 0), 0);
  const totalValue = products.value.reduce((acc, p) => acc + ((Number(p.stock) || 0) * (Number(p.price) || 0)), 0);
  const totalCost = products.value.reduce((acc, p) => acc + ((Number(p.stock) || 0) * (Number(p.purchasePrice) || Number(p.price) || 0)), 0);
  const potentialProfit = Math.max(0, totalValue - totalCost);
  return { totalStock, totalValue, totalCost, potentialProfit };
});

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString(locale.value, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const openCardDetail = (type: 'products' | 'value' | 'alerts') => {
  modalSearchQuery.value = '';
  activeModal.value = type;
};

// Filtered products for modal
const modalFilteredProducts = computed(() => {
  if (!modalSearchQuery.value) return products.value;
  const q = modalSearchQuery.value.toLowerCase();
  return products.value.filter(p => 
    (p.name || '').toLowerCase().includes(q) ||
    (p.category || '').toLowerCase().includes(q)
  );
});

// Export all transactions as PDF
const exportTransactionsPDF = async () => {
  exportingPdf.value = true;
  try {
    // Fetch all transactions for a complete export
    const snapshot = await getDocs(query(collection(db, 'transactions'), orderBy('date', 'desc')));
    const allTx = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

    const doc = new jsPDF();
    
    doc.setFontSize(18);
    doc.text('RAPPORT DES TRANSACTIONS / TRANSACTIONS', 105, 20, { align: 'center' });
    
    doc.setFontSize(10);
    doc.text(`Date: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 20, 32);
    doc.text(`Total: ${allTx.length} transactions`, 20, 38);

    const tableRows = allTx.map((tx: any) => {
      const prodName = tx.productName || products.value.find(p => p.id === tx.productId)?.name || 'Unknown';
      const info = getContactInfo(tx);
      const contactText = info ? `${info.name} (${info.type.toUpperCase()})` : '--';
      const isStockIn = tx.type === 'in';
      return [
        new Date(tx.date).toLocaleDateString() + ' ' + new Date(tx.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        prodName,
        contactText,
        isStockIn ? 'STOCK IN (Entree)' : 'STOCK OUT (Sortie)',
        tx.quantity
      ];
    });

    (doc as any).autoTable({
      startY: 46,
      head: [['Date', 'Produit / Product', 'Client / Supplier', 'Type', 'Quantite / Qty']],
      body: tableRows,
      theme: 'striped',
      headStyles: { fillColor: [234, 88, 12] }
    });

    const filename = `transactions_report_${new Date().toISOString().slice(0, 10)}.pdf`;
    await downloadOrSharePDF(doc, filename);
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', err.message || 'Error exporting PDF');
  } finally {
    exportingPdf.value = false;
  }
};
</script>

<template>
  <div class="space-y-6 sm:space-y-8" :class="{ 'font-arabic': locale === 'ar' }">
    <!-- Notification -->
    <div v-if="notification" 
      :class="[
        'fixed top-4 right-4 z-[100] p-4 rounded-xl shadow-lg border animate-in slide-in-from-right duration-300',
        notification.type === 'success' ? 'bg-green-50 border-green-100 text-green-700' : 'bg-red-50 border-red-100 text-red-700'
      ]"
    >
      <div class="flex items-center gap-3">
        <component :is="notification.type === 'success' ? CheckCircle2 : AlertTriangle" class="w-5 h-5" />
        <p class="font-medium">{{ notification.message }}</p>
      </div>
    </div>

    <!-- Clickable Stats Grid with Popup indicators -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
      <!-- Total Products Card -->
      <div 
        @click="openCardDetail('products')"
        class="bg-white p-5 sm:p-6 rounded-2xl border border-[#E5E5E5] shadow-sm hover:shadow-md hover:border-blue-300 cursor-pointer transition-all active:scale-[0.99] group relative overflow-hidden"
      >
        <div class="flex items-center justify-between mb-3">
          <div class="p-2.5 bg-blue-50 rounded-xl text-blue-600 group-hover:scale-110 transition-transform">
            <component :is="Package" class="w-6 h-6" />
          </div>
          <span class="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full flex items-center gap-1">
            {{ t('dashboard.totalProducts') }}
            <component :is="ChevronRight" class="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>
        <h3 class="text-3xl font-extrabold text-gray-900 tracking-tight">{{ products.length }}</h3>
        <p class="text-xs text-gray-500 mt-1 flex items-center justify-between">
          <span>{{ stats.totalStock }} {{ t('common.inStock') }}</span>
          <span class="text-blue-600 font-bold underline">{{ t('common.details') }} &rarr;</span>
        </p>
      </div>

      <!-- Stock Value / Revenue Card -->
      <div 
        @click="openCardDetail('value')"
        class="bg-white p-5 sm:p-6 rounded-2xl border border-[#E5E5E5] shadow-sm hover:shadow-md hover:border-green-300 cursor-pointer transition-all active:scale-[0.99] group relative overflow-hidden"
      >
        <div class="flex items-center justify-between mb-3">
          <div class="p-2.5 bg-green-50 rounded-xl text-green-600 group-hover:scale-110 transition-transform">
            <component :is="TrendingUp" class="w-6 h-6" />
          </div>
          <span class="text-xs font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-full flex items-center gap-1">
            {{ t('dashboard.revenue') }}
            <component :is="ChevronRight" class="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>
        <h3 class="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">{{ stats.totalValue.toLocaleString() }} د.ج</h3>
        <p class="text-xs text-gray-500 mt-1 flex items-center justify-between">
          <span>{{ t('common.margin') }}: +{{ stats.potentialProfit.toLocaleString() }} د.ج</span>
          <span class="text-green-600 font-bold underline">{{ t('common.details') }} &rarr;</span>
        </p>
      </div>

      <!-- Alerts Card -->
      <div 
        @click="openCardDetail('alerts')"
        class="bg-white p-5 sm:p-6 rounded-2xl border border-[#E5E5E5] shadow-sm hover:shadow-md hover:border-orange-300 cursor-pointer transition-all active:scale-[0.99] group relative overflow-hidden"
      >
        <div class="flex items-center justify-between mb-3">
          <div class="p-2.5 bg-orange-50 rounded-xl text-orange-600 group-hover:scale-110 transition-transform">
            <component :is="AlertTriangle" class="w-6 h-6" />
          </div>
          <span class="text-xs font-semibold text-orange-700 bg-orange-50 px-2.5 py-1 rounded-full flex items-center gap-1">
            {{ t('dashboard.alerts') }}
            <component :is="ChevronRight" class="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>
        <h3 class="text-3xl font-extrabold text-gray-900 tracking-tight">{{ lowStockProducts.length + nearExpiryProducts.length }}</h3>
        <p class="text-xs text-gray-500 mt-1 flex items-center justify-between">
          <span>{{ lowStockProducts.length }} {{ t('common.min') }}, {{ nearExpiryProducts.length }} {{ t('common.date') }}</span>
          <span class="text-orange-600 font-bold underline">{{ t('common.details') }} &rarr;</span>
        </p>
      </div>
    </div>

    <!-- 2 Column Section: Notifications & Recent Transactions -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
      <!-- Notifications -->
      <div class="space-y-4 sm:space-y-6">
        <h3 class="text-lg font-bold flex items-center gap-2">
          <component :is="Bell" class="w-5 h-5 text-orange-600" />
          {{ t('dashboard.notifications') }}
        </h3>
        
        <div v-if="lowStockProducts.length === 0 && nearExpiryProducts.length === 0" class="bg-white p-8 rounded-2xl border border-[#E5E5E5] text-center">
          <p class="text-gray-500">{{ t('dashboard.noAlerts') }}</p>
        </div>

        <div v-else class="space-y-3">
          <!-- Low Stock -->
          <div v-for="product in lowStockProducts" :key="'low-'+product.id" class="flex items-center gap-4 p-4 bg-orange-50 border border-orange-100 rounded-xl">
            <div class="p-2 bg-white rounded-lg text-orange-600 shadow-sm">
              <component :is="AlertTriangle" class="w-5 h-5" />
            </div>
            <div class="flex-1">
              <p class="font-medium text-orange-900">{{ t('dashboard.lowStock', { name: product.name }) }}</p>
              <p class="text-sm text-orange-700">{{ t('common.quantity') }}: {{ product.stock }} | {{ t('common.min') }}: {{ product.minStock || 5 }}</p>
            </div>
          </div>

          <!-- Near Expiry -->
          <div v-for="product in nearExpiryProducts" :key="'exp-'+product.id" class="flex items-center gap-4 p-4 bg-red-50 border border-red-100 rounded-xl">
            <div class="p-2 bg-white rounded-lg text-red-600 shadow-sm">
              <component :is="Clock" class="w-5 h-5" />
            </div>
            <div class="flex-1">
              <p class="font-medium text-red-900">{{ t('dashboard.nearExpiry', { name: product.name }) }}</p>
              <p class="text-sm text-red-700">{{ t('common.date') }}: {{ formatDate(product.endDate) }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Recent Transactions with PDF Export -->
      <div class="space-y-4 sm:space-y-6">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold flex items-center gap-2">
            <component :is="TrendingUp" class="w-5 h-5 text-blue-600" />
            {{ t('dashboard.recentTransactions') }}
          </h3>
          <button 
            @click="exportTransactionsPDF"
            :disabled="exportingPdf || transactions.length === 0"
            class="flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
            :title="t('dashboard.exportTransactions')"
          >
            <component :is="Download" class="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
        
        <div class="bg-white rounded-2xl border border-[#E5E5E5] shadow-sm overflow-x-auto">
          <table class="w-full text-left min-w-[560px]">
            <thead class="bg-gray-50 border-b border-[#E5E5E5] whitespace-nowrap">
              <tr>
                <th class="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">{{ t('common.name') }}</th>
                <th class="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">{{ t('common.client') }} / {{ t('common.supplier') }}</th>
                <th class="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">{{ t('common.type') }}</th>
                <th class="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">{{ t('common.qty') }}</th>
                <th class="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">{{ t('common.date') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#E5E5E5] whitespace-nowrap">
              <tr v-for="tx in transactions" :key="tx.id" class="hover:bg-gray-50 transition-colors">
                <td class="px-5 py-3.5 font-medium text-sm text-gray-900">{{ tx.productName || products.find(p => p.id === tx.productId)?.name || t('common.unknown') }}</td>
                <td class="px-5 py-3.5 text-sm font-semibold">
                  <div v-if="getContactInfo(tx)" class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-bold text-gray-900">{{ getContactInfo(tx)?.name }}</span>
                    <span 
                      :class="getContactInfo(tx)?.type === 'supplier' 
                        ? 'text-purple-700 bg-purple-50 border-purple-200' 
                        : 'text-blue-700 bg-blue-50 border-blue-200'" 
                      class="px-2 py-0.5 rounded-md text-[10px] font-extrabold border uppercase tracking-wider"
                    >
                      {{ t('common.' + (getContactInfo(tx)?.type || 'client')) }}
                    </span>
                  </div>
                  <span v-else class="text-gray-400 text-xs italic">--</span>
                </td>
                <td class="px-5 py-3.5">
                  <span :class="tx.type === 'in' ? 'text-green-700 bg-green-50 border-green-100' : 'text-orange-700 bg-orange-50 border-orange-100'" class="px-2 py-0.5 rounded-md text-xs font-bold border uppercase">
                    {{ tx.type }}
                  </span>
                </td>
                <td class="px-5 py-3.5 text-gray-700 font-bold text-sm">{{ tx.quantity }}</td>
                <td class="px-5 py-3.5 text-xs text-gray-500">{{ formatDate(tx.date) }}</td>
              </tr>
              <tr v-if="transactions.length === 0">
                <td colspan="5" class="px-6 py-12 text-center text-gray-500">{{ t('dashboard.noTransactions') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- DETAIL POPUP MODALS -->
    <!-- 1. All Products Modal -->
    <div v-if="activeModal === 'products'" @click.self="activeModal = null" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div class="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-white shrink-0">
          <div class="flex items-center gap-2">
            <div class="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <component :is="Package" class="w-5 h-5" />
            </div>
            <div>
              <h3 class="font-bold text-lg text-gray-900">{{ t('dashboard.totalProducts') }} ({{ products.length }})</h3>
              <p class="text-xs text-gray-500">{{ stats.totalStock }} {{ t('common.inStock') }}</p>
            </div>
          </div>
          <button @click="activeModal = null" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-5 h-5" />
          </button>
        </div>

        <div class="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          <!-- Search input -->
          <div class="relative">
            <component :is="Search" class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              v-model="modalSearchQuery" 
              type="text" 
              :placeholder="t('common.search') + ' ' + t('nav.products') + '...'" 
              class="w-full pl-9 pr-4 py-2 border border-[#E5E5E5] rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500" 
            />
          </div>

          <!-- Product Table -->
          <div class="border border-[#E5E5E5] rounded-xl overflow-x-auto">
            <table class="w-full text-left text-sm min-w-[550px]">
              <thead class="bg-gray-50 text-xs font-bold text-gray-500 uppercase border-b whitespace-nowrap">
                <tr>
                  <th class="px-4 py-3">{{ t('common.name') }}</th>
                  <th class="px-4 py-3">{{ t('common.category') }}</th>
                  <th class="px-4 py-3">{{ t('common.quantity') }}</th>
                  <th class="px-4 py-3">{{ t('common.price') }}</th>
                  <th class="px-4 py-3">{{ t('common.status') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 whitespace-nowrap">
                <tr v-for="p in modalFilteredProducts" :key="p.id" class="hover:bg-gray-50">
                  <td class="px-4 py-2.5 font-bold text-gray-900">{{ p.name }}</td>
                  <td class="px-4 py-2.5 text-gray-600 text-xs">{{ p.category || '--' }}</td>
                  <td class="px-4 py-2.5 font-mono font-bold">{{ p.stock }}</td>
                  <td class="px-4 py-2.5 font-bold text-gray-800">{{ Number(p.price || 0).toFixed(2) }} د.ج</td>
                  <td class="px-4 py-2.5">
                    <span 
                      :class="[
                        'px-2 py-0.5 rounded-full text-xs font-bold',
                        p.stock <= 0 ? 'bg-red-50 text-red-700' : p.stock <= (p.minStock || 5) ? 'bg-orange-50 text-orange-700' : 'bg-green-50 text-green-700'
                      ]"
                    >
                      {{ p.stock <= 0 ? t('common.outOfStock') : p.stock <= (p.minStock || 5) ? t('common.min') : t('common.inStock') }}
                    </span>
                  </td>
                </tr>
                <tr v-if="modalFilteredProducts.length === 0">
                  <td colspan="5" class="p-8 text-center text-gray-400">{{ t('products.noProducts') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- 2. Stock Value Breakdown Modal -->
    <div v-if="activeModal === 'value'" @click.self="activeModal = null" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div class="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-white shrink-0">
          <div class="flex items-center gap-2">
            <div class="p-2 bg-green-50 text-green-600 rounded-lg">
              <component :is="TrendingUp" class="w-5 h-5" />
            </div>
            <div>
              <h3 class="font-bold text-lg text-gray-900">{{ t('dashboard.revenue') }} - {{ stats.totalValue.toLocaleString() }} د.ج</h3>
              <p class="text-xs text-green-700 font-medium">{{ t('common.margin') }}: +{{ stats.potentialProfit.toLocaleString() }} د.ج</p>
            </div>
          </div>
          <button @click="activeModal = null" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-5 h-5" />
          </button>
        </div>

        <div class="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          <!-- Quick summary cards -->
          <div class="grid grid-cols-3 gap-3 text-center">
            <div class="p-3 bg-gray-50 rounded-xl border border-gray-200">
              <div class="text-xs text-gray-500">{{ t('dashboard.revenue') }}</div>
              <div class="font-bold text-sm text-gray-900 mt-0.5">{{ stats.totalValue.toLocaleString() }} د.ج</div>
            </div>
            <div class="p-3 bg-blue-50 rounded-xl border border-blue-200">
              <div class="text-xs text-blue-700">{{ t('common.cost') }}</div>
              <div class="font-bold text-sm text-blue-800 mt-0.5">{{ stats.totalCost.toLocaleString() }} د.ج</div>
            </div>
            <div class="p-3 bg-green-50 rounded-xl border border-green-200">
              <div class="text-xs text-green-700 font-bold">{{ t('common.margin') }}</div>
              <div class="font-bold text-sm text-green-800 mt-0.5">+{{ stats.potentialProfit.toLocaleString() }} د.ج</div>
            </div>
          </div>

          <!-- Products value table -->
          <div class="border border-[#E5E5E5] rounded-xl overflow-x-auto">
            <table class="w-full text-left text-sm min-w-[600px]">
              <thead class="bg-gray-50 text-xs font-bold text-gray-500 uppercase border-b whitespace-nowrap">
                <tr>
                  <th class="px-4 py-3">{{ t('common.name') }}</th>
                  <th class="px-4 py-3">{{ t('common.quantity') }}</th>
                  <th class="px-4 py-3">{{ t('common.price') }}</th>
                  <th class="px-4 py-3">{{ t('common.purchasePrice') }}</th>
                  <th class="px-4 py-3">{{ t('orders.subtotal') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 whitespace-nowrap">
                <tr v-for="p in products" :key="p.id" class="hover:bg-gray-50">
                  <td class="px-4 py-2.5 font-bold text-gray-900">{{ p.name }}</td>
                  <td class="px-4 py-2.5 font-mono">{{ p.stock }}</td>
                  <td class="px-4 py-2.5 text-gray-800">{{ Number(p.price || 0).toFixed(2) }} د.ج</td>
                  <td class="px-4 py-2.5 text-gray-500">{{ Number(p.purchasePrice || p.price || 0).toFixed(2) }} د.ج</td>
                  <td class="px-4 py-2.5 font-bold text-green-700">
                    {{ ((Number(p.stock) || 0) * (Number(p.price) || 0)).toLocaleString() }} د.ج
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- 3. Alerts Detail Modal -->
    <div v-if="activeModal === 'alerts'" @click.self="activeModal = null" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div class="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-white shrink-0">
          <div class="flex items-center gap-2">
            <div class="p-2 bg-orange-50 text-orange-600 rounded-lg">
              <component :is="AlertTriangle" class="w-5 h-5" />
            </div>
            <div>
              <h3 class="font-bold text-lg text-gray-900">{{ t('dashboard.alerts') }} ({{ lowStockProducts.length + nearExpiryProducts.length }})</h3>
              <p class="text-xs text-gray-500">{{ t('dashboard.issuesTitle') }}</p>
            </div>
          </div>
          <button @click="activeModal = null" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-5 h-5" />
          </button>
        </div>

        <div class="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          <!-- Low Stock Section -->
          <div>
            <h4 class="font-bold text-sm text-orange-900 mb-2.5 flex items-center gap-2">
              <component :is="AlertTriangle" class="w-4 h-4 text-orange-600" />
              {{ t('common.min') }} Stock ({{ lowStockProducts.length }})
            </h4>
            <div v-if="lowStockProducts.length === 0" class="p-4 bg-gray-50 rounded-xl text-center text-xs text-gray-400">
              No low stock alerts.
            </div>
            <div v-else class="space-y-2">
              <div v-for="p in lowStockProducts" :key="p.id" class="p-3 bg-orange-50/70 border border-orange-200 rounded-xl flex items-center justify-between">
                <div>
                  <span class="font-bold text-gray-900 text-sm">{{ p.name }}</span>
                  <span class="text-xs text-orange-700 block">{{ t('common.quantity') }}: {{ p.stock }} / Min: {{ p.minStock || 5 }}</span>
                </div>
                <span class="px-2.5 py-1 bg-white text-orange-700 border border-orange-200 rounded-lg text-xs font-bold">
                  {{ p.stock <= 0 ? t('common.outOfStock') : 'Reorder' }}
                </span>
              </div>
            </div>
          </div>

          <!-- Expiry Section -->
          <div>
            <h4 class="font-bold text-sm text-red-900 mb-2.5 flex items-center gap-2">
              <component :is="Clock" class="w-4 h-4 text-red-600" />
              Near Expiry ({{ nearExpiryProducts.length }})
            </h4>
            <div v-if="nearExpiryProducts.length === 0" class="p-4 bg-gray-50 rounded-xl text-center text-xs text-gray-400">
              No near expiry alerts.
            </div>
            <div v-else class="space-y-2">
              <div v-for="p in nearExpiryProducts" :key="p.id" class="p-3 bg-red-50/70 border border-red-200 rounded-xl flex items-center justify-between">
                <div>
                  <span class="font-bold text-gray-900 text-sm">{{ p.name }}</span>
                  <span class="text-xs text-red-700 block">{{ t('common.date') }}: {{ formatDate(p.endDate) }}</span>
                </div>
                <span class="px-2.5 py-1 bg-white text-red-700 border border-red-200 rounded-lg text-xs font-bold">
                  Expires Soon
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
