<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { Plus, Search, Edit2, Trash2, X, User, Truck, ChevronDown, CheckCircle2, AlertTriangle, Phone, PhoneCall, DollarSign, CreditCard, Clock, Receipt } from 'lucide-vue-next';

const { t } = useI18n();
const contacts = ref<any[]>([]);
const orders = ref<any[]>([]);
const showModal = ref(false);
const editingContact = ref<any>(null);
const searchQuery = ref('');
const filterType = ref('all');
const deleteConfirmId = ref<string | null>(null);
const isDeleting = ref(false);
const notification = ref<{ type: 'success' | 'error', message: string } | null>(null);

// Deals modal
const selectedContactForDeals = ref<any>(null);
const showDealsModal = ref(false);

const showNotification = (type: 'success' | 'error', message: string) => {
  notification.value = { type, message };
  setTimeout(() => {
    notification.value = null;
  }, 3000);
};

const form = ref({
  name: '',
  type: 'client',
  email: '',
  phone: '',
  address: ''
});

onMounted(() => {
  const q = query(collection(db, 'contacts'), orderBy('name'));
  onSnapshot(q, (snapshot) => {
    contacts.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'contacts');
  });

  onSnapshot(query(collection(db, 'orders'), orderBy('date', 'desc')), (snapshot) => {
    orders.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  });
});

const getDealPaid = (order: any): number => {
  if (!order) return 0;
  if (order.paidAmount !== undefined && order.paidAmount !== null) {
    return Number(order.paidAmount) || 0;
  }
  if (order.remainingAmount !== undefined && order.remainingAmount !== null) {
    return Math.max(0, (Number(order.total) || 0) - Number(order.remainingAmount));
  }
  return 0;
};

const getDealRemaining = (order: any): number => {
  if (!order) return 0;
  const tot = Number(order.total || 0);
  const paid = getDealPaid(order);
  const diff = tot - paid;
  return diff > 0.001 ? diff : 0;
};

const getDealOverpaid = (order: any): number => {
  if (!order) return 0;
  const tot = Number(order.total || 0);
  const paid = getDealPaid(order);
  const diff = paid - tot;
  return diff > 0.001 ? diff : 0;
};

// Calculate deals details for each contact
const contactDealsMap = computed(() => {
  const map: Record<string, { totalOrders: number, totalAmount: number, totalPaid: number, totalRest: number, orders: any[] }> = {};
  for (const order of orders.value) {
    if (!order.clientId) continue;
    if (!map[order.clientId]) {
      map[order.clientId] = { totalOrders: 0, totalAmount: 0, totalPaid: 0, totalRest: 0, orders: [] };
    }
    const tot = Number(order.total || 0);
    const paid = getDealPaid(order);
    const rest = getDealRemaining(order);
    map[order.clientId].totalOrders += 1;
    map[order.clientId].totalAmount += tot;
    map[order.clientId].totalPaid += paid;
    map[order.clientId].totalRest += rest;
    map[order.clientId].orders.push(order);
  }
  return map;
});

const openDealsModal = (contact: any) => {
  selectedContactForDeals.value = contact;
  showDealsModal.value = true;
};

const openModal = (contact: any = null) => {
  if (contact) {
    editingContact.value = contact;
    form.value = { ...contact };
  } else {
    editingContact.value = null;
    form.value = { name: '', type: 'client', email: '', phone: '', address: '' };
  }
  showModal.value = true;
};

const handleSubmit = async () => {
  try {
    if (editingContact.value) {
      await updateDoc(doc(db, 'contacts', editingContact.value.id), form.value);
    } else {
      await addDoc(collection(db, 'contacts'), form.value);
    }
    showModal.value = false;
    showNotification('success', t('common.success'));
  } catch (err: any) {
    console.error("Contact save error:", err);
    showNotification('error', err?.message || t('common.error'));
    handleFirestoreError(err, editingContact.value ? OperationType.UPDATE : OperationType.CREATE, 'contacts');
  }
};

const handleDelete = async (id: string | null) => {
  if (!id) return;
  
  try {
    isDeleting.value = true;
    await deleteDoc(doc(db, 'contacts', id));
    deleteConfirmId.value = null;
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', t('common.error'));
    handleFirestoreError(err, OperationType.DELETE, `contacts/${id}`);
  } finally {
    isDeleting.value = false;
  }
};

const filteredContacts = computed(() => {
  return contacts.value.filter(c => {
    const matchesSearch = c.name.toLowerCase().includes(searchQuery.value.toLowerCase()) || 
                         (c.email || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
                         (c.phone || '').includes(searchQuery.value);
    const matchesType = filterType.value === 'all' || c.type === filterType.value;
    return matchesSearch && matchesType;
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
      <div class="flex flex-1 gap-4 max-w-2xl">
        <div class="relative flex-1">
          <component :is="Search" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input 
            v-model="searchQuery"
            type="text" 
            :placeholder="t('common.search')" 
            class="w-full pl-10 pr-4 py-2 bg-white border border-[#E5E5E5] rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
          />
        </div>
        <div class="relative min-w-[160px] sm:min-w-[200px]">
          <select v-model="filterType" class="w-full appearance-none px-4 py-2 bg-white border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500 pe-10">
            <option value="all">{{ t('common.allTypes') }}</option>
            <option value="client">{{ t('common.clients') }}</option>
            <option value="supplier">{{ t('common.suppliers') }}</option>
          </select>
          <div class="absolute inset-y-0 end-3 flex items-center pointer-events-none text-gray-400">
            <component :is="ChevronDown" class="w-4 h-4" />
          </div>
        </div>
      </div>
      <button @click="openModal()" class="flex items-center justify-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all">
        <component :is="Plus" class="w-5 h-5" />
        {{ t('contacts.addNew') }}
      </button>
    </div>

    <!-- Contacts Grid -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <div v-for="contact in filteredContacts" :key="contact.id" class="bg-white rounded-2xl border border-[#E5E5E5] p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
        <div>
          <!-- Header -->
          <div class="flex justify-between items-start mb-4">
            <div class="flex items-center gap-3">
              <div :class="contact.type === 'client' ? 'bg-blue-50 text-blue-600' : 'bg-purple-50 text-purple-600'" class="p-3 rounded-xl">
                <component :is="User" v-if="contact.type === 'client'" class="w-6 h-6" />
                <component :is="Truck" v-else class="w-6 h-6" />
              </div>
              <div>
                <h3 class="font-bold text-lg text-gray-900 leading-snug">{{ contact.name }}</h3>
                <span :class="contact.type === 'client' ? 'text-blue-600 bg-blue-50 border-blue-100' : 'text-purple-600 bg-purple-50 border-purple-100'" class="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border inline-block mt-0.5">
                  {{ t('common.' + contact.type) }}
                </span>
              </div>
            </div>
            
            <div class="flex items-center gap-1">
              <!-- Direct Phone Call Action in Header if phone exists -->
              <a 
                v-if="contact.phone" 
                :href="'tel:' + contact.phone"
                class="p-2 bg-green-50 hover:bg-green-100 text-green-700 rounded-xl transition-all active:scale-95 flex items-center justify-center"
                :title="t('common.call') + ': ' + contact.phone"
              >
                <component :is="PhoneCall" class="w-4 h-4" />
              </a>
              <button @click="openModal(contact)" class="p-2 hover:bg-gray-100 rounded-xl text-gray-600 transition-colors">
                <component :is="Edit2" class="w-4 h-4" />
              </button>
              <button @click="deleteConfirmId = contact.id" class="p-2 hover:bg-red-50 rounded-xl text-red-600 transition-colors">
                <component :is="Trash2" class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Contact Details -->
          <div class="space-y-2.5 text-sm text-gray-600 mb-4">
            <!-- Click-to-Call Phone Item -->
            <div class="flex items-center gap-2">
              <span class="font-medium w-16 text-xs text-gray-500">{{ t('common.phone') }}:</span>
              <a 
                v-if="contact.phone" 
                :href="'tel:' + contact.phone" 
                class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg text-xs font-bold transition-all group"
                :title="t('common.call')"
              >
                <component :is="Phone" class="w-3.5 h-3.5 group-hover:scale-110 transition-transform" />
                <span class="ltr:font-mono">{{ contact.phone }}</span>
                <span class="text-[10px] text-green-600 underline ms-1">({{ t('common.call') }})</span>
              </a>
              <span v-else class="text-xs text-gray-400">--</span>
            </div>

            <div class="flex items-center gap-2">
              <span class="font-medium w-16 text-xs text-gray-500">{{ t('common.email') }}:</span>
              <span class="truncate text-xs text-gray-800">{{ contact.email || '--' }}</span>
            </div>
            
            <div v-if="contact.address" class="flex items-start gap-2">
              <span class="font-medium w-16 text-xs text-gray-500">{{ t('common.address') }}:</span>
              <span class="flex-1 line-clamp-1 text-xs text-gray-800">{{ contact.address }}</span>
            </div>
          </div>
        </div>

        <!-- Deal / Financial Details Block (Paid vs Rest) -->
        <div class="pt-3 border-t border-gray-100 bg-gray-50/80 -mx-5 -mb-5 p-4 rounded-b-2xl">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold text-gray-700 flex items-center gap-1">
              <component :is="CreditCard" class="w-3.5 h-3.5 text-orange-600" />
              {{ t('common.dealDetails') }}
            </span>
            <button 
              @click="openDealsModal(contact)" 
              class="text-[11px] text-orange-600 hover:text-orange-800 font-bold hover:underline"
            >
              {{ contactDealsMap[contact.id]?.totalOrders || 0 }} {{ t('common.orders') }} &rarr;
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2 text-xs">
            <div class="p-2 bg-white rounded-xl border border-gray-200">
              <div class="text-[10px] text-gray-500 font-medium">{{ t('common.alreadyPaid') }}</div>
              <div class="font-bold text-green-700 text-sm">
                {{ Number(contactDealsMap[contact.id]?.totalPaid || 0).toFixed(2) }} د.ج
              </div>
            </div>

            <div class="p-2 bg-white rounded-xl border" :class="(contactDealsMap[contact.id]?.totalRest || 0) > 0 ? 'border-red-200 bg-red-50/30' : 'border-gray-200'">
              <div class="text-[10px] font-medium" :class="(contactDealsMap[contact.id]?.totalRest || 0) > 0 ? 'text-red-600' : 'text-gray-500'">{{ t('common.remainingRest') }}</div>
              <div class="font-bold text-sm" :class="(contactDealsMap[contact.id]?.totalRest || 0) > 0 ? 'text-red-600' : 'text-gray-700'">
                {{ Number(contactDealsMap[contact.id]?.totalRest || 0).toFixed(2) }} د.ج
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Deals Details Modal for Selected Contact -->
    <div v-if="showDealsModal && selectedContactForDeals" @click.self="showDealsModal = false" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[75] flex items-center justify-center p-4 overflow-y-auto">
      <div class="bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-white shrink-0">
          <div>
            <h3 class="text-lg font-bold text-gray-900 flex items-center gap-2">
              <component :is="Receipt" class="w-5 h-5 text-orange-600" />
              {{ selectedContactForDeals.name }} - {{ t('common.dealDetails') }}
            </h3>
            <span class="text-xs text-gray-500">{{ t('common.' + selectedContactForDeals.type) }}</span>
          </div>
          <button @click="showDealsModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-5 h-5" />
          </button>
        </div>

        <div class="p-6 overflow-y-auto space-y-4">
          <!-- Summary Cards -->
          <div class="grid grid-cols-3 gap-3 text-center">
            <div class="p-3 bg-gray-50 rounded-xl border border-gray-200">
              <div class="text-xs text-gray-500">{{ t('orders.summary') }}</div>
              <div class="font-bold text-sm text-gray-900 mt-1">
                {{ Number(contactDealsMap[selectedContactForDeals.id]?.totalAmount || 0).toFixed(2) }} د.ج
              </div>
            </div>
            <div class="p-3 bg-green-50 rounded-xl border border-green-200">
              <div class="text-xs text-green-700 font-medium">{{ t('common.alreadyPaid') }}</div>
              <div class="font-bold text-sm text-green-800 mt-1">
                {{ Number(contactDealsMap[selectedContactForDeals.id]?.totalPaid || 0).toFixed(2) }} د.ج
              </div>
            </div>
            <div class="p-3 rounded-xl border" :class="(contactDealsMap[selectedContactForDeals.id]?.totalRest || 0) > 0 ? 'bg-red-50 border-red-200 text-red-800' : 'bg-gray-50 border-gray-200 text-gray-700'">
              <div class="text-xs font-medium">{{ t('common.remainingRest') }}</div>
              <div class="font-bold text-sm mt-1">
                {{ Number(contactDealsMap[selectedContactForDeals.id]?.totalRest || 0).toFixed(2) }} د.ج
              </div>
            </div>
          </div>

          <!-- Phone action inside modal -->
          <div v-if="selectedContactForDeals.phone" class="p-3 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between">
            <span class="text-xs font-medium text-gray-600">{{ t('common.phone') }}: {{ selectedContactForDeals.phone }}</span>
            <a 
              :href="'tel:' + selectedContactForDeals.phone" 
              class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <component :is="PhoneCall" class="w-3.5 h-3.5" />
              {{ t('common.call') }}
            </a>
          </div>

          <!-- List of orders -->
          <div class="space-y-2">
            <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider">{{ t('common.orders') }} ({{ contactDealsMap[selectedContactForDeals.id]?.orders.length || 0 }})</h4>
            
            <div v-if="!contactDealsMap[selectedContactForDeals.id]?.orders.length" class="p-6 text-center text-gray-400 border border-dashed rounded-xl text-sm">
              {{ t('orders.noOrders') }}
            </div>

            <div v-else class="space-y-2 max-h-[300px] overflow-y-auto">
              <div 
                v-for="o in contactDealsMap[selectedContactForDeals.id]?.orders" 
                :key="o.id"
                class="p-3 bg-white border border-gray-200 rounded-xl text-xs space-y-1 hover:border-orange-300 transition-colors"
              >
                <div class="flex justify-between items-center">
                  <span class="font-mono text-gray-500 font-medium">#{{ o.id.slice(0, 8) }}</span>
                  <span class="text-gray-400">{{ new Date(o.date).toLocaleDateString() }}</span>
                </div>
                <div class="flex justify-between items-center pt-1">
                  <span class="text-gray-600">{{ t('orders.summary') }}: <strong class="text-gray-900">{{ Number(o.total || 0).toFixed(2) }} د.ج</strong></span>
                  <span class="text-green-700 font-semibold">
                    {{ t('common.alreadyPaid') }}: {{ getDealPaid(o).toFixed(2) }} د.ج
                  </span>
                </div>
                <div class="flex justify-between items-center pt-0.5 border-t border-gray-100">
                  <span class="text-gray-500">{{ (o.items || []).length }} items</span>
                  <span 
                    v-if="getDealRemaining(o) > 0.001"
                    class="text-red-600 font-bold"
                  >
                    {{ t('common.remaining') }}: {{ getDealRemaining(o).toFixed(2) }} د.ج
                  </span>
                  <span 
                    v-else-if="getDealOverpaid(o) > 0.001"
                    class="text-blue-600 font-bold"
                  >
                    Overpaid: +{{ getDealOverpaid(o).toFixed(2) }} د.ج
                  </span>
                  <span 
                    v-else
                    class="text-green-600 font-semibold"
                  >
                    {{ t('common.remaining') }}: 0.00 د.ج
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Contact Edit/Create Modal -->
    <div v-if="showModal" @click.self="showModal = false" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div class="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom sm:zoom-in duration-200 flex flex-col max-h-[90dvh] sm:max-h-[90vh]">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between shrink-0 bg-white">
          <h3 class="text-xl font-bold">{{ editingContact ? t('contacts.editContact') : t('contacts.addNew') }}</h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <form @submit.prevent="handleSubmit" class="p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain">
          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">{{ t('common.name') }}</label>
            <input v-model="form.name" type="text" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
          </div>
          
          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">{{ t('common.type') }}</label>
            <div class="flex gap-4">
              <label class="flex-1 flex items-center justify-center gap-2 p-3 border rounded-xl cursor-pointer transition-all" :class="form.type === 'client' ? 'bg-blue-50 border-blue-200 text-blue-600 font-bold' : 'border-[#E5E5E5]'">
                <input type="radio" v-model="form.type" value="client" class="sr-only" />
                <component :is="User" class="w-4 h-4" />
                {{ t('common.client') }}
              </label>
              <label class="flex-1 flex items-center justify-center gap-2 p-3 border rounded-xl cursor-pointer transition-all" :class="form.type === 'supplier' ? 'bg-purple-50 border-purple-200 text-purple-600 font-bold' : 'border-[#E5E5E5]'">
                <input type="radio" v-model="form.type" value="supplier" class="sr-only" />
                <component :is="Truck" class="w-4 h-4" />
                {{ t('common.supplier') }}
              </label>
            </div>
          </div>

          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">{{ t('common.email') }}</label>
            <input v-model="form.email" type="email" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
          </div>

          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">{{ t('common.phone') }}</label>
            <input v-model="form.phone" type="tel" placeholder="+213..." class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
          </div>

          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">{{ t('common.address') }}</label>
            <textarea v-model="form.address" rows="2" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500"></textarea>
          </div>

          <div class="flex justify-end gap-3 pt-4">
            <button type="button" @click="showModal = false" class="px-6 py-2 border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 transition-all">{{ t('common.cancel') }}</button>
            <button type="submit" class="px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]">
              {{ editingContact ? t('common.save') : t('common.add') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Delete Confirmation Modal -->
    <div v-if="deleteConfirmId" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
      <div class="bg-white w-full max-w-sm rounded-2xl shadow-xl p-6 space-y-6 animate-in zoom-in duration-200">
        <div class="text-center space-y-2">
          <div class="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <Trash2 class="w-8 h-8" />
          </div>
          <h3 class="text-xl font-bold text-gray-900">{{ t('common.delete') }}</h3>
          <p class="text-gray-500">{{ t('contacts.deleteConfirm') }}</p>
        </div>
        <div class="flex gap-3">
          <button 
            @click="deleteConfirmId = null" 
            :disabled="isDeleting"
            class="flex-1 px-4 py-2 border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 disabled:opacity-50 transition-all"
          >
            {{ t('common.cancel') }}
          </button>
          <button 
            @click="handleDelete(deleteConfirmId)" 
            :disabled="isDeleting"
            class="flex-1 px-4 py-2 bg-red-600 text-white rounded-xl font-medium hover:bg-red-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
          >
            <span v-if="isDeleting" class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
            {{ isDeleting ? t('common.loading') : t('common.delete') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
