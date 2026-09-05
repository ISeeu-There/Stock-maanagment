<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { auth } from '../firebase';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { Package, Mail, Lock, LogIn, Eye, EyeOff, KeyRound, X, CheckCircle2 } from 'lucide-vue-next';

const router = useRouter();
const { t } = useI18n();
const email = ref('');
const password = ref('');
const showPassword = ref(false);
const loading = ref(false);
const error = ref('');

// Password Reset Modal State
const showResetModal = ref(false);
const resetEmail = ref('');
const resetLoading = ref(false);
const resetSuccess = ref(false);
const resetError = ref('');

const handleLogin = async () => {
  loading.value = true;
  error.value = '';
  try {
    await signInWithEmailAndPassword(auth, email.value, password.value);
    router.push('/');
  } catch (err: any) {
    console.error('Login Error:', err);
    if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
      error.value = t('auth.invalidEmailPass');
    } else if (err.code === 'auth/network-request-failed') {
      error.value = t('auth.networkError');
    } else {
      error.value = err.message || t('auth.signIn') + ' failed';
    }
  } finally {
    loading.value = false;
  }
};

const openResetModal = () => {
  resetEmail.value = email.value.trim();
  resetError.value = '';
  resetSuccess.value = false;
  showResetModal.value = true;
};

const closeResetModal = () => {
  showResetModal.value = false;
  resetError.value = '';
  resetSuccess.value = false;
};

const handleResetPassword = async () => {
  if (!resetEmail.value.trim()) {
    resetError.value = t('auth.invalidEmail');
    return;
  }
  resetLoading.value = true;
  resetError.value = '';
  try {
    await sendPasswordResetEmail(auth, resetEmail.value.trim());
    resetSuccess.value = true;
  } catch (err: any) {
    console.error('Password Reset Error:', err);
    if (err.code === 'auth/user-not-found') {
      resetError.value = t('auth.userNotFound');
    } else if (err.code === 'auth/invalid-email') {
      resetError.value = t('auth.invalidEmail');
    } else if (err.code === 'auth/network-request-failed') {
      resetError.value = t('auth.networkError');
    } else {
      resetError.value = err.message || t('common.error');
    }
  } finally {
    resetLoading.value = false;
  }
};
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-[#F5F5F5] px-4 font-sans relative">
    <div class="max-w-md w-full bg-white rounded-2xl shadow-sm border border-[#E5E5E5] p-8">
      <div class="text-center mb-8">
        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-orange-50 mb-4">
          <component :is="Package" class="w-8 h-8 text-orange-600" />
        </div>
        <h1 class="text-2xl font-bold tracking-tight">StockMaster Pro</h1>
        <p class="text-gray-500 mt-2">{{ t('auth.subtitle') }}</p>
      </div>

      <div v-if="error" class="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-lg">
        {{ error }}
      </div>

      <form @submit.prevent="handleLogin" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">{{ t('common.email') }}</label>
          <div class="relative">
            <component :is="Mail" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input 
              v-model="email"
              type="email" 
              required
              class="w-full pl-10 pr-4 py-3 bg-gray-50 border border-[#E5E5E5] rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              placeholder="name@example.com"
            />
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="block text-sm font-medium text-gray-700">{{ t('common.password') }}</label>
            <button 
              type="button" 
              @click="openResetModal"
              class="text-xs font-semibold text-orange-600 hover:text-orange-700 hover:underline transition-colors"
            >
              {{ t('auth.forgotPassword') }}
            </button>
          </div>
          <div class="relative">
            <component :is="Lock" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input 
              v-model="password"
              :type="showPassword ? 'text' : 'password'" 
              required
              class="w-full pl-10 pr-11 py-3 bg-gray-50 border border-[#E5E5E5] rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              placeholder="••••••••"
            />
            <button 
              type="button" 
              @click="showPassword = !showPassword"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none p-1 transition-colors"
              :title="showPassword ? 'Hide password' : 'Show password'"
            >
              <component :is="showPassword ? EyeOff : Eye" class="w-5 h-5" />
            </button>
          </div>
        </div>

        <button 
          type="submit"
          :disabled="loading"
          class="w-full flex items-center justify-center gap-2 px-6 py-3 bg-orange-600 text-white rounded-xl font-semibold hover:bg-orange-700 transition-all active:scale-[0.98] disabled:opacity-50 mt-2"
        >
          <component :is="LogIn" class="w-5 h-5" v-if="!loading" />
          <span v-if="loading">{{ t('auth.signingIn') }}</span>
          <span v-else>{{ t('auth.signIn') }}</span>
        </button>
      </form>

      <div class="mt-8 text-center text-sm">
        <span class="text-gray-500">{{ t('auth.dontHaveAccount') }} </span>
        <button @click="router.push('/register')" class="text-orange-600 font-semibold hover:underline">{{ t('auth.registerNow') }}</button>
      </div>

      <p class="mt-8 text-center text-xs text-gray-400">
        {{ t('auth.terms') }}
      </p>
    </div>

    <!-- Password Reset Modal -->
    <div 
      v-if="showResetModal" 
      class="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200"
      @click.self="closeResetModal"
    >
      <div class="max-w-md w-full bg-white rounded-2xl shadow-xl border border-gray-100 p-6 sm:p-8 animate-in zoom-in-95 duration-200 relative">
        <button 
          type="button" 
          @click="closeResetModal" 
          class="absolute right-4 top-4 text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors"
        >
          <component :is="X" class="w-5 h-5" />
        </button>

        <div class="text-center mb-6">
          <div class="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-orange-50 text-orange-600 mb-3">
            <component :is="KeyRound" class="w-6 h-6" />
          </div>
          <h2 class="text-xl font-bold text-gray-900">{{ t('auth.resetPassword') }}</h2>
          <p class="text-xs sm:text-sm text-gray-500 mt-1.5">{{ t('auth.resetSubtitle') }}</p>
        </div>

        <!-- Success Message -->
        <div v-if="resetSuccess" class="space-y-4">
          <div class="p-4 bg-green-50 border border-green-200 rounded-xl text-green-800 text-sm flex items-start gap-3">
            <component :is="CheckCircle2" class="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <span>{{ t('auth.resetEmailSent') }}</span>
          </div>
          <button 
            type="button" 
            @click="closeResetModal" 
            class="w-full py-3 bg-gray-900 text-white rounded-xl font-semibold hover:bg-gray-800 transition-all"
          >
            {{ t('auth.backToLogin') }}
          </button>
        </div>

        <!-- Reset Form -->
        <form v-else @submit.prevent="handleResetPassword" class="space-y-4">
          <div v-if="resetError" class="p-3 bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg">
            {{ resetError }}
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">{{ t('common.email') }}</label>
            <div class="relative">
              <component :is="Mail" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input 
                v-model="resetEmail"
                type="email" 
                required
                class="w-full pl-10 pr-4 py-3 bg-gray-50 border border-[#E5E5E5] rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all text-sm"
                placeholder="name@example.com"
              />
            </div>
          </div>

          <div class="flex gap-3 pt-2">
            <button 
              type="button" 
              @click="closeResetModal" 
              class="flex-1 py-3 bg-gray-100 text-gray-700 font-semibold rounded-xl hover:bg-gray-200 transition-colors"
            >
              {{ t('common.cancel') }}
            </button>
            <button 
              type="submit" 
              :disabled="resetLoading"
              class="flex-1 py-3 bg-orange-600 text-white font-semibold rounded-xl hover:bg-orange-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <span v-if="resetLoading" class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
              <span>{{ resetLoading ? t('auth.sendingResetLink') : t('auth.sendResetLink') }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

