import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { 
  LayoutDashboard, 
  Package, 
  BarChart3, 
  AlertOctagon, 
  Plus, 
  History,
  Settings,
  ArrowUpRight,
  ShieldCheck,
  PackageOpen,
  MinusCircle,
  ClipboardList,
  Calendar,
  Tag,
  Menu,
  X,
  Clock,
  CheckCircle2,
  Truck,
  Flame,
  ShieldAlert,
  AlertTriangle,
  Loader2,
  Cloud,
  Users,
  RefreshCw,
  WifiOff
} from 'lucide-react';
import './App.css';

// Eagerly loaded lightweight shell components
import LoginModal from './components/LoginModal';
import UserProfileBar from './components/UserProfileBar';

// Lazy-loaded heavy tab components for faster initial bundle load
const Inventory = lazy(() => import('./components/Inventory'));
const Inbound = lazy(() => import('./components/Inbound'));
const Analytics = lazy(() => import('./components/Analytics'));
const NCP = lazy(() => import('./components/NCP'));
const ProductRegistry = lazy(() => import('./components/ProductRegistry'));
const Withdrawal = lazy(() => import('./components/Withdrawal'));
const SettingsTab = lazy(() => import('./components/Settings'));
const Agreements = lazy(() => import('./components/Agreements'));
const StatusLabels = lazy(() => import('./components/StatusLabels'));
const UserManagement = lazy(() => import('./components/UserManagement'));

import { initFirebase, subscribeAuthState, logoutFirebase } from './firebase';
import { doc, setDoc, getDoc, collection, onSnapshot, deleteDoc, getDocs, getDocsFromServer, writeBatch } from 'firebase/firestore';
import { idbGet, idbSet, idbDel } from './utils/idb';
import { sanitizeForFirestore } from './utils/sanitize';
import { formatDateToDDMMYYYY, formatSyncTime } from './utils/dateUtils';

const INITIAL_ITEMS = [];

const QUICK_SHORTCUTS = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'คลังพัสดุ', shortLabel: 'คลังพัสดุ', icon: History },
  { id: 'inbound', label: 'รับเข้า', shortLabel: 'รับเข้า', icon: Plus },
  { id: 'withdrawal', label: 'การตัดจ่าย', shortLabel: 'ตัดจ่าย', icon: MinusCircle },
  { id: 'agreements', label: 'สัญญาจัดซื้อ', shortLabel: 'สัญญา', icon: ClipboardList },
  { id: 'analytics', label: 'วิเคราะห์ Stock', shortLabel: 'วิเคราะห์', icon: BarChart3 },
  { id: 'items', label: 'ทะเบียนพัสดุ', shortLabel: 'ทะเบียน', icon: Package },
  { id: 'ncp', label: 'เคลมสินค้า NCP', shortLabel: 'เคลม', icon: AlertOctagon },
  { id: 'labels', label: 'พิมพ์ป้ายสถานะ', shortLabel: 'ป้ายพัสดุ', icon: Tag },
];

const NUM_BUCKETS = 20;

const TabLoadingFallback = () => (
  <div style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '320px',
    gap: '0.85rem',
    color: 'var(--text-secondary)',
    fontSize: '0.9rem'
  }}>
    <Loader2 size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--accent-secondary)' }} />
    <span>กำลังโหลดหน้าจอ...</span>
  </div>
);



class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ 
          padding: '2.5rem', 
          textAlign: 'center', 
          color: '#fff', 
          background: 'rgba(15, 23, 42, 0.4)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(239, 68, 68, 0.25)',
          borderRadius: '12px',
          margin: '2rem auto',
          maxWidth: '700px',
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center', 
          gap: '1.25rem',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5)'
        }}>
          <h2 style={{ color: '#ef4444', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>⚠️ เกิดข้อผิดพลาดในการโหลดหน้าจอ</h2>
          <p style={{ color: '#94a3b8', margin: 0, fontSize: '0.9rem' }}>
            เกิดข้อผิดพลาดในการประมวลผลหรือเรนเดอร์เนื้อหาหน้าจอ
          </p>
          <div style={{ 
            width: '100%',
            textAlign: 'left', 
            background: 'rgba(239, 68, 68, 0.05)', 
            border: '1px solid rgba(239, 68, 68, 0.15)',
            padding: '1rem', 
            borderRadius: '8px',
            fontFamily: 'monospace',
            fontSize: '0.82rem',
            overflowX: 'auto',
            color: '#f43f5e'
          }}>
            {this.state.error ? this.state.error.toString() : 'Unknown Error'}
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button 
              onClick={() => this.setState({ hasError: false, error: null })} 
              style={{ 
                padding: '0.5rem 1.25rem', 
                background: 'rgba(255,255,255,0.08)', 
                border: '1px solid var(--glass-border)', 
                borderRadius: '20px', 
                color: '#fff', 
                cursor: 'pointer', 
                fontWeight: 'bold',
                fontSize: '0.8rem'
              }}
            >
              ย้อนกลับหน้าจอก่อนหน้า
            </button>
            <button 
              onClick={() => window.location.reload()} 
              style={{ 
                padding: '0.5rem 1.25rem', 
                background: 'var(--accent-secondary)', 
                border: 'none', 
                borderRadius: '20px', 
                color: '#fff', 
                cursor: 'pointer', 
                fontWeight: 'bold',
                fontSize: '0.8rem'
              }}
            >
              โหลดหน้าเว็บใหม่
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem('wms_items');
      let parsedItems = saved ? JSON.parse(saved) : INITIAL_ITEMS;
      if (!Array.isArray(parsedItems)) return INITIAL_ITEMS;
      // Migration: If items is a list of strings, convert to list of objects
      if (parsedItems.length > 0 && typeof parsedItems[0] === 'string') {
        const defaultUnits = {
          "Raw Material A": "kg",
          "Raw Material B": "kg",
          "Packaging X": "ชิ้น",
          "Label Z": "ชิ้น",
          "Component Y": "กล่อง"
        };
        parsedItems = parsedItems.map(item => ({
          name: item,
          unit: defaultUnits[item] || "ชิ้น"
        }));
      }
      return parsedItems.filter(item => item && item.name && item.name.trim());
    } catch (e) {
      console.error('Failed to parse wms_items:', e);
      return INITIAL_ITEMS;
    }
  });

  const [inventory, setInventory] = useState(() => {
    try {
      const saved = localStorage.getItem('wms_inventory');
      let parsedInventory = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsedInventory)) return [];
      // Migration: ensure every item in inventory has a unit field
      parsedInventory = parsedInventory.map(item => {
        if (item && !item.unit) {
          const registered = items.find(i => i && i.name === item.itemName);
          item.unit = registered ? registered.unit : 'ชิ้น';
        }
        return item;
      });
      return parsedInventory.filter(item => item && item.id);
    } catch (e) {
      console.error('Failed to parse wms_inventory:', e);
      return [];
    }
  });

  const [agreements, setAgreements] = useState(() => {
    try {
      const saved = localStorage.getItem('wms_agreements');
      let parsed = saved ? JSON.parse(saved) : [];
      return parsed.filter(ag => ag && ag.id);
    } catch (e) {
      console.error(e);
      return [];
    }
  });

  const [claims, setClaims] = useState(() => {
    try {
      const saved = localStorage.getItem('wms_claims');
      let parsed = saved ? JSON.parse(saved) : [];
      return parsed.filter(c => c && c.id);
    } catch (e) {
      console.error(e);
      return [];
    }
  });

  // 1. Firebase Configuration State
  const [firebaseConfig, setFirebaseConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('wms_firebase_config');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      console.error(e);
      return null;
    }
  });

  const [db, setDb] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [currentUserProfile, setCurrentUserProfile] = useState(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [isAccessDenied, setIsAccessDenied] = useState(false);
  const [pendingUsersCount, setPendingUsersCount] = useState(0);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    if (firebaseConfig) {
      unsubscribe = subscribeAuthState((user) => {
        if (!active) return;
        setCurrentUser(user);
        setIsAccessDenied(false);
        setAuthInitialized(true);
      });
    } else {
      Promise.resolve().then(() => {
        if (!active) return;
        setCurrentUser(null);
        setCurrentUserProfile(null);
        setIsAccessDenied(false);
        setAuthInitialized(true);
      });
    }
    return () => {
      active = false;
      unsubscribe();
    };
  }, [firebaseConfig, db]);

  // Determine if current user is an Admin
  const isAdmin = useMemo(() => {
    if (!currentUser || !currentUser.email) return false;
    
    // 1. Check if Firestore user document marks role as admin
    if (currentUserProfile && currentUserProfile.role === 'admin' && currentUserProfile.status === 'approved') {
      return true;
    }

    // 2. Check local admin email list / bootstrap fallback
    const email = currentUser.email.toLowerCase();
    try {
      const savedAdmins = localStorage.getItem('wms_admin_emails');
      if (!savedAdmins) return true;
      const list = JSON.parse(savedAdmins);
      if (Array.isArray(list) && list.map(e => String(e).toLowerCase()).includes(email)) {
        return true;
      }
      return false;
    } catch {
      return true;
    }
  }, [currentUser, currentUserProfile]);

  // Bootstrap local admin email list outside of render/useMemo
  useEffect(() => {
    if (!currentUser || !currentUser.email) return;
    try {
      if (!localStorage.getItem('wms_admin_emails')) {
        localStorage.setItem('wms_admin_emails', JSON.stringify([currentUser.email.toLowerCase()]));
      }
    } catch { /* ignore storage quota */ }
  }, [currentUser]);

  // Sync / Auto-register User in 'users' collection & listen to real-time status/role
  useEffect(() => {
    let active = true;
    if (!db || !currentUser || !currentUser.email) {
      Promise.resolve().then(() => {
        if (active) setCurrentUserProfile(null);
      });
      return () => {
        active = false;
      };
    }

    const email = currentUser.email.toLowerCase();
    const userDocRef = doc(db, 'users', email);

    // Initial check & auto-registration
    const syncUserProfile = async () => {
      try {
        const docSnap = await getDoc(userDocRef);
        if (!docSnap.exists()) {
          // Check if any users exist in collection
          const allUsersSnap = await getDocs(collection(db, 'users'));
          const isFirstUser = allUsersSnap.empty;

          const newProfile = {
            uid: currentUser.uid,
            email: email,
            displayName: currentUser.displayName || email.split('@')[0],
            photoURL: currentUser.photoURL || null,
            role: isFirstUser ? 'admin' : 'staff',
            status: isFirstUser ? 'approved' : 'pending',
            createdAt: new Date().toISOString(),
            approvedAt: isFirstUser ? new Date().toISOString() : null,
            approvedBy: isFirstUser ? 'system_bootstrap' : null
          };

          await setDoc(userDocRef, newProfile);
          setCurrentUserProfile(newProfile);
          if (newProfile.status === 'pending') {
            setIsAccessDenied(true);
          }
        } else {
          const profile = docSnap.data();
          setCurrentUserProfile(profile);
          if (profile.status === 'pending' || profile.status === 'blocked') {
            setIsAccessDenied(true);
          } else if (profile.status === 'approved') {
            setIsAccessDenied(false);
          }
        }
      } catch (err) {
        console.warn("User profile sync error:", err);
      }
    };

    syncUserProfile();

    // Listen to real-time changes to this user's profile (unlocks immediately when Admin approves!)
    const unsubscribe = onSnapshot(userDocRef, (snap) => {
      if (snap.exists()) {
        const profile = snap.data();
        setCurrentUserProfile(profile);
        if (profile.status === 'pending' || profile.status === 'blocked') {
          setIsAccessDenied(true);
        } else if (profile.status === 'approved') {
          setIsAccessDenied(false);
        }
      }
    }, (err) => {
      console.warn("User profile listen error:", err);
    });

    return () => unsubscribe();
  }, [db, currentUser]);

  // Listen to pending users count for Admin notification badge
  useEffect(() => {
    if (!db || !isAdmin) return;
    const usersRef = collection(db, 'users');
    const unsubscribe = onSnapshot(usersRef, (snapshot) => {
      let count = 0;
      snapshot.forEach(docSnap => {
        if (docSnap.data()?.status === 'pending') count++;
      });
      setPendingUsersCount(count);
    }, () => {});
    return () => unsubscribe();
  }, [db, isAdmin]);

  // Global sync state tracking for loading indicator & duplicate prevention
  const [syncCount, setSyncCount] = useState(0);
  const [syncFeedback, setSyncFeedback] = useState('idle'); // 'idle' | 'synced' | 'error'
  const syncFeedbackTimerRef = useRef(null);
  const isSyncing = syncCount > 0;
  const syncState = isSyncing ? 'syncing' : syncFeedback;

  const finishSync = useCallback((failed = false) => {
    if (syncFeedbackTimerRef.current) {
      clearTimeout(syncFeedbackTimerRef.current);
      syncFeedbackTimerRef.current = null;
    }
    if (failed) {
      setSyncFeedback('error');
    } else {
      setSyncFeedback('synced');
      syncFeedbackTimerRef.current = setTimeout(() => {
        setSyncFeedback('idle');
        syncFeedbackTimerRef.current = null;
      }, 2000);
    }
    setSyncCount(c => Math.max(0, c - 1));
  }, []);

  useEffect(() => {
    return () => {
      if (syncFeedbackTimerRef.current) {
        clearTimeout(syncFeedbackTimerRef.current);
      }
    };
  }, []);

  // Flags to prevent circular sync loops when data arrives from remote Firestore
  const isRemoteItemsUpdateRef = useRef(false);
  const isRemoteInventoryUpdateRef = useRef(false);
  const isRemoteAgreementsUpdateRef = useRef(false);
  const isRemoteClaimsUpdateRef = useRef(false);
  // Refs for tracking previous state values for safe async syncing
  const prevItemsRef = useRef(items);
  const prevInventoryRef = useRef(inventory);
  const prevAgreementsRef = useRef(agreements);
  const prevClaimsRef = useRef(claims);
  const shortcutScrollRef = useRef(null);

  // Cloud cache & real-time connection freshness tracking
  const [isDataFromCache, setIsDataFromCache] = useState(true);
  const [lastCloudSync, setLastCloudSync] = useState(() => {
    try {
      const saved = localStorage.getItem('wms_last_cloud_sync');
      return saved ? new Date(saved) : null;
    } catch {
      return null;
    }
  });
  const [isOnline, setIsOnline] = useState(() => typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncToast, setSyncToast] = useState({ show: false, message: '', type: 'info' });
  const syncToastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'info', duration = 3000) => {
    if (syncToastTimerRef.current) {
      clearTimeout(syncToastTimerRef.current);
      syncToastTimerRef.current = null;
    }
    setSyncToast({ show: true, message, type });
    if (duration > 0) {
      syncToastTimerRef.current = setTimeout(() => {
        setSyncToast({ show: false, message: '', type: 'info' });
        syncToastTimerRef.current = null;
      }, duration);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (syncToastTimerRef.current) {
        clearTimeout(syncToastTimerRef.current);
      }
    };
  }, []);

  const lastSyncRef = useRef(lastCloudSync);
  const isDataFromCacheRef = useRef(isDataFromCache);
  useEffect(() => {
    lastSyncRef.current = lastCloudSync;
    isDataFromCacheRef.current = isDataFromCache;
  }, [lastCloudSync, isDataFromCache]);

  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Force fetch latest records directly from Firestore server (bypassing local cache)
  const refreshCloudData = useCallback(async (silent = false) => {
    if (!db) {
      if (!silent) {
        showToast('ยังไม่ได้เชื่อมต่อฐานข้อมูลคลาวด์', 'warning', 3000);
      }
      return;
    }
    setIsRefreshing(true);
    if (!silent) {
      showToast('กำลังเชื่อมต่อและดึงข้อมูลล่าสุดจากเซิร์ฟเวอร์คลาวด์...', 'info', 0);
    }
    try {
      // Fetch all collections in parallel from server (data is persisted to IndexedDB by state effects)
      const [invSnap, agSnap, itemsSnap, claimsSnap] = await Promise.all([
        getDocsFromServer(collection(db, 'inventory')),
        getDocsFromServer(collection(db, 'agreements')),
        getDocsFromServer(collection(db, 'items')),
        getDocsFromServer(collection(db, 'claims'))
      ]);

      // 1. Inventory
      const invList = [];
      invSnap.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.id) invList.push(data);
      });
      if (invList.length > 0) {
        invList.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
        isRemoteInventoryUpdateRef.current = true;
        setInventory(invList);
      }

      // 2. Agreements
      const agList = [];
      agSnap.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.id) agList.push(data);
      });
      if (agList.length > 0) {
        isRemoteAgreementsUpdateRef.current = true;
        setAgreements(agList);
      }

      // 3. Items
      const itemsList = [];
      itemsSnap.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.name && data.name.trim()) itemsList.push(data);
      });
      if (itemsList.length > 0) {
        isRemoteItemsUpdateRef.current = true;
        setItems(itemsList);
      }

      // 4. Claims
      const claimsList = [];
      claimsSnap.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.id) claimsList.push(data);
      });
      if (claimsList.length > 0) {
        isRemoteClaimsUpdateRef.current = true;
        setClaims(claimsList);
      }

      const now = new Date();
      setIsDataFromCache(false);
      setLastCloudSync(now);
      try { localStorage.setItem('wms_last_cloud_sync', now.toISOString()); } catch { /* ignore storage quota */ }

      showToast(`✅ ดึงข้อมูลล่าสุดจากคลาวด์เรียบร้อยแล้ว (${invList.length} Lot พัสดุ)`, 'success', 3000);
    } catch (err) {
      console.error("Error refreshing cloud data:", err);
      if (!silent) {
        showToast('⚠️ ไม่สามารถดึงข้อมูลสดจากคลาวด์ได้ กรุณาตรวจสอบอินเทอร์เน็ต', 'error', 4000);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [db, showToast]);

  // Auto refresh when returning from background/unlocking mobile screen
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && db && firebaseConfig) {
        const now = Date.now();
        const last = lastSyncRef.current ? new Date(lastSyncRef.current).getTime() : 0;
        if (now - last > 20000 || isDataFromCacheRef.current) {
          refreshCloudData(true);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleVisibilityChange);
    };
  }, [db, firebaseConfig, refreshCloudData]);

  useEffect(() => {
    if (shortcutScrollRef.current) {
      const activeEl = shortcutScrollRef.current.querySelector('.quick-shortcut-btn.active');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }, [activeTab]);

  // 2. Initialize Firebase dynamically on boot or when config changes
  useEffect(() => {
    let active = true;
    if (firebaseConfig) {
      const res = initFirebase(firebaseConfig);
      if (res && res.db) {
        Promise.resolve().then(() => {
          if (active) setDb(res.db);
        });
      } else {
        Promise.resolve().then(() => {
          if (active) setDb(null);
        });
      }
    } else {
      Promise.resolve().then(() => {
        if (active) setDb(null);
      });
    }
    return () => {
      active = false;
    };
  }, [firebaseConfig]);

  // 3. Real-time synchronisation for Items
  useEffect(() => {
    if (!db) return;

    const itemsRef = collection(db, 'items');
    const unsubscribe = onSnapshot(itemsRef, { includeMetadataChanges: true }, (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        const now = new Date();
        setLastCloudSync(now);
        try { localStorage.setItem('wms_last_cloud_sync', now.toISOString()); } catch { /* ignore storage quota */ }
      }
      const list = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.name && data.name.trim()) {
          list.push(data);
        }
      });
      
      const isSynced = firebaseConfig && localStorage.getItem('wms_synced_project_id') === firebaseConfig.projectId;

      if (list.length > 0) {
        isRemoteItemsUpdateRef.current = true;
        setItems(list);
        if (firebaseConfig) {
          localStorage.setItem('wms_synced_project_id', firebaseConfig.projectId);
        }
      } else if (isSynced) {
        isRemoteItemsUpdateRef.current = true;
        setItems(INITIAL_ITEMS);
      }
    }, (error) => {
      console.error("Error listening to items:", error);
      if (error && (error.code === 'permission-denied' || String(error.message).includes('insufficient permissions'))) {
        setIsAccessDenied(true);
      }
    });

    return () => unsubscribe();
  }, [db, firebaseConfig]);

  // 4. Real-time synchronisation for Inventory
  useEffect(() => {
    if (!db) return;

    const invRef = collection(db, 'inventory');
    const unsubscribe = onSnapshot(invRef, { includeMetadataChanges: true }, (snapshot) => {
      const fromCache = snapshot.metadata.fromCache;
      setIsDataFromCache(fromCache);
      if (!fromCache) {
        const now = new Date();
        setLastCloudSync(now);
        try { localStorage.setItem('wms_last_cloud_sync', now.toISOString()); } catch { /* ignore storage quota */ }
      }

      const list = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.id) {
          list.push(data);
        }
      });

      const isSynced = firebaseConfig && localStorage.getItem('wms_synced_project_id') === firebaseConfig.projectId;

      if (list.length > 0) {
        list.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));

        isRemoteInventoryUpdateRef.current = true;
        setInventory(prevLocal => {
          if (!prevLocal || prevLocal.length === 0) {
            return list;
          }

          const remoteMap = new Map();
          list.forEach(lot => {
            if (lot && lot.id) remoteMap.set(String(lot.id), lot);
          });

          let needLocalResync = false;

          const merged = prevLocal.map(localLot => {
            if (!localLot || !localLot.id) return localLot;
            const remoteLot = remoteMap.get(String(localLot.id));
            if (!remoteLot) return localLot; // locally added lot, preserve it

            const localWithdrawals = localLot.withdrawals || [];
            const remoteWithdrawals = remoteLot.withdrawals || [];

            const localHasExtraWithdrawals = localWithdrawals.some(lw => 
              !remoteWithdrawals.some(rw => String(rw.id) === String(lw.id))
            );

            const localTime = new Date(localLot.updatedAt || localLot.lastEditedAt || localLot.createdAt || 0).getTime();
            const remoteTime = new Date(remoteLot.updatedAt || remoteLot.lastEditedAt || remoteLot.createdAt || 0).getTime();

            // PREVENT BLIND REMOTE OVERWRITE:
            // Preserve local changes if:
            // 1. Local lot has un-synced withdrawals (localHasExtraWithdrawals)
            // 2. Local lot was updated more recently than remote (localTime > remoteTime)
            if (localHasExtraWithdrawals || localTime > remoteTime) {
              needLocalResync = true;
              const combinedWithdrawals = [...localWithdrawals];
              remoteWithdrawals.forEach(rw => {
                if (!combinedWithdrawals.some(cw => String(cw.id) === String(rw.id))) {
                  combinedWithdrawals.push(rw);
                }
              });

              return {
                ...remoteLot,
                ...localLot,
                remainingQty: localLot.remainingQty,
                withdrawals: combinedWithdrawals,
                updatedAt: localLot.updatedAt || new Date().toISOString()
              };
            }

            return remoteLot;
          });

          // Append any remote lots not present locally
          const localIdSet = new Set(prevLocal.map(l => String(l.id)));
          list.forEach(rLot => {
            if (rLot && rLot.id && !localIdSet.has(String(rLot.id))) {
              merged.push(rLot);
            }
          });

          merged.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));

          if (needLocalResync) {
            // Re-enable sync so synchronizer pushes the kept local changes to Firestore
            isRemoteInventoryUpdateRef.current = false;
          }

          return merged;
        });

        if (firebaseConfig) {
          localStorage.setItem('wms_synced_project_id', firebaseConfig.projectId);
        }
      } else if (isSynced) {
        isRemoteInventoryUpdateRef.current = true;
        setInventory([]);
      }
    }, (error) => {
      console.error("Error listening to inventory:", error);
      if (error && (error.code === 'permission-denied' || String(error.message).includes('insufficient permissions'))) {
        setIsAccessDenied(true);
      }
    });

    return () => unsubscribe();
  }, [db, firebaseConfig]);

  // 4b. Real-time synchronisation for Agreements
  useEffect(() => {
    if (!db) return;

    const agreementsRef = collection(db, 'agreements');
    const unsubscribe = onSnapshot(agreementsRef, { includeMetadataChanges: true }, (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        const now = new Date();
        setLastCloudSync(now);
        try { localStorage.setItem('wms_last_cloud_sync', now.toISOString()); } catch { /* ignore storage quota */ }
      }
      const list = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.id) {
          list.push(data);
        }
      });
      
      const isSynced = firebaseConfig && localStorage.getItem('wms_synced_project_id') === firebaseConfig.projectId;

      if (list.length > 0) {
        isRemoteAgreementsUpdateRef.current = true;
        setAgreements(list);
        if (firebaseConfig) {
          localStorage.setItem('wms_synced_project_id', firebaseConfig.projectId);
        }
      } else if (isSynced) {
        isRemoteAgreementsUpdateRef.current = true;
        setAgreements([]);
      }
    }, (error) => {
      console.error("Error listening to agreements:", error);
      if (error && (error.code === 'permission-denied' || String(error.message).includes('insufficient permissions'))) {
        setIsAccessDenied(true);
      }
    });

    return () => unsubscribe();
  }, [db, firebaseConfig]);

  // 4bb. Real-time synchronisation for Claims
  useEffect(() => {
    if (!db) return;

    const claimsRef = collection(db, 'claims');
    const unsubscribe = onSnapshot(claimsRef, { includeMetadataChanges: true }, (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        const now = new Date();
        setLastCloudSync(now);
        try { localStorage.setItem('wms_last_cloud_sync', now.toISOString()); } catch { /* ignore storage quota */ }
      }
      const list = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.id) {
          list.push(data);
        }
      });
      
      const isSynced = firebaseConfig && localStorage.getItem('wms_synced_project_id') === firebaseConfig.projectId;

      if (list.length > 0) {
        // Normalize images structure for backward compatibility
        const normalized = list.map(c => {
          const normalizedImages = {};
          const steps = ['found', 'claim', 'returned'];
          steps.forEach(step => {
            if (c.images && c.images[step]) {
              normalizedImages[step] = Array.isArray(c.images[step]) 
                ? c.images[step] 
                : [c.images[step]];
            } else {
              normalizedImages[step] = [];
            }
          });
          return { ...c, images: normalizedImages };
        });

        isRemoteClaimsUpdateRef.current = true;
        setClaims(normalized);
        if (firebaseConfig) {
          localStorage.setItem('wms_synced_project_id', firebaseConfig.projectId);
        }
      } else if (isSynced) {
        isRemoteClaimsUpdateRef.current = true;
        setClaims([]);
      }
    }, (error) => {
      console.error("Error listening to claims:", error);
      if (error && (error.code === 'permission-denied' || String(error.message).includes('insufficient permissions'))) {
        setIsAccessDenied(true);
      }
    });

    return () => unsubscribe();
  }, [db, firebaseConfig]);

  // 4c. Set project as synced automatically if local storage is already empty on boot
  useEffect(() => {
    if (db && firebaseConfig && firebaseConfig.projectId) {
      const isLocalEmpty = inventory.length === 0 && agreements.length === 0;
      if (isLocalEmpty) {
        localStorage.setItem('wms_synced_project_id', firebaseConfig.projectId);
      }
    }
  }, [db, firebaseConfig, inventory.length, agreements.length]);

  // Startup: Load cache from IndexedDB and migrate/clean bulky datasets from LocalStorage
  useEffect(() => {
    let active = true;

    // 1. One-time migration: If LocalStorage has old large items, transfer to IndexedDB and remove them
    try {
      const oldInv = localStorage.getItem('wms_inventory');
      const oldAg = localStorage.getItem('wms_agreements');
      const oldClaims = localStorage.getItem('wms_claims');
      const oldItems = localStorage.getItem('wms_items');

      if (oldInv) {
        try { idbSet('wms_inventory', JSON.parse(oldInv)); } catch { /* ignore corrupt */ }
        localStorage.removeItem('wms_inventory');
      }
      if (oldAg) {
        try { idbSet('wms_agreements', JSON.parse(oldAg)); } catch { /* ignore corrupt */ }
        localStorage.removeItem('wms_agreements');
      }
      if (oldClaims) {
        try { idbSet('wms_claims', JSON.parse(oldClaims)); } catch { /* ignore corrupt */ }
        localStorage.removeItem('wms_claims');
      }
      if (oldItems) {
        try { idbSet('wms_items', JSON.parse(oldItems)); } catch { /* ignore corrupt */ }
        localStorage.removeItem('wms_items');
      }
    } catch (e) {
      console.warn("LocalStorage migration warning:", e);
    }

    // 2. Load from IndexedDB if in-memory state is empty (e.g. before Firebase syncs or when offline)
    const loadIdbCache = async () => {
      try {
        const [cachedInv, cachedItems, cachedAg, cachedClaims] = await Promise.all([
          idbGet('wms_inventory'),
          idbGet('wms_items'),
          idbGet('wms_agreements'),
          idbGet('wms_claims')
        ]);
        if (!active) return;
        if (Array.isArray(cachedInv) && cachedInv.length > 0) {
          isRemoteInventoryUpdateRef.current = true;
          prevInventoryRef.current = cachedInv;
          setInventory(prev => prev.length === 0 ? cachedInv : prev);
        }
        if (Array.isArray(cachedItems) && cachedItems.length > 0) {
          isRemoteItemsUpdateRef.current = true;
          prevItemsRef.current = cachedItems;
          setItems(prev => prev.length === 0 ? cachedItems : prev);
        }
        if (Array.isArray(cachedAg) && cachedAg.length > 0) {
          isRemoteAgreementsUpdateRef.current = true;
          prevAgreementsRef.current = cachedAg;
          setAgreements(prev => prev.length === 0 ? cachedAg : prev);
        }
        if (Array.isArray(cachedClaims) && cachedClaims.length > 0) {
          isRemoteClaimsUpdateRef.current = true;
          prevClaimsRef.current = cachedClaims;
          setClaims(prev => prev.length === 0 ? cachedClaims : prev);
        }
      } catch (err) {
        console.warn("Error reading IndexedDB cache:", err);
      }
    };
    loadIdbCache();

    return () => {
      active = false;
    };
  }, []);

  // Save data to IndexedDB as high-capacity persistent cache (no 5MB LocalStorage limit!)
  useEffect(() => {
    idbSet('wms_inventory', inventory);
  }, [inventory]);

  useEffect(() => {
    idbSet('wms_items', items);
  }, [items]);

  useEffect(() => {
    idbSet('wms_agreements', agreements);
  }, [agreements]);

  useEffect(() => {
    idbSet('wms_claims', claims);
  }, [claims]);



  // 5. Asynchronous Firestore synchronizers using writeBatch and echo-prevention flags
  // 5a. Items synchronizer
  useEffect(() => {
    if (!db) return;
    if (isRemoteItemsUpdateRef.current) {
      isRemoteItemsUpdateRef.current = false;
      prevItemsRef.current = items;
      return;
    }

    const prev = prevItemsRef.current || [];
    const next = items || [];

    const prevMap = new Map();
    prev.forEach(p => {
      if (p && p.name && p.name.trim()) prevMap.set(p.name, p);
    });
    const nextNames = new Set();

    const changedItems = [];
    next.forEach(item => {
      if (item && item.name && item.name.trim()) {
        nextNames.add(item.name);
        const prevItem = prevMap.get(item.name);
        if (prevItem === item) return;
        let hasChanged = !prevItem;
        if (prevItem) {
          try {
            hasChanged = JSON.stringify(prevItem) !== JSON.stringify(item);
          } catch {
            hasChanged = true;
          }
        }
        if (hasChanged) {
          changedItems.push(item);
        }
      }
    });

    const deletedItems = [];
    prev.forEach(prevItem => {
      if (prevItem && prevItem.name && prevItem.name.trim() && !nextNames.has(prevItem.name)) {
        deletedItems.push(prevItem);
      }
    });

    prevItemsRef.current = items;

    if (changedItems.length === 0 && deletedItems.length === 0) return;

    const syncItemsBatch = async () => {
      let failed = false;
      setSyncCount(c => c + 1);
      try {
        const allOps = [
          ...changedItems.map(item => ({ type: 'set', id: encodeURIComponent(item.name.trim()), data: sanitizeForFirestore(item) })),
          ...deletedItems.map(item => ({ type: 'delete', id: encodeURIComponent(item.name.trim()) }))
        ];
        const BATCH_SIZE = 400;
        for (let i = 0; i < allOps.length; i += BATCH_SIZE) {
          const chunk = allOps.slice(i, i + BATCH_SIZE);
          const batch = writeBatch(db);
          chunk.forEach(op => {
            const docRef = doc(db, 'items', op.id);
            if (op.type === 'set') {
              batch.set(docRef, op.data);
            } else {
              batch.delete(docRef);
            }
          });
          await batch.commit();
        }

        // Background catalog sync (best-effort)
        setDoc(doc(db, 'system_catalog', 'items_registry'), {
          items: sanitizeForFirestore(next),
          updatedAt: new Date().toISOString()
        }).catch(() => {});
      } catch (err) {
        failed = true;
        console.error("Error batch syncing items to Firestore:", err);
      } finally {
        finishSync(failed);
      }
    };

    syncItemsBatch();
  }, [items, db, finishSync]);

  // 5b. Inventory synchronizer
  useEffect(() => {
    if (!db) return;
    if (isRemoteInventoryUpdateRef.current) {
      isRemoteInventoryUpdateRef.current = false;
      prevInventoryRef.current = inventory;
      return;
    }

    const prev = prevInventoryRef.current || [];
    const next = inventory || [];

    const prevMap = new Map();
    prev.forEach(p => {
      if (p && p.id) prevMap.set(String(p.id), p);
    });
    const nextIds = new Set();

    const changedLots = [];
    next.forEach(item => {
      if (item && item.id) {
        const idStr = String(item.id);
        nextIds.add(idStr);
        const prevItem = prevMap.get(idStr);
        if (prevItem === item) return;
        let hasChanged = !prevItem;
        if (prevItem) {
          try {
            hasChanged = JSON.stringify(prevItem) !== JSON.stringify(item);
          } catch {
            hasChanged = true;
          }
        }
        if (hasChanged) {
          changedLots.push(item);
        }
      }
    });

    const deletedLots = [];
    prev.forEach(prevItem => {
      if (prevItem && prevItem.id && !nextIds.has(String(prevItem.id))) {
        deletedLots.push(prevItem);
      }
    });

    prevInventoryRef.current = inventory;

    if (changedLots.length === 0 && deletedLots.length === 0) return;

    const syncInventoryBatch = async () => {
      let failed = false;
      setSyncCount(c => c + 1);
      try {
        const allOps = [
          ...changedLots.map(item => ({ type: 'set', id: String(item.id), data: sanitizeForFirestore(item) })),
          ...deletedLots.map(item => ({ type: 'delete', id: String(item.id) }))
        ];
        const BATCH_SIZE = 400;
        for (let i = 0; i < allOps.length; i += BATCH_SIZE) {
          const chunk = allOps.slice(i, i + BATCH_SIZE);
          const batch = writeBatch(db);
          chunk.forEach(op => {
            const docRef = doc(db, 'inventory', op.id);
            if (op.type === 'set') {
              batch.set(docRef, op.data);
            } else {
              batch.delete(docRef);
            }
          });
          await batch.commit();
        }

// Background bucket sync removed to eliminate quota burning
      } catch (err) {
        failed = true;
        console.error("Error batch syncing inventory to Firestore:", err);
      } finally {
        finishSync(failed);
      }
    };

    syncInventoryBatch();
  }, [inventory, db, finishSync]);

  // 5c. Agreements synchronizer
  useEffect(() => {
    if (!db) return;
    if (isRemoteAgreementsUpdateRef.current) {
      isRemoteAgreementsUpdateRef.current = false;
      prevAgreementsRef.current = agreements;
      return;
    }

    const prev = prevAgreementsRef.current || [];
    const next = agreements || [];

    const prevMap = new Map();
    prev.forEach(p => {
      if (p && p.id) prevMap.set(String(p.id), p);
    });
    const nextIds = new Set();

    const changedAgreements = [];
    next.forEach(agreement => {
      if (agreement && agreement.id) {
        const idStr = String(agreement.id);
        nextIds.add(idStr);
        const prevAgreement = prevMap.get(idStr);
        if (prevAgreement === agreement) return;
        let hasChanged = !prevAgreement;
        if (prevAgreement) {
          try {
            hasChanged = JSON.stringify(prevAgreement) !== JSON.stringify(agreement);
          } catch {
            hasChanged = true;
          }
        }
        if (hasChanged) {
          changedAgreements.push(agreement);
        }
      }
    });

    const deletedAgreements = [];
    prev.forEach(prevAgreement => {
      if (prevAgreement && prevAgreement.id && !nextIds.has(String(prevAgreement.id))) {
        deletedAgreements.push(prevAgreement);
      }
    });

    prevAgreementsRef.current = agreements;

    if (changedAgreements.length === 0 && deletedAgreements.length === 0) return;

    const syncAgreementsBatch = async () => {
      let failed = false;
      setSyncCount(c => c + 1);
      try {
        const allOps = [
          ...changedAgreements.map(ag => ({ type: 'set', id: String(ag.id), data: ag })),
          ...deletedAgreements.map(ag => ({ type: 'delete', id: String(ag.id) }))
        ];
        const BATCH_SIZE = 400;
        for (let i = 0; i < allOps.length; i += BATCH_SIZE) {
          const chunk = allOps.slice(i, i + BATCH_SIZE);
          const batch = writeBatch(db);
          chunk.forEach(op => {
            const docRef = doc(db, 'agreements', op.id);
            if (op.type === 'set') {
              batch.set(docRef, op.data);
            } else {
              batch.delete(docRef);
            }
          });
          await batch.commit();
        }
      } catch (err) {
        failed = true;
        console.error("Error syncing agreements:", err);
        if (err.code === 'resource-exhausted' || err.message?.includes('too large') || err.message?.includes('exceeds')) {
          alert("⚠️ ไม่สามารถบันทึกไฟล์แนบลงคลาวด์ได้ เนื่องจากขนาดเอกสารรวมกันใหญ่เกินข้อจำกัด (1 MB) ของ Firestore\nแต่อุปกรณ์เครื่องนี้ยังจดจำข้อมูลของคุณไว้ชั่วคราวได้");
        }
      } finally {
        finishSync(failed);
      }
    };
    syncAgreementsBatch();
  }, [agreements, db, finishSync]);

  // 5d. Claims synchronizer
  useEffect(() => {
    if (!db) return;
    if (isRemoteClaimsUpdateRef.current) {
      isRemoteClaimsUpdateRef.current = false;
      prevClaimsRef.current = claims;
      return;
    }

    const prev = prevClaimsRef.current || [];
    const next = claims || [];

    const prevMap = new Map();
    prev.forEach(p => {
      if (p && p.id) prevMap.set(String(p.id), p);
    });
    const nextIds = new Set();

    const changedClaims = [];
    next.forEach(claim => {
      if (claim && claim.id) {
        const idStr = String(claim.id);
        nextIds.add(idStr);
        const prevClaim = prevMap.get(idStr);
        if (prevClaim === claim) return;
        let hasChanged = !prevClaim;
        if (prevClaim) {
          try {
            hasChanged = JSON.stringify(prevClaim) !== JSON.stringify(claim);
          } catch {
            hasChanged = true;
          }
        }
        if (hasChanged) {
          changedClaims.push(claim);
        }
      }
    });

    const deletedClaims = [];
    prev.forEach(prevClaim => {
      if (prevClaim && prevClaim.id && !nextIds.has(String(prevClaim.id))) {
        deletedClaims.push(prevClaim);
      }
    });

    prevClaimsRef.current = claims;

    if (changedClaims.length === 0 && deletedClaims.length === 0) return;

    const syncClaimsBatch = async () => {
      let failed = false;
      setSyncCount(c => c + 1);
      try {
        const allOps = [
          ...changedClaims.map(c => ({ type: 'set', id: String(c.id), data: c })),
          ...deletedClaims.map(c => ({ type: 'delete', id: String(c.id) }))
        ];
        const BATCH_SIZE = 400;
        for (let i = 0; i < allOps.length; i += BATCH_SIZE) {
          const chunk = allOps.slice(i, i + BATCH_SIZE);
          const batch = writeBatch(db);
          chunk.forEach(op => {
            const docRef = doc(db, 'claims', op.id);
            if (op.type === 'set') {
              batch.set(docRef, op.data);
            } else {
              batch.delete(docRef);
            }
          });
          await batch.commit();
        }
      } catch (err) {
        failed = true;
        console.error("Error syncing claims:", err);
      } finally {
        finishSync(failed);
      }
    };
    syncClaimsBatch();
  }, [claims, db, finishSync]);

  // Pure React state interceptors without side effects (guarantees zero crashes)
  const updateItems = (newItemsOrFunc) => {
    setItems(prev => typeof newItemsOrFunc === 'function' ? newItemsOrFunc(prev) : newItemsOrFunc);
  };

  const updateInventory = (newInvOrFunc) => {
    setInventory(prev => typeof newInvOrFunc === 'function' ? newInvOrFunc(prev) : newInvOrFunc);
  };

  const updateAgreements = (newAgreementsOrFunc) => {
    setAgreements(prev => typeof newAgreementsOrFunc === 'function' ? newAgreementsOrFunc(prev) : newAgreementsOrFunc);
  };

  const updateClaims = (newClaimsOrFunc) => {
    setClaims(prev => typeof newClaimsOrFunc === 'function' ? newClaimsOrFunc(prev) : newClaimsOrFunc);
  };

  // 6. Migration and Sync Helpers for SettingsTab
  const [isMigrating, setIsMigrating] = useState(false);

  const handleMigrate = async () => {
    if (!db) return;
    setIsMigrating(true);
    try {
      // 1. Upload Items to primary collection 'items' and system_catalog
      for (const item of items) {
        if (item && item.name) {
          const safeId = encodeURIComponent(item.name.trim());
          await setDoc(doc(db, 'items', safeId), sanitizeForFirestore(item));
        }
      }
      await setDoc(doc(db, 'system_catalog', 'items_registry'), {
        items: sanitizeForFirestore(items),
        updatedAt: new Date().toISOString()
      }).catch(() => {});
      
      // 2. Upload Inventory to primary collection 'inventory' in batches of 400
      const BATCH_SIZE = 400;
      for (let i = 0; i < inventory.length; i += BATCH_SIZE) {
        const chunk = inventory.slice(i, i + BATCH_SIZE);
        const batch = writeBatch(db);
        chunk.forEach(lot => {
          if (lot && lot.id) {
            batch.set(doc(db, 'inventory', String(lot.id)), sanitizeForFirestore(lot));
          }
        });
        await batch.commit();
      }

// Background bucket sync removed to eliminate quota burning
      
      // Upload Agreements
      for (const ag of agreements) {
        await setDoc(doc(db, 'agreements', String(ag.id)), ag);
      }
      
      // Upload Claims
      for (const claim of claims) {
        if (claim && claim.id) {
          await setDoc(doc(db, 'claims', String(claim.id)), claim);
        }
      }
      
      if (firebaseConfig && firebaseConfig.projectId) {
        localStorage.setItem('wms_synced_project_id', firebaseConfig.projectId);
      }
      alert("ย้ายข้อมูลขึ้นฐานข้อมูลคลาวด์สำเร็จเรียบร้อยแล้ว ทุกเครื่องจะเห็นข้อมูลใหม่นี้ทันที!");
    } catch (error) {
      console.error("Migration failed:", error);
      alert("การย้ายข้อมูลล้มเหลว: " + error.message);
    } finally {
      setIsMigrating(false);
    }
  };

  const getSyncStats = () => {
    return {
      localItems: items.length,
      localInventory: inventory.length,
      localClaims: claims.length,
      localAgreements: agreements.length
    };
  };

  const handleBackup = () => {
    try {
      const backupData = {
        items,
        inventory,
        agreements,
        claims,
        backupVersion: "1.0",
        createdAt: new Date().toISOString()
      };

      const dataStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([dataStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateStr = new Date().toISOString().split('T')[0];
      link.href = url;
      link.download = `nbc_stock_backup_${dateStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Backup failed:", error);
      alert("การสำรองข้อมูลล้มเหลว: " + error.message);
    }
  };

  const handleRestore = async (backupData) => {
    if (!backupData || !Array.isArray(backupData.items) || !Array.isArray(backupData.inventory) || !Array.isArray(backupData.agreements)) {
      alert("ไฟล์สำรองข้อมูลไม่ถูกต้อง กรุณาตรวจสอบรูปแบบไฟล์");
      return;
    }

    if (window.confirm("⚠️ คำเตือนการกู้คืนข้อมูล ⚠️\nการกู้คืนข้อมูลจะทำการเขียนทับข้อมูลสินค้า สต็อกสินค้า สัญญา และการเคลม NCP ทั้งหมดปัจจุบันด้วยข้อมูลจากไฟล์สำรอง\n\nหากเชื่อมต่อกับระบบคลาวด์ ข้อมูลออนไลน์จะซิงค์เปลี่ยนตามทันที!\nคุณแน่ใจหรือไม่ที่จะกู้คืนข้อมูล?")) {
      try {
        // Update local React states
        updateItems(backupData.items);
        updateInventory(backupData.inventory);
        updateAgreements(backupData.agreements);
        const restoredClaims = backupData.claims || [];
        updateClaims(restoredClaims);

        // If cloud database is connected, synchronize claims
        if (db && restoredClaims.length > 0) {
          for (const claim of restoredClaims) {
            await setDoc(doc(db, 'claims', String(claim.id)), claim);
          }
        }

        if (firebaseConfig && firebaseConfig.projectId) {
          localStorage.setItem('wms_synced_project_id', firebaseConfig.projectId);
        }
        alert("กู้คืนฐานข้อมูลและซิงค์ระบบคลาวด์เรียบร้อยแล้ว!");
      } catch (error) {
        console.error("Restore failed:", error);
        alert("การกู้คืนข้อมูลล้มเหลว: " + error.message);
      }
    }
  };

  const handleResetDatabase = async () => {
    const warningMessage = 
      "⚠️ คำเตือน: คุณกำลังจะทำการล้างข้อมูลระบบทั้งหมด! ⚠️\n\n" +
      "การรีเซ็ตนี้จะลบข้อมูลต่อไปนี้ทั้งหมดอย่างถาวร:\n" +
      "1. ทะเบียนพัสดุ (จะถูกรีเซ็ตกลับเป็นค่าเริ่มต้น)\n" +
      "2. รายการพัสดุในคลังทั้งหมด\n" +
      "3. ประวัติการรับเข้าและการตัดจ่ายทั้งหมด\n" +
      "4. สัญญาจัดซื้อ (Mod 5) ทั้งหมด\n" +
      "5. รายการเคลมสินค้า NCP (Mod 4) ทั้งหมด\n\n" +
      "*** ข้อมูลในฐานข้อมูลคลาวด์ (หากมีการเชื่อมต่อ) จะถูกลบถาวรทันที! ***\n\n" +
      "แนะนำให้คุณทำการสำรองข้อมูล (Download Backup) ไว้ก่อนดำเนินการต่อเพื่อความปลอดภัย\n\n" +
      "คุณยืนยันที่จะทำการล้างข้อมูลทั้งหมดและเริ่มใหม่ใช่หรือไม่?";

    if (window.confirm(warningMessage)) {
      if (window.confirm("🚨 ยืนยันอีกครั้ง: คุณแน่ใจจริงๆ ใช่หรือไม่? ข้อมูลทั้งหมดที่ทำมาจะหายหมดแบบถาวรและไม่สามารถกู้คืนได้ (ยกเว้นมีไฟล์สำรอง) 🚨")) {
        try {
          if (db) {
            // Delete items catalog & legacy items
            await deleteDoc(doc(db, 'system_catalog', 'items_registry')).catch(() => {});
            const itemsSnap = await getDocs(collection(db, 'items')).catch(() => null);
            if (itemsSnap) {
              for (const docSnap of itemsSnap.docs) {
                await deleteDoc(doc(db, 'items', docSnap.id)).catch(err => console.error("Error deleting item:", err));
              }
            }

            // Delete inventory buckets & legacy inventory
            const bucketBatch = writeBatch(db);
            for (let i = 0; i < NUM_BUCKETS; i++) {
              bucketBatch.delete(doc(db, 'inventory_buckets', `bucket_${i}`));
            }
            await bucketBatch.commit().catch(() => {});

            const invSnap = await getDocs(collection(db, 'inventory')).catch(() => null);
            if (invSnap) {
              for (const docSnap of invSnap.docs) {
                await deleteDoc(doc(db, 'inventory', docSnap.id)).catch(err => console.error("Error deleting inventory:", err));
              }
            }

            // Delete all agreements from Firestore
            const agSnap = await getDocs(collection(db, 'agreements')).catch(() => null);
            if (agSnap) {
              for (const docSnap of agSnap.docs) {
                await deleteDoc(doc(db, 'agreements', docSnap.id)).catch(err => console.error("Error deleting agreement:", err));
              }
            }

            // Delete all claims from Firestore
            const claimsSnap = await getDocs(collection(db, 'claims')).catch(() => null);
            if (claimsSnap) {
              for (const docSnap of claimsSnap.docs) {
                await deleteDoc(doc(db, 'claims', docSnap.id)).catch(err => console.error("Error deleting claim:", err));
              }
            }
          }

          setItems(INITIAL_ITEMS);
          setInventory([]);
          setAgreements([]);
          setClaims([]);

          await Promise.all([
            idbDel('wms_inventory'),
            idbDel('wms_items'),
            idbDel('wms_agreements'),
            idbDel('wms_claims')
          ]);
          localStorage.removeItem('wms_inventory');
          localStorage.removeItem('wms_items');
          localStorage.removeItem('wms_agreements');
          localStorage.removeItem('wms_claims');

          if (firebaseConfig && firebaseConfig.projectId) {
            localStorage.setItem('wms_synced_project_id', firebaseConfig.projectId);
          }
          alert("🎉 รีเซ็ตโปรแกรมและล้างฐานข้อมูลระบบสำเร็จเรียบร้อยแล้ว!");
        } catch (error) {
          console.error("Database reset failed:", error);
          alert("เกิดข้อผิดพลาดในการล้างฐานข้อมูล: " + error.message);
        }
      }
    }
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard inventory={inventory} items={items} claims={claims} agreements={agreements} setActiveTab={setActiveTab} />;
      case 'items':
        return <ProductRegistry items={items} setItems={updateItems} isAdmin={isAdmin} currentUser={currentUser} />;
      case 'inventory':
        return (
          <Inventory 
            inventory={inventory} 
            setInventory={updateInventory} 
            items={items} 
            agreements={agreements} 
            isSyncing={isSyncing} 
            isAdmin={isAdmin} 
            currentUser={currentUser}
            isDataFromCache={isDataFromCache}
            lastCloudSync={lastCloudSync}
            isRefreshing={isRefreshing}
            refreshCloudData={refreshCloudData}
          />
        );
      case 'inbound':
        return <Inbound setInventory={updateInventory} items={items} inventory={inventory} agreements={agreements} isSyncing={isSyncing} currentUser={currentUser} />;
      case 'withdrawal':
        return <Withdrawal inventory={inventory} setInventory={updateInventory} items={items} agreements={agreements} isSyncing={isSyncing} currentUser={currentUser} />;
      case 'analytics':
        return <Analytics inventory={inventory} items={items} agreements={agreements} claims={claims} />;
      case 'ncp':
        return <NCP inventory={inventory} items={items} claims={claims} setClaims={updateClaims} currentUser={currentUser} />;
      case 'agreements':
        return (
          <Agreements 
            agreements={agreements} 
            setAgreements={updateAgreements} 
            inventory={inventory} 
            setInventory={updateInventory} 
            items={items} 
            isSyncing={isSyncing} 
            isAdmin={isAdmin} 
            currentUser={currentUser}
            isDataFromCache={isDataFromCache}
            lastCloudSync={lastCloudSync}
            isRefreshing={isRefreshing}
            refreshCloudData={refreshCloudData}
          />
        );
      case 'labels':
        return <StatusLabels inventory={inventory} />;
      case 'users':
        return <UserManagement db={db} currentUser={currentUser} isAdmin={isAdmin} />;
      case 'settings':
        return (
          <SettingsTab 
            config={firebaseConfig} 
            currentUser={currentUser}
            isAdmin={isAdmin}
            onSaveConfig={(newConfig) => {
              localStorage.setItem('wms_firebase_config', JSON.stringify(newConfig));
              setFirebaseConfig(newConfig);
              alert("บันทึกการตั้งค่าและเชื่อมต่อ Firebase สำเร็จ!");
            }}
            onDisconnect={() => {
              if (window.confirm("คุณต้องการตัดการเชื่อมต่อคลาวด์และกลับมาใช้งานแบบในเครื่อง (Local) ใช่หรือไม่?")) {
                localStorage.removeItem('wms_firebase_config');
                setFirebaseConfig(null);
              }
            }}
            onMigrate={handleMigrate}
            syncStats={getSyncStats()}
            isMigrating={isMigrating}
            onBackup={handleBackup}
            onRestore={handleRestore}
            onReset={handleResetDatabase}
          />
        );
      default:
        return <Dashboard inventory={inventory} items={items} claims={claims} agreements={agreements} setActiveTab={setActiveTab} />;
    }
  };

  return (
    <div className="app-container">
      {/* Login Modal Gate when Firebase is active and user is not logged in */}
      <LoginModal 
        isOpen={Boolean(firebaseConfig && !currentUser && authInitialized)}
        onLoginSuccess={(user) => setCurrentUser(user)}
        onOpenSettings={() => setActiveTab('settings')}
        isFirebaseConfigured={Boolean(firebaseConfig && firebaseConfig.projectId)}
      />

      {/* Access Denied / Pending Approval Screen */}
      {isAccessDenied && currentUser && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          backdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 99999,
          padding: '1.5rem'
        }}>
          <div className="glass card fade-in" style={{
            maxWidth: '460px',
            width: '100%',
            padding: '2.5rem 2rem',
            textAlign: 'center',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
            borderRadius: '16px'
          }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'rgba(245, 158, 11, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem auto'
            }}>
              <ShieldAlert size={34} color="#f59e0b" />
            </div>

            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: 'var(--text-primary)' }}>
              {currentUserProfile?.status === 'blocked' ? "บัญชีนี้ถูกระงับสิทธิ์การใช้งาน" : "รอการอนุมัติสิทธิ์เข้าใช้งาน"}
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', margin: '0 0 1.25rem 0', lineHeight: 1.5 }}>
              {currentUserProfile?.status === 'blocked' 
                ? "ผู้ดูแลระบบได้ระงับสิทธิ์การเข้าถึงคลังพัสดุสำหรับบัญชีนี้ กรุณาติดต่อผู้ดูแลระบบเพื่อขอปลดระงับสิทธิ์"
                : "ระบบได้ส่งคำขอไปยังผู้ดูแลระบบ (Admin) แล้ว เมื่อแอดมินกดอนุมัติสิทธิ์ หน้าจอของคุณจะเปิดให้ใช้งานทันทีแบบ Real-time"}
            </p>

            <div style={{
              background: 'rgba(0, 0, 0, 0.35)',
              border: '1px solid var(--glass-border)',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              marginBottom: '1.25rem',
              fontSize: '0.82rem',
              color: 'var(--text-primary)',
              textAlign: 'left'
            }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '0.2rem' }}>บัญชี Google ของคุณ:</div>
              <div style={{ fontWeight: 700, fontFamily: 'monospace', color: '#38bdf8' }}>{currentUser.email}</div>
            </div>

            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 1.5rem 0', lineHeight: 1.4 }}>
              {currentUserProfile?.status === 'blocked' 
                ? "หากมีข้อสงสัย กรุณาติดต่อเจ้าหน้าที่ผู้ดูแลระบบของศูนย์บริการโลหิตแห่งชาติ"
                : "👉 คุณสามารถเปิดหน้านี้รอไว้ได้เลย เมื่อผู้ดูแลระบบกดปุ่มอนุมัติ หน้าจอจะโหลดข้อมูลเข้าสู่ระบบเองทันที"}
            </p>

            <button
              onClick={async () => {
                await logoutFirebase();
                setCurrentUser(null);
                setIsAccessDenied(false);
              }}
              className="btn btn-secondary"
              style={{ width: '100%', justifyContent: 'center' }}
            >
              สลับบัญชี / ออกจากระบบ
            </button>
          </div>
        </div>
      )}

      {/* Sync Toast Feedback Popup */}
      {syncToast.show && (
        <div
          style={{
            position: 'fixed',
            top: '1rem',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 100000,
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.6rem 1.25rem',
            borderRadius: '30px',
            fontSize: '0.85rem',
            fontWeight: 600,
            backdropFilter: 'blur(12px)',
            boxShadow: '0 8px 30px rgba(0, 0, 0, 0.45)',
            animation: 'fadeInDown 0.25s ease',
            maxWidth: '92vw',
            textAlign: 'center',
            background: syncToast.type === 'error' 
              ? 'rgba(127, 29, 29, 0.95)' 
              : syncToast.type === 'warning' 
                ? 'rgba(120, 53, 15, 0.95)' 
                : syncToast.type === 'info'
                  ? 'rgba(15, 23, 42, 0.95)'
                  : 'rgba(6, 78, 59, 0.95)',
            color: syncToast.type === 'error' 
              ? '#fca5a5' 
              : syncToast.type === 'warning' 
                ? '#fde68a' 
                : syncToast.type === 'info'
                  ? '#38bdf8'
                  : '#6ee7b7',
            border: `1px solid ${
              syncToast.type === 'error' 
                ? 'rgba(239, 68, 68, 0.45)' 
                : syncToast.type === 'warning' 
                  ? 'rgba(245, 158, 11, 0.45)' 
                  : syncToast.type === 'info'
                    ? 'rgba(56, 189, 248, 0.45)'
                    : 'rgba(52, 211, 153, 0.45)'
            }`
          }}
        >
          {syncToast.type === 'info' && <Loader2 size={16} className="spin" />}
          {syncToast.type === 'success' && <CheckCircle2 size={16} />}
          {syncToast.type === 'warning' && <AlertTriangle size={16} />}
          {syncToast.type === 'error' && <AlertOctagon size={16} />}
          <span>{syncToast.message}</span>
        </div>
      )}

      {/* Global Cloud Sync Status Indicator */}
      {syncState !== 'idle' && (
        <div 
          style={{
            position: 'fixed',
            top: '1rem',
            right: '1.5rem',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.55rem 1.1rem',
            borderRadius: '30px',
            fontSize: '0.84rem',
            fontWeight: 600,
            backdropFilter: 'blur(12px)',
            boxShadow: '0 4px 25px rgba(0, 0, 0, 0.45)',
            pointerEvents: 'none',
            transition: 'all 0.3s ease',
            background: syncState === 'syncing' 
              ? 'rgba(15, 23, 42, 0.94)' 
              : syncState === 'synced' 
                ? 'rgba(6, 78, 59, 0.94)' 
                : 'rgba(127, 29, 29, 0.94)',
            color: syncState === 'syncing' ? '#38bdf8' : syncState === 'synced' ? '#34d399' : '#f87171',
            border: `1px solid ${
              syncState === 'syncing' 
                ? 'rgba(56, 189, 248, 0.45)' 
                : syncState === 'synced' 
                  ? 'rgba(52, 211, 153, 0.45)' 
                  : 'rgba(248, 113, 113, 0.45)'
            }`
          }}
        >
          {syncState === 'syncing' && (
            <>
              <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
              <span>กำลังซิงค์ข้อมูลกับคลาวด์... (Loading)</span>
            </>
          )}
          {syncState === 'synced' && (
            <>
              <CheckCircle2 size={16} />
              <span>ซิงค์ข้อมูลขึ้นคลาวด์เรียบร้อย</span>
            </>
          )}
          {syncState === 'error' && (
            <>
              <AlertTriangle size={16} />
              <span>ซิงค์ข้อมูลขัดข้อง (กรุณาตรวจสอบเน็ต)</span>
            </>
          )}
        </div>
      )}
      {/* Mobile Sticky Quick Shortcut Header */}
      <header className="mobile-header glass">
        <button 
          className="menu-toggle-btn" 
          onClick={() => setIsMobileMenuOpen(true)}
          title="เปิดเมนูหลักทั้งหมด"
          style={{ flexShrink: 0 }}
        >
          <Menu size={22} />
        </button>

        <div className="quick-shortcuts-scroll" ref={shortcutScrollRef}>
          {QUICK_SHORTCUTS.map(sc => {
            const Icon = sc.icon;
            const isActive = activeTab === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                className={`quick-shortcut-btn ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(sc.id);
                  setIsMobileMenuOpen(false);
                }}
                title={sc.label}
              >
                <Icon size={14} />
                <span>{sc.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {firebaseConfig && (
          <button
            type="button"
            onClick={() => refreshCloudData(false)}
            disabled={isRefreshing}
            className="mobile-sync-btn"
            title={
              !isOnline 
                ? "ออฟไลน์ (ไม่มีอินเทอร์เน็ต)" 
                : isDataFromCache 
                  ? "กำลังแสดงข้อมูลแคชในเครื่อง (แตะเพื่อดึงข้อมูลคลาวด์ล่าสุด)" 
                  : `คลาวด์ล่าสุดแล้ว (ซิงค์: ${formatSyncTime(lastCloudSync)}) - แตะเพื่อรีเฟรช`
            }
            style={{
              color: !isOnline ? '#ef4444' : isDataFromCache ? '#fbbf24' : '#10b981',
              borderColor: !isOnline ? 'rgba(239, 68, 68, 0.4)' : isDataFromCache ? 'rgba(245, 158, 11, 0.4)' : 'rgba(16, 185, 129, 0.3)',
              background: isDataFromCache ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 255, 255, 0.04)'
            }}
          >
            {isRefreshing || isSyncing ? (
              <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
            ) : !isOnline ? (
              <WifiOff size={16} />
            ) : isDataFromCache ? (
              <AlertTriangle size={16} />
            ) : (
              <Cloud size={16} />
            )}
          </button>
        )}
      </header>

      {/* Mobile Cloud Sync Alert Banner */}
      {firebaseConfig && (isDataFromCache || !isOnline) && (
        <div className="mobile-sync-alert-banner" style={{
          background: !isOnline 
            ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.22), rgba(185, 28, 28, 0.18))' 
            : 'linear-gradient(135deg, rgba(245, 158, 11, 0.22), rgba(217, 119, 6, 0.18))',
          borderBottom: !isOnline ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid rgba(245, 158, 11, 0.45)',
          color: !isOnline ? '#fca5a5' : '#fde68a'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flex: 1, minWidth: 0 }}>
            {!isOnline ? (
              <WifiOff size={14} color="#ef4444" style={{ flexShrink: 0 }} />
            ) : (
              <Loader2 size={14} style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} color="#f59e0b" />
            )}
            <span style={{ lineHeight: 1.25, fontSize: '0.75rem' }}>
              {!isOnline 
                ? "ออฟไลน์: ไม่สามารถติดต่อคลาวด์ได้ (แสดงข้อมูลในเครื่อง)" 
                : "กำลังเชื่อมต่อคลาวด์... (ขณะนี้แสดงข้อมูลแคชในเครื่อง)"}
            </span>
          </div>
          {isOnline && (
            <button
              type="button"
              onClick={() => refreshCloudData(false)}
              disabled={isRefreshing}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.25rem 0.6rem',
                fontSize: '0.72rem',
                fontWeight: 600,
                borderRadius: '6px',
                border: '1px solid rgba(245, 158, 11, 0.5)',
                background: 'rgba(245, 158, 11, 0.25)',
                color: '#ffffff',
                cursor: isRefreshing ? 'not-allowed' : 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              <RefreshCw size={11} className={isRefreshing ? 'spin' : ''} />
              <span>{isRefreshing ? 'กำลังดึง...' : 'ดึงล่าสุด'}</span>
            </button>
          )}
        </div>
      )}

      {/* Backdrop overlay */}
      {isMobileMenuOpen && (
        <div className="sidebar-backdrop" onClick={() => setIsMobileMenuOpen(false)} />
      )}

      <aside className={`sidebar glass ${isMobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-header-mobile">
          <div className="logo" onClick={() => { setActiveTab('dashboard'); setIsMobileMenuOpen(false); }} style={{ cursor: 'pointer', marginBottom: 0 }}>
            <Package size={32} />
            <span>NBC STOCK</span>
          </div>
          <button className="sidebar-close-btn" onClick={() => setIsMobileMenuOpen(false)}>
            <X size={24} />
          </button>
        </div>

        <div className="logo logo-desktop" onClick={() => setActiveTab('dashboard')} style={{ cursor: 'pointer' }}>
          <Package size={32} />
          <span>NBC STOCK</span>
        </div>
        
        <nav className="nav-links">
          <NavItem 
            active={activeTab === 'dashboard'} 
            onClick={() => { setActiveTab('dashboard'); setIsMobileMenuOpen(false); }}
            icon={<LayoutDashboard size={20} />}
            label="Dashboard"
          />
          <NavItem 
            active={activeTab === 'items'} 
            onClick={() => { setActiveTab('items'); setIsMobileMenuOpen(false); }}
            icon={<Package size={20} />}
            label="ทะเบียนพัสดุ"
          />
          <NavItem 
            active={activeTab === 'inventory'} 
            onClick={() => { setActiveTab('inventory'); setIsMobileMenuOpen(false); }}
            icon={<History size={20} />}
            label="คลังพัสดุ"
          />
          <NavItem 
            active={activeTab === 'inbound'} 
            onClick={() => { setActiveTab('inbound'); setIsMobileMenuOpen(false); }}
            icon={<Plus size={20} />}
            label="รับเข้า"
          />
          <NavItem 
            active={activeTab === 'withdrawal'} 
            onClick={() => { setActiveTab('withdrawal'); setIsMobileMenuOpen(false); }}
            icon={<MinusCircle size={20} />}
            label="การตัดจ่าย"
          />
          <NavItem 
            active={activeTab === 'analytics'} 
            onClick={() => { setActiveTab('analytics'); setIsMobileMenuOpen(false); }}
            icon={<BarChart3 size={20} />}
            label="วิเคราะห์ Stock"
          />
          <NavItem 
            active={activeTab === 'ncp'} 
            onClick={() => { setActiveTab('ncp'); setIsMobileMenuOpen(false); }}
            icon={<AlertOctagon size={20} />}
            label="เคลมสินค้า NCP"
          />
          <NavItem 
            active={activeTab === 'agreements'} 
            onClick={() => { setActiveTab('agreements'); setIsMobileMenuOpen(false); }}
            icon={<ClipboardList size={20} />}
            label="สัญญาจัดซื้อ"
          />
          <NavItem 
            active={activeTab === 'labels'} 
            onClick={() => { setActiveTab('labels'); setIsMobileMenuOpen(false); }}
            icon={<Tag size={20} />}
            label="พิมพ์ป้ายสถานะ"
          />
          {isAdmin && (
            <NavItem 
              active={activeTab === 'users'} 
              onClick={() => { setActiveTab('users'); setIsMobileMenuOpen(false); }}
              icon={<Users size={20} />} 
              label={pendingUsersCount > 0 ? `จัดการผู้ใช้งาน (${pendingUsersCount})` : "จัดการผู้ใช้งาน"}
            />
          )}
        </nav>

        <div style={{ marginTop: 'auto', paddingTop: '1.5rem' }}>
          {/* User Profile & Logout Bar */}
          <UserProfileBar 
            currentUser={currentUser} 
            isAdmin={isAdmin} 
            onLogout={() => setCurrentUser(null)} 
          />

          {/* Cloud Sync Status Indicator in Sidebar */}
          {firebaseConfig && (
            <div 
              onClick={() => refreshCloudData(false)}
              title="คลิกเพื่อดึงข้อมูลสดล่าสุดจากคลาวด์ทันที"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.45rem',
                fontSize: '0.73rem',
                fontWeight: 600,
                padding: '0.45rem 0.8rem',
                borderRadius: '6px',
                margin: '0 0.8rem 0.75rem 0.8rem',
                background: !isOnline 
                  ? 'rgba(239, 68, 68, 0.12)' 
                  : isRefreshing || isSyncing 
                    ? 'rgba(56, 189, 248, 0.12)' 
                    : isDataFromCache 
                      ? 'rgba(245, 158, 11, 0.12)' 
                      : 'rgba(16, 185, 129, 0.08)',
                border: !isOnline 
                  ? '1px solid rgba(239, 68, 68, 0.35)' 
                  : isRefreshing || isSyncing 
                    ? '1px solid rgba(56, 189, 248, 0.35)' 
                    : isDataFromCache 
                      ? '1px solid rgba(245, 158, 11, 0.35)' 
                      : '1px solid rgba(16, 185, 129, 0.22)',
                color: !isOnline 
                  ? '#f87171' 
                  : isRefreshing || isSyncing 
                    ? '#38bdf8' 
                    : isDataFromCache 
                      ? '#fbbf24' 
                      : '#10b981',
                cursor: 'pointer',
                transition: 'all 0.3s'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                {isRefreshing || isSyncing ? (
                  <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                ) : !isOnline ? (
                  <WifiOff size={13} />
                ) : isDataFromCache ? (
                  <AlertTriangle size={13} />
                ) : (
                  <Cloud size={13} />
                )}
                <span>
                  {!isOnline 
                    ? 'ออฟไลน์' 
                    : isRefreshing || isSyncing 
                      ? 'กำลังซิงค์คลาวด์...' 
                      : isDataFromCache 
                        ? 'แคชในเครื่อง (กดดึงใหม่)' 
                        : `คลาวด์: ล่าสุด (${formatSyncTime(lastCloudSync)})`}
                </span>
              </div>
              <RefreshCw size={11} className={isRefreshing ? 'spin' : ''} style={{ opacity: 0.75 }} />
            </div>
          )}

          <NavItem 
            active={activeTab === 'settings'} 
            onClick={() => { setActiveTab('settings'); setIsMobileMenuOpen(false); }}
            icon={<Settings size={20} />} 
            label="ตั้งค่าแชร์คลาวด์" 
          />
        </div>
      </aside>

      <main className="main-content">
        <ErrorBoundary>
          <Suspense fallback={<TabLoadingFallback />}>
            {renderContent()}
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

function NavItem({ active, onClick, icon, label }) {
  return (
    <div className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </div>
  );
}

const formatThaiDate = (dateStr) => {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [yyyy, mm, dd] = parts;
  const thaiYear = parseInt(yyyy, 10) + 543;
  return `${dd}/${mm}/${thaiYear}`;
};

const Dashboard = ({ inventory, items, claims, agreements = [], setActiveTab }) => {
  // 1. Calculate Core Operational Stats
  const activeLots = useMemo(() => inventory.filter(i => !i.isCancelled), [inventory]);
  
  const totalPhysicalUnits = useMemo(() => {
    return activeLots.reduce((sum, l) => sum + Number(l.remainingQty || 0), 0);
  }, [activeLots]);

  const uniqueSkusCount = useMemo(() => {
    const fromItems = items ? items.map(i => i.name) : [];
    const fromInv = activeLots.map(l => l.itemName);
    return new Set([...fromItems, ...fromInv].filter(Boolean)).size;
  }, [items, activeLots]);

  const passLots = useMemo(() => activeLots.filter(i => i.qcStatus === 'Pass'), [activeLots]);
  const passTotalUnits = useMemo(() => passLots.reduce((sum, l) => sum + Number(l.remainingQty || 0), 0), [passLots]);

  const quarantineLots = useMemo(() => activeLots.filter(i => i.qcStatus === 'Quarantine'), [activeLots]);
  const pendingAcceptanceLots = useMemo(() => activeLots.filter(i => i.acceptanceStatus === 'Pending'), [activeLots]);

  const activeClaims = useMemo(() => (claims || []).filter(c => c.status !== 'Returned'), [claims]);
  const rejectLots = useMemo(() => activeLots.filter(i => i.qcStatus === 'Reject'), [activeLots]);

  // Today's Activity metrics
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const todayInboundCount = useMemo(() => {
    return activeLots.filter(l => l.date === todayStr || (l.createdAt && l.createdAt.startsWith(todayStr))).length;
  }, [activeLots, todayStr]);

  const todayWithdrawalCount = useMemo(() => {
    return activeLots.reduce((count, lot) => {
      const withs = (lot.withdrawals || []).filter(w => !w.isCancelled && (w.date === todayStr || (w.createdAt && w.createdAt.startsWith(todayStr))));
      return count + withs.length;
    }, 0);
  }, [activeLots, todayStr]);

  // 2. Upcoming Tentative Deliveries from Agreements
  const upcomingDeliveries = useMemo(() => {
    if (!agreements || agreements.length === 0) return [];
    
    const list = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Pre-index accepted deliveries by agreementId once (avoids O(n*m) scan)
    const deliveredByAgreement = new Map();
    inventory.forEach(lot => {
      if (lot && lot.agreementId && !lot.isCancelled && lot.acceptanceStatus === 'Accepted') {
        let map = deliveredByAgreement.get(lot.agreementId);
        if (!map) {
          map = {};
          deliveredByAgreement.set(lot.agreementId, map);
        }
        const item = lot.itemName || 'default';
        map[item] = (map[item] || 0) + Number(lot.quantity || 0);
      }
    });

    agreements.forEach(ag => {
      if (ag.status === 'Completed') return;
      const schedules = ag.tentativeSchedule || [];
      const deliveredMap = deliveredByAgreement.get(ag.id) || {};

      // Sort and accumulate tentative rounds
      const sortedRounds = [...schedules].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      const cumulativePlanned = {};

      sortedRounds.forEach((round, rIdx) => {
        const itemName = round.itemName || (ag.itemsList && ag.itemsList[0] ? ag.itemsList[0].itemName : (ag.itemName || ''));
        const plannedQty = Number(round.quantity || 0);
        const prevCumulative = cumulativePlanned[itemName] || 0;
        const currentCumulative = prevCumulative + plannedQty;
        cumulativePlanned[itemName] = currentCumulative;

        const totalAccepted = deliveredMap[itemName] || 0;
        let isDone = false;
        let isPartial = false;
        let fulfilledQty = 0;

        if (totalAccepted >= currentCumulative) {
          isDone = true;
          fulfilledQty = plannedQty;
        } else if (totalAccepted > prevCumulative) {
          isPartial = true;
          fulfilledQty = totalAccepted - prevCumulative;
        }

        if (!isDone) {
          let daysDiff = null;
          if (round.date) {
            const targetD = new Date(round.date + 'T00:00:00');
            daysDiff = Math.round((targetD - today) / (1000 * 60 * 60 * 24));
          }

          list.push({
            id: round.id || `${ag.id}-${rIdx}`,
            agreementId: ag.id,
            supplier: ag.supplier || '-',
            round: round.round || (rIdx + 1),
            date: round.date,
            itemName,
            quantity: plannedQty,
            unit: round.unit || 'ชิ้น',
            fulfilledQty,
            isPartial,
            daysDiff,
            remarks: round.remarks || ''
          });
        }
      });
    });

    // Sort by date ascending (overdue first, then soonest upcoming)
    return list.sort((a, b) => {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return a.date.localeCompare(b.date);
    }).slice(0, 5);
  }, [agreements, inventory]);

  // 3. Stock Status Alerts (Out of Stock & Low Stock Prediction)
  const alerts = useMemo(() => {
    const outOfStockList = [];
    const lowStockList = [];

    if (!items || items.length === 0) return { outOfStockList, lowStockList };

    // Group active lots by itemName once (avoids O(n*m) scan)
    const lotsByItemName = new Map();
    activeLots.forEach(l => {
      if (!l || !l.itemName) return;
      let group = lotsByItemName.get(l.itemName);
      if (!group) {
        group = [];
        lotsByItemName.set(l.itemName, group);
      }
      group.push(l);
    });

    items.forEach(item => {
      const itemLots = lotsByItemName.get(item.name) || [];
      const totalQty = itemLots.reduce((sum, l) => sum + Number(l.remainingQty || 0), 0);
      const withdrawals = itemLots.flatMap(l => (l.withdrawals || []).filter(w => !w.isCancelled));
      const totalWithdrawn = withdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0);

      if (totalQty === 0) {
        if (totalWithdrawn > 0) {
          outOfStockList.push({
            name: item.name,
            unit: item.unit || 'ชิ้น'
          });
        }
      } else {
        let daysRemaining = null;

        if (withdrawals.length > 0) {
          const dates = withdrawals.map(w => new Date(w.date).getTime()).filter(t => !isNaN(t));
          if (dates.length > 0) {
            const minDate = Math.min(...dates);
            const minDateObj = new Date(minDate);
            minDateObj.setHours(0, 0, 0, 0);

            const todayObj = new Date();
            todayObj.setHours(0, 0, 0, 0);

            const diffTime = todayObj.getTime() - minDateObj.getTime();
            const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
            const activeDays = Math.max(1, diffDays + 1);

            const dailyRate = totalWithdrawn / activeDays;
            if (dailyRate > 0) {
              daysRemaining = Math.ceil(totalQty / dailyRate);
            }
          }
        }

        if (daysRemaining !== null && daysRemaining <= 14) {
          lowStockList.push({
            name: item.name,
            qty: totalQty,
            unit: item.unit || 'ชิ้น',
            daysRemaining,
            reasonType: 'prediction'
          });
        } else if (daysRemaining === null && totalQty <= 200) {
          lowStockList.push({
            name: item.name,
            qty: totalQty,
            unit: item.unit || 'ชิ้น',
            daysRemaining: null,
            reasonType: 'lowQty'
          });
        }
      }
    });

    return { outOfStockList, lowStockList };
  }, [activeLots, items]);

  // 4. NCP Active Claims needing follow-up
  const ncpFollowUps = useMemo(() => {
    if (!claims || claims.length === 0) return [];
    return claims
      .filter(c => c.status !== 'Returned' && c.followUpDate)
      .sort((a, b) => new Date(a.followUpDate) - new Date(b.followUpDate))
      .slice(0, 5);
  }, [claims]);

  // 5. Recent Inbound Entries
  const recentEntries = useMemo(() => {
    return [...activeLots]
      .sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date))
      .slice(0, 5);
  }, [activeLots]);

  // 6. Top 5 Fast-Moving Items (Most Withdrawn in last 30 days)
  const topFastMovingItems = useMemo(() => {
    const usageMap = {};
    activeLots.forEach(lot => {
      (lot.withdrawals || []).forEach(w => {
        if (!w.isCancelled) {
          const item = lot.itemName || 'Unknown';
          const unit = lot.unit || 'ชิ้น';
          if (!usageMap[item]) {
            usageMap[item] = { name: item, unit, totalAmount: 0, count: 0 };
          }
          usageMap[item].totalAmount += Number(w.amount || 0);
          usageMap[item].count += 1;
        }
      });
    });

    const list = Object.values(usageMap).sort((a, b) => b.totalAmount - a.totalAmount);
    const maxAmount = list.length > 0 ? list[0].totalAmount : 1;

    return list.slice(0, 5).map((item, idx) => ({
      ...item,
      rank: idx + 1,
      percentage: Math.min(100, Math.round((item.totalAmount / maxAmount) * 100))
    }));
  }, [activeLots]);

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      {/* Top Header & Quick Action Bar */}
      <div className="glass card" style={{ padding: '1.25rem 1.5rem', background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.08), rgba(15, 23, 42, 0.6))' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.1rem' }}>
          <div>
            <h1 className="page-title" style={{ margin: 0, fontSize: '1.6rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <LayoutDashboard size={26} color="var(--accent-secondary)" /> Dashboard
            </h1>
            <p className="page-subtitle" style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem' }}>
              ศูนย์กลางควบคุมคลังสินค้า ตรวจสอบความเคลื่อนไหว และการแจ้งเตือนแบบเรียลไทม์
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'rgba(255,255,255,0.05)', padding: '0.35rem 0.75rem', borderRadius: '20px', border: '1px solid var(--glass-border)' }}>
              📥 วันนี้รับเข้า: <strong style={{ color: todayInboundCount > 0 ? '#10b981' : 'var(--text-primary)' }}>{todayInboundCount}</strong> รายการ
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'rgba(255,255,255,0.05)', padding: '0.35rem 0.75rem', borderRadius: '20px', border: '1px solid var(--glass-border)' }}>
              📤 วันนี้เบิกจ่าย: <strong style={{ color: todayWithdrawalCount > 0 ? 'var(--accent-secondary)' : 'var(--text-primary)' }}>{todayWithdrawalCount}</strong> รายการ
            </span>
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', paddingTop: '0.9rem', borderTop: '1px solid var(--glass-border)' }}>
          <button 
            type="button"
            className="btn btn-primary" 
            onClick={() => setActiveTab('inbound')}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--accent-secondary)' }}
          >
            <Plus size={15} /> บันทึกรับเข้าพัสดุ
          </button>
          <button 
            type="button"
            className="btn btn-secondary" 
            onClick={() => setActiveTab('withdrawal')}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-primary)' }}
          >
            <MinusCircle size={15} color="var(--accent-color)" /> บันทึกเบิกจ่าย
          </button>
          <button 
            type="button"
            className="btn btn-secondary" 
            onClick={() => setActiveTab('agreements')}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Calendar size={15} color="#06b6d4" /> สัญญา & แผนส่งมอบ
          </button>
          <button 
            type="button"
            className="btn btn-secondary" 
            onClick={() => setActiveTab('ncp')}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <ShieldAlert size={15} color="#ef4444" /> บันทึกเคลม NCP
          </button>
          <button 
            type="button"
            className="btn btn-secondary" 
            onClick={() => setActiveTab('inventory')}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Package size={15} color="#10b981" /> ตรวจเช็กสต็อก
          </button>
        </div>
      </div>
      
      {/* 4 Enhanced KPI Stat Cards */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        
        {/* Card 1: Total SKUs & Units */}
        <div 
          className="stat-card glass" 
          onClick={() => setActiveTab('inventory')}
          style={{ borderTop: '4px solid var(--accent-secondary)', cursor: 'pointer', transition: 'transform 0.15s ease' }}
          title="คลิกเพื่อดูรายการสินค้าในคลังทั้งหมด"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="stat-label">สินค้าคงคลังทั้งหมด</div>
            <Package size={18} color="var(--accent-secondary)" />
          </div>
          <div className="stat-value" style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
            {uniqueSkusCount} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-secondary)' }}>ชนิดสินค้า</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
            ยอดคงเหลือรวม: <strong style={{ color: 'var(--text-primary)' }}>{totalPhysicalUnits.toLocaleString()}</strong> ชิ้น ({activeLots.length} Lots)
          </div>
        </div>

        {/* Card 2: Pass QC */}
        <div 
          className="stat-card glass" 
          onClick={() => setActiveTab('inventory')}
          style={{ borderTop: '4px solid var(--success)', cursor: 'pointer', transition: 'transform 0.15s ease' }}
          title="คลิกเพื่อดูรายการที่พร้อมใช้งาน"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="stat-label">พร้อมใช้งาน (Pass QC)</div>
            <CheckCircle2 size={18} color="var(--success)" />
          </div>
          <div className="stat-value" style={{ color: '#10b981', display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
            {passLots.length} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Lots</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
            จำนวนที่พร้อมเบิก: <strong style={{ color: '#10b981' }}>{passTotalUnits.toLocaleString()}</strong> ชิ้น
          </div>
        </div>

        {/* Card 3: Quarantine & Pending Acceptance */}
        <div 
          className="stat-card glass" 
          onClick={() => setActiveTab('inbound')}
          style={{ borderTop: '4px solid var(--quarantine)', cursor: 'pointer', transition: 'transform 0.15s ease' }}
          title="คลิกเพื่อไปที่หน้ารับเข้า/ตรวจรับสินค้า"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="stat-label">รอผล QC / รอตรวจรับ</div>
            <Clock size={18} color="var(--quarantine)" />
          </div>
          <div className="stat-value" style={{ color: '#f59e0b', display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
            {quarantineLots.length + pendingAcceptanceLots.length} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Lots</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
            กักกัน (Quarantine): <strong>{quarantineLots.length}</strong> | รอตรวจรับ: <strong>{pendingAcceptanceLots.length}</strong>
          </div>
        </div>

        {/* Card 4: NCP & Reject */}
        <div 
          className="stat-card glass" 
          onClick={() => setActiveTab('ncp')}
          style={{ borderTop: '4px solid var(--danger)', cursor: 'pointer', transition: 'transform 0.15s ease' }}
          title="คลิกเพื่อไปที่ระบบติดตามงานเคลม NCP"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="stat-label">งานเคลม NCP / ไม่ผ่าน</div>
            <ShieldAlert size={18} color="var(--danger)" />
          </div>
          <div className="stat-value" style={{ color: '#ef4444', display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
            {activeClaims.length} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-secondary)' }}>งานเคลม</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
            ติดตามเคลม: <strong>{activeClaims.length}</strong> | ตรวจไม่ผ่าน (Reject): <strong>{rejectLots.length}</strong>
          </div>
        </div>
      </div>

      {/* Main Content Grid: Left Column (Inbound & Deliveries) vs Right Column (Alerts & Top Usage) */}
      <div className="dashboard-main-grid">
        
        {/* Left Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Widget: Upcoming Tentative Deliveries from Agreements */}
          <div className="glass card" style={{ borderLeft: '4px solid #06b6d4', padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#06b6d4' }}>
                  <Truck size={18} /> แผนการส่งมอบสินค้าเร็วๆ นี้ (Tentative Deliveries)
                </h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  งวดส่งมอบพัสดุตามสัญญาจัดซื้อที่ใกล้ถึงกำหนด
                </span>
              </div>
              <button 
                type="button"
                className="btn btn-secondary" 
                style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} 
                onClick={() => setActiveTab('agreements')}
              >
                ดูสัญญาทั้งหมด <ArrowUpRight size={13} />
              </button>
            </div>

            {upcomingDeliveries.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem', background: 'rgba(255,255,255,0.01)', borderRadius: '8px', border: '1px dashed var(--glass-border)' }}>
                ไม่มีกำหนดการส่งมอบตามสัญญาที่ค้างอยู่ในช่วงนี้
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {upcomingDeliveries.map((item) => {
                  const isOverdue = item.daysDiff !== null && item.daysDiff < 0;
                  const isToday = item.daysDiff === 0;

                  return (
                    <div 
                      key={item.id} 
                      style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center', 
                        padding: '0.7rem 0.85rem', 
                        borderRadius: '8px', 
                        background: isOverdue ? 'rgba(239, 68, 68, 0.06)' : 'rgba(6, 182, 212, 0.05)', 
                        border: isOverdue ? '1px solid rgba(239, 68, 68, 0.2)' : '1px solid rgba(6, 182, 212, 0.15)',
                        fontSize: '0.82rem'
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }} title={item.itemName}>
                            {item.itemName}
                          </span>
                          <span style={{ fontSize: '0.72rem', background: 'rgba(255,255,255,0.06)', padding: '0.1rem 0.4rem', borderRadius: '4px', color: 'var(--text-secondary)' }}>
                            สัญญา: {item.agreementId}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          ผู้ขาย: {item.supplier} | รอบที่ {item.round} {item.remarks ? `(${item.remarks})` : ''}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem', flexShrink: 0, marginLeft: '0.75rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--accent-secondary)' }}>
                          {item.quantity.toLocaleString()} {item.unit}
                        </div>
                        <div>
                          {isOverdue ? (
                            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#ef4444', background: 'rgba(239, 68, 68, 0.15)', padding: '0.15rem 0.45rem', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                              <AlertTriangle size={11} /> เกินกำหนด ({Math.abs(item.daysDiff)} วัน)
                            </span>
                          ) : isToday ? (
                            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#10b981', background: 'rgba(16, 185, 129, 0.15)', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                              ⚡ กำหนดส่งวันนี้!
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.68rem', fontWeight: 600, color: '#06b6d4', background: 'rgba(6, 182, 212, 0.12)', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                              📅 {formatThaiDate(item.date)} (อีก {item.daysDiff} วัน)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Widget: Recent Inbound Entries */}
          <div className="glass card" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <History size={18} color="var(--accent-secondary)" /> รายการรับเข้าล่าสุด (Recent Inbound)
                </h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>พัสดุที่รับเข้าคลังล่าสุด 5 รายการ</span>
              </div>
              <button 
                type="button"
                className="btn btn-secondary" 
                style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} 
                onClick={() => setActiveTab('inventory')}
              >
                ดูสต็อกทั้งหมด <ArrowUpRight size={13} />
              </button>
            </div>

            {recentEntries.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>ไม่มีข้อมูลพัสดุรับเข้า</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {recentEntries.map(item => (
                  <div key={item.id} className="glass" style={{ padding: '0.8rem 1rem', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                    <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '200px' }}>{item.itemName}</span>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent-secondary)' }}>
                          ({item.quantity} {item.unit || 'ชิ้น'})
                        </span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        Lot: <strong>{item.supplierLot}</strong> {item.inhouseLot ? `| QC Lot: ${item.inhouseLot}` : ''} | {formatDateToDDMMYYYY(item.date)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      <span className={`status-badge status-${(item.qcStatus || 'pass').toLowerCase()}`} style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem' }}>
                        {item.qcStatus}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Widget: Smart Alert Center */}
          <div className="glass card" style={{ padding: '1.25rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-color)' }}>
              <PackageOpen size={18} /> ศูนย์รวมการแจ้งเตือนด่วน (Alert Center)
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              {/* Alert 1: Out of Stock */}
              {alerts.outOfStockList.length > 0 && (
                <div style={{ background: 'rgba(239, 68, 68, 0.06)', borderLeft: '4px solid #ef4444', borderRadius: '6px', padding: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span style={{ fontWeight: 700, color: '#ef4444', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <AlertOctagon size={15} /> สินค้าตัดหมดคลังแล้ว ({alerts.outOfStockList.length})
                    </span>
                    <button 
                      type="button" 
                      onClick={() => setActiveTab('agreements')}
                      style={{ background: 'transparent', border: 'none', color: '#ef4444', fontSize: '0.72rem', textDecoration: 'underline', cursor: 'pointer', fontWeight: 600 }}
                    >
                      สั่งซื้อเพิ่ม ↗
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '140px', overflowY: 'auto' }}>
                    {alerts.outOfStockList.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.03)', padding: '0.35rem 0.5rem', borderRadius: '4px', fontSize: '0.78rem' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '180px' }}>{item.name}</span>
                        <span style={{ color: '#ef4444', fontWeight: 700, fontSize: '0.7rem' }}>0 {item.unit}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Alert 2: Low Stock Prediction */}
              {alerts.lowStockList.length > 0 && (
                <div style={{ background: 'rgba(245, 158, 11, 0.06)', borderLeft: '4px solid #f59e0b', borderRadius: '6px', padding: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span style={{ fontWeight: 700, color: '#f59e0b', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Package size={15} /> ควรเตรียมสั่งซื้อสินค้า ({alerts.lowStockList.length})
                    </span>
                    <button 
                      type="button" 
                      onClick={() => setActiveTab('agreements')}
                      style={{ background: 'transparent', border: 'none', color: '#f59e0b', fontSize: '0.72rem', textDecoration: 'underline', cursor: 'pointer', fontWeight: 600 }}
                    >
                      เปิดสัญญา ↗
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '150px', overflowY: 'auto' }}>
                    {alerts.lowStockList.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.03)', padding: '0.4rem 0.5rem', borderRadius: '4px', fontSize: '0.78rem' }}>
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.name}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>คงเหลือ: <strong>{item.qty}</strong> {item.unit}</div>
                        </div>
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#f59e0b', background: 'rgba(245, 158, 11, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px' }}>
                          {item.reasonType === 'prediction' ? `หมดใน ${item.daysRemaining} วัน` : 'เหลือน้อย'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Alert 3: NCP Claims Follow-up */}
              {ncpFollowUps.length > 0 && (
                <div style={{ background: 'rgba(2, 132, 199, 0.06)', borderLeft: '4px solid var(--accent-secondary)', borderRadius: '6px', padding: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span style={{ fontWeight: 700, color: 'var(--accent-secondary)', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Calendar size={15} /> ติดตามงานเคลม NCP ({ncpFollowUps.length})
                    </span>
                    <button 
                      type="button" 
                      onClick={() => setActiveTab('ncp')}
                      style={{ background: 'transparent', border: 'none', color: 'var(--accent-secondary)', fontSize: '0.72rem', textDecoration: 'underline', cursor: 'pointer', fontWeight: 600 }}
                    >
                      จัดการเคลม ↗
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '150px', overflowY: 'auto' }}>
                    {ncpFollowUps.map((claim) => {
                      const today = new Date();
                      today.setHours(0, 0, 0, 0);
                      const followUp = new Date(claim.followUpDate);
                      followUp.setHours(0, 0, 0, 0);
                      const isOverdue = followUp < today;

                      return (
                        <div key={claim.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.03)', padding: '0.35rem 0.5rem', borderRadius: '4px', fontSize: '0.78rem' }}>
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{claim.itemName}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>จำนวน: {claim.quantity} {claim.unit || 'ชิ้น'} | Lot: {claim.lotNo || '-'}</div>
                          </div>
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: isOverdue ? '#ef4444' : 'var(--accent-secondary)' }}>
                            {isOverdue ? `เกินนัด: ${formatThaiDate(claim.followUpDate)}` : formatThaiDate(claim.followUpDate)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Empty state when everything is normal */}
              {alerts.outOfStockList.length === 0 && alerts.lowStockList.length === 0 && ncpFollowUps.length === 0 && (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)', borderRadius: '8px' }}>
                  <ShieldCheck size={28} color="#10b981" style={{ marginBottom: '0.4rem' }} />
                  <div style={{ fontWeight: 600, color: '#10b981', fontSize: '0.85rem' }}>ระบบและระดับสต็อกอยู่ในเกณฑ์ปกติ</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>ไม่พบรายการพัสดุขาดแคลนหรืองานเคลมที่ต้องติดตามด่วน</div>
                </div>
              )}
            </div>
          </div>

          {/* Widget: Top Fast-Moving Items (Most Withdrawn) */}
          <div className="glass card" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#f59e0b' }}>
                  <Flame size={18} /> สินค้าเบิกใช้สูงสุด (Top Fast-Moving)
                </h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>สินค้าที่มีอัตราการเบิกใช้งานสูงสุด</span>
              </div>
              <button 
                type="button"
                className="btn btn-secondary" 
                style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} 
                onClick={() => setActiveTab('analytics')}
              >
                กราฟวิเคราะห์ ↗
              </button>
            </div>

            {topFastMovingItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                ยังไม่มีประวัติการเบิกจ่ายสินค้า
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                {topFastMovingItems.map(item => (
                  <div key={item.name} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ 
                          width: '18px', 
                          height: '18px', 
                          borderRadius: '50%', 
                          background: item.rank === 1 ? '#f59e0b' : item.rank === 2 ? '#94a3b8' : item.rank === 3 ? '#cd7f32' : 'rgba(255,255,255,0.1)', 
                          color: item.rank <= 3 ? '#000' : 'var(--text-primary)', 
                          fontSize: '0.68rem', 
                          fontWeight: 700, 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'center' 
                        }}>
                          {item.rank}
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.name}</span>
                      </div>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        {item.totalAmount.toLocaleString()} <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>{item.unit}</span>
                      </span>
                    </div>
                    {/* Mini Progress Bar */}
                    <div style={{ width: '100%', height: '5px', background: 'rgba(255,255,255,0.06)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${item.percentage}%`, height: '100%', background: 'linear-gradient(90deg, #f59e0b, #eab308)', borderRadius: '3px' }}></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};

export default App;
