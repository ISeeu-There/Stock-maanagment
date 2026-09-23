<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { collection, onSnapshot, query, orderBy, doc, runTransaction, updateDoc } from 'firebase/firestore';
import { Plus, Search, Download, X, ShoppingCart, User, Package, Trash2, ChevronDown, CheckCircle2, AlertTriangle, Tag, DollarSign, CreditCard } from 'lucide-vue-next';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { downloadOrSharePDF } from '../utils/pdfHelper';

const { t } = useI18n();
const orders = ref<any[]>([]);
const products = ref<any[]>([]);
const contacts = ref<any[]>([]);
const showModal = ref(false);
const loading = ref(false);
const searchQuery = ref('');
const notification = ref<{ type: 'success' | 'error', message: string } | null>(null);
const generatingPdfId = ref<string | null>(null);

// Payment modal state
const paymentModalOpen = ref(false);
const selectedOrderForPayment = ref<any>(null);
const paymentAddAmount = ref<number>(0);
const paymentLoading = ref(false);

const getOrderPaid = (order: any): number => {
  if (!order) return 0;
  if (order.paidAmount !== undefined && order.paidAmount !== null) {
    return Number(order.paidAmount) || 0;
  }
  if (order.remainingAmount !== undefined && order.remainingAmount !== null) {
    return Math.max(0, (Number(order.total) || 0) - Number(order.remainingAmount));
  }
  return 0;
};

const getOrderRemaining = (order: any): number => {
  if (!order) return 0;
  const tot = Number(order.total) || 0;
  const paid = getOrderPaid(order);
  const diff = tot - paid;
  return diff > 0.001 ? diff : 0;
};

const getOrderOverpaid = (order: any): number => {
  if (!order) return 0;
  const tot = Number(order.total) || 0;
  const paid = getOrderPaid(order);
  const diff = paid - tot;
  return diff > 0.001 ? diff : 0;
};

const isOrderFullyPaid = (order: any): boolean => {
  if (!order) return false;
  const tot = Number(order.total) || 0;
  const paid = getOrderPaid(order);
  return Math.abs(tot - paid) < 0.001;
};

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
  type: 'sale' as 'sale' | 'purchase',
  discount: 0,
  paidAmount: 0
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
      item.price = product.purchasePrice || product.price || 0;
    }
  }
  // Auto update paid amount to match total if not touched yet
  syncFullPayment();
};

const orderSubtotal = computed(() => {
  return newOrder.value.items.reduce((acc, item) => acc + ((Number(item.price) || 0) * (Number(item.quantity) || 0)), 0);
});

const orderTotal = computed(() => {
  const sub = orderSubtotal.value;
  const disc = Math.max(0, Number(newOrder.value.discount) || 0);
  return Math.max(0, sub - disc);
});

const orderRemaining = computed(() => {
  const tot = orderTotal.value;
  const paid = Math.max(0, Number(newOrder.value.paidAmount) || 0);
  return Math.max(0, tot - paid);
});

const syncFullPayment = () => {
  newOrder.value.paidAmount = orderTotal.value;
};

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

    const calculatedSubtotal = orderSubtotal.value;
    const calculatedDiscount = Math.max(0, Number(newOrder.value.discount) || 0);
    const calculatedTotal = orderTotal.value;
    const calculatedPaid = Math.max(0, Number(newOrder.value.paidAmount) || 0);
    const calculatedRemaining = Math.max(0, calculatedTotal - calculatedPaid);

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
        clientId: newOrder.value.clientId,
        items: newOrder.value.items,
        type: newOrder.value.type,
        status: calculatedRemaining === 0 ? 'completed' : 'partially_paid',
        subtotal: calculatedSubtotal,
        discount: calculatedDiscount,
        total: calculatedTotal,
        paidAmount: calculatedPaid,
        remainingAmount: calculatedRemaining,
        date: new Date().toISOString(),
        userId: currentUserId
      };

      // Create Order
      const orderRef = doc(collection(db, 'orders'));
      transaction.set(orderRef, orderData);

      // Get selected contact name & type for transactions
      const selectedContact = contacts.value.find(c => c.id === newOrder.value.clientId);
      const contactName = selectedContact?.name || '';
      const contactType = selectedContact?.type || (newOrder.value.type === 'purchase' ? 'supplier' : 'client');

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
          contactId: newOrder.value.clientId,
          contactName: contactName,
          contactType: contactType,
          type: isSale ? 'out' : 'in',
          quantity: item.quantity,
          date: new Date().toISOString(),
          userId: currentUserId,
          orderId: orderRef.id
        });
      }
    });

    showModal.value = false;
    newOrder.value = { clientId: '', items: [], status: 'completed', type: 'sale', discount: 0, paidAmount: 0 };
    showNotification('success', t('common.success'));
  } catch (err: any) {
    errorMessage.value = err.message || 'Unknown error';
    handleFirestoreError(err, OperationType.WRITE, 'orders/transaction');
  } finally {
    loading.value = false;
  }
};

const openPaymentModal = (order: any) => {
  selectedOrderForPayment.value = order;
  const currentRest = getOrderRemaining(order);
  paymentAddAmount.value = currentRest > 0 ? currentRest : 0;
  paymentModalOpen.value = true;
};

const modalCalculatedPaid = computed(() => {
  if (!selectedOrderForPayment.value) return 0;
  const currentPaid = getOrderPaid(selectedOrderForPayment.value);
  const toAdd = Math.max(0, Number(paymentAddAmount.value) || 0);
  return currentPaid + toAdd;
});

const modalCalculatedRemaining = computed(() => {
  if (!selectedOrderForPayment.value) return 0;
  const tot = Number(selectedOrderForPayment.value.total || 0);
  const diff = tot - modalCalculatedPaid.value;
  return diff > 0.001 ? diff : 0;
});

const modalCalculatedOverpaid = computed(() => {
  if (!selectedOrderForPayment.value) return 0;
  const tot = Number(selectedOrderForPayment.value.total || 0);
  const diff = modalCalculatedPaid.value - tot;
  return diff > 0.001 ? diff : 0;
});

const setAddFullRemaining = () => {
  if (!selectedOrderForPayment.value) return;
  paymentAddAmount.value = getOrderRemaining(selectedOrderForPayment.value);
};

const recordPaymentSubmit = async () => {
  if (!selectedOrderForPayment.value) return;
  const order = selectedOrderForPayment.value;
  const tot = Number(order.total || 0);
  const newPaid = modalCalculatedPaid.value;
  const newRest = modalCalculatedRemaining.value;

  paymentLoading.value = true;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      paidAmount: newPaid,
      remainingAmount: newRest,
      status: newRest === 0 ? 'completed' : 'partially_paid'
    });
    paymentModalOpen.value = false;
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', err.message || 'Error updating payment');
  } finally {
    paymentLoading.value = false;
  }
};

const resetPaymentToZero = async () => {
  if (!selectedOrderForPayment.value) return;
  const order = selectedOrderForPayment.value;
  paymentLoading.value = true;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      paidAmount: 0,
      remainingAmount: Number(order.total || 0),
      status: 'pending'
    });
    paymentModalOpen.value = false;
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', err.message || 'Error resetting payment');
  } finally {
    paymentLoading.value = false;
  }
};

const generatePDF = async (order: any) => {
  try {
    generatingPdfId.value = order.id;
    const doc = new jsPDF();
    const client = contacts.value.find(c => c.id === order.clientId);
    const isSale = order.type === 'sale' || !order.type;
    
    doc.setFontSize(18);
    doc.text(isSale ? 'BON DE LIVRAISON / INVOICE' : 'BON D\'ACHAT / PURCHASE ORDER', 105, 20, { align: 'center' });
    
    doc.setFontSize(10);
    doc.text(`N° Commande / Order ID: #${order.id.slice(0, 8)}`, 20, 38);
    doc.text(`Date: ${new Date(order.date).toLocaleDateString()} ${new Date(order.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, 20, 44);
    
    doc.text((isSale ? 'Client' : 'Fournisseur / Supplier') + ':', 20, 56);
    doc.text(`Nom / Name: ${client?.name || 'Unknown'}`, 20, 62);
    doc.text(`Email: ${client?.email || 'N/A'}`, 20, 68);
    doc.text(`Tel / Phone: ${client?.phone || 'N/A'}`, 20, 74);

    const tableData = (order.items || []).map((item: any) => {
      const product = products.value.find(p => p.id === item.productId);
      return [
        product?.name || 'Unknown',
        item.quantity,
        `${Number(item.price || 0).toFixed(2)} DZD`,
        `${(Number(item.quantity || 0) * Number(item.price || 0)).toFixed(2)} DZD`
      ];
    });

    const footData: any[][] = [
      ['', '', 'Sous-total / Subtotal', `${(order.subtotal !== undefined ? order.subtotal : order.total).toFixed(2)} DZD`]
    ];

    if (order.discount && order.discount > 0) {
      footData.push(['', '', 'Remise / Discount', `-${Number(order.discount).toFixed(2)} DZD`]);
    }

    footData.push(['', '', 'Total (DZD)', `${Number(order.total || 0).toFixed(2)} DZD`]);
    
    const paidVal = order.paidAmount !== undefined ? order.paidAmount : order.total;
    const restVal = order.remainingAmount !== undefined ? order.remainingAmount : Math.max(0, order.total - paidVal);
    footData.push(['', '', 'Paye / Paid', `${Number(paidVal).toFixed(2)} DZD`]);
    footData.push(['', '', 'Reste / Balance Due', `${Number(restVal).toFixed(2)} DZD`]);

    (doc as any).autoTable({
      startY: 84,
      head: [['Designation / Product', 'Qte / Qty', 'Prix / Price', 'Total']],
      body: tableData,
      foot: footData,
      theme: 'striped',
      headStyles: { fillColor: [234, 88, 12] },
      footStyles: { fillColor: [245, 245, 245], textColor: [20, 20, 20], fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'left' },
        1: { halign: 'center' },
        2: { halign: 'right' },
        3: { halign: 'right' }
      }
    });

    const filename = `${isSale ? 'facture' : 'achat'}_${order.id.slice(0, 8)}.pdf`;
    await downloadOrSharePDF(doc, filename);
  } catch (err: any) {
    console.error('PDF export error:', err);
    showNotification('error', err.message || 'Error exporting PDF');
  } finally {
    generatingPdfId.value = null;
  }
};

const filteredOrders = computed(() => {
  return orders.value.filter(o => {
    const client = contacts.value.find(c => c.id === o.clientId);
    return (client?.name || '').toLowerCase().includes(searchQuery.value.toLowerCase()) ||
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
      <table class="w-full text-left min-w-[1000px]">
        <thead class="bg-gray-50 border-b border-[#E5E5E5] whitespace-nowrap">
          <tr>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('orders.orderId') }}</th>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.name') }}</th>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.type') }}</th>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('orders.subtotal') }} / {{ t('common.discount') }}</th>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('dashboard.revenue') }} / {{ t('common.cost') }}</th>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.paidAmount') }}</th>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.remaining') }}</th>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase">{{ t('common.date') }}</th>
            <th class="px-5 py-4 text-xs font-semibold text-gray-500 uppercase text-right">{{ t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[#E5E5E5] whitespace-nowrap">
          <tr v-for="order in filteredOrders" :key="order.id" class="hover:bg-gray-50 transition-colors">
            <td class="px-5 py-4 font-mono text-xs text-gray-500">#{{ order.id.slice(0, 8) }}</td>
            <td class="px-5 py-4 font-bold text-gray-900">{{ contacts.find(c => c.id === order.clientId)?.name || 'Unknown' }}</td>
            <td class="px-5 py-4">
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
            <td class="px-5 py-4 text-xs text-gray-600">
              <div>{{ (order.subtotal !== undefined ? order.subtotal : order.total).toFixed(2) }} د.ج</div>
              <div v-if="order.discount && order.discount > 0" class="text-orange-600 font-medium">-{{ order.discount.toFixed(2) }} د.ج</div>
            </td>
            <td class="px-5 py-4 font-bold" :class="order.type === 'purchase' ? 'text-blue-600' : 'text-orange-600'">
              {{ Number(order.total || 0).toFixed(2) }} د.ج
            </td>
            <td 
              class="px-5 py-4 font-bold text-green-700 cursor-pointer hover:underline"
              @click="openPaymentModal(order)"
              title="Click to edit payment"
            >
              {{ getOrderPaid(order).toFixed(2) }} د.ج
            </td>
            <td class="px-5 py-4">
              <!-- Unpaid Balance (Customer owes money) -->
              <span 
                v-if="getOrderRemaining(order) > 0.001"
                class="px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-transform hover:scale-105 bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                @click="openPaymentModal(order)"
                title="Remaining unpaid balance: Click to record payment"
              >
                {{ getOrderRemaining(order).toFixed(2) }} د.ج
              </span>

              <!-- Overpaid (Extra / Change to return) -->
              <span 
                v-else-if="getOrderOverpaid(order) > 0.001"
                class="px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-transform hover:scale-105 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                @click="openPaymentModal(order)"
                :title="'Overpaid by +' + getOrderOverpaid(order).toFixed(2) + ' د.ج (Change)'"
              >
                +{{ getOrderOverpaid(order).toFixed(2) }} د.ج
              </span>

              <!-- Exactly Paid (0.00) -->
              <span 
                v-else
                class="px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-transform hover:scale-105 bg-green-50 text-green-700 border border-green-200 hover:bg-green-100"
                @click="openPaymentModal(order)"
                title="Fully paid: Click to edit payment"
              >
                0.00 د.ج
              </span>
            </td>
            <td class="px-5 py-4 text-xs text-gray-500">{{ new Date(order.date).toLocaleDateString() }}</td>
            <td class="px-5 py-4 text-right">
              <div class="flex items-center justify-end gap-2">
                <!-- ONLY close the save button when the total cost equals the paid amount -->
                <button 
                  v-if="!isOrderFullyPaid(order)"
                  @click="openPaymentModal(order)" 
                  class="px-2.5 py-1 bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95 shadow-xs"
                  title="Record payment"
                >
                  <component :is="CreditCard" class="w-3.5 h-3.5 text-green-600" />
                  {{ t('common.save') }}
                </button>
                <button 
                  @click="generatePDF(order)" 
                  :disabled="generatingPdfId === order.id"
                  class="flex items-center gap-1.5 px-2.5 py-1 text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 rounded-lg font-bold text-xs transition-colors"
                >
                  <span v-if="generatingPdfId === order.id" class="w-3 h-3 border border-blue-600/30 border-t-blue-600 rounded-full animate-spin"></span>
                  <component v-else :is="Download" class="w-3.5 h-3.5" />
                  PDF
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="orders.length === 0">
            <td colspan="9" class="px-6 py-12 text-center text-gray-500">{{ t('orders.noOrders') }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- New Order Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div class="bg-white w-full max-w-4xl rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom sm:zoom-in duration-200 max-h-[95dvh] sm:max-h-[90vh] flex flex-col">
        <div class="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-white shrink-0">
          <h3 class="text-xl font-bold flex items-center gap-2">
            <component :is="ShoppingCart" class="w-6 h-6 text-orange-600" />
            {{ t('orders.createOrder') }}
          </h3>
          <button @click="showModal = false" class="p-2 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-6 h-6" />
          </button>
        </div>
        
        <div class="p-4 sm:p-6 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
          <!-- Left: Order Details -->
          <div class="lg:col-span-2 space-y-6">
            <!-- Order Type Selector -->
            <div class="flex p-1 bg-gray-100 rounded-xl w-fit">
              <button 
                @click="newOrder.type = 'sale'; newOrder.clientId = ''; newOrder.items = []; syncFullPayment()"
                :class="[
                  'px-6 py-2 rounded-lg text-sm font-bold transition-all',
                  newOrder.type === 'sale' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                ]"
              >
                {{ t('common.sale') }}
              </button>
              <button 
                @click="newOrder.type = 'purchase'; newOrder.clientId = ''; newOrder.items = []; syncFullPayment()"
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
                <select v-model="newOrder.clientId" class="w-full appearance-none px-4 py-2.5 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500 bg-white pe-10 font-medium">
                  <option value="">{{ newOrder.type === 'sale' ? t('orders.chooseClient') : t('common.suppliers') }}</option>
                  <option v-for="c in filteredContactsForNewOrder" :key="c.id" :value="c.id">
                    {{ c.name }} {{ c.phone ? `(${c.phone})` : '' }}
                  </option>
                </select>
                <div class="absolute inset-y-0 end-3 flex items-center pointer-events-none text-gray-400">
                  <component :is="ChevronDown" class="w-4 h-4" />
                </div>
              </div>
            </div>

            <div class="space-y-4">
              <div class="flex items-center justify-between">
                <h4 class="font-bold flex items-center gap-2 text-base">
                  <component :is="Package" class="w-5 h-5 text-orange-600" />
                  {{ t('nav.products') }} ({{ newOrder.items.length }})
                </h4>
                <button @click="addItem" class="text-sm font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors">
                  <component :is="Plus" class="w-4 h-4" />
                  {{ t('common.add') }}
                </button>
              </div>

              <!-- Product items list: fully responsive, never squished -->
              <div class="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                <div v-for="(item, index) in newOrder.items" :key="index" class="p-4 bg-gray-50 rounded-2xl border border-[#E5E5E5] space-y-3">
                  <!-- Product Selector Row -->
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex-1 min-w-0 space-y-1">
                      <label class="text-xs font-bold text-gray-500 flex items-center gap-1">
                        <component :is="Package" class="w-3.5 h-3.5" />
                        {{ t('common.name') }}
                      </label>
                      <div class="relative w-full">
                        <select 
                          v-model="item.productId" 
                          @change="updateItemPrice(index)" 
                          class="w-full appearance-none px-3.5 py-2.5 bg-white border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500 pe-8 text-sm font-semibold text-gray-900"
                        >
                          <option value="">-- {{ t('common.search') }} {{ t('nav.products') }} --</option>
                          <option v-for="p in products" :key="p.id" :value="p.id" :disabled="newOrder.type === 'sale' && p.stock <= 0">
                            {{ p.name }} (Stock: {{ p.stock }}) - {{ (newOrder.type === 'sale' ? p.price : (p.purchasePrice || p.price)) }} د.ج
                          </option>
                        </select>
                        <div class="absolute inset-y-0 end-2.5 flex items-center pointer-events-none text-gray-400">
                          <component :is="ChevronDown" class="w-4 h-4" />
                        </div>
                      </div>
                    </div>
                    <button @click="removeItem(index)" type="button" class="mt-6 p-2 text-red-500 hover:bg-red-50 hover:text-red-700 rounded-lg transition-colors" title="Delete">
                      <component :is="Trash2" class="w-4 h-4" />
                    </button>
                  </div>

                  <!-- Quantity, Unit Price, and Line Total in a clean responsive grid -->
                  <div class="grid grid-cols-3 gap-2 sm:gap-4 pt-1">
                    <div class="space-y-1 min-w-0">
                      <label class="text-xs font-bold text-gray-500 block truncate" :title="t('common.quantity')">{{ t('common.quantity') }}</label>
                      <input 
                        v-model.number="item.quantity" 
                        @input="syncFullPayment"
                        type="number" 
                        min="1" 
                        class="w-full px-2.5 py-2 bg-white border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-xs sm:text-sm" 
                      />
                    </div>
                    <div class="space-y-1 min-w-0">
                      <label class="text-xs font-bold text-gray-500 block truncate" :title="newOrder.type === 'sale' ? t('common.price') : t('common.purchasePrice')">
                        {{ newOrder.type === 'sale' ? t('common.price') : t('common.purchasePrice') }}
                      </label>
                      <input 
                        v-model.number="item.price" 
                        @input="syncFullPayment"
                        type="number" 
                        min="0"
                        step="any"
                        class="w-full px-2.5 py-2 bg-white border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-orange-500 font-bold text-xs sm:text-sm text-gray-800" 
                      />
                    </div>
                    <div class="space-y-1 min-w-0">
                      <label class="text-xs font-bold text-gray-500 block truncate" :title="t('orders.subtotal')">{{ t('orders.subtotal') }}</label>
                      <div class="px-2 sm:px-3 py-2 bg-gray-100 border border-gray-200 rounded-xl text-xs sm:text-sm font-extrabold text-gray-900 flex items-center justify-between overflow-hidden" :title="((item.quantity || 0) * (item.price || 0)).toLocaleString() + ' د.ج'">
                        <span class="truncate font-mono">{{ ((item.quantity || 0) * (item.price || 0)).toLocaleString() }}</span>
                        <span class="text-[10px] text-gray-500 shrink-0 ml-0.5">د.ج</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div v-if="newOrder.items.length === 0" class="text-center py-12 border-2 border-dashed border-[#E5E5E5] rounded-2xl text-gray-400">
                  <component :is="Package" class="w-8 h-8 mx-auto mb-2 opacity-40" />
                  {{ t('orders.noItems') }}
                </div>
              </div>
            </div>
          </div>

          <!-- Right: Summary with Discount and Deal details -->
          <div class="bg-gray-50 p-5 sm:p-6 rounded-2xl border border-[#E5E5E5] h-fit space-y-5">
            <h4 class="font-bold text-lg text-gray-900">{{ t('orders.summary') }}</h4>
            
            <div class="space-y-3 text-sm">
              <!-- Subtotal -->
              <div class="flex justify-between items-center text-gray-600">
                <span>{{ t('orders.subtotal') }}</span>
                <span class="font-bold text-gray-900">{{ orderSubtotal.toFixed(2) }} د.ج</span>
              </div>

              <!-- Discount Input (Replacing Tax) -->
              <div class="pt-2 border-t border-gray-200 flex items-center justify-between gap-2">
                <label class="font-semibold text-gray-700 flex items-center gap-1.5">
                  <component :is="Tag" class="w-4 h-4 text-orange-600" />
                  {{ t('common.discount') }}
                </label>
                <div class="flex items-center gap-1.5 w-32">
                  <input 
                    v-model.number="newOrder.discount" 
                    @input="syncFullPayment"
                    type="number" 
                    min="0" 
                    :max="orderSubtotal" 
                    placeholder="0"
                    class="w-full px-2.5 py-1.5 bg-white border border-[#E5E5E5] rounded-lg text-right font-bold text-sm outline-none focus:ring-2 focus:ring-orange-500" 
                  />
                  <span class="text-xs font-bold text-gray-500">د.ج</span>
                </div>
              </div>

              <!-- Final Total -->
              <div class="pt-3 border-t border-gray-200 flex justify-between items-center font-bold text-lg">
                <span>{{ newOrder.type === 'sale' ? t('common.revenue') : t('common.cost') }}</span>
                <span :class="newOrder.type === 'sale' ? 'text-orange-600' : 'text-blue-600'">
                  {{ orderTotal.toFixed(2) }} د.ج
                </span>
              </div>

              <!-- Deal Payment Details: Amount Paid & Remaining -->
              <div class="p-3 bg-white rounded-xl border border-gray-200 space-y-3 mt-2">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-bold text-gray-700">{{ t('common.paidAmount') }}</span>
                    <button 
                      @click="syncFullPayment" 
                      type="button" 
                      class="text-[10px] bg-green-50 text-green-700 font-bold px-1.5 py-0.5 rounded border border-green-200 hover:bg-green-100"
                    >
                      100%
                    </button>
                  </div>
                  <div class="flex items-center gap-1.5 w-32">
                    <input 
                      v-model.number="newOrder.paidAmount" 
                      type="number" 
                      min="0" 
                      placeholder="0"
                      class="w-full px-2 py-1 bg-gray-50 border border-[#E5E5E5] rounded-lg text-right font-bold text-sm outline-none focus:ring-2 focus:ring-green-500 text-green-700" 
                    />
                    <span class="text-xs font-bold text-gray-500">د.ج</span>
                  </div>
                </div>

                <div class="flex justify-between items-center pt-2 border-t border-gray-100 text-xs font-bold">
                  <span class="text-gray-600">{{ t('common.remaining') }}:</span>
                  <span :class="orderRemaining > 0 ? 'text-red-600 font-bold' : 'text-green-600 font-bold'">
                    {{ orderRemaining.toFixed(2) }} د.ج
                  </span>
                </div>
              </div>
            </div>

            <div v-if="errorMessage" class="p-3 bg-red-50 border border-red-100 text-red-600 text-sm rounded-xl animate-shake font-medium">
              {{ errorMessage }}
            </div>

            <button 
              @click="handleSubmit"
              :disabled="!newOrder.clientId || newOrder.items.length === 0 || loading"
              class="w-full py-3.5 bg-orange-600 text-white rounded-xl font-bold shadow-lg shadow-orange-200 hover:bg-orange-700 transition-all active:scale-[0.98] disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2 text-base"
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

    <!-- Record Payment Modal -->
    <div v-if="paymentModalOpen" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4 overflow-y-auto">
      <div class="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in duration-200">
        <div class="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 class="text-lg font-bold flex items-center gap-2">
            <component :is="CreditCard" class="w-5 h-5 text-green-600" />
            {{ t('common.paidAmount') }}
          </h3>
          <button @click="paymentModalOpen = false" class="p-1.5 hover:bg-gray-100 rounded-lg">
            <component :is="X" class="w-5 h-5" />
          </button>
        </div>
        <div class="p-5 space-y-4">
          <!-- Order Summary Card -->
          <div class="p-3.5 bg-gray-50 rounded-xl space-y-1.5 text-sm border border-gray-100">
            <div class="text-xs text-gray-500 font-mono">Order ID: #{{ selectedOrderForPayment?.id.slice(0, 8) }}</div>
            <div class="flex justify-between">
              <span class="text-gray-600">{{ t('orders.summary') }}:</span>
              <span class="font-bold text-gray-900">{{ Number(selectedOrderForPayment?.total || 0).toFixed(2) }} د.ج</span>
            </div>
            <div class="flex justify-between text-green-700">
              <span>{{ t('common.alreadyPaid') }}:</span>
              <span class="font-bold">{{ getOrderPaid(selectedOrderForPayment).toFixed(2) }} د.ج</span>
            </div>
            <div class="flex justify-between text-red-600 font-bold border-t border-gray-200 pt-1">
              <span>{{ t('common.remaining') }}:</span>
              <span>{{ getOrderRemaining(selectedOrderForPayment).toFixed(2) }} د.ج</span>
            </div>
          </div>

          <!-- Add Amount Input (Only Add option) -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label class="text-xs font-bold text-gray-700">{{ t('common.add') }} {{ t('common.paidAmount') }} (د.ج)</label>
              <button 
                type="button" 
                @click="setAddFullRemaining" 
                class="text-[11px] bg-green-50 text-green-700 font-bold px-2.5 py-0.5 rounded-md border border-green-200 hover:bg-green-100 transition-colors"
                title="Pay full remaining balance"
              >
                100% ({{ getOrderRemaining(selectedOrderForPayment).toFixed(2) }} د.ج)
              </button>
            </div>
            <input 
              v-model.number="paymentAddAmount" 
              type="number" 
              min="0" 
              class="w-full px-3 py-2 border border-[#E5E5E5] rounded-xl outline-none focus:ring-2 focus:ring-green-500 font-bold text-lg text-green-700"
              placeholder="0"
            />
          </div>

          <!-- Live Result Calculation Preview -->
          <div class="p-3 bg-green-50/70 border border-green-200/70 rounded-xl text-xs space-y-1.5">
            <div class="flex justify-between font-medium text-gray-700">
              <span>{{ t('common.alreadyPaid') }}:</span>
              <span class="text-gray-900 font-semibold">{{ getOrderPaid(selectedOrderForPayment).toFixed(2) }} د.ج</span>
            </div>
            <div class="flex justify-between font-medium text-gray-700">
              <span>+ {{ t('common.add') }}:</span>
              <span class="text-green-700 font-bold">+{{ (Number(paymentAddAmount) || 0).toFixed(2) }} د.ج</span>
            </div>
            <div class="flex justify-between font-medium text-gray-700 border-t border-green-200/50 pt-1">
              <span>{{ t('common.totalPaid') }}:</span>
              <strong class="text-green-700 font-bold text-sm">{{ modalCalculatedPaid.toFixed(2) }} د.ج</strong>
            </div>

            <!-- If there is unpaid remaining debt -->
            <div v-if="modalCalculatedRemaining > 0.001" class="flex justify-between font-medium text-gray-700">
              <span>{{ t('common.remaining') }}:</span>
              <strong class="text-red-600 font-bold text-sm">{{ modalCalculatedRemaining.toFixed(2) }} د.ج</strong>
            </div>

            <!-- If overpaid (Change / Extra) -->
            <div v-else-if="modalCalculatedOverpaid > 0.001" class="flex justify-between font-medium text-blue-900 bg-blue-100/70 p-2 rounded-lg border border-blue-200">
              <span class="font-bold">Overpaid (Change / زيادة):</span>
              <strong class="text-blue-700 font-bold text-sm">+{{ modalCalculatedOverpaid.toFixed(2) }} د.ج</strong>
            </div>

            <!-- If exactly settled -->
            <div v-else class="flex justify-between font-medium text-gray-700">
              <span>{{ t('common.remaining') }}:</span>
              <strong class="text-green-700 font-bold text-sm">0.00 د.ج</strong>
            </div>

            <div class="pt-1.5 text-[11px] border-t border-green-200/50">
              <span v-if="modalCalculatedRemaining > 0.001" class="text-amber-800">
                ⏳ {{ t('common.remaining') }}: {{ modalCalculatedRemaining.toFixed(2) }} د.ج — Save button will remain open in the table.
              </span>
              <span v-else-if="modalCalculatedOverpaid > 0.001" class="text-blue-800 font-semibold">
                ℹ️ Overpaid by +{{ modalCalculatedOverpaid.toFixed(2) }} د.ج (Change to return to customer).
              </span>
              <span v-else class="text-green-800 font-semibold">
                ✓ Exact full payment ({{ Number(selectedOrderForPayment?.total || 0).toFixed(2) }} د.ج) — Save button will close once saved.
              </span>
            </div>
          </div>

          <button 
            @click="recordPaymentSubmit" 
            :disabled="paymentLoading"
            class="w-full py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-md shadow-green-200"
          >
            <span v-if="paymentLoading" class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
            {{ t('common.save') }}
          </button>
          <div class="text-center pt-1">
            <button 
              type="button" 
              @click="resetPaymentToZero" 
              :disabled="paymentLoading"
              class="text-xs text-gray-400 hover:text-red-600 transition-colors font-medium underline"
            >
              Reset payment to 0 د.ج
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
