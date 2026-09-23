<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, onSnapshot, doc, updateDoc, setDoc } from 'firebase/firestore';
import { ShieldCheck, UserPlus, Shield, CheckCircle2, XCircle, AlertTriangle } from 'lucide-vue-next';

const { t } = useI18n();
const users = ref<any[]>([]);
const loading = ref(true);
const notification = ref<{ type: 'success' | 'error', message: string } | null>(null);

const showNotification = (type: 'success' | 'error', message: string) => {
  notification.value = { type, message };
  setTimeout(() => {
    notification.value = null;
  }, 3000);
};

const roles = ['admin', 'manager', 'staff'];
const permissions = [
  { id: 'manage_products', label: 'permissions.manage_products' },
  { id: 'manage_contacts', label: 'permissions.manage_contacts' },
  { id: 'manage_orders', label: 'permissions.manage_orders' },
  { id: 'manage_roles', label: 'permissions.manage_roles' },
  { id: 'view_reports', label: 'permissions.view_reports' }
];

onMounted(() => {
  onSnapshot(collection(db, 'users'), (snapshot) => {
    users.value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    loading.value = false;
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'users');
    loading.value = false;
  });
});

const updateRole = async (userId: string, role: string) => {
  try {
    let newPermissions: string[] = [];
    if (role === 'admin') {
      newPermissions = ['manage_products', 'manage_contacts', 'manage_orders', 'manage_roles', 'view_reports'];
    } else if (role === 'manager') {
      newPermissions = ['manage_products', 'manage_contacts', 'manage_orders', 'view_reports'];
    } else {
      newPermissions = ['manage_orders', 'view_reports'];
    }
    
    await updateDoc(doc(db, 'users', userId), { 
      role,
      permissions: newPermissions
    });
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', t('common.error'));
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
  }
};

const togglePermission = async (user: any, permissionId: string) => {
  try {
    const currentPermissions = user.permissions || [];
    const newPermissions = currentPermissions.includes(permissionId)
      ? currentPermissions.filter((p: string) => p !== permissionId)
      : [...currentPermissions, permissionId];
    
    await updateDoc(doc(db, 'users', user.id), { permissions: newPermissions });
    showNotification('success', t('common.success'));
  } catch (err: any) {
    showNotification('error', t('common.error'));
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.id}`);
  }
};
</script>

<template>
  <div class="space-y-6 sm:space-y-8">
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

    <!-- Header Section -->
    <div class="flex items-center gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-[#E5E5E5] shadow-sm">
      <div class="p-3 bg-orange-50 rounded-2xl text-orange-600 shrink-0">
        <component :is="ShieldCheck" class="w-7 h-7 sm:w-8 sm:h-8" />
      </div>
      <div>
        <h2 class="text-xl sm:text-2xl font-bold text-gray-900">{{ t('nav.roles') }}</h2>
        <p class="text-xs sm:text-sm text-gray-500">{{ t('roles.subtitle') }}</p>
      </div>
    </div>

    <!-- User Roles & Permissions List -->
    <div class="bg-white rounded-2xl border border-[#E5E5E5] shadow-sm overflow-hidden">
      <!-- Mobile View: Card List -->
      <div class="block md:hidden divide-y divide-[#E5E5E5]">
        <div v-for="user in users" :key="'mob-'+user.id" class="p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center font-bold text-gray-700 text-sm shrink-0">
                {{ user.email?.[0].toUpperCase() }}
              </div>
              <div class="min-w-0">
                <p class="font-bold text-sm text-gray-900 truncate">{{ user.email }}</p>
                <p class="text-[10px] text-gray-400">ID: {{ user.id.slice(0, 8) }}</p>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between pt-1">
            <label class="text-xs font-semibold text-gray-500 uppercase">{{ t('common.role') }}</label>
            <select 
              :value="user.role" 
              @change="updateRole(user.id, ($event.target as HTMLSelectElement).value)"
              class="px-3 py-1.5 bg-gray-50 border border-[#E5E5E5] rounded-xl text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option v-for="role in roles" :key="role" :value="role">{{ t(`roles.${role}`) }}</option>
            </select>
          </div>

          <div class="space-y-1.5 pt-1">
            <p class="text-xs font-semibold text-gray-500 uppercase">{{ t('common.permissions') }}</p>
            <div class="flex flex-wrap gap-1.5">
              <button 
                v-for="perm in permissions" 
                :key="perm.id"
                @click="togglePermission(user, perm.id)"
                :class="user.permissions?.includes(perm.id) ? 'bg-green-50 text-green-700 border-green-200' : 'bg-gray-50 text-gray-400 border-gray-200'"
                class="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all"
              >
                <component :is="CheckCircle2" v-if="user.permissions?.includes(perm.id)" class="w-3 h-3 text-green-600" />
                <component :is="XCircle" v-else class="w-3 h-3 text-gray-400" />
                {{ t(perm.label) }}
              </button>
            </div>
          </div>
        </div>

        <div v-if="users.length === 0" class="p-8 text-center text-gray-500">
          <component :is="Shield" class="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p class="text-sm">{{ t('common.noUsers') }}</p>
        </div>
      </div>

      <!-- Desktop View: Table -->
      <div class="hidden md:block overflow-x-auto">
        <table class="w-full text-left min-w-[700px]">
          <thead class="bg-gray-50 border-b border-[#E5E5E5]">
            <tr>
              <th class="px-6 py-4 text-xs font-bold text-gray-500 uppercase">{{ t('common.email') }}</th>
              <th class="px-6 py-4 text-xs font-bold text-gray-500 uppercase">{{ t('common.role') }}</th>
              <th class="px-6 py-4 text-xs font-bold text-gray-500 uppercase">{{ t('common.permissions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#E5E5E5]">
            <tr v-for="user in users" :key="user.id" class="hover:bg-gray-50 transition-colors">
              <td class="px-6 py-5">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center font-bold text-gray-700">
                    {{ user.email?.[0].toUpperCase() }}
                  </div>
                  <div>
                    <p class="font-bold text-gray-900 text-sm">{{ user.email }}</p>
                    <p class="text-xs text-gray-400">ID: {{ user.id.slice(0, 8) }}</p>
                  </div>
                </div>
              </td>
              <td class="px-6 py-5">
                <select 
                  :value="user.role" 
                  @change="updateRole(user.id, ($event.target as HTMLSelectElement).value)"
                  class="px-3 py-1.5 bg-white border border-[#E5E5E5] rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                >
                  <option v-for="role in roles" :key="role" :value="role">{{ t(`roles.${role}`) }}</option>
                </select>
              </td>
              <td class="px-6 py-5">
                <div class="flex flex-wrap gap-2">
                  <button 
                    v-for="perm in permissions" 
                    :key="perm.id"
                    @click="togglePermission(user, perm.id)"
                    :class="user.permissions?.includes(perm.id) ? 'bg-green-50 text-green-700 border-green-200' : 'bg-gray-50 text-gray-400 border-gray-200'"
                    class="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all hover:scale-105"
                  >
                    <component :is="CheckCircle2" v-if="user.permissions?.includes(perm.id)" class="w-3.5 h-3.5 text-green-600" />
                    <component :is="XCircle" v-else class="w-3.5 h-3.5 text-gray-400" />
                    {{ t(perm.label) }}
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="users.length === 0">
              <td colspan="3" class="px-6 py-12 text-center text-gray-500">
                <div class="flex flex-col items-center gap-2">
                  <component :is="Shield" class="w-12 h-12 text-gray-200" />
                  <p>{{ t('common.noUsers') }}</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Role Definitions Guide -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
      <div v-for="role in roles" :key="role" class="p-5 sm:p-6 bg-white rounded-2xl border border-[#E5E5E5] shadow-sm">
        <h4 class="font-bold text-base sm:text-lg mb-1.5 capitalize text-gray-900">{{ t(`roles.${role}`) }}</h4>
        <p class="text-xs sm:text-sm text-gray-500 mb-4">
          {{ t(`roles.${role}Desc`) }}
        </p>
        <div class="space-y-2">
          <div v-for="perm in permissions" :key="perm.id" class="flex items-center gap-2 text-xs">
            <component :is="CheckCircle2" v-if="(role === 'admin') || (role === 'manager' && perm.id !== 'manage_roles') || (role === 'staff' && ['manage_orders', 'view_reports'].includes(perm.id))" class="w-3.5 h-3.5 text-green-500 shrink-0" />
            <component :is="XCircle" v-else class="w-3.5 h-3.5 text-gray-300 shrink-0" />
            <span :class="(role === 'admin') || (role === 'manager' && perm.id !== 'manage_roles') || (role === 'staff' && ['manage_orders', 'view_reports'].includes(perm.id)) ? 'text-gray-700 font-medium' : 'text-gray-400'">
              {{ t(perm.label) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
