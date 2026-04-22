<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { auth, db } from './firebase';
import { onAuthStateChanged, signOut, getRedirectResult } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { LayoutDashboard, Package, Users, ShoppingCart, ShieldCheck, LogOut, Bell, Menu, X } from 'lucide-vue-next';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

const router = useRouter();
const user = ref(auth.currentUser);
const userProfile = ref<any>(null);
const isAuthReady = ref(false);
const isSidebarOpen = ref(false);

const toggleSidebar = () => {
  isSidebarOpen.value = !isSidebarOpen.value;
};

onMounted(() => {
  onAuthStateChanged(auth, (u) => {
    user.value = u;
    if (u) {
      // Listen to user profile for real-time role updates
      onSnapshot(doc(db, 'users', u.uid), (doc) => {
        userProfile.value = doc.data();
        isAuthReady.value = true;
      }, (err) => {
        console.error("Profile fetch error:", err);
        isAuthReady.value = true; // Still set to ready so we don't block the UI
      });
    } else {
      userProfile.value = null;
      isAuthReady.value = true;
    }
  });

  // Handle deep links (callback from browser auth)
  App.addListener('appUrlOpen', async (data) => {
    console.log('App opened with URL:', data.url);
    if (Capacitor.isNativePlatform()) {
      // Logic to bridge the auth state if needed
      // Most of the time, simply returning to the app and checking for redirect result is enough
      try {
        await getRedirectResult(auth);
      } catch (err) {
        console.error("Deep link auth error:", err);
      }
    }
  });
});

const hasPermission = (permission: string) => {
  if (user.value?.email === 'hhhhassem@gmail.com') return true;
  if (!userProfile.value) return false;
  if (userProfile.value.role === 'admin') return true;
  return userProfile.value.permissions?.includes(permission);
};

const handleLogout = async () => {
  await signOut(auth);
  isSidebarOpen.value = false;
  router.push('/login');
};
</script>

<template>
  <div v-if="isAuthReady" class="min-h-screen bg-[#F5F5F5] font-sans text-[#141414]">
    <!-- Navigation -->
    <!-- Mobile Sidebar Overlay -->
    <div v-if="user && isSidebarOpen" 
         @click="isSidebarOpen = false"
         class="fixed inset-0 bg-black/50 z-40 lg:hidden transition-opacity">
    </div>

    <!-- Navigation Sidebar -->
    <nav v-if="user" 
         :class="[
           'fixed left-0 top-0 h-full w-64 bg-white border-r border-[#E5E5E5] z-50 transition-transform duration-300 transform',
           isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
         ]">
      <div class="p-6 border-bottom border-[#E5E5E5] flex items-center justify-between">
        <h1 class="text-xl font-bold tracking-tight flex items-center gap-2">
          <component :is="Package" class="w-6 h-6 text-orange-600" />
          StockMaster
        </h1>
        <button @click="toggleSidebar" class="lg:hidden p-2 hover:bg-[#F5F5F5] rounded-lg">
          <component :is="X" class="w-5 h-5" />
        </button>
      </div>
      
      <div class="mt-6 px-4 space-y-1">
        <router-link to="/" @click="isSidebarOpen = false" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'dashboard' }">
          <component :is="LayoutDashboard" class="w-5 h-5" />
          Dashboard
        </router-link>
        <router-link v-if="hasPermission('manage_products')" to="/products" @click="isSidebarOpen = false" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'products' }">
          <component :is="Package" class="w-5 h-5" />
          Products
        </router-link>
        <router-link v-if="hasPermission('manage_contacts')" to="/contacts" @click="isSidebarOpen = false" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'contacts' }">
          <component :is="Users" class="w-5 h-5" />
          Contacts
        </router-link>
        <router-link v-if="hasPermission('manage_orders')" to="/orders" @click="isSidebarOpen = false" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'orders' }">
          <component :is="ShoppingCart" class="w-5 h-5" />
          Orders
        </router-link>
        <router-link v-if="hasPermission('manage_roles')" to="/roles" @click="isSidebarOpen = false" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'roles' }">
          <component :is="ShieldCheck" class="w-5 h-5" />
          Roles
        </router-link>
      </div>

      <div class="absolute bottom-0 w-full p-4 border-t border-[#E5E5E5]">
        <div class="flex items-center gap-3 px-4 py-3 mb-2">
          <div class="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 font-bold">
            {{ user.email?.[0].toUpperCase() }}
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium truncate">{{ user.email }}</p>
          </div>
        </div>
        <button @click="handleLogout" class="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-red-50 text-red-600 transition-colors">
          <component :is="LogOut" class="w-5 h-5" />
          Logout
        </button>
      </div>
    </nav>

    <!-- Main Content -->
    <main :class="{ 'lg:pl-64': user }" class="min-h-screen">
      <header v-if="user" class="h-16 bg-white border-b border-[#E5E5E5] flex items-center justify-between px-4 lg:px-8 sticky top-0 z-40">
        <div class="flex items-center gap-4">
          <button @click="toggleSidebar" class="lg:hidden p-2 hover:bg-[#F5F5F5] rounded-lg">
            <component :is="Menu" class="w-6 h-6" />
          </button>
          <h2 class="text-lg font-medium capitalize">{{ $route.name }}</h2>
        </div>
        <div class="flex items-center gap-4">
          <button class="p-2 hover:bg-[#F5F5F5] rounded-full relative">
            <component :is="Bell" class="w-5 h-5" />
            <span class="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full"></span>
          </button>
        </div>
      </header>
      
      <div class="p-4 lg:p-8">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </div>
    </main>
  </div>
  
  <div v-else class="min-h-screen flex items-center justify-center bg-[#F5F5F5]">
    <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
  </div>
</template>

<style>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Custom Scrollbar */
::-webkit-scrollbar {
  width: 8px;
}
::-webkit-scrollbar-track {
  background: #f1f1f1;
}
::-webkit-scrollbar-thumb {
  background: #ccc;
  border-radius: 4px;
}
::-webkit-scrollbar-thumb:hover {
  background: #bbb;
}
</style>
