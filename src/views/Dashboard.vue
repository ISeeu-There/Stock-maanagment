<script setup lang="ts">
import { ref, onMounted, computed, onUnmounted } from 'vue';
import { db } from '../firebase';
import { collection, query, orderBy, limit, onSnapshot, where } from 'firebase/firestore';
import { ArrowUpRight, ArrowDownRight, AlertTriangle, Clock, TrendingUp, Package, Bell } from 'lucide-vue-next';

const transactions = ref<any[]>([]);
const products = ref<any[]>([]);
const loading = ref(true);

let unsubscribeTransactions: (() => void) | null = null;
let unsubscribeProducts: (() => void) | null = null;

onMounted(() => {
  // Listen to recent transactions
  const qTransactions = query(collection(db, 'transactions'), orderBy('date', 'desc'), limit(10));
  unsubscribeTransactions = onSnapshot(qTransactions, (snapshot) => {
    transactions.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });

  // Listen to products for notifications
  const qProducts = query(collection(db, 'products'));
  unsubscribeProducts = onSnapshot(qProducts, (snapshot) => {
    products.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    loading.value = false;
  });
});

onUnmounted(() => {
  if (unsubscribeTransactions) unsubscribeTransactions();
  if (unsubscribeProducts) unsubscribeProducts();
});
const lowStockProducts = computed(() => {
  return products.value.filter(p => p.stock <= p.minStock);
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
  const totalStock = products.value.reduce((acc, p) => acc + p.stock, 0);
  const totalValue = products.value.reduce((acc, p) => acc + (p.stock * p.price), 0);
  return { totalStock, totalValue };
});

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};
</script>

<template>
  <div class="space-y-8">
    <!-- Stats Grid -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div class="bg-white p-6 rounded-2xl border border-[#E5E5E5] shadow-sm">
        <div class="flex items-center justify-between mb-4">
          <div class="p-2 bg-blue-50 rounded-lg text-blue-600">
            <component :is="Package" class="w-6 h-6" />
          </div>
          <span class="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded-full">Total Items</span>
        </div>
        <h3 class="text-2xl font-bold">{{ products.length }}</h3>
        <p class="text-sm text-gray-500 mt-1">Unique products in catalog</p>
      </div>

      <div class="bg-white p-6 rounded-2xl border border-[#E5E5E5] shadow-sm">
        <div class="flex items-center justify-between mb-4">
          <div class="p-2 bg-green-50 rounded-lg text-green-600">
            <component :is="TrendingUp" class="w-6 h-6" />
          </div>
          <span class="text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full">Inventory Value</span>
        </div>
        <h3 class="text-2xl font-bold">${{ stats.totalValue.toLocaleString() }}</h3>
        <p class="text-sm text-gray-500 mt-1">Estimated total value</p>
      </div>

      <div class="bg-white p-6 rounded-2xl border border-[#E5E5E5] shadow-sm">
        <div class="flex items-center justify-between mb-4">
          <div class="p-2 bg-orange-50 rounded-lg text-orange-600">
            <component :is="AlertTriangle" class="w-6 h-6" />
          </div>
          <span class="text-xs font-medium text-orange-600 bg-orange-50 px-2 py-1 rounded-full">Alerts</span>
        </div>
        <h3 class="text-2xl font-bold">{{ lowStockProducts.length + nearExpiryProducts.length }}</h3>
        <p class="text-sm text-gray-500 mt-1">Issues requiring attention</p>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <!-- Notifications -->
      <div class="space-y-6">
        <h3 class="text-lg font-bold flex items-center gap-2">
          <component :is="Bell" class="w-5 h-5 text-orange-600" />
          Critical Notifications
        </h3>
        
        <div v-if="lowStockProducts.length === 0 && nearExpiryProducts.length === 0" class="bg-white p-8 rounded-2xl border border-[#E5E5E5] text-center">
          <p class="text-gray-500">All systems clear. No alerts at this time.</p>
        </div>

        <div v-else class="space-y-3">
          <!-- Low Stock -->
          <div v-for="product in lowStockProducts" :key="'low-'+product.id" class="flex items-center gap-4 p-4 bg-orange-50 border border-orange-100 rounded-xl">
            <div class="p-2 bg-white rounded-lg text-orange-600 shadow-sm">
              <component :is="AlertTriangle" class="w-5 h-5" />
            </div>
            <div class="flex-1">
              <p class="font-medium text-orange-900">{{ product.name }} is low on stock</p>
              <p class="text-sm text-orange-700">Current: {{ product.stock }} | Min: {{ product.minStock }}</p>
            </div>
          </div>

          <!-- Near Expiry -->
          <div v-for="product in nearExpiryProducts" :key="'exp-'+product.id" class="flex items-center gap-4 p-4 bg-red-50 border border-red-100 rounded-xl">
            <div class="p-2 bg-white rounded-lg text-red-600 shadow-sm">
              <component :is="Clock" class="w-5 h-5" />
            </div>
            <div class="flex-1">
              <p class="font-medium text-red-900">{{ product.name }} is nearing expiry</p>
              <p class="text-sm text-red-700">Expires on: {{ formatDate(product.endDate) }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Recent Transactions -->
      <div class="space-y-6">
        <h3 class="text-lg font-bold flex items-center gap-2">
          <component :is="TrendingUp" class="w-5 h-5 text-blue-600" />
          Recent Transactions
        </h3>
        
        <div class="bg-white rounded-2xl border border-[#E5E5E5] overflow-hidden shadow-sm">
          <table class="w-full text-left">
            <thead class="bg-gray-50 border-b border-[#E5E5E5]">
              <tr>
                <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Product</th>
                <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
                <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Qty</th>
                <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Date</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#E5E5E5]">
              <tr v-for="tx in transactions" :key="tx.id" class="hover:bg-gray-50 transition-colors">
                <td class="px-6 py-4 font-medium">{{ products.find(p => p.id === tx.productId)?.name || 'Unknown' }}</td>
                <td class="px-6 py-4">
                  <span :class="tx.type === 'in' ? 'text-green-600 bg-green-50' : 'text-red-600 bg-red-50'" class="px-2 py-1 rounded-full text-xs font-medium capitalize">
                    {{ tx.type }}
                  </span>
                </td>
                <td class="px-6 py-4 text-gray-600">{{ tx.quantity }}</td>
                <td class="px-6 py-4 text-xs text-gray-400">{{ formatDate(tx.date) }}</td>
              </tr>
              <tr v-if="transactions.length === 0">
                <td colspan="4" class="px-6 py-12 text-center text-gray-500">No transactions recorded yet.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
