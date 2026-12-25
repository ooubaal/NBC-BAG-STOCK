import { useState, useMemo } from 'react';
import { List, TrendingDown, ChevronDown, Zap, TrendingUp, MessageSquare, X } from 'lucide-react';

const AcceptanceBadge = ({ status }) => {
  const normalizedStatus = status || '';
  const styles = {
    '': { bg: 'rgba(255, 255, 255, 0.05)', text: 'var(--text-muted, #888)', label: 'ยังไม่ได้วางบิล' },
    'Pending': { bg: 'rgba(245, 158, 11, 0.15)', text: '#f59e0b', label: 'รอการตรวจรับ' },
    'Accepted': { bg: 'rgba(16, 185, 129, 0.15)', text: '#10b981', label: 'ตรวจรับผ่าน' },
    'Rejected': { bg: 'rgba(239, 68, 68, 0.15)', text: '#ef4444', label: 'ปฏิเสธการรับ' }
  };
  const current = styles[normalizedStatus] || styles[''];
  return (
    <span style={{ 
      padding: '0.15rem 0.5rem', 
      borderRadius: '4px', 
      fontSize: '0.7rem', 
      fontWeight: 600, 
      backgroundColor: current.bg, 
      color: current.text,
      whiteSpace: 'nowrap'
    }}>{current.label}</span>
  );
};

const formatDateToDDMMYYYY = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const cleanDate = dateStr.split('T')[0];
  const parts = cleanDate.split('-');
  if (parts.length !== 3) return dateStr;
  const [yyyy, mm, dd] = parts;
  return `${dd}/${mm}/${yyyy}`;
};

const Analytics = ({ inventory, items, agreements = [], claims = [] }) => {
  const [selectedItem, setSelectedItem] = useState((items && items.length > 0) ? items[0].name : '');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [sortKey, setSortKey] = useState('date');
  const [sortDirection, setSortDirection] = useState('desc');

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  // Column filter states for details by lot table
  const [filterLot, setFilterLot] = useState('');
  const [filterInhouseLot, setFilterInhouseLot] = useState('');
  const [filterAgreement, setFilterAgreement] = useState('');
  const [filterQty, setFilterQty] = useState('');
  const [filterLocation, setFilterLocation] = useState('');
  const [filterAcceptance, setFilterAcceptance] = useState('All');
  const [filterQcStatus, setFilterQcStatus] = useState('All');
  const [filterDate, setFilterDate] = useState('');
  const [selectedNoteLot, setSelectedNoteLot] = useState(null);

  const currentUnit = useMemo(() => {
    const found = (items || []).find(i => i.name === selectedItem);
    return found ? found.unit : 'ชิ้น';
  }, [items, selectedItem]);

  const filteredDropdownItems = useMemo(() => {
    const list = items || [];
    const q = searchQuery.toLowerCase();
    if (!q) return list;
    return list.filter(item => (item.name || '').toLowerCase().includes(q));
  }, [items, searchQuery]);

  const stats = useMemo(() => {
    const safeInventory = inventory || [];
    const itemRecords = safeInventory.filter(i => i.itemName === selectedItem);
    const totalStock = itemRecords.reduce((acc, curr) => acc + Number(curr.remainingQty || 0), 0);
    const lots = itemRecords.map(i => ({ 
      lot: i.supplierLot, 
      inhouseLot: i.inhouseLot, 
      agreementId: i.agreementId || '',
      qty: i.remainingQty, 
      status: i.qcStatus, 
      location: i.location,
      acceptanceStatus: i.acceptanceStatus,
      date: i.date,
      remarks: i.remarks || ''
    }));
    const qcStats = itemRecords.reduce((acc, curr) => {
      acc[curr.qcStatus] = (acc[curr.qcStatus] || 0) + 1;
      return acc;
    }, {});

    const qcPassQty = itemRecords
      .filter(i => i.qcStatus === 'Pass')
      .reduce((acc, curr) => acc + Number(curr.remainingQty || 0), 0);
    const qcQuarantineQty = itemRecords
      .filter(i => i.qcStatus === 'Quarantine')
      .reduce((acc, curr) => acc + Number(curr.remainingQty || 0), 0);
    const qcRejectQty = itemRecords
      .filter(i => i.qcStatus === 'Reject')
      .reduce((acc, curr) => acc + Number(curr.remainingQty || 0), 0);

    // Pre-group active deliveries for this item by agreementId (O(n) instead of O(agreements * inventory))
    const deliveriesByAgreement = new Map();
    itemRecords.forEach(lot => {
      if (lot.isCancelled || !lot.agreementId) return;
      let list = deliveriesByAgreement.get(lot.agreementId);
      if (!list) {
        list = [];
        deliveriesByAgreement.set(lot.agreementId, list);
      }
      list.push(lot);
    });

    // Remaining quantity not yet called in under agreements (by agreement)
    const contractBreakdowns = [];
    (agreements || []).forEach(ag => {
      if (ag.status === 'Completed') return;
      const agItems = ag.itemsList || [
        { itemName: ag.itemName, totalQty: ag.totalQty, freeQty: ag.freeQty || 0, unit: ag.unit }
      ];
      const matchedItems = agItems.filter(it => it.itemName === selectedItem);
      if (matchedItems.length === 0) return;

      const contractTotalQty = matchedItems.reduce((sum, it) => sum + Number(it.totalQty || 0) + Number(it.freeQty || 0), 0);
      const itemDeliveries = deliveriesByAgreement.get(ag.id) || [];

      const acceptedQty = itemDeliveries
        .filter(lot => lot.acceptanceStatus === 'Accepted')
        .reduce((sum, lot) => {
          const origQty = Number(lot.quantity || 0);
          const totalDefective = (lot.claimReturns || []).reduce(
            (cSum, cr) => cSum + (cr.syncContractAdjustment !== false ? Number(cr.defectiveQty || 0) : 0),
            0
          );
          return sum + Math.max(0, origQty - totalDefective);
        }, 0);

      const pendingQty = itemDeliveries
        .filter(lot => lot.acceptanceStatus === 'Pending')
        .reduce((sum, lot) => sum + Number(lot.quantity || 0), 0);

      const effectiveDelivered = acceptedQty + pendingQty;
      const outstandingQty = Math.max(0, contractTotalQty - effectiveDelivered);

      if (outstandingQty > 0) {
        contractBreakdowns.push({
          agreementId: ag.id,
          outstandingQty
        });
      }
    });
    const totalContractOutstanding = contractBreakdowns.reduce((sum, c) => sum + c.outstandingQty, 0);

    // Open NCP claims not yet returned
    const openClaims = (claims || []).filter(
      c => c.itemName === selectedItem && c.status !== 'Returned' && c.status !== 'Closed'
    );
    const openClaimCount = openClaims.length;
    const openClaimQty = openClaims.reduce((sum, c) => sum + Number(c.quantity || 0), 0);
    
    // Withdrawal rate analysis
    const allWithdrawals = itemRecords
      .flatMap(i => (i.withdrawals || []).map(w => ({ ...w, agreementId: i.agreementId || '' })))
      .sort((a, b) => {
        const aTime = a.date ? new Date(a.date).getTime() : 0;
        const bTime = b.date ? new Date(b.date).getTime() : 0;
        return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
      });
    const totalWithdrawn = allWithdrawals.reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
    
    // Run-out prediction calculation
    let dailyRate = 0;
    let daysRemaining = null;
    let predictionDateStr = '';
    let predictionStatus; // 'outOfStock', 'runsOut', 'noUsage'
    
    if (totalStock === 0) {
      predictionStatus = 'outOfStock';
    } else if (allWithdrawals.length > 0) {
      const dates = allWithdrawals.map(w => new Date(w.date).getTime()).filter(t => !isNaN(t));
      if (dates.length > 0) {
        const minDate = Math.min(...dates);
        const minDateObj = new Date(minDate);
        minDateObj.setHours(0, 0, 0, 0);
        
        const todayObj = new Date();
        todayObj.setHours(0, 0, 0, 0);
        
        const diffTime = todayObj.getTime() - minDateObj.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
        const activeDays = Math.max(1, diffDays + 1);
        
        dailyRate = totalWithdrawn / activeDays;
        
        if (dailyRate > 0) {
          daysRemaining = Math.ceil(totalStock / dailyRate);
          predictionStatus = 'runsOut';
          
          const predTime = new Date().getTime() + (daysRemaining * 24 * 60 * 60 * 1000);
          const predDate = new Date(predTime);
          const dd = String(predDate.getDate()).padStart(2, '0');
          const mm = String(predDate.getMonth() + 1).padStart(2, '0');
          const yyyy = predDate.getFullYear() + 543; // Buddhist Era
          predictionDateStr = `${dd}/${mm}/${yyyy}`;
        } else {
          predictionStatus = 'noUsage';
        }
      } else {
        predictionStatus = 'noUsage';
      }
    } else {
      predictionStatus = 'noUsage';
    }
    
    const usageRate = (totalWithdrawn + totalStock) > 0
      ? ((totalWithdrawn / (totalWithdrawn + totalStock)) * 100).toFixed(1)
      : '0.0';

    return {
      totalStock,
      lots,
      qcStats,
      qcPassQty,
      qcQuarantineQty,
      qcRejectQty,
      contractBreakdowns,
      totalContractOutstanding,
      openClaimCount,
      openClaimQty,
      totalWithdrawn,
      usageRate,
      recordCount: itemRecords.length,
      withdrawals: allWithdrawals,
      dailyRate,
      daysRemaining,
      predictionDateStr,
      predictionStatus
    };
  }, [inventory, selectedItem, agreements, claims]);

  const recommendedItems = useMemo(() => {
    const activity = {};
    (items || []).forEach(it => {
      activity[it.name] = {
        name: it.name,
        lastActiveTime: 0,
        activityCount: 0
      };
    });
    
    (inventory || []).forEach(invItem => {
      const name = invItem.itemName;
      if (!activity[name]) {
        activity[name] = { name, lastActiveTime: 0, activityCount: 0 };
      }
      
      const inboundTime = invItem.date ? new Date(invItem.date).getTime() : 0;
      if (!isNaN(inboundTime) && inboundTime > activity[name].lastActiveTime) {
        activity[name].lastActiveTime = inboundTime;
      }
      
      if (invItem.withdrawals && invItem.withdrawals.length > 0) {
        activity[name].activityCount += invItem.withdrawals.length;
        invItem.withdrawals.forEach(w => {
          const wTime = w.date ? new Date(w.date).getTime() : 0;
          if (!isNaN(wTime) && wTime > activity[name].lastActiveTime) {
            activity[name].lastActiveTime = wTime;
          }
        });
      }
    });
    
    return Object.values(activity)
      .sort((a, b) => {
        if (b.lastActiveTime !== a.lastActiveTime) {
          return b.lastActiveTime - a.lastActiveTime;
        }
        return b.activityCount - a.activityCount;
      })
      .slice(0, 10);
  }, [inventory, items]);

  const filteredLots = useMemo(() => {
    if (!stats.lots) return [];
    return stats.lots.filter(l => {
      const matchLot = !filterLot || (l.lot && l.lot.toLowerCase().includes(filterLot.toLowerCase()));
      const matchInhouse = !filterInhouseLot || (l.inhouseLot && l.inhouseLot.toLowerCase().includes(filterInhouseLot.toLowerCase()));
      const matchAgreement = !filterAgreement || (l.agreementId && l.agreementId.toLowerCase().includes(filterAgreement.toLowerCase()));
      const matchQty = !filterQty || String(l.qty).toLowerCase().includes(filterQty.toLowerCase());
      const matchLocation = !filterLocation || (l.location && l.location.toLowerCase().includes(filterLocation.toLowerCase()));
      const matchDate = !filterDate || (l.date && formatDateToDDMMYYYY(l.date).toLowerCase().includes(filterDate.toLowerCase()));
      
      let matchAcceptance = true;
      if (filterAcceptance !== 'All') {
        if (filterAcceptance === 'unbilled') {
          matchAcceptance = !l.acceptanceStatus || l.acceptanceStatus === '';
        } else {
          matchAcceptance = l.acceptanceStatus === filterAcceptance;
        }
      }
      
      const matchQc = filterQcStatus === 'All' || l.status === filterQcStatus;
      
      return matchLot && matchInhouse && matchAgreement && matchQty && matchLocation && matchAcceptance && matchQc && matchDate;
    });
  }, [stats.lots, filterLot, filterInhouseLot, filterAgreement, filterQty, filterLocation, filterAcceptance, filterQcStatus, filterDate]);

  const sortedLots = useMemo(() => {
    const list = [...filteredLots];
    if (!sortKey) return list;

    list.sort((a, b) => {
      let aVal = a[sortKey];
      let bVal = b[sortKey];

      if (aVal === undefined || aVal === null) aVal = '';
      if (bVal === undefined || bVal === null) bVal = '';

      if (sortKey === 'qty') {
        const aNum = Number(aVal) || 0;
        const bNum = Number(bVal) || 0;
        return sortDirection === 'asc' ? aNum - bNum : bNum - aNum;
      }

      if (sortKey === 'date') {
        const rawATime = aVal ? new Date(aVal).getTime() : 0;
        const rawBTime = bVal ? new Date(bVal).getTime() : 0;
        const aTime = Number.isFinite(rawATime) ? rawATime : 0;
        const bTime = Number.isFinite(rawBTime) ? rawBTime : 0;
        return sortDirection === 'asc' ? aTime - bTime : bTime - aTime;
      }

      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      
      if (aStr < bStr) return sortDirection === 'asc' ? -1 : 1;
      if (aStr > bStr) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }, [filteredLots, sortKey, sortDirection]);

  const getPredictionColor = () => {
    if (stats.predictionStatus === 'outOfStock') return '#ef4444';
    if (stats.predictionStatus === 'noUsage') return 'rgba(255, 255, 255, 0.1)';
    if (stats.daysRemaining <= 14) return '#ef4444';
    if (stats.daysRemaining <= 30) return '#f59e0b';
    return '#10b981';
  };

  const renderHeader = (label, key) => {
    const isSorted = sortKey === key;
    return (
      <th 
        style={{ 
          padding: '0.5rem', 
          cursor: 'pointer', 
          userSelect: 'none',
          color: isSorted ? 'var(--accent-color)' : 'var(--text-muted)',
          transition: 'color 0.15s'
        }}
        onClick={() => handleSort(key)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
          {label}
          <span style={{ fontSize: '0.75rem', opacity: isSorted ? 1 : 0.35 }}>
            {isSorted ? (sortDirection === 'asc' ? '▲' : '▼') : '↕'}
          </span>
        </div>
      </th>
    );
  };

  return (
    <div className="fade-in">
      <div className="page-header">
        <h1 className="page-title">วิเคราะห์ Stock รายตัว (Mod 3)</h1>
        <p className="page-subtitle">สรุปข้อมูลเชิงลึกและการวิเคราะห์อัตราการตัดจ่าย</p>
      </div>

      <div style={{ display: 'flex', gap: '1.5rem', marginBottom: '2rem', flexWrap: 'wrap', alignItems: 'stretch' }}>
        {/* Selector Dropdown Card */}
        <div className="glass card" style={{ flex: '1', minWidth: '320px', maxWidth: '450px', margin: 0 }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>เลือกพัสดุเพื่อดูข้อมูล</label>
          <div style={{ position: 'relative' }}>
            <div 
              style={{
                display: 'flex',
                alignItems: 'center',
                border: '1px solid var(--glass-border)',
                borderRadius: '8px',
                background: 'var(--glass-bg)',
                padding: '0.45rem 0.75rem',
                cursor: 'pointer',
                justifyContent: 'space-between'
              }}
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            >
              <input
                type="text"
                placeholder="พิมพ์เพื่อค้นหาชื่อสินค้า..."
                value={isDropdownOpen ? searchQuery : selectedItem}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsDropdownOpen(true);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsDropdownOpen(true);
                }}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  width: '100%',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem'
                }}
              />
              <ChevronDown size={18} color="var(--text-secondary)" style={{ transform: isDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} />
            </div>

            {isDropdownOpen && (
              <>
                <div 
                  style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 998 }} 
                  onClick={() => { setIsDropdownOpen(false); setSearchQuery(''); }}
                />
                <div 
                  style={{
                    position: 'absolute',
                    top: '105%',
                    left: 0,
                    right: 0,
                    maxHeight: '250px',
                    overflowY: 'auto',
                    background: '#ffffff',
                    backdropFilter: 'blur(10px)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '8px',
                    zIndex: 999,
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.15), 0 4px 6px -2px rgba(0, 0, 0, 0.05)'
                  }}
                >
                  {filteredDropdownItems.length === 0 ? (
                    <div style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      ไม่พบสินค้าที่ตรงกับคำค้นหา
                    </div>
                  ) : (
                    filteredDropdownItems.map(item => (
                      <div
                        key={item.name}
                        style={{
                          padding: '0.6rem 1rem',
                          cursor: 'pointer',
                          background: selectedItem === item.name ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                          color: 'var(--text-primary)',
                          fontSize: '0.88rem',
                          borderBottom: '1px solid rgba(0, 0, 0, 0.05)',
                          transition: 'background 0.15s'
                        }}
                        onMouseEnter={(e) => e.target.style.background = 'rgba(15, 23, 42, 0.05)'}
                        onMouseLeave={(e) => e.target.style.background = selectedItem === item.name ? 'rgba(245, 158, 11, 0.15)' : 'transparent'}
                        onClick={() => {
                          setSelectedItem(item.name);
                          setIsDropdownOpen(false);
                          setSearchQuery('');
                          // Reset filters when switching product
                          setFilterLot('');
                          setFilterInhouseLot('');
                          setFilterAgreement('');
                          setFilterQty('');
                          setFilterLocation('');
                          setFilterAcceptance('All');
                          setFilterQcStatus('All');
                          setFilterDate('');
                        }}
                      >
                        {item.name} {item.unit ? `(${item.unit})` : ''}
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Recommended Items Card */}
        <div className="glass card" style={{ flex: '2', minWidth: '320px', margin: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-start' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem', fontWeight: 600, color: 'var(--text-muted)' }}>
            <TrendingUp size={16} color="var(--accent-color)" /> พัสดุแนะนำ (เคลื่อนไหวล่าสุด / ตัดจ่ายบ่อย 10 อันดับ)
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
            {recommendedItems.length === 0 ? (
              <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>ไม่มีข้อมูลการเคลื่อนไหว</span>
            ) : (
              recommendedItems.map(item => (
                <button
                  key={item.name}
                  className="btn"
                  style={{
                    padding: '0.35rem 0.75rem',
                    fontSize: '0.8rem',
                    borderRadius: '20px',
                    background: selectedItem === item.name ? 'var(--accent-color)' : 'rgba(255, 255, 255, 0.05)',
                    border: selectedItem === item.name ? '1px solid var(--accent-color)' : '1px solid var(--glass-border)',
                    color: selectedItem === item.name ? '#fff' : 'var(--text-primary)',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem'
                  }}
                  onClick={() => {
                    setSelectedItem(item.name);
                    // Reset filters when switching product
                    setFilterLot('');
                    setFilterInhouseLot('');
                    setFilterAgreement('');
                    setFilterQty('');
                    setFilterLocation('');
                    setFilterAcceptance('All');
                    setFilterQcStatus('All');
                    setFilterDate('');
                  }}
                >
                  <Zap size={11} style={{ color: selectedItem === item.name ? '#fff' : 'var(--accent-color)' }} />
                  {item.name}
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card glass" style={{ borderTop: '4px solid var(--accent-color)' }}>
          <div className="stat-label">คงเหลือรวม</div>
          <div className="stat-value">{stats.totalStock.toLocaleString()} <span style={{ fontSize: '1rem', fontWeight: 400 }}>{currentUnit}</span></div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>จากทั้งหมด {stats.recordCount} Lot</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.75rem', fontSize: '0.78rem', paddingTop: '0.35rem', borderTop: '1px solid var(--glass-border)' }}>
            <span style={{ color: '#10b981', fontWeight: 600 }}>
              QC Pass: {stats.qcPassQty.toLocaleString()} {currentUnit}
            </span>
            <span style={{ color: '#f59e0b', fontWeight: 600 }}>
              Quarantine: {stats.qcQuarantineQty.toLocaleString()} {currentUnit}
            </span>
            {stats.qcRejectQty > 0 && (
              <span style={{ color: '#ef4444', fontWeight: 600 }}>
                Reject: {stats.qcRejectQty.toLocaleString()} {currentUnit}
              </span>
            )}
          </div>
        </div>
        <div className="stat-card glass" style={{ borderTop: '4px solid var(--accent-secondary)' }}>
          <div className="stat-label">ยังไม่ได้เรียกเข้าตามสัญญา</div>
          <div className="stat-value">{stats.totalContractOutstanding.toLocaleString()} <span style={{ fontSize: '1rem', fontWeight: 400 }}>{currentUnit}</span></div>
          {stats.contractBreakdowns.length === 0 ? (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>ไม่มีสัญญาค้างเรียกเข้า</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.35rem', paddingTop: '0.35rem', borderTop: '1px solid var(--glass-border)', maxHeight: '95px', overflowY: 'auto' }}>
              {stats.contractBreakdowns.map(c => (
                <div key={c.agreementId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', gap: '0.5rem' }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.agreementId}</span>
                  <span style={{ color: 'var(--accent-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>เหลือ {c.outstandingQty.toLocaleString()} {currentUnit}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="stat-card glass" style={{ borderTop: '4px solid #ef4444' }}>
          <div className="stat-label">ส่งเคลมค้างรับคืน (NCP)</div>
          <div className="stat-value">{stats.openClaimCount} <span style={{ fontSize: '1rem', fontWeight: 400 }}>เคส</span></div>
          <p style={{ fontSize: '0.8rem', color: stats.openClaimQty > 0 ? '#ef4444' : 'var(--text-muted)', fontWeight: stats.openClaimQty > 0 ? 600 : 400 }}>
            {stats.openClaimCount > 0 ? `รวมจำนวน ${stats.openClaimQty.toLocaleString()} ${currentUnit}` : 'ไม่มีเคสค้างรับคืน'}
          </p>
        </div>
        <div className="stat-card glass" style={{ borderTop: `4px solid ${getPredictionColor()}` }}>
          <div className="stat-label">คาดการณ์ของหมด</div>
          <div className="stat-value">
            {stats.predictionStatus === 'outOfStock' && <span style={{ color: '#ef4444' }}>ตัดหมดแล้ว</span>}
            {stats.predictionStatus === 'noUsage' && <span style={{ fontSize: '1.25rem', color: 'var(--text-muted)' }}>ไม่มีข้อมูลการใช้</span>}
            {stats.predictionStatus === 'runsOut' && (
              <>
                {stats.daysRemaining > 365 ? '> 365' : stats.daysRemaining} <span style={{ fontSize: '1rem', fontWeight: 400 }}>วัน</span>
              </>
            )}
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
            {stats.predictionStatus === 'outOfStock' && 'ไม่เหลือพัสดุในคลัง'}
            {stats.predictionStatus === 'noUsage' && 'ยังไม่มีประวัติการตัดจ่าย'}
            {stats.predictionStatus === 'runsOut' && `คาดว่าจะหมด: ${stats.predictionDateStr} (เฉลี่ย ${stats.dailyRate.toFixed(1)} ${currentUnit}/วัน)`}
          </p>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', paddingTop: '0.35rem', borderTop: '1px solid var(--glass-border)' }}>
            อัตราการใช้: <strong>{stats.usageRate}%</strong> (ตัดจ่ายแล้ว {stats.totalWithdrawn.toLocaleString()} {currentUnit})
          </p>
        </div>
      </div>

      <div className="analytics-bottom-grid">
        <div className="glass card">
          <h3 style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <List size={20} /> รายละเอียดแยกตาม Lot
          </h3>
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table style={{ width: '100%', minWidth: '780px', fontSize: '0.9rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-muted)' }}>
                  {renderHeader('วันที่รับ', 'date')}
                  {renderHeader('Lot no.', 'lot')}
                  {renderHeader('QC Lot', 'inhouseLot')}
                  {renderHeader('เลขสัญญา', 'agreementId')}
                  {renderHeader(`คงเหลือ (${currentUnit})`, 'qty')}
                  {renderHeader('ที่เก็บ', 'location')}
                  {renderHeader('สถานะจัดซื้อ/วางบิล', 'acceptanceStatus')}
                  {renderHeader('สถานะ QC', 'status')}
                  <th style={{ padding: '0.75rem 0.4rem', textAlign: 'center', fontSize: '0.75rem', width: '48px', whiteSpace: 'nowrap' }}>หมายเหตุ</th>
                </tr>
                <tr style={{ borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ padding: '0.25rem 0.5rem' }}>
                    <input 
                      type="text" 
                      placeholder="กรอง..." 
                      value={filterDate} 
                      onChange={(e) => setFilterDate(e.target.value)} 
                      style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)', borderRadius: '4px', background: 'var(--input-bg)', color: 'var(--text-primary)' }}
                    />
                  </th>
                  <th style={{ padding: '0.25rem 0.5rem' }}>
                    <input 
                      type="text" 
                      placeholder="กรอง..." 
                      value={filterLot} 
                      onChange={(e) => setFilterLot(e.target.value)} 
                      style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)', borderRadius: '4px', background: 'var(--input-bg)', color: 'var(--text-primary)' }}
                    />
                  </th>
                  <th style={{ padding: '0.25rem 0.5rem' }}>
                    <input 
                      type="text" 
                      placeholder="กรอง..." 
                      value={filterInhouseLot} 
                      onChange={(e) => setFilterInhouseLot(e.target.value)} 
                      style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)', borderRadius: '4px', background: 'var(--input-bg)', color: 'var(--text-primary)' }}
                    />
                  </th>
                  <th style={{ padding: '0.25rem 0.5rem' }}>
                    <input 
                      type="text" 
                      placeholder="กรอง..." 
                      value={filterAgreement} 
                      onChange={(e) => setFilterAgreement(e.target.value)} 
                      style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)', borderRadius: '4px', background: 'var(--input-bg)', color: 'var(--text-primary)' }}
                    />
                  </th>
                  <th style={{ padding: '0.25rem 0.5rem' }}>
                    <input 
                      type="text" 
                      placeholder="กรอง..." 
                      value={filterQty} 
                      onChange={(e) => setFilterQty(e.target.value)} 
                      style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)', borderRadius: '4px', background: 'var(--input-bg)', color: 'var(--text-primary)' }}
                    />
                  </th>
                  <th style={{ padding: '0.25rem 0.5rem' }}>
                    <input 
                      type="text" 
                      placeholder="กรอง..." 
                      value={filterLocation} 
                      onChange={(e) => setFilterLocation(e.target.value)} 
                      style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)', borderRadius: '4px', background: 'var(--input-bg)', color: 'var(--text-primary)' }}
                    />
                  </th>
                  <th style={{ padding: '0.25rem 0.5rem' }}>
                    <select 
                      value={filterAcceptance} 
                      onChange={(e) => setFilterAcceptance(e.target.value)} 
                      style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)', borderRadius: '4px', background: 'var(--input-bg)', color: 'var(--text-primary)' }}
                    >
                      <option value="All">ทั้งหมด</option>
                      <option value="unbilled">ยังไม่ได้วางบิล</option>
                      <option value="Pending">รอการตรวจรับ</option>
                      <option value="Accepted">ตรวจรับผ่าน</option>
                      <option value="Rejected">ปฏิเสธการรับ</option>
                    </select>
                  </th>
                  <th style={{ padding: '0.25rem 0.5rem' }}>
                    <select 
                      value={filterQcStatus} 
                      onChange={(e) => setFilterQcStatus(e.target.value)} 
                      style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)', borderRadius: '4px', background: 'var(--input-bg)', color: 'var(--text-primary)' }}
                    >
                      <option value="All">ทั้งหมด</option>
                      <option value="Quarantine">Quarantine</option>
                      <option value="Pass">Pass</option>
                      <option value="Reject">Reject</option>
                    </select>
                  </th>
                  <th style={{ padding: '0.25rem 0.4rem' }}></th>
                </tr>
              </thead>
              <tbody>
                {sortedLots.length === 0 ? (
                  <tr><td colSpan="9" style={{ padding: '1rem', textAlign: 'center' }}>ไม่พบข้อมูลที่ตรงกับตัวกรอง</td></tr>
                ) : (
                  sortedLots.map((l, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '0.75rem', whiteSpace: 'nowrap' }}>{formatDateToDDMMYYYY(l.date)}</td>
                      <td style={{ padding: '0.75rem' }}>{l.lot || '-'}</td>
                      <td style={{ padding: '0.75rem' }}>{l.inhouseLot || '-'}</td>
                      <td style={{ padding: '0.75rem' }}>{l.agreementId ? <span style={{ color: 'var(--accent-color)', fontWeight: 500 }}>{l.agreementId}</span> : '-'}</td>
                      <td style={{ padding: '0.75rem', fontWeight: 600 }}>{l.qty}</td>
                      <td style={{ padding: '0.75rem' }}>{l.location}</td>
                      <td style={{ padding: '0.75rem' }}>
                        <AcceptanceBadge status={l.acceptanceStatus} />
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <span className={`status-badge status-${(l.status || '').toLowerCase()}`} style={{ fontSize: '0.65rem' }}>{l.status || '-'}</span>
                      </td>
                      <td style={{ padding: '0.75rem 0.4rem', textAlign: 'center' }}>
                        {l.remarks && l.remarks.trim() !== '' ? (
                          <button
                            type="button"
                            onClick={() => setSelectedNoteLot(l)}
                            title="คลิกเพื่อดูหมายเหตุ"
                            style={{
                              background: 'rgba(245, 158, 11, 0.12)',
                              color: 'var(--accent-color, #f59e0b)',
                              border: '1px solid rgba(245, 158, 11, 0.35)',
                              borderRadius: '6px',
                              padding: '0.3rem',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            <MessageSquare size={15} />
                          </button>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>-</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass card">
          <h3 style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingDown size={20} /> ประวัติการตัดจ่ายล่าสุด
          </h3>
          <div style={{ overflowY: 'auto', maxHeight: '300px' }}>
            {stats.withdrawals.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>ยังไม่มีประวัติการตัดจ่ายสำหรับรายการนี้</p>
            ) : (
              stats.withdrawals.map((w, i) => (
                <div key={i} className="glass" style={{ padding: '1rem', borderRadius: '8px', marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{w.reason || "ไม่ระบุเหตุผล"}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {w.date} {w.agreementId ? ` | สัญญา: ${w.agreementId}` : ''}
                    </div>
                  </div>
                  <div style={{ color: 'var(--danger)', fontWeight: 700 }}>-{w.amount} {currentUnit}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {selectedNoteLot && (
        <div
          onClick={() => setSelectedNoteLot(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem'
          }}
        >
          <div
            className="glass card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '460px',
              margin: 0,
              background: '#ffffff',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)',
              border: '1px solid var(--glass-border)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.05rem' }}>
                <MessageSquare size={18} color="var(--accent-color)" /> หมายเหตุพัสดุ
              </h3>
              <button
                type="button"
                onClick={() => setSelectedNoteLot(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  padding: '0.25rem',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <div><strong>รายการ:</strong> {selectedItem}</div>
              <div>
                <strong>Lot no.:</strong> {selectedNoteLot.lot || '-'} &nbsp;|&nbsp; <strong>QC Lot:</strong> {selectedNoteLot.inhouseLot || '-'}
              </div>
              <div><strong>วันที่รับ:</strong> {formatDateToDDMMYYYY(selectedNoteLot.date)}</div>
            </div>
            <div
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '8px',
                background: 'rgba(15, 23, 42, 0.04)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                lineHeight: 1.5,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxHeight: '260px',
                overflowY: 'auto'
              }}
            >
              {selectedNoteLot.remarks}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setSelectedNoteLot(null)}>
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Analytics;
