<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { auth, googleProvider, db } from '../firebase';
import { signInWithPopup, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Package } from 'lucide-vue-next';
import { Capacitor } from '@capacitor/core';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';

const router = useRouter();
const loading = ref(false);
const error = ref('');

onMounted(() => {
  if (Capacitor.isNativePlatform()) {
    GoogleAuth.initialize({
      clientId: '627729765959-6i1k22sbvh1fonojlvcol3ftqhvh48po.apps.googleusercontent.com',
    });
  }
});

const handleGoogleLogin = async () => {
  loading.value = true;
  error.value = '';
  try {
    let user;
    
    if (Capacitor.isNativePlatform()) {
      // Native Mobile Login
      const googleUser = await GoogleAuth.signIn();
      const credential = GoogleAuthProvider.credential(googleUser.authentication.idToken);
      const result = await signInWithCredential(auth, credential);
      user = result.user;
    } else {
      // Web Login
      const result = await signInWithPopup(auth, googleProvider);
      user = result.user;
    }
    
    // Check if user document exists, if not create it
    const userDocRef = doc(db, 'users', user.uid);
    const userDoc = await getDoc(userDocRef);
    
    if (!userDoc.exists()) {
      await setDoc(userDocRef, {
        email: user.email,
        role: user.email === 'hhhhassem@gmail.com' ? 'admin' : 'staff',
        permissions: user.email === 'hhhhassem@gmail.com' ? 
          ['manage_products', 'manage_contacts', 'manage_orders', 'manage_roles', 'view_reports'] : 
          ['manage_orders', 'view_reports']
      });
    }
    
    router.push('/');
  } catch (err: any) {
    console.error('Login Error:', err);
    if (err.code === 'auth/network-request-failed') {
      error.value = 'Network error: Please check your internet connection.';
    } else if (typeof err === 'object') {
      const code = err.code || err.status;
      if (code === 12500 || code === '12500') {
        error.value = 'Error 12500: Check your SHA-1 fingerprint in Firebase.';
      } else if (code === 10 || code === '10') {
        error.value = 'Error 10: Client ID configuration error.';
      } else {
        error.value = err.message || (JSON.stringify(err) === '{}' ? 'Login failed (check SHA-1)' : JSON.stringify(err));
      }
    } else {
      error.value = 'An unexpected error occurred.';
    }
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-[#F5F5F5] px-4">
    <div class="max-w-md w-full bg-white rounded-2xl shadow-sm border border-[#E5E5E5] p-8">
      <div class="text-center mb-8">
        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-orange-50 mb-4">
          <component :is="Package" class="w-8 h-8 text-orange-600" />
        </div>
        <h1 class="text-2xl font-bold tracking-tight">Welcome to StockMaster</h1>
        <p class="text-gray-500 mt-2">Sign in to manage your inventory</p>
      </div>

      <div v-if="error" class="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-lg">
        {{ error }}
      </div>

      <button 
        @click="handleGoogleLogin"
        :disabled="loading"
        class="w-full flex items-center justify-center gap-3 px-6 py-3 bg-white border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 transition-all active:scale-[0.98] disabled:opacity-50"
      >
        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" class="w-5 h-5" alt="Google" />
        Continue with Google
      </button>

      <p class="mt-8 text-center text-xs text-gray-400">
        By continuing, you agree to our Terms of Service and Privacy Policy.
      </p>
    </div>
  </div>
</template>
