<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { db, auth } from '../firebase';
import { collection, addDoc, onSnapshot, query, orderBy, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { Plus, Search, FileText, Download, Printer, X, ShoppingCart, User, Package, Trash2 } from 'lucide-vue-next';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

const orders = ref<any[]>([]);
const products = ref<any[]>([]);
const contacts = ref<any[]>([]);
const showModal = ref(false);
const searchQuery = ref('');

const newOrder = ref({
  clientId: '',
  items: [] as any[],
  status: 'completed'
});

onMounted(() => {
  onSnapshot(query(collection(db, 'orders'), orderBy('date', 'desc')), (snapshot) => {
    orders.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });
  onSnapshot(collection(db, 'products'), (snapshot) => {
    products.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  });
  onSnapshot(collection(db, 'contacts'), (snapshot) => {
    contacts.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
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
    item.price = product.price;
    if (product.promotion?.active) {
      item.price = product.price * (1 - product.promotion.discount / 100);
    }
  }
};

const orderTotal = computed(() => {
  return newOrder.value.items.reduce((acc, item) => acc + (item.price * item.quantity), 0);
});

const handleSubmit = async () => {
  if (!newOrder.value.clientId || newOrder.value.items.length === 0) return;

  try {
    await runTransaction(db, async (transaction) => {
      // 1. ALL READS FIRST
      const updates = [];
      for (const item of newOrder.value.items) {
        const productRef = doc(db, 'products', item.productId);
        const productDoc = await transaction.get(productRef);
        
        if (!productDoc.exists()) {
          throw new Error(`Product not found.`);
        }

        const currentStock = productDoc.data().stock || 0;
        if (currentStock < item.quantity) {
          throw new Error(`Insufficient stock for ${productDoc.data().name}`);
        }

        updates.push({
          productRef,
          item,
          newStock: currentStock - item.quantity
        });
      }

      // 2. ALL WRITES SECOND
      const orderRef = doc(collection(db, 'orders'));
      const orderData = {
        ...newOrder.value,
        total: orderTotal.value,
        date: new Date().toISOString(),
        userId: auth.currentUser?.uid || null
      };

      transaction.set(orderRef, orderData);

      for (const update of updates) {
        transaction.update(update.productRef, { stock: update.newStock });

        const txRef = doc(collection(db, 'transactions'));
        transaction.set(txRef, {
          productId: update.item.productId,
          type: 'out',
          quantity: update.item.quantity,
          date: new Date().toISOString(),
          userId: auth.currentUser?.uid || null,
          orderId: orderRef.id
        });
      }
    });

    showModal.value = false;
    newOrder.value = { clientId: '', items: [], status: 'completed' };
  } catch (err: any) {
    console.error(err);
    alert(err.message || 'Failed to create order.');
  }
};

const generatePDF = (data: any) => {
  const doc = new jsPDF();
  
  if (Array.isArray(data)) {
    // Multi-Order Summary Report
    doc.setFontSize(22);
    doc.setTextColor(234, 88, 12); // Orange-600
    doc.text('GLOBAL ORDERS REPORT', 105, 20, { align: 'center' });
    
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 20, 30);
    doc.text(`Total Orders: ${data.length}`, 20, 35);

    const tableData = data.map((order: any) => [
      order.id.slice(0, 8),
      contacts.value.find(c => c.id === order.clientId)?.name || 'Unknown',
      new Date(order.date).toLocaleDateString(),
      `$${order.total.toFixed(2)}`
    ]);

    const grandTotal = data.reduce((acc, o) => acc + o.total, 0);

    (doc as any).autoTable({
      startY: 45,
      head: [['Order ID', 'Client', 'Date', 'Status', 'Total']],
      body: tableData,
      foot: [['', '', 'GRAND TOTAL', `$${grandTotal.toFixed(2)}`]],
      theme: 'striped',
      headStyles: { fillColor: [234, 88, 12] },
      footStyles: { fontStyle: 'bold' }
    });

    doc.save('orders_report.pdf');
  } else {
    // Single Order Invoice
    const order = data;
    const client = contacts.value.find(c => c.id === order.clientId);
    
    doc.setFontSize(20);
    doc.text('BON DE COMMANDE', 105, 20, { align: 'center' });
    
    doc.setFontSize(10);
    doc.text(`Order ID: ${order.id}`, 20, 40);
    doc.text(`Date: ${new Date(order.date).toLocaleString()}`, 20, 45);
    
    doc.text('CLIENT INFO:', 20, 60);
    doc.text(`Name: ${client?.name || 'Unknown'}`, 20, 65);
    doc.text(`Email: ${client?.email || 'N/A'}`, 20, 70);
    doc.text(`Phone: ${client?.phone || 'N/A'}`, 20, 75);

    const tableData = order.items.map((item: any) => {
      const product = products.value.find(p => p.id === item.productId);
      return [
        product?.name || 'Unknown',
        item.quantity,
        `$${item.price.toFixed(2)}`,
        `$${(item.quantity * item.price).toFixed(2)}`
      ];
    });

    (doc as any).autoTable({
      startY: 90,
      head: [['Product', 'Quantity', 'Unit Price', 'Subtotal']],
      body: tableData,
      foot: [['', '', 'TOTAL', `$${order.total.toFixed(2)}`]],
      theme: 'striped'
    });

    doc.save(`order_${order.id}.pdf`);
  }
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
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="relative flex-1 max-w-md">
        <component :is="Search" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input 
          v-model="searchQuery"
          type="text" 
          placeholder="Search orders by client or ID..." 
          class="w-full pl-10 pr-4 py-2 bg-white border border-[#E5E5E5] rounded-xl focus:ring-2 focus:ring-orange-500 outline-none"
        />
      </div>
        <button @click="generatePDF(filteredOrders)" class="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-medium text-sm">
                <component :is="Download" class="w-4 h-4" />
                PDF
              </button>
      <button @click="showModal = true" class="flex items-center justify-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-all">
        <component :is="Plus" class="w-5 h-5" />
        New Order
      </button>
    </div>

    <!-- Orders Table -->
    <div class="bg-white rounded-2xl border border-[#E5E5E5] overflow-hidden shadow-sm">
      <table class="w-full text-left">
        <thead class="bg-gray-50 border-b border-[#E5E5E5]">
          <tr>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Order ID</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Client</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Total</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Date</th>
            <th class="px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[#E5E5E5]">
          <tr v-for="order in filteredOrders" :key="order.id" class="hover:bg-gray-50 transition-colors">
            <td class="px-6 py-4 font-mono text-xs text-gray-500">#{{ order.id.slice(0, 8) }}</td>
            <td class="px-6 py-4 font-medium">{{ contacts.find(c => c.id === order.clientId)?.name || 'Unknown' }}</td>
            <td class="px-6 py-4 font-bold text-orange-600">${{ order.total.toFixed(2) }}</td>
            <td class="px-6 py-4 text-sm text-gray-500">{{ new Date(order.date).toLocaleDateString() }}</td>
            <td class="px-6 py-4">
              <button @click="generatePDF(order)" class="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-medium text-sm">
                <component :is="Download" class="w-4 h-4" />
                PDF
              </button>
            </td>
          </tr>
          <tr v-if="orders.length === 0">
            <td colspan="5" class="px-6 py-12 text-center text-gray-500">No orders found.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- New Order Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
      <div class="bg-white w-full max-w-4xl rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 class="text-xl font-bold flex items-center gap-2">
            <component :is="ShoppingCart" class="w-6 h-6 text-orange-600" />
            Create Bon de Commande
          </h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <div class="p-6 grid grid-cols-1 lg:grid-cols-3 gap-8">
          <!-- Left: Order Details -->
          <div class="lg:col-span-2 space-y-6">
            <div class="space-y-2">
              <label class="text-sm font-semibold text-gray-700 flex items-center gap-2">
                <component :is="User" class="w-4 h-4" />
                Select Client
              </label>
              <select v-model="newOrder.clientId" class="w-full px-4 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500">
                <option value="">Choose a client...</option>
                <option v-for="c in contacts.filter(c => c.type === 'client')" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>

            <div class="space-y-4">
              <div class="flex items-center justify-between">
                <h4 class="font-bold flex items-center gap-2">
                  <component :is="Package" class="w-4 h-4" />
                  Order Items
                </h4>
                <button @click="addItem" class="text-sm font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1">
                  <component :is="Plus" class="w-4 h-4" />
                  Add Item
                </button>
              </div>

              <div class="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                <div v-for="(item, index) in newOrder.items" :key="index" class="flex items-end gap-3 p-4 bg-gray-50 rounded-xl border border-[#E5E5E5]">
                  <div class="flex-1 space-y-1">
                    <label class="text-xs font-bold text-gray-500">Product</label>
                    <select v-model="item.productId" @change="updateItemPrice(index)" class="w-full px-3 py-2 bg-white border border-[#E5E5E5] rounded-lg outline-none">
                      <option value="">Select product...</option>
                      <option v-for="p in products" :key="p.id" :value="p.id" :disabled="p.stock <= 0">
                        {{ p.name }} (Stock: {{ p.stock }})
                      </option>
                    </select>
                  </div>
                  <div class="w-24 space-y-1">
                    <label class="text-xs font-bold text-gray-500">Qty</label>
                    <input v-model.number="item.quantity" type="number" min="1" class="w-full px-3 py-2 bg-white border border-[#E5E5E5] rounded-lg outline-none" />
                  </div>
                  <div class="w-24 space-y-1">
                    <label class="text-xs font-bold text-gray-500">Price</label>
                    <div class="px-3 py-2 bg-white border border-[#E5E5E5] rounded-lg text-gray-500 font-medium">
                      ${{ item.price }}
                    </div>
                  </div>
                  <button @click="removeItem(index)" class="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                    <component :is="Trash2" class="w-5 h-5" />
                  </button>
                </div>
                <div v-if="newOrder.items.length === 0" class="text-center py-12 border-2 border-dashed border-[#E5E5E5] rounded-xl text-gray-400">
                  No items added yet.
                </div>
              </div>
            </div>
          </div>

          <!-- Right: Summary -->
          <div class="bg-gray-50 p-6 rounded-2xl border border-[#E5E5E5] h-fit space-y-6">
            <h4 class="font-bold text-lg">Order Summary</h4>
            <div class="space-y-3">
              <div class="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>${{ orderTotal.toFixed(2) }}</span>
              </div>
              <div class="flex justify-between text-gray-600">
                <span>Tax (0%)</span>
                <span>$0.00</span>
              </div>
              <div class="pt-3 border-t border-[#E5E5E5] flex justify-between font-bold text-xl">
                <span>Total</span>
                <span class="text-orange-600">${{ orderTotal.toFixed(2) }}</span>
              </div>
            </div>

            <button 
              @click="handleSubmit"
              :disabled="!newOrder.clientId || newOrder.items.length === 0"
              class="w-full py-4 bg-orange-600 text-white rounded-xl font-bold shadow-lg shadow-orange-200 hover:bg-orange-700 transition-all active:scale-[0.98] disabled:opacity-50 disabled:shadow-none"
            >
              Confirm Order
            </button>
            <p class="text-xs text-center text-gray-400">
              Stock will be automatically updated upon confirmation.
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
