<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { db } from '../firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { Plus, Search, Edit2, Trash2, X, Calendar, Tag } from 'lucide-vue-next';

const products = ref<any[]>([]);
const category = ref<any[]>([]);
const showModal = ref(false);
const showCategoryModal = ref(false);
const editingProduct = ref<any>(null);
const editingCategory = ref<any>(null);
const searchQuery = ref('');
const categoryData = ref({
  name: '',
});
const form = ref({
  name: '',
  description: '',
  stock: 0,
  minStock: 5,
  price: 0,
  startDate: new Date().toISOString().split('T')[0],
  endDate: '',
  promotion: {
    active: false,
    discount: 0,
    endDate: ''
  },
  category: ''
});

onMounted(() => {
  const c = query(collection(db, 'category'), orderBy('name'));
  onSnapshot(c, (snapshot) => {
    category.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });
  const q = query(collection(db, 'products'), orderBy('name'));
  onSnapshot(q, (snapshot) => {
    products.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });
});

const openModal = (product: any = null) => {
  if (product) {
    editingProduct.value = product;
    form.value = { ...product };
  } else {
    editingProduct.value = null;
    form.value = {
      name: '',
      description: '',
      stock: 0,
      minStock: 5,
      price: 0,
      startDate: new Date().toISOString().split('T')[0],
      endDate: '',
      promotion: { active: false, discount: 0, endDate: '' },
      category: ''
    };
  }
  showModal.value = true;
};
const openCategoryModal = (category: any = null) => {
  if (category) {
    editingCategory.value = category;
    categoryData.value = { ...category };
  } else {
    editingCategory.value = null;
    categoryData.value = {
      name: '',
    };
  }
  showCategoryModal.value = true;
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
  } catch (err) {
    console.error(err);
  }
};
const handleCategorySubmit = async () => {
  try {
    const data = { name: categoryData.value.name }; 
    if (editingCategory.value) {
      await updateDoc(doc(db, 'category', editingCategory.value.id), data);
    } else {
      await addDoc(collection(db, 'category'), data);
    }
    showCategoryModal.value = false;
    categoryData.value.name = ''; 
    alert("Category saved successfully");
  } catch (err) {
    console.error("Error saving category:", err);
  }
};
const handleDelete = async (id: string) => {
  if (confirm('Are you sure you want to delete this product?')) {
    await deleteDoc(doc(db, 'products', id));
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
          placeholder="Search products..." 
          class="w-full pl-10 pr-4 py-2 bg-white border border-[#E5E5E5] rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none transition-all"
        />
      </div>
      <button 
        @click="openCategoryModal()"
        class="flex items-center justify-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]"
      >
        <component :is="Plus" class="w-5 h-5" />
        Add Category
      </button>
      <button 
        @click="openModal()"
        class="flex items-center justify-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]"
      >
        <component :is="Plus" class="w-5 h-5" />
        Add Product
      </button>
    </div>

    <!-- Product Grid -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <div v-for="product in filteredProducts" :key="product.id" class="bg-white rounded-2xl border border-[#E5E5E5] p-6 shadow-sm hover:shadow-md transition-all group">
        <div class="flex justify-between items-start mb-4">
          <div>
            <h3 class="text-lg font-bold">{{ product.name }}</h3>
            <p class="text-sm text-gray-500 line-clamp-1">{{ product.description }}</p>
          </div>
          <div class="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button @click="openModal(product)" class="p-2 hover:bg-gray-100 rounded-lg text-gray-600">
              <component :is="Edit2" class="w-4 h-4" />
            </button>
            <button @click="handleDelete(product.id)" class="p-2 hover:bg-red-50 rounded-lg text-red-600">
              <component :is="Trash2" class="w-4 h-4" />
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-4 mb-4">
          <div class="p-3 bg-gray-50 rounded-xl">
            <p class="text-xs text-gray-500 uppercase font-semibold">Stock</p>
            <p class="text-xl font-bold" :class="product.stock <= product.minStock ? 'text-orange-600' : ''">
              {{ product.stock }}
            </p>
          </div>
          <div class="p-3 bg-gray-50 rounded-xl">
            <p class="text-xs text-gray-500 uppercase font-semibold">Price</p>
            <p class="text-xl font-bold">${{ product.price }}</p>
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex items-center gap-2 text-xs text-gray-500">
            <component :is="Calendar" class="w-4 h-4" />
            <span>Expires: {{ product.endDate || 'No expiry' }}</span>
          </div>
          <div v-if="product.promotion?.active" class="flex items-center gap-2 text-xs text-green-600 font-medium">
            <component :is="Tag" class="w-4 h-4" />
            <span>Promotion: {{ product.promotion.discount }}% Off</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Product Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
      <div class="bg-white w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 class="text-xl font-bold">{{ editingProduct ? 'Edit Product' : 'Add New Product' }}</h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <form @submit.prevent="handleSubmit" class="p-6 space-y-6">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">Product Name</label>
              <input v-model="form.name" type="text" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">Category</label>
              <select v-model="form.category" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500">
                <option value="">Select Category</option>
                <option v-for="cat in category" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
              </select>
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">Price ($)</label>
              <input v-model.number="form.price" type="number" step="0.01" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">Initial Stock</label>
              <input v-model.number="form.stock" type="number" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">Min Stock Alert</label>
              <input v-model.number="form.minStock" type="number" required class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">Start Date</label>
              <input v-model="form.startDate" type="date" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700">End Date (Expiry)</label>
              <input v-model="form.endDate" type="date" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" />
            </div>
          </div>

          <div class="space-y-2">
            <label class="text-sm font-semibold text-gray-700">Description</label>
            <textarea v-model="form.description" rows="3" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500"></textarea>
          </div>

          <!-- Promotion Section -->
          <div class="p-4 bg-green-50 rounded-xl border border-green-100 space-y-4">
            <div class="flex items-center justify-between">
              <h4 class="font-bold text-green-900 flex items-center gap-2">
                <component :is="Tag" class="w-4 h-4" />
                Promotion Details
              </h4>
              <label class="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" v-model="form.promotion.active" class="sr-only peer">
                <div class="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
              </label>
            </div>
            
            <div v-if="form.promotion.active" class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="space-y-1">
                <label class="text-xs font-bold text-green-800">Discount (%)</label>
                <input v-model.number="form.promotion.discount" type="number" class="w-full px-3 py-1.5 border border-green-200 rounded-lg outline-none focus:ring-2 focus:ring-green-500" />
              </div>
              <div class="space-y-1">
                <label class="text-xs font-bold text-green-800">Promo End Date</label>
                <input v-model="form.promotion.endDate" type="date" class="w-full px-3 py-1.5 border border-green-200 rounded-lg outline-none focus:ring-2 focus:ring-green-500" />
              </div>
            </div>
          </div>

          <div class="flex justify-end gap-3 pt-4">
            <button type="button" @click="showModal = false" class="px-6 py-2 border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 transition-all">Cancel</button>
            <button type="submit" class="px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]">
              {{ editingProduct ? 'Save Changes' : 'Create Product' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Category Modal -->
    <div v-if="showCategoryModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
      <div class="bg-white w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 class="text-lg font-bold">{{ editingCategory ? 'Edit Category' : 'Add Category' }}</h3>
          <button @click="showCategoryModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-5 h-5" />
          </button>
        </div>
        <form @submit.prevent="handleCategorySubmit" class="p-6 space-y-4">
          <div class="space-y-1">
            <label class="text-sm font-medium">Category Name</label>
            <input v-model="categoryData.name" type="text" class="w-full px-3 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500" required />
          </div>
          <div class="flex justify-end gap-3 pt-4">
            <button type="button" @click="showCategoryModal = false" class="px-6 py-2 border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 transition-all">Cancel</button>
            <button type="submit" class="px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all active:scale-[0.98]">
              {{ editingCategory ? 'Save Changes' : 'Create Category' }}
            </button>
          </div>
        </form>
      </div>
    </div>

  </div>
</template>
