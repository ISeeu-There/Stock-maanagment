<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { Plus, Search, Edit2, Trash2, X, Calendar, Tag, ChevronDown, CheckCircle2, AlertTriangle } from 'lucide-vue-next';

const { t } = useI18n();
const products = ref<any[]>([]);
const categories = ref<any[]>([]);
const showModal = ref(false);
const showCategoryModal = ref(false);
const editingProduct = ref<any>(null);
const searchQuery = ref('');
const categorySearchQuery = ref('');
const isCategoryDropdownOpen = ref(false);
const deleteConfirmId = ref<string | null>(null);
const categoryToDeleteId = ref<string | null>(null);
const dropdownCatToDeleteId = ref<string | null>(null);
const isDeleting = ref(false);
const isDeletingCategory = ref(false);
const notification = ref<{ type: 'success' | 'error', message: string } | null>(null);

const showNotification = (type: 'success' | 'error', message: string) => {
  notification.value = { type, message };
  setTimeout(() => {
    notification.value = null;
  }, 3000);
};

const newCategoryName = ref('');
const editingCategory = ref<any>(null);

const form = ref({
  name: '',
  description: '',
  category: '',
  stock: 0,
  minStock: 5,
  price: 0,
  purchasePrice: 0,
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
    if (editingCategory.value) {
      await updateDoc(doc(db, 'categories', editingCategory.value.id), {
        name: newCategoryName.value.trim()
      });
      editingCategory.value = null;
    } else {
      await addDoc(collection(db, 'categories'), {
        name: newCategoryName.value.trim(),
        createdAt: serverTimestamp()
      });
    }
    newCategoryName.value = '';
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', t('common.error'));
    handleFirestoreError(err, editingCategory.value ? OperationType.UPDATE : OperationType.CREATE, 'categories');
  }
};

const handleDeleteCategory = async (id: string) => {
  try {
    isDeletingCategory.value = true;
    const cat = categories.value.find(c => c.id === id);
    await deleteDoc(doc(db, 'categories', id));
    if (cat && form.value.category === cat.name) {
      form.value.category = '';
    }
    categoryToDeleteId.value = null;
    dropdownCatToDeleteId.value = null;
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', t('common.error'));
    handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
  } finally {
    isDeletingCategory.value = false;
  }
};

const startEditCategory = (cat: any) => {
  editingCategory.value = cat;
  newCategoryName.value = cat.name;
};

const cancelEditCategory = () => {
  editingCategory.value = null;
  newCategoryName.value = '';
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
      purchasePrice: 0,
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
    showNotification('success', t('common.success'));
  } catch (err: any) {
    console.error("Product save error:", err);
    showNotification('error', err?.message || t('common.error'));
    handleFirestoreError(err, editingProduct.value ? OperationType.UPDATE : OperationType.CREATE, 'products');
  }
};

const handleDelete = async (id: string | null) => {
  if (!id) return;
  
  try {
    isDeleting.value = true;
    await deleteDoc(doc(db, 'products', id));
    deleteConfirmId.value = null;
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', t('common.error'));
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

const filteredCategories = computed(() => {
  return categories.value.filter(c => 
    c.name.toLowerCase().includes(categorySearchQuery.value.toLowerCase())
  );
});

const selectCategory = (catName: string) => {
  form.value.category = catName;
  isCategoryDropdownOpen.value = false;
  categorySearchQuery.value = '';
};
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
            <p class="text-xl font-bold text-blue-600">{{ product.price }} د.ج</p>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-4 mb-4">
          <div class="p-3 bg-gray-50 rounded-xl">
            <p class="text-xs text-gray-500 uppercase font-semibold">{{ t('common.purchasePrice') }}</p>
            <p class="text-lg font-bold text-gray-700">{{ product.purchasePrice || 0 }} د.ج</p>
          </div>
          <div class="p-3 bg-orange-50 rounded-xl border border-orange-100">
            <p class="text-xs text-orange-600 uppercase font-semibold italic">{{ t('common.benefit') }}</p>
            <p class="text-lg font-bold text-orange-700">+{{ (product.price - (product.purchasePrice || 0)).toFixed(2) }} د.ج</p>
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
    <div v-if="showModal" @click.self="showModal = false" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div class="bg-white w-full max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom sm:zoom-in duration-200 flex flex-col max-h-[90dvh] sm:max-h-[90vh]">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between shrink-0 bg-white z-10">
          <h3 class="text-xl font-bold">{{ editingProduct ? t('products.editProduct') : t('products.addNew') }}</h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <form @submit.prevent="handleSubmit" class="p-6 space-y-6 overflow-y-auto flex-1 overscroll-contain">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('common.name') }}</label>
              <input v-model="form.name" type="text" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('common.category') }}</label>
              <div class="flex gap-2">
                <div class="relative flex-1">
                  <div 
                    @click="isCategoryDropdownOpen = !isCategoryDropdownOpen; dropdownCatToDeleteId = null"
                    class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500 bg-white flex items-center justify-between cursor-pointer"
                  >
                    <span :class="form.category ? 'text-gray-900 font-medium' : 'text-gray-400'">
                      {{ form.category || t('products.selectCategory') }}
                    </span>
                    <component :is="ChevronDown" class="w-4 h-4 text-gray-400 transition-transform" :class="isCategoryDropdownOpen ? 'rotate-180' : ''" />
                  </div>

                  <!-- Custom Dropdown -->
                  <div v-if="isCategoryDropdownOpen" class="absolute top-full left-0 right-0 mt-2 bg-white border border-[#E5E5E5] rounded-xl shadow-xl z-[100] p-2 animate-in fade-in slide-in-from-top-2 duration-200 min-w-[240px]">
                    <input 
                      v-model="categorySearchQuery"
                      type="text"
                      :placeholder="t('common.search')"
                      class="w-full px-3 py-2 bg-gray-50 border border-transparent rounded-lg mb-2 text-sm outline-none focus:bg-white focus:border-orange-200"
                      @click.stop
                    />
                    <div class="max-h-[220px] overflow-y-auto space-y-1">
                      <div 
                        v-for="cat in filteredCategories" 
                        :key="cat.id"
                        class="rounded-lg transition-colors overflow-hidden"
                        :class="dropdownCatToDeleteId === cat.id ? 'bg-red-50 border border-red-200' : 'hover:bg-orange-50'"
                      >
                        <!-- Normal Row -->
                        <div v-if="dropdownCatToDeleteId !== cat.id" class="flex items-center justify-between px-2.5 py-1.5 group">
                          <button 
                            type="button"
                            @click="selectCategory(cat.name)"
                            class="flex-1 text-left text-sm py-0.5 flex items-center justify-between text-gray-800 group-hover:text-orange-600 transition-colors"
                          >
                            <span>{{ cat.name }}</span>
                            <CheckCircle2 v-if="form.category === cat.name" class="w-4 h-4 text-orange-600 shrink-0 ml-2" />
                          </button>

                          <!-- Delete Category Button -->
                          <button 
                            type="button"
                            @click.stop="dropdownCatToDeleteId = cat.id"
                            class="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-100/70 rounded-md transition-all shrink-0 ml-1"
                            :title="t('common.delete')"
                          >
                            <Trash2 class="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <!-- Delete Confirmation Inline in Dropdown -->
                        <div v-else class="p-2 space-y-2 animate-in fade-in duration-150" @click.stop>
                          <div class="text-xs font-semibold text-red-700 flex items-center justify-between">
                            <span class="truncate">{{ t('common.delete') }}: {{ cat.name }}?</span>
                          </div>
                          <div class="flex gap-1.5">
                            <button 
                              type="button"
                              @click.stop="dropdownCatToDeleteId = null" 
                              class="flex-1 py-1 px-2 text-xs bg-white text-gray-700 border border-gray-200 rounded-md hover:bg-gray-100 font-medium"
                            >
                              {{ t('common.cancel') }}
                            </button>
                            <button 
                              type="button"
                              @click.stop="handleDeleteCategory(cat.id)" 
                              :disabled="isDeletingCategory"
                              class="flex-1 py-1 px-2 text-xs bg-red-600 text-white rounded-md hover:bg-red-700 font-medium flex items-center justify-center gap-1 shadow-xs"
                            >
                              <span v-if="isDeletingCategory" class="w-2 h-2 border border-white/30 border-t-white rounded-full animate-spin"></span>
                              {{ t('common.delete') }}
                            </button>
                          </div>
                        </div>
                      </div>

                      <p v-if="filteredCategories.length === 0" class="text-xs text-gray-400 text-center py-4">{{ t('common.noResults') || 'No results' }}</p>
                    </div>

                    <!-- Manage / Add category quick link in dropdown -->
                    <div class="pt-2 mt-1 border-t border-gray-100 flex items-center justify-between">
                      <button 
                        type="button" 
                        @click.stop="isCategoryDropdownOpen = false; showCategoryModal = true" 
                        class="text-xs text-orange-600 hover:text-orange-700 font-semibold flex items-center gap-1 w-full justify-center py-1.5 rounded-lg hover:bg-orange-50 transition-colors"
                      >
                        <Plus class="w-3.5 h-3.5" />
                        {{ t('products.newCategory') }} / {{ t('common.manage') || 'Manage' }}
                      </button>
                    </div>
                  </div>
                  <!-- Dropdown Overlay -->
                  <div v-if="isCategoryDropdownOpen" class="fixed inset-0 z-[95]" @click="isCategoryDropdownOpen = false; dropdownCatToDeleteId = null"></div>
                </div>
                <button type="button" @click="showCategoryModal = true" class="p-2 border border-orange-200 text-orange-600 rounded-xl hover:bg-orange-50 transition-all bg-white relative z-10">
                  <Plus class="w-5 h-5" />
                </button>
              </div>
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">{{ t('common.purchasePrice') }} (د.ج)</label>
              <input v-model.number="form.purchasePrice" type="number" step="0.01" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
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
    <div v-if="showCategoryModal" @click.self="showCategoryModal = false; cancelEditCategory()" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] flex items-center justify-center p-4 overflow-y-auto">
      <div class="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90dvh]">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between shrink-0 bg-white">
          <h3 class="text-xl font-bold">{{ editingCategory ? t('products.editCategory') : t('products.newCategory') }}</h3>
          <button @click="showCategoryModal = false; cancelEditCategory()" class="p-2 hover:bg-gray-100 rounded-lg">
            <X class="w-6 h-6" />
          </button>
        </div>
        <div class="p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain">
          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">{{ t('products.categoryName') }}</label>
            <div class="flex gap-2">
              <input v-model="newCategoryName" type="text" @keyup.enter="handleAddCategory" required class="flex-1 px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
              <button v-if="editingCategory" @click="cancelEditCategory" class="p-2 border border-gray-200 rounded-xl hover:bg-gray-50">
                <X class="w-5 h-5 text-gray-500" />
              </button>
            </div>
          </div>
          <button @click="handleAddCategory" class="w-full px-4 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]">
            {{ editingCategory ? t('common.save') : t('common.add') }}
          </button>

          <div class="pt-4 border-t border-[#E5E5E5]">
            <p class="text-xs font-bold text-gray-400 uppercase mb-3">{{ t('common.existing') }}</p>
            <div class="max-h-[200px] overflow-y-auto space-y-2">
              <div v-for="cat in categories" :key="cat.id" class="flex flex-col p-2.5 bg-gray-50 rounded-xl group border border-transparent hover:border-orange-100 transition-all">
                <div class="flex items-center justify-between">
                  <span class="text-sm font-medium text-gray-800">{{ cat.name }}</span>
                  <div class="flex items-center gap-1">
                    <button @click="startEditCategory(cat)" class="p-1.5 hover:bg-white rounded-lg text-gray-500 hover:text-orange-600 shadow-xs transition-colors" :title="t('products.editCategory')">
                      <component :is="Edit2" class="w-3.5 h-3.5" />
                    </button>
                    <button @click="categoryToDeleteId = cat.id" class="p-1.5 hover:bg-red-50 rounded-lg text-red-500 hover:text-red-700 shadow-xs border border-transparent hover:border-red-100 transition-colors" :title="t('common.delete')">
                      <component :is="Trash2" class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <!-- Inline Confirmation -->
                <div v-if="categoryToDeleteId === cat.id" class="mt-2 p-2 bg-red-100/60 rounded-lg animate-in slide-in-from-top-2 duration-200">
                  <p class="text-xs font-semibold text-red-700 mb-2">{{ t('products.deleteCategoryConfirm') }}</p>
                  <div class="flex gap-2">
                    <button @click="categoryToDeleteId = null" class="flex-1 px-2 py-1 bg-white text-gray-700 text-xs font-semibold rounded-md shadow-xs hover:bg-gray-50">
                      {{ t('common.cancel') }}
                    </button>
                    <button @click="handleDeleteCategory(cat.id)" :disabled="isDeletingCategory" class="flex-1 px-2 py-1 bg-red-600 text-white text-xs font-semibold rounded-md shadow-xs flex items-center justify-center gap-1 hover:bg-red-700">
                      <span v-if="isDeletingCategory" class="w-2.5 h-2.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      {{ t('common.delete') }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
