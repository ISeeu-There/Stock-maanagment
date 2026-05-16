<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, onSnapshot, query, orderBy, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { Plus, Search, FileText, Download, Printer, X, ShoppingCart, User, Package, Trash2, ChevronDown, CheckCircle2, AlertTriangle } from 'lucide-vue-next';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

const { t } = useI18n();
const orders = ref<any[]>([]);
const products = ref<any[]>([]);
const contacts = ref<any[]>([]);
const showModal = ref(false);
const loading = ref(false);
const searchQuery = ref('');
const notification = ref<{ type: 'success' | 'error', message: string } | null>(null);

const showNotification = (type: 'success' | 'error', message: string) => {
  notification.value = { type, message };
  setTimeout(() => {
    notification.value = null;
  }, 3000);
};

const newOrder = ref({
  clientId: '',
  items: [] as any[],
  status: 'completed',
  type: 'sale' as 'sale' | 'purchase'
});

const filteredContactsForNewOrder = computed(() => {
  return contacts.value.filter(c => c.type === (newOrder.value.type === 'sale' ? 'client' : 'supplier'));
});

onMounted(() => {
  onSnapshot(query(collection(db, 'orders'), orderBy('date', 'desc')), (snapshot) => {
    orders.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  });
  onSnapshot(collection(db, 'products'), (snapshot) => {
    products.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'products');
  });
  onSnapshot(collection(db, 'contacts'), (snapshot) => {
    contacts.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'contacts');
  });
});

const addItem = () => {
  newOrder.value.items.push({ productId: '', quantity: 1, price: 0 });
};

const removeItem = (index: number) => {
  newOrder.value.items.splice(index, 1);
};

const updateItemPrice = (index: number) => {
  const item = newOrder.value.items[index];
  const product = products.value.find(p => p.id === item.productId);
  if (product) {
    if (newOrder.value.type === 'sale') {
      item.price = product.price;
      if (product.promotion?.active) {
        item.price = product.price * (1 - product.promotion.discount / 100);
      }
    } else {
      item.price = product.purchasePrice || 0;
    }
  }
};

const orderTotal = computed(() => {
  return newOrder.value.items.reduce((acc, item) => acc + (item.price * item.quantity), 0);
});

const errorMessage = ref('');

const handleSubmit = async () => {
  errorMessage.value = '';
  if (!newOrder.value.clientId) {
    errorMessage.value = t('orders.chooseClient');
    return;
  }
  
  if (newOrder.value.items.length === 0) {
    errorMessage.value = t('orders.noItems');
    return;
  }

  // Validate all items have a product and valid quantity
  for (const item of newOrder.value.items) {
    if (!item.productId) {
      errorMessage.value = t('common.search');
      return;
    }
    if (item.quantity <= 0) {
      errorMessage.value = t('common.quantity') + ' > 0';
      return;
    }
    
    const product = products.value.find(p => p.id === item.productId);
    if (product && newOrder.value.type === 'sale' && item.quantity > product.stock) {
      errorMessage.value = `${t('nav.products')} "${product.name}": ${t('dashboard.lowStock').replace('{name}', '')} (${product.stock})`;
      return;
    }
  }

  loading.value = true;
  try {
    const currentUserId = auth.currentUser?.uid;
    if (!currentUserId) throw new Error("User not authenticated");

    await runTransaction(db, async (transaction) => {
      // 1. PERFORM ALL READS FIRST
      const productDocs: { [id: string]: any } = {};
      for (const item of newOrder.value.items) {
        if (!productDocs[item.productId]) {
          const productRef = doc(db, 'products', item.productId);
          const productDoc = await transaction.get(productRef);
          if (!productDoc.exists()) throw new Error(`Product ${item.productId} does not exist!`);
          productDocs[item.productId] = productDoc.data();
        }
      }

      // 2. NOW PERFORM ALL WRITES
      const orderData = {
        ...newOrder.value,
        total: orderTotal.value,
        date: new Date().toISOString(),
        userId: currentUserId
      };

      // Create Order
      const orderRef = doc(collection(db, 'orders'));
      transaction.set(orderRef, orderData);

      // Update Stock and Create Transactions
      for (const item of newOrder.value.items) {
        const productRef = doc(db, 'products', item.productId);
        const productData = productDocs[item.productId];
        const currentStock = productData.stock || 0;
        
        const isSale = newOrder.value.type === 'sale';
        const newStock = isSale ? currentStock - item.quantity : currentStock + item.quantity;
        
        if (isSale && newStock < 0) {
          throw new Error(`${t('nav.products')} "${productData.name}": Stock insuffisant (${currentStock})`);
        }

        transaction.update(productRef, { stock: newStock });

        const txRef = doc(collection(db, 'transactions'));
        transaction.set(txRef, {
          productId: item.productId,
          productName: productData.name,
          type: isSale ? 'out' : 'in',
          quantity: item.quantity,
          date: new Date().toISOString(),
          userId: currentUserId,
          orderId: orderRef.id
        });
      }
    });

    showModal.value = false;
    newOrder.value = { clientId: '', items: [], status: 'completed', type: 'sale' };
    showNotification('success', t('common.success'));
  } catch (err: any) {
    errorMessage.value = err.message || 'Unknown error';
    handleFirestoreError(err, OperationType.WRITE, 'orders/transaction');
  } finally {
    loading.value = false;
  }
};

const generatePDF = (order: any) => {
  const doc = new jsPDF();
  const client = contacts.value.find(c => c.id === order.clientId);
  const isSale = order.type === 'sale' || !order.type; // Fallback for old orders
  
  doc.setFontSize(20);
  doc.text(isSale ? t('orders.receiptTitle') : t('common.purchase'), 105, 20, { align: 'center' });
  
  doc.setFontSize(10);
  doc.text(`${t('orders.orderId')}: ${order.id}`, 20, 40);
  doc.text(`${t('common.date')}: ${new Date(order.date).toLocaleString()}`, 20, 45);
  
  doc.text((isSale ? t('orders.clientInfo') : t('common.suppliers')) + ':', 20, 60);
  doc.text(`${t('common.name')}: ${client?.name || 'Unknown'}`, 20, 65);
  doc.text(`${t('common.email')}: ${client?.email || 'N/A'}`, 20, 70);
  doc.text(`${t('common.phone')}: ${client?.phone || 'N/A'}`, 20, 75);

  const tableData = order.items.map((item: any) => {
    const product = products.value.find(p => p.id === item.productId);
    return [
      product?.name || 'Unknown',
      item.quantity,
      `${item.price.toFixed(2)} د.ج`,
      `${(item.quantity * item.price).toFixed(2)} د.ج`
    ];
  });

  (doc as any).autoTable({
    startY: 90,
    head: [[t('common.name'), t('common.quantity'), t('common.price'), t('orders.subtotal')]],
    body: tableData,
    foot: [['', '', isSale ? t('dashboard.revenue') : t('common.cost'), `${order.total.toFixed(2)} د.ج`]],
    theme: 'striped'
  });

  doc.save(`${isSale ? 'sale' : 'purchase'}_${order.id}.pdf`);
};

const filteredOrders = computed(() => {
  return orders.value.filter(o => {
    const client = contacts.value.find(c => c.id === o.clientId);
    return client?.name.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
           o.id.toLowerCase().includes(searchQuery.value.toLowerCase());
  });
});
</script>

<template>
  <div class="space-y-6">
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

    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="relative flex-1 max-w-md">
          <component :is="Search" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input 
            v-model="searchQuery"
            type="text" 
            :placeholder="t('common.search')" 
            class="w-full pl-10 pr-4 py-2 bg-white border border-[#E5E5E5] rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
          />
        </div>
        <button @click="showModal = true" class="flex items-center justify-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all">
          <component :is="Plus" class="w-5 h-5" />
          {{ t('orders.createOrder') }}
        </button>
    </div>

    <!-- Orders Table -->
    <div class="bg-white rounded-2xl border border-[#E5E5E5] shadow-sm overflow-x-auto">
      <table class="w-full text-left min-w-[700px]">
        <thead class="bg-gray-50 border-b border-[#E5E5E5]">
          <tr>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('orders.orderId') }}</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.name') }}</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.type') }}</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('dashboard.revenue') }} / {{ t('common.cost') }}</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.date') }}</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[#E5E5E5]">
          <tr v-for="order in filteredOrders" :key="order.id" class="hover:bg-gray-50 transition-colors">
            <td class="px-6 py-4 font-mono text-xs text-gray-500">#{{ order.id.slice(0, 8) }}</td>
            <td class="px-6 py-4 font-medium">{{ contacts.find(c => c.id === order.clientId)?.name || 'Unknown' }}</td>
            <td class="px-6 py-4">
              <span 
                v-if="contacts.find(c => c.id === order.clientId)"
                :class="[
                  'px-2 py-1 text-[10px] font-bold uppercase rounded-md tracking-wider',
                  contacts.find(c => c.id === order.clientId)?.type === 'client' 
                    ? 'bg-blue-50 text-blue-600 border border-blue-100' 
                    : 'bg-purple-50 text-purple-600 border border-purple-100'
                ]"
              >
                {{ t('common.' + contacts.find(c => c.id === order.clientId)?.type) }}
              </span>
              <span v-else class="text-xs text-gray-400">--</span>
            </td>
            <td class="px-6 py-4 font-bold" :class="order.type === 'purchase' ? 'text-blue-600' : 'text-orange-600'">{{ order.total.toFixed(2) }} د.ج</td>
            <td class="px-6 py-4 text-sm text-gray-500">{{ new Date(order.date).toLocaleDateString() }}</td>
            <td class="px-6 py-4">
              <button @click="generatePDF(order)" class="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-medium text-sm">
                <component :is="Download" class="w-4 h-4" />
                PDF
              </button>
            </td>
          </tr>
          <tr v-if="orders.length === 0">
            <td colspan="5" class="px-6 py-12 text-center text-gray-500">{{ t('orders.noOrders') }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- New Order Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white w-full max-w-4xl rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom sm:zoom-in duration-200 h-[95vh] sm:h-auto flex flex-col">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-white shrink-0">
          <h3 class="text-xl font-bold flex items-center gap-2">
            <component :is="ShoppingCart" class="w-6 h-6 text-orange-600" />
            {{ t('orders.createOrder') }}
          </h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <div class="p-6 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-3 gap-8">
          <!-- Left: Order Details -->
          <div class="lg:col-span-2 space-y-6">
            <!-- Order Type Selector -->
            <div class="flex p-1 bg-gray-100 rounded-xl w-fit">
              <button 
                @click="newOrder.type = 'sale'; newOrder.clientId = ''; newOrder.items = []"
                :class="[
                  'px-6 py-2 rounded-lg text-sm font-bold transition-all',
                  newOrder.type === 'sale' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                ]"
              >
                {{ t('common.sale') }}
              </button>
              <button 
                @click="newOrder.type = 'purchase'; newOrder.clientId = ''; newOrder.items = []"
                :class="[
                  'px-6 py-2 rounded-lg text-sm font-bold transition-all',
                  newOrder.type === 'purchase' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                ]"
              >
                {{ t('common.purchase') }}
              </button>
            </div>

            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700 flex items-center gap-2">
                <component :is="User" class="w-4 h-4" />
                {{ newOrder.type === 'sale' ? t('orders.selectClient') : t('common.suppliers') }}
              </label>
              <div class="relative">
                <select v-model="newOrder.clientId" class="w-full appearance-none px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500 bg-white pe-10">
                  <option value="">{{ newOrder.type === 'sale' ? t('orders.chooseClient') : t('common.suppliers') }}</option>
                  <option v-for="c in filteredContactsForNewOrder" :key="c.id" :value="c.id">
                    {{ c.name }}
                  </option>
                </select>
                <div class="absolute inset-y-0 end-3 flex items-center pointer-events-none text-gray-400">
                  <component :is="ChevronDown" class="w-4 h-4" />
                </div>
              </div>
            </div>

            <div class="space-y-4">
              <div class="flex items-center justify-between">
                <h4 class="font-bold flex items-center gap-2">
                  <component :is="Package" class="w-4 h-4" />
                  {{ t('nav.products') }}
                </h4>
                <button @click="addItem" class="text-sm font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1">
                  <component :is="Plus" class="w-4 h-4" />
                  {{ t('common.add') }}
                </button>
              </div>

              <div class="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                <div v-for="(item, index) in newOrder.items" :key="index" class="flex items-end gap-3 p-4 bg-gray-50 rounded-xl border border-[#E5E5E5]">
                  <div class="flex-1 space-y-1">
                    <label class="text-xs font-bold text-gray-500">{{ t('common.name') }}</label>
                    <div class="relative">
                      <select v-model="item.productId" @change="updateItemPrice(index)" class="w-full appearance-none px-3 py-2 bg-white border border-[#E5E5E5] rounded-lg outline-none pe-8">
                        <option value="">{{ t('common.search') }}...</option>
                        <option v-for="p in products" :key="p.id" :value="p.id" :disabled="newOrder.type === 'sale' && p.stock <= 0">
                          {{ p.name }} (Stock: {{ p.stock }})
                        </option>
                      </select>
                      <div class="absolute inset-y-0 end-2 flex items-center pointer-events-none text-gray-400">
                        <component :is="ChevronDown" class="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                  <div class="w-24 space-y-1">
                    <label class="text-xs font-bold text-gray-500">{{ t('common.quantity') }}</label>
                    <input v-model.number="item.quantity" type="number" min="1" class="w-full px-3 py-2 bg-white border border-[#E5E5E5] rounded-lg outline-none" />
                  </div>
                  <div class="w-24 space-y-1">
                    <label class="text-xs font-bold text-gray-500">{{ t('common.price') }}</label>
                    <div class="px-3 py-2 bg-white border border-[#E5E5E5] rounded-lg text-gray-500 font-medium">
                      {{ item.price }}
                    </div>
                  </div>
                  <button @click="removeItem(index)" class="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                    <component :is="Trash2" class="w-5 h-5" />
                  </button>
                </div>
                <div v-if="newOrder.items.length === 0" class="text-center py-12 border-2 border-dashed border-[#E5E5E5] rounded-xl text-gray-400">
                  {{ t('orders.noItems') }}
                </div>
              </div>
            </div>
          </div>

          <!-- Right: Summary -->
          <div class="bg-gray-50 p-6 rounded-2xl border border-[#E5E5E5] h-fit space-y-6">
            <h4 class="font-bold text-lg">{{ t('orders.summary') }}</h4>
            <div class="space-y-3">
              <div class="flex justify-between text-gray-600">
                <span>{{ t('orders.subtotal') }}</span>
                <span>{{ orderTotal.toFixed(2) }} د.ج</span>
              </div>
              <div class="flex justify-between text-gray-600">
                <span>{{ t('orders.tax') }} (0%)</span>
                <span>0.00 د.ج</span>
              </div>
              <div class="pt-3 border-t border-[#E5E5E5] flex justify-between font-bold text-xl">
                <span>{{ newOrder.type === 'sale' ? t('common.revenue') : t('common.cost') }}</span>
                <span :class="newOrder.type === 'sale' ? 'text-orange-600' : 'text-blue-600'">{{ orderTotal.toFixed(2) }} د.ج</span>
              </div>
            </div>

            <div v-if="errorMessage" class="p-3 bg-red-50 border border-red-100 text-red-600 text-sm rounded-xl animate-shake">
              {{ errorMessage }}
            </div>

            <button 
              @click="handleSubmit"
              :disabled="!newOrder.clientId || newOrder.items.length === 0 || loading"
              class="w-full py-4 bg-orange-600 text-white rounded-xl font-bold shadow-lg shadow-orange-200 hover:bg-orange-700 transition-all active:scale-[0.98] disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2"
            >
              <span v-if="loading" class="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
              {{ loading ? t('common.loading') : t('common.save') }}
            </button>
            <p class="text-xs text-center text-gray-400">
              {{ t('orders.stockAutoUpdate') }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
