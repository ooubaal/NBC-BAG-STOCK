import React, { useState, useMemo, useCallback } from 'react';
import { Loader2, Search, ChevronUp, History, Settings, Save, Trash2, AlertTriangle, FileSpreadsheet, Camera, Cloud, RefreshCw, X } from 'lucide-react';
import ExcelJS from 'exceljs';
import Pagination from './Pagination';
import SmartCameraModal from './SmartCameraModal';
import { formatSyncDateTime } from '../utils/dateUtils';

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
      color: current.text 
    }}>{current.label}</span>
  );
};

const formatDateToDDMMYYYY = (dateStr) => {
  if (!dateStr) return '';
  const cleanDate = dateStr.split('T')[0];
  const parts = cleanDate.split('-');
  if (parts.length !== 3) return dateStr;
  const [yyyy, mm, dd] = parts;
  return `${dd}/${mm}/${yyyy}`;
};

const Inventory = ({ 
  inventory = [], 
  setInventory, 
  items, 
  isSyncing = false, 
  isAdmin = false, 
  isDataFromCache = false,
  lastCloudSync = null,
  isRefreshing = false,
  refreshCloudData = null
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [expandedRow, setExpandedRow] = useState(null);
  
  // Filter States
  const [filterQC, setFilterQC] = useState('All');
  const [filterAcceptance, setFilterAcceptance] = useState('All');
  const [filterItem, setFilterItem] = useState('All');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterLocation, setFilterLocation] = useState('All');
  const [filterQtyStatus, setFilterQtyStatus] = useState('All');
  const [filterAgreement, setFilterAgreement] = useState('All');
  const [sortType, setSortType] = useState('date-desc'); // 'date-desc', 'date-asc', 'name-asc', 'name-desc'
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Filter change helpers that reset pagination to page 1 cleanly
  const updateSearchTerm = useCallback((val) => {
    setSearchTerm(val);
    setCurrentPage(1);
  }, []);
  const updateFilterQC = useCallback((val) => {
    setFilterQC(val);
    setCurrentPage(1);
  }, []);
  const updateFilterAcceptance = useCallback((val) => {
    setFilterAcceptance(val);
    setCurrentPage(1);
  }, []);
  const updateFilterItem = useCallback((val) => {
    setFilterItem(val);
    setCurrentPage(1);
  }, []);
  const updateFilterStartDate = useCallback((val) => {
    setFilterStartDate(val);
    setCurrentPage(1);
  }, []);
  const updateFilterEndDate = useCallback((val) => {
    setFilterEndDate(val);
    setCurrentPage(1);
  }, []);
  const updateFilterLocation = useCallback((val) => {
    setFilterLocation(val);
    setCurrentPage(1);
  }, []);
  const updateFilterQtyStatus = useCallback((val) => {
    setFilterQtyStatus(val);
    setCurrentPage(1);
  }, []);
  const updateFilterAgreement = useCallback((val) => {
    setFilterAgreement(val);
    setCurrentPage(1);
  }, []);
  const updateSortType = useCallback((val) => {
    setSortType(val);
    setCurrentPage(1);
  }, []);

  // Delete States
  const [deleteLotId, setDeleteLotId] = useState(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');

  // Bulk Update States
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkUpdateQC, setBulkUpdateQC] = useState(false);
  const [bulkQCValue, setBulkQCValue] = useState('Pass');
  const [bulkQCDate, setBulkQCDate] = useState(new Date().toISOString().split('T')[0]);
  const [bulkUpdateAcceptance, setBulkUpdateAcceptance] = useState(false);
  const [bulkAcceptanceValue, setBulkAcceptanceValue] = useState('');
  const [bulkAcceptanceDate, setBulkAcceptanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [bulkUpdateLocation, setBulkUpdateLocation] = useState(false);
  const [bulkLocationValue, setBulkLocationValue] = useState('');
  const [bulkLocationDate, setBulkLocationDate] = useState(new Date().toISOString().split('T')[0]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const toggleSelectRow = (id) => {
    setSelectedIds(prev => {
      if (prev.includes(id)) {
        return prev.filter(x => x !== id);
      } else {
        return [...prev, id];
      }
    });
  };

  const handleBulkUpdate = () => {
    if (selectedIds.length === 0) return;
    if (!bulkUpdateQC && !bulkUpdateAcceptance && !bulkUpdateLocation) {
      alert("กรุณาเลือกฟิลด์ที่ต้องการอัปเดตข้อมูล");
      return;
    }
    
    const nowIso = new Date().toISOString();
    const selectedStringIdSet = new Set(selectedIds.map(String));
    setInventory(prev => prev.map(item => {
      if (selectedStringIdSet.has(String(item.id))) {
        const updated = { ...item, updatedAt: nowIso };
        if (bulkUpdateQC) {
          updated.qcStatus = bulkQCValue;
          updated.qcUpdateDate = bulkQCDate;
        }
        if (bulkUpdateAcceptance) {
          updated.acceptanceStatus = bulkAcceptanceValue;
          updated.acceptanceUpdateDate = bulkAcceptanceDate;
        }
        if (bulkUpdateLocation) {
          updated.location = bulkLocationValue;
          updated.locationUpdateDate = bulkLocationDate;
        }
        return updated;
      }
      return item;
    }));
    
    alert(`อัปเดตข้อมูลสำเร็จสำหรับ ${selectedIds.length} รายการ`);
    setSelectedIds([]);
    setBulkUpdateQC(false);
    setBulkUpdateAcceptance(false);
    setBulkUpdateLocation(false);
    setBulkLocationValue('');
  };

  // Edit States for expanded row
  const [editQC, setEditQC] = useState('');
  const [editAcceptance, setEditAcceptance] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [editQCDate, setEditQCDate] = useState('');
  const [editAcceptanceDate, setEditAcceptanceDate] = useState('');
  const [editLocationDate, setEditLocationDate] = useState('');

  // Get unique items, locations, and agreement IDs for filter dropdowns
  const uniqueItems = useMemo(
    () => Array.from(new Set(inventory.map(i => i?.itemName).filter(Boolean))),
    [inventory]
  );
  const uniqueLocations = useMemo(
    () => Array.from(new Set(inventory.map(i => i?.location).filter(Boolean))),
    [inventory]
  );
  const uniqueAgreements = useMemo(
    () => Array.from(new Set(inventory.map(i => i?.agreementId).filter(Boolean))),
    [inventory]
  );

  const inventoryById = useMemo(() => {
    const map = new Map();
    inventory.forEach(item => {
      if (item) map.set(item.id, item);
    });
    return map;
  }, [inventory]);

  const deleteTargetLot = useMemo(
    () => (deleteLotId !== null ? inventoryById.get(deleteLotId) : null),
    [deleteLotId, inventoryById]
  );

  const handleUpdateStatus = (id) => {
    const nowIso = new Date().toISOString();
    setInventory(prev => prev.map(item => {
      if (String(item.id) === String(id)) {
        return {
          ...item,
          qcStatus: editQC,
          acceptanceStatus: editAcceptance,
          location: editLocation,
          remarks: editRemarks,
          qcUpdateDate: editQCDate,
          acceptanceUpdateDate: editAcceptanceDate,
          locationUpdateDate: editLocationDate,
          updatedAt: nowIso
        };
      }
      return item;
    }));
    alert("อัปเดตข้อมูลและวันที่เรียบร้อย");
  };

  const toggleExpand = (item) => {
    if (expandedRow === item.id) {
      setExpandedRow(null);
    } else {
      setExpandedRow(item.id);
      setEditQC(item.qcStatus || 'Quarantine');
      setEditAcceptance(item.acceptanceStatus || '');
      setEditLocation(item.location || '');
      setEditRemarks(item.remarks || '');
      setEditQCDate(item.qcUpdateDate || new Date().toISOString().split('T')[0]);
      setEditAcceptanceDate(item.acceptanceUpdateDate || new Date().toISOString().split('T')[0]);
      setEditLocationDate(item.locationUpdateDate || new Date().toISOString().split('T')[0]);
    }
  };

  const filteredInventory = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return inventory.filter(item => {
      if (!item) return false;
      const matchesSearch = !term ||
                          (item.itemName || '').toLowerCase().includes(term) ||
                          (item.supplierLot || '').toLowerCase().includes(term) ||
                          (item.inhouseLot || '').toLowerCase().includes(term) ||
                          (item.agreementId || '').toLowerCase().includes(term);
      
      const matchesQC = filterQC === 'All' || item.qcStatus === filterQC;
      const matchesAcceptance = filterAcceptance === 'All' || (item.acceptanceStatus || '') === filterAcceptance;
      const matchesItem = filterItem === 'All' || item.itemName === filterItem;

      let matchesDate = true;
      if (filterStartDate) {
        matchesDate = matchesDate && (item.date || '') >= filterStartDate;
      }
      if (filterEndDate) {
        matchesDate = matchesDate && (item.date || '') <= filterEndDate;
      }

      const matchesLocation = filterLocation === 'All' || item.location === filterLocation;
      
      let matchesQtyStatus = true;
      if (filterQtyStatus === 'InStock') {
        matchesQtyStatus = Number(item.remainingQty) > 0;
      } else if (filterQtyStatus === 'OutOfStock') {
        matchesQtyStatus = Number(item.remainingQty) <= 0;
      }

      const matchesAgreement = filterAgreement === 'All' || (item.agreementId || '') === filterAgreement;

      return matchesSearch && matchesQC && matchesAcceptance && matchesItem && matchesDate && matchesLocation && matchesQtyStatus && matchesAgreement;
    });
  }, [inventory, searchTerm, filterQC, filterAcceptance, filterItem, filterStartDate, filterEndDate, filterLocation, filterQtyStatus, filterAgreement]);

  const sortedInventory = useMemo(() => {
    return [...filteredInventory].sort((a, b) => {
      if (sortType === 'name-asc') {
        return (a.itemName || '').localeCompare(b.itemName || '', 'th');
      }
      if (sortType === 'name-desc') {
        return (b.itemName || '').localeCompare(a.itemName || '', 'th');
      }
      if (sortType === 'date-asc') {
        return (a.date || '').localeCompare(b.date || '');
      }
      if (sortType === 'date-desc') {
        return (b.date || '').localeCompare(a.date || '');
      }
      if (sortType === 'supplierLot-asc') {
        return (a.supplierLot || '').localeCompare(b.supplierLot || '', 'th');
      }
      if (sortType === 'supplierLot-desc') {
        return (b.supplierLot || '').localeCompare(a.supplierLot || '', 'th');
      }
      if (sortType === 'inhouseLot-asc') {
        return (a.inhouseLot || '').localeCompare(b.inhouseLot || '', 'th');
      }
      if (sortType === 'inhouseLot-desc') {
        return (b.inhouseLot || '').localeCompare(a.inhouseLot || '', 'th');
      }
      if (sortType === 'agreement-asc') {
        return (a.agreementId || '').localeCompare(b.agreementId || '', 'th');
      }
      if (sortType === 'agreement-desc') {
        return (b.agreementId || '').localeCompare(a.agreementId || '', 'th');
      }
      return 0;
    });
  }, [filteredInventory, sortType]);

  const effectivePageSize = pageSize === 'all' ? sortedInventory.length : Number(pageSize);
  const totalPages = pageSize === 'all' || effectivePageSize <= 0 ? 1 : Math.max(1, Math.ceil(sortedInventory.length / effectivePageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedInventory = useMemo(() => {
    if (pageSize === 'all') return sortedInventory;
    const start = (safeCurrentPage - 1) * effectivePageSize;
    return sortedInventory.slice(start, start + effectivePageSize);
  }, [sortedInventory, safeCurrentPage, effectivePageSize, pageSize]);

  const selectedTotals = useMemo(() => {
    const totalReceived = {};
    const totalRemaining = {};
    
    selectedIds.forEach(id => {
      const item = inventoryById.get(id);
      if (item && !item.isCancelled) {
        const unit = item.unit || 'ชิ้น';
        const received = Number(item.quantity) || 0;
        const remaining = Number(item.remainingQty) || 0;
        
        totalReceived[unit] = (totalReceived[unit] || 0) + received;
        totalRemaining[unit] = (totalRemaining[unit] || 0) + remaining;
      }
    });
    
    return {
      received: totalReceived,
      remaining: totalRemaining
    };
  }, [selectedIds, inventoryById]);

  const handleExportStockReport = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      
      // Sheet 1: สรุปสินค้าคงคลัง
      const summarySheet = workbook.addWorksheet('สรุปสินค้าคงคลัง');
      
      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      const headerFont = { color: { argb: 'FFFFFFFF' }, bold: true, size: 11 };
      
      // Title
      summarySheet.mergeCells('A1:F1');
      summarySheet.getCell('A1').value = 'รายงานสรุปยอดพัสดุคงคลัง (Inventory Summary Report)';
      summarySheet.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FF1E293B' } };
      
      summarySheet.mergeCells('A2:F2');
      const todayStr = new Date().toLocaleDateString('th-TH', { 
        year: 'numeric', month: 'long', day: 'numeric', 
        hour: '2-digit', minute: '2-digit' 
      });
      summarySheet.getCell('A2').value = `ข้อมูล ณ วันที่: ${todayStr}`;
      summarySheet.getCell('A2').font = { size: 11, italic: true };
      
      summarySheet.addRow([]); // Blank row
      
      // Headers
      const summaryHeaders = ['ลำดับ', 'ชื่อพัสดุ / Item Name', 'จำนวนคงเหลือในระบบ', 'หน่วย', 'จำนวนที่นับได้จริง (นับมือ)', 'หมายเหตุ / Note'];
      const headerRow = summarySheet.addRow(summaryHeaders);
      headerRow.eachCell(cell => {
        cell.fill = headerFill;
        cell.font = headerFont;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });
      headerRow.height = 26;
      
      // Calculate summary data
      const summaryMap = {};
      sortedInventory.forEach(item => {
        const qty = Number(item.remainingQty) || 0;
        if (qty > 0) {
          if (!summaryMap[item.itemName]) {
            summaryMap[item.itemName] = {
              name: item.itemName,
              qty: 0,
              unit: item.unit || 'ชิ้น'
            };
          }
          summaryMap[item.itemName].qty += qty;
        }
      });
      
      const summaryList = Object.values(summaryMap).sort((a, b) => a.name.localeCompare(b.name, 'th'));
      
      summaryList.forEach((item, index) => {
        const row = summarySheet.addRow([
          index + 1,
          item.name,
          item.qty,
          item.unit,
          '',
          ''
        ]);
        
        row.getCell(1).alignment = { horizontal: 'center' };
        row.getCell(2).alignment = { horizontal: 'left' };
        row.getCell(3).alignment = { horizontal: 'right' };
        row.getCell(3).numFmt = '#,##0';
        row.getCell(4).alignment = { horizontal: 'center' };
        
        row.eachCell(cell => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };
        });
      });
      
      summarySheet.getColumn(1).width = 8;
      summarySheet.getColumn(2).width = 45;
      summarySheet.getColumn(3).width = 25;
      summarySheet.getColumn(4).width = 12;
      summarySheet.getColumn(5).width = 28;
      summarySheet.getColumn(6).width = 30;
      
      // Sheet 2: รายการแยกตาม Lot & ที่เก็บ
      const lotSheet = workbook.addWorksheet('รายการแยกตาม Lot & ที่เก็บ');
      
      lotSheet.mergeCells('A1:L1');
      lotSheet.getCell('A1').value = 'รายงานสินค้าคงคลังแยกตาม Lot & ที่เก็บ (Inventory Details by Lot & Location)';
      lotSheet.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FF1E293B' } };
      
      lotSheet.mergeCells('A2:L2');
      lotSheet.getCell('A2').value = `ข้อมูล ณ วันที่: ${todayStr}`;
      lotSheet.getCell('A2').font = { size: 11, italic: true };
      
      lotSheet.addRow([]); // Blank row
      
      const lotHeaders = [
        'ลำดับ', 'ชื่อพัสดุ', 'Lot ผู้จัดจำหน่าย', 'QC Lot', 
        'เลขสัญญา', 'วันที่รับเข้า', 'ที่เก็บ', 'คงเหลือในระบบ', 'หน่วย', 
        'จำนวนที่นับได้จริง', 'สถานะ QC', 'หมายเหตุ'
      ];
      const lotHeaderRow = lotSheet.addRow(lotHeaders);
      lotHeaderRow.eachCell(cell => {
        cell.fill = headerFill;
        cell.font = headerFont;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });
      lotHeaderRow.height = 26;
      
      let lotIndex = 1;
      sortedInventory.forEach(item => {
        const qty = Number(item.remainingQty) || 0;
        if (qty > 0) {
          const row = lotSheet.addRow([
            lotIndex++,
            item.itemName,
            item.supplierLot || '-',
            item.inhouseLot || '-',
            item.agreementId || '-',
            formatDateToDDMMYYYY(item.date),
            item.location || '-',
            qty,
            item.unit || 'ชิ้น',
            '',
            item.qcStatus || 'Pass',
            ''
          ]);
          
          row.getCell(1).alignment = { horizontal: 'center' };
          row.getCell(2).alignment = { horizontal: 'left' };
          row.getCell(3).alignment = { horizontal: 'left' };
          row.getCell(4).alignment = { horizontal: 'left' };
          row.getCell(5).alignment = { horizontal: 'left' };
          row.getCell(6).alignment = { horizontal: 'center' };
          row.getCell(7).alignment = { horizontal: 'center' };
          row.getCell(8).alignment = { horizontal: 'right' };
          row.getCell(8).numFmt = '#,##0';
          row.getCell(9).alignment = { horizontal: 'center' };
          row.getCell(11).alignment = { horizontal: 'center' };
          
          row.eachCell(cell => {
            cell.border = {
              top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
            };
          });
        }
      });
      
      lotSheet.getColumn(1).width = 8;
      lotSheet.getColumn(2).width = 35;
      lotSheet.getColumn(3).width = 20;
      lotSheet.getColumn(4).width = 20;
      lotSheet.getColumn(5).width = 22;
      lotSheet.getColumn(6).width = 15;
      lotSheet.getColumn(7).width = 15;
      lotSheet.getColumn(8).width = 20;
      lotSheet.getColumn(9).width = 10;
      lotSheet.getColumn(10).width = 25;
      lotSheet.getColumn(11).width = 15;
      lotSheet.getColumn(12).width = 25;
      
      summarySheet.views = [{ showGridLines: true }];
      lotSheet.views = [{ showGridLines: true }];
      
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `nbc_stock_count_${new Date().toISOString().split('T')[0]}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      
    } catch (error) {
      console.error("Failed to generate stock report:", error);
      alert("ไม่สามารถสร้างไฟล์ Excel รายงานสต๊อกสินค้าคงคลังได้: " + error.message);
    }
  };

  return (
    <div>
      <div className="fade-in">
      <div className="page-header">
        <h1 className="page-title">ฐานข้อมูลคลังพัสดุ (Mod 1)</h1>
        <p className="page-subtitle">จัดการและติดตามสถานะพัสดุในคลัง</p>
      </div>

      <div className="glass card inventory-toolbar" style={{ marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.85rem 1rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="inventory-search-group" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flex: '1 1 320px', minWidth: '240px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flex: 1,
            minWidth: 0,
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid var(--glass-border)',
            borderRadius: '8px',
            padding: '0.2rem 0.65rem'
          }}>
            <Search size={18} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            <input 
              type="text" 
              placeholder="ค้นหาตามชื่อสินค้า หรือ Lot no..." 
              style={{ border: 'none', background: 'transparent', padding: '0.45rem 0.15rem', width: '100%', minWidth: 0, outline: 'none', fontSize: '0.9rem' }}
              value={searchTerm}
              onChange={(e) => updateSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => updateSearchTerm('')}
                title="ล้างคำค้นหา"
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.15rem', display: 'flex', alignItems: 'center', flexShrink: 0 }}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setIsCameraOpen(true)}
            style={{
              padding: '0.45rem 0.75rem',
              fontSize: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.15), rgba(99, 102, 241, 0.15))',
              border: '1px solid rgba(14, 165, 233, 0.35)',
              color: 'var(--accent-color, #0ea5e9)',
              fontWeight: 600,
              borderRadius: '8px',
              cursor: 'pointer'
            }}
            title="เปิดกล้องสแกนข้อความหรือ Lot ข้างกล่อง เพื่อค้นหาพัสดุอัตโนมัติ"
          >
            <Camera size={15} /> สแกนพัสดุ (AI)
          </button>
        </div>
        <div className="inventory-actions-group" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {refreshCloudData && (
            <button
              type="button"
              className="btn"
              style={{
                padding: '0.4rem 0.8rem',
                fontSize: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: isDataFromCache 
                  ? 'rgba(245, 158, 11, 0.15)' 
                  : 'rgba(255, 255, 255, 0.05)',
                borderColor: isDataFromCache 
                  ? 'rgba(245, 158, 11, 0.45)' 
                  : 'var(--glass-border)',
                color: isDataFromCache ? '#fbbf24' : 'var(--text-primary)',
                cursor: isRefreshing ? 'not-allowed' : 'pointer',
                fontWeight: isDataFromCache ? 600 : 400
              }}
              onClick={() => refreshCloudData(false)}
              disabled={isRefreshing}
              title={isDataFromCache ? "ขณะนี้ข้อมูลมาจากแคชในเครื่อง กดเพื่อดึงข้อมูลสดจากเซิร์ฟเวอร์คลาวด์" : "กดเพื่อดึงข้อมูลล่าสุดจากคลาวด์ทันที"}
            >
              <RefreshCw size={14} className={isRefreshing ? 'spin' : ''} />
              <span>
                {isRefreshing 
                  ? 'กำลังดึงข้อมูล...' 
                  : isDataFromCache 
                    ? '⚠️ ข้อมูลแคช (กดดึงล่าสุด)' 
                    : 'ดึงข้อมูลคลาวด์ล่าสุด'}
              </span>
            </button>
          )}
          <button
            className="btn btn-primary"
            style={{ 
              padding: '0.4rem 0.8rem', 
              fontSize: '0.75rem', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.4rem',
              backgroundColor: '#10b981',
              borderColor: '#10b981'
            }}
            onClick={handleExportStockReport}
          >
            <FileSpreadsheet size={16} />
            ออกรายงานคลังสินค้า (Excel)
          </button>
          {(searchTerm || filterQC !== 'All' || filterAcceptance !== 'All' || filterItem !== 'All' || filterStartDate || filterEndDate || filterLocation !== 'All' || filterQtyStatus !== 'All' || filterAgreement !== 'All' || sortType !== 'date-desc') && (
            <button 
              className="btn btn-secondary" 
              style={{ padding: '0.4rem 0.8rem', fontSize: '0.75rem' }}
              onClick={() => {
                setSearchTerm('');
                setFilterQC('All');
                setFilterAcceptance('All');
                setFilterItem('All');
                setFilterStartDate('');
                setFilterEndDate('');
                setFilterLocation('All');
                setFilterQtyStatus('All');
                setFilterAgreement('All');
                setSortType('date-desc');
                setCurrentPage(1);
              }}
            >
              ล้างตัวกรองทั้งหมด
            </button>
          )}
        </div>
      </div>

      <div className="glass card" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '1250px' }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              <th style={{ padding: '0.6rem 0.8rem', width: '40px', textAlign: 'center' }}>
                <input 
                  type="checkbox"
                  style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                  checked={paginatedInventory.length > 0 && paginatedInventory.every(item => selectedIdSet.has(item.id))}
                  onChange={() => {
                    const pageIds = paginatedInventory.map(item => item.id);
                    const allSelected = pageIds.length > 0 && pageIds.every(id => selectedIdSet.has(id));
                    if (allSelected) {
                      const pageIdSet = new Set(pageIds);
                      setSelectedIds(prev => prev.filter(id => !pageIdSet.has(id)));
                    } else {
                      setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])));
                    }
                  }}
                />
              </th>
              <th style={{ padding: '0.6rem 0.8rem', minWidth: '120px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>วันที่รับ (ช่วง)</span>
                  <select 
                    value={sortType.startsWith('date-') ? sortType : 'date-desc'} 
                    onChange={(e) => updateSortType(e.target.value)}
                    style={{ 
                      width: 'fit-content', 
                      padding: '0 0.2rem', 
                      fontSize: '0.65rem', 
                      height: '20px', 
                      background: 'var(--input-bg)', 
                      color: 'var(--accent-color)', 
                      border: '1px solid var(--glass-border)', 
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: 'bold',
                      marginTop: '0.1rem',
                      marginBottom: '0.2rem'
                    }}
                  >
                    <option value="date-desc">ล่าสุดอยู่บน 🔽</option>
                    <option value="date-asc">เก่าสุดอยู่บน 🔼</option>
                  </select>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', width: '100%' }}>
                    <input 
                      type="date" 
                      value={filterStartDate} 
                      onChange={(e) => updateFilterStartDate(e.target.value)} 
                      style={{ padding: '0.2rem', fontSize: '0.65rem', height: '24px', width: '100%', maxWidth: '105px', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }} 
                    />
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', paddingLeft: '0.1rem' }}>ถึง</span>
                    <input 
                      type="date" 
                      value={filterEndDate} 
                      onChange={(e) => updateFilterEndDate(e.target.value)} 
                      style={{ padding: '0.2rem', fontSize: '0.65rem', height: '24px', width: '100%', maxWidth: '105px', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }} 
                    />
                  </div>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>รายการสินค้า</span>
                  <select 
                    value={sortType.startsWith('name-') ? sortType : 'none'} 
                    onChange={(e) => {
                      const val = e.target.value;
                      updateSortType(val === 'none' ? 'date-desc' : val);
                    }}
                    style={{ 
                      width: 'fit-content', 
                      padding: '0 0.2rem', 
                      fontSize: '0.65rem', 
                      height: '20px', 
                      background: 'var(--input-bg)', 
                      color: 'var(--accent-color)', 
                      border: '1px solid var(--glass-border)', 
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: 'bold',
                      marginTop: '0.1rem',
                      marginBottom: '0.2rem'
                    }}
                  >
                    <option value="none">เรียงปกติ ↕️</option>
                    <option value="name-asc">ก-ฮ / A-Z 🔼</option>
                    <option value="name-desc">ฮ-ก / Z-A 🔽</option>
                  </select>
                  <select 
                    value={filterItem} 
                    onChange={(e) => updateFilterItem(e.target.value)}
                    style={{ padding: '0.2rem', fontSize: '0.7rem', height: '24px', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px', width: '100%', minWidth: '150px' }}
                  >
                    <option value="All">ทั้งหมด</option>
                    {uniqueItems.map(name => <option key={name} value={name}>{name}</option>)}
                  </select>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Supplier Lot</span>
                  <select 
                    value={sortType.startsWith('supplierLot-') ? sortType : 'none'} 
                    onChange={(e) => {
                      const val = e.target.value;
                      updateSortType(val === 'none' ? 'date-desc' : val);
                    }}
                    style={{ 
                      width: 'fit-content', 
                      padding: '0 0.2rem', 
                      fontSize: '0.65rem', 
                      height: '20px', 
                      background: 'var(--input-bg)', 
                      color: 'var(--accent-color)', 
                      border: '1px solid var(--glass-border)', 
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: 'bold',
                      marginTop: '0.1rem'
                    }}
                  >
                    <option value="none">เรียงปกติ ↕️</option>
                    <option value="supplierLot-asc">A-Z 🔼</option>
                    <option value="supplierLot-desc">Z-A 🔽</option>
                  </select>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>QC Lot</span>
                  <select 
                    value={sortType.startsWith('inhouseLot-') ? sortType : 'none'} 
                    onChange={(e) => {
                      const val = e.target.value;
                      updateSortType(val === 'none' ? 'date-desc' : val);
                    }}
                    style={{ 
                      width: 'fit-content', 
                      padding: '0 0.2rem', 
                      fontSize: '0.65rem', 
                      height: '20px', 
                      background: 'var(--input-bg)', 
                      color: 'var(--accent-color)', 
                      border: '1px solid var(--glass-border)', 
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: 'bold',
                      marginTop: '0.1rem'
                    }}
                  >
                    <option value="none">เรียงปกติ ↕️</option>
                    <option value="inhouseLot-asc">A-Z 🔼</option>
                    <option value="inhouseLot-desc">Z-A 🔽</option>
                  </select>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>เลขสัญญา</span>
                  <select 
                    value={sortType.startsWith('agreement-') ? sortType : 'none'} 
                    onChange={(e) => {
                      const val = e.target.value;
                      updateSortType(val === 'none' ? 'date-desc' : val);
                    }}
                    style={{ 
                      width: 'fit-content', 
                      padding: '0 0.2rem', 
                      fontSize: '0.65rem', 
                      height: '20px', 
                      background: 'var(--input-bg)', 
                      color: 'var(--accent-color)', 
                      border: '1px solid var(--glass-border)', 
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: 'bold',
                      marginTop: '0.1rem'
                    }}
                  >
                    <option value="none">เรียงปกติ ↕️</option>
                    <option value="agreement-asc">A-Z 🔼</option>
                    <option value="agreement-desc">Z-A 🔽</option>
                  </select>
                  <select 
                    value={filterAgreement} 
                    onChange={(e) => updateFilterAgreement(e.target.value)}
                    style={{ padding: '0.2rem', fontSize: '0.7rem', height: '24px', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px', minWidth: '90px' }}
                  >
                    <option value="All">ทั้งหมด</option>
                    <option value="">ไม่มีสัญญา</option>
                    {uniqueAgreements.map(ag => <option key={ag} value={ag}>{ag}</option>)}
                  </select>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>สถานะ QC</span>
                  <select 
                    value={filterQC} 
                    onChange={(e) => updateFilterQC(e.target.value)}
                    style={{ padding: '0.2rem', fontSize: '0.7rem', height: '24px', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px', minWidth: '90px' }}
                  >
                    <option value="All">ทั้งหมด</option>
                    <option value="Pass">Pass</option>
                    <option value="Quarantine">Quarantine</option>
                    <option value="Reject">Reject</option>
                  </select>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>ที่เก็บ</span>
                  <select 
                    value={filterLocation} 
                    onChange={(e) => updateFilterLocation(e.target.value)}
                    style={{ padding: '0.2rem', fontSize: '0.7rem', height: '24px', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px', minWidth: '90px' }}
                  >
                    <option value="All">ทั้งหมด</option>
                    {uniqueLocations.map(loc => <option key={loc} value={loc}>{loc}</option>)}
                  </select>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>คงเหลือ / จำนวนรับ</span>
                  <select 
                    value={filterQtyStatus} 
                    onChange={(e) => updateFilterQtyStatus(e.target.value)}
                    style={{ padding: '0.2rem', fontSize: '0.7rem', height: '24px', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px', minWidth: '90px' }}
                  >
                    <option value="All">ทั้งหมด</option>
                    <option value="InStock">มีคงเหลือ (&gt; 0)</option>
                    <option value="OutOfStock">สินค้าหมด (= 0)</option>
                  </select>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>สถานะจัดซื้อ / วางบิล</span>
                  <select 
                    value={filterAcceptance} 
                    onChange={(e) => updateFilterAcceptance(e.target.value)}
                    style={{ padding: '0.2rem', fontSize: '0.7rem', height: '24px', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px', minWidth: '110px' }}
                  >
                    <option value="All">ทั้งหมด</option>
                    <option value="">ยังไม่ได้วางบิล</option>
                    <option value="Pending">รอการตรวจรับ</option>
                    <option value="Accepted">ตรวจรับผ่าน</option>
                    <option value="Rejected">ปฏิเสธการรับ</option>
                  </select>
                </div>
              </th>
              <th style={{ padding: '0.6rem 0.8rem', minWidth: '150px', whiteSpace: 'nowrap' }}>จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {sortedInventory.length === 0 ? (
              <tr><td colSpan="11" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>ไม่มีข้อมูลพัสดุ</td></tr>
            ) : (
              paginatedInventory.map((item) => (
                <React.Fragment key={item.id}>
                  <tr style={{ borderBottom: '1px solid var(--glass-border)', cursor: 'pointer', opacity: item.isCancelled ? 0.55 : 1 }}>
                    <td style={{ padding: '0.6rem 0.8rem', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                      <input 
                        type="checkbox"
                        style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                        checked={selectedIdSet.has(item.id)}
                        onChange={() => toggleSelectRow(item.id)}
                      />
                    </td>
                    <td style={{ padding: '0.6rem 0.8rem' }}>{formatDateToDDMMYYYY(item.date)}</td>
                    <td style={{ padding: '0.6rem 0.8rem', fontWeight: 600 }}>{item.itemName}</td>
                    <td style={{ padding: '0.6rem 0.8rem' }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>{item.supplierLot}</div>
                    </td>
                    <td style={{ padding: '0.6rem 0.8rem' }}>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{item.inhouseLot}</div>
                    </td>
                    <td style={{ padding: '0.6rem 0.8rem' }}>
                      {item.agreementId ? (
                        <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--accent-color)' }}>{item.agreementId}</span>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>-</span>
                      )}
                    </td>
                    <td style={{ padding: '0.6rem 0.8rem' }}>
                      {item.isCancelled ? (
                        <span className="status-badge" style={{ backgroundColor: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>ยกเลิกแล้ว</span>
                      ) : (
                        <span className={`status-badge status-${(item.qcStatus || 'Quarantine').toLowerCase()}`}>{item.qcStatus || 'Quarantine'}</span>
                      )}
                      {item.qcUpdateDate && <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Update: {formatDateToDDMMYYYY(item.qcUpdateDate)}</div>}
                    </td>
                    <td style={{ padding: '0.6rem 0.8rem' }}>
                      <div style={{ fontWeight: 600 }}>{item.location}</div>
                      {item.locationUpdateDate && <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Update: {formatDateToDDMMYYYY(item.locationUpdateDate)}</div>}
                    </td>
                    <td style={{ padding: '0.6rem 0.8rem' }}>
                      <div style={{ fontWeight: 700 }}>
                        {item.isCancelled ? (
                          <span style={{ textDecoration: 'line-through', opacity: 0.6 }}>{item.remainingQty}</span>
                        ) : (
                          item.remainingQty
                        )}{' '}
                        <span style={{ fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-muted)' }}>{item.unit || 'ชิ้น'}</span>
                        <span style={{ fontWeight: 400, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {' '}
                          /{' '}
                          {item.isCancelled ? (
                            <span style={{ textDecoration: 'line-through', opacity: 0.6 }}>{item.quantity}</span>
                          ) : (
                            item.quantity
                          )}{' '}
                          {item.unit || 'ชิ้น'}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: '0.6rem 0.8rem' }}>
                      <AcceptanceBadge status={item.acceptanceStatus} />
                      {item.acceptanceUpdateDate && <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Update: {formatDateToDDMMYYYY(item.acceptanceUpdateDate)}</div>}
                    </td>
                    <td style={{ padding: '0.6rem 0.8rem', whiteSpace: 'nowrap' }}>
                      <button 
                        className="btn btn-secondary" 
                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        onClick={() => toggleExpand(item)}
                      >
                        {expandedRow === item.id ? <ChevronUp size={16} /> : <Settings size={16} />}
                        {expandedRow === item.id ? "ปิด" : "แก้ไข/ประวัติ"}
                      </button>
                    </td>
                  </tr>
                  
                  {expandedRow === item.id && (
                    <tr style={{ background: 'rgba(255,255,255,0.02)' }}>
                      <td colSpan="11" style={{ padding: '1.5rem' }}>
                        <div className="responsive-grid-2col">
                          {/* Edit Status Section */}
                          <div className="glass card" style={{ padding: '1.2rem' }}>
                            <h4 style={{ marginBottom: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <Settings size={18} color="var(--accent-color)" /> แก้ไขสถานะพัสดุ
                            </h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.8rem', borderRadius: '8px' }}>
                                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>ส่วนจัดการ QC</label>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                  <select 
                                    value={editQC} 
                                    onChange={(e) => setEditQC(e.target.value)}
                                    style={{ flex: 1 }}
                                  >
                                    <option value="Pass">Pass</option>
                                    <option value="Quarantine">Quarantine</option>
                                    <option value="Reject">Reject</option>
                                  </select>
                                  <input 
                                    type="date" 
                                    value={editQCDate} 
                                    onChange={(e) => setEditQCDate(e.target.value)}
                                    style={{ flex: 1.2, fontSize: '0.8rem' }}
                                  />
                                </div>
                              </div>

                              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.8rem', borderRadius: '8px' }}>
                                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>ส่วนจัดการสถานะจัดซื้อ / ตรวจรับ</label>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                  <select 
                                    value={editAcceptance} 
                                    onChange={(e) => setEditAcceptance(e.target.value)}
                                    style={{ flex: 1 }}
                                  >
                                    <option value="">ยังไม่ได้วางบิล</option>
                                    <option value="Pending">รอการตรวจรับ</option>
                                    <option value="Accepted">ตรวจรับผ่าน</option>
                                    <option value="Rejected">ปฏิเสธการรับ</option>
                                  </select>
                                  <input 
                                    type="date" 
                                    value={editAcceptanceDate} 
                                    onChange={(e) => setEditAcceptanceDate(e.target.value)}
                                    style={{ flex: 1.2, fontSize: '0.8rem' }}
                                  />
                                </div>
                              </div>

                              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.8rem', borderRadius: '8px' }}>
                                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>ส่วนจัดการสถานที่เก็บ</label>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                  <input 
                                    type="text"
                                    placeholder="สถานที่เก็บ..."
                                    value={editLocation} 
                                    onChange={(e) => setEditLocation(e.target.value)}
                                    style={{ flex: 1 }}
                                  />
                                  <input 
                                    type="date" 
                                    value={editLocationDate} 
                                    onChange={(e) => setEditLocationDate(e.target.value)}
                                    style={{ flex: 1.2, fontSize: '0.8rem' }}
                                  />
                                </div>
                              </div>
                              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.8rem', borderRadius: '8px' }}>
                                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>หมายเหตุ</label>
                                <textarea 
                                  placeholder="พิมพ์หมายเหตุหรือข้อมูลบันทึกเพิ่มเติมที่นี่..."
                                  value={editRemarks}
                                  onChange={(e) => setEditRemarks(e.target.value)}
                                  rows={2}
                                  style={{ 
                                    width: '100%', 
                                    background: 'var(--input-bg)', 
                                    color: 'var(--text-primary)', 
                                    border: '1px solid var(--glass-border)', 
                                    borderRadius: '4px',
                                    padding: '0.5rem',
                                    fontSize: '0.8rem',
                                    resize: 'vertical',
                                    outline: 'none',
                                    fontFamily: 'inherit'
                                  }}
                                />
                              </div>
                              <button 
                                className="btn btn-primary" 
                                style={{ 
                                  width: '100%', 
                                  justifyContent: 'center', 
                                  marginTop: '0.5rem',
                                  opacity: isSyncing ? 0.65 : 1,
                                  cursor: isSyncing ? 'not-allowed' : 'pointer'
                                }}
                                onClick={() => handleUpdateStatus(item.id)}
                                disabled={isSyncing}
                              >
                                {isSyncing ? (
                                  <>
                                    <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                                    <span>กำลังซิงค์ข้อมูล... (Loading)</span>
                                  </>
                                ) : (
                                  <>
                                    <Save size={16} /> 
                                    <span>อัปเดตสถานะ</span>
                                  </>
                                )}
                              </button>

                              <button 
                                type="button"
                                className="btn" 
                                style={{ 
                                  width: '100%', 
                                  justifyContent: 'center', 
                                  marginTop: '0.75rem', 
                                  borderColor: 'rgba(239, 68, 68, 0.4)', 
                                  color: 'var(--danger)',
                                  background: 'rgba(239, 68, 68, 0.05)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.5rem'
                                }}
                                onClick={() => {
                                  setDeleteLotId(item.id);
                                  setDeletePassword('');
                                  setDeleteError('');
                                }}
                              >
                                <Trash2 size={16} /> ลบ Lot พัสดุนี้อย่างถาวร
                              </button>
                            </div>
                          </div>

                          {/* History Section */}
                          <div className="glass card" style={{ padding: '1.2rem' }}>
                            <h4 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <History size={18} color="var(--accent-secondary)" /> ประวัติการตัดจ่ายพัสดุ
                            </h4>
                            <div style={{ maxHeight: '250px', overflowY: 'auto' }}>
                              {item.withdrawals && item.withdrawals.length > 0 ? (
                                <table style={{ width: '100%', fontSize: '0.9rem' }}>
                                  <thead>
                                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--glass-border)' }}>
                                      <th style={{ padding: '0.75rem' }}>วันที่ตัดจ่าย</th>
                                      <th style={{ padding: '0.75rem' }}>จำนวนที่ตัด</th>
                                      <th style={{ padding: '0.75rem' }}>เหตุผลการตัด</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {item.withdrawals.map(w => (
                                      <tr key={w.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)', opacity: w.isCancelled ? 0.55 : 1 }}>
                                        <td style={{ padding: '0.75rem' }}>{formatDateToDDMMYYYY(w.date)}</td>
                                        <td style={{ padding: '0.75rem', color: 'var(--danger)', fontWeight: 600 }}>
                                          {w.isCancelled ? (
                                            <span style={{ textDecoration: 'line-through', opacity: 0.6 }}>-{w.amount}</span>
                                          ) : (
                                            `-${w.amount}`
                                          )}{' '}
                                          {item.unit || 'ชิ้น'}
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>
                                          {w.isCancelled ? (
                                            <span style={{ color: '#ef4444', fontWeight: '500' }}>
                                              (ยกเลิกการตัดจ่าย) {w.reason || ''}
                                            </span>
                                          ) : (
                                            w.reason
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              ) : (
                                <p style={{ color: 'var(--text-muted)', padding: '1rem', textAlign: 'center' }}>ยังไม่มีประวัติการตัดจ่าย</p>
                              )}
                            </div>
                          </div>
                        </div>
                        <div style={{ marginTop: '1.5rem', padding: '1rem', borderTop: '1px solid var(--glass-border)', fontSize: '0.85rem' }}>
                          <span style={{ color: 'var(--text-muted)' }}>หมายเหตุ:</span> {item.remarks || 'ไม่มีหมายเหตุ'}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
        <Pagination
          currentPage={safeCurrentPage}
          totalItems={sortedInventory.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          itemName="Lot พัสดุ"
        />
        <div style={{ 
          padding: '0.5rem 1rem', 
          fontSize: '0.76rem', 
          color: 'var(--text-muted)', 
          borderTop: '1px solid var(--glass-border)',
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Cloud size={14} color={isDataFromCache ? '#f59e0b' : '#10b981'} />
            <span>
              {isDataFromCache ? (
                <span style={{ color: '#fbbf24', fontWeight: 600 }}>
                  ⚠️ ข้อมูลบนอุปกรณ์นี้ยังเป็นข้อมูลแคชในเครื่อง (กำลังรอซิงค์หรือมีดีเลย์จากเครือข่าย)
                </span>
              ) : (
                <span>
                  สถานะข้อมูล: <strong style={{ color: '#10b981' }}>ซิงค์คลาวด์ล่าสุดแล้ว</strong> {lastCloudSync ? `(ซิงค์เมื่อ: ${formatSyncDateTime(lastCloudSync)})` : ''}
                </span>
              )}
            </span>
          </div>
          {refreshCloudData && (
            <button
              type="button"
              onClick={() => refreshCloudData(false)}
              disabled={isRefreshing}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent-color, #0ea5e9)',
                fontSize: '0.75rem',
                cursor: isRefreshing ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.2rem 0.4rem',
                fontWeight: 600
              }}
            >
              <RefreshCw size={12} className={isRefreshing ? 'spin' : ''} />
              <span>{isRefreshing ? 'กำลังดึงข้อมูลล่าสุด...' : 'ดึงข้อมูลสดจากคลาวด์ทันที'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Spacing block to prevent bulk panel from covering table rows when scrolling */}
      {selectedIds.length > 0 && (
        <div style={{ height: '220px' }} />
      )}
    </div>

    {/* Deletion Warning Modal */}
      {deleteLotId !== null && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 9999
        }}>
          <div className="glass card" style={{
            maxWidth: '550px',
            width: '90%',
            padding: '2.5rem',
            border: '1px solid var(--danger)',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5)'
          }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--danger)', marginBottom: '1.25rem' }}>
              <AlertTriangle size={24} /> ยืนยันการลบข้อมูล Lot พัสดุ
            </h3>
            
            <div style={{
              background: 'rgba(239, 68, 68, 0.08)',
              color: 'var(--danger)',
              padding: '1rem',
              borderRadius: '8px',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              fontSize: '0.88rem',
              lineHeight: '1.5',
              marginBottom: '1.5rem'
            }}>
              <strong>คำเตือน (สำคัญ ⚠️):</strong> การลบข้อมูล Lot นี้จะลบประวัติการรับเข้าและยอดคงเหลือของ Lot นี้ออกจากระบบทั้งหมดอย่างถาวร ไม่สามารถกู้คืนได้ และหากเคยมีประวัติการตัดจ่ายพัสดุจาก Lot นี้ ข้อมูลจะยังคงอยู่แต่ Lot อ้างอิงจะหายไป
            </div>

            <p style={{ fontSize: '0.9rem', marginBottom: '1rem', color: 'var(--text-secondary)' }}>
              {isAdmin ? (
                <>คุณมีสิทธิ์ <strong>ผู้ดูแลระบบ (Admin)</strong> สามารถกดยืนยันเพื่อลบ Lot: <strong>{deleteTargetLot?.itemName} (Lot: {deleteTargetLot?.supplierLot || deleteTargetLot?.inhouseLot})</strong></>
              ) : (
                <>กรุณากรอกรหัสผ่านเพื่อยืนยันการลบ Lot: <strong>{deleteTargetLot?.itemName} (Lot: {deleteTargetLot?.supplierLot || deleteTargetLot?.inhouseLot})</strong></>
              )}
            </p>

            <form onSubmit={(e) => {
              e.preventDefault();
              if (isAdmin || deletePassword === '5640502' || deletePassword.toUpperCase() === 'DELETE') {
                setInventory(prev => prev.filter(item => item.id !== deleteLotId));
                setExpandedRow(null);
                setDeleteLotId(null);
                alert("ลบข้อมูล Lot พัสดุเรียบร้อยแล้ว");
              } else {
                setDeleteError('รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
                setDeletePassword('');
              }
            }} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {!isAdmin && (
                <input 
                  type="password"
                  placeholder="กรอกรหัสผ่าน..."
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  style={{
                    width: '100%',
                    textAlign: 'center',
                    letterSpacing: '0.2rem',
                    fontSize: '1.1rem',
                    fontWeight: 'bold',
                    background: 'var(--input-bg)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '4px',
                    padding: '0.5rem'
                  }}
                  autoFocus
                />
              )}

              {deleteError && (
                <div style={{ color: 'var(--danger)', fontSize: '0.85rem', fontWeight: 600, textAlign: 'center' }}>
                  {deleteError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '0.5rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1.25rem' }}>
                <button 
                  type="button"
                  className="btn btn-secondary" 
                  onClick={() => setDeleteLotId(null)}
                >
                  ยกเลิก
                </button>
                <button 
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    background: 'var(--danger)',
                    borderColor: 'var(--danger)',
                    color: '#fff'
                  }}
                >
                  ยืนยันการลบ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sticky Bulk Update Panel */}
      {selectedIds.length > 0 && (
        <div style={{
          position: 'fixed',
          bottom: '1.5rem',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '95%',
          maxWidth: '1200px',
          background: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(14, 165, 233, 0.35)',
          borderRadius: '12px',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5), 0 10px 10px -5px rgba(0,0,0,0.4)',
          padding: '1.25rem 1.5rem',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          animation: 'slideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)'
        }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span style={{ 
                background: 'var(--accent-color, #0ea5e9)', 
                color: '#fff', 
                padding: '0.2rem 0.6rem', 
                borderRadius: '20px', 
                fontSize: '0.8rem', 
                fontWeight: 'bold' 
              }}>
                เลือกแล้ว {selectedIds.length} รายการ
              </span>
              {Object.keys(selectedTotals.received).length > 0 && (
                <span style={{ 
                  color: 'rgba(255,255,255,0.85)', 
                  fontSize: '0.8rem', 
                  background: 'rgba(255, 255, 255, 0.08)', 
                  padding: '0.2rem 0.65rem', 
                  borderRadius: '6px', 
                  fontWeight: '500' 
                }}>
                  รวมจำนวนรับ: <strong style={{ color: '#38bdf8' }}>{Object.entries(selectedTotals.received).map(([unit, val]) => `${val.toLocaleString()} ${unit}`).join(', ')}</strong> | คงเหลือ: <strong style={{ color: '#34d399' }}>{Object.entries(selectedTotals.remaining).map(([unit, val]) => `${val.toLocaleString()} ${unit}`).join(', ')}</strong>
                </span>
              )}
              <h3 style={{ fontSize: '1rem', margin: 0, fontWeight: 'bold', color: '#fff' }}>
                จัดการสถานะแบบกลุ่ม (Bulk Update)
              </h3>
            </div>
            <button 
              className="btn btn-secondary" 
              style={{ padding: '0.25rem 0.75rem', fontSize: '0.75rem' }}
              onClick={() => setSelectedIds([])}
            >
              ยกเลิกการเลือกทั้งหมด
            </button>
          </div>

          {/* Form Content */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', alignItems: 'flex-start' }}>
            {/* QC Option */}
            <div style={{ 
              flex: '1', 
              minWidth: '280px', 
              background: 'rgba(255,255,255,0.02)', 
              padding: '0.75rem 1rem', 
              borderRadius: '8px', 
              border: bulkUpdateQC ? '1px solid rgba(14, 165, 233, 0.3)' : '1px solid var(--glass-border)' 
            }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontWeight: 600, color: '#fff', cursor: 'pointer', marginBottom: '0.5rem' }}>
                <input 
                  type="checkbox" 
                  checked={bulkUpdateQC} 
                  onChange={(e) => setBulkUpdateQC(e.target.checked)} 
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                อัปเดตสถานะ QC
              </label>
              {bulkUpdateQC && (
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <select 
                    value={bulkQCValue} 
                    onChange={(e) => setBulkQCValue(e.target.value)}
                    style={{ flex: 1, padding: '0.35rem', fontSize: '0.8rem', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }}
                  >
                    <option value="Pass">Pass</option>
                    <option value="Quarantine">Quarantine</option>
                    <option value="Reject">Reject</option>
                  </select>
                  <input 
                    type="date" 
                    value={bulkQCDate} 
                    onChange={(e) => setBulkQCDate(e.target.value)}
                    style={{ flex: 1.2, padding: '0.35rem', fontSize: '0.8rem', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }}
                  />
                </div>
              )}
            </div>

            {/* Acceptance Option */}
            <div style={{ 
              flex: '1', 
              minWidth: '280px', 
              background: 'rgba(255,255,255,0.02)', 
              padding: '0.75rem 1rem', 
              borderRadius: '8px', 
              border: bulkUpdateAcceptance ? '1px solid rgba(14, 165, 233, 0.3)' : '1px solid var(--glass-border)' 
            }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontWeight: 600, color: '#fff', cursor: 'pointer', marginBottom: '0.5rem' }}>
                <input 
                  type="checkbox" 
                  checked={bulkUpdateAcceptance} 
                  onChange={(e) => setBulkUpdateAcceptance(e.target.checked)} 
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                อัปเดตสถานะจัดซื้อ / วางบิล
              </label>
              {bulkUpdateAcceptance && (
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <select 
                    value={bulkAcceptanceValue} 
                    onChange={(e) => setBulkAcceptanceValue(e.target.value)}
                    style={{ flex: 1, padding: '0.35rem', fontSize: '0.8rem', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }}
                  >
                    <option value="">ยังไม่ได้วางบิล</option>
                    <option value="Pending">รอการตรวจรับ</option>
                    <option value="Accepted">ตรวจรับผ่าน</option>
                    <option value="Rejected">ปฏิเสธการรับ</option>
                  </select>
                  <input 
                    type="date" 
                    value={bulkAcceptanceDate} 
                    onChange={(e) => setBulkAcceptanceDate(e.target.value)}
                    style={{ flex: 1.2, padding: '0.35rem', fontSize: '0.8rem', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }}
                  />
                </div>
              )}
            </div>

            {/* Location Option */}
            <div style={{ 
              flex: '1', 
              minWidth: '280px', 
              background: 'rgba(255,255,255,0.02)', 
              padding: '0.75rem 1rem', 
              borderRadius: '8px', 
              border: bulkUpdateLocation ? '1px solid rgba(14, 165, 233, 0.3)' : '1px solid var(--glass-border)' 
            }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontWeight: 600, color: '#fff', cursor: 'pointer', marginBottom: '0.5rem' }}>
                <input 
                  type="checkbox" 
                  checked={bulkUpdateLocation} 
                  onChange={(e) => setBulkUpdateLocation(e.target.checked)} 
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                อัปเดตสถานที่เก็บ
              </label>
              {bulkUpdateLocation && (
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <input 
                    type="text" 
                    placeholder="สถานที่เก็บ..." 
                    value={bulkLocationValue} 
                    onChange={(e) => setBulkLocationValue(e.target.value)}
                    style={{ flex: 1, padding: '0.35rem', fontSize: '0.8rem', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }}
                  />
                  <input 
                    type="date" 
                    value={bulkLocationDate} 
                    onChange={(e) => setBulkLocationDate(e.target.value)}
                    style={{ flex: 1.2, padding: '0.35rem', fontSize: '0.8rem', background: 'var(--input-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--glass-border)', paddingTop: '0.75rem', marginTop: '0.25rem' }}>
            <button 
              className="btn btn-secondary" 
              onClick={() => {
                setSelectedIds([]);
                setBulkUpdateQC(false);
                setBulkUpdateAcceptance(false);
                setBulkUpdateLocation(false);
                setBulkLocationValue('');
              }}
            >
              ยกเลิก
            </button>
            <button 
              className="btn btn-primary" 
              onClick={handleBulkUpdate}
              disabled={isSyncing}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.5rem',
                opacity: isSyncing ? 0.65 : 1,
                cursor: isSyncing ? 'not-allowed' : 'pointer'
              }}
            >
              {isSyncing ? (
                <>
                  <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                  <span>กำลังซิงค์ข้อมูล... (Loading)</span>
                </>
              ) : (
                <>
                  <Save size={16} /> 
                  <span>บันทึกการอัปเดตกลุ่ม</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
      {/* Smart Camera Scanner Modal */}
      <SmartCameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onSelectMatch={(keyword) => {
          updateSearchTerm(keyword);
        }}
        inventory={inventory}
        items={items}
      />
    </div>
  );
};

export default Inventory;
