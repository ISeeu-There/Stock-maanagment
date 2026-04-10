<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { db } from '../firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy } from 'firebase/firestore';
import { Plus, Search, Edit2, Trash2, X, User, Truck } from 'lucide-vue-next';

const contacts = ref<any[]>([]);
const showModal = ref(false);
const editingContact = ref<any>(null);
const searchQuery = ref('');
const filterType = ref('all');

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
  } catch (err) {
    console.error(err);
  }
};

const handleDelete = async (id: string) => {
  if (confirm('Are you sure you want to delete this contact?')) {
    await deleteDoc(doc(db, 'contacts', id));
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
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex flex-1 gap-4 max-w-2xl">
        <div class="relative flex-1">
          <component :is="Search" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input 
            v-model="searchQuery"
            type="text" 
            placeholder="Search contacts..." 
            class="w-full pl-10 pr-4 py-2 bg-white border border-[#E5E5E5] rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
          />
        </div>
        <select v-model="filterType" class="px-4 py-2 bg-white border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500">
          <option value="all">All Types</option>
          <option value="client">Clients</option>
          <option value="supplier">Suppliers</option>
        </select>
      </div>
      <button @click="openModal()" class="flex items-center justify-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all">
        <component :is="Plus" class="w-5 h-5" />
        Add Contact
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
                {{ contact.type }}
              </span>
            </div>
          </div>
          <div class="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button @click="openModal(contact)" class="p-2 hover:bg-gray-100 rounded-lg text-gray-600">
              <component :is="Edit2" class="w-4 h-4" />
            </button>
            <button @click="handleDelete(contact.id)" class="p-2 hover:bg-red-50 rounded-lg text-red-600">
              <component :is="Trash2" class="w-4 h-4" />
            </button>
          </div>
        </div>

        <div class="space-y-3 text-sm text-gray-600">
          <div class="flex items-center gap-2">
            <span class="font-medium w-16">Email:</span>
            <span class="truncate">{{ contact.email }}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="font-medium w-16">Phone:</span>
            <span>{{ contact.phone }}</span>
          </div>
          <div class="flex items-start gap-2">
            <span class="font-medium w-16">Address:</span>
            <span class="flex-1 line-clamp-2">{{ contact.address }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
      <div class="bg-white w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 class="text-xl font-bold">{{ editingContact ? 'Edit Contact' : 'Add New Contact' }}</h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <form @submit.prevent="handleSubmit" class="p-6 space-y-4">
          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">Name</label>
            <input v-model="form.name" type="text" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
          </div>
          
          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">Type</label>
            <div class="flex gap-4">
              <label class="flex-1 flex items-center justify-center gap-2 p-3 border rounded-xl cursor-pointer transition-all" :class="form.type === 'client' ? 'bg-blue-50 border-blue-200 text-blue-600 font-bold' : 'border-[#E5E5E5]'">
                <input type="radio" v-model="form.type" value="client" class="sr-only" />
                <component :is="User" class="w-4 h-4" />
                Client
              </label>
              <label class="flex-1 flex items-center justify-center gap-2 p-3 border rounded-xl cursor-pointer transition-all" :class="form.type === 'supplier' ? 'bg-purple-50 border-purple-200 text-purple-600 font-bold' : 'border-[#E5E5E5]'">
                <input type="radio" v-model="form.type" value="supplier" class="sr-only" />
                <component :is="Truck" class="w-4 h-4" />
                Supplier
              </label>
            </div>
          </div>

          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">Email</label>
            <input v-model="form.email" type="email" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
          </div>

          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">Phone</label>
            <input v-model="form.phone" type="tel" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
          </div>

          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">Address</label>
            <textarea v-model="form.address" rows="2" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500"></textarea>
          </div>

          <div class="flex justify-end gap-3 pt-4">
            <button type="button" @click="showModal = false" class="px-6 py-2 border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 transition-all">Cancel</button>
            <button type="submit" class="px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]">
              {{ editingContact ? 'Save Changes' : 'Create Contact' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
