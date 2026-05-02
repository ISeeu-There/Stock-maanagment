<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { Plus, Search, Edit2, Trash2, X, Calendar, Tag, ChevronDown } from 'lucide-vue-next';

const { t } = useI18n();
const products = ref<any[]>([]);
const categories = ref<any[]>([]);
const showModal = ref(false);
const showCategoryModal = ref(false);
const editingProduct = ref<any>(null);
const searchQuery = ref('');
const deleteConfirmId = ref<string | null>(null);
const isDeleting = ref(false);

const newCategoryName = ref('');

const form = ref({
  name: '',
  description: '',
  category: '',
  stock: 0,
  minStock: 5,
  price: 0,
  startDate: new Date().toISOString().split('T')[0],
  endDate: '',
  promotion: { active: false, discount: 0, endDate: '' }
});

onMounted(() => {
  onSnapshot(query(collection(db, 'products'), orderBy('name')), (snapshot) => {
    products.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'products');
  });

  onSnapshot(query(collection(db, 'categories'), orderBy('name')), (snapshot) => {
    categories.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  });
});

const handleAddCategory = async () => {
  if (!newCategoryName.value.trim()) return;
  try {
    await addDoc(collection(db, 'categories'), {
      name: newCategoryName.value.trim(),
      createdAt: serverTimestamp()
    });
    newCategoryName.value = '';
    showCategoryModal.value = false;
  } catch (err: any) {
    handleFirestoreError(err, OperationType.CREATE, 'categories');
  }
};

const openModal = (product: any = null) => {
  if (product) {
    editingProduct.value = product;
    form.value = { ...product };
  } else {
    editingProduct.value = null;
    form.value = {
      name: '',
      description: '',
      category: '',
      stock: 0,
      minStock: 5,
      price: 0,
      startDate: new Date().toISOString().split('T')[0],
      endDate: '',
      promotion: { active: false, discount: 0, endDate: '' }
    };
  }
  showModal.value = true;
};

const handleSubmit = async () => {
  try {
    const productData = { ...form.value };
    if (editingProduct.value) {
      await updateDoc(doc(db, 'products', editingProduct.value.id), productData);
    } else {
      await addDoc(collection(db, 'products'), productData);
    }
    showModal.value = false;
  } catch (err: any) {
    handleFirestoreError(err, editingProduct.value ? OperationType.UPDATE : OperationType.CREATE, 'products');
  }
};

const handleDelete = async (id: string | null) => {
  if (!id) return;
  
  try {
    isDeleting.value = true;
    await deleteDoc(doc(db, 'products', id));
    deleteConfirmId.value = null;
  } catch (err: any) {
    alert('Delete failed: ' + err.message);
    handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
  } finally {
    isDeleting.value = false;
  }
};

const filteredProducts = computed(() => {
  return products.value.filter(p => 
    p.name.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
    p.description.toLowerCase().includes(searchQuery.value.toLowerCase())
  );
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="relative flex-1 max-w-md">
          <component :is="Search" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input 
            v-model="searchQuery"
            type="text" 
            :placeholder="t('common.search')" 
            class="w-full pl-10 pr-4 py-2 bg-white border border-[#E5E5E5] rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none transition-all"
          />
        </div>
        <button 
          @click="openModal()"
          class="flex items-center justify-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]"
        >
          <component :is="Plus" class="w-5 h-5" />
          {{ t('products.addNew') }}
        </button>
    </div>

    <!-- Product Grid -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <div v-for="product in filteredProducts" :key="product.id" class="bg-white rounded-2xl border border-[#E5E5E5] p-6 shadow-sm hover:shadow-md transition-all group">
        <div class="flex justify-between items-start mb-4">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span v-if="product.category" class="px-2 py-0.5 bg-orange-50 text-orange-600 text-[10px] font-bold uppercase rounded-md border border-orange-100 italic">
                {{ product.category }}
              </span>
              <h3 class="text-lg font-bold">{{ product.name }}</h3>
            </div>
            <p class="text-sm text-gray-500 line-clamp-1">{{ product.description }}</p>
          </div>
          <div class="flex gap-2 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
            <button @click="openModal(product)" class="p-2 hover:bg-gray-100 rounded-lg text-gray-600 bg-gray-50 lg:bg-transparent">
              <component :is="Edit2" class="w-4 h-4" />
            </button>
            <button @click="deleteConfirmId = product.id" class="p-2 hover:bg-red-50 rounded-lg text-red-600 bg-red-50 lg:bg-transparent">
              <component :is="Trash2" class="w-4 h-4" />
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-4 mb-4">
          <div class="p-3 bg-gray-50 rounded-xl">
            <p class="text-xs text-gray-500 uppercase font-semibold">{{ t('common.quantity') }}</p>
            <p class="text-xl font-bold" :class="product.stock <= product.minStock ? 'text-orange-600' : ''">
              {{ product.stock }}
            </p>
          </div>
          <div class="p-3 bg-gray-50 rounded-xl">
            <p class="text-xs text-gray-500 uppercase font-semibold">{{ t('common.price') }}</p>
            <p class="text-xl font-bold">{{ product.price }} د.ج</p>
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex items-center gap-2 text-xs text-gray-500">
            <component :is="Calendar" class="w-4 h-4" />
            <span>{{ t('common.expires') }}: {{ product.endDate || t('common.noExpiry') }}</span>
          </div>
          <div v-if="product.promotion?.active" class="flex items-center gap-2 text-xs text-green-600 font-medium">
            <component :is="Tag" class="w-4 h-4" />
            <span>{{ t('common.promotion') }}: {{ product.promotion.discount }}% Off</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div class="bg-white w-full max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom sm:zoom-in duration-200 h-[90vh] sm:h-auto overflow-y-auto">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between sticky top-0 bg-white z-10">
          <h3 class="text-xl font-bold">{{ editingProduct ? t('products.editProduct') : t('products.addNew') }}</h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <form @submit.prevent="handleSubmit" class="p-6 space-y-6">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('common.name') }}</label>
              <input v-model="form.name" type="text" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('common.category') }}</label>
              <div class="flex gap-2">
                <div class="relative flex-1">
                  <select v-model="form.category" class="w-full appearance-none px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500 bg-white pe-10">
                    <option value="">{{ t('products.selectCategory') }}</option>
                    <option v-for="cat in categories" :key="cat.id" :value="cat.name">{{ cat.name }}</option>
                  </select>
                  <div class="absolute inset-y-0 end-3 flex items-center pointer-events-none text-gray-400">
                    <component :is="ChevronDown" class="w-4 h-4" />
                  </div>
                </div>
                <button type="button" @click="showCategoryModal = true" class="p-2 border border-orange-200 text-orange-600 rounded-xl hover:bg-orange-50 transition-all bg-white">
                  <Plus class="w-5 h-5" />
                </button>
              </div>
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('common.price') }} (د.ج)</label>
              <input v-model.number="form.price" type="number" step="0.01" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('common.quantity') }}</label>
              <input v-model.number="form.stock" type="number" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('products.minStockAlert') }}</label>
              <input v-model.number="form.minStock" type="number" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('products.startDate') }}</label>
              <input v-model="form.startDate" type="date" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('products.endDateExpiry') }}</label>
              <input v-model="form.endDate" type="date" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
          </div>

          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">{{ t('common.description') }}</label>
            <textarea v-model="form.description" rows="3" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500"></textarea>
          </div>

          <!-- Promotion Section -->
          <div class="p-4 bg-green-50 rounded-xl border border-green-100 space-y-4">
            <div class="flex items-center justify-between">
              <h4 class="font-bold text-green-900 flex items-center gap-2">
                <component :is="Tag" class="w-4 h-4" />
                {{ t('products.promoDetails') }}
              </h4>
              <label class="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" v-model="form.promotion.active" class="sr-only peer">
                <div class="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
              </label>
            </div>
            
            <div v-if="form.promotion.active" class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="space-y-1">
                <label class="text-xs font-bold text-green-800">{{ t('products.discount') }}</label>
                <input v-model.number="form.promotion.discount" type="number" class="w-full px-3 py-1.5 border border-green-200 rounded-lg outline-none focus:ring-2 focus:ring-green-500" />
              </div>
              <div class="space-y-1">
                <label class="text-xs font-bold text-green-800">{{ t('products.promoEndDate') }}</label>
                <input v-model="form.promotion.endDate" type="date" class="w-full px-3 py-1.5 border border-green-200 rounded-lg outline-none focus:ring-2 focus:ring-green-500" />
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-3 pt-4">
            <button type="button" @click="showModal = false" class="px-6 py-2 border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 transition-all">{{ t('common.cancel') }}</button>
            <button type="submit" class="px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]">
              {{ editingProduct ? t('common.save') : t('common.add') }}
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
          <p class="text-gray-500">{{ t('products.deleteConfirm') }}</p>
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
    <!-- New Category Modal -->
    <div v-if="showCategoryModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4">
      <div class="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in duration-200">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 class="text-xl font-bold">{{ t('products.newCategory') }}</h3>
          <button @click="showCategoryModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <X class="w-6 h-6" />
          </button>
        </div>
        <div class="p-6 space-y-4">
          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">{{ t('products.categoryName') }}</label>
            <input v-model="newCategoryName" type="text" @keyup.enter="handleAddCategory" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
          </div>
          <div class="flex gap-3">
            <button @click="showCategoryModal = false" class="flex-1 px-4 py-2 border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 transition-all">{{ t('common.cancel') }}</button>
            <button @click="handleAddCategory" class="flex-1 px-4 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]">
              {{ t('common.add') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
