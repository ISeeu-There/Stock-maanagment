<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { Plus, Search, Edit2, Trash2, X, User, Truck, ChevronDown, CheckCircle2, AlertTriangle } from 'lucide-vue-next';

const { t } = useI18n();
const contacts = ref<any[]>([]);
const showModal = ref(false);
const editingContact = ref<any>(null);
const searchQuery = ref('');
const filterType = ref('all');
const deleteConfirmId = ref<string | null>(null);
const isDeleting = ref(false);
const notification = ref<{ type: 'success' | 'error', message: string } | null>(null);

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
});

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
    showNotification('error', t('common.error'));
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
                         c.email.toLowerCase().includes(searchQuery.value.toLowerCase());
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
        <div class="relative min-w-[200px]">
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

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <div v-for="contact in filteredContacts" :key="contact.id" class="bg-white rounded-2xl border border-[#E5E5E5] p-6 shadow-sm hover:shadow-md transition-all group">
        <div class="flex justify-between items-start mb-4">
          <div class="flex items-center gap-3">
            <div :class="contact.type === 'client' ? 'bg-blue-50 text-blue-600' : 'bg-purple-50 text-purple-600'" class="p-3 rounded-xl">
              <component :is="User" v-if="contact.type === 'client'" class="w-6 h-6" />
              <component :is="Truck" v-else class="w-6 h-6" />
            </div>
            <div>
              <h3 class="font-bold text-lg">{{ contact.name }}</h3>
              <span :class="contact.type === 'client' ? 'text-blue-600 bg-blue-50' : 'text-purple-600 bg-purple-50'" class="text-xs font-bold uppercase px-2 py-0.5 rounded-full">
                {{ t('common.' + contact.type) }}
              </span>
            </div>
          </div>
          <div class="flex gap-2 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
            <button @click="openModal(contact)" class="p-2 hover:bg-gray-100 rounded-lg text-gray-600 bg-gray-50 lg:bg-transparent">
              <component :is="Edit2" class="w-4 h-4" />
            </button>
            <button @click="deleteConfirmId = contact.id" class="p-2 hover:bg-red-50 rounded-lg text-red-600 bg-red-50 lg:bg-transparent">
              <component :is="Trash2" class="w-4 h-4" />
            </button>
          </div>
        </div>

        <div class="space-y-3 text-sm text-gray-600">
          <div class="flex items-center gap-2">
            <span class="font-medium w-16">{{ t('common.email') }}:</span>
            <span class="truncate">{{ contact.email }}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="font-medium w-16">{{ t('common.phone') }}:</span>
            <span>{{ contact.phone }}</span>
          </div>
          <div class="flex items-start gap-2">
            <span class="font-medium w-16">{{ t('common.address') }}:</span>
            <span class="flex-1 line-clamp-2">{{ contact.address }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom sm:zoom-in duration-200">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 class="text-xl font-bold">{{ editingContact ? t('contacts.editContact') : t('contacts.addNew') }}</h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <form @submit.prevent="handleSubmit" class="p-6 space-y-4">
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
            <input v-model="form.phone" type="tel" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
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
