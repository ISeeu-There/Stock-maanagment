<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { LayoutDashboard, Package, Users, ShoppingCart, ShieldCheck, LogOut, Bell, Menu, X, Languages } from 'lucide-vue-next';

const router = useRouter();
const { t, locale } = useI18n();
const user = ref(auth.currentUser);
const userProfile = ref<any>(null);
const isAuthReady = ref(false);
const isMobileMenuOpen = ref(false);

const toggleMobileMenu = () => {
  isMobileMenuOpen.value = !isMobileMenuOpen.value;
};

const closeMobileMenu = () => {
  isMobileMenuOpen.value = false;
};

const setLocale = (lang: string) => {
  locale.value = lang;
  localStorage.setItem('locale', lang);
};

// Handle RTL and language attributes
watch(locale, (newLocale) => {
  const dir = newLocale === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.dir = dir;
  document.documentElement.lang = newLocale;
}, { immediate: true });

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
});

const hasPermission = (permission: string) => {
  if (user.value?.email === 'hhhhassem@gmail.com') return true;
  if (!userProfile.value) return false;
  if (userProfile.value.role === 'admin') return true;
  return userProfile.value.permissions?.includes(permission);
};

const handleLogout = async () => {
  await signOut(auth);
  router.push('/login');
};
</script>

<template>
  <div v-if="isAuthReady" class="min-h-screen bg-[#F5F5F5] font-sans text-[#141414] overflow-x-hidden">
    <!-- Mobile Overlay -->
    <div 
      v-if="user && isMobileMenuOpen" 
      class="fixed inset-0 bg-black/50 z-[55] lg:hidden"
      @click="closeMobileMenu"
    ></div>

    <!-- Navigation Sidebar -->
    <nav 
      v-if="user" 
      class="fixed h-full w-64 bg-white border-x border-[#E5E5E5] z-[60] transition-transform duration-300 lg:translate-x-0"
      :class="[
        isMobileMenuOpen ? 'translate-x-0' : (locale === 'ar' ? 'translate-x-full' : '-translate-x-full'),
        locale === 'ar' ? 'right-0' : 'left-0'
      ]"
    >
      <div class="p-6 border-b border-[#E5E5E5] flex items-center justify-between">
        <h1 class="text-xl font-bold tracking-tight flex items-center gap-2">
          <component :is="Package" class="w-6 h-6 text-orange-600" />
          StockMaster
        </h1>
        <button @click="closeMobileMenu" class="lg:hidden p-2 hover:bg-gray-100 rounded-lg">
          <component :is="X" class="w-6 h-6 text-gray-500" />
        </button>
      </div>
      
      <div class="mt-6 px-4 space-y-1">
        <router-link to="/" @click="closeMobileMenu" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'dashboard' }">
          <component :is="LayoutDashboard" class="w-5 h-5" />
          {{ t('nav.dashboard') }}
        </router-link>
        <router-link v-if="hasPermission('manage_products')" to="/products" @click="closeMobileMenu" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'products' }">
          <component :is="Package" class="w-5 h-5" />
          {{ t('nav.products') }}
        </router-link>
        <router-link v-if="hasPermission('manage_contacts')" to="/contacts" @click="closeMobileMenu" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'contacts' }">
          <component :is="Users" class="w-5 h-5" />
          {{ t('nav.contacts') }}
        </router-link>
        <router-link v-if="hasPermission('manage_orders')" to="/orders" @click="closeMobileMenu" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'orders' }">
          <component :is="ShoppingCart" class="w-5 h-5" />
          {{ t('nav.orders') }}
        </router-link>
        <router-link v-if="hasPermission('manage_roles')" to="/roles" @click="closeMobileMenu" class="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-[#F5F5F5] transition-colors" :class="{ 'bg-[#F5F5F5] font-medium': $route.name === 'roles' }">
          <component :is="ShieldCheck" class="w-5 h-5" />
          {{ t('nav.roles') }}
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
          {{ t('nav.logout') }}
        </button>
      </div>
    </nav>

    <!-- Main Content -->
    <main :class="[{ 'lg:pl-64': user && locale !== 'ar', 'lg:pr-64': user && locale === 'ar' }]" class="min-h-screen transition-all duration-300">
      <header v-if="user" class="h-16 bg-white border-b border-[#E5E5E5] flex items-center justify-between px-3 sm:px-4 md:px-8 sticky top-0 z-40">
        <div class="flex items-center gap-2 sm:gap-4">
          <button @click="toggleMobileMenu" class="lg:hidden p-2 hover:bg-[#F5F5F5] rounded-lg">
            <component :is="Menu" class="w-6 h-6 text-gray-500" />
          </button>
          <h2 class="text-lg font-bold capitalize">{{ t('nav.' + ($route.name?.toString() || 'dashboard')) }}</h2>
        </div>
        <div class="flex items-center gap-1.5 sm:gap-4">
          <!-- Language Selector -->
          <div class="flex items-center bg-gray-50 rounded-lg p-0.5 sm:p-1 border border-gray-200">
            <button 
              @click="setLocale('en')" 
              class="px-2 py-1 text-xs font-semibold rounded transition-all"
              :class="locale === 'en' ? 'bg-white shadow-sm text-orange-600' : 'text-gray-500 hover:text-gray-700'"
            >EN</button>
            <button 
              @click="setLocale('fr')" 
              class="px-2 py-1 text-xs font-semibold rounded transition-all"
              :class="locale === 'fr' ? 'bg-white shadow-sm text-orange-600' : 'text-gray-500 hover:text-gray-700'"
            >FR</button>
            <button 
              @click="setLocale('ar')" 
              class="px-2 py-1 text-xs font-semibold rounded transition-all"
              :class="locale === 'ar' ? 'bg-white shadow-sm text-orange-600 font-arabic' : 'text-gray-500 hover:text-gray-700 font-arabic text-sm'"
            >عربي</button>
          </div>

          <button class="p-2 hover:bg-[#F5F5F5] rounded-full relative">
            <component :is="Bell" class="w-5 h-5 text-gray-500" />
            <span class="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
          </button>
        </div>
      </header>
      
      <div class="p-2 sm:p-4 md:p-8 max-w-full">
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
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap');

.font-arabic {
  font-family: 'IBM Plex Sans Arabic', sans-serif;
}

[dir="rtl"] .font-arabic {
  font-family: 'IBM Plex Sans Arabic', sans-serif;
}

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
