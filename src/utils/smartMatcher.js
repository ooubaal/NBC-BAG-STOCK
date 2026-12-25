/**
 * Smart Fuzzy Matcher for NBC Stock
 * Matches OCR scanned text from camera against warehouse inventory & registered items
 * Computes probability/confidence scores (0-99%) based on lot numbers, agreements, and item names.
 */

// Calculate Levenshtein distance between two strings
function levenshteinDistance(s1, s2) {
  const m = s1.length;
  const n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

// Normalized similarity between 0 and 1
function stringSimilarity(s1, s2) {
  if (!s1 || !s2) return 0;
  const clean1 = s1.trim().toLowerCase();
  const clean2 = s2.trim().toLowerCase();
  if (clean1 === clean2) return 1;
  const maxLen = Math.max(clean1.length, clean2.length);
  if (maxLen === 0) return 1;
  const dist = levenshteinDistance(clean1, clean2);
  return Math.max(0, 1 - dist / maxLen);
}

// Normalize lot strings (e.g. "RC-0019", "RC 0019", "rc0019" -> "rc0019")
function normalizeLotCode(str) {
  if (!str) return '';
  return String(str).toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Extract potential lot codes from OCR text (e.g. RC-0019, TC-0040, 26HK025, MP-0063)
function extractLotCandidates(text) {
  if (!text) return [];
  const matches = text.match(/[a-z]{1,4}[-\s/]?\d{2,6}|[0-9]{2}[a-z]{2,4}\d{2,4}/gi) || [];
  return Array.from(new Set(matches.map(m => normalizeLotCode(m)).filter(m => m.length >= 4)));
}

// Extract high-signal label values after "Item:", "Lot No.:", "Material:" etc.
function extractLabeledKeywords(text) {
  if (!text) return '';
  const lines = text.split(/\r?\n/);
  const extracted = [];
  for (const line of lines) {
    const m = line.match(/(?:item|product|description|material|lot\s*no\.?|batch)\s*[:：-]?\s*(.+)/i);
    if (m && m[1]) {
      extracted.push(m[1].trim());
    }
  }
  return extracted.join(' ').toLowerCase();
}

// Clean and tokenize text into meaningful words (ignores pure short numbers)
function tokenize(text, includeShortNumbers = false) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0E00-\u0E7F/.-]+/g, ' ')
    .split(/\s+/)
    .filter(t => {
      if (t.length < 2) return false;
      // Ignore pure numbers <= 3 digits unless explicitly requested (prevents "15", "27", "55" false positives)
      if (!includeShortNumbers && /^\d{1,3}$/.test(t)) return false;
      return true;
    });
}

const STOP_WORDS = new Set([
  'mm', 'cm', 'pcs', 'pc', 'qty', 'quantity', 'lot', 'no', 'mfd', 'exp',
  'date', 'mold', 'number', 'made', 'in', 'thailand', 'co', 'ltd', 'inc',
  'medical', 'technology', 'and', 'or', 'for', 'the', 'with', 'size', 'item',
  'material', 'box', 'pack', 'unit', 'pcs.'
]);

/**
 * Match scanned text against inventory lots and registered items
 * @param {string} rawScannedText - Raw text output from OCR
 * @param {Array} inventory - List of inventory items
 * @param {Array} registeredItems - List of items in ProductRegistry
 * @returns {Array} Ranked list of matched items with confidence scores
 */
export function matchScannedText(rawScannedText, inventory = [], registeredItems = []) {
  if (!rawScannedText || typeof rawScannedText !== 'string' || !rawScannedText.trim()) {
    return [];
  }

  const cleanScanned = rawScannedText.trim().toLowerCase();
  const compactScanned = normalizeLotCode(cleanScanned);
  const labeledBoostText = extractLabeledKeywords(rawScannedText);
  const scannedLotCodes = extractLotCandidates(rawScannedText);
  const scannedTokens = tokenize(cleanScanned, false);

  if (scannedTokens.length === 0 && scannedLotCodes.length === 0) return [];

  // Build candidate pool from inventory lots and registered items
  const candidatesMap = new Map();
  const inventoryItemNames = new Set();

  // 1. Process inventory lots
  (inventory || []).forEach(lot => {
    if (!lot || !lot.itemName) return;
    inventoryItemNames.add(lot.itemName);
    const key = `${lot.itemName}_${lot.supplierLot || ''}_${lot.inhouseLot || ''}`;
    if (!candidatesMap.has(key)) {
      candidatesMap.set(key, {
        id: lot.id,
        itemName: lot.itemName,
        supplierLot: lot.supplierLot || '',
        inhouseLot: lot.inhouseLot || '',
        agreementId: lot.agreementId || '',
        location: lot.location || '',
        remainingQty: lot.remainingQty ?? lot.quantity ?? 0,
        unit: lot.unit || 'ชิ้น',
        qcStatus: lot.qcStatus || '',
        isLot: true,
        source: lot
      });
    }
  });

  // 2. Add registered items if not already covered by inventory
  (registeredItems || []).forEach(item => {
    if (!item || !item.name) return;
    if (!inventoryItemNames.has(item.name)) {
      const key = `${item.name}__`;
      if (!candidatesMap.has(key)) {
        candidatesMap.set(key, {
          itemName: item.name,
          supplierLot: '',
          inhouseLot: '',
          agreementId: '',
          location: '',
          remainingQty: 0,
          unit: item.unit || 'ชิ้น',
          qcStatus: '',
          isLot: false,
          source: item
        });
      }
    }
  });

  const scoredResults = [];

  for (const candidate of candidatesMap.values()) {
    let score = 0;
    const reasons = [];
    let bestSearchTerm = candidate.itemName;

    // A. Check Supplier Lot match (Exact, Normalized, or Pattern Fuzzy)
    if (candidate.supplierLot) {
      const sLotClean = candidate.supplierLot.trim().toLowerCase();
      const sLotCompact = normalizeLotCode(sLotClean);

      if (sLotClean.length >= 3) {
        if (cleanScanned.includes(sLotClean) || (sLotCompact.length >= 4 && compactScanned.includes(sLotCompact))) {
          score += 85;
          reasons.push(`ตรงกับ Supplier Lot: "${candidate.supplierLot}"`);
          bestSearchTerm = candidate.supplierLot;
        } else {
          // Check extracted lot codes (handles OCR confusion like RC-OO19 vs RC-0019)
          const lotFuzzy = scannedLotCodes.some(code => stringSimilarity(code, sLotCompact) >= 0.8) ||
            scannedTokens.some(t => Math.abs(t.length - sLotClean.length) <= 1 && stringSimilarity(t, sLotClean) >= 0.82);

          if (lotFuzzy) {
            score += 68;
            reasons.push(`ใกล้เคียงกับ Supplier Lot: "${candidate.supplierLot}"`);
            bestSearchTerm = candidate.supplierLot;
          }
        }
      }
    }

    // B. Check In-house QC Lot match
    if (candidate.inhouseLot) {
      const inLotClean = candidate.inhouseLot.trim().toLowerCase();
      const inLotCompact = normalizeLotCode(inLotClean);
      if (inLotClean.length >= 3 && (cleanScanned.includes(inLotClean) || (inLotCompact.length >= 4 && compactScanned.includes(inLotCompact)))) {
        score += 70;
        reasons.push(`ตรงกับ QC Lot: "${candidate.inhouseLot}"`);
        if (!bestSearchTerm || bestSearchTerm === candidate.itemName) {
          bestSearchTerm = candidate.inhouseLot;
        }
      }
    }

    // C. Check Agreement ID match
    if (candidate.agreementId) {
      const agClean = candidate.agreementId.trim().toLowerCase();
      if (agClean.length >= 4 && cleanScanned.includes(agClean)) {
        score += 60;
        reasons.push(`ตรงกับสัญญา: "${candidate.agreementId}"`);
      }
    }

    // D. Check Item Name match (Focus on meaningful alphabetic/Thai tokens)
    const nameClean = candidate.itemName.trim().toLowerCase();
    const rawNameTokens = tokenize(nameClean, true);
    const meaningfulNameTokens = rawNameTokens.filter(t => !STOP_WORDS.has(t) && !/^\d+$/.test(t) && t.length >= 3);

    if (meaningfulNameTokens.length > 0) {
      let matchedTokenCount = 0;
      const matchedWords = [];

      meaningfulNameTokens.forEach(nt => {
        if (scannedTokens.includes(nt) || cleanScanned.includes(nt)) {
          matchedTokenCount += 1;
          matchedWords.push(nt);
        } else {
          // Allow slight OCR typo on words >= 4 chars (e.g. "breakab1e" -> "breakable")
          const fuzzy = scannedTokens.some(st => st.length >= 4 && stringSimilarity(st, nt) >= 0.78);
          if (fuzzy) {
            matchedTokenCount += 0.85;
            matchedWords.push(nt);
          }
        }
      });

      const matchRatio = matchedTokenCount / meaningfulNameTokens.length;

      // Boost if matched inside labeled lines like "Item: Breakable Pin"
      const inLabeledBoost = labeledBoostText && meaningfulNameTokens.some(nt => labeledBoostText.includes(nt));

      if (cleanScanned.includes(nameClean)) {
        score += 80;
        reasons.push(`พบชื่อพัสดุครบถ้วน`);
      } else if (matchRatio >= 0.75) {
        score += 65 + (inLabeledBoost ? 15 : 0);
        reasons.push(`พบชื่อพัสดุตรงกัน (${matchedWords.slice(0, 3).join(' ')})`);
      } else if (matchRatio >= 0.45 || matchedTokenCount >= 2) {
        score += 48 + (inLabeledBoost ? 12 : 0);
        reasons.push(`พบคำสำคัญ: ${matchedWords.slice(0, 3).join(' ')}`);
      } else if (matchedTokenCount >= 1 && matchedWords[0].length >= 5) {
        score += 38 + (inLabeledBoost ? 10 : 0);
        reasons.push(`พบคีย์เวิร์ดสำคัญ: ${matchedWords[0]}`);
      }
    }

    // Normalize confidence to 0-99 range
    const confidence = Math.min(99, Math.round(score));

    // Only keep meaningful matches (>= 40%) to avoid random false positives
    if (confidence >= 40) {
      scoredResults.push({
        ...candidate,
        confidence,
        matchReason: reasons.join(' + ') || 'มีความคล้ายคลึงกับพัสดุในคลัง',
        searchKeyword: bestSearchTerm || candidate.itemName
      });
    }
  }

  // Sort by confidence descending, then by remainingQty
  scoredResults.sort((a, b) => {
    if (b.confidence !== a.confidence) {
      return b.confidence - a.confidence;
    }
    return (b.remainingQty || 0) - (a.remainingQty || 0);
  });

  return scoredResults.slice(0, 5); // Return top 5 best matches
}
