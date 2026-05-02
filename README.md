# StockMaster Pro - Stock Management System

A real-time stock management application built with **Vue.js 3**, **Tailwind CSS**, and **Firebase**.

## 🚀 Overview of Views

### 1. Login View (`Login.vue`)
The entry point of the application.
- **Authentication**: Secure sign-in using Google Authentication.
- **Auto-Provisioning**: New users are automatically created in the database with a default 'Staff' role.
- **Security**: Protected routes ensure only authenticated users can access the dashboard.

### 2. Dashboard View (`Dashboard.vue`)
The central hub for real-time monitoring.
- **Key Metrics**: Real-time display of Total Items, Inventory Value, and active alerts.
- **Critical Notifications**: 
    - **Low Stock Alerts**: Automatically flags products falling below their minimum stock level.
    - **Expiry Alerts**: Notifies when products are close to their end date.
- **Recent Transactions**: A live feed of the latest stock movements (In/Out).

### 3. Products View (`Products.vue`)
Comprehensive inventory management.
- **Inventory CRUD**: Create, Read, Update, and Delete products.
- **Advanced Tracking**: Manage stock levels, unit prices, and categories.
- **Date Management**: Track product start and end (expiry) dates.
- **Promotions**: Apply percentage-based discounts to products with active status toggles.
- **Search**: Instant filtering of products by name or category.

### 4. Contacts View (`Contacts.vue`)
Management of business relationships.
- **Clients & Suppliers**: Separate tracking for people you sell to and buy from.
- **Contact Details**: Store names, emails, phone numbers, and addresses.
- **Real-time Updates**: Any change to a contact is reflected immediately across the app.

### 5. Orders View (`Orders.vue`)
The "Bon de Commande" (Purchase Order) engine.
- **Order Creation**: 
    - Select a client from the database.
    - Add multiple products to a single order.
    - Real-time total calculation.
- **Stock Integration**: Confirming an order automatically deducts the quantities from the inventory and logs a transaction.
- **PDF Generation**: Generate professional "Bon de Commande" documents in PDF format for printing or sharing.
- **Order History**: View all past orders with search and filtering capabilities.

### 6. Roles & Permissions View (`Roles.vue`)
Administrative control center.
- **User Management**: View all registered users and their current status.
- **Role Assignment**: Assign users to **Admin**, **Manager**, or **Staff** roles.
- **Granular Permissions**: Toggle specific access rights (e.g., `manage_products`, `manage_orders`) for individual users.
- **Permission Guide**: A visual guide explaining the access levels of each role.

---

## 📱 Mobile Build (Capacitor)
This app is ready to be built for Android/iOS using Capacitor.

### Setup Instructions:
1. **Web Client ID**: 
   - Open `capacitor.config.ts`.
   - Your Web Client ID is already set to: `627729765959-6i1k22sbvh1fonojlvcol3ftqhvh48po.apps.googleusercontent.com`.
2. **SHA-1 Fingerprint (MANDATORY)**: 
   - For Google Login to work on a physical Android device, you must add your **SHA-1 fingerprint** to your Firebase Android app settings.
   - **On Windows**: Open a terminal, go into the `android` folder, and run: `.\gradlew signingReport` (with a backslash).
   - **On Mac/Linux**: Open a terminal, go into the `android` folder, and run: `./gradlew signingReport`
   - Search for the **SHA1** fingerprint in the output (usually under the `debug` variant) and add it to your Android App in the Firebase Console.
3. **Build & Sync**:
   ```bash
   npm run build
   npx cap sync
   ```

### 🔧 Troubleshooting Mobile Login
- **Error 10**: This usually means the **Client ID** is wrong. Ensure you are using the **Web Client ID** (not Android Client ID) in `capacitor.config.ts`. Also, verify that your `appId` (`com.stockmaster.app`) matches the package name in Firebase.
- **Error 12500**: This is typically a **SHA-1 Fingerprint** mismatch. Make sure you added the SHA-1 from `./gradlew signingReport` to your Android app settings in the Firebase Console.
- **"Something went wrong"**: Check the logs in Android Studio. It's usually one of the above.

## 🛠 Technical Stack
- **Frontend**: Vue.js 3 (Composition API), Vite, Tailwind CSS.
- **Backend**: Firebase Auth, Firestore (Real-time NoSQL).
- **Icons**: Lucide Vue Next.
- **PDF Engine**: jsPDF & jsPDF-AutoTable.

## 🔐 Security & Roles
- **Super Admin**: Hardcoded access for `hhhhassem@gmail.com`.
- **Admin**: Full access to all views and system settings.
- **Manager**: Can manage products, contacts, and orders.
- **Staff**: Limited to Dashboard and Order processing.
